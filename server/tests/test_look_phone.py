"""What real phones do to "Look": other lenses, sensors that don't agree, and watching a test from the server computer."""
import base64
import math

import pytest

cv2 = pytest.importorskip("cv2")
import numpy as np  # noqa: E402

from app import config, look, look_watch  # noqa: E402
from test_look import around, find, floor, hall  # noqa: E402, F401


def test_an_ultra_wide_lens_is_recognised_and_not_mistaken(floor, hall):  # noqa: F811
    """Safari may hand over the ultra-wide camera: everything looks smaller. It must neither be missed nor put somewhere else."""
    b, _ = floor
    rng, found = np.random.default_rng(3), 0
    for node, heading in (("HC", 20), ("HL", 200), ("HR", -60)):
        x, z = b.nodes[node]
        shots = []
        for jpg, q in around(b, x, z, heading, 0, rng):
            im = cv2.imdecode(np.frombuffer(jpg, np.uint8), 0)
            small = cv2.resize(im, None, fx=.6, fy=.6, interpolation=cv2.INTER_AREA)
            out = np.full_like(im, 128)
            y0, x0 = (im.shape[0] - small.shape[0]) // 2, (im.shape[1] - small.shape[1]) // 2
            out[y0:y0 + small.shape[0], x0:x0 + small.shape[1]] = small
            shots.append((cv2.imencode(".jpg", out)[1].tobytes(), q))
        a = find(hall, shots)
        if a:
            found += 1
            assert math.hypot(a["position"][0] - x, a["position"][2] - z) < 1 and a["focal"] < 0.55
    assert found >= 1


def test_a_failed_look_says_why(floor, hall):  # noqa: F811
    b, _ = floor
    pics = []
    for jpg, _q in around(b, *b.nodes["HC"], 20, 0, np.random.default_rng(3)):
        pts, d, w, h, _ = look.features(jpg)
        pics.append({"pts": pts, "d": d, "w": w, "h": h, "q": [math.sin(math.pi / 4), 0, 0, math.cos(math.pi / 4)]})       # sensors that say "lying flat"
    why = {}
    assert hall.find(pics, why=why) is None
    assert why["reason"] == "the motion sensors disagree with the picture"


def test_watching_a_phone_is_off_by_default_and_private(client, floor, tmp_path, monkeypatch):  # noqa: F811
    monkeypatch.setattr(config, "DATA_DIR", tmp_path)
    look_watch._tests.clear()
    jpg = base64.b64encode(floor[1][0][0]["jpeg"]).decode()
    say = {"phone": "abcd1234", "jpeg": jpg, "state": {"stage": "looking around"}, "events": [{"what": "x"}]}
    assert client.get("/api/look/watch").json() == {"on": False}
    assert client.post("/api/look/watch/phone", json=say).json() == {"on": False} and not list(tmp_path.rglob("*.jpg"))      # nothing is kept
    for method, path in (("post", "start"), ("post", "stop"), ("delete", "recordings"), ("get", "state"), ("get", "picture/abcd1234.jpg")):
        assert getattr(client, method)("/api/look/watch/" + path).status_code == 403, "only from the server computer"
    monkeypatch.setattr(look_watch, "here_only", lambda request: None)
    assert client.post("/api/look/watch/start").status_code == 200
    assert client.post("/api/look/watch/phone", json=say).json() == {"on": True}
    site = next(iter(look_watch._tests))
    look_watch.saw(site, "abcd1234", [b"\xff\xd8x"], {"q": []}, {"found": False, "why": {"reason": "r"}}, .5)
    look_watch.saw(site, "not a phone", [b"\xff\xd8x"], {}, {"found": False}, .5)
    s = client.get("/api/look/watch/state").json()
    assert s["on"] and [p["phone"] for p in s["phones"]] == ["abcd1234"] and s["phones"][0]["looks"][0]["answer"]["why"]["reason"] == "r"
    assert client.get("/api/look/watch/picture/abcd1234.jpg").status_code == 200
    assert client.post("/api/look/watch/phone", json=dict(say, phone="NOT OK")).status_code == 422
    assert len(list(tmp_path.rglob("log.jsonl"))) == 1 and len(list(tmp_path.rglob("*.jpg"))) == 2
    look_watch._tests[site].began -= 3600                                     # it stops by itself
    assert client.get("/api/look/watch").json() == {"on": False}
    client.delete("/api/look/watch/recordings")
    assert not list(tmp_path.rglob("*.jpg"))


def seen(jpg, q):
    pts, d, w, h, _ = look.features(jpg, 1200)
    return {"pts": pts, "d": d, "w": w, "h": h, "q": q}


def test_a_phone_that_was_just_lost_is_found_close_by(floor, hall):  # noqa: F811
    """One picture is enough when the last place, the direction and the lens are known; and a wrong last place isn't confirmed."""
    b, _ = floor
    x, z = b.nodes["HC"]
    shots = around(b, x, z, 20, 0, np.random.default_rng(3))
    a = find(hall, shots)
    ok = 0
    for jpg, q in shots:
        g = hall.nearby([seen(jpg, q)], [x + 1.2, 1.5, z - .9], a["turn"] + .03, a["focal"], 3)
        if g:
            ok += 1
            assert math.hypot(g["position"][0] - x, g["position"][2] - z) < .4
    assert ok >= 2
    far = b.nodes["RG"]
    assert all(hall.nearby([seen(j, q)], [far[0], 1.5, far[1]], a["turn"], a["focal"], 2) is None for j, q in shots)
