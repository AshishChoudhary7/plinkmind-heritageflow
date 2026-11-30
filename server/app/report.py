"""Daily report: what happened on a given day, from the gate scans and a once-a-minute record of zone counts.

The minute record (zone_history) holds counts only: no visitor or ticket IDs, so it can be kept for months while
the individual positions it came from are deleted after 30 minutes. Simulator data is flagged and left out unless
asked for.
"""
import csv
import io
from collections import defaultdict
from datetime import datetime, timedelta

HISTORY_DAYS = 120
INSIDE = "_inside"          # ref used for "people inside the site"


# ---------------------------------------------------------------- recording (called about once a minute)
def record(conn, snap: dict) -> None:
    """Store one row per zone, sub-zone and the site total from a control-room snapshot."""
    at = snap["time"][:16]                                         # to the minute
    sim = 1 if (snap.get("sim") or {}).get("running") else 0
    inside = snap["tracked_now"] if snap.get("gate_counting") is False else snap["occupancy"]["inside_now"]
    rows = [(at, INSIDE, inside, sim)]
    rows += [(at, z["id"], z["count"], sim) for z in snap["zones"]]
    rows += [(at, s["id"], s["count"], sim) for s in snap.get("subzones") or []]
    conn.execute("DELETE FROM zone_history WHERE at = ?", (at,))     # one record per minute
    conn.executemany("INSERT INTO zone_history (at, ref, count, sim) VALUES (?,?,?,?)", rows)


def prune(conn, now: datetime) -> None:
    cutoff = (now - timedelta(days=HISTORY_DAYS)).isoformat(timespec="minutes")
    conn.execute("DELETE FROM zone_history WHERE at < ?", (cutoff,))


# ---------------------------------------------------------------- the report
def daily(conn, site: dict, date: str, include_sim: bool = False) -> dict:
    src = "" if include_sim else " AND source = 'real'"
    scans = conn.execute(f"""SELECT scanned_at, gate_id, scanner_id, direction, result, reason FROM scans
                             WHERE substr(scanned_at, 1, 10) = ?{src} ORDER BY scanned_at""", (date,)).fetchall()
    hours_in, hours_out = [0] * 24, [0] * 24
    by_gate = defaultdict(lambda: {"entries": 0, "exits": 0, "rejected": 0})
    rejected = defaultdict(int)
    for s in scans:
        h = int(s["scanned_at"][11:13])
        g = by_gate[s["gate_id"]]
        if s["result"] == "accepted":
            (hours_in if s["direction"] == "entry" else hours_out)[h] += 1
            g["entries" if s["direction"] == "entry" else "exits"] += 1
        else:
            g["rejected"] += 1
            rejected[s["reason"] or "other"] += 1

    hist = conn.execute(f"""SELECT at, ref, count FROM zone_history WHERE substr(at, 1, 10) = ?
                            {'' if include_sim else 'AND sim = 0'} ORDER BY at""", (date,)).fetchall()
    series = defaultdict(list)                                     # ref -> [(minute, count)]
    for r in hist:
        series[r["ref"]].append((r["at"], r["count"]))

    def stats(ref, capacity=None):
        pts = series.get(ref, [])
        if not pts:
            return {"peak": 0, "peak_at": None, "average": 0, "busiest_hour": None, "peak_pct": None}
        peak_at, peak = max(pts, key=lambda p: (p[1], p[0]))
        occupied = [c for _, c in pts if c > 0]
        per_hour = defaultdict(list)
        for at, c in pts:
            per_hour[int(at[11:13])].append(c)
        full = {h: v for h, v in per_hour.items() if len(v) >= 10} or per_hour   # ignore hours barely recorded
        busiest = max(full, key=lambda h: (sum(full[h]) / len(full[h]), -h))
        busy_avg = sum(per_hour[busiest]) / len(per_hour[busiest])
        return {"peak": peak, "peak_at": peak_at[11:16] if peak else None,
                "average": round(sum(occupied) / len(occupied), 1) if occupied else 0,
                "busiest_hour": f"{busiest:02d}:00-{busiest + 1:02d}:00" if busy_avg > 0 else None,
                "peak_pct": round(100 * peak / capacity) if capacity else None}

    names = {z["id"]: z["name"] for z in site["zones"]} | {s["id"]: s["name"] for s in site.get("subzones") or []}
    actions = conn.execute("""SELECT kind, payload_json, created_at FROM staff_actions
                              WHERE substr(created_at, 1, 10) = ? ORDER BY created_at""", (date,)).fetchall()
    alerts = conn.execute("SELECT kind, COUNT(*) n FROM alerts WHERE substr(created_at, 1, 10) = ? GROUP BY kind",
                          (date,)).fetchall()
    minutes = sorted({at for pts in series.values() for at, _ in pts})
    return {
        "date": date, "site": site["site"]["name"], "include_sim": include_sim,
        "gate_counting": site["site"].get("gate_counting", True),
        "entries": sum(hours_in), "exits": sum(hours_out), "rejected": sum(rejected.values()),
        "rejected_by_reason": dict(rejected),
        "hourly": [{"hour": h, "entries": hours_in[h], "exits": hours_out[h]} for h in range(24)],
        "gates": [{"gate": g, **v} for g, v in sorted(by_gate.items())],
        "inside": stats(INSIDE, site["site"].get("site_capacity")),
        "zones": [{"id": z["id"], "name": z["name"], "capacity": z["capacity"], **stats(z["id"], z["capacity"])}
                  for z in site["zones"]],
        "subzones": [{"id": s["id"], "parent": s["parent"], "name": s["name"], "capacity": s["capacity"],
                      **stats(s["id"], s["capacity"])} for s in site.get("subzones") or []],
        "timeline": {"minutes": [m[11:16] for m in minutes],
                     "series": {ref: [dict(pts).get(m, None) for m in minutes] for ref, pts in series.items()},
                     "names": names | {INSIDE: "Inside the site"}},
        "actions": [{"kind": a["kind"], "at": a["created_at"][11:16], "payload": a["payload_json"]} for a in actions],
        "alerts": {a["kind"]: a["n"] for a in alerts},
        "recorded_minutes": len(minutes),
    }


def minutes_csv(conn, site: dict, date: str, include_sim: bool = False) -> str:
    """One row per minute: people inside, then each zone and sub-zone (columns named by zone)."""
    rep = daily(conn, site, date, include_sim)
    t = rep["timeline"]
    refs = [INSIDE] + [z["id"] for z in site["zones"]] + [s["id"] for s in site.get("subzones") or []]
    out = io.StringIO()
    w = csv.writer(out)
    w.writerow(["date", "time"] + [t["names"].get(r, r) for r in refs])
    for i, m in enumerate(t["minutes"]):
        w.writerow([date, m] + [("" if t["series"].get(r) is None or t["series"][r][i] is None else t["series"][r][i])
                                for r in refs])
    return out.getvalue()


def scans_csv(conn, date: str, include_sim: bool = False) -> str:
    """The gate log for the day, without ticket or visitor IDs."""
    src = "" if include_sim else " AND source = 'real'"
    out = io.StringIO()
    w = csv.writer(out)
    w.writerow(["date", "time", "gate", "scanner", "direction", "result", "reason", "saved offline"])
    for s in conn.execute(f"""SELECT scanned_at, gate_id, scanner_id, direction, result, reason, offline FROM scans
                              WHERE substr(scanned_at, 1, 10) = ?{src} ORDER BY scanned_at""", (date,)):
        w.writerow([s["scanned_at"][:10], s["scanned_at"][11:19], s["gate_id"], s["scanner_id"], s["direction"],
                    s["result"], s["reason"] or "", "yes" if s["offline"] else ""])
    return out.getvalue()
