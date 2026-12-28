""""Look": finding a phone from its camera, on a made-up version of the BTH floor (fake_floor.py)."""
import base64
import math
import time

import pytest

pytest.importorskip("cv2")
import numpy as np  # noqa: E402

import fake_floor as ff  # noqa: E402
from app import config, look  # noqa: E402

STOPS = ["E01", "HL", "HBL", "HC", "HBR", "HR", "E01", "HC"]          # the main hall only, to keep this quick


@pytest.fixture(scope="module")
def floor():
    b = ff.Building(ff.load_site())
    return b, ff.scan(b, STOPS, drift=0.3, step=1.7, wrong_width=0.9)


@pytest.fixture(scope="module")
def hall(floor):
    b, (frames, spots, width) = floor
    return look.Map(look.build(frames, spots, width, b.aspect))


def around(b, x, z, heading, off, rng, **kw):
    """Four pictures of someone turning on the spot, with what their phone's sensors would say."""
    out = []
    for k in range(4):
        h, pitch = heading + 30 * k, rng.uniform(-10, 5)
        jpg, _, _ = b.photo(x, z, h, pitch, fov=69, rng=rng, **kw)
        a, p = math.radians(h + off), math.radians(pitch)
        out.append((jpg, [math.sin(p / 2) * math.cos(a / 2), math.cos(p / 2) * math.sin(a / 2), -math.sin(p / 2) * math.sin(a / 2), math.cos(p / 2) * math.cos(a / 2)]))
    return out


def find(m, shots):
    pics = []
    for jpg, q in shots:
        pts, d, w, h, _ = look.features(jpg)
        pics.append({"pts": pts, "d": d, "w": w, "h": h, "q": q})
    return m.find(pics)


def test_the_scan_finds_out_how_wide_the_map_really_is(floor, hall):
    b, (_, _, claimed) = floor
    assert claimed == pytest.approx(b.width * 0.9)                      # the site file is 10% wrong
    assert hall.meta["width_m"] == pytest.approx(b.width, rel=0.03)


def test_position_and_direction_from_one_look_around(floor, hall):
    b, _ = floor
    rng, found = np.random.default_rng(3), 0
    for node, heading in (("HC", 20), ("HL", 200), ("HR", -60), ("HBR", 120)):
        x, z = b.nodes[node] + rng.uniform(-.8, .8, 2)
        off = rng.uniform(-180, 180)                                    # what the sensors call "ahead" can be anything
        a = find(hall, around(b, x, z, heading, off, rng))
        if a:
            found += 1
            assert math.hypot(a["position"][0] - x, a["position"][2] - z) < 1
            assert abs(math.degrees(look.wrap(a["turn"] + math.radians(off)))) < 5
    assert found >= 3


def test_spots_to_follow_are_where_the_picture_shows_them(floor, hall):
    """The phone follows these to hold things in place, so each must lie where it is seen; and a phone that was followed until a
    moment ago is found again from one picture."""
    b, _ = floor
    x, z = b.nodes["HC"]
    shots = around(b, x, z, 20, 0, np.random.default_rng(3))
    a = find(hall, shots)
    pts, d, w, h, _ = look.features(shots[-1][0])
    pic = {"pts": pts, "d": d, "w": w, "h": h, "q": shots[-1][1]}
    spots = np.array(hall.spots(pic, a["position"], a["turn"], a["focal"]))
    assert len(spots) >= 20 and len(np.unique(spots[:, :3], axis=0)) == len(spots)
    cam = (spots[:, :3] - a["position"]) @ look.about_y(a["turn"]) @ look.rot(pic["q"])
    seen = np.stack([cam[:, 0], -cam[:, 1]], 1) / -cam[:, 2:] * a["focal"]
    assert np.median(np.linalg.norm(seen - spots[:, 3:], axis=1)) * max(w, h) < 4
    g = hall.again(pic, [a["position"][0] + .15, a["position"][1], a["position"][2] - .1], a["turn"] + .01, a["focal"])
    assert g and math.dist(g["position"], a["position"]) < 0.3
    assert hall.again(pic, [x + 6, 1.5, z], a["turn"] + 2, a["focal"]) is None         # a wrong start isn't talked into being right


def test_somewhere_else_is_not_found(hall):
    other = ff.Building(ff.load_site(), seed=99)                        # same rooms, different walls
    rng = np.random.default_rng(4)
    for node in ("HC", "HL", "RG"):
        assert find(hall, around(other, *other.nodes[node], 40, 10, rng)) is None


def test_spots_marked_in_the_wrong_place_are_refused(floor):
    b, (frames, spots, width) = floor
    with pytest.raises(ValueError, match="two spots"):
        look.straighten(frames, spots[:1], width, b.aspect)
    with pytest.raises(ValueError, match="fit the map"):
        look.straighten(frames, [dict(spots[0], x=0.0, y=0.0), dict(spots[1], x=1.0, y=1.0)], width, b.aspect)


def test_scan_then_find_over_the_api(client, floor, hall, tmp_path, monkeypatch):
    monkeypatch.setattr(config, "DATA_DIR", tmp_path)
    b64 = lambda j: base64.b64encode(j).decode()
    assert client.get("/api/look").json()["ready"] is False
    b, (frames, _, _) = floor
    shots = around(b, *b.nodes["HC"], 20, 77, np.random.default_rng(8))
    ask = {"pictures": [{"jpeg": b64(j), "q": q} for j, q in shots]}
    assert client.post("/api/look/where", json=ask).status_code == 409                    # not scanned yet
    assert client.post("/api/look/scan/picture", json={"number": 0, "jpeg": b64(frames[0]["jpeg"]), "pose": frames[0]["pose"], "f": frames[0]["f"]}).status_code == 409
    client.post("/api/look/scan")
    for i, f in enumerate(frames[:14]):
        assert client.post("/api/look/scan/picture", json={"number": i, "jpeg": b64(f["jpeg"]), "pose": f["pose"], "f": f["f"], "floor": True}).status_code == 200
    assert client.post("/api/look/scan/finish", json={"spots": [{"i": 0, "x": .5, "y": .5}, {"i": 1, "x": .5, "y": .5}]}).status_code == 200
    for _ in range(100):
        s = client.get("/api/look").json()["building"]
        if s["state"] != "working":
            break
        time.sleep(0.05)
    assert s["state"] == "failed" and "two spots" in s["error"]                           # says what to do about it
    hall.save(next((tmp_path / "look").iterdir()) / "main" / "map.npz")
    a = client.post("/api/look/where", json=ask).json()
    assert a["found"] and 0 <= a["x"] <= 1 and a["off_m"] < 0.5 and a["spots"] == []
    b_ = client.post("/api/look/where", json=dict(ask, spots=True, follow=[a["x"], a["y"], a["height"], a["turn"], a["focal"]])).json()
    assert b_["found"] and len(b_["spots"]) > 10 and all(len(s) == 5 for s in b_["spots"])
    assert client.post("/api/look/where", json={"pictures": [{"jpeg": "bm90IGEgcGljdHVyZQ==", "q": [0, 0, 0, 1]}]}).status_code == 400
    kept = [f for f in tmp_path.rglob("*") if f.is_file() and "scan" not in f.parts]
    assert [f.name for f in kept] == ["map.npz"], "visitors' pictures are never saved"


def test_directions_survive_being_written_down():
    rng = np.random.default_rng(1)
    for q in [*rng.normal(size=(50, 4)), [1, 0, 0, 0], [0.8, 0, -0.6, 0], [0, 1, 0, 0], [0, 0, 0, 1]]:
        assert np.allclose(look.rot(look.quat(look.rot(q))), look.rot(q), atol=1e-9)


# ---------------------------------------------------------------- recordings from an iPhone app
def recording(folder, b, flip=True):
    """A film and an odometry.csv as Stray Scanner would write them: OpenCV camera axes (flip) or browser axes."""
    import cv2
    from app import look_import  # noqa: F401
    shots, _ = b.walk(["E01", "HL", "HBL", "HC", "HBR", "HR", "E01"], step=0.55, turns=(0,))
    film = cv2.VideoWriter(str(folder / "rgb.mp4"), cv2.VideoWriter_fourcc(*"mp4v"), 30, (480, 640))
    lines, n = ["timestamp, frame, x, y, z, qx, qy, qz, qw, fx, fy, cx, cy"], 0
    prev = None
    for x, z, hd in shots:
        for t in ((0,) if prev is None or abs(hd - prev) < 1 else np.linspace(prev, hd, 4)[1:] - hd):
            jpg, pose, f = b.photo(x, z, hd + t)
            R = look.rot(pose[3:]) @ (look.CV if flip else np.eye(3))
            for _ in range(2):
                film.write(cv2.cvtColor(cv2.imdecode(np.frombuffer(jpg, np.uint8), 0), cv2.COLOR_GRAY2BGR))
                lines.append(f"{n / 30}, {n:06d}, " + ", ".join(f"{v:.6f}" for v in [*pose[:3], *look.quat(R), f, f, 240, 320]))
                n += 1
        prev = hd
    film.release()
    (folder / "odometry.csv").write_text("\n".join(lines) + "\n0.1, 0099", encoding="utf-8")        # the last line cut off
    return shots


@pytest.mark.parametrize("flip", [True, False])
def test_iphone_recording_is_read_whichever_way_it_writes_directions(floor, tmp_path, flip):
    from app import look_import
    b, _ = floor
    recording(tmp_path, b, flip)
    n = look_import.bring_in(tmp_path, tmp_path / "scan")
    import json
    for i in (0, n // 2, n - 1):
        p = json.loads((tmp_path / "scan" / f"{i:04d}.json").read_text())["pose"]
        assert abs(p[1] - 1.45) < 0.02 and abs(look.rot(p[3:])[1, 1]) > 0.99, "upright, as the browser describes a camera"
    if flip:                                            # and a map can be made of it
        import json as j
        fr = [j.loads((tmp_path / "scan" / f"{i:04d}.json").read_text()) | {"jpeg": (tmp_path / "scan" / f"{i:04d}.jpg").read_bytes()} for i in range(n)]
        at = lambda name: min(range(n), key=lambda i: math.hypot(fr[i]["pose"][0] - b.nodes[name][0], fr[i]["pose"][2] - b.nodes[name][1]))
        spots = [{"i": at(k), "x": b.nodes[k][0] / b.width, "y": b.nodes[k][1] / b.width / b.aspect} for k in ("E01", "HL", "HC", "HR", "HBR")]
        m = look.Map(look.build(fr, spots, b.width, b.aspect))
        assert m.meta["width_m"] == pytest.approx(b.width, rel=0.05) and m.meta["spots"] > 400


def test_sideways_pictures_are_turned_upright(client, tmp_path, monkeypatch):
    """A phone held upright films lying on its side; the marking page needs to know by how many quarter turns to turn it."""
    import json
    monkeypatch.setattr(config, "DATA_DIR", tmp_path)
    client.post("/api/look/scan")
    at = next((tmp_path / "look").iterdir()) / "main" / "scan"
    for i, roll in enumerate((0, 90, 180, 270)):
        a = math.radians(roll) / 2                      # the camera rolled this far to the left
        (at / f"{i:04d}.json").write_text(json.dumps({"pose": [i, 1, 0, 0, 0, math.sin(a), math.cos(a)]}))
    # rolled left, the scene leans right in the picture: turn it back to the left (270 clockwise)
    assert [p["turn"] for p in client.get("/api/look/scan/pictures").json()] == [0, 3, 2, 1]


def test_bad_recordings_say_what_is_wrong(tmp_path):
    import zipfile
    from app import look_import
    with pytest.raises(ValueError, match="rgb.mp4 is missing"):
        look_import.bring_in(tmp_path, tmp_path / "scan")
    (tmp_path / "scan.zip").write_bytes(b"not a zip")
    with pytest.raises(ValueError, match="zip can't be opened"):
        look_import.bring_in(tmp_path, tmp_path / "scan")
    with zipfile.ZipFile(tmp_path / "scan.zip", "w") as z:
        z.writestr("a1b2/odometry.csv", "time,frame\n")
        z.writestr("../../evil.txt", "x")
        z.writestr("a1b2/rgb.mp4", "x")
    with pytest.raises(ValueError, match="isn't from Stray Scanner"):
        look_import.bring_in(tmp_path, tmp_path / "scan")
    assert not (tmp_path.parent.parent / "evil.txt").exists()
