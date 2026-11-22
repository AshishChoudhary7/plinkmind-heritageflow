import copy
import json

import pytest

from app import config, db


def site_json():
    return json.loads(config.SITE_FILE.read_text(encoding="utf-8"))


def test_fort_loads_with_expected_counts(conn):
    db.load_site(conn)
    counts = {t: conn.execute(f"SELECT COUNT(*) FROM {t}").fetchone()[0]
              for t in ("zones", "gates", "scanners", "monuments", "places")}
    assert counts == {"zones": 3, "gates": 2, "scanners": 3, "monuments": 10, "places": 20}


def test_every_zone_has_monuments(conn):
    db.load_site(conn)
    rows = conn.execute("SELECT zone_id, COUNT(*) n FROM monuments GROUP BY zone_id").fetchall()
    assert {r["zone_id"] for r in rows} == {"A", "B", "C"}


def test_all_place_categories_present(conn):
    db.load_site(conn)
    cats = {r[0] for r in conn.execute("SELECT DISTINCT category FROM places")}
    assert cats == {"food", "shopping", "stay", "transport", "facilities"}


def test_reload_replaces_content_but_keeps_operational_data(conn):
    db.load_site(conn)
    conn.execute("INSERT INTO visitors (id, created_at) VALUES ('v1', ?)", (db.now(),))
    conn.commit()
    db.load_site(conn)
    assert conn.execute("SELECT COUNT(*) FROM zones").fetchone()[0] == 3
    assert conn.execute("SELECT COUNT(*) FROM visitors").fetchone()[0] == 1


@pytest.mark.parametrize("break_it, message", [
    (lambda d: d["monuments"][0].update(zone_id="Z"), "unknown zone"),
    (lambda d: d["scanners"][0].update(gate_id="G9"), "unknown gate"),
    (lambda d: d["places"].append(copy.deepcopy(d["places"][0])), "duplicate id"),
    (lambda d: d["monuments"][0].update(x=1.4), "outside 0-1"),
    (lambda d: d["zones"][0].update(polygon=[[0, 0], [1, 1]]), "at least 3 points"),
])
def test_bad_site_files_are_rejected(break_it, message):
    data = site_json()
    break_it(data)
    with pytest.raises(db.SiteDataError, match=message):
        db.validate_site(data)


def test_map_and_monument_images_exist():
    """Every image the apps will load must be on the laptop (nothing comes from the internet)."""
    data = site_json()
    paths = [data["site"]["map"]["image"]] + [m["image"] for m in data["monuments"]]
    for url in paths:
        assert url.startswith("/static/shared/"), url
        assert (config.WEB_DIR / "shared" / url.removeprefix("/static/shared/")).is_file(), url


def test_visitor_data_deletion_cascades(conn):
    """Deleting a visitor removes their location pings (needed for 'Delete my data')."""
    db.load_site(conn)
    conn.execute("INSERT INTO visitors (id, created_at, location_opt_in) VALUES ('v1', ?, 1)", (db.now(),))
    conn.execute("INSERT INTO pings (visitor_id, zone_id, method, at) VALUES ('v1', 'A', 'im_here', ?)", (db.now(),))
    conn.execute("DELETE FROM visitors WHERE id = 'v1'")
    assert conn.execute("SELECT COUNT(*) FROM pings").fetchone()[0] == 0
