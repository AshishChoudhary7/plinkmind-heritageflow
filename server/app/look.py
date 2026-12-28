""""Look": where is this phone, from what its camera sees?

A scan of the site (pictures, each with where the phone was) becomes a map of recognisable spots in 3D. Later a visitor's
picture is matched to those spots, which gives the phone's position and the direction it faces. Everything runs here on
the site server: no internet, no outside service. Visitors' pictures are only ever in memory and are never saved.

World frame, in real metres: x = right on the site map, y = up from the floor, z = down the site map. Cameras are described
the way browsers do it (x right, y up, looking along -z). A pose is [x, y, z, qx, qy, qz, qw], camera to world.
"""
import json
import math
import threading
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

try:
    import cv2
    import numpy as np
except ImportError:                 # the rest of the server works without them
    cv2 = np = None

MAX_SIDE = 960                      # pictures are shrunk to this before matching
CV = None if np is None else np.diag([1.0, -1.0, -1.0])       # browser camera <-> OpenCV camera
SURE = 18                           # matched spots needed to believe a picture
LENSES = (0.72, 0.52, 0.37)         # focal length as a share of the picture's long side: a phone's main camera, in between, and the ultra-wide one,
LENS_SURE = 100000.0                # which Safari may hand over instead. How strongly to expect one of these
WORK = ThreadPoolExecutor(4)        # one look around is worked on in several places at once
SLOW = 200.0                        # how strongly to expect that the person stands still while looking around
SURE_GIVEN = 28                     # the same for spots from look_ai.py: it finds more, so few of them mean less
SURE_FIXED = 7.0                    # and how much they must weigh, see trust()
STANDING = 1.45                     # height of a phone held up, when the scan doesn't know the floor


def available() -> bool:
    return cv2 is not None


# ---------------------------------------------------------------- small geometry
def rot(q):
    x, y, z, w = np.asarray(q, float) / np.linalg.norm(q)
    return np.array([[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)],
                     [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)],
                     [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]])


def quat(R):
    """Starts from the largest part, so that half turns keep their signs."""
    d = np.array([R[0, 0], R[1, 1], R[2, 2], R[0, 0] + R[1, 1] + R[2, 2]])
    i = int(d.argmax())
    if i == 3:
        q = [R[2, 1] - R[1, 2], R[0, 2] - R[2, 0], R[1, 0] - R[0, 1], 1 + d[3]]
    else:
        j, k = (i + 1) % 3, (i + 2) % 3
        q = [0.0] * 4
        q[i], q[j], q[k], q[3] = 1 + R[i, i] - R[j, j] - R[k, k], R[j, i] + R[i, j], R[k, i] + R[i, k], R[k, j] - R[j, k]
    return [float(v) for v in np.array(q) / np.linalg.norm(q)]


def turn(R):
    """Which way the camera faces, as an angle around the vertical (0 = up the map, growing to the left)."""
    f = -R[:, 2]
    if math.hypot(f[0], f[2]) < 0.2:            # looking at the floor or ceiling: use the top of the picture instead
        f = R[:, 1] * (1 if f[1] < 0 else -1)
    return math.atan2(-f[0], -f[2])


def trust(X):
    """How far to believe that a spot is still where the scan saw it. Office chairs, bags and what lies on desks move from day to day, and
    are recognised very well: a turned chair once turned the whole room. Walls, lamps and ceilings above them stay. The floor stays too,
    but looks alike everywhere."""
    y = X[:, 1]
    return np.where(y > 1.25, 1.0, np.where(y > 1.0, 0.6, np.where(y > 0.12, 0.25, 0.4)))


def wrap(a):
    return (a + math.pi) % (2 * math.pi) - math.pi


def about_y(a):
    c, s = math.cos(a), math.sin(a)
    return np.array([[c, 0, s], [0, 1, 0], [-s, 0, c]])


# ---------------------------------------------------------------- pictures
def features(jpeg: bytes, many=1600):
    """-> (points Nx2, descriptors Nx128, width, height, how much it was shrunk)"""
    img = cv2.imdecode(np.frombuffer(jpeg, np.uint8), cv2.IMREAD_GRAYSCALE)
    if img is None:
        raise ValueError("not a picture")
    return features_of(img, many)


def features_of(img, many=1600):
    k = min(1.0, MAX_SIDE / max(img.shape))
    if k < 1:
        img = cv2.resize(img, None, fx=k, fy=k, interpolation=cv2.INTER_AREA)
    img = cv2.createCLAHE(2.0, (8, 8)).apply(img)                       # evens out light; brings up faint marks on plain walls
    kp, d = cv2.SIFT_create(many, contrastThreshold=0.02).detectAndCompute(img, None)
    if d is None or len(kp) < 8:
        return np.zeros((0, 2), np.float32), np.zeros((0, 128), np.float32), img.shape[1], img.shape[0], k
    d = np.sqrt(d / (d.sum(1, keepdims=True) + 1e-6)).astype(np.float32)
    return np.array([p.pt for p in kp], np.float32), d, img.shape[1], img.shape[0], k


def similar(a, b, ratio):
    """Pairs (i, j) of descriptors that belong together: clearly better than the second best, and best both ways."""
    if len(a) < 2 or len(b) < 2:
        return np.zeros((0, 2), int)
    S = a @ b.T
    j = S.argmax(1)
    i = np.arange(len(a))
    best = S[i, j].copy()
    S[i, j] = -1
    second = S.max(1)
    S[i, j] = best
    good = (S.argmax(0)[j] == i) & (np.sqrt(np.maximum(0, 2 - 2 * best)) < ratio * np.sqrt(np.maximum(1e-9, 2 - 2 * second)))
    return np.stack([i[good], j[good]], 1)


# ---------------------------------------------------------------- from a scan to a map
def straighten(frames, anchors, width_m, aspect):
    """Put the scan on the site map. anchors: [{"i": frame number, "x", "y"}], where the person said they were standing.
    The scan knows real metres, so this also finds how wide the map really is. -> (poses, true width, worst miss in m)"""
    P = np.array([f["pose"][:3] for f in frames], float)
    at = np.array([P[a["i"]] for a in anchors])
    plan = np.array([[a["x"] * width_m, a["y"] * width_m * aspect] for a in anchors], float)
    if len(anchors) < 2 or np.ptp(plan, axis=0).max() < 3:
        raise ValueError("mark at least two spots that are 3 m or more apart")
    s = at[:, [0, 2]]
    ms, mp = s.mean(0), plan.mean(0)
    H = (s - ms).T @ (plan - mp)
    a = math.atan2(H[0, 1] - H[1, 0], H[0, 0] + H[1, 1])        # turn from scan to map
    c, n = math.cos(a), math.sin(a)
    R2 = np.array([[c, -n], [n, c]])
    turned = (s - ms) @ R2.T
    scale = float((turned * turned).sum() / max(1e-9, (turned * (plan - mp)).sum()))      # real metres per supposed metre
    if not 0.5 < scale < 2:
        raise ValueError("the marked spots don't fit the map: check that each was marked in the right place")
    target = plan * scale
    miss = target - (turned + mp * scale)
    order = np.argsort([x["i"] for x in anchors])
    when = np.array([anchors[k]["i"] for k in order], float)
    idx = np.arange(len(frames), dtype=float)
    floor = 0.0 if frames[0].get("floor") else float(at[:, 1].mean() - STANDING)
    Ry, out = about_y(-a), []
    pos = (P[:, [0, 2]] - ms) @ R2.T + mp * scale
    pos += np.stack([np.interp(idx, when, miss[order, k]) for k in (0, 1)], 1)     # spread small drift between the marked spots
    for f, p, y in zip(frames, pos, P[:, 1]):
        out.append((np.array([p[0], y - floor, p[1]]), Ry @ rot(f["pose"][3:])))
    return out, width_m * scale, float(np.linalg.norm(miss, axis=1).max())


def build(frames, anchors, width_m, aspect, progress=lambda share: None, tell=None):
    """frames: [{"jpeg", "pose", "f": focal length in pixels, "c": centre (optional), "floor": bool}] -> map as a dict of arrays. tell: gets the poses"""
    poses, width_m, miss = straighten(frames, anchors, width_m, aspect)
    if tell:
        tell(poses)
    F, cams = [], []
    for n, (f, (C, R)) in enumerate(zip(frames, poses)):
        pts, d, w, h, k = features(f["jpeg"])
        cx, cy = (f["c"][0] * k, f["c"][1] * k) if f.get("c") else (w / 2, h / 2)
        K = np.array([[f["f"] * k, 0, cx], [0, f["f"] * k, cy], [0, 0, 1]])
        Rcw = (R @ CV).T
        F.append((pts, d))
        cams.append((K, Rcw, -Rcw @ C, C, -R[:, 2]))
        progress(0.35 * (n + 1) / len(frames))
    offs = np.cumsum([0] + [len(p) for p, _ in F])
    parent = np.arange(offs[-1])

    def root(a):
        while parent[a] != a:
            parent[a] = parent[parent[a]]
            a = parent[a]
        return a

    C = np.array([c[3] for c in cams])
    look = np.array([c[4] for c in cams])
    seen: dict[int, list] = {}
    for i in range(len(cams)):
        gap = np.linalg.norm(C - C[i], axis=1)
        near = [j for j in np.argsort(gap) if j > i and 0.12 < gap[j] < 5 and look[i] @ look[j] > 0.55][:7]
        for j in near:
            m = similar(F[i][1], F[j][1], 0.82)
            if len(m) < 8:
                continue
            X, ok = triangulate(cams[i], cams[j], F[i][0][m[:, 0]], F[j][0][m[:, 1]])
            for (a, b), x in zip(m[ok], X[ok]):
                ra, rb = root(offs[i] + a), root(offs[j] + b)
                if ra != rb:
                    parent[rb] = ra
                    seen.setdefault(ra, []).extend(seen.pop(rb, []))
                seen.setdefault(ra, []).append(x)
        progress(0.35 + 0.6 * (i + 1) / len(cams))
    number, xyz = {}, []
    for r, xs in seen.items():
        xs = np.array(xs)
        mid = np.median(xs, 0)
        if np.median(np.linalg.norm(xs - mid, axis=1)) < 0.3:
            number[r] = len(xyz)
            xyz.append(mid)
    obs = [(number[r], i, offs[i] + k) for i in range(len(F)) for k in range(len(F[i][0])) if (r := root(offs[i] + k)) in number]
    if len(xyz) < 60:
        raise ValueError("too little detail in the scan: walk slower, in good light, and point at doors, signs and furniture")
    D = np.concatenate([d for _, d in F])
    obs = np.array(obs)
    progress(1.0)
    return {"xyz": np.array(xyz, np.float32), "point": obs[:, 0].astype(np.int32), "frame": obs[:, 1].astype(np.int32),
            "desc": np.round(D[obs[:, 2]] * 255).astype(np.uint8), "cam": C.astype(np.float32), "look": look.astype(np.float32),
            "meta": {"width_m": width_m, "worst_miss_m": round(miss, 2), "pictures": len(frames), "spots": len(xyz)}}


def triangulate(a, b, pa, pb):
    (Ka, Ra, ta, Ca, _), (Kb, Rb, tb, Cb, _) = a, b
    X = cv2.triangulatePoints(Ka @ np.c_[Ra, ta], Kb @ np.c_[Rb, tb], pa.T.astype(float), pb.T.astype(float))
    X = (X[:3] / np.where(abs(X[3]) < 1e-9, 1e-9, X[3])).T
    ok = np.ones(len(X), bool)
    for K, R, t, p in ((Ka, Ra, ta, pa), (Kb, Rb, tb, pb)):
        c = X @ R.T + t
        z = np.where(c[:, 2] > 0.1, c[:, 2], 1)
        px = c[:, :2] / z[:, None] * K[0, 0] + K[:2, 2]
        ok &= (c[:, 2] > 0.3) & (c[:, 2] < 25) & (np.linalg.norm(px - p, axis=1) < 4)
    u, v = X - Ca, X - Cb
    cos = (u * v).sum(1) / (np.linalg.norm(u, axis=1) * np.linalg.norm(v, axis=1) + 1e-9)
    return X, ok & (cos < math.cos(math.radians(1.2)))


# ---------------------------------------------------------------- where is this picture?
class Map:
    def __init__(self, data: dict):
        self.meta = data["meta"]
        self.xyz, self.point, self.frame = data["xyz"], data["point"], data["frame"]
        self.cam, self.look = data["cam"], data["look"]
        d = data["desc"].astype(np.float32)
        self.desc = d / (np.linalg.norm(d, axis=1, keepdims=True) + 1e-6)
        self.tree = cv2.FlannBasedMatcher({"algorithm": 1, "trees": 4}, {"checks": 48})
        self.tree.add([self.desc])
        self.tree.train()
        self.lock = threading.Lock()

    def save(self, path: Path):
        path.parent.mkdir(parents=True, exist_ok=True)
        tmp = path.with_suffix(".tmp.npz")
        np.savez_compressed(tmp, xyz=self.xyz, point=self.point, frame=self.frame, cam=self.cam, look=self.look,
                            desc=np.round(self.desc * 255).astype(np.uint8), meta=json.dumps(self.meta))
        tmp.replace(path)

    @classmethod
    def load(cls, path: Path):
        with np.load(path, allow_pickle=False) as z:
            return cls({k: z[k] for k in ("xyz", "point", "frame", "cam", "look", "desc")} | {"meta": json.loads(str(z["meta"]))})

    def candidates(self, d, near=None):
        """Scan pictures that show something like this one, best first, each from a different part of the site."""
        with self.lock:
            hits = self.tree.knnMatch(d, k=3)
        votes = np.zeros(len(self.cam))
        for h in hits:
            for m in h:
                votes[self.frame[m.trainIdx]] += max(0.0, 1 - m.distance) ** 2
        votes /= np.sqrt(np.bincount(self.frame, minlength=len(self.cam)) + 50)
        if near is not None:                                    # where the visitor was last known to be: a nudge, not a rule
            votes *= 1 + 0.5 * np.exp(-np.linalg.norm(self.cam[:, [0, 2]] - near, axis=1) / 6)
        out = []
        for f in np.argsort(-votes):
            if all(np.linalg.norm(self.cam[f] - self.cam[g]) > 3 or self.look[f] @ self.look[g] < 0.5 for g in out):
                out.append(f)
            if len(out) == 5:
                break
        return out

    def pairs(self, pts, d, near=None):
        """Spots this picture may show: [(3D points, picture points)], one set per part of the site it resembles."""
        out = []
        if len(d) < 30:
            return out
        for f in self.candidates(d, near):
            close = (np.linalg.norm(self.cam - self.cam[f], axis=1) < 4) & (self.look @ self.look[f] > 0.3)
            o = np.nonzero(close[self.frame])[0]
            _, first = np.unique(self.point[o], return_index=True)          # one description per spot is enough, and fast
            o = o[first]
            m = similar(d, self.desc[o], 0.85)
            if len(m) >= 8:
                out.append((self.xyz[self.point[o[m[:, 1]]]].astype(float), pts[m[:, 0]].astype(float)))
        return out

    def spots(self, picture, position, a, focal, reach=14, most=110):
        """Which spots of the scan are in this picture, once it is known where it was taken: [[x, y, z, u, v]], u and v from the
        middle of the picture in shares of its long side. Knowing where to look finds many more than find() needed. The phone
        follows these from picture to picture (web/visitor/ar/track.js)."""
        side, C, R = max(picture["w"], picture["h"]), np.array(position), about_y(a) @ rot(picture["q"])
        if len(picture["d"]) < 2:
            return []
        close = (np.linalg.norm(self.cam - C, axis=1) < 5) & (self.look @ -R[:, 2] > 0.25)
        o = np.nonzero(close[self.frame])[0]
        o = o[np.argsort(np.linalg.norm(self.cam[self.frame[o]] - C, axis=1) + 2 * (1 - self.look[self.frame[o]] @ -R[:, 2]), kind="stable")]
        o = o[np.unique(self.point[o], return_index=True)[1]]           # each spot as it looked from closest to here
        cam = (self.xyz[self.point[o]] - C) @ R
        z = np.where(cam[:, 2] < -0.3, -cam[:, 2], np.nan)
        at = np.stack([cam[:, 0], -cam[:, 1]], 1) / z[:, None] * focal * side
        inside = (abs(at[:, 0]) < picture["w"] / 2) & (abs(at[:, 1]) < picture["h"] / 2)
        o, at = o[inside], at[inside]
        if len(o) < 2:
            return []
        u = picture["pts"] - [picture["w"] / 2, picture["h"] / 2]
        S = picture["d"] @ self.desc[o].T
        S[np.linalg.norm(u[:, None] - at[None], axis=2) > reach * side / 960] = -1
        j = S.argmax(1)
        ok = np.nonzero((S[np.arange(len(u)), j] > 0.80) & (S.argmax(0)[j] == np.arange(len(u))))[0]
        ok = ok[np.argsort(-S[ok, j[ok]])]
        out, used, cells = [], set(), {}
        for i in ok:                                            # the surest first, spread over the picture
            p, cell = int(self.point[o[j[i]]]), tuple((u[i] // (side / 8)).astype(int))
            if p in used or cells.get(cell, 0) >= 5:
                continue
            used.add(p)
            cells[cell] = cells.get(cell, 0) + 1
            out.append([*(round(float(v), 4) for v in self.xyz[p]), *(round(float(v) / side, 5) for v in u[i])])
            if len(out) == most:
                break
        return out

    def again(self, picture, position, a, focal, lens=None, far=1.0):
        """Where the phone is now, when it was followed until a moment ago: only a correction, so one picture and a few spots do."""
        side, start, g = max(picture["w"], picture["h"]), position, None
        for reach in (60, 26, 14):                              # look in a wide circle first, then ever closer to where each should be
            s = self.spots(picture, position, a, focal, reach=reach, most=200)
            if len(s) < 14:
                return None
            s = np.array(s)
            g = settle(s[:, :3], s[:, 3:] * side, np.zeros(len(s), int), np.repeat(rot(picture["q"])[None], len(s), 0), side, np.array(position, float), a, focal * side, lens)
            if not g:
                return None
            position, a, focal = g["position"], g["turn"], g["focal"]
        if g["matches"] < max(12, 0.5 * len(s)) or g["areas"] < 7 or g["off_m"] > 0.3 or math.dist(position, start) > far:
            return None
        return g

    def find(self, pictures, near=None, lens=None, why=None, main=False, given=None):
        """Where the phone is, from the pictures of one look around: the person stands still and turns.
        pictures: [{"pts", "d", "w", "h", "q": what the motion sensors said}], all from the same camera.
        The sensors know up and down exactly, and how far the phone turned between pictures; only its place and the direction the
        sensors call "ahead" are unknown. So all pictures are solved as one, and must all agree.
        given: for each picture, spots somebody else recognised in it (look_ai.py), as pairs() returns them. lens: the focal length, once known. main: it is the phone's main camera, not the ultra-wide one. why: a dict that is told what was seen, to find out why a look failed.
        -> {"position", "turn": add to the sensors' angle to get the map's, "matches", "off_m", "off_deg", "focal"} or None if not sure"""
        side = max(pictures[0]["w"], pictures[0]["h"])
        S = [rot(p["q"]) for p in pictures]
        sets = [(n, X, u) for n, found in enumerate(given if given is not None else WORK.map(lambda p: self.pairs(p["pts"], p["d"], near), pictures)) for X, u in found]
        why = {} if why is None else why
        why.update(spots=[len(p["pts"]) for p in pictures], similar=[int(sum(len(s[1]) for s in sets if s[0] == n)) for n in range(len(pictures))])
        if not sets:
            why["reason"] = "nothing in the pictures looks like the scan"
            return None
        views = [2 * math.degrees(math.atan(.5 / lens / k)) for k in (1,)] if lens else (60, 70) if main else (60, 70, 88, 107)          # settle() finds the exact one
        tilts = []
        X = np.concatenate([s[1] for s in sets])
        u = np.concatenate([s[2] - [pictures[s[0]]["w"] / 2, pictures[s[0]]["h"] / 2] for s in sets])
        n = np.concatenate([np.full(len(s[1]), s[0]) for s in sets])
        rays = np.stack(S)[n]                                   # each match with the sensors' rotation of its picture

        def guess(one):                                         # a first guess from each picture alone
            k, X1, u1 = one
            p = pictures[k]
            best = None
            for v in views:
                g = pnp(X1, u1, side / 2 / math.tan(math.radians(v) / 2), p["w"], p["h"])
                if g and (best is None or g[3] > best[3]):
                    best = g
            if best:
                R, C, f, many = best
                if many >= 12:
                    tilts.append(math.degrees(math.acos(min(1, max(-1, float(R[1] @ S[k][1]))))))
                if R[1] @ S[k][1] > math.cos(math.radians(10)) and 0.2 < C[1] < 2.6:       # agrees with gravity, at hand height
                    return C, wrap(turn(R) - turn(S[k])), f
        starts = [s for s in WORK.map(guess, sets) if s]
        answers = [g for s in starts if (g := settle(X, u, n, rays, side, *s, lens))]
        why["tilt_off"] = [round(t) for t in tilts]                 # pictures that fit the scan, and by how much the sensors' "up" disagrees
        if not answers:
            why["reason"] = "the motion sensors disagree with the picture" if tilts and min(tilts) > 10 else "too few spots agree on one place"
            return None
        answers.sort(key=lambda g: -g["fixed"])
        top = answers[0]
        why.update(matches=top["matches"], off_m=round(top["off_m"], 2), focal=round(top["focal"], 3))
        if top["matches"] < (SURE if given is None else SURE_GIVEN) or top["fixed"] < SURE_FIXED or top["off_m"] > 0.45 or top["off_deg"] > 2.5 or not 0.2 < top["position"][1] < 2.6:
            why["reason"] = "not sure enough"
            return None
        for o in answers[1:]:                                   # two places look alike: say so rather than guess
            apart = math.dist(o["position"], top["position"]) > 1.2 or abs(wrap(o["turn"] - top["turn"])) > 0.12
            if apart and o["fixed"] > 0.6 * top["fixed"]:
                why["reason"] = "two places look alike"
                return None
        return top


    def nearby(self, pictures, position, a, lens, reach=4.0):
        """Where the phone is, when it was known a moment ago: it can only have walked a little, and its sensors still know which way it
        faces to within a few degrees. So only the place is open, and a few agreeing spots are enough. The last picture counts; the
        others help. -> like find(), or None"""
        P0, best = np.array(position, float), None
        for p in pictures[::-1]:
            side, S = max(p["w"], p["h"]), rot(p["q"])
            R0 = about_y(a) @ S
            o = np.nonzero(((np.linalg.norm(self.cam - P0, axis=1) < reach + 2) & (self.look @ -R0[:, 2] > 0.35))[self.frame])[0]
            if len(o) < 20 or len(p["d"]) < 20:
                continue
            o = o[np.unique(self.point[o], return_index=True)[1]]
            m = similar(p["d"], self.desc[o], 0.92)
            if len(m) < 8:
                continue
            X = self.xyz[self.point[o[m[:, 1]]]].astype(float)
            u = (p["pts"][m[:, 0]] - [p["w"] / 2, p["h"] / 2]).astype(float)
            ray = np.c_[u[:, 0], -u[:, 1], np.full(len(u), -lens * side)]
            ray /= np.linalg.norm(ray, axis=1)[:, None]
            rng = np.random.default_rng(5)
            i, j = rng.integers(0, len(X), (2, 1500))
            for da in np.radians((0, -3, 3, -6, 6, -10, 10)):
                r = ray @ S.T @ about_y(a + da).T
                # two spots and their directions give a place: where the two lines back from them come closest
                A1, A2, B1, B2 = r[i], r[j], X[i], X[j]
                w, k = B1 - B2, (A1 * A2).sum(1)
                den = 1 - k * k
                ok = den > 0.004
                d1, d2 = (A1 * w).sum(1), (A2 * w).sum(1)
                s, t = (d1 - k * d2) / np.where(ok, den, 1), (k * d1 - d2) / np.where(ok, den, 1)
                C = (B1 - s[:, None] * A1 + B2 - t[:, None] * A2) / 2
                ok &= (s > .3) & (t > .3) & (np.linalg.norm(C[:, [0, 2]] - P0[[0, 2]], axis=1) < reach) & (C[:, 1] > .9) & (C[:, 1] < 1.9)
                C = C[ok]
                if not len(C):
                    continue
                v = X[None] - C[:, None]
                miss = (v / np.linalg.norm(v, axis=2)[..., None] * r[None]).sum(2)
                votes = (miss > math.cos(math.radians(1.1))).sum(1)
                q = int(votes.argmax())
                if best is None or votes[q] > best[0]:
                    best = (int(votes[q]), C[q], a + da, p)
            if best and best[0] >= 25:
                break
        if not best or best[0] < 9:
            return None
        return self.again(best[3], best[1], best[2], lens, lens, far=.6) if best[3] is pictures[-1] else None


def pnp(X, u, focal, w, h):
    """One picture alone -> (R, C, focal, matches) or None"""
    K = np.array([[focal, 0, w / 2], [0, focal, h / 2], [0, 0, 1.0]])
    cv2.setRNGSeed(7)
    ok, r, t, inl = cv2.solvePnPRansac(X, u, K, None, iterationsCount=200, reprojectionError=7.0, confidence=0.999, flags=cv2.SOLVEPNP_AP3P)
    if not ok or inl is None or len(inl) < 7:
        return None
    Rcw = cv2.Rodrigues(r)[0]
    return Rcw.T @ CV, (-Rcw.T @ t)[:, 0], focal, len(inl)


def settle(X, u, n, S, side, C, a, f, known=None):
    """Improve a guess using the matches of every picture at once, and work out how far off it could still be.
    n: which picture each match is from, in the order they were taken. People drift while they turn, so the pictures may lie along a
    short straight walk (V: metres from one picture to the next); the answer is the place of the last one. known: the focal length, if it is."""
    C = C.astype(float).copy()
    lens, sure = (known, 1e8) if known else (min(LENSES, key=lambda v: abs(math.log(f / side / v))), LENS_SURE)
    V, ago, T = np.zeros(3), (n - n.max()).astype(float), trust(X)
    good = None
    for step in range(14):
        far = 26 if step < 4 else 14 if step < 8 else 9        # pixels: strict only once it is close
        far *= side / 640
        c, s = math.cos(a), math.sin(a)
        W = X - C - ago[:, None] * V
        Wa = np.stack([c * W[:, 0] - s * W[:, 2], W[:, 1], s * W[:, 0] + c * W[:, 2]], 1)          # turned back to the sensors' frame
        dWa = np.stack([-s * W[:, 0] - c * W[:, 2], np.zeros(len(W)), c * W[:, 0] - s * W[:, 2]], 1)
        cam, dcam = np.einsum("nji,nj->ni", S, Wa), np.einsum("nji,nj->ni", S, dWa)
        z = np.where(cam[:, 2] < -0.2, -cam[:, 2], np.inf)
        px = np.stack([cam[:, 0], -cam[:, 1]], 1) / z[:, None] * f
        e = u - px
        d = np.linalg.norm(e, axis=1)
        good = np.isfinite(z) & (d < far)
        if good.sum() < 10:
            return None
        g = good
        zi, G = 1 / z[g], cam[g]
        # how the picture moves when the camera's place, direction or zoom changes
        J = np.zeros((g.sum(), 2, 7))
        Jp = np.zeros((g.sum(), 2, 3))
        Jp[:, 0, 0], Jp[:, 0, 2] = f * zi, f * G[:, 0] * zi * zi
        Jp[:, 1, 1], Jp[:, 1, 2] = -f * zi, -f * G[:, 1] * zi * zi
        Ry = np.array([[c, 0, -s], [0, 1, 0], [s, 0, c]])
        J[:, :, :3] = -np.einsum("nab,ncb,cd->nad", Jp, S[g], Ry)
        J[:, :, 3] = np.einsum("nab,nb->na", Jp, dcam[g])
        J[:, :, 4] = px[g]
        J[:, :, 5], J[:, :, 6] = J[:, :, 0] * ago[g, None], J[:, :, 2] * ago[g, None]
        w = T[g] / np.maximum(1, d[g] / (0.3 * far))
        H = np.einsum("nab,nac,n->bc", J, J, w) + np.diag([1e-6, 1e-6, 1e-6, 1e-6, (side * 0.02) ** 2 / 4 + sure, SLOW, SLOW])
        x = np.linalg.solve(H, np.einsum("nab,na,n->b", J, e[g], w) - np.array([0, 0, 0, 0, sure * math.log(f / side / lens), SLOW * V[0], SLOW * V[2]]))
        C += np.clip(x[:3], -1, 1)
        a += float(np.clip(x[3], -.3, .3))
        f *= math.exp(float(np.clip(x[4], -.1, .1)))
        V += np.clip([x[5], 0, x[6]], -.3, .3)
    if not 0.28 * side < f < 1.4 * side:
        return None
    # spots close together say almost the same thing, so count areas of the pictures rather than single spots
    cells = np.unique(np.c_[n[good], np.floor(u[good] / (side / 10)).astype(int)], axis=0)
    crowding = good.sum() / len(cells)
    cov = np.linalg.inv(H) * (4 * side / 640) ** 2 * crowding
    _, one = np.unique(np.round(X[good], 2), axis=0, return_index=True)
    return {"position": [float(v) for v in C], "turn": wrap(a), "matches": int(len(one)), "fixed": float(T[good][one].sum()), "areas": int(len(cells)), "focal": f / side,
            "off_m": math.sqrt(max(cov[0, 0] + cov[2, 2], 0)), "off_deg": math.degrees(math.sqrt(max(cov[3, 3], 0)))}
