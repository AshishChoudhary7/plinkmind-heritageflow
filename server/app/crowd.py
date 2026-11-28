"""Crowd picture: zone estimates from anonymous location pings, crowd levels, alerts and staff actions."""
import json
import random
import sqlite3
from datetime import datetime, timedelta

from . import scans

PING_WINDOW_SECONDS = 120          # a visitor counts in the zone of their latest ping in this window
PING_RETENTION_MINUTES = 30        # older location pings are deleted (privacy: keep the minimum)
CHECKIN_MINUTES = 30               # a zone check-in (QR at the section door) counts this long, unless the visitor
                                   # checks in elsewhere, sends a newer position, or leaves through a gate


# ---------------------------------------------------------------- geometry
def point_in_polygon(x: float, y: float, poly: list) -> bool:
    inside = False
    j = len(poly) - 1
    for i in range(len(poly)):
        xi, yi = poly[i]
        xj, yj = poly[j]
        if (yi > y) != (yj > y) and x < (xj - xi) * (y - yi) / (yj - yi) + xi:
            inside = not inside
        j = i
    return inside


def zone_of(x: float, y: float, zones: list) -> str | None:
    for z in zones:
        if point_in_polygon(x, y, z["polygon"]):
            return z["id"]
    return None


def random_point(poly: list, rng: random.Random) -> tuple[float, float]:
    xs, ys = [p[0] for p in poly], [p[1] for p in poly]
    for _ in range(200):
        x, y = rng.uniform(min(xs), max(xs)), rng.uniform(min(ys), max(ys))
        if point_in_polygon(x, y, poly):
            return round(x, 4), round(y, 4)
    return poly[0][0], poly[0][1]


# ---------------------------------------------------------------- levels
def level(pct: float, amber_from: float, red_from: float) -> str:
    return "red" if pct >= red_from else "amber" if pct >= amber_from else "green"


def _latest_positions(conn, now: datetime) -> dict:
    """Each inside visitor's latest known zone: the newer of their last ping (2 min) and last check-in (30 min).
    Returns {visitor_id: (zone_id, x, y, at, via_checkin)}; x, y are None for a check-in."""
    ping_cut = (now - timedelta(seconds=PING_WINDOW_SECONDS)).isoformat(timespec="seconds")
    chk_cut = (now - timedelta(minutes=CHECKIN_MINUTES)).isoformat(timespec="seconds")
    inside = "SELECT visitor_id FROM tickets WHERE status = 'inside' AND visitor_id IS NOT NULL"
    out = {}
    for r in conn.execute(f"""SELECT visitor_id, zone_id, x, y, MAX(at) AS at FROM pings
                              WHERE at >= ? AND visitor_id IN ({inside}) GROUP BY visitor_id""", (ping_cut,)):
        out[r["visitor_id"]] = (r["zone_id"], r["x"], r["y"], r["at"], False)
    for r in conn.execute(f"""SELECT visitor_id, zone_id, at FROM checkins
                              WHERE at >= ? AND visitor_id IN ({inside})""", (chk_cut,)):
        if r["visitor_id"] not in out or r["at"] >= out[r["visitor_id"]][3]:
            out[r["visitor_id"]] = (r["zone_id"], None, None, r["at"], True)
    return out


def zone_estimates(conn: sqlite3.Connection, now: datetime, site: dict) -> list[dict]:
    """Visitors per zone = inside visitors whose latest position (a ping in the last 2 minutes, or a zone check-in
    in the last 30 minutes) is in that zone."""
    counts, via = {}, {}
    for zone, _, _, _, chk in _latest_positions(conn, now).values():
        counts[zone] = counts.get(zone, 0) + 1
        if chk:
            via[zone] = via.get(zone, 0) + 1
    lv = site["site"]["crowd_levels"]
    out = []
    for z in site["zones"]:
        n = counts.get(z["id"], 0)
        pct = round(100 * n / z["capacity"], 1)
        out.append({"id": z["id"], "name": z["name"], "capacity": z["capacity"], "count": n, "pct": pct,
                    "checked_in": via.get(z["id"], 0),
                    "level": level(pct, lv["amber_from_pct"], lv["red_from_pct"])})
    return out


def subzone_estimates(site: dict, heat: list[list]) -> list[dict]:
    """People in each sub-zone (e.g. a building inside a zone), from the same latest positions as the map dots."""
    subs = site.get("subzones") or []
    if not subs:
        return []
    lv = site["site"]["crowd_levels"]
    counts = {s["id"]: 0 for s in subs}
    for x, y, zone, _ in heat:
        for s in subs:
            if s["parent"] == zone and point_in_polygon(x, y, s["polygon"]):
                counts[s["id"]] += 1
                break
    out = []
    for s in subs:
        pct = round(100 * counts[s["id"]] / s["capacity"], 1)
        out.append({"id": s["id"], "parent": s["parent"], "name": s["name"], "capacity": s["capacity"],
                    "count": counts[s["id"]], "pct": pct,
                    "level": level(pct, lv["amber_from_pct"], lv["red_from_pct"])})
    return out


def heat_points(conn, now: datetime, site: dict | None = None, limit: int = 1500) -> list[list]:
    """One point per visitor inside: [x, y, zone, short id]. The id lets the map glide each dot to its new spot.
    A checked-in visitor has no exact spot, so their dot sits at a steady random place inside that zone."""
    polys = {z["id"]: z["polygon"] for z in (site or {}).get("zones", [])}
    out = []
    for vid, (zone, x, y, _, chk) in _latest_positions(conn, now).items():
        if chk:
            if zone not in polys:
                continue
            x, y = random_point(polys[zone], random.Random(vid))
        elif x is None:
            continue
        out.append([x, y, zone, vid[-6:]])
        if len(out) >= limit:
            break
    return out


# ---------------------------------------------------------------- staff actions
ACTION_KINDS = ("recommend_zone", "hold_entry", "one_way", "checklist")


def active_actions(conn) -> list[dict]:
    return [dict(r) | {"payload": json.loads(r["payload_json"])} for r in conn.execute(
        "SELECT id, kind, payload_json, created_at FROM staff_actions WHERE active = 1 ORDER BY id")]


def start_action(conn, kind: str, payload: dict, at: str) -> dict:
    if kind not in ACTION_KINDS:
        raise ValueError(f"unknown action {kind}")
    if kind in ("recommend_zone", "hold_entry"):        # only one of each at a time
        conn.execute("UPDATE staff_actions SET active = 0 WHERE kind = ? AND active = 1", (kind,))
    cur = conn.execute("INSERT INTO staff_actions (kind, payload_json, created_at, active) VALUES (?,?,?,1)",
                       (kind, json.dumps(payload), at))
    conn.execute("INSERT INTO audit_log (at, actor, action, detail_json) VALUES (?,?,?,?)",
                 (at, "manager", f"start_{kind}", json.dumps(payload)))
    return {"id": cur.lastrowid, "kind": kind, "payload": payload, "created_at": at}


def end_action(conn, action_id: int, at: str) -> bool:
    cur = conn.execute("UPDATE staff_actions SET active = 0 WHERE id = ? AND active = 1", (action_id,))
    conn.execute("INSERT INTO audit_log (at, actor, action, detail_json) VALUES (?,?,?,?)",
                 (at, "manager", "end_action", json.dumps({"id": action_id})))
    return cur.rowcount == 1


# ---------------------------------------------------------------- alerts
def _open_alert(conn, kind_prefix: str, ref: str):
    return conn.execute("SELECT * FROM alerts WHERE ref = ? AND kind LIKE ? AND resolved_at IS NULL",
                        (ref, kind_prefix + "%")).fetchone()


HYSTERESIS = 3     # % points a zone must drop below a line before its alert clears (stops flapping)


def update_alerts(conn, zones: list[dict], scanners: list[dict], at: str,
                  amber_from: float = 60, red_from: float = 80) -> list[dict]:
    """Open an alert when a zone turns amber/red or a scanner goes offline; resolve it when it clears."""
    new = []
    for z in zones:
        cur = _open_alert(conn, "zone_", z["id"])
        level_now = z["level"]
        if cur and cur["kind"] == "zone_red" and level_now != "red" and z["pct"] >= red_from - HYSTERESIS:
            level_now = "red"
        elif cur and cur["kind"] == "zone_amber" and level_now == "green" and z["pct"] >= amber_from - HYSTERESIS:
            level_now = "amber"
        want = None if level_now == "green" else f"zone_{level_now}"
        if cur and cur["kind"] != want:
            conn.execute("UPDATE alerts SET resolved_at = ? WHERE id = ?", (at, cur["id"]))
            cur = None
        if want and not cur:
            msg = (f"Zone {z['id']} ({z['name']}) is over {80 if want == 'zone_red' else 60}% full: "
                   f"{z['count']} of {z['capacity']}")
            c = conn.execute("INSERT INTO alerts (zone_id, kind, message, created_at, ref) VALUES (?,?,?,?,?)",
                             (z["id"], want, msg, at, z["id"]))
            new.append({"id": c.lastrowid, "kind": want, "message": msg, "ref": z["id"], "created_at": at})
    for s in scanners:
        cur = _open_alert(conn, "gate_offline", s["id"])
        if s["status"] == "offline" and not cur:
            msg = f"Scanner {s['label']} has stopped reporting (it keeps scanning offline)"
            c = conn.execute("INSERT INTO alerts (kind, message, created_at, ref) VALUES ('gate_offline',?,?,?)",
                             (msg, at, s["id"]))
            new.append({"id": c.lastrowid, "kind": "gate_offline", "message": msg, "ref": s["id"], "created_at": at})
        elif s["status"] != "offline" and cur:
            conn.execute("UPDATE alerts SET resolved_at = ? WHERE id = ?", (at, cur["id"]))
    return new


def alert_list(conn, limit: int = 12) -> list[dict]:
    return [dict(r) for r in conn.execute(
        "SELECT id, zone_id, kind, message, created_at, acknowledged_at, ref, resolved_at FROM alerts"
        " ORDER BY (resolved_at IS NULL) DESC, id DESC LIMIT ?", (limit,))]


def acknowledge(conn, alert_id: int, at: str) -> bool:
    return conn.execute("UPDATE alerts SET acknowledged_at = ? WHERE id = ? AND acknowledged_at IS NULL",
                        (at, alert_id)).rowcount == 1


def prune_pings(conn, now: datetime) -> int:
    cutoff = (now - timedelta(minutes=PING_RETENTION_MINUTES)).isoformat(timespec="seconds")
    conn.execute("DELETE FROM checkins WHERE at < ?",
                 ((now - timedelta(minutes=CHECKIN_MINUTES)).isoformat(timespec="seconds"),))
    return conn.execute("DELETE FROM pings WHERE at < ?", (cutoff,)).rowcount


# ---------------------------------------------------------------- what visitors see
def visitor_crowd(conn, site: dict, now: datetime) -> dict:
    """Crowd info for the visitor app: levels and advice only. No counts of people, no positions."""
    zones = zone_estimates(conn, now, site)
    subs = subzone_estimates(site, heat_points(conn, now, site)) if site.get("subzones") else []
    actions = active_actions(conn)
    rec = next((a["payload"].get("zone") for a in actions if a["kind"] == "recommend_zone"), None)
    names = {z["id"]: z["name"] for z in site["zones"]}
    busy = [z["id"] for z in zones if z["level"] == "red"]
    return {
        "time": now.isoformat(timespec="seconds"),
        "zones": [{"id": z["id"], "name": z["name"], "level": z["level"], "pct": int(5 * round(z["pct"] / 5))}
                  for z in zones],
        "recommend": {"zone": rec, "name": names.get(rec), "busy": busy} if rec else None,
        "entry_on_hold": any(a["kind"] == "hold_entry" for a in actions),
        "subzones": [{"id": z["id"], "parent": z["parent"], "name": z["name"], "level": z["level"],
                      "pct": int(5 * round(z["pct"] / 5))} for z in subs],
    }


def add_ping(conn, site: dict, visitor_id: str, x: float, y: float, method: str, at: str) -> str | None:
    """Store one anonymous location point (only for visitors who switched location on)."""
    row = conn.execute("SELECT location_opt_in FROM visitors WHERE id = ?", (visitor_id,)).fetchone()
    if row is None:
        raise LookupError("unknown visitor")
    if not row["location_opt_in"]:
        raise PermissionError("location sharing is switched off")
    if not (0 <= x <= 1 and 0 <= y <= 1):
        raise ValueError("position outside the map")
    zone = zone_of(x, y, site["zones"])
    conn.execute("INSERT INTO pings (visitor_id, zone_id, x, y, method, at) VALUES (?,?,?,?,?,?)",
                 (visitor_id, zone, round(x, 4), round(y, 4), method, at))
    return zone


def add_checkin(conn, site: dict, visitor_id: str, zone_id: str, at: str) -> dict:
    """A visitor scanned the check-in QR at a section's door. Scanning it is the visitor's own choice, so it does not
    need location sharing; only the latest check-in is kept, and it is removed after CHECKIN_MINUTES."""
    if conn.execute("SELECT 1 FROM visitors WHERE id = ?", (visitor_id,)).fetchone() is None:
        raise LookupError("unknown visitor")
    zone = next((z for z in site["zones"] if z["id"] == zone_id), None)
    if zone is None:
        raise ValueError("unknown zone")
    conn.execute("INSERT INTO checkins (visitor_id, zone_id, at) VALUES (?,?,?) "
                 "ON CONFLICT(visitor_id) DO UPDATE SET zone_id = excluded.zone_id, at = excluded.at",
                 (visitor_id, zone_id, at))
    conn.execute("INSERT INTO checkin_log (zone_id, at) VALUES (?,?)", (zone_id, at))
    inside = conn.execute("SELECT 1 FROM tickets WHERE visitor_id = ? AND status = 'inside'",
                          (visitor_id,)).fetchone() is not None
    return {"zone": zone_id, "name": zone["name"], "counted": inside}


# ---------------------------------------------------------------- the whole picture
def dashboard(conn, site: dict, now: datetime, sim_status: dict | None = None, update: bool = True) -> dict:
    """Everything the manager website shows, in one snapshot. With update=True it also opens/closes alerts."""
    today = now.date().isoformat()
    at = now.isoformat(timespec="seconds")
    zones = zone_estimates(conn, now, site)
    scanner_list = scans.scanner_status(conn, now, today)
    new_alerts = []
    if update:
        lv = site["site"]["crowd_levels"]
        with conn:
            new_alerts = update_alerts(conn, zones, scanner_list, at, lv["amber_from_pct"], lv["red_from_pct"])
    heat = heat_points(conn, now, site)
    return {
        "time": at,
        "occupancy": scans.occupancy(conn, today),
        "gate_counting": site["site"].get("gate_counting", True),
        "tracked_now": sum(z["count"] for z in zones),     # people located in a zone right now
        "checkins_today": conn.execute("SELECT COUNT(*) FROM checkin_log WHERE at >= ?", (today,)).fetchone()[0],
        "zones": zones,
        "subzones": subzone_estimates(site, heat),
        "site_capacity": site["site"]["site_capacity"],
        "scanners": scanner_list,
        "alerts": alert_list(conn),
        "new_alerts": new_alerts,
        "recent_scans": scans.recent_scans(conn),
        "actions": active_actions(conn),
        "heat": heat,
        "sim": sim_status or {"running": False},
    }
