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


def test_restart_with_scans_and_pings_in_the_database(conn):
    """Server restarts mid-demo: reloading the fort must not trip over today's records."""
    db.load_site(conn)
    conn.execute("INSERT INTO visitors (id, created_at) VALUES ('v1', ?)", (db.now(),))
    conn.execute("INSERT INTO pings (visitor_id, zone_id, method, at) VALUES ('v1', 'A', 'sim', ?)", (db.now(),))
    conn.execute("INSERT INTO scans (scanner_id, gate_id, direction, result, scanned_at, received_at)"
                 " VALUES ('SC1', 'G1', 'entry', 'rejected', ?, ?)", (db.now(), db.now()))
    conn.execute("UPDATE scanners SET last_seen_at = 'x' WHERE id = 'SC1'")
    conn.commit()
    db.load_site(conn)
    assert conn.execute("SELECT COUNT(*) FROM scans").fetchone()[0] == 1
    assert conn.execute("SELECT last_seen_at FROM scanners WHERE id='SC1'").fetchone()[0] == "x"


def test_restart_clears_leftover_virtual_visitors_only(conn):
    db.load_site(conn)
    for vid, src in (("sim_aaaaaaaa", "sim"), ("phone_bbbbbbbb", "real")):
        conn.execute("INSERT INTO visitors (id, source, created_at) VALUES (?,?,?)", (vid, src, db.now()))
        conn.execute("INSERT INTO tickets (id, visitor_id, visit_date, qr_payload, status, source, issued_at)"
                     " VALUES (?,?,?,?, 'inside', ?, ?)", ("T" + vid, vid, "2026-11-22", "x", src, db.now()))
        conn.execute("INSERT INTO pings (visitor_id, zone_id, method, at) VALUES (?, 'A', 'sim', ?)", (vid, db.now()))
    conn.commit()
    conn.execute("UPDATE scanners SET last_seen_at = '2026-11-22T09:00:00+05:30'")   # from the last run
    db.clear_simulated(conn)
    # old check-in times would make every scanner look "offline" and fire alerts after a restart
    from datetime import datetime
    from app import crowd, scans
    now = datetime.fromisoformat("2026-11-22T10:00:00+05:30")
    statuses = scans.scanner_status(conn, now, "2026-11-22")
    assert {s["status"] for s in statuses} == {"not_connected"}
    assert crowd.update_alerts(conn, [], statuses, "t") == []
    assert [r[0] for r in conn.execute("SELECT id FROM visitors")] == ["phone_bbbbbbbb"]
    assert conn.execute("SELECT COUNT(*) FROM tickets").fetchone()[0] == 1
    assert conn.execute("SELECT COUNT(*) FROM pings").fetchone()[0] == 1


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
