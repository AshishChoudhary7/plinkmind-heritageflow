"""Simulated walks for REAL phones.

The sample fort has no real GPS, so once a phone's ticket is scanned in at the gate, we walk that visitor along the
fort's walkways from monument to monument. Their phone shows the position as "My position (simulated)", and,
if they switched location sharing on, the control room sees them like any other visitor.
"""
import heapq
import math
import random

SPEED_M_PER_S = 4.0          # about 3x walking pace, so a demo walk takes a few minutes, not half an hour
PING_EVERY = 3.0
DWELL = (15, 25)             # seconds spent at each monument


def shortest_path(paths: dict, start: str, goal: str) -> list[str]:
    nodes = paths["nodes"]
    adj: dict[str, list] = {n: [] for n in nodes}
    for a, b in paths["edges"]:
        d = math.dist((nodes[a]["x"], nodes[a]["y"]), (nodes[b]["x"], nodes[b]["y"]))
        adj[a].append((b, d))
        adj[b].append((a, d))
    best, prev, heap = {start: 0.0}, {}, [(0.0, start)]
    while heap:
        d, u = heapq.heappop(heap)
        if u == goal:
            break
        if d > best.get(u, math.inf):
            continue
        for v, w in adj[u]:
            if d + w < best.get(v, math.inf):
                best[v], prev[v] = d + w, u
                heapq.heappush(heap, (d + w, v))
    if goal != start and goal not in prev:
        return [start]
    out = [goal]
    while out[0] != start:
        out.insert(0, prev[out[0]])
    return out


class Walker:
    def __init__(self, vid: str, site: dict, rng: random.Random, opted_in: bool):
        self.vid, self.site, self.rng, self.opted_in = vid, site, rng, opted_in
        self.paths = site["paths"]
        self.unit_m = self.paths["metres_per_map_width"]
        m = site["site"]["map"]
        self.aspect = m["height"] / m["width"]
        stops = [mo for mo in site["monuments"] if mo.get("node")]
        self.plan = rng.sample(stops, k=min(len(stops), rng.randint(3, 5)))
        self.node = site["gates"][0].get("node", "N01")
        self.x, self.y = self._xy(self.node)
        self.route: list[str] = []
        self.wait = 0.0
        self.next_ping = 0.0
        self.target_title = None
        self._next_leg()

    def _xy(self, node):
        n = self.paths["nodes"][node]
        return n["x"], n["y"]

    def _next_leg(self):
        if not self.plan:                      # seen everything planned: wander to another monument
            stops = [mo for mo in self.site["monuments"] if mo.get("node") and mo["node"] != self.node]
            self.plan = [self.rng.choice(stops)]
        target = self.plan.pop(0)
        self.target_title = target["title"]
        self.route = shortest_path(self.paths, self.node, target["node"])[1:]

    def step(self, dt: float):
        if self.wait > 0:
            self.wait -= dt
            return
        budget = SPEED_M_PER_S * dt
        while budget > 0 and self.route:
            tx, ty = self._xy(self.route[0])
            dist_m = math.hypot(tx - self.x, (ty - self.y) * self.aspect) * self.unit_m
            if dist_m <= budget:
                self.x, self.y, self.node = tx, ty, self.route.pop(0)
                budget -= dist_m
            else:
                f = budget / dist_m
                self.x += (tx - self.x) * f
                self.y += (ty - self.y) * f
                budget = 0
        if not self.route:                      # arrived at a monument: look around, then move on
            self.wait = self.rng.uniform(*DWELL)
            self._next_leg()

    def position(self) -> dict:
        return {"x": round(self.x, 4), "y": round(self.y, 4), "heading_to": self.target_title,
                "at_monument": self.wait > 0}
