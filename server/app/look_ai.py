"""Recognising a place with two small neural networks (ALIKED finds spots, LightGlue pairs them), for the first look around.

look.py's own spots are quick and exact once the place is roughly known, but often miss it from a side the scan never stood on. These
networks see much further, and take longer. So: they answer "where am I at all?", look.py does everything after that. They run on this
computer, through OpenCV; no picture leaves it. Without the two files in app/models/ (see README there) look.py does it all.
"""
import hashlib
import logging
import math
import threading
import time
from collections import OrderedDict
from pathlib import Path

from . import config, look
from .look import cv2, np

log = logging.getLogger("heritageflow")
FOLDER = config.WEB_DIR.parent / "models"
FILES = ("aliked-n16rot-top1k-640.onnx", "aliked_lightglue.onnx")
SPOTS, COMPARE, USE = 400, 8, 4      # spots per picture; scan pictures compared with it; how many of those count
PLENTY = 70                         # pairs with a known place: two scan pictures with this many, and the rest needn't be compared
HOPELESS = 28                       # and if the four most likely ones have fewer pairs than this, neither need the others
THREADS = 4                         # more is no faster on a laptop, and leaves nothing for the rest of the server
PATIENCE = 1.2                      # seconds: after that, no more of the older pictures
WORDS = 64
_nets: dict = {}
_one = threading.Lock()             # OpenCV runs one network at a time, with all the processor; two at once fail or are no faster


def available() -> bool:
    return cv2 is not None and hasattr(cv2, "LightGlueMatcher_create") and all((FOLDER / f).exists() for f in FILES)


def net(which: int):
    """Loaded once, the first time. Only while holding _one."""
    if which not in _nets:
        _nets[which] = (cv2.ALIKED_create if which == 0 else cv2.LightGlueMatcher_create)(str(FOLDER / FILES[which]))
    return _nets[which]


def warm():
    """Load both and run them once, so that the first visitor doesn't wait for it."""
    cv2.setNumThreads(THREADS)
    rng = np.random.default_rng(0)
    p, d = rng.random((60, 2), np.float32) * 400, rng.random((60, 128), np.float32)
    spots(np.zeros((480, 360, 3), np.uint8))
    pairs(p, d, (360, 480), p, d, (360, 480))


def spots(img):
    """-> (points Nx2, descriptions Nx128), the strongest first. The picture must be upright."""
    with _one:
        k, d = net(0).detectAndCompute(img if img.ndim == 3 else cv2.cvtColor(img, cv2.COLOR_GRAY2BGR), None)
    if not len(k):
        return np.zeros((0, 2), np.float32), np.zeros((0, 128), np.float32)
    return np.array([p.pt for p in k], np.float32).reshape(-1, 2)[:SPOTS], np.asarray(d, np.float32).reshape(-1, 128)[:SPOTS]


def pairs(a, da, size_a, b, db, size_b):
    if len(a) < 10 or len(b) < 10:
        return np.zeros((0, 2), int)
    with _one:
        g = net(1)
        g.setPairInfo(a, b, size_a, size_b)
        found = g.match(da, db)
    return np.array([(m.queryIdx, m.trainIdx) for m in found], int).reshape(-1, 2)


class Places:
    """The scan's pictures as the networks see them, each spot with its place in the room (NaN if that isn't known)."""
    KEYS = ("pts", "desc", "xyz", "start", "cam", "look", "size", "words")

    def __init__(self, z: dict):
        for k in self.KEYS:
            setattr(self, k, z[k])
        self.d = self.desc.astype(np.float32)
        self.d /= np.linalg.norm(self.d, axis=1, keepdims=True) + 1e-9
        self.sums = np.stack([self.summary(self.d[a:b]) for a, b in zip(self.start, self.start[1:])])
        self.seen, self.lock = OrderedDict(), threading.Lock()

    def save(self, path: Path):
        tmp = path.with_suffix(".tmp.npz")
        np.savez_compressed(tmp, **{k: getattr(self, k) for k in self.KEYS})
        tmp.replace(path)

    @classmethod
    def load(cls, path: Path):
        with np.load(path, allow_pickle=False) as z:
            return cls({k: z[k] for k in cls.KEYS})

    def summary(self, d):
        """One picture in one row of numbers, to find the scan pictures that show something similar."""
        v = np.zeros_like(self.words)
        if len(d):
            k = (d @ self.words.T * 2 - (self.words ** 2).sum(1)).argmax(1)
            np.add.at(v, k, d - self.words[k])
            v /= np.linalg.norm(v, axis=1, keepdims=True) + 1e-9
        v = v.ravel()
        return v / (np.linalg.norm(v) + 1e-9)

    def alike(self, d):
        out = []
        for i in np.argsort(-(self.sums @ self.summary(d))):
            if all(np.linalg.norm(self.cam[i] - self.cam[j]) > .8 or self.look[i] @ self.look[j] < .9 for j in out):
                out.append(int(i))
            if len(out) == COMPARE:
                break
        return out

    def where(self, m: look.Map, pics, jpegs, **known):
        """m.find() for a look around, with the networks' eyes. The newest picture first and alone; the ones before help if it isn't enough."""
        began, given = time.time(), [None] * len(pics)
        for n in range(len(pics) - 1, -1, -1):
            if n < len(pics) - 1 and time.time() - began > PATIENCE and not self.knows(jpegs[n]):
                break
            given[n] = self.sets(jpegs[n])
            use = [i for i in range(len(pics)) if given[i] is not None]
            g = m.find([pics[i] for i in use], given=[given[i] for i in use], **known)
            if g:
                return g
        return None

    def knows(self, jpeg: bytes) -> bool:
        with self.lock:
            return hashlib.sha1(jpeg).digest() in self.seen

    def sets(self, jpeg: bytes):
        """[(3D points, picture points)] for one picture. Looks overlap, so what a picture shows is remembered for a little while."""
        key = hashlib.sha1(jpeg).digest()
        with self.lock:
            if key in self.seen:
                self.seen.move_to_end(key)
                return self.seen[key]
        img = cv2.imdecode(np.frombuffer(jpeg, np.uint8), cv2.IMREAD_COLOR)
        if img is None:
            raise ValueError("not a picture")
        pts, d = spots(img)
        size, out = (img.shape[1], img.shape[0]), []

        def likely(i):                                          # how many descriptions are each other's best: a quick first impression
            S = d @ self.d[self.start[i]:self.start[i + 1]].T
            j = S.argmax(1)
            return int(((S.argmax(0)[j] == np.arange(len(j))) & (S.max(1) > .75)).sum()) if S.size else 0
        for n, i in enumerate(sorted(self.alike(d), key=likely, reverse=True)):
            a, b = self.start[i], self.start[i + 1]
            b = min(b, a + SPOTS)
            q = pairs(pts, d, size, self.pts[a:b], self.d[a:b], tuple(int(v) for v in self.size[i]))
            ok = np.isfinite(self.xyz[a:b][q[:, 1], 0])
            out.append((len(q), self.xyz[a:b][q[ok, 1]].astype(float), pts[q[ok, 0]].astype(float)))
            if sum(len(X) >= PLENTY for _, X, _ in out) >= 2 or (n == 3 and max(c for c, _, _ in out) < HOPELESS):
                break
        out = sorted(out, key=lambda r: -r[0])[:USE]
        out = [(X, u) for _, X, u in out if len(X) >= 10]
        with self.lock:
            self.seen[key] = out
            while len(self.seen) > 60:
                self.seen.popitem(last=False)
        return out


def quarter(R) -> int:
    """How many quarter turns clockwise put a picture upright: phones film lying on their side."""
    up = R.T @ [0, 1, 0]
    return round(math.atan2(-up[0], up[1]) / (math.pi / 2)) % 4


def build(frames, poses, progress=lambda share: None) -> Places:
    """frames: [{"jpeg", "f", "c" (optional)}], poses: [(C, R)] on the map, as look.build() uses them. The place of each spot comes from
    seeing it in two or more pictures."""
    F = []
    for n, (f, (C, R)) in enumerate(zip(frames, poses)):
        img = cv2.imdecode(np.frombuffer(f["jpeg"], np.uint8), cv2.IMREAD_COLOR)
        h, w = img.shape[:2]
        cx, cy = f.get("c") or (w / 2, h / 2)
        k = quarter(R)
        for _ in range(k):
            img = cv2.rotate(img, cv2.ROTATE_90_CLOCKWISE)
            cx, cy = img.shape[1] - cy, cx
            R = R @ np.array([[0, 1.0, 0], [-1, 0, 0], [0, 0, 1]])
        pts, d = spots(img)
        Rcw = (R @ look.CV).T
        F.append(dict(pts=pts, d=d, size=(img.shape[1], img.shape[0]), cam=(np.array([[f["f"], 0, cx], [0, f["f"], cy], [0, 0, 1]]), Rcw, -Rcw @ C, C, -R[:, 2])))
        progress(.7 * (n + 1) / len(frames))
    C, L = np.stack([f["cam"][3] for f in F]), np.stack([f["cam"][4] for f in F])
    xyz = [np.full((len(f["pts"]), 3), np.nan, np.float32) for f in F]
    for i, f in enumerate(F):
        gap, seen = np.linalg.norm(C - C[i], axis=1), {}
        for j in [j for j in np.argsort(gap) if .15 < gap[j] < 5 and L[i] @ L[j] > .6][:8]:
            q = look.similar(f["d"], F[j]["d"], .9)
            if len(q) < 8:
                continue
            X, ok = look.triangulate(f["cam"], F[j]["cam"], f["pts"][q[:, 0]], F[j]["pts"][q[:, 1]])
            for (a, _), v in zip(q[ok], X[ok]):
                seen.setdefault(int(a), []).append(v)
        for a, v in seen.items():
            mid = np.median(v, 0)
            if len(v) >= 2 and np.median(np.linalg.norm(np.array(v) - mid, axis=1)) < .3:
                xyz[i][a] = mid
        progress(.7 + .3 * (i + 1) / len(F))
    return collect([f["pts"] for f in F], [f["d"] for f in F], xyz, C, L, [f["size"] for f in F])


def collect(pts, desc, xyz, cam, looks, size) -> Places:
    d = np.concatenate(desc).astype(np.float32)
    cv2.setRNGSeed(7)
    some = d[np.random.default_rng(1).permutation(len(d))[:60000]]
    words = cv2.kmeans(some, min(WORDS, len(some)), None, (3, 25, 1e-4), 1, cv2.KMEANS_PP_CENTERS)[2]
    return Places(dict(pts=np.concatenate(pts).astype(np.float32), desc=np.round(d * 127).clip(-127, 127).astype(np.int8), xyz=np.concatenate(xyz).astype(np.float32), start=np.cumsum([0] + [len(p) for p in pts]),
                       cam=np.asarray(cam, np.float32), look=np.asarray(looks, np.float32), size=np.asarray(size, np.int32), words=words.astype(np.float32)))
