// Ties the camera picture, the motion sensors, the site server and the tracker (track.js) together, for phones whose browser has
// no AR of its own. Used by the digital reconstruction (rebuild.js) and the camera guide (guide.js).
//
//   tick()      every screen frame: follows the newest camera picture. `good` while the picture itself holds the position.
//   shot()      right after tick(): the picture to send to the server
//   answer()    what the server said about that picture
import * as THREE from "three";
import { Grey, Tracker, quaternion } from "./track.js";

const UP = new THREE.Vector3(0, 1, 0), JUMP = 1.2, SURE = 6;                      // SURE: this many looks agree on the lens, then it is taken as known
const A = new THREE.Quaternion(), B = new THREE.Quaternion();
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)), heading = (q) => { const f = new THREE.Vector3(0, 0, -1).applyQuaternion(q); return Math.atan2(-f.x, -f.z); };

export class Hold {
  constructor(video, sensors, camera = "", tracker = new Tracker()) {
    Object.assign(this, { video, sensors, t: tracker, grey: new Grey(), canvas: document.createElement("canvas"), key: "hf.lens." + camera, focals: [], off: new THREE.Vector3(), offTurn: 0, p: new THREE.Vector3(), q: new THREE.Quaternion(), steady: null, last: -1, lastAt: 0, changed: 0, lost: 0, odd: null, pictures: 0, told: 0, turns: [], strange: null, main: /^back camera$/i.test(camera) });
    try { this.focals = JSON.parse(localStorage.getItem(this.key)) || []; } catch { /* learnt again */ }
    // Safari moves the video's clock on between pictures, so only this says when a new picture is there
    if (video.requestVideoFrameCallback) { const next = () => { this.fresh = true; this.told = performance.now(); video.requestVideoFrameCallback(next); }; video.requestVideoFrameCallback(next); }
  }

  get good() { return this.t.good; }
  // A phone's lens doesn't change, but every look measures it a little differently, and that makes things breathe. So: the middle of
  // all looks so far, remembered for this camera.
  get focal() { const f = [...this.focals].sort((a, b) => a - b); return f.length ? f[f.length >> 1] : this.rough || null; }
  get lens() { return this.focals.length >= SURE ? this.focal : null; }
  get turn() { return this.t.turn; }
  // What the motion sensors call "ahead" lies on the map at an angle that hardly changes during a visit. Known after three looks.
  get ahead() { if (this.turns.length < 3) return null; const a = this.turns[0], s = this.turns.map((t) => wrap(t - a)).sort((x, y) => x - y); return wrap(a + s[s.length >> 1]); }

  isNew(now) {
    const v = this.video; if (!v.videoWidth) return false;
    if (now - this.told < 400) { const f = this.fresh; this.fresh = false; return f; }
    if (v.currentTime === this.last || now - this.lastAt < 28) return false;             // no word about pictures: at most 30 a second
    this.last = v.currentTime; this.lastAt = now; return true;
  }

  // sensorsQ: which way the phone points, by its sensors. dt: seconds since the last call.
  tick(dt, sensorsQ) {
    const t = this.t; this.off.multiplyScalar(Math.exp(-dt * 2.5)); this.offTurn *= Math.exp(-dt * 2.5);
    if (this.isNew(performance.now())) {
      this.pictures++;
      const { grey, w, h } = this.grey.of(this.video, this.video.videoWidth, this.video.videoHeight), was = t.good && { p: this.p.clone(), q: this.q.clone() };
      t.picture(grey, w, h, sensorsQ.toArray());
      if (t.good) {
        const at = t.place; this.p.set(...at.C); this.q.fromArray(quaternion(at.R));
        if (t.changed !== this.changed) {                                    // the map was moved under the phone: let it glide there
          this.changed = t.changed; const jump = was && was.p.distanceTo(this.p);
          if (was && jump < JUMP) { this.off.add(was.p).sub(this.p); this.offTurn = wrap(this.offTurn + heading(was.q) - heading(this.q)); } else { this.off.set(0, 0, 0); this.offTurn = 0; this.steady = null; }
        }
        this.calm(sensorsQ);
      } else this.steady = null;
    }
    this.lost = this.good ? 0 : this.lost + dt;
    return this.good;
  }

  // Following spots trembles by a few millimetres. Turning is taken mostly from the motion sensors, which don't tremble; the position
  // is averaged while the phone hardly moves, and not at all while it does.
  calm(sensorsQ) {
    const s = this.steady; if (!s) { this.steady = { p: this.p.clone(), q: this.q.clone(), S: sensorsQ.clone(), v: 0 }; return; }
    const d = this.p.distanceTo(s.p); s.v += (d - s.v) * .3;
    s.p.lerp(this.p, Math.min(1, .12 + s.v * 45));
    A.copy(s.S).invert().multiply(sensorsQ); s.q.multiply(A); s.S.copy(sensorsQ);
    const away = s.q.angleTo(this.q); s.q.slerp(this.q, Math.min(1, .15 + away * 25));
  }

  // put a three.js camera where the phone is
  aim(camera) {
    const s = this.steady || this; camera.position.copy(s.p).add(this.off); camera.quaternion.copy(s.q).premultiply(B.setFromAxisAngle(UP, this.offTurn));
  }

  shot(sensorsQ, side = 960) {
    const v = this.video; if (!v.videoWidth || !this.t.newest) return null;
    const k = Math.min(1, side / Math.max(v.videoWidth, v.videoHeight)), c = this.canvas;
    c.width = Math.round(v.videoWidth * k); c.height = Math.round(v.videoHeight * k); c.getContext("2d").drawImage(v, 0, 0, c.width, c.height);
    return { jpeg: c.toDataURL("image/jpeg", .82).split(",")[1], q: sensorsQ.toArray().map((n) => +n.toFixed(6)), id: this.t.asked(), p: this.good ? this.p.clone() : null, lens: this.lens };
  }

  // where the phone thinks it is, for the server to start from: [x, y, height, turn, focal], x and y as shares of the map
  follow(W, H) { return this.good && this.focal ? [this.p.x / W, this.p.z / H, this.p.y, this.turn, this.focal] : null; }

  // a: the server's answer in metres {x, y, z, turn, focal, spots}; shot: what was sent. Returns "held", "fix" (right, but nothing to follow)
  // or "odd": it says somewhere quite different from what has been followed, which is believed only when it is said twice.
  answer(shot, a) {
    const here = new THREE.Vector3(a.x, a.y, a.z), ahead = this.ahead;
    if (ahead != null && Math.abs(wrap(a.turn - ahead)) > .09) {               // five degrees off: a wrong answer, however sure it sounds
      const again = this.strange != null && Math.abs(wrap(a.turn - this.strange)) < .05; this.strange = a.turn;
      if (!again) return "odd";
      this.turns.length = 0;                                                      // said twice: the sensors started afresh
    }
    this.strange = null; this.turns.push(a.turn); if (this.turns.length > 15) this.turns.shift();
    if (shot.p && shot.p.distanceTo(here) > JUMP) {
      const again = this.odd && this.odd.distanceTo(here) < JUMP; this.odd = here;
      if (!again) return "odd";
    }
    this.odd = null; this.rough = a.focal;
    if (!shot.lens) {                                                  // measured, not given
      if (this.focal && Math.abs(Math.log(a.focal / this.focal)) > .15) this.focals.length = 0;          // another lens
      if (a.matches >= 35) { this.focals.push(+a.focal.toFixed(4)); try { localStorage.setItem(this.key, JSON.stringify(this.focals)); } catch { /* fine */ } }
    }
    return this.t.anchor(shot.id, { ...a, focal: this.focal || a.focal }) ? "held" : "fix";
  }
}

export const turned = (turn, sensorsQ, into = new THREE.Quaternion()) => into.setFromAxisAngle(UP, turn).multiply(sensorsQ);
