"""Crowd picture: zone estimates from on-site sensors and anonymous location pings, crowd levels, alerts, actions."""
import json
import random
import sqlite3
from datetime import datetime, timedelta

from . import devices, scans

PING_WINDOW_SECONDS = 120          # a visitor counts in the zone of their latest ping in this window
PING_RETENTION_MINUTES = 30        # older location pings are deleted (privacy: keep the minimum)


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


NEAR_ZONE_METRES = 2.0            # a position this close to a zone (a doorway, a wall gap) counts for that zone


def zone_of(x: float, y: float, zones: list, near: float = 0.0, aspect: float = 1.0) -> str | None:
    """The zone at x, y. With near > 0 (in map widths), a point just outside every zone goes to the closest zone
    within that distance. aspect = map height / width, so distances are measured the same way across and down."""
    for z in zones:
        if point_in_polygon(x, y, z["polygon"]):
            return z["id"]
    if near <= 0:
        return None
    best, best_d = None, near
    for z in zones:
        d = _distance_to_polygon(x, y * aspect, [(px, py * aspect) for px, py in z["polygon"]])
        if d < best_d:
            best, best_d = z["id"], d
    return best


def _distance_to_polygon(x: float, y: float, poly: list) -> float:
    best = float("inf")
    for i in range(len(poly)):
        (ax, ay), (bx, by) = poly[i], poly[(i + 1) % len(poly)]
        dx, dy = bx - ax, by - ay
        t = 0.0 if dx == dy == 0 else max(0.0, min(1.0, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy)))
        best = min(best, ((x - ax - t * dx) ** 2 + (y - ay - t * dy) ** 2) ** 0.5)
    return best


def near_settings(site: dict) -> dict:
    """zone_of() arguments for this site: NEAR_ZONE_METRES in map widths, and the map's height / width."""
    m = site["site"]["map"]
    metres = (site.get("paths") or {}).get("metres_per_map_width")
    if not metres or not m.get("width"):
        return {}
    return {"near": NEAR_ZONE_METRES / metres, "aspect": m["height"] / m["width"]}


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


def zone_estimates(conn: sqlite3.Connection, now: datetime, site: dict) -> list[dict]:
    """Visitors per zone = people whose latest location ping (last 2 minutes) is in that zone. Counted by location:
    a gate scan isn't needed (people slip past, or walk in without the phone being scanned), but anyone already
    scanned OUT today no longer counts. Gate scans drive the entered / left / inside-now totals separately.

    Where sensors cover the zone (devices.py), their count is used, because most people don't share a location. The
    higher of the two wins: a sensor that misses people must not make a zone look emptier than the phones in it.
    For the same reason a zone is never below the total of its sub-zones."""
    cutoff = (now - timedelta(seconds=PING_WINDOW_SECONDS)).isoformat(timespec="seconds")
    counts = {r["zone_id"]: r["n"] for r in conn.execute("""
        SELECT zone_id, COUNT(*) n FROM (
            SELECT p.visitor_id, p.zone_id, MAX(p.at) AS at FROM pings p
            WHERE p.at >= ? AND NOT EXISTS (SELECT 1 FROM tickets t WHERE t.visitor_id = p.visitor_id
                               AND t.status = 'exited' AND t.visit_date = substr(p.at, 1, 10))
            GROUP BY p.visitor_id)
        GROUP BY zone_id""", (cutoff,))}
    lv = site["site"]["crowd_levels"]
    sensed = devices.area_counts(conn, now)
    parts: dict[str, list] = {}                    # zone -> its sub-zones, only when one of them has a sensor
    if any(s["id"] in sensed for s in site.get("subzones") or []):
        for s in subzone_estimates(site, heat_points(conn, now), sensed):
            parts.setdefault(s["parent"], []).append(s)
    out = []
    for z in site["zones"]:
        phones, sensor, inner = counts.get(z["id"], 0), sensed.get(z["id"]), parts.get(z["id"], [])
        n = max(phones, sensor["count"] if sensor else 0, sum(s["count"] for s in inner))
        pct = round(100 * n / z["capacity"], 1)
        out.append({"id": z["id"], "name": z["name"], "capacity": z["capacity"], "count": n, "pct": pct,
                    "level": level(pct, lv["amber_from_pct"], lv["red_from_pct"]), "phones": phones,
                    "source": "sensors" if sensor or any(s["source"] == "sensors" for s in inner) else "phones",
                    "degraded": bool(sensor and sensor["degraded"]) or any(s["degraded"] for s in inner)})
    return out


def subzone_estimates(site: dict, heat: list[list], sensed: dict | None = None) -> list[dict]:
    """People in each sub-zone (e.g. a building inside a zone), from the same latest positions as the map dots, or
    from its sensors (sensed = devices.area_counts()) if they count more."""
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
        sensor = (sensed or {}).get(s["id"])
        n = max(counts[s["id"]], sensor["count"] if sensor else 0)
        pct = round(100 * n / s["capacity"], 1)
        out.append({"id": s["id"], "parent": s["parent"], "name": s["name"], "capacity": s["capacity"],
                    "count": n, "pct": pct,
                    "level": level(pct, lv["amber_from_pct"], lv["red_from_pct"]),
                    "source": "sensors" if sensor else "phones", "degraded": bool(sensor and sensor["degraded"])})
    return out


def heat_points(conn, now: datetime, limit: int = 1500) -> list[list]:
    """One point per located visitor (same rule as zone_estimates): [x, y, zone, short id]. The id lets the map glide each dot to its new spot."""
    cutoff = (now - timedelta(seconds=PING_WINDOW_SECONDS)).isoformat(timespec="seconds")
    return [[r["x"], r["y"], r["zone_id"], r["vid"][-6:]] for r in conn.execute("""
        SELECT x, y, p.zone_id, p.visitor_id AS vid, MAX(at) FROM pings p
        WHERE p.at >= ? AND x IS NOT NULL AND NOT EXISTS (SELECT 1 FROM tickets t WHERE t.visitor_id = p.visitor_id
                               AND t.status = 'exited' AND t.visit_date = substr(p.at, 1, 10))
        GROUP BY p.visitor_id LIMIT ?""", (cutoff, limit))]


# ---------------------------------------------------------------- staff actions
ACTION_KINDS = ("recommend_zone", "hold_entry", "one_way", "checklist", "emergency")
EMERGENCY_MESSAGE = "Please leave calmly by the nearest exit and follow staff instructions."


def active_actions(conn) -> list[dict]:
    return [dict(r) | {"payload": json.loads(r["payload_json"])} for r in conn.execute(
        "SELECT id, kind, payload_json, created_at FROM staff_actions WHERE active = 1 ORDER BY id")]


def start_action(conn, kind: str, payload: dict, at: str) -> dict:
    if kind not in ACTION_KINDS:
        raise ValueError(f"unknown action {kind}")
    if kind == "emergency":
        payload = {"message": (str(payload.get("message") or "").strip() or EMERGENCY_MESSAGE)[:200]}
    if kind in ("recommend_zone", "hold_entry", "emergency"):        # only one of each at a time
        conn.execute("UPDATE staff_actions SET active = 0 WHERE kind = ? AND active = 1", (kind,))
    cur = conn.execute("INSERT INTO staff_actions (kind, payload_json, created_at, active) VALUES (?,?,?,1)",
                       (kind, json.dumps(payload), at))
    conn.execute("INSERT INTO audit_log (at, actor, action, detail_json) VALUES (?,?,?,?)",
                 (at, "manager", f"start_{kind}", json.dumps(payload)))
    return {"id": cur.lastrowid, "kind": kind, "payload": payload, "created_at": at}


def emergency(conn) -> dict | None:
    """The active emergency, if any: {"id", "message", "since"}."""
    a = next((a for a in active_actions(conn) if a["kind"] == "emergency"), None)
    return {"id": a["id"], "message": a["payload"].get("message") or EMERGENCY_MESSAGE, "since": a["created_at"]} if a else None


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
                  amber_from: float = 60, red_from: float = 80, device_list: list[dict] = ()) -> list[dict]:
    """Open an alert when a zone turns amber/red or a scanner or device goes offline; resolve it when it clears."""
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
    offline = {d["id"]: d for d in device_list if d["status"] == "offline"}
    open_now = {r["ref"]: r["id"] for r in conn.execute(
        "SELECT id, ref FROM alerts WHERE kind = 'device_offline' AND resolved_at IS NULL")}
    for did, d in offline.items():
        if did not in open_now:
            msg = f"Device {d['label']} has stopped reporting" + (
                "" if d["kind"] == "gate" else ": counts for its area may be out of date")
            c = conn.execute("INSERT INTO alerts (kind, message, created_at, ref) VALUES ('device_offline',?,?,?)",
                             (msg, at, did))
            new.append({"id": c.lastrowid, "kind": "device_offline", "message": msg, "ref": did, "created_at": at})
    for ref, alert_id in open_now.items():             # back again, or switched off by staff
        if ref not in offline:
            conn.execute("UPDATE alerts SET resolved_at = ? WHERE id = ?", (at, alert_id))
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
    return conn.execute("DELETE FROM pings WHERE at < ?", (cutoff,)).rowcount


# ---------------------------------------------------------------- what visitors see
def one_ways(site: dict, actions: list[dict]) -> list[dict]:
    """Walkways staff have made one-way: walk only from -> to."""
    nodes = (site.get("paths") or {}).get("nodes", {})
    return [{"id": a["id"], "from": a["payload"]["from"], "to": a["payload"]["to"],
             "from_name": nodes.get(a["payload"]["from"], {}).get("name", a["payload"]["from"]),
             "to_name": nodes.get(a["payload"]["to"], {}).get("name", a["payload"]["to"])}
            for a in actions if a["kind"] == "one_way" and a["payload"].get("from") in nodes]


def visitor_crowd(conn, site: dict, now: datetime) -> dict:
    """Crowd info for the visitor app: levels and advice only. No counts of people, no positions."""
    zones = zone_estimates(conn, now, site)
    subs = (subzone_estimates(site, heat_points(conn, now), devices.area_counts(conn, now))
            if site.get("subzones") else [])
    actions = active_actions(conn)
    rec = next((a["payload"].get("zone") for a in actions if a["kind"] == "recommend_zone"), None)
    names = {z["id"]: z["name"] for z in site["zones"]}
    busy = [z["id"] for z in zones if z["level"] == "red"]
    return {
        "time": now.isoformat(timespec="seconds"),
        "zones": [{"id": z["id"], "name": z["name"], "level": z["level"], "pct": int(5 * round(z["pct"] / 5))}
                  for z in zones],
        "recommend": {"zone": rec, "name": names.get(rec), "busy": busy} if rec else None,
        "entry_on_hold": any(a["kind"] in ("hold_entry", "emergency") for a in actions),
        "one_way": one_ways(site, actions),
        "emergency": emergency(conn),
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
    zone = zone_of(x, y, site["zones"], **near_settings(site))
    conn.execute("INSERT INTO pings (visitor_id, zone_id, x, y, method, at) VALUES (?,?,?,?,?,?)",
                 (visitor_id, zone, round(x, 4), round(y, 4), method, at))
    return zone


# ---------------------------------------------------------------- the whole picture
def dashboard(conn, site: dict, now: datetime, sim_status: dict | None = None, update: bool = True) -> dict:
    """Everything the manager website shows, in one snapshot. With update=True it also opens/closes alerts."""
    today = now.date().isoformat()
    at = now.isoformat(timespec="seconds")
    zones = zone_estimates(conn, now, site)
    scanner_list = scans.scanner_status(conn, now, today)
    device_list = devices.status(conn, now)
    new_alerts = []
    if update:
        lv = site["site"]["crowd_levels"]
        with conn:
            new_alerts = update_alerts(conn, zones, scanner_list, at, lv["amber_from_pct"], lv["red_from_pct"],
                                       device_list)
    heat = heat_points(conn, now)
    return {
        "time": at,
        "occupancy": scans.occupancy(conn, today),
        "gate_counting": site["site"].get("gate_counting", True),
        "tracked_now": sum(z["count"] for z in zones),     # people counted in a zone right now
        "zones": zones,
        "subzones": subzone_estimates(site, heat, devices.area_counts(conn, now)),
        "site_capacity": site["site"]["site_capacity"],
        "scanners": scanner_list,
        "devices": device_list,
        "alerts": alert_list(conn),
        "new_alerts": new_alerts,
        "recent_scans": scans.recent_scans(conn),
        "actions": active_actions(conn),
        "heat": heat,
        "sim": sim_status or {"running": False},
    }
