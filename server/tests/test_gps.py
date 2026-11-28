"""Automatic GPS position: the office map is pinned to the earth, and a spot in a doorway counts for a zone."""
import json

from app import config, crowd, db


def office():
    return json.loads((config.DATA_DIR / "office.json").read_text(encoding="utf-8"))


def test_office_map_is_pinned_with_three_points():
    pts = office()["site"]["map"]["geo"]["points"]
    assert len(pts) >= 3
    assert all(0 <= p["x"] <= 1 and 0 <= p["y"] <= 1 and 26 < p["lat"] < 27 and 75 < p["lon"] < 76 for p in pts)


def test_doorway_counts_for_the_nearest_zone(conn):
    db.load_site(conn, config.DATA_DIR / "office.json")
    site = db.site_bundle(conn)
    near = crowd.near_settings(site)
    nodes = site["paths"]["nodes"]
    door = nodes["DB"]                                    # Tinkering Zone door: in the wall gap, inside no zone
    assert crowd.zone_of(door["x"], door["y"], site["zones"]) is None
    assert crowd.zone_of(door["x"], door["y"], site["zones"], **near) in ("A", "B")
    assert crowd.zone_of(0.01, 0.01, site["zones"], **near) is None          # far outside the building: no zone
    hc = nodes["HC"]
    assert crowd.zone_of(hc["x"], hc["y"], site["zones"], **near) == "A"


def test_gps_ping_in_a_doorway_is_counted(conn):
    db.load_site(conn, config.DATA_DIR / "office.json")
    site = db.site_bundle(conn)
    conn.execute("INSERT INTO visitors (id, source, created_at, location_opt_in) VALUES ('v_gps_1', 'real', ?, 1)",
                 (db.now(),))
    door = site["paths"]["nodes"]["DG"]                   # Green Section door
    assert crowd.add_ping(conn, site, "v_gps_1", door["x"], door["y"], "gps", db.now()) in ("A", "G")


def test_zones_count_by_location_even_without_a_gate_scan(conn):
    """A phone sharing its location counts in its zone; once scanned OUT today it no longer does."""
    from datetime import datetime
    db.load_site(conn, config.DATA_DIR / "campus.json")
    site = db.site_bundle(conn)
    now = db.local_now()
    conn.execute("INSERT INTO visitors (id, source, created_at, location_opt_in) VALUES ('v_loc_1', 'real', ?, 1)",
                 (db.now(),))
    ib2 = site["paths"]["nodes"]["IB2"]                  # inside RIC, Central block
    crowd.add_ping(conn, site, "v_loc_1", ib2["x"], ib2["y"], "gps", db.now())
    zones = {z["id"]: z["count"] for z in crowd.zone_estimates(conn, now, site)}
    assert zones["B"] == 1                               # never scanned in, still counted
    assert len(crowd.heat_points(conn, now)) == 1
    conn.execute("INSERT INTO tickets (id, visitor_id, visit_date, qr_payload, status, source, issued_at)"
                 " VALUES ('TLOC1', 'v_loc_1', ?, 'x', 'exited', 'real', ?)", (now.date().isoformat(), db.now()))
    zones = {z["id"]: z["count"] for z in crowd.zone_estimates(conn, now, site)}
    assert zones["B"] == 0 and crowd.heat_points(conn, now) == []
