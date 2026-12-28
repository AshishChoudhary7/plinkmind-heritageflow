"""A made-up building to test "Look" without a phone: walls taken from a site's own plan, painted with doors, notices and
furniture, and photographed by a virtual camera. It checks the method and the arithmetic. It can't show how well a real
floor, with real light and people, will do: only a real scan can."""
import json
import math
from pathlib import Path

import cv2
import numpy as np

HEIGHT = 2.9
PX = 90                     # painted detail, pixels per metre


def load_site():
    """model_floor.json: the office site as it was before the real floor was scanned"""
    return json.loads(Path(__file__).with_name("model_floor.json").read_text(encoding="utf-8"))


class Building:
    def __init__(self, site, seed=1, detail=1.0):
        """detail: 1 = an ordinary office, 0.3 = mostly bare white walls"""
        self.width = site["paths"]["metres_per_map_width"]
        self.aspect = site["site"]["map"]["height"] / site["site"]["map"]["width"]
        self.nodes = {k: np.array([n["x"] * self.width, n["y"] * self.width * self.aspect]) for k, n in site["paths"]["nodes"].items()}
        doors = [p for k, p in self.nodes.items() if "door" in site["paths"]["nodes"][k]["name"].lower()]
        self.rng = np.random.default_rng(seed)
        self.walls = []                 # (start, along, length, texture)
        for z in site["zones"]:
            pts = [np.array([x * self.width, y * self.width * self.aspect]) for x, y in z["polygon"]]
            for a, b in zip(pts, pts[1:] + pts[:1]):
                n = np.linalg.norm(b - a)
                if n < 0.05:
                    continue
                u, spans, at = (b - a) / n, [], 0.0
                for d in sorted((float((p - a) @ u) for p in doors if abs(np.cross(np.r_[u, 0], np.r_[p - a, 0])[2]) < 1.3 and -0.5 < (p - a) @ u < n + 0.5)):
                    spans.append((at, d - 0.6))
                    at = d + 0.6
                spans.append((at, n))
                for s, e in spans:
                    if e - s > 0.1:
                        self.walls.append((a + u * s, u, e - s, self.paint(e - s, detail)))

    def paint(self, length, detail):
        w, h = max(8, int(length * PX)), int(HEIGHT * PX)
        r = self.rng
        t = np.full((h, w), 214, np.float32)
        t += cv2.resize(r.normal(0, 7, (max(2, h // 40), max(2, w // 40))).astype(np.float32), (w, h))        # uneven light
        t[-12:] = 90                                                                                         # skirting
        for _ in range(r.poisson(1.1 * length * detail)):                                                   # notices, frames, switches
            pw, ph = int(r.uniform(.15, .9) * PX), int(r.uniform(.15, .7) * PX)
            x, y = int(r.uniform(0, max(1, w - pw))), int(r.uniform(.25, .75) * h - ph / 2)
            img = np.full((ph, pw), int(r.uniform(120, 250)), np.uint8)
            for _ in range(int(r.uniform(3, 14))):
                if r.random() < .6:
                    cv2.putText(img, "".join(chr(int(c)) for c in r.integers(65, 91, 5)), (int(r.uniform(0, pw * .6)), int(r.uniform(8, ph))),
                                cv2.FONT_HERSHEY_SIMPLEX, r.uniform(.25, .8), int(r.uniform(0, 110)), 1, cv2.LINE_AA)
                else:
                    cv2.circle(img, (int(r.uniform(0, pw)), int(r.uniform(0, ph))), int(r.uniform(2, 14)), int(r.uniform(30, 220)), -1, cv2.LINE_AA)
            cv2.rectangle(img, (0, 0), (pw - 1, ph - 1), 60, 2)
            y = max(0, y)
            part = t[y:y + ph, x:x + pw]
            part[:] = img[:part.shape[0], :part.shape[1]]
        t += r.normal(0, 1.5, t.shape)
        return t.astype(np.float32)

    def photo(self, x, z, heading, pitch=0.0, height=1.45, fov=64, size=(480, 640), light=1.0, noise=3.0, person=False, rng=None):
        """heading: degrees, 0 = up the map, growing to the left. fov: across the longer side. -> (jpeg, pose)"""
        rng = rng or self.rng
        w, h = size
        f = max(w, h) / 2 / math.tan(math.radians(fov) / 2)
        a, p = math.radians(heading), math.radians(pitch)
        Ry = np.array([[math.cos(a), 0, math.sin(a)], [0, 1, 0], [-math.sin(a), 0, math.cos(a)]])
        R = Ry @ np.array([[1, 0, 0], [0, math.cos(p), -math.sin(p)], [0, math.sin(p), math.cos(p)]])
        u, v = np.meshgrid(np.arange(w) - w / 2 + .5, np.arange(h) - h / 2 + .5)
        rays = np.stack([u / f, -v / f, -np.ones_like(u)], -1).reshape(-1, 3) @ R.T
        rx, ry, rz = (rays[:, k].astype(np.float32) for k in range(3))
        depth = np.full(len(rx), 1e9, np.float32)
        img = np.where(ry < 0, 120, 235).astype(np.float32)                                     # floor and ceiling
        down = np.where(ry < -1e-3, -height / np.minimum(ry, -1e-3), 1e9)
        up = np.where(ry > 1e-3, (HEIGHT - height) / np.maximum(ry, 1e-3), 1e9)
        flat = np.minimum(down, up)
        gx, gz = x + rx * flat, z + rz * flat
        img -= 14 * (((np.abs(gx % 0.6) < .02) | (np.abs(gz % 0.6) < .02)) & (flat < 9))        # tiles, all alike
        column = np.tile(np.arange(w), h)
        for s, along, length, tex in self.walls:
            # which columns of the picture can this wall be in? (skips most walls, which is most of the work)
            ends = np.array([[s[0] + along[0] * c, yy, s[1] + along[1] * c] for c in np.linspace(0, length, 9) for yy in (0, HEIGHT)]) - [x, height, z]
            cam = ends @ R
            front = cam[:, 2] < -0.05
            if not front.any():
                continue
            col = cam[front, 0] / -cam[front, 2] * f + w / 2
            lo, hi = (0, w) if not front.all() else (max(0, int(col.min()) - 2), min(w, int(col.max()) + 3))
            if lo >= hi:
                continue
            part = np.nonzero((column >= lo) & (column < hi))[0] if hi - lo < w else slice(None)
            nx, nz = -along[1], along[0]
            d = (s[0] - x) * nx + (s[1] - z) * nz
            with np.errstate(divide="ignore", invalid="ignore"):
                t = np.float32(d) / (rx[part] * np.float32(nx) + rz[part] * np.float32(nz))
            hit = np.nonzero((t > .05) & (t < depth[part]))[0]
            if not len(hit):
                continue
            tt, k = t[hit], hit if hi - lo == w else part[hit]
            c = (x + rx[k] * tt - s[0]) * along[0] + (z + rz[k] * tt - s[1]) * along[1]
            y = height + ry[k] * tt
            on = (c >= 0) & (c < length) & (y >= 0) & (y < HEIGHT)
            k, c, y, tt = k[on], c[on], y[on], tt[on]
            if not len(k):
                continue
            tx, ty = c * PX - .5, (HEIGHT - y) * PX - .5                  # the painted wall at this spot, smoothly between its pixels
            x0, y0 = np.clip(tx.astype(int), 0, tex.shape[1] - 2), np.clip(ty.astype(int), 0, tex.shape[0] - 2)
            fx, fy = np.clip(tx - x0, 0, 1), np.clip(ty - y0, 0, 1)
            img[k] = ((tex[y0, x0] * (1 - fx) + tex[y0, x0 + 1] * fx) * (1 - fy) + (tex[y0 + 1, x0] * (1 - fx) + tex[y0 + 1, x0 + 1] * fx) * fy)
            depth[k] = tt
        img = cv2.GaussianBlur(img.reshape(h, w) * light, (0, 0), 0.7)
        if person:                                              # someone standing in the way
            cx = int(rng.uniform(.25, .75) * w)
            cv2.rectangle(img, (cx - w // 7, h // 3), (cx + w // 7, h), 45.0, -1)
            cv2.circle(img, (cx, h // 4), w // 11, 80.0, -1)
        img += rng.normal(0, noise, img.shape)
        q = np.array([math.sin(p / 2) * math.cos(a / 2), math.cos(p / 2) * math.sin(a / 2), -math.sin(p / 2) * math.sin(a / 2), math.cos(p / 2) * math.cos(a / 2)])
        jpg = cv2.imencode(".jpg", np.clip(img, 0, 255).astype(np.uint8), [cv2.IMWRITE_JPEG_QUALITY, 85])[1].tobytes()
        return jpg, [x, height, z, *q], f

    def walk(self, stops, step=0.8, turns=(0, 60, -60)):
        """Pictures along a walk through these path points, looking ahead and to both sides. -> [(x, z, heading)], and where each stop is"""
        shots, marks = [], []
        for a, b in zip(stops, stops[1:]):
            A, B = self.nodes[a], self.nodes[b]
            n = max(1, round(np.linalg.norm(B - A) / step))
            ahead = math.degrees(math.atan2(-(B - A)[0], -(B - A)[1]))
            marks.append((len(shots), a))
            for i in range(n):
                p = A + (B - A) * i / n
                shots += [(p[0], p[1], ahead + t) for t in turns]
        marks.append((len(shots) - 1, None))
        return shots, marks


def scan(b: Building, stops, drift=0.0, turned=25.0, wrong_width=1.0, **kw):
    """What the scan page would send: the phone's own coordinates (turned, shifted, slowly drifting) and the marked spots."""
    shots, marks = b.walk(stops, **kw)
    a = math.radians(turned)
    c, s = math.cos(a), math.sin(a)
    frames = []
    for i, (x, z, hd) in enumerate(shots):
        jpg, pose, f = b.photo(x, z, hd, light=1.0)
        px, pz = c * x + s * z + 3 + drift * i / len(shots), -s * x + c * z - 7
        qy, qw = math.sin(math.radians(hd + turned) / 2), math.cos(math.radians(hd + turned) / 2)
        frames.append({"jpeg": jpg, "pose": [px, pose[1], pz, 0, qy, 0, qw], "f": f, "floor": True})
    H = b.width * b.aspect
    anchors = [{"i": i, "x": b.nodes[n][0] / b.width, "y": b.nodes[n][1] / H} for i, n in marks if n]
    return frames, anchors, b.width * wrong_width
