"""Zone check-in QRs: a printed code at each section's door counts the visitor in that section for 30 minutes."""
from datetime import datetime, timedelta

import pytest

from app import config, crowd, db

NOW = datetime.fromisoformat("2026-11-28T11:00:00+05:30")
VID = "v_checkin_phone_01"


def at(minutes=0):
    return (NOW + timedelta(minutes=minutes)).isoformat(timespec="seconds")


@pytest.fixture
def office(conn):
    db.load_site(conn, config.DATA_DIR / "office.json")
    site = db.site_bundle(conn)
    conn.execute("INSERT INTO visitors (id, source, created_at) VALUES (?, 'real', ?)", (VID, at()))
    conn.commit()
    return site


def go_inside(conn):
    conn.execute("INSERT INTO tickets (id, visitor_id, visit_date, qr_payload, status, source, issued_at)"
                 " VALUES ('TCHK1', ?, '2026-11-28', 'x', 'inside', 'real', ?)", (VID, at()))
    conn.commit()


def count(conn, site, zone, minutes=0):
    z = next(z for z in crowd.zone_estimates(conn, NOW + timedelta(minutes=minutes), site) if z["id"] == zone)
    return z["count"], z["checked_in"]


def test_checkin_counts_only_once_inside(conn, office):
    r = crowd.add_checkin(conn, office, VID, "B", at())
    assert r == {"zone": "B", "name": "Tinkering Zone", "counted": False}     # pass not scanned at the entrance yet
    assert count(conn, office, "B") == (0, 0)
    go_inside(conn)
    assert crowd.add_checkin(conn, office, VID, "B", at())["counted"] is True
    assert count(conn, office, "B") == (1, 1)


def test_checkin_lasts_30_minutes_and_moves_with_the_visitor(conn, office):
    go_inside(conn)
    crowd.add_checkin(conn, office, VID, "B", at())
    assert count(conn, office, "B", 29) == (1, 1)
    assert count(conn, office, "B", 31) == (0, 0)                  # expired
    crowd.add_checkin(conn, office, VID, "D", at(5))              # walked on to Yellow Hall 1
    assert count(conn, office, "B", 6) == (0, 0) and count(conn, office, "D", 6) == (1, 1)
    assert conn.execute("SELECT COUNT(*) FROM checkins").fetchone()[0] == 1       # only the latest is kept
    assert conn.execute("SELECT COUNT(*) FROM checkin_log").fetchone()[0] == 2    # anonymous tally for reports


def test_newer_position_wins_and_leaving_stops_the_count(conn, office):
    go_inside(conn)
    crowd.add_checkin(conn, office, VID, "B", at())
    conn.execute("UPDATE visitors SET location_opt_in = 1 WHERE id = ?", (VID,))
    d = next(z for z in office["zones"] if z["id"] == "D")["polygon"]
    x, y = sum(p[0] for p in d) / len(d), sum(p[1] for p in d) / len(d)
    crowd.add_ping(conn, office, VID, x, y, "im_here", at(1))      # tapped "I'm here" in Yellow Hall 1 later
    assert count(conn, office, "B", 1) == (0, 0) and count(conn, office, "D", 1) == (1, 0)
    assert count(conn, office, "B", 4) == (1, 1)                   # the ping is older than 2 minutes: back to B
    conn.execute("UPDATE tickets SET status = 'exited' WHERE id = 'TCHK1'")
    assert count(conn, office, "B", 4) == (0, 0)


def test_checked_in_dot_sits_inside_the_section(conn, office):
    go_inside(conn)
    crowd.add_checkin(conn, office, VID, "G", at())
    heat = crowd.heat_points(conn, NOW, office)
    poly = next(z for z in office["zones"] if z["id"] == "G")["polygon"]
    assert len(heat) == 1 and heat[0][2] == "G" and crowd.point_in_polygon(heat[0][0], heat[0][1], poly)
    assert crowd.heat_points(conn, NOW, office) == heat           # same spot every refresh, no jumping


def test_unknown_zone_or_visitor(conn, office):
    with pytest.raises(ValueError):
        crowd.add_checkin(conn, office, VID, "Z", at())
    with pytest.raises(LookupError):
        crowd.add_checkin(conn, office, "v_nobody", "B", at())


def test_old_checkins_are_pruned_and_deleting_data_removes_them(conn, office):
    crowd.add_checkin(conn, office, VID, "B", at())
    crowd.prune_pings(conn, NOW + timedelta(minutes=31))
    assert conn.execute("SELECT COUNT(*) FROM checkins").fetchone()[0] == 0
    crowd.add_checkin(conn, office, VID, "B", at())
    conn.execute("DELETE FROM visitors WHERE id = ?", (VID,))
    assert conn.execute("SELECT COUNT(*) FROM checkins").fetchone()[0] == 0


def test_checkin_api_and_qr(client):
    vid = "v_checkin_api_0001"
    assert client.post("/api/visitors", json={"id": vid, "location_opt_in": False}).status_code == 200
    zone = client.get("/api/site").json()["zones"][0]["id"]
    url = client.get(f"/api/zones/{zone}/checkin-url").json()["url"]
    assert url.endswith(f"/visitor/?checkin={zone}#/checkin/{zone}")
    svg = client.get(f"/api/zones/{zone}/checkin.svg")
    assert svg.status_code == 200 and "<svg" in svg.text
    assert client.get("/api/zones/NOPE/checkin.svg").status_code == 404
    r = client.post("/api/checkins", json={"visitor_id": vid, "zone_id": zone})   # no location sharing needed
    assert r.status_code == 200 and r.json()["zone"] == zone and r.json()["counted"] is False
    assert client.post("/api/checkins", json={"visitor_id": vid, "zone_id": "NOPE"}).status_code == 400
    assert client.post("/api/checkins", json={"visitor_id": "v_nobody", "zone_id": zone}).status_code == 404
    assert "checkins_today" in client.get("/api/dashboard").json()
    assert client.get("/setup/checkin.html").status_code == 200
