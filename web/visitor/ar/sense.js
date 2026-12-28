// The phone's own sensors: which way it points, and steps taken. No compass: indoors it is thrown off by metal, so "ahead" is
// whatever the phone happened to call it, and the first look around says how that sits on the map.
import * as THREE from "three";

const E = new THREE.Euler(), Q1 = new THREE.Quaternion(-Math.sqrt(0.5), 0, 0, Math.sqrt(0.5)), Q0 = new THREE.Quaternion(), Z = new THREE.Vector3(0, 0, 1), R = Math.PI / 180;

export class Sensors {
  constructor() { this.q = new THREE.Quaternion(); this.ready = false; this.rate = 0; this.steps = 0; this.tilt = null; this.onStep = () => {}; }

  // call from a tap: iPhones only hand the sensors over after one
  async start() {
    for (const kind of [window.DeviceOrientationEvent, window.DeviceMotionEvent]) {
      if (typeof kind?.requestPermission === "function" && await kind.requestPermission().catch(() => "denied") !== "granted") return false;
    }
    addEventListener("deviceorientation", (e) => {
      if (e.alpha == null) return;
      E.set(e.beta * R, e.alpha * R, -e.gamma * R, "YXZ");
      this.q.setFromEuler(E).multiply(Q1).multiply(Q0.setFromAxisAngle(Z, -(screen.orientation?.angle ?? window.orientation ?? 0) * R));
      this.ready = true; this.tilt = e.beta;
    });
    addEventListener("devicemotion", (e) => this.motion(e));
    await new Promise((ok) => { const t0 = Date.now(), wait = () => (this.ready || Date.now() - t0 > 1500 ? ok() : setTimeout(wait, 60)); wait(); });
    return this.ready;
  }

  // A step is a bump up and down in the acceleration, at a walking rhythm.
  motion(e) {
    const g = e.accelerationIncludingGravity, r = e.rotationRate;
    if (r) this.rate = Math.hypot(r.alpha || 0, r.beta || 0, r.gamma || 0);
    if (!g || g.x == null) return;
    const now = performance.now(), size = Math.hypot(g.x, g.y, g.z);
    this.mean = this.mean == null ? size : this.mean + (size - this.mean) * 0.03;
    this.fast = this.fast == null ? 0 : this.fast + (size - this.mean - this.fast) * 0.3;
    if (this.fast < -0.35) this.low = now;
    if (this.fast > 0.55 && now - (this.low || 0) < 600 && now - (this.stepAt || 0) > 330) { this.stepAt = now; this.low = 0; this.steps++; this.onStep(1); }
  }
}
