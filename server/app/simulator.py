"""Crowd simulator: virtual visitors (marked 'sim') who arrive, get scanned at the gates, wander between zones,
send anonymous location pings, follow staff recommendations, and leave.

Everything they do goes through the same code as real phones and scanners, so the dashboard can't tell them apart.
"""
import math
import random
import secrets
from dataclasses import dataclass
from datetime import datetime

from . import crowd, scans
from . import tickets as tk

# Default gate set-up (Heritage Fort). A site file can replace these under "simulation".
ENTRY_SCANNERS = ("SC1", "SC2")          # Sun Gate lanes
EXIT_CHOICES = (("SC3", 0.7), ("SC1", 0.15), ("SC2", 0.15))   # most people leave by the East Gate
WARM_SHARE = {"A": 0.42, "B": 0.29, "C": 0.29}
IN_SUBZONE = 0.8            # share of people in a zone with sub-zones (buildings) who are inside one of them
HEARTBEAT_EVERY = 5
OFFLINE_SECONDS = 45

SCENARIOS = {
    # rate: arrivals per second · first: which zone people go to first · visits: zones per visit · dwell: seconds
    # groups: tour groups arriving together every (min, max) seconds, (min, max) people, heading for one zone
    # hold: keep this zone inside a % band once it gets there (so a jam lasts, instead of growing forever)
    "normal": {"rate": 2.0, "first": {"A": 0.55, "B": 0.3, "C": 0.15}, "visits": (2, 4),
               "dwell": {"A": (40, 100), "B": (40, 100), "C": (40, 100)},
               "groups": {"every": (35, 70), "size": (20, 35), "first": {"A": 0.55, "B": 0.35, "C": 0.1}}},
    "festival_rush": {"rate": 5.5, "first": {"A": 0.85, "B": 0.1, "C": 0.05}, "visits": (1, 2),
                      "dwell": {"A": (120, 180), "B": (40, 80), "C": (40, 80)},
                      "groups": {"every": (30, 50), "size": (25, 40), "first": {"A": 1.0}},
                      "hold": {"zone": "A", "band": (86, 96)}},
}


def site_scenarios(sim_cfg: dict) -> dict:
    """The standard scenarios, with any per-site changes from the site file laid on top."""
    out = {}
    for name, base in SCENARIOS.items():
        merged = dict(base)
        for k, v in (sim_cfg.get("scenarios", {}).get(name) or {}).items():
            merged[k] = v
        out[name] = merged
    return out


FOLLOW_ADVICE = 0.3         # share of new arrivals who follow "Visit Zone X first"
EVACUATE_RATE = 0.02             # per second, per visitor, during an emergency
MOVE_RATE_WHEN_ADVISED = 0.007   # per second, chance someone in a red/amber zone moves on after advice


@dataclass
class SimVisitor:
    vid: str
    qr: str
    zone: str
    visits_left: int
    next_move: float
    next_ping: float
    pending_sync: bool = False
    x: float | None = None          # last position on the map
    y: float | None = None
    pos_zone: str | None = None


class Simulator:
    def __init__(self, conn, signer, site: dict, rng: random.Random | None = None):
        self.conn, self.signer, self.site = conn, signer, site
        self.site_id = site["site"]["id"]
        self.zones = {z["id"]: z for z in site["zones"]}
        lv = site["site"]["crowd_levels"]
        self.amber_from, self.red_from = lv["amber_from_pct"], lv["red_from_pct"]
        self.rng = rng or random.Random()
        cfg = site.get("simulation") or {}
        self.scenarios = site_scenarios(cfg)
        self.entry_scanners = tuple(cfg.get("entry_scanners", ENTRY_SCANNERS))
        self.exit_choices = {k: w for k, w in cfg.get("exit_choices", EXIT_CHOICES)}
        self.offline_lane = cfg.get("offline_scanner", "SC2")
        self.warm_share = cfg.get("warm_share", WARM_SHARE)
        self.move_by_capacity = cfg.get("move_by_capacity", False)
        self.scanner_ids = [sc["id"] for sc in site.get("scanners", [])] or ["SC1", "SC2", "SC3"]
        self.subzones: dict[str, list] = {}
        for sz in site.get("subzones") or []:
            self.subzones.setdefault(sz["parent"], []).append(sz)
        self.running = False
        self.scenario = "normal"
        self.params = self.scenarios["normal"]
        self.visitors: dict[str, SimVisitor] = {}
        self.t = 0.0                      # simulator clock, seconds
        self._arrival_debt = 0.0
        self._next_group = 20.0           # first tour group arrives 20 s after starting
        self._next_heartbeat = 0.0
        self.offline_scanner: str | None = None
        self.offline_until = 0.0
        self.offline_queue: list[dict] = []
        self.phones: dict = {}            # real visitors' simulated walks, by visitor id

    # ------------------------------------------------------------ real phones (simulated walks)
    def add_phone(self, vid: str) -> None:
        from .walkers import Walker
        row = self.conn.execute("SELECT location_opt_in FROM visitors WHERE id = ?", (vid,)).fetchone()
        if row is not None and self.site.get("paths") and vid not in self.phones:
            self.phones[vid] = Walker(vid, self.site, self.rng, bool(row["location_opt_in"]))

    def remove_phone(self, vid: str) -> None:
        self.phones.pop(vid, None)

    def phone_position(self, vid: str) -> dict | None:
        w = self.phones.get(vid)
        return w.position() if w else None

    def phone_markers(self) -> list[dict]:
        """Real phones for the control room map: only visitors who agreed to share their location."""
        return [w.position() | {"id": vid[-4:]} for vid, w in self.phones.items() if w.opted_in]

    def tick_phones(self, now: datetime, dt: float = 1.0) -> None:
        from .walkers import PING_EVERY
        if not self.phones:
            return
        at = now.isoformat(timespec="seconds")
        opt = {r["id"]: r["location_opt_in"] for r in self.conn.execute(
            f"SELECT id, location_opt_in FROM visitors WHERE id IN ({','.join('?' * len(self.phones))})",
            list(self.phones))}
        with self.conn:
            for vid, w in list(self.phones.items()):
                if vid not in opt:                      # visitor deleted their data
                    del self.phones[vid]
                    continue
                w.opted_in = bool(opt[vid])
                w.step(dt)
                w.next_ping -= dt
                if w.opted_in and w.next_ping <= 0:
                    zone = crowd.zone_of(w.x, w.y, self.site["zones"])
                    self.conn.execute("INSERT INTO pings (visitor_id, zone_id, x, y, method, at) VALUES (?,?,?,?,'sim',?)",
                                      (vid, zone, round(w.x, 4), round(w.y, 4), at))
                    w.next_ping = PING_EVERY

    # ------------------------------------------------------------ control
    def status(self) -> dict:
        return {"running": self.running, "scenario": self.scenario, "inside": len(self.visitors),
                "offline_scanner": self.offline_scanner,
                "offline_seconds_left": max(0, round(self.offline_until - self.t)) if self.offline_scanner else 0}

    def start(self, now: datetime, warm: bool = True) -> None:
        self.running = True
        if warm and not self.visitors:
            self._warm_start(now)

    def stop(self) -> None:
        self.running = False

    def set_scenario(self, name: str) -> None:
        if name == "gate_offline":
            self.offline_scanner, self.offline_until = self.offline_lane, self.t + OFFLINE_SECONDS
            return
        if name not in self.scenarios:
            raise ValueError(f"unknown scenario {name}")
        self.scenario, self.params = name, self.scenarios[name]
        self._next_group = self.t + 8           # a group arrives soon after switching, so the change is visible

    def reset(self) -> None:
        self.running = False
        self.visitors.clear()
        self.phones.clear()
        self.offline_scanner, self.offline_queue = None, []
        self.scenario, self.params = "normal", self.scenarios["normal"]

    # ------------------------------------------------------------ helpers
    def _pick(self, weights: dict) -> str:
        r, acc = self.rng.random() * sum(weights.values()), 0.0
        for k, w in weights.items():
            acc += w
            if r <= acc:
                return k
        return k

    def _counts(self) -> dict:
        c = {z: 0 for z in self.zones}
        for v in self.visitors.values():
            c[v.zone] += 1
        return c

    def _level(self, zone: str, counts: dict) -> str:
        pct = 100 * counts[zone] / self.zones[zone]["capacity"]
        return "red" if pct >= self.red_from else "amber" if pct >= self.amber_from else "green"

    def _advice(self) -> tuple[str | None, bool, bool]:
        recommend, hold, emergency = None, False, False
        for a in crowd.active_actions(self.conn):
            if a["kind"] == "recommend_zone":
                recommend = a["payload"].get("zone")
            elif a["kind"] == "hold_entry":
                hold = True
            elif a["kind"] == "emergency":
                emergency = hold = True
        return (None if emergency else recommend), hold, emergency

    def _pct(self, zone: str, counts: dict) -> float:
        return 100 * counts[zone] / self.zones[zone]["capacity"]

    def _quietest(self, counts: dict) -> str:
        return min(self.zones, key=lambda k: self._pct(k, counts))

    def _hold_factor(self, counts: dict) -> tuple[float, str | None]:
        """Festival rush: once the jammed zone is inside its red band, slow arrivals so it stays there for a while
        (real crowds plateau at a bottleneck rather than growing forever)."""
        hold = self.params.get("hold")
        if not hold:
            return 1.0, None
        # whichever zone is fullest sets the pace (after staff advice the jam can move)
        z = max(self.zones, key=lambda k: counts[k] / self.zones[k]["capacity"])
        pct = 100 * counts[z] / self.zones[z]["capacity"]
        lo, hi = hold["band"]
        if pct >= hi:
            return 0.25, z
        if pct >= lo:
            return 0.6, None
        return 1.0, None

    def _dwell(self, zone: str) -> float:
        lo, hi = self.params["dwell"][zone]
        return self.rng.uniform(lo, hi)

    def _scan(self, scanner: str, direction: str, qr: str, at: str) -> bool:
        """Scan through the real gate logic, or queue it if this lane is 'offline'. Returns True if queued."""
        if scanner == self.offline_scanner:
            self.offline_queue.append({"scanner_id": scanner, "direction": direction, "qr": qr, "scanned_at": at})
            return True
        scans.process_scan(self.conn, self.signer.public_key, self.site_id, scanner, direction, qr, at, at,
                           source="sim")
        return False

    def _arrival_area(self, zone: str) -> list:
        """Where in the zone a newcomer ends up: mostly inside one of its buildings, if it has any."""
        subs = self.subzones.get(zone)
        if subs and self.rng.random() < IN_SUBZONE:
            return self._pick_weighted(subs)["polygon"]
        return self.zones[zone]["polygon"]

    def _pick_weighted(self, subs: list) -> dict:
        r, acc = self.rng.random() * sum(s["capacity"] for s in subs), 0.0
        for s in subs:
            acc += s["capacity"]
            if r <= acc:
                return s
        return subs[-1]

    def _area_of(self, zone: str, x: float, y: float) -> list:
        """The smallest area this point is in: its building if it is inside one, else the zone."""
        for s in self.subzones.get(zone, ()):
            if crowd.point_in_polygon(x, y, s["polygon"]):
                return s["polygon"]
        return self.zones[zone]["polygon"]

    def _ping(self, v: SimVisitor, at: str) -> None:
        x = y = None
        if v.pos_zone == v.zone and v.x is not None:       # same zone: wander a few steps, like a person would
            poly = self._area_of(v.zone, v.x, v.y)          # (staying in the same building)
            step = 0.018 if poly is self.zones[v.zone]["polygon"] else 0.01
            for _ in range(8):
                nx, ny = v.x + self.rng.gauss(0, step), v.y + self.rng.gauss(0, step)
                if crowd.point_in_polygon(nx, ny, poly):
                    x, y = round(nx, 4), round(ny, 4)
                    break
        if x is None:                                       # just arrived in this zone
            x, y = crowd.random_point(self._arrival_area(v.zone), self.rng)
        v.x, v.y, v.pos_zone = x, y, v.zone
        self.conn.execute("INSERT INTO pings (visitor_id, zone_id, x, y, method, at) VALUES (?,?,?,?,'sim',?)",
                          (v.vid, v.zone, x, y, at))
        v.next_ping = self.t + self.rng.uniform(3, 5)

    def _new_visitor(self, now_iso: str, first_zone: str, scanner: str) -> SimVisitor:
        vid = "sim_" + secrets.token_hex(6)
        tk.ensure_visitor(self.conn, vid, now_iso, source="sim", location_opt_in=True)
        t = tk.issue_ticket(self.conn, self.signer, self.site_id, vid, now_iso[:10], now_iso, source="sim")
        v = SimVisitor(vid, t["qr"], first_zone, self.rng.randint(*self.params["visits"]) - 1,
                       self.t + self._dwell(first_zone), self.t)
        v.pending_sync = self._scan(scanner, "entry", t["qr"], now_iso)
        self.visitors[vid] = v
        self._ping(v, now_iso)
        return v

    def _warm_start(self, now: datetime) -> None:
        """Start with a realistic crowd already inside, so the dashboard isn't empty."""
        at = now.isoformat(timespec="seconds")
        avg_stay = sum(sum(r) / 2 for r in self.params["dwell"].values()) / 3 * sum(self.params["visits"]) / 2
        n = int(self.params["rate"] * avg_stay)
        with self.conn:
            for _ in range(n):
                v = self._new_visitor(at, self._pick(self.warm_share), self.rng.choice(self.entry_scanners))
                v.next_move = self.t + self.rng.uniform(0, self._dwell(v.zone))

    # ------------------------------------------------------------ one step
    def tick(self, now: datetime, dt: float = 1.0) -> None:
        if not self.running:
            return
        self.t += dt
        at = now.isoformat(timespec="seconds")
        recommend, hold, emergency = self._advice()
        counts = self._counts()
        with self.conn:
            # scanners say "I'm alive" (the offline lane stays silent)
            if self.t >= self._next_heartbeat:
                for s in self.scanner_ids:
                    if s != self.offline_scanner:
                        scans.heartbeat(self.conn, s, at)
                self._next_heartbeat = self.t + HEARTBEAT_EVERY

            # the offline lane comes back and uploads what it saved
            if self.offline_scanner and self.t >= self.offline_until:
                if self.offline_queue:
                    scans.process_batch(self.conn, self.signer.public_key, self.site_id, self.offline_queue, at,
                                        source="sim")
                self.offline_scanner, self.offline_queue = None, []
                for v in self.visitors.values():
                    v.pending_sync = False

            # arrivals: a steady stream, plus tour groups arriving together
            if not hold:
                factor, full_zone = self._hold_factor(counts)
                self._arrival_debt += self.params["rate"] * factor * dt
                n = int(self._arrival_debt)
                self._arrival_debt -= n
                for _ in range(n):
                    if recommend and self.rng.random() < FOLLOW_ADVICE:
                        # follow the advice while that zone has room; once it fills, people spread out
                        first = recommend if self._pct(recommend, counts) < 70 else self._quietest(counts)
                    else:
                        first = self._pick(self.params["first"])
                    self._new_visitor(at, first, self.rng.choice(self.entry_scanners))
                    counts[first] += 1
                g = self.params.get("groups")
                if g and self.t >= self._next_group:
                    target = self._pick(g["first"])
                    if recommend or target == full_zone:       # advice is on, or the jam is at its peak:
                        target = min(self.zones,               # the guide takes the group somewhere quiet
                                     key=lambda k: counts[k] / self.zones[k]["capacity"])
                    for _ in range(self.rng.randint(*g["size"])):
                        self._new_visitor(at, target, self.rng.choice(self.entry_scanners))
                        counts[target] += 1
                    self._next_group = self.t + self.rng.uniform(*g["every"])

            # moving on, following advice, leaving
            leaving = []
            for v in self.visitors.values():
                if emergency:                      # everyone heads out; most are gone within a few minutes
                    if not v.pending_sync and self.rng.random() < EVACUATE_RATE * dt:
                        leaving.append(v)
                    continue
                advised_move = (recommend and v.zone != recommend and self._level(v.zone, counts) != "green"
                                and self.rng.random() < MOVE_RATE_WHEN_ADVISED * dt)
                if self.t >= v.next_move or advised_move:
                    if v.visits_left > 0 or advised_move:
                        nxt = (self._advised_destination(v.zone, recommend, counts) if advised_move
                               else self._next_zone(v.zone, recommend, counts))
                        counts[v.zone] -= 1
                        counts[nxt] += 1
                        v.zone, v.visits_left = nxt, max(0, v.visits_left - 1)
                        v.next_move = self.t + self._dwell(nxt)
                        self._ping(v, at)
                    elif not v.pending_sync:
                        leaving.append(v)
                    continue
                if self.t >= v.next_ping:
                    self._ping(v, at)
            for v in leaving:
                scanner = self._pick(self.exit_choices)
                self._scan(scanner, "exit", v.qr, at)
                del self.visitors[v.vid]

    def _advised_destination(self, current: str, recommend: str, counts: dict) -> str:
        """Half go where staff advised (unless it's already red); the rest pick the quietest other zone."""
        if self._pct(recommend, counts) < 70 and self.rng.random() < 0.5:
            return recommend
        others = [z for z in self.zones if z != current]
        return min(others, key=lambda z: counts[z] / self.zones[z]["capacity"])

    def _next_zone(self, current: str, recommend: str | None, counts: dict) -> str:
        if recommend and recommend != current and self.rng.random() < FOLLOW_ADVICE:
            return recommend
        options = [z for z in self.zones if z != current]
        # people drift away from crowded places
        weights = {z: 1.0 / (1 + math.exp((100 * counts[z] / self.zones[z]["capacity"] - 70) / 8)) for z in options}
        if self.move_by_capacity:                        # bigger zones draw more people (sites with uneven zones)
            weights = {z: w * self.zones[z]["capacity"] for z, w in weights.items()}
        return self._pick(weights)
