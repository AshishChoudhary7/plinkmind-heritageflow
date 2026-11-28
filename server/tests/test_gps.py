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
