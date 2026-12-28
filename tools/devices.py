r"""Set up a site's hardware: counting sensors, door counters and gate devices (see docs/HARDWARE.md).

    .venv\Scripts\python tools\devices.py campus areas
    .venv\Scripts\python tools\devices.py campus add CAM-B1 occupancy --area B1 --label "Techno Hub lobby camera"
    .venv\Scripts\python tools\devices.py campus add DOOR-1 flow --area B
    .venv\Scripts\python tools\devices.py campus add TURNSTILE-1 gate --scanner SC1
    .venv\Scripts\python tools\devices.py campus list
    .venv\Scripts\python tools\devices.py campus new-key CAM-B1       (lost or leaked key)
    .venv\Scripts\python tools\devices.py campus disable CAM-B1       (and: enable)
    .venv\Scripts\python tools\devices.py campus set-count B 40       (correct a door count after a head-count)

The first word is the site's id in data/sites.json. Works while the server is running; no restart needed.
"add" and "new-key" print the device's key once. Store it on the device; it can't be shown again.
"""
import argparse
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "server"))

from app import db, devices  # noqa: E402


def main(argv=None) -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("site", help="site id in data/sites.json, e.g. campus")
    ap.add_argument("--db", help="use this database file instead of the site's own")
    sub = ap.add_subparsers(dest="cmd", required=True)
    sub.add_parser("areas", help="the zones, sub-zones and scanners a device can belong to")
    sub.add_parser("list", help="registered devices")
    add = sub.add_parser("add", help="register a device and print its key")
    add.add_argument("id")
    add.add_argument("kind", choices=devices.KINDS)
    add.add_argument("--area", help="zone or sub-zone it counts (occupancy, flow)")
    add.add_argument("--other-area", help="flow: the area on the other side of the door, if it is also one of the site's")
    add.add_argument("--scanner", help="gate: the scanner it acts as")
    add.add_argument("--label", default="")
    for name in ("new-key", "disable", "enable"):
        sub.add_parser(name).add_argument("id")
    sc = sub.add_parser("set-count", help="set an area's running door count to what a head-count found")
    sc.add_argument("area")
    sc.add_argument("count", type=int)
    a = ap.parse_args(argv)

    listed = json.loads((ROOT / "data" / "sites.json").read_text(encoding="utf-8"))["sites"]
    entry = next((s for s in listed if s["id"] == a.site), None)
    if not entry:
        sys.exit(f"No site {a.site}. Sites: {', '.join(s['id'] for s in listed)}")
    site = json.loads((ROOT / "data" / entry["site_file"]).read_text(encoding="utf-8"))
    if a.cmd == "areas":
        for z in site["zones"]:
            print(f"{z['id']:<6} {z['name']} (capacity {z['capacity']})")
            for s in site.get("subzones", []):
                if s["parent"] == z["id"]:
                    print(f"  {s['id']:<6} {s['name']} (capacity {s['capacity']})")
        print("Scanners: " + ", ".join(f"{s['id']} ({s['label']})" for s in site["scanners"]))
        return

    conn = db.connect(a.db or str(ROOT / "data" / entry["db"]))
    try:
        db.init_schema(conn)
        with conn:
            if a.cmd == "list":
                rows = devices.status(conn, db.local_now())
                off = conn.execute("SELECT id FROM devices WHERE enabled = 0 ORDER BY id").fetchall()
                for d in rows:
                    print(f"{d['id']:<20} {d['kind']:<10} {d['area'] or d['scanner_id']:<6} {d['status']:<14} {d['label']}")
                for d in off:
                    print(f"{d['id']:<20} disabled")
                if not rows and not off:
                    print("No devices registered.")
            elif a.cmd in ("add", "new-key"):
                key = (devices.register(conn, site, a.id, a.kind, a.label, db.now(), a.area, a.other_area, a.scanner)
                       if a.cmd == "add" else devices.new_key(conn, a.id, db.now()))
                print(f"Key for {a.id} (shown once, keep it private):\n{key}")
            elif a.cmd == "set-count":
                devices.set_flow_count(conn, site, a.area, a.count, db.now())
                print(f"Door count for {a.area} is now {a.count}.")
            else:
                devices.set_enabled(conn, a.id, a.cmd == "enable", db.now())
                print(f"{a.id} {a.cmd}d.")
    except devices.DeviceError as e:
        sys.exit(f"Error: {e}")
    finally:
        conn.close()


if __name__ == "__main__":
    main()
