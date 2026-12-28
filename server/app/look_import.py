"""Bring in a scan recorded with an iPhone app instead of the scan page (Safari can't record how the phone moved).

Reads the recordings of "Stray Scanner" (free, open source): rgb.mp4, the film, and odometry.csv, where the phone was and how the
lens was set for every frame. The files may come as they are or in one zip; its depth pictures aren't needed.
"""
import csv
import json
import shutil
import zipfile
from pathlib import Path

from . import look
from .look import cv2, np

FILES = {"rgb.mp4": 6_000_000_000, "odometry.csv": 200_000_000}
MOST = 800


def unpack(folder: Path):
    """Take the two files out of a zip, whatever folder they are in inside it. Nothing else is unpacked."""
    z = folder / "scan.zip"
    if not z.exists():
        return
    try:
        with zipfile.ZipFile(z) as f:
            for name, most in FILES.items():
                hit = sorted((i for i in f.infolist() if i.filename.replace("\\", "/").rsplit("/", 1)[-1] == name and "__MACOSX" not in i.filename),
                             key=lambda i: i.filename)
                if len(hit) > 1:
                    raise ValueError("the zip holds more than one recording: send one at a time")
                if hit:
                    if hit[0].file_size > most:
                        raise ValueError(f"{name} is too large")
                    with f.open(hit[0]) as a, open(folder / name, "wb") as b:
                        shutil.copyfileobj(a, b, 1 << 20)
    except zipfile.BadZipFile:
        raise ValueError("the zip can't be opened: export the recording again")
    z.unlink()


def poses(path: Path):
    """odometry.csv -> [{"n": frame of the film, "pose": [x, y, z, qx, qy, qz, qw], "k": (fx, fy, cx, cy) or None}]"""
    with open(path, newline="", encoding="utf-8-sig") as f:
        rows = csv.reader(f)
        head = [h.strip().lower() for h in next(rows, [])]
        need = ["frame", "x", "y", "z", "qx", "qy", "qz", "qw"]
        if not all(n in head for n in need):
            raise ValueError("odometry.csv isn't from Stray Scanner")
        at = {h: i for i, h in enumerate(head)}
        out = []
        for r in rows:
            try:
                p = [float(r[at[n]]) for n in need[1:]]
                k = tuple(float(r[at[n]]) for n in ("fx", "fy", "cx", "cy")) if "fx" in at and r[at["fx"]].strip() else None
                out.append({"n": int(r[at["frame"]]), "pose": p, "k": k})
            except (ValueError, IndexError):
                continue                                # a cut-off last line
    if len(out) < 60:
        raise ValueError("the recording is too short")
    return out


def lens(folder: Path):
    f = folder / "camera_matrix.csv"
    if not f.exists():
        return None
    m = [[float(v) for v in r] for r in csv.reader(open(f, encoding="utf-8")) if r]
    return m[0][0], m[1][1], m[0][2], m[1][2]


def choose(track, step=0.45, spin=0.38):
    """Which frames to keep: a new one after each half step or 20 degrees of turning."""
    keep, p0, r0 = [], None, None
    for i, t in enumerate(track):
        p, R = np.array(t["pose"][:3]), look.rot(t["pose"][3:])
        if p0 is None or np.linalg.norm(p - p0) > step or np.arccos(np.clip((np.trace(R @ r0.T) - 1) / 2, -1, 1)) > spin:
            keep.append(i)
            p0, r0 = p, R
    return choose(track, step * 1.25, spin * 1.25) if len(keep) > MOST else keep


def ways(pose):
    """The app's notes don't say how directions are written down, so these are the possible readings."""
    C, R = np.array(pose[:3], float), look.rot(pose[3:])
    return {"camera like a browser's": (C, R), "camera like OpenCV's": (C, R @ look.CV),
            "inverse, browser": (-R.T @ C, R.T), "inverse, OpenCV": (-(R.T @ C), R.T @ look.CV)}


def reading(pictures):
    """The right reading is the one in which the same spot, seen in two pictures, really lies where both say it is."""
    F = [look.features(p["jpeg"], 900) for p in pictures]
    votes = {}
    for i in range(len(pictures) - 1):
        for j in range(i + 1, min(i + 4, len(pictures))):
            m = look.similar(F[i][1], F[j][1], 0.75)
            if len(m) < 12:
                continue
            for name in ways(pictures[i]["raw"]):
                cams = []
                for q in (i, j):
                    C, R = ways(pictures[q]["raw"])[name]
                    f, (cx, cy), k = pictures[q]["f"], pictures[q]["c"], F[q][4]
                    Rcw = (R @ look.CV).T
                    cams.append((np.array([[f * k, 0, cx * k], [0, f * k, cy * k], [0, 0, 1]]), Rcw, -Rcw @ C, C, None))
                if np.linalg.norm(cams[0][3] - cams[1][3]) > 0.1:
                    votes[name] = votes.get(name, 0) + int(look.triangulate(*cams, F[i][0][m[:, 0]], F[j][0][m[:, 1]])[1].sum())
    best = sorted(votes.items(), key=lambda v: -v[1])
    if not best or best[0][1] < 40 or (len(best) > 1 and best[0][1] < 1.6 * best[1][1]):
        raise ValueError("the film and the movement don't fit together: record again, walking slowly in good light")
    return best[0][0]


def bring_in(folder: Path, out: Path, progress=lambda share: None) -> int:
    """folder: the files from the phone. Writes numbered pictures with poses to `out`, like the scan page does. -> how many"""
    unpack(folder)
    for name in FILES:
        if not (folder / name).exists():
            raise ValueError(f"{name} is missing: choose the zip, or both rgb.mp4 and odometry.csv")
    track, whole = poses(folder / "odometry.csv"), lens(folder)
    want = choose(track)
    film = cv2.VideoCapture(str(folder / "rgb.mp4"))
    film.set(cv2.CAP_PROP_ORIENTATION_AUTO, 0)              # as the sensor saw it: that is what the poses describe
    if not film.isOpened():
        raise ValueError("rgb.mp4 can't be played")
    # of the few frames around each chosen one, keep the sharpest
    near = {}
    for w in want:
        for i in range(max(0, w - 2), min(len(track), w + 4)):
            near.setdefault(track[i]["n"], []).append((w, i))
    best, n, last = {}, 0, max(near)
    while n <= last and film.grab():
        if n in near:
            ok, img = film.retrieve()
            if ok:
                k = min(1.0, look.MAX_SIDE / max(img.shape[:2]))
                small = cv2.resize(img, None, fx=k, fy=k, interpolation=cv2.INTER_AREA) if k < 1 else img
                sharp = cv2.Laplacian(cv2.cvtColor(small, cv2.COLOR_BGR2GRAY), cv2.CV_64F).var()
                for w, i in near[n]:
                    if w not in best or sharp > best[w][0]:
                        best[w] = (sharp, i, small, k)
                done = [w for w in best if max(track[min(len(track) - 1, w + 3)]["n"], 0) < n and best[w][2] is not None and not isinstance(best[w][2], bytes)]
                for w in done:                              # keep memory small: finished ones become JPEGs
                    s, i, im, kk = best[w]
                    best[w] = (s, i, cv2.imencode(".jpg", im, [cv2.IMWRITE_JPEG_QUALITY, 88])[1].tobytes(), kk)
        n += 1
        if n % 60 == 0:
            progress(0.9 * n / last)
    film.release()
    pictures = []
    for w in want:
        if w not in best:
            continue
        _, i, im, k = best[w]
        intr = track[i]["k"] or whole
        if intr is None:
            raise ValueError("the recording doesn't say how the lens was set: choose camera_matrix.csv as well")
        im = im if isinstance(im, bytes) else cv2.imencode(".jpg", im, [cv2.IMWRITE_JPEG_QUALITY, 88])[1].tobytes()
        pictures.append({"jpeg": im, "raw": track[i]["pose"], "f": intr[0] * k, "c": (intr[2] * k, intr[3] * k)})
    if len(pictures) < 30:
        raise ValueError("the film ends too early, or the walk was too short")
    mid = len(pictures) // 2
    how = reading(pictures[2:9] + pictures[mid:mid + 7])
    out.mkdir(parents=True, exist_ok=True)
    for old in out.glob("[0-9]*.*"):
        old.unlink()
    for i, p in enumerate(pictures):
        C, R = ways(p["raw"])[how]
        (out / f"{i:04d}.jpg").write_bytes(p["jpeg"])
        (out / f"{i:04d}.json").write_text(json.dumps({"pose": [*map(float, C), *look.quat(R)], "f": p["f"], "c": p["c"], "floor": False}), encoding="utf-8")
    progress(1.0)
    return len(pictures)
