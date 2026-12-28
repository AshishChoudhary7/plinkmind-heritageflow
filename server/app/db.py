"""SQLite access: create tables and load the site content from the JSON file."""
import json
import sqlite3
from datetime import datetime, timezone
from pathlib import Path

from . import config

SCHEMA = Path(__file__).with_name("schema.sql")


def local_now() -> datetime:
    """Site time: the laptop's local time zone (the demo runs on site)."""
    return datetime.now().astimezone().replace(microsecond=0)


def iso(t: datetime) -> str:
    return t.isoformat(timespec="seconds")


def now() -> str:
    return iso(local_now())


OPERATIONAL_TABLES = ("pings", "scans", "tickets", "visitors", "alerts", "staff_actions", "deletion_log",
                      "zone_history", "device_readings", "area_flow")


def connect(path: str | None = None) -> sqlite3.Connection:
    conn = sqlite3.connect(path or config.DB_PATH, check_same_thread=False, timeout=10)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON")
    conn.execute("PRAGMA journal_mode = WAL")   # survives a sudden power cut better
    conn.execute("PRAGMA synchronous = NORMAL")
    return conn


def init_schema(conn: sqlite3.Connection) -> None:
    conn.executescript(SCHEMA.read_text(encoding="utf-8"))
    # small migrations for databases made by an earlier build step
    cols = {r["name"] for r in conn.execute("PRAGMA table_info(alerts)")}
    for col in ("ref", "resolved_at"):
        if col not in cols:
            conn.execute(f"ALTER TABLE alerts ADD COLUMN {col} TEXT")
    if "code" not in {r["name"] for r in conn.execute("PRAGMA table_info(tickets)")}:
        conn.execute("ALTER TABLE tickets ADD COLUMN code TEXT")
    # staff actions gained the "emergency" kind: rebuild the table (keeping its rows) if it still has the old rule
    sql = conn.execute("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'staff_actions'").fetchone()[0]
    if "'emergency'" not in sql:
        conn.executescript("""
            ALTER TABLE staff_actions RENAME TO staff_actions_old;
            CREATE TABLE staff_actions (
                id            INTEGER PRIMARY KEY AUTOINCREMENT,
                kind          TEXT NOT NULL CHECK (kind IN ('recommend_zone','hold_entry','release_entry','one_way',
                                                            'checklist','emergency')),
                payload_json  TEXT NOT NULL,
                created_at    TEXT NOT NULL,
                active        INTEGER NOT NULL DEFAULT 1
            );
            INSERT INTO staff_actions (id, kind, payload_json, created_at, active)
                SELECT id, kind, payload_json, created_at, active FROM staff_actions_old;
            DROP TABLE staff_actions_old;
        """)
    conn.commit()


def clear_simulated(conn: sqlite3.Connection) -> None:
    """Remove virtual visitors left over from a previous run (the simulator starts fresh each time)."""
    with conn:
        # one bulk delete per table (deleting visitor by visitor was very slow on a full day of data)
        conn.execute("DELETE FROM pings WHERE visitor_id IN (SELECT id FROM visitors WHERE source = 'sim')")
        conn.execute("DELETE FROM scans WHERE source = 'sim'")
        conn.execute("DELETE FROM tickets WHERE source = 'sim'")
        conn.execute("DELETE FROM visitors WHERE source = 'sim'")
        conn.execute("UPDATE scanners SET last_seen_at = NULL")        # scanners re-announce themselves


def reset_operational(conn: sqlite3.Connection) -> None:
    """Wipe visitors, tickets, scans, pings, alerts and actions. Site content stays."""
    with conn:
        for table in OPERATIONAL_TABLES:
            conn.execute(f"DELETE FROM {table}")
        conn.execute("UPDATE scanners SET last_seen_at = NULL")
        conn.execute("UPDATE devices SET last_count = NULL, last_count_at = NULL")     # devices stay registered
        conn.execute("INSERT INTO audit_log (at, actor, action) VALUES (?, 'demo', 'reset')", (now(),))


class SiteDataError(ValueError):
    pass


def validate_site(data: dict) -> None:
    """Catch mistakes in the site file before they reach the apps."""
    zone_ids = {z["id"] for z in data["zones"]}
    gate_ids = {g["id"] for g in data["gates"]}
    errors = []
    for kind in ("zones", "gates", "scanners", "monuments", "places"):
        ids = [item["id"] for item in data[kind]]
        if len(ids) != len(set(ids)):
            errors.append(f"duplicate id in {kind}")
    for m in data["monuments"]:
        if m["zone_id"] not in zone_ids:
            errors.append(f"monument {m['id']} has unknown zone {m['zone_id']}")
    for s in data["scanners"]:
        if s["gate_id"] not in gate_ids:
            errors.append(f"scanner {s['id']} has unknown gate {s['gate_id']}")
    for z in data["zones"]:
        if len(z["polygon"]) < 3:
            errors.append(f"zone {z['id']} polygon needs at least 3 points")
    points = [tuple(p) for z in data["zones"] for p in z["polygon"]]
    points += [(o["x"], o["y"]) for o in data["gates"] + data["monuments"] + data["places"] if "x" in o]
    for x, y in points:
        if not (0 <= x <= 1 and 0 <= y <= 1):
            errors.append(f"coordinate ({x}, {y}) outside 0-1")
    if "paths" in data:
        nodes = data["paths"]["nodes"]
        for a, b in data["paths"]["edges"]:
            if a not in nodes or b not in nodes:
                errors.append(f"path {a}-{b} uses an unknown junction")
        for kind in ("monuments", "gates", "places"):
            for o in data[kind]:
                if o.get("node") and o["node"] not in nodes:
                    errors.append(f"{o['id']} joins unknown junction {o['node']}")
    for sz in data.get("subzones", []):
        if sz["parent"] not in zone_ids:
            errors.append(f"sub-zone {sz['id']} has unknown parent zone {sz['parent']}")
        if any(not (0 <= x <= 1 and 0 <= y <= 1) for x, y in sz["polygon"]):
            errors.append(f"sub-zone {sz['id']} has a coordinate outside 0-1")
    scanner_ids = {s["id"] for s in data["scanners"]}
    sim = data.get("simulation", {})
    for sid in sim.get("entry_scanners", []) + [c[0] for c in sim.get("exit_choices", [])]:
        if sid not in scanner_ids:
            errors.append(f"simulation uses unknown scanner {sid}")
    if errors:
        raise SiteDataError("; ".join(errors))


def _upsert(conn, table: str, cols: list[str], rows: list[tuple]) -> None:
    """Insert new rows and update existing ones in place (so scans/pings that point at them stay valid)."""
    sets = ", ".join(f"{c} = excluded.{c}" for c in cols[1:])
    conn.executemany(f"INSERT INTO {table} ({', '.join(cols)}) VALUES ({', '.join('?' * len(cols))})"
                     f" ON CONFLICT(id) DO UPDATE SET {sets}", rows)
    keep = [r[0] for r in rows]
    stale = [r[0] for r in conn.execute(f"SELECT id FROM {table}") if r[0] not in keep]
    for sid in stale:                                  # removed from the file
        try:
            conn.execute(f"DELETE FROM {table} WHERE id = ?", (sid,))
        except sqlite3.IntegrityError:                 # still referenced by today's records: keep it
            pass


def load_site(conn: sqlite3.Connection, site_file: Path | None = None) -> dict:
    """Load site content from the JSON file. Operational data (tickets, scans...) is untouched."""
    data = json.loads(Path(site_file or config.SITE_FILE).read_text(encoding="utf-8"))
    validate_site(data)
    site = dict(data["site"])
    site["subzones"] = data.get("subzones", [])       # parts of a zone (e.g. buildings inside a campus zone)
    site["simulation"] = data.get("simulation", {})   # per-site crowd simulator settings
    site["zone_labels"] = {z["id"]: z["label"] for z in data["zones"] if z.get("label")}   # optional label spot
    if "paths" in data:   # walkway network, plus which junction each monument/gate/facility joins it at
        site["paths"] = dict(data["paths"], attach={o["id"]: o["node"] for kind in ("monuments", "gates", "places")
                                                    for o in data[kind] if o.get("node")})
    with conn:
        _upsert(conn, "site", ["id", "name", "data_json"], [(site["id"], site["name"], json.dumps(site))])
        _upsert(conn, "zones", ["id", "name", "capacity", "description", "polygon_json"],
                [(z["id"], z["name"], z["capacity"], z.get("description"), json.dumps(z["polygon"]))
                 for z in data["zones"]])
        _upsert(conn, "gates", ["id", "name", "directions", "x", "y"],
                [(g["id"], g["name"], ",".join(g["directions"]), g.get("x"), g.get("y")) for g in data["gates"]])
        _upsert(conn, "scanners", ["id", "gate_id", "label"],
                [(s["id"], s["gate_id"], s["label"]) for s in data["scanners"]])
        _upsert(conn, "monuments", ["id", "zone_id", "title", "summary", "story", "image", "audio", "x", "y"],
                [(m["id"], m["zone_id"], m["title"], m.get("summary"), m.get("story"),
                  m.get("image"), m.get("audio"), m.get("x"), m.get("y")) for m in data["monuments"]])
        _upsert(conn, "places", ["id", "category", "name", "description", "price", "hours", "location",
                                 "inside_site", "x", "y", "last_updated"],
                [(p["id"], p["category"], p["name"], p.get("description"), p.get("price"), p.get("hours"),
                  p.get("location"), int(p.get("inside_site", False)), p.get("x"), p.get("y"), p["last_updated"])
                 for p in data["places"]])
        conn.execute("INSERT INTO audit_log (at, actor, action, detail_json) VALUES (?,?,?,?)",
                     (now(), "system", "load_site", json.dumps({"site": site["id"]})))
    return data


def site_bundle(conn: sqlite3.Connection) -> dict:
    """Everything the apps need to draw the site: the start of the offline content pack."""
    site_row = conn.execute("SELECT * FROM site").fetchone()
    site = json.loads(site_row["data_json"])
    site["content_version"] = site_row["content_version"]
    zones = [dict(r) | {"polygon": json.loads(r["polygon_json"])} for r in conn.execute("SELECT * FROM zones ORDER BY id")]
    labels = site.pop("zone_labels", {})
    for z in zones:
        z.pop("polygon_json")
        if z["id"] in labels:
            z["label"] = labels[z["id"]]
    gates = [dict(r) | {"directions": r["directions"].split(",")} for r in conn.execute("SELECT * FROM gates ORDER BY id")]
    paths = site.pop("paths", None)
    subzones = site.pop("subzones", [])
    simulation = site.pop("simulation", {})
    attach = paths.pop("attach", {}) if paths else {}
    bundle = {
        "site": site,
        "zones": zones,
        "gates": gates,
        "scanners": [dict(r) for r in conn.execute("SELECT id, gate_id, label FROM scanners ORDER BY id")],
        "monuments": [dict(r) for r in conn.execute("SELECT * FROM monuments ORDER BY id")],
        "places": [dict(r) | {"inside_site": bool(r["inside_site"])} for r in conn.execute("SELECT * FROM places ORDER BY id")],
        "paths": paths,
        "subzones": subzones,
        "simulation": simulation,
    }
    for kind in ("gates", "monuments", "places"):
        for o in bundle[kind]:
            if o["id"] in attach:
                o["node"] = attach[o["id"]]
    return bundle
