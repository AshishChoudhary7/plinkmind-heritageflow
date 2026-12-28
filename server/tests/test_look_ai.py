"""The first look with the networks (look_ai.py): everything around them, with look.py's own spots standing in for theirs, so that it
runs without the model files. How well the networks themselves see is measured on real pictures, not here."""
import base64
import math

import pytest

cv2 = pytest.importorskip("cv2")
import numpy as np  # noqa: E402

from app import config, look, look_ai  # noqa: E402
from test_look import around, floor, hall  # noqa: E402, F401


@pytest.fixture
def stand_in(monkeypatch):
    def spots(img):
        pts, d, *_ = look.features_of(cv2.cvtColor(img, cv2.COLOR_BGR2GRAY) if img.ndim == 3 else img, 400)
        return pts[:400], d[:400]
    monkeypatch.setattr(look_ai, "spots", spots)
    monkeypatch.setattr(look_ai, "pairs", lambda a, da, sa, b, db, sb: look.similar(da, db, .85))
    monkeypatch.setattr(look_ai, "warm", lambda: None)
    monkeypatch.setattr(look_ai, "available", lambda: True)


def scan(floor, lying=False):  # noqa: F811
    """The scan's pictures with their places; lying: as an iPhone films them, on their side."""
    b, (frames, spots, width) = floor
    poses, _, _ = look.straighten(frames, spots, width, b.aspect)
    if not lying:
        return frames, poses
    out = []
    for f, (C, R) in zip(frames, poses):
        im = cv2.rotate(cv2.imdecode(np.frombuffer(f["jpeg"], np.uint8), 1), cv2.ROTATE_90_COUNTERCLOCKWISE)
        out.append((dict(f, jpeg=cv2.imencode(".jpg", im)[1].tobytes()), (C, R @ np.array([[0, 1.0, 0], [-1, 0, 0], [0, 0, 1]]).T)))
    return [o[0] for o in out], [o[1] for o in out]


@pytest.mark.parametrize("lying", [False, True])
def test_a_look_is_found_with_what_the_networks_saw(floor, hall, stand_in, tmp_path, lying):  # noqa: F811
    b, _ = floor
    look_ai.build(*scan(floor, lying)).save(tmp_path / "ai.npz")
    p = look_ai.Places.load(tmp_path / "ai.npz")
    assert np.isfinite(p.xyz[:, 0]).mean() > .1            # this scan is sparse: few spots are seen three times
    found = 0
    for node, heading in (("HC", 20), ("HL", 200), ("HR", -60)):
        x, z = b.nodes[node]
        shots = around(b, x, z, heading, 0, np.random.default_rng(3))
        pics = [dict(zip(("pts", "d", "w", "h"), look.features(j, 1200)), q=q) for j, q in shots]
        g = p.where(hall, pics, [j for j, _ in shots])
        if g:
            found += 1
            assert math.hypot(g["position"][0] - x, g["position"][2] - z) < 1
    assert found >= 2


def test_a_picture_is_looked_at_only_once(floor, stand_in, monkeypatch):  # noqa: F811
    frames, poses = scan(floor)
    p, asked = look_ai.build(frames[:12], poses[:12]), []
    real = look_ai.pairs
    monkeypatch.setattr(look_ai, "pairs", lambda *a: asked.append(1) or real(*a))
    p.sets(frames[3]["jpeg"])
    n = len(asked)
    assert 0 < n <= look_ai.COMPARE
    p.sets(frames[3]["jpeg"])
    assert len(asked) == n


def test_without_the_model_files_the_old_way_is_used(client, floor, hall, tmp_path, monkeypatch):  # noqa: F811
    monkeypatch.setattr(config, "DATA_DIR", tmp_path)
    monkeypatch.setattr(look_ai, "FOLDER", tmp_path / "nothing")
    client.post("/api/look/scan")
    at = next((tmp_path / "look").iterdir()) / "main"
    hall.save(at / "map.npz")
    (at / "ai.npz").write_bytes(b"not read without the networks")
    assert not look_ai.available() and client.get("/api/look").json()["ai"] is False
    b, _ = floor
    shots = around(b, *b.nodes["HC"], 20, 77, np.random.default_rng(8))
    ask = {"pictures": [{"jpeg": base64.b64encode(j).decode(), "q": q} for j, q in shots]}
    assert client.post("/api/look/where", json=ask).json()["found"]


def test_a_moved_chair_counts_less_than_the_wall_behind_it():
    t = look.trust(np.array([[0, 2.2, 0], [0, .5, 0], [0, 0, 0]], float))
    assert t[0] == 1 and t[1] < .3 and t[2] < .5
