"""On-site hardware: device keys, sensor counts in the crowd picture, gate devices, and demo controls switched off."""
from datetime import timedelta

import pytest

from app import config, crowd, db, devices, report


@pytest.fixture
def campus(conn):
    db.load_site(conn, config.DATA_DIR / "campus.json")
    return conn, db.site_bundle(conn), db.local_now().replace(hour=12, minute=0, second=0)


def add(conn, site, did, kind, now, **kw):
    key = devices.register(conn, site, did, kind, did, db.iso(now), **kw)
    d = devices.authenticate(conn, f"Bearer {key}")
    assert d["id"] == did
    return d


def send(conn, d, now, mid, **values):
    return devices.add_readings(conn, d, [{"message_id": mid, **values}], now)[0]["result"]


def zone(conn, site, now, zid):
    return next(z for z in crowd.zone_estimates(conn, now, site) if z["id"] == zid)


# ---------------------------------------------------------------- set-up and keys
def test_only_the_right_key_works_and_it_is_not_stored(campus):
    conn, site, now = campus
    key = devices.register(conn, site, "CAM1", "occupancy", "Camera", db.iso(now), area="B")
    assert devices.authenticate(conn, f"Bearer {key}")["id"] == "CAM1"
    for wrong in (None, "", key, f"Bearer {key}x", "Bearer CAM1.", "Bearer CAM1", f"Bearer NOPE.{key.split('.')[1]}"):
        assert devices.authenticate(conn, wrong) is None
    assert key.split(".", 1)[1] not in str([tuple(r) for r in conn.execute("SELECT * FROM devices")])
    assert "key_hash" not in devices.status(conn, now)[0]
    second = devices.new_key(conn, "CAM1", db.iso(now))
    assert devices.authenticate(conn, f"Bearer {key}") is None and devices.authenticate(conn, f"Bearer {second}")
    devices.set_enabled(conn, "CAM1", False, db.iso(now))
    assert devices.authenticate(conn, f"Bearer {second}") is None and devices.status(conn, now) == []


@pytest.mark.parametrize("did, kind, kw", [
    ("bad id", "occupancy", {"area": "B"}), ("D", "radar", {"area": "B"}), ("D", "occupancy", {"area": "NOPE"}),
    ("D", "occupancy", {}), ("D", "occupancy", {"area": "A", "other_area": "B"}),
    ("D", "flow", {"area": "A", "other_area": "A"}), ("D", "gate", {"scanner_id": "SC99"}), ("D", "gate", {})])
def test_bad_set_up_is_refused(campus, did, kind, kw):
    conn, site, now = campus
    with pytest.raises(devices.DeviceError):
        devices.register(conn, site, did, kind, "", db.iso(now), **kw)


# ---------------------------------------------------------------- counts
def test_sensor_count_drives_the_level_advice_alert_and_report(campus):
    conn, site, now = campus
    assert zone(conn, site, now, "B")["source"] == "phones"
    cap = zone(conn, site, now, "B")["capacity"]
    d = add(conn, site, "CAM1", "occupancy", now, area="B")
    assert send(conn, d, now, "m1", count=int(cap * 0.9)) == "accepted"
    z = zone(conn, site, now, "B")
    assert (z["count"], z["level"], z["source"], z["degraded"], z["phones"]) == (int(cap * 0.9), "red", "sensors", False, 0)
    snap = crowd.dashboard(conn, site, now)
    assert [a["kind"] for a in snap["new_alerts"]] == ["zone_red"] and snap["devices"][0]["status"] == "online"
    assert next(v for v in crowd.visitor_crowd(conn, site, now)["zones"] if v["id"] == "B")["level"] == "red"
    report.record(conn, snap)
    day = report.daily(conn, site, now.date().isoformat())
    assert next(r for r in day["zones"] if r["id"] == "B")["peak"] == int(cap * 0.9)


def test_sensors_in_one_area_add_up_and_never_hide_phones(campus):
    conn, site, now = campus
    a, b = (add(conn, site, i, "occupancy", now, area="B") for i in ("CAM1", "CAM2"))
    send(conn, a, now, "1", count=1)
    send(conn, b, now, "1", count=2)
    assert zone(conn, site, now, "B")["count"] == 3
    spot = site["paths"]["nodes"]["IB2"]
    for i in range(5):
        conn.execute("INSERT INTO visitors (id, created_at, location_opt_in) VALUES (?, ?, 1)", (f"v_{i}", db.iso(now)))
        crowd.add_ping(conn, site, f"v_{i}", spot["x"], spot["y"], "gps", db.iso(now))
    z = zone(conn, site, now, "B")
    assert z["count"] == z["phones"] == 5


def test_building_sensor_counts_for_the_building_and_its_zone(campus):
    conn, site, now = campus
    sub = site["subzones"][0]
    send(conn, add(conn, site, "CAM1", "occupancy", now, area=sub["id"]), now, "1", count=17)
    snap = crowd.dashboard(conn, site, now)
    assert next(s for s in snap["subzones"] if s["id"] == sub["id"])["count"] == 17
    z = next(z for z in snap["zones"] if z["id"] == sub["parent"])
    assert z["count"] == 17 and z["source"] == "sensors"


def test_door_counter_resends_late_days_and_correction(campus):
    conn, site, now = campus
    d = add(conn, site, "DOOR", "flow", now, area="B")
    assert send(conn, d, now, "1", **{"in": 10, "out": 2}) == "accepted"
    assert send(conn, d, now, "1", **{"in": 10, "out": 2}) == "duplicate"
    assert zone(conn, site, now, "B")["count"] == 8
    send(conn, d, now, "2", out=50)                                       # missed some entries: never below zero
    assert zone(conn, site, now, "B")["count"] == 0
    send(conn, d, now, "3", **{"in": 4})
    send(conn, d, now, "4", at=db.iso(now - timedelta(days=1)), **{"in": 99})      # saved yesterday, sent today
    assert zone(conn, site, now, "B")["count"] == 4
    devices.set_flow_count(conn, site, "B", 30, db.iso(now))
    assert zone(conn, site, now, "B")["count"] == 30
    tomorrow = now + timedelta(days=1)
    assert zone(conn, site, tomorrow, "B")["count"] == 0                  # a new day starts empty
    send(conn, d, tomorrow, "5", **{"in": 1})
    assert zone(conn, site, tomorrow, "B")["count"] == 1


def test_door_between_two_areas_moves_people(campus):
    conn, site, now = campus
    front = add(conn, site, "FRONT", "flow", now, area="A")
    inner = add(conn, site, "INNER", "flow", now, area="B", other_area="A")
    send(conn, front, now, "1", **{"in": 10})
    send(conn, inner, now, "1", **{"in": 4, "out": 1})
    assert zone(conn, site, now, "A")["count"] == 7 and zone(conn, site, now, "B")["count"] == 3


def test_old_and_future_readings(campus):
    conn, site, now = campus
    d = add(conn, site, "CAM1", "occupancy", now, area="B")
    send(conn, d, now, "new", count=20)
    assert send(conn, d, now, "old", count=5, at=db.iso(now - timedelta(minutes=3))) == "accepted"
    assert zone(conn, site, now, "B")["count"] == 20                      # saved readings don't replace the latest
    utc = (now + timedelta(seconds=1)).astimezone(db.timezone.utc).isoformat().replace("+00:00", "Z")
    assert send(conn, d, now, "utc", count=21, at=utc) == "accepted"      # any time zone; small clock differences are fine
    assert zone(conn, site, now, "B")["count"] == 21
    assert send(conn, d, now, "ahead", count=1, at=db.iso(now + timedelta(hours=1))) == "rejected"
    assert send(conn, d, now, "junk", count=1, at="yesterday") == "rejected"
    assert send(conn, d, now, "wrong", **{"in": 1}) == "rejected"


def test_dead_sensor_raises_an_alert_and_does_not_empty_the_zone(campus):
    conn, site, now = campus
    d = add(conn, site, "CAM1", "occupancy", now, area="B")
    assert crowd.dashboard(conn, site, now)["new_alerts"] == []           # registered, never connected: no alert
    cap = zone(conn, site, now, "B")["capacity"]
    send(conn, d, now, "1", count=cap)
    crowd.dashboard(conn, site, now)
    later = now + timedelta(minutes=3)
    snap = crowd.dashboard(conn, site, later)
    z = next(z for z in snap["zones"] if z["id"] == "B")
    assert z["level"] == "red" and z["degraded"]                          # power cut: still shown as crowded
    assert [a["kind"] for a in snap["new_alerts"]] == ["device_offline"]
    assert crowd.dashboard(conn, site, later)["new_alerts"] == []         # said once
    much_later = now + timedelta(minutes=11)
    assert zone(conn, site, much_later, "B")["source"] == "phones"        # too old to use
    devices.heartbeat(conn, "CAM1", db.iso(much_later))
    crowd.dashboard(conn, site, much_later)
    assert not [a for a in crowd.alert_list(conn) if a["kind"] == "device_offline" and not a["resolved_at"]]


# ---------------------------------------------------------------- over HTTP
@pytest.fixture
def site_client(client):
    client.post("/api/demo/reset")
    conn = client.app.state.only.db
    keys = []

    def make(kind, **kw):
        did = f"T{len(keys)}"
        with conn:
            keys.append(devices.register(conn, client.app.state.only.site, did, kind, did, db.now(), **kw))
        return {"Authorization": f"Bearer {keys[-1]}"}

    yield client, make
    client.post("/api/demo/reset")


def ticket(client, vid):
    client.post("/api/visitors", json={"id": vid})
    return client.post("/api/tickets", json={"visitor_id": vid}).json()["qr"]


def test_readings_api(site_client):
    client, make = site_client
    cam, gate = make("occupancy", area="A"), make("gate", scanner_id="SC1")
    body = {"readings": [{"message_id": "1", "count": 12}]}
    assert client.post("/api/device/readings", json=body).status_code == 401
    assert client.post("/api/device/readings", json=body, headers={"Authorization": "Bearer X.y"}).status_code == 401
    assert client.post("/api/device/readings", json=body, headers=gate).status_code == 403
    r = client.post("/api/device/readings", json=body, headers=cam).json()
    assert r["results"] == [{"message_id": "1", "result": "accepted"}] and r["entry_on_hold"] is False
    assert client.post("/api/device/readings", json=body, headers=cam).json()["results"][0]["result"] == "duplicate"
    snap = client.get("/api/dashboard").json()
    assert next(z for z in snap["zones"] if z["id"] == "A")["count"] == 12
    for bad in ({"readings": []}, {"readings": [{"message_id": "2", "count": -1}]}, {"readings": [{"count": 1}]}):
        assert client.post("/api/device/readings", json=bad, headers=cam).status_code == 422
    assert client.post("/api/device/scan", json={"direction": "entry", "qr": "x"}, headers=cam).status_code == 403


def test_turnstile_opens_for_good_tickets_and_obeys_the_control_room(site_client):
    client, make = site_client
    gate = make("gate", scanner_id="SC1")

    def scan(qr, direction="entry"):
        return client.post("/api/device/scan", json={"direction": direction, "qr": qr}, headers=gate).json()

    first, second = ticket(client, "v_turnstile_1"), ticket(client, "v_turnstile_2")
    assert scan(first)["open"] is True
    again = scan(first)
    assert again["open"] is False and again["reason"] == "already_used"
    assert scan("rubbish")["open"] is False

    hold = client.post("/api/actions", json={"kind": "hold_entry"}).json()
    assert scan(second)["result"] == "held"
    assert client.post("/api/device/heartbeat", headers=gate).json()["entry_on_hold"] is True
    client.post(f"/api/actions/{hold['id']}/end")
    assert scan(second)["open"] is True                                   # the hold didn't use up the ticket

    em = client.post("/api/actions", json={"kind": "emergency"}).json()
    assert scan(ticket(client, "v_turnstile_3"))["open"] is False
    assert scan("rubbish", "exit")["open"] is True                        # nobody is kept in during an emergency
    assert client.post("/api/device/heartbeat", headers=gate).json()["emergency"]["id"] == em["id"]
    client.post(f"/api/actions/{em['id']}/end")
    assert scan("rubbish", "exit")["open"] is False
    assert next(s for s in client.get("/api/dashboard").json()["scanners"] if s["id"] == "SC1")["status"] == "online"


def test_gate_device_uploads_scans_saved_offline(site_client):
    client, make = site_client
    gate = make("gate", scanner_id="SC1")
    qr = ticket(client, "v_saved_1")
    saved = [{"direction": "entry", "qr": qr, "scanned_at": db.now()}]
    r = client.post("/api/device/scans/batch", json={"scans": saved}, headers=gate).json()["results"][0]
    assert r["result"] == "accepted" and r["offline"] is True and r["scanner_id"] == "SC1"
    saved[0]["scanned_at"] = "2099-01-01T00:00:00+05:30"
    assert client.post("/api/device/scans/batch", json={"scans": saved}, headers=gate).status_code == 400


def test_demo_controls_do_not_exist_on_a_real_site(client, monkeypatch):
    monkeypatch.setattr(config, "DEMO", False)
    assert client.get("/api/dashboard").json()["demo"] is False
    assert client.get("/api/demo/status").status_code == 404
    assert client.post("/api/demo/reset").status_code == 404
    assert client.post("/api/demo/sim", json={"action": "start"}).status_code == 404
    assert client.post("/api/demo/scenario", json={"name": "festival_rush"}).status_code == 404
