"""Crowd simulator, zone levels, alerts and staff actions (Step 3)."""
import random
from datetime import datetime, timedelta

import pytest

from app import crowd, db, scans
from app import tickets as tk
from app.simulator import Simulator

START = datetime.fromisoformat("2026-11-22T10:00:00+05:30")


@pytest.fixture
def world(conn):
    db.load_site(conn)
    site = db.site_bundle(conn)
    sim = Simulator(conn, tk.Signer(), site, random.Random(7))
    clock = {"now": START}

    def run(seconds):
        for _ in range(seconds):
            clock["now"] += timedelta(seconds=1)
            sim.tick(clock["now"])

    def levels():
        return {z["id"]: z for z in crowd.zone_estimates(conn, clock["now"], site)}

    return conn, site, sim, clock, run, levels


# ---------------------------------------------------------------- geometry and levels
def test_point_in_polygon_and_zone_lookup(world):
    _, site, *_ = world
    assert crowd.zone_of(0.6, 0.55, site["zones"]) == "A"
    assert crowd.zone_of(0.5, 0.2, site["zones"]) == "C"
    assert crowd.zone_of(0.98, 0.02, site["zones"]) is None
    rng = random.Random(1)
    for z in site["zones"]:
        for _ in range(50):
            x, y = crowd.random_point(z["polygon"], rng)
            assert crowd.zone_of(x, y, site["zones"]) == z["id"]


@pytest.mark.parametrize("pct, want", [(0, "green"), (59.9, "green"), (60, "amber"), (79.9, "amber"),
                                       (80, "red"), (130, "red")])
def test_crowd_level_thresholds(pct, want):
    assert crowd.level(pct, 60, 80) == want


# ---------------------------------------------------------------- simulator scenarios
def test_normal_day_is_mostly_green_never_red(world):
    """Tour groups make short busy moments (amber), but a normal day never turns red."""
    conn, site, sim, clock, run, levels = world
    sim.start(clock["now"])
    samples = []
    for _ in range(18):
        run(10)
        samples += [z["level"] for z in levels().values()]
    assert "red" not in samples
    assert samples.count("green") / len(samples) >= 0.8
    assert 300 < len(sim.visitors) < 800


def test_festival_rush_stays_red_until_staff_act(world):
    conn, site, sim, clock, run, levels = world
    sim.start(clock["now"])
    run(60)
    sim.set_scenario("festival_rush")
    run(100)
    reds = 0
    for _ in range(12):                       # the next two minutes, with no staff action
        run(10)
        reds += levels()["A"]["level"] == "red"
    assert reds >= 10


def test_festival_rush_turns_zone_a_red_and_advice_brings_it_down(world):
    conn, site, sim, clock, run, levels = world
    sim.start(clock["now"])
    run(60)
    sim.set_scenario("festival_rush")
    run(120)
    assert levels()["A"]["level"] == "red"
    with conn:
        crowd.start_action(conn, "recommend_zone", {"zone": "C"}, clock["now"].isoformat())
    run(90)
    lv = levels()
    assert lv["A"]["pct"] < 80                 # out of red
    assert lv["C"]["level"] != "red"           # advice didn't just move the jam


def test_hold_entry_stops_arrivals(world):
    conn, site, sim, clock, run, levels = world
    sim.start(clock["now"], warm=False)
    with conn:
        crowd.start_action(conn, "hold_entry", {}, clock["now"].isoformat())
    run(30)
    assert len(sim.visitors) == 0


def test_sim_uses_real_gate_logic(world):
    conn, site, sim, clock, run, levels = world
    sim.start(clock["now"], warm=False)
    run(400)
    rows = dict(conn.execute("SELECT direction, COUNT(*) FROM scans WHERE result='accepted' GROUP BY direction").fetchall())
    assert rows["entry"] > 500 and rows["exit"] > 100
    assert conn.execute("SELECT COUNT(*) FROM scans WHERE result='rejected'").fetchone()[0] == 0
    inside = conn.execute("SELECT COUNT(*) FROM tickets WHERE status='inside'").fetchone()[0]
    assert inside == len(sim.visitors)
    assert conn.execute("SELECT COUNT(*) FROM visitors WHERE source != 'sim'").fetchone()[0] == 0


def test_gate_offline_queues_then_uploads(world):
    conn, site, sim, clock, run, levels = world
    sim.start(clock["now"], warm=False)
    run(10)
    sim.set_scenario("gate_offline")
    run(30)
    now = clock["now"]
    status = {s["id"]: s["status"] for s in scans.scanner_status(conn, now, now.date().isoformat())}
    assert status["SC2"] == "offline" and status["SC1"] == "online"
    queued = len(sim.offline_queue)
    assert queued > 0
    run(20)                                    # 45 s offline period is over
    assert sim.offline_scanner is None and not sim.offline_queue
    assert conn.execute("SELECT COUNT(*) FROM scans WHERE offline = 1").fetchone()[0] >= queued


def test_reset_clears_everything(world):
    conn, site, sim, clock, run, levels = world
    sim.start(clock["now"])
    run(20)
    sim.reset()
    db.reset_operational(conn)
    assert not sim.running and not sim.visitors
    for t in db.OPERATIONAL_TABLES:
        assert conn.execute(f"SELECT COUNT(*) FROM {t}").fetchone()[0] == 0
    assert conn.execute("SELECT COUNT(*) FROM zones").fetchone()[0] == 3


# ---------------------------------------------------------------- alerts
def test_alerts_open_and_resolve(world):
    conn, site, sim, clock, run, levels = world
    zones = [{"id": "A", "name": "Palace Courtyard", "capacity": 600, "count": 500, "pct": 83.3, "level": "red"}]
    scanners = [{"id": "SC2", "label": "Sun Gate - lane 2", "status": "offline"}]
    new = crowd.update_alerts(conn, zones, scanners, "t1")
    assert {a["kind"] for a in new} == {"zone_red", "gate_offline"}
    assert crowd.update_alerts(conn, zones, scanners, "t2") == []          # no duplicates
    zones[0] |= {"pct": 70, "level": "amber"}
    assert [a["kind"] for a in crowd.update_alerts(conn, zones, scanners, "t3")] == ["zone_amber"]
    zones[0] |= {"pct": 20, "level": "green"}
    scanners[0]["status"] = "online"
    crowd.update_alerts(conn, zones, scanners, "t4")
    assert conn.execute("SELECT COUNT(*) FROM alerts WHERE resolved_at IS NULL").fetchone()[0] == 0
    first = conn.execute("SELECT id FROM alerts ORDER BY id LIMIT 1").fetchone()[0]
    assert crowd.acknowledge(conn, first, "t5") and not crowd.acknowledge(conn, first, "t6")


def test_alert_does_not_flap_around_the_line(conn):
    db.load_site(conn)
    z = {"id": "B", "name": "Rampart Walk", "capacity": 400, "count": 322, "pct": 80.5, "level": "red"}
    crowd.update_alerts(conn, [z], [], "t1")
    z |= {"pct": 78.5, "level": "amber"}                       # just under the line: stays red
    assert crowd.update_alerts(conn, [z], [], "t2") == []
    z |= {"pct": 76.0, "level": "amber"}                       # clearly down: switches to amber
    assert [a["kind"] for a in crowd.update_alerts(conn, [z], [], "t3")] == ["zone_amber"]


def test_only_one_recommendation_at_a_time(conn):
    db.load_site(conn)
    crowd.start_action(conn, "recommend_zone", {"zone": "C"}, "t1")
    crowd.start_action(conn, "recommend_zone", {"zone": "B"}, "t2")
    active = crowd.active_actions(conn)
    assert [a["payload"]["zone"] for a in active] == ["B"]
    with pytest.raises(ValueError):
        crowd.start_action(conn, "teleport", {}, "t3")


def test_old_pings_are_deleted(world):
    conn, site, sim, clock, run, levels = world
    sim.start(clock["now"], warm=False)
    run(30)
    assert crowd.prune_pings(conn, clock["now"] + timedelta(minutes=31)) > 0
    assert conn.execute("SELECT COUNT(*) FROM pings").fetchone()[0] == 0


# ---------------------------------------------------------------- API
def test_dashboard_and_demo_api(client):
    assert client.post("/api/demo/reset").status_code == 200
    s = client.post("/api/demo/scenario", json={"name": "festival_rush"}).json()
    assert s["running"] and s["scenario"] == "festival_rush" and s["inside"] > 0
    d = client.get("/api/dashboard").json()
    assert {z["id"] for z in d["zones"]} == {"A", "B", "C"}
    assert d["occupancy"]["inside_now"] == s["inside"]
    assert len(d["heat"]) > 0 and d["sim"]["running"]
    assert client.post("/api/demo/scenario", json={"name": "chaos"}).status_code == 422
    a = client.post("/api/actions", json={"kind": "recommend_zone", "payload": {"zone": "C"}}).json()
    assert client.get("/api/actions/active").json()[0]["id"] == a["id"]
    assert client.post("/api/actions", json={"kind": "recommend_zone", "payload": {"zone": "Q"}}).status_code == 400
    assert client.post(f"/api/actions/{a['id']}/end").status_code == 200
    assert client.post("/api/demo/sim", json={"action": "stop"}).json()["running"] is False
    client.post("/api/demo/reset")
    assert client.get("/api/dashboard").json()["occupancy"]["inside_now"] == 0
