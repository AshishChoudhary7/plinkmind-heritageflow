// Keeps one thing standing firmly in the room, on phones whose browser has no AR of its own (iPhones). Used by rebuild.js.
//
// track.js follows spots from picture to picture and forgets them once they leave the view. This adds a memory, which makes it SLAM
// (finding its way in a map it draws itself):
//   keyframes    pictures kept from different places, with the spots that were seen in them
//   landmarks    those spots, with their place in the room. Seen again, they are recognised by how they looked, so looking away and
//                back, or walking around, ends where it began
//   adjusting    after each new keyframe, the last keyframes and their landmarks are shifted until they fit together best
//   finding back when the camera was covered or moved too fast, the keyframes say where it is, without the server
//
// The site server is only needed to say where the thing stands: a few looks, their middle, and then it is anchored. Later answers
// don't move it, unless several of them agree that it stands somewhere clearly different.
import { Tracker, aboutY, corners, facing, flip, follow, place, ray, solve, times, wrap } from "./track.js";

const LOOKS = 3, KEYS = 60, MARKS = 700, NEAR = .14, TURN = .2;          // looks before it is anchored; keyframes and landmarks kept; a new keyframe after metres, or radians
const WRONG = .35, WRONG_TURN = .12;                                       // metres and radians: further off than this, said by most of the last answers, and it is placed anew
const middle = (a) => { const s = [...a].sort((x, y) => x - y), n = s.length; return n % 2 ? s[n >> 1] : (s[n / 2 - 1] + s[n / 2]) / 2; };
const middleAngle = (a) => wrap(a[0] + middle(a.map((x) => wrap(x - a[0]))));
const apart = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const angle = (P, Q) => Math.acos(Math.max(-1, Math.min(1, P[2] * Q[2] + P[5] * Q[5] + P[8] * Q[8])));                       // between two directions of view
// where X is in the picture of a camera at C, R: [u, v, distance ahead], or null if behind
const see = (X, C, R, f) => { const x = X[0] - C[0], y = X[1] - C[1], z = X[2] - C[2], d = -(R[2] * x + R[5] * y + R[8] * z); return d < .15 ? null : [f * (R[0] * x + R[3] * y + R[6] * z) / d, -f * (R[1] * x + R[4] * y + R[7] * z) / d, d]; };

export class Slam extends Tracker {
  // at: where the thing stands on the map, in metres [x, y, z]
  constructor(at) { super(); Object.assign(this, { thing: at, keys: [], marks: [], says: [], anchored: false, since: 0, turnNo: 0, lostAt: null, guess: 0, found: 0, adrift: 0 }); }

  // ------------------------------------------------------------------ where the thing stands
  // D: how one answer of the server says the phone's own frame lies on the map
  settle(D) {
    const r = aboutY(-D.yaw), d = this.thing.map((v, i) => v - D.t[i]);
    this.says.push({ yaw: D.yaw, at: [r[0] * d[0] + r[2] * d[2], this.thing[1], r[6] * d[0] + r[8] * d[2]] });          // always on the floor, as the phone sees it: height 0 of its own frame
    if (this.says.length > 15) this.says.shift();
    this.answers++; this.since++;
    if (!this.anchored) {
      const m = this.agreed(this.says); this.lay(m);
      const near = this.says.filter((s) => apart(s.at, m.at) < .3 && Math.abs(wrap(s.yaw - m.yaw)) < .1).length;
      if ((near >= LOOKS) || this.says.length >= 6) { this.anchored = true; this.since = 0; }
    } else if (this.since >= 5) {
      const m = this.agreed(this.says.slice(-7)), now = this.stands();
      if (apart(m.at, now.at) > WRONG || Math.abs(wrap(m.yaw - now.yaw)) > WRONG_TURN) { this.says = this.says.slice(-5); this.lay(this.agreed(this.says)); this.since = 0; }
    }
  }
  agreed(list) { return { yaw: middleAngle(list.map((s) => s.yaw)), at: [0, 1, 2].map((i) => middle(list.map((s) => s.at[i]))) }; }
  stands() { const { yaw, t } = this.map, r = aboutY(-yaw), d = this.thing.map((v, i) => v - t[i]); return { yaw, at: [0, 1, 2].map((i) => r[i * 3] * d[0] + r[i * 3 + 1] * d[1] + r[i * 3 + 2] * d[2]) }; }
  lay({ yaw, at }) { const r = aboutY(yaw); this.map = { yaw, t: this.thing.map((v, i) => v - (r[i * 3] * at[0] + r[i * 3 + 1] * at[1] + r[i * 3 + 2] * at[2])) }; this.changed++; }
  // Nobody is looking at it: the best moment to use what has been learnt since, about its place and about the height of the floor
  refine() { if (this.anchored && this.says.length > LOOKS) this.lay(this.agreed(this.says)); }

  // map -> the phone's own frame
  own(X) { const { yaw, t } = this.map, r = aboutY(-yaw), d = X.map((v, i) => v - t[i]); return [0, 1, 2].map((i) => r[i * 3] * d[0] + r[i * 3 + 1] * d[1] + r[i * 3 + 2] * d[2]); }

  // ------------------------------------------------------------------ answers of the server
  anchor(id, a) {
    const f = this.film.find((p) => p.id === id); if (!f || (a.spots?.length || 0) < 9) return false;
    const L = Math.max(f.w, f.h), F = this.anchored && this.f ? this.f : a.focal * L, spots = a.spots.map(([x, y, z, u, v]) => ({ X: [x, y, z], u: u * L, v: v * L }));
    const s = place(spots, F, [a.x, a.y, a.z], times(aboutY(a.turn), f.S), .4); if (!s || s.n < 9) return false;
    const seen = spots.filter((p) => p.e < 5);
    // Turning fast, the phone knows its direction but only guesses how far it moved. Then it goes by the answer, as if it had been lost
    const adrift = this.anchored && this.adrift && id > this.adrift;
    if (!adrift && this.good && f.pose && f.run === this.run) {                       // followed without a break since that picture: it only says where the thing stands
      const yaw = wrap(facing(s.R) - facing(f.pose.R)), r = aboutY(yaw), back = aboutY(-yaw), c = f.pose.C, t = [0, 1, 2].map((i) => s.C[i] - (r[i * 3] * c[0] + r[i * 3 + 1] * c[1] + r[i * 3 + 2] * c[2]));
      this.settle({ yaw, t });
      if (this.spots.length < 40) {                                        // and helps out with spots, where there are few
        for (const p of seen) { const d = p.X.map((v, i) => v - t[i]); p.X = [0, 1, 2].map((i) => back[i * 3] * d[0] + back[i * 3 + 1] * d[1] + back[i * 3 + 2] * d[2]); p.scan = true; }
        this.waiting = { at: id, spots: seen, f: F, turn: a.turn, pose: { C: [...c], R: f.pose.R }, n: 0, good: true, run: this.run };
      }
      return true;
    }
    if (!adrift && this.anchored && this.good) return true;                              // found its own way back meanwhile
    // Lost, or the first time. When the thing is anchored already, the answer is put into the phone's own frame, so that it stays where it stands
    let pose = s;
    if (this.anchored) { for (const p of seen) p.X = this.own(p.X); pose = { C: this.own(s.C), R: times(aboutY(-this.map.yaw), s.R) }; }
    for (const p of seen) { p.scan = true; if (Math.abs(p.X[1]) < .04) { p.X[1] = 0; p.floor = true; } }
    this.waiting = { at: id, spots: seen, f: F, turn: a.turn, pose, n: 0, good: true, run: -1, adrift };
    return true;
  }

  catchUp() {
    const t = this.waiting; let k = this.film.findIndex((p) => p.id === t.at), most = 7;
    if (k < 0) { this.waiting = null; return; }
    for (; most-- && k < this.film.length - 2; k++) { this.step(t, this.film[k], this.film[k + 1]); if (!t.good) { this.waiting = null; return; } t.at = this.film[k + 1].id; }
    if (k < this.film.length - 2) return;
    this.waiting = null;
    if (!t.adrift && this.good && this.at === t.at) {                                       // helping out: the position stays, only spots that agree with it come in
      if (t.run !== this.run) return;
      const { C, R } = this.pose;
      for (const s of t.spots) { const p = see(s.X, C, R, this.f); if (p && Math.hypot(p[0] - s.u, p[1] - s.v) < 3 && !this.spots.some((o) => Math.hypot(o.u - s.u, o.v - s.v) < 9)) this.spots.push(s); }
      return;
    }
    if (!this.anchored) { this.run++; this.keys = []; this.marks = []; this.says = []; this.map = { yaw: 0, t: [0, 0, 0] }; this.answers = 0; this.changed++; this.says.push({ yaw: 0, at: [...this.thing] }); }          // starting afresh
    else { if (t.adrift) { this.keys = this.keys.filter((k) => k.id < this.adrift); this.close = null; } this.adrift = 0; this.guess = this.keys.length ? 1 : 0; this.run++; this.changed++; }                // roughly right, until something known comes into view
    this.buds = []; this.spots = t.spots; this.f = t.f; this.pose = t.pose; this.at = t.at; this.good = true;
  }

  // ------------------------------------------------------------------ every picture
  picture(grey, w, h, q) {
    const was = this.good && { pose: this.pose, S: this.film.at(-1)?.S };
    super.picture(grey, w, h, q);
    const f = this.film.at(-1);
    if (was && !this.good) this.lostAt = was;
    if (!this.good && this.lostAt && this.keys.length) {
      const back = this.findBack(f, this.lostAt.pose.C, times(this.lostAt.pose.R, times(flip(this.lostAt.S), f.S)));
      if (back) { this.good = true; this.guess = 0; this.found++; this.run++; this.changed++; this.waiting = null; this.takeUp(f, back); }
    } else if (this.good && this.guess && ++this.guess > 90) this.guess = 0;                  // three seconds, and nothing known: a new corner of the room
    else if (this.good && this.guess && f.id % 6 === 0) {
      const back = this.findBack(f, this.pose.C, this.pose.R, .12);
      if (back) { this.guess = 0; this.found++; this.run++; this.changed++; this.takeUp(f, back); }
    }
    if (this.good && !this.adrift && this.thin > 12) this.adrift = f.id - 12;
    if (this.adrift && (!this.good || this.spots.filter((s) => s.lm && s.lm.born < this.adrift).length > 12)) this.adrift = 0;          // back among things it knows
    if (this.good) { this.lostAt = null; if (!this.guess) { this.lookOut(f); this.keep(f); } }
    return this.good;
  }
  takeUp(f, back) { this.pose = { C: back.C, R: back.R, n: back.n, miss: back.miss }; this.spots = back.spots; this.buds = []; this.n = back.n; this.finish(f); }

  // landmarks that should be in view but aren't followed: look for each where it should be, as it looked in the nearest keyframe.
  // And some of those that are followed, so that they don't creep away bit by bit.
  lookOut(f) {
    const { C, R } = this.pose, cx = f.w / 2 - .5, cy = f.h / 2 - .5;
    if (f.id % 5 === 0 || !this.close) this.close = this.keys.map((k) => [angle(k.R, R) + .5 * apart(k.C, C), k]).filter(([, k]) => angle(k.R, R) < .5 && apart(k.C, C) < 1.5).sort((a, b) => a[0] - b[0]).slice(0, 4).map(([, k]) => k);
    const on = new Map(this.spots.filter((s) => s.lm).map((s) => [s.lm, s])), list = [], had = new Set();
    for (const k of this.close) for (const o of k.seen) if (!had.has(o.lm) && !o.lm.gone) { had.add(o.lm); list.push([k, o]); }
    if (!list.length) return;
    let tries = 0, checks = 0;
    for (let n = 0; n < list.length && tries < 14; n++) {
      const [k, o] = list[(this.turnNo++) % list.length], lm = o.lm, s = on.get(lm); if (s ? checks > 5 : this.spots.length >= 110) continue;
      const p = see(lm.X, C, R, this.f), before = see(lm.X, k.C, k.R, this.f); if (!p || !before || Math.abs(p[0]) > cx - 8 || Math.abs(p[1]) > cy - 8) continue;
      const near = before[2] / p[2]; if (near < .72 || near > 1.4) continue;
      const to = follow(k.p, f.p, o.u + cx, o.v + cy, (s ? s.u : p[0]) + cx, (s ? s.v : p[1]) + cy);
      if (s) { checks++; if (to && Math.hypot(to[0] - cx - s.u, to[1] - cy - s.v) < 2.5) { s.u = to[0] - cx; s.v = to[1] - cy; } continue; }
      tries++;
      if (to && Math.hypot(to[0] - cx - p[0], to[1] - cy - p[1]) < 5) { lm.miss = 0; this.spots.push({ X: lm.X, u: to[0] - cx, v: to[1] - cy, bad: 0, own: true, lm, floor: lm.floor }); on.set(lm, this.spots.at(-1)); }
      else if (++lm.miss > 25) lm.gone = true;                                 // moved, or never was a real corner
    }
  }

  // Lost, or not sure. The sensors know the direction; which keyframe looked that way, and where from do its spots look like this?
  findBack(f, C0, R0, lean = .06) {
    const cx = f.w / 2 - .5, cy = f.h / 2 - .5, F = this.f, close = this.keys.map((k) => [angle(k.R, R0) + .15 * apart(k.C, C0), k]).filter(([a]) => a < .55).sort((a, b) => a[0] - b[0]), pick = close.slice(0, 2);
    if (close.length > 2) pick.push(close[2 + f.id % (close.length - 2)]);
    for (const [, k] of pick) {
      const D = times(flip(R0), k.R), on = [];
      for (const o of k.seen) {
        if (o.lm.gone) continue;
        const x = o.u / F, y = -o.v / F, d = -(D[6] * x + D[7] * y - D[8]); if (d < .3) continue;
        const u = F * (D[0] * x + D[1] * y - D[2]) / d, v = -F * (D[3] * x + D[4] * y - D[5]) / d; if (Math.abs(u) > cx - 8 || Math.abs(v) > cy - 8) continue;
        const to = follow(k.p, f.p, o.u + cx, o.v + cy, u + cx, v + cy); if (to) on.push({ X: o.lm.X, u: to[0] - cx, v: to[1] - cy, lm: o.lm, bad: 0, own: true, floor: o.lm.floor });
      }
      if (on.length < 12) continue;
      // with the direction known, two spots give the position
      const line = (s) => { const r = (a, b, w) => [0, 1, 2].map((i) => F * R0[i * 3 + a] * b + w * R0[i * 3 + 2]); return [r(0, 1, s.u), r(1, -1, s.v)].map((n) => [n, n[0] * s.X[0] + n[1] * s.X[1] + n[2] * s.X[2]]); };
      const eq = on.map(line); let best = null, most = 0;
      for (let i = 0; i < 70; i++) {
        const a = Math.floor(Math.random() * on.length), b = Math.floor(Math.random() * on.length); if (Math.hypot(on[a].u - on[b].u, on[a].v - on[b].v) < 40) continue;
        const A = new Float64Array(9), g = [0, 0, 0]; for (const [n, m] of [...eq[a], ...eq[b]]) for (let r = 0; r < 3; r++) { g[r] += n[r] * m; for (let c = 0; c < 3; c++) A[r * 3 + c] += n[r] * n[c]; }
        const C = solve(A, g, 3); if (!C || apart(C, C0) > 3) continue;
        let n = 0; for (const s of on) { const p = see(s.X, C, R0, F); if (p && Math.hypot(p[0] - s.u, p[1] - s.v) < 11) n++; }
        if (n > most) { most = n; best = C; }
      }
      if (most < 12 || most < on.length * .4) continue;
      const r = place(on, F, best, R0, .3, lean); if (!r || r.n < 12 || r.n < on.length * .4 || r.miss > 3) continue;
      return { ...r, spots: on.filter((s) => s.e < 4) };
    }
    return null;
  }

  // ------------------------------------------------------------------ new spots
  // How far away a new corner is, comes out of seeing it from several places. Taking it as soon as two lines of sight cross well enough
  // would favour those that seem closer than they are, and everything would shrink bit by bit. So every view counts, and a corner is
  // taken when its distance is known to within a twentieth; it keeps getting better for as long as it is followed.
  grow(a, b) {
    if (!this.good) { this.buds = []; return; }
    const { C, R } = this.pose, f = this.f, cx = b.w / 2 - .5, cy = b.h / 2 - .5, on = [];
    const look = (s) => { const l = s.views.at(-1); if (s.views.length < 40 && (!l || apart(l.C, C) > .025)) { s.views.push({ C, R, u: s.u, v: s.v }); return true; } };
    for (const s of this.buds) {
      if (look(s) && s.views.length > 2) {
        const d = distance(s, f); if (d === null) continue;                    // doesn't stay in one place
        // On the floor? The phone knows how high it is held, so a line of sight that goes down ends at a known distance
        if (d && s.r[1] < -.12 && d.off < .12) {
          const far = -s.C[1] / s.r[1];
          if (far < 7 && Math.abs(d.q * far - 1) < .02 + 1.5 * d.off) { if (this.spots.length < 100) this.spots.push({ X: s.C.map((c, i) => (i === 1 ? 0 : c + s.r[i] * far)), u: s.u, v: s.v, bad: 0, own: true, floor: true }); continue; }
        }
        if (d && d.off < .05) { if (this.spots.length < 90) this.spots.push({ X: d.X, u: s.u, v: s.v, bad: 0, own: true, C: s.C, r: s.r, views: s.views, w: trust(d.off) }); continue; }
      }
      on.push(s);
    }
    for (const s of this.spots) if (s.views && !(s.lm?.seen > 2) && look(s)) { const d = distance(s, f); if (d) { for (let i = 0; i < 3; i++) s.X[i] = d.X[i]; s.w = trust(d.off); } }
    this.buds = on;
    if (b.id % 4 === 0 && this.spots.length + on.length < 130) {
      const all = [...this.spots, ...on].map((s) => [s.u + cx, s.v + cy]);
      for (const [u, v] of corners(b.p, all, 30)) on.push({ u: u - cx, v: v - cy, C, r: ray(R, f, u - cx, v - cy), age: 0, views: [] });
    }
  }

  // ------------------------------------------------------------------ the memory
  keep(f) {
    if (!this.good || this.n < 14) return;
    const { C, R } = this.pose; if (this.keys.some((k) => apart(k.C, C) < NEAR && angle(k.R, R) < TURN)) return;
    const k = { id: f.id, p: f.p, C: [...C], R: [...R], seen: [] };
    for (const s of this.spots) {
      if (!(s.e < 3)) continue;
      if (!s.lm) { s.lm = { X: s.X, born: f.id, floor: s.floor, scan: s.scan ? [...s.X] : null, miss: 0, seen: 0, gone: false }; this.marks.push(s.lm); }
      s.lm.seen++; k.seen.push({ lm: s.lm, u: s.u, v: s.v });
    }
    if (k.seen.length < 12) return;
    this.keys.push(k); this.close = null; this.adjust();
    if (this.keys.length > KEYS) {                                            // drop the one that is most like another
      let worst = null, least = 9; for (let i = 1; i < this.keys.length - 5; i++) for (let j = 0; j < this.keys.length; j++) if (i !== j) { const d = apart(this.keys[i].C, this.keys[j].C) + angle(this.keys[i].R, this.keys[j].R); if (d < least) { least = d; worst = i; } }
      this.keys.splice(worst, 1);
    }
    if (this.marks.length > MARKS) { const used = new Set(this.keys.flatMap((x) => x.seen.map((o) => o.lm))); this.marks = this.marks.filter((m) => !m.gone && used.has(m)); }
  }

  // Bundle adjustment: the last eight keyframes and everything seen in them, held by all older keyframes that saw the same landmarks
  adjust(rounds = 4) {
    const F = this.f, free = this.keys.slice(Math.max(1, this.keys.length - 8)), nc = free.length, index = new Map(free.map((k, i) => [k, i])), marks = new Map();
    for (const k of free.length ? free : this.keys) for (const o of k.seen) if (!o.lm.gone) marks.set(o.lm, []);
    for (const k of this.keys) for (const o of k.seen) marks.get(o.lm)?.push([k, o]);
    for (let it = 0; it < rounds; it++) {
      const n = nc * 6, S = new Float64Array(n * n), g = new Float64Array(n), back = [];
      for (let i = 0; i < n; i++) S[i * n + i] = i % 6 < 3 ? 400 : 4000;                                                              // holds on lightly to where it was
      for (const [lm, list] of marks) {
        if (list.length < 2) continue;
        const V = new Float64Array(9), h = [0, 0, 0], Ws = [], soft = lm.scan ? 1 / .0036 : 4;
        for (let i = 0; i < 3; i++) { V[i * 4] = soft; h[i] = lm.scan ? soft * (lm.scan[i] - lm.X[i]) : 0; }
        if (lm.floor) { V[4] += 1e4; h[1] -= 1e4 * lm.X[1]; }                      // stays on the floor
        for (const [k, o] of list) {
          const R = k.R, x = lm.X[0] - k.C[0], y = lm.X[1] - k.C[1], z = lm.X[2] - k.C[2], px = R[0] * x + R[3] * y + R[6] * z, py = R[1] * x + R[4] * y + R[7] * z, pz = R[2] * x + R[5] * y + R[8] * z; if (pz > -.15) continue;
          const i = -1 / pz, a = F * i, eu = o.u - a * px, ev = o.v + a * py, e = Math.hypot(eu, ev), w = e > 12 ? 0 : e > 1.5 ? 1.5 / e : 1; if (!w) continue;
          const uz = a * px * i, vy = -a, vz = -a * py * i, Ju = [0, 1, 2].map((c) => a * R[c * 3] + uz * R[c * 3 + 2]), Jv = [0, 1, 2].map((c) => vy * R[c * 3 + 1] + vz * R[c * 3 + 2]);
          for (let r = 0; r < 3; r++) { h[r] += w * (Ju[r] * eu + Jv[r] * ev); for (let c = 0; c < 3; c++) V[r * 3 + c] += w * (Ju[r] * Ju[c] + Jv[r] * Jv[c]); }
          const at = index.get(k); if (at === undefined) continue;
          const Cu = [-Ju[0], -Ju[1], -Ju[2], uz * -py, a * -pz + uz * px, a * py], Cv = [-Jv[0], -Jv[1], -Jv[2], vy * pz + vz * -py, vz * px, vy * -px], W = new Float64Array(18), b = at * 6;
          for (let r = 0; r < 6; r++) { g[b + r] += w * (Cu[r] * eu + Cv[r] * ev); for (let c = 0; c < 6; c++) S[(b + r) * n + b + c] += w * (Cu[r] * Cu[c] + Cv[r] * Cv[c]); for (let c = 0; c < 3; c++) W[r * 3 + c] = w * (Cu[r] * Ju[c] + Cv[r] * Jv[c]); }
          Ws.push([b, W]);
        }
        const I = invert(V); if (!I) continue; back.push([lm, I, h, Ws]);
        const WI = Ws.map(([b, W]) => { const o = new Float64Array(18); for (let r = 0; r < 6; r++) for (let c = 0; c < 3; c++) o[r * 3 + c] = W[r * 3] * I[c] + W[r * 3 + 1] * I[3 + c] + W[r * 3 + 2] * I[6 + c]; return [b, o]; });
        for (const [b, A] of WI) {
          for (let r = 0; r < 6; r++) g[b + r] -= A[r * 3] * h[0] + A[r * 3 + 1] * h[1] + A[r * 3 + 2] * h[2];
          for (const [d, W] of Ws) for (let r = 0; r < 6; r++) for (let c = 0; c < 6; c++) S[(b + r) * n + d + c] -= A[r * 3] * W[c * 3] + A[r * 3 + 1] * W[c * 3 + 1] + A[r * 3 + 2] * W[c * 3 + 2];
        }
      }
      const x = n ? solve(S, g, n) : []; if (!x) return;
      for (const [lm, I, h, Ws] of back) {
        const q = [...h]; for (const [b, W] of Ws) for (let c = 0; c < 3; c++) for (let r = 0; r < 6; r++) q[c] -= W[r * 3 + c] * x[b + r];
        const d = [0, 1, 2].map((r) => I[r * 3] * q[0] + I[r * 3 + 1] * q[1] + I[r * 3 + 2] * q[2]), l = Math.hypot(...d), s = l > .3 ? .3 / l : 1; for (let i = 0; i < 3; i++) lm.X[i] += d[i] * s;          // in place: the spots followed now share it
      }
      free.forEach((k, i) => { const b = i * 6; k.C = [0, 1, 2].map((c) => k.C[c] + x[b + c]); k.R = times(k.R, little(x[b + 3], x[b + 4], x[b + 5])); });
    }
    for (const [lm, list] of marks) {                                       // landmarks that don't fit where they were seen from: not a fixed spot
      if (list.length < 3) continue; let bad = 0;
      for (const [k, o] of list) { const p = see(lm.X, k.C, k.R, F); if (!p || Math.hypot(p[0] - o.u, p[1] - o.v) > 5) bad++; }
      if (bad > list.length / 2) lm.gone = true;
    }
    this.spots = this.spots.filter((s) => !s.lm?.gone);
  }
}

// s: first seen from C along r, then in s.views. The distance that fits all views best: {X, off: how unsure, as a share}, 0 if it can't
// be told yet, null if nothing fits
function distance(s, f) {
  let q = 1 / 3, H = 0, sum = 0, n = 0;                                      // q: one over the distance, which is what pictures measure evenly
  for (let it = 0; it < 6; it++) {
    H = 1e-9; let g = 0; sum = n = 0;
    for (const { C, R, u, v } of s.views) {
      const w = [0, 1, 2].map((i) => s.r[i] + q * (s.C[i] - C[i])), t = [0, 1, 2].map((i) => s.C[i] - C[i]), k = (a, c) => R[c] * a[0] + R[3 + c] * a[1] + R[6 + c] * a[2];
      const px = k(w, 0), py = k(w, 1), d = -k(w, 2); if (d < .05) continue;
      const eu = u - f * px / d, ev = v + f * py / d, dd = -k(t, 2), Ju = f * (k(t, 0) * d - px * dd) / (d * d), Jv = -f * (k(t, 1) * d - py * dd) / (d * d);
      H += Ju * Ju + Jv * Jv; g += Ju * eu + Jv * ev; sum += eu * eu + ev * ev; n++;
    }
    q = Math.max(.02, Math.min(4, q + Math.max(-.5, Math.min(.5, g / H))));
  }
  if (n < 4) return 0;
  const off = .8 / Math.sqrt(H) / q; if (off < .05 && Math.sqrt(sum / n) > 1.6) return null;
  return { X: s.C.map((c, i) => c + s.r[i] / q), off, q };
}

const trust = (off) => 1 / (1 + (off / .02) ** 2);          // spots whose distance is still unsure would make every movement look smaller
const little = (x, y, z) => { const a = Math.hypot(x, y, z) || 1e-12, s = Math.sin(a) / a, c = (1 - Math.cos(a)) / (a * a); return [1 - c * (y * y + z * z), c * x * y - s * z, c * x * z + s * y, c * x * y + s * z, 1 - c * (x * x + z * z), c * y * z - s * x, c * x * z - s * y, c * y * z + s * x, 1 - c * (x * x + y * y)]; };
function invert(m) {
  const a = m[4] * m[8] - m[5] * m[7], b = m[5] * m[6] - m[3] * m[8], c = m[3] * m[7] - m[4] * m[6], d = m[0] * a + m[1] * b + m[2] * c; if (Math.abs(d) < 1e-12) return null;
  return [a / d, (m[2] * m[7] - m[1] * m[8]) / d, (m[1] * m[5] - m[2] * m[4]) / d, b / d, (m[0] * m[8] - m[2] * m[6]) / d, (m[2] * m[3] - m[0] * m[5]) / d, c / d, (m[1] * m[6] - m[0] * m[7]) / d, (m[0] * m[4] - m[1] * m[3]) / d];
}
