"""Walkway network and simulated walks for real phones."""
import random

import pytest

from app import db
from app.walkers import Walker, shortest_path


def test_site_bundle_has_walkways_and_junctions(client):
    s = client.get("/api/site").json()
    assert len(s["paths"]["nodes"]) >= 15 and len(s["paths"]["edges"]) >= 15
    assert all(m.get("node") in s["paths"]["nodes"] for m in s["monuments"])
    assert {g["id"]: g["node"] for g in s["gates"]} == {"G1": "N01", "G2": "N21"}
    assert "attach" not in s["paths"]


def test_every_monument_reachable_from_the_gate(client):
    s = client.get("/api/site").json()
    for m in s["monuments"]:
        route = shortest_path(s["paths"], "N01", m["node"])
        assert route[0] == "N01" and route[-1] == m["node"], m["id"]


def test_unknown_junction_is_rejected():
    import json
    data = json.loads(open(db.config.SITE_FILE, encoding="utf-8").read())
    data["paths"]["edges"].append(["N01", "N99"])
    with pytest.raises(db.SiteDataError, match="unknown junction"):
        db.validate_site(data)


def test_walker_moves_along_walkways_and_visits_monuments(client):
    s = client.get("/api/site").json()
    w = Walker("v_x", s, random.Random(3), True)
    start = (w.x, w.y)
    seen = set()
    for _ in range(600):
        w.step(1.0)
        if w.position()["at_monument"]:
            seen.add(w.node)
        assert 0 <= w.x <= 1 and 0 <= w.y <= 1
    assert (w.x, w.y) != start
    assert len(seen) >= 2


@pytest.fixture
def phone_walks(monkeypatch):
    """The investor-demo walk of real phones is off in the live copy; these tests switch it on."""
    from app import config
    monkeypatch.setattr(config, "PHONE_WALKS", True)


def scan_in(client, vid, opt_in=True):
    client.post("/api/visitors", json={"id": vid, "location_opt_in": opt_in})
    t = client.post("/api/tickets", json={"visitor_id": vid}).json()
    r = client.post("/api/scans", json={"scanner_id": "SC1", "direction": "entry", "qr": t["qr"]}).json()
    assert r["result"] == "accepted"
    return t


def test_real_phone_starts_walking_after_entry_and_stops_after_exit(client, phone_walks):
    client.post("/api/demo/reset")
    vid = "v_phone_walk_01"
    assert client.get(f"/api/visitors/{vid}/position").status_code == 404
    t = scan_in(client, vid)
    sim = client.app.state.only.sim
    from datetime import datetime, timedelta
    now = datetime.fromisoformat("2026-11-22T10:00:00+05:30")
    for i in range(20):
        sim.tick_phones(now + timedelta(seconds=i))
    pos = client.get(f"/api/visitors/{vid}/position").json()
    assert pos["simulated"] is True and 0 <= pos["x"] <= 1
    assert client.get("/api/dashboard").json()["phones"][0]["id"] == vid[-4:]
    pings = client.app.state.only.db.execute("SELECT COUNT(*) FROM pings WHERE visitor_id = ?", (vid,)).fetchone()[0]
    assert pings >= 3
    client.post("/api/scans", json={"scanner_id": "SC3", "direction": "exit", "qr": t["qr"]})
    assert client.get(f"/api/visitors/{vid}/position").status_code == 404
    client.post("/api/demo/reset")


def test_phone_without_location_sharing_is_not_shown_or_tracked(client, phone_walks):
    client.post("/api/demo/reset")
    vid = "v_phone_private1"
    scan_in(client, vid, opt_in=False)
    sim = client.app.state.only.sim
    from datetime import datetime, timedelta
    now = datetime.fromisoformat("2026-11-22T10:00:00+05:30")
    for i in range(10):
        sim.tick_phones(now + timedelta(seconds=i))
    assert client.get(f"/api/visitors/{vid}/position").status_code == 200      # the visitor still sees themself
    assert client.get("/api/dashboard").json()["phones"] == []                  # the control room doesn't
    assert client.app.state.only.db.execute("SELECT COUNT(*) FROM pings WHERE visitor_id = ?", (vid,)).fetchone()[0] == 0
    client.post("/api/demo/reset")


def test_live_copy_does_not_invent_walks_for_real_phones(client):
    client.post("/api/demo/reset")
    vid = "v_phone_nowalk_1"
    scan_in(client, vid)
    assert client.get(f"/api/visitors/{vid}/position").status_code == 404
    assert vid not in client.app.state.only.sim.phones
