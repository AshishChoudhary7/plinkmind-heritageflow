"""Emergency mode: one button in the control room stops entry, tells every phone to leave, and ends cleanly."""
import random
from datetime import datetime, timedelta

from app import crowd, db, scans
from app import tickets as tk
from app.simulator import Simulator

START = datetime.fromisoformat("2026-11-28T11:00:00+05:30")


def scan_in(client, vid):
    client.post("/api/visitors", json={"id": vid, "location_opt_in": True})
    t = client.post("/api/tickets", json={"visitor_id": vid}).json()
    r = client.post("/api/scans", json={"scanner_id": "SC1", "direction": "entry", "qr": t["qr"]}).json()
    assert r["result"] == "accepted"
    return t


def test_emergency_stops_entry_and_lets_people_out(client):
    client.post("/api/demo/reset")
    inside = scan_in(client, "v_em_inside_01")
    a = client.post("/api/actions", json={"kind": "emergency", "payload": {"message": "Fire drill: leave by the main door"}}).json()
    assert a["payload"]["message"] == "Fire drill: leave by the main door"

    # visitors' phones hear about it on the crowd feed; entry counts as on hold
    vc = crowd.visitor_crowd(client.app.state.only.db, client.app.state.only.site, db.local_now())
    assert vc["emergency"]["message"] == "Fire drill: leave by the main door" and vc["entry_on_hold"] is True
    # gate phones hear about it on their heartbeat
    assert client.post("/api/scanners/SC1/heartbeat").json()["emergency"]["id"] == a["id"]

    # a new arrival is turned away, and it isn't recorded as a bad ticket
    client.post("/api/visitors", json={"id": "v_em_late_01"})
    late = client.post("/api/tickets", json={"visitor_id": "v_em_late_01"}).json()
    before = client.app.state.only.db.execute("SELECT COUNT(*) FROM scans").fetchone()[0]
    r = client.post("/api/scans", json={"scanner_id": "SC1", "direction": "entry", "qr": late["qr"]}).json()
    assert r["result"] == "rejected" and r["emergency"] and "Emergency" in r["message"]
    assert client.app.state.only.db.execute("SELECT COUNT(*) FROM scans").fetchone()[0] == before
    # people already inside can still leave
    exit_scanner = next(s["id"] for s in client.get("/api/site").json()["scanners"]
                        if s["gate_id"] == client.get("/api/site").json()["gates"][0]["id"])
    out = client.post("/api/scans", json={"scanner_id": exit_scanner, "direction": "exit", "qr": inside["qr"]}).json()
    assert out["result"] == "accepted"

    # end it: back to normal, the late visitor's pass still works
    assert client.post(f"/api/actions/{a['id']}/end").status_code == 200
    assert client.post("/api/scanners/SC1/heartbeat").json()["emergency"] is None
    r = client.post("/api/scans", json={"scanner_id": "SC1", "direction": "entry", "qr": late["qr"]}).json()
    assert r["result"] == "accepted"
    client.post("/api/demo/reset")


def test_default_message_and_only_one_at_a_time(conn):
    db.load_site(conn)
    with conn:
        first = crowd.start_action(conn, "emergency", {}, START.isoformat())
        second = crowd.start_action(conn, "emergency", {"message": "  "}, START.isoformat())
    assert first["payload"]["message"] == crowd.EMERGENCY_MESSAGE == second["payload"]["message"]
    assert crowd.emergency(conn)["id"] == second["id"]
    assert [a["kind"] for a in crowd.active_actions(conn)] == ["emergency"]


def test_simulated_crowd_leaves_during_an_emergency(conn):
    db.load_site(conn)
    site = db.site_bundle(conn)
    sim = Simulator(conn, tk.Signer(), site, random.Random(3))
    now = START
    sim.start(now)
    for _ in range(300):
        now += timedelta(seconds=1)
        sim.tick(now)
    before = scans.occupancy(conn, now.date().isoformat())["inside_now"]
    assert before > 20
    with conn:
        crowd.start_action(conn, "emergency", {}, now.isoformat())
    for _ in range(240):
        now += timedelta(seconds=1)
        sim.tick(now)
    after = scans.occupancy(conn, now.date().isoformat())["inside_now"]
    assert after < before * 0.1          # nearly everyone is out within 4 minutes, and nobody new came in


def test_old_database_is_upgraded_and_keeps_its_actions(tmp_path):
    path = tmp_path / "old.db"
    c = db.connect(str(path))
    old_schema = db.SCHEMA.read_text(encoding="utf-8").replace(",'emergency'", "")
    c.executescript(old_schema)
    c.execute("INSERT INTO staff_actions (kind, payload_json, created_at) VALUES ('hold_entry', '{}', 't')")
    c.commit()
    db.init_schema(c)                     # what a server start does
    db.load_site(c)
    with c:
        crowd.start_action(c, "emergency", {}, START.isoformat())
    assert [a["kind"] for a in crowd.active_actions(c)] == ["hold_entry", "emergency"]
    c.close()
