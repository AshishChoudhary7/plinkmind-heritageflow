// Holds things in place on phones whose browser can't do it by itself (iPhones).
//
// The site server says where the phone is, and hands back which spots of the scan it recognised in that picture, with their
// true place in the room. From then on this file follows those spots from one camera picture to the next, about 30 times a
// second, and works out from them where the phone is: close up, from the side, walking around. On the way it picks up more
// spots by itself, and works out where those are from having seen them from two places. The motion sensors say
// roughly how the phone turned, which is where each spot is looked for first. Every couple of seconds the server hands over
// fresh spots, so nothing adds up over time.
//
// Two frames, so that nothing jumps. The phone is followed in a frame of its own, which starts out equal to the map. Every answer of
// the server says how that frame lies on the map (`map`: a turn and a shift). Single answers are a few centimetres off, each time
// differently, so they are averaged: strongly while standing still, less while walking, when following slowly drifts away.
//
// Map frame: the scan's metres, x right, y up, z down the map. Pictures are grey, small, and only kept in memory.

// KEEP: more than three seconds, the longest a server answer should take
const LONG = 480, LEVELS = 4, HALF = 4, MOST = 90, KEEP = 110;        // picture size, picture pyramid, half a patch, spots followed, pictures remembered
const FEW = 9;                                                       // fewer agreeing spots than this isn't trusted

// ------------------------------------------------------------------ small geometry: 3x3 matrices as flat arrays, row by row
export const matrix = ([x, y, z, w]) => [1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w), 2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w), 2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)];
export const times = (a, b) => { const o = new Array(9); for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) o[r * 3 + c] = a[r * 3] * b[c] + a[r * 3 + 1] * b[c + 3] + a[r * 3 + 2] * b[c + 6]; return o; };
export const flip = (a) => [a[0], a[3], a[6], a[1], a[4], a[7], a[2], a[5], a[8]];
export const aboutY = (a) => { const c = Math.cos(a), s = Math.sin(a); return [c, 0, s, 0, 1, 0, -s, 0, c]; };
const small = (x, y, z) => { const a = Math.hypot(x, y, z) || 1e-12, s = Math.sin(a / 2) / a; return matrix([x * s, y * s, z * s, Math.cos(a / 2)]); };
export function quaternion(m) {
  const t = m[0] + m[4] + m[8]; let q;
  if (t > 0) { const s = Math.sqrt(t + 1) * 2; q = [(m[7] - m[5]) / s, (m[2] - m[6]) / s, (m[3] - m[1]) / s, s / 4]; }
  else if (m[0] > m[4] && m[0] > m[8]) { const s = Math.sqrt(1 + m[0] - m[4] - m[8]) * 2; q = [s / 4, (m[1] + m[3]) / s, (m[2] + m[6]) / s, (m[7] - m[5]) / s]; }
  else if (m[4] > m[8]) { const s = Math.sqrt(1 + m[4] - m[0] - m[8]) * 2; q = [(m[1] + m[3]) / s, s / 4, (m[5] + m[7]) / s, (m[2] - m[6]) / s]; }
  else { const s = Math.sqrt(1 + m[8] - m[0] - m[4]) * 2; q = [(m[2] + m[6]) / s, (m[5] + m[7]) / s, s / 4, (m[3] - m[1]) / s]; }
  return q;
}
export const facing = (m) => Math.atan2(m[2], m[8]);                         // which way a camera looks, 0 = up the map, growing to the left
export const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

export function solve(A, b, n) {                                             // A x = b, A is n by n and is used up
  for (let i = 0; i < n; i++) {
    let p = i; for (let r = i + 1; r < n; r++) if (Math.abs(A[r * n + i]) > Math.abs(A[p * n + i])) p = r;
    if (Math.abs(A[p * n + i]) < 1e-12) return null;
    if (p !== i) { for (let c = i; c < n; c++) [A[i * n + c], A[p * n + c]] = [A[p * n + c], A[i * n + c]]; [b[i], b[p]] = [b[p], b[i]]; }
    for (let r = i + 1; r < n; r++) { const k = A[r * n + i] / A[i * n + i]; if (k) { for (let c = i; c < n; c++) A[r * n + c] -= k * A[i * n + c]; b[r] -= k * b[i]; } }
  }
  for (let i = n - 1; i >= 0; i--) { for (let c = i + 1; c < n; c++) b[i] -= A[i * n + c] * b[c]; b[i] /= A[i * n + i]; }
  return b;
}

// ------------------------------------------------------------------ pictures
// the picture at full size and at a half, a quarter and an eighth, each blurred a little first
function pyramid(grey, w, h) {
  const out = [{ d: grey, w, h }];
  for (let l = 1; l < LEVELS; l++) {
    const p = out[l - 1], W = p.w >> 1, H = p.h >> 1, d = new Uint8Array(W * H), s = p.d, k = p.w;
    for (let y = 0; y < H; y++) for (let x = 0, i = y * 2 * k, o = y * W; x < W; x++, i += 2, o++) d[o] = (s[i] + s[i + 1] + s[i + k] + s[i + k + 1] + 2) >> 2;
    out.push({ d, w: W, h: H });
  }
  return out;
}

const N = (2 * HALF + 1) ** 2, T = new Float32Array(N), GX = new Float32Array(N), GY = new Float32Array(N);
// where the patch around (x, y) of picture a went in picture b, starting the search at (u, v). Null if it can't be told.
export function follow(a, b, x, y, u, v) {
  let g = 1 / (1 << (LEVELS - 1)), du = (u - x) * g, dv = (v - y) * g;
  for (let l = LEVELS - 1; l >= 0; l--, g *= 2) {
    if (l < LEVELS - 1) { du *= 2; dv *= 2; }
    const A = a[l], B = b[l], px = (x + .5) * g - .5, py = (y + .5) * g - .5, m = HALF + 2, ix = Math.floor(px), iy = Math.floor(py);
    if (ix < m || iy < m || ix >= A.w - m - 1 || iy >= A.h - m - 1) { if (l) continue; return null; }
    const fx = px - ix, fy = py - iy, w0 = (1 - fx) * (1 - fy), w1 = fx * (1 - fy), w2 = (1 - fx) * fy, w3 = fx * fy, W = A.w, D = A.d;
    const at = (i) => D[i] * w0 + D[i + 1] * w1 + D[i + W] * w2 + D[i + W + 1] * w3;
    let xx = 0, xy = 0, yy = 0, tm = 0, k = 0;
    for (let r = -HALF; r <= HALF; r++) for (let c = -HALF, i = (iy + r) * W + ix - HALF; c <= HALF; c++, i++, k++) {
      const t = T[k] = at(i), gx = GX[k] = (at(i + 1) - at(i - 1)) / 2, gy = GY[k] = (at(i + W) - at(i - W)) / 2;
      tm += t; xx += gx * gx; xy += gx * gy; yy += gy * gy;
    }
    const det = xx * yy - xy * xy, low = (xx + yy - Math.sqrt((xx - yy) ** 2 + 4 * xy * xy)) / 2;
    if (low < N * 1.2) { if (l) continue; return null; }                  // nothing to hold on to: a plain wall, or a straight edge
    tm /= N;
    let off = 0, step = 9;
    for (let it = 0; it < 9 && step > .02; it++) {
      const qx = px + du, qy = py + dv, jx = Math.floor(qx), jy = Math.floor(qy);
      if (jx < HALF + 1 || jy < HALF + 1 || jx >= B.w - HALF - 2 || jy >= B.h - HALF - 2) { if (l) break; return null; }
      const ax = qx - jx, ay = qy - jy, v0 = (1 - ax) * (1 - ay), v1 = ax * (1 - ay), v2 = (1 - ax) * ay, v3 = ax * ay, V = B.w, E = B.d;
      let s = 0; k = 0;
      for (let r = -HALF; r <= HALF; r++) for (let c = -HALF, i = (jy + r) * V + jx - HALF; c <= HALF; c++, i++, k++) s += S0[k] = E[i] * v0 + E[i + 1] * v1 + E[i + V] * v2 + E[i + V + 1] * v3;
      s /= N; let bx = 0, by = 0; off = 0;
      for (k = 0; k < N; k++) { const e = T[k] - tm - (S0[k] - s); bx += e * GX[k]; by += e * GY[k]; off += Math.abs(e); }          // brightness may change; the pattern may not
      const mx = (yy * bx - xy * by) / det, my = (xx * by - xy * bx) / det; du += mx; dv += my; step = Math.hypot(mx, my);
    }
    if (l === 0) return off / N > 13 || step > 1 ? null : [x + du, y + dv];
  }
  return null;
}
const S0 = new Float32Array(N);

// ------------------------------------------------------------------ where the camera is, from where the spots are in its picture
// spots: [{X, u, v}] with u, v from the middle of the picture, down positive. Starts from (C, R); lean: how far the sensors may be off.
export function place(spots, f, C0, R0, loose = .06, lean = .05) {
  let C = [...C0], R = R0, w = [0, 0, 0], n = 0, miss = 9;
  const A = new Float64Array(36), J = new Float64Array(12);
  for (let it = 0; it < 7; it++) {
    const b = [0, 0, 0, 0, 0, 0]; A.fill(0); n = 0; const far = it < 2 ? 12 : it < 4 ? 6 : 3.5, all = [];
    for (const s of spots) {
      const x = s.X[0] - C[0], y = s.X[1] - C[1], z = s.X[2] - C[2];
      const cx = R[0] * x + R[3] * y + R[6] * z, cy = R[1] * x + R[4] * y + R[7] * z, cz = -(R[2] * x + R[5] * y + R[8] * z);
      if (cz < .15) { s.e = 99; continue; }
      const i = 1 / cz, eu = s.u - f * cx * i, ev = s.v + f * cy * i, e = s.e = Math.hypot(eu, ev); all.push(e);
      if (e > far * 3) continue;
      if (e < far) n++;
      const k = (e < far * .4 ? 1 : (far * .4) / e * (e > far ? .3 : 1)) * (s.w || 1);
      // u = f x / d, v = -f y / d with d = -z of the camera's own axes; moving the camera by dC, turning it by dw (camera axes)
      const a = f * i, ux = a, uz = a * cx * i, vy = -a, vz = -a * cy * i;
      for (let c = 0; c < 3; c++) { J[c] = -(ux * R[c * 3] + uz * R[c * 3 + 2]); J[6 + c] = -(vy * R[c * 3 + 1] + vz * R[c * 3 + 2]); }
      const px = cx, py = cy, pz = -cz;                                 // turning by dw moves a spot by -(dw x p)
      const d = [[0, -pz, py], [pz, 0, -px], [-py, px, 0]];
      for (let c = 0; c < 3; c++) { J[3 + c] = ux * d[0][c] + uz * d[2][c]; J[9 + c] = vy * d[1][c] + vz * d[2][c]; }
      for (let r = 0; r < 6; r++) { b[r] += k * (J[r] * eu + J[6 + r] * ev); for (let c = r; c < 6; c++) A[r * 6 + c] += k * (J[r] * J[c] + J[6 + r] * J[6 + c]); }
    }
    if (all.length < 5) return null;
    for (let r = 0; r < 3; r++) {                                       // pulled gently to where it was, and to what the sensors say
      const p = 1 / (loose * loose), q = 1 / (lean * lean); A[r * 7] += p; b[r] += p * (C0[r] - C[r]); A[(r + 3) * 7] += q; b[r + 3] -= q * w[r];
    }
    for (let r = 0; r < 6; r++) for (let c = 0; c < r; c++) A[r * 6 + c] = A[c * 6 + r];
    const x = solve(A, b, 6); if (!x) return null;
    C = [C[0] + x[0], C[1] + x[1], C[2] + x[2]]; w = [w[0] + x[3], w[1] + x[4], w[2] + x[5]]; R = times(R, small(x[3], x[4], x[5]));
    all.sort((p, q) => p - q); miss = all[all.length >> 1];
  }
  return { C, R, n, miss };
}

// ------------------------------------------------------------------ new spots, found on the way
// corners in the parts of the picture (f: a pyramid) that nothing is followed in yet, best one per part
export function corners(f, taken, most) {
  const L = f[1], W = L.w, D = L.d, B = 20, cols = Math.ceil(W / B), rows = Math.ceil(L.h / B), full = new Uint8Array(cols * rows), out = [];
  for (const [u, v] of taken) full[Math.min(rows - 1, Math.max(0, Math.floor(v / 2 / B))) * cols + Math.min(cols - 1, Math.max(0, Math.floor(u / 2 / B)))] = 1;
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) if (!full[r * cols + c]) {
    let best = 700, bx = 0, by = 0;
    for (let y = Math.max(6, r * B); y < Math.min(L.h - 7, r * B + B); y += 2) for (let x = Math.max(6, c * B); x < Math.min(W - 7, c * B + B); x += 2) {
      const i = y * W + x; if (Math.abs(D[i + 2] - D[i - 2]) + Math.abs(D[i + 2 * W] - D[i - 2 * W]) + Math.abs(D[i + 2 + 2 * W] - D[i - 2 - 2 * W]) < 16) continue;
      let xx = 0, xy = 0, yy = 0;
      for (let b = -2; b <= 2; b++) for (let a = -2; a <= 2; a++) { const k = i + b * W + a, gx = (D[k + 1] - D[k - 1]) / 2, gy = (D[k + W] - D[k - W]) / 2; xx += gx * gx; xy += gx * gy; yy += gy * gy; }
      const low = (xx + yy - Math.sqrt((xx - yy) ** 2 + 4 * xy * xy)) / 2; if (low > best) { best = low; bx = x; by = y; }
    }
    if (bx) out.push([bx * 2 + .5, by * 2 + .5, best]);
  }
  return out.sort((a, b) => b[2] - a[2]).slice(0, most);
}
export const ray = (R, f, u, v) => { const x = u / f, y = -v / f, l = Math.hypot(x, y, 1); return [(R[0] * x + R[1] * y - R[2]) / l, (R[3] * x + R[4] * y - R[5]) / l, (R[6] * x + R[7] * y - R[8]) / l]; };
// where two lines of sight meet: null if they are too close to the same, or miss each other
function meet(A, a, B, b, f) {
  const k = a[0] * b[0] + a[1] * b[1] + a[2] * b[2], w = [B[0] - A[0], B[1] - A[1], B[2] - A[2]], d = 1 - k * k; if (d < 6e-4) return null;          // at least 1.4 degrees apart
  const p = w[0] * a[0] + w[1] * a[1] + w[2] * a[2], q = w[0] * b[0] + w[1] * b[1] + w[2] * b[2], s = (p - k * q) / d, t = (k * p - q) / d;
  if (s < .3 || t < .3 || s > 14) return null;
  const P = [0, 1, 2].map((i) => A[i] + a[i] * s), Q = [0, 1, 2].map((i) => B[i] + b[i] * t);
  return Math.hypot(P[0] - Q[0], P[1] - Q[1], P[2] - Q[2]) / Math.min(s, t) * f > 2 ? null : [0, 1, 2].map((i) => (P[i] + Q[i]) / 2);
}

// ------------------------------------------------------------------ the tracker
export class Tracker {
  constructor() { this.film = []; this.spots = []; this.good = false; this.n = 0; this.id = 0; this.waiting = null; this.pose = null; this.buds = []; this.map = { yaw: 0, t: [0, 0, 0] }; this.answers = 0; this.walked = 0; this.far = 0; this.run = 0; this.changed = 0; }

  // where the phone is on the map
  get place() { const { yaw, t } = this.map, R = aboutY(yaw), C = this.pose.C; return { C: [0, 1, 2].map((i) => R[i * 3] * C[0] + R[i * 3 + 1] * C[1] + R[i * 3 + 2] * C[2] + t[i]), R: times(R, this.pose.R) }; }

  // D: how one answer says the phone's own frame lies on the map
  settle(D) {
    const C = this.pose.C, at = (m) => { const r = aboutY(m.yaw); return [0, 1, 2].map((i) => r[i * 3] * C[0] + r[i * 3 + 1] * C[1] + r[i * 3 + 2] * C[2] + m.t[i]); };
    const a = at(this.map), b = at(D), turn = wrap(D.yaw - this.map.yaw), off = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    this.far = off > .5 || Math.abs(turn) > .1 ? this.far + 1 : 0; this.answers++;
    const g = this.far > 1 ? .85 : this.far ? .2 : Math.max(1 / (this.answers + 1), Math.min(.6, .12 + .4 * this.walked));          // far off twice in a row: the answers are right
    const yaw = this.map.yaw + turn * g, r = aboutY(yaw), p = [0, 1, 2].map((i) => a[i] + (b[i] - a[i]) * g);
    this.map = { yaw, t: [0, 1, 2].map((i) => p[i] - (r[i * 3] * C[0] + r[i * 3 + 1] * C[1] + r[i * 3 + 2] * C[2])) }; this.walked = 0; this.changed++;
  }

  // the newest picture is being sent to the server: remember it until the answer comes
  asked() { const f = this.film[this.film.length - 1]; if (f) f.asked = true; return f?.id || 0; }
  forget() { this.spots = []; this.buds = []; this.good = false; this.pose = null; this.waiting = null; }

  // one camera picture (grey, w by h) and what the sensors said then. Returns true while the position is held by the picture.
  picture(grey, w, h, q) {
    const f = { id: ++this.id, p: pyramid(grey, w, h), w, h, S: matrix(q) };
    this.film.push(f);
    if (this.film.length > KEEP) {                                       // older than two seconds: every other picture will do, and those the server was asked about
      const n = this.film.length; this.film = this.film.filter((p, i) => i >= n - 60 || i % 2 === 0 || p.asked); while (this.film.length > KEEP - 10) this.film.shift();
    }
    if (this.waiting) this.catchUp();
    const last = this.film[this.film.length - 2];
    if (this.pose && this.at === last?.id) { this.step(this, last, f); this.finish(f); this.grow(last, f); } else if (this.pose) this.good = false;
    return this.good;
  }

  // The server's answer for picture `id`: a = {x, y, z, turn, focal (share of the long side), spots: [[X, Y, Z, u, v]]}, u and v
  // as shares of the long side from the middle. The phone has moved on since: the pictures in between are followed first, a few per frame.
  anchor(id, a) {
    const f = this.film.find((p) => p.id === id); if (!f || (a.spots?.length || 0) < FEW) return false;
    const L = Math.max(f.w, f.h), spots = a.spots.map(([x, y, z, u, v]) => ({ X: [x, y, z], u: u * L, v: v * L }));
    this.waiting = { at: id, spots, f: a.focal * L, turn: a.turn, pose: { C: [a.x, a.y, a.z], R: times(aboutY(a.turn), f.S) }, n: 0, good: true };
    const s = place(spots, this.waiting.f, this.waiting.pose.C, this.waiting.pose.R, .4);
    if (!s || s.n < FEW) { this.waiting = null; return false; }
    this.waiting.pose = s; this.waiting.spots = spots.filter((p) => p.e < 5); this.waiting.run = -1;
    if (this.good && f.pose && f.run === this.run) {                       // followed without a break since that picture: into the phone's own frame
      const yaw = wrap(facing(s.R) - facing(f.pose.R)), r = aboutY(yaw), c = f.pose.C, t = [0, 1, 2].map((i) => s.C[i] - (r[i * 3] * c[0] + r[i * 3 + 1] * c[1] + r[i * 3 + 2] * c[2]));
      const back = aboutY(-yaw), own = (X) => { const d = [X[0] - t[0], X[1] - t[1], X[2] - t[2]]; return [0, 1, 2].map((i) => back[i * 3] * d[0] + back[i * 3 + 1] * d[1] + back[i * 3 + 2] * d[2]); };
      for (const p of this.waiting.spots) p.X = own(p.X);
      this.waiting.pose = { C: [...c], R: times(back, s.R) }; this.waiting.run = this.run; this.settle({ yaw, t });
    }
    return true;
  }

  catchUp(most = 7) {
    const t = this.waiting; let k = this.film.findIndex((p) => p.id === t.at);
    if (k < 0) { this.waiting = null; return; }
    for (; most-- && k < this.film.length - 2; k++) { this.step(t, this.film[k], this.film[k + 1]); if (!t.good) { this.waiting = null; return; } t.at = this.film[k + 1].id; }
    if (k < this.film.length - 2) return;
    if (t.run !== this.run) { this.run++; this.map = { yaw: 0, t: [0, 0, 0] }; this.answers = this.walked = this.far = 0; this.good = false; this.changed++; }          // starting afresh
    // level with now: take over, keeping the spots followed so far that agree with the new ones
    const { C, R } = t.pose, fits = (s) => { const [x, y, z] = [0, 1, 2].map((i) => s.X[i] - C[i]), d = -(R[2] * x + R[5] * y + R[8] * z); return d > .2 && Math.hypot(t.f * (R[0] * x + R[3] * y + R[6] * z) / d - s.u, -t.f * (R[1] * x + R[4] * y + R[7] * z) / d - s.v) < 3; };
    const old = this.good && this.at === t.at ? this.spots.filter((s) => fits(s) && !t.spots.some((o) => Math.hypot(o.u - s.u, o.v - s.v) < 9)) : [];
    this.buds = [];
    this.spots = [...t.spots, ...old].slice(0, MOST); this.f = t.f; this.pose = t.pose; this.turn = t.turn; this.at = t.at; this.good = true; this.waiting = null; this.fresh = t.at;
  }

  sprouts(t, a, b, R) {
    const f = t.f, cx = b.w / 2 - .5, cy = b.h / 2 - .5, P = t.pose.R, D = times(flip(R), P);
    return t.buds = t.buds.filter((s) => {
      const x = s.u / f, y = -s.v / f, d = -(D[6] * x + D[7] * y - D[8]); if (d < .2) return false;                         // where turning alone would take it
      s.now = ray(P, f, s.u, s.v);
      const to = follow(a.p, b.p, s.u + cx, s.v + cy, f * (D[0] * x + D[1] * y - D[2]) / d + cx, -f * (D[3] * x + D[4] * y - D[5]) / d + cy); if (!to) return false;
      s.u = to[0] - cx; s.v = to[1] - cy; s.age++; return true;
    });
  }

  // follow t's spots from picture a to picture b, and place the camera
  step(t, a, b) {
    const R = times(t.pose.R, times(flip(a.S), b.S)), C = t.pose.C, cx = a.w / 2, cy = a.h / 2, f = t.f, on = [];
    for (const s of t.spots) {
      const x = s.X[0] - C[0], y = s.X[1] - C[1], z = s.X[2] - C[2], P = t.pose.R;
      const see = (M) => { const d = -(M[2] * x + M[5] * y + M[8] * z); return d < .15 ? null : [f * (M[0] * x + M[3] * y + M[6] * z) / d, -f * (M[1] * x + M[4] * y + M[7] * z) / d]; };
      const was = see(P), now = see(R); if (!was || !now) continue;
      const u = s.u + now[0] - was[0], v = s.v + now[1] - was[1];
      const to = follow(a.p, b.p, s.u + cx - .5, s.v + cy - .5, u + cx - .5, v + cy - .5);
      if (to) on.push({ ...s, u: to[0] - cx + .5, v: to[1] - cy + .5, bad: s.bad || 0 });
    }
    // Turning on the spot, the known spots leave the picture before new ones can be placed. Then the new corners still tell exactly
    // how the phone turned, wherever they are, and the position stays as it was. For four seconds at most.
    let r = null; const buds = t.buds ? this.sprouts(t, a, b, R) : [], thin = on.length < 16 && buds.length + on.length >= 14;
    t.thin = thin ? (t.thin || 0) + 1 : 0;
    if (thin && t.thin < 120) r = place([...on, ...buds.map((s) => ({ X: [0, 1, 2].map((i) => C[i] + s.now[i] * 4), u: s.u, v: s.v }))], f, C, R, .004);
    else if (on.length >= FEW) r = place(on, f, C, R);
    t.good = !!r && r.n >= FEW && r.n > .35 * (on.length + (thin ? buds.length : 0)) && r.miss < 4.5 && Math.hypot(r.C[0] - C[0], r.C[1] - C[1], r.C[2] - C[2]) < .35;
    t.n = r?.n || 0;
    if (!t.good) { t.why = [t.spots.length, on.length, buds.length, t.thin, r?.n, r?.miss]; t.pose = { C, R }; t.spots = []; return; }
    t.pose = r; if (thin) for (const s of on) s.e = 0;
    t.spots = on.filter((s) => { s.bad = s.e > 4 ? s.bad + 1 : 0; return s.e < 10 && s.bad < 4; });
  }

  // buds: corners followed since they were first seen, until they have been seen from far enough apart to know where they are
  grow(a, b) {
    if (!this.good) { this.buds = []; return; }
    const { C, R } = this.pose, f = this.f, cx = b.w / 2 - .5, cy = b.h / 2 - .5, on = [];
    for (const s of this.buds) {
      const X = s.age > 5 && meet(s.C, s.r, C, ray(R, f, s.u, s.v), f);
      if (X && this.spots.length < MOST) this.spots.push({ X, u: s.u, v: s.v, bad: 0, own: true }); else if (!X) on.push(s);
    }
    this.buds = on;
    if (b.id % 4 === 0 && this.spots.length + on.length < MOST) {
      const all = [...this.spots, ...on].map((s) => [s.u + cx, s.v + cy]);
      for (const [u, v] of corners(b.p, all, 30)) on.push({ u: u - cx, v: v - cy, C, r: ray(R, f, u - cx, v - cy), age: 0 });
    }
  }

  finish(f) {
    this.at = f.id; if (!this.good) return;
    if (this.was) this.walked += Math.min(.2, Math.hypot(this.pose.C[0] - this.was[0], this.pose.C[2] - this.was[2])); this.was = this.pose.C;
    f.pose = this.pose; f.run = this.run; this.turn = wrap(facing(this.pose.R) + this.map.yaw - facing(f.S));
  }
  get newest() { return this.film[this.film.length - 1]?.id || 0; }
}

// ------------------------------------------------------------------ from the camera's film to small grey pictures
export class Grey {
  constructor() { this.c = document.createElement("canvas"); this.g = this.c.getContext("2d", { willReadFrequently: true }); }
  of(source, w0, h0) {
    const k = LONG / Math.max(w0, h0), w = Math.round(w0 * k), h = Math.round(h0 * k);
    if (this.c.width !== w || this.c.height !== h) { this.c.width = w; this.c.height = h; }
    this.g.drawImage(source, 0, 0, w, h);
    const d = this.g.getImageData(0, 0, w, h).data, out = new Uint8Array(w * h);
    for (let i = 0, j = 0; i < out.length; i++, j += 4) out[i] = (d[j] * 77 + d[j + 1] * 151 + d[j + 2] * 28) >> 8;
    return { grey: out, w, h };
  }
}
