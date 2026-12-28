// The practice floor: the site's own plan built as a simple 3D building, with a pretend phone walking through it. It lets the camera
// guide and the scan be tried on any computer. It shows that everything fits together, not how well a real floor will be recognised.
import * as THREE from "three";

const HEIGHT = 2.8;
function dice(seed) { return () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

function paint(len, r) {
  const k = Math.min(110, 2048 / len), c = document.createElement("canvas"), g = c.getContext("2d");
  c.width = Math.max(4, len * k); c.height = HEIGHT * k;
  g.fillStyle = "#e4e2dc"; g.fillRect(0, 0, c.width, c.height);
  for (let i = 0; i < len * 3; i++) { g.fillStyle = `rgba(${r() < .5 ? "0,0,0" : "255,255,255"},.03)`; g.beginPath(); g.arc(r() * c.width, r() * c.height, (.2 + r() * .7) * k, 0, 7); g.fill(); }
  g.fillStyle = "#6c6f78"; g.fillRect(0, c.height - .1 * k, c.width, .1 * k);
  const inks = ["#1c3d6e", "#8a2f2f", "#2c6b4a", "#c98a1c", "#333", "#5b3a86"];
  for (let i = 0; i < len * 1.1; i++) {                       // notices and pictures
    const w = (.2 + r() * .7) * k, h = (.2 + r() * .5) * k, x = r() * Math.max(1, c.width - w), y = (.3 + r() * .35) * c.height - h / 2;
    g.fillStyle = r() < .5 ? "#fff" : inks[Math.floor(r() * 6)]; g.fillRect(x, y, w, h); g.strokeStyle = "#444"; g.lineWidth = 2; g.strokeRect(x, y, w, h);
    g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip();
    for (let j = 0; j < 4 + r() * 9; j++) {
      g.fillStyle = inks[Math.floor(r() * 6)];
      if (r() < .6) { g.font = `700 ${(.05 + r() * .1) * k}px sans-serif`; g.fillText(Math.floor(r() * 1e8).toString(36).toUpperCase(), x + r() * w * .6, y + r() * h); }
      else { g.beginPath(); g.arc(x + r() * w, y + r() * h, (.02 + r() * .08) * k, 0, 7); g.fill(); }
    }
    g.restore();
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}

export class Practice {
  constructor(plan) {
    this.plan = plan; this.scene = new THREE.Scene(); this.scene.background = new THREE.Color("#cfd3da");
    this.camera = new THREE.PerspectiveCamera(60, 1, 0.05, 80); this.camera.rotation.order = "YXZ";
    this.x = this.z = 0; this.heading = 0; this.pitch = -0.12; this.walking = 0; this.paused = 0;
    this.off = 1.1;                                         // what the pretend sensors call "ahead": anything at all
    this.toStep = 0.65; this.onStep = () => {};
    const r = dice(7), { W, H } = plan;
    for (const w of plan.walls) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w.len, HEIGHT), new THREE.MeshBasicMaterial({ map: paint(w.len, r), side: THREE.DoubleSide }));
      m.position.set(w.x + w.ux * w.len / 2, HEIGHT / 2, w.z + w.uz * w.len / 2); m.rotation.y = Math.atan2(-w.uz, w.ux); this.scene.add(m);
    }
    const tiles = (a, b, step) => { const c = document.createElement("canvas"); c.width = c.height = 128; const g = c.getContext("2d"); g.fillStyle = a; g.fillRect(0, 0, 128, 128); g.strokeStyle = b; g.lineWidth = 3; g.strokeRect(0, 0, 128, 128);
      const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(W / step, H / step); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
    for (const [y, tex] of [[0, tiles("#9aa0a8", "#868c95", .6)], [HEIGHT, tiles("#f2f2ef", "#dcdcd8", 1.2)]]) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(W, H).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide })); m.position.set(W / 2, y, H / 2); this.scene.add(m);
    }
  }
  resize(w, h) { this.camera.aspect = w / h; this.camera.fov = 2 * Math.atan(Math.tan(33 * Math.PI / 180) * (h > w ? 1 : h / w)) * 180 / Math.PI; this.camera.updateProjectionMatrix(); }
  pose() { this.camera.position.set(this.x, 1.5, this.z); this.camera.rotation.set(this.pitch, this.heading, 0); this.camera.updateMatrixWorld(); }
  // what a phone's motion sensors would say
  sensed(q) { return q.setFromAxisAngle(UP, -this.off).multiply(this.camera.quaternion); }
  clear(x, z) { return this.plan.walls.every((w) => { const a = Math.max(0, Math.min(w.len, (x - w.x) * w.ux + (z - w.z) * w.uz)); return Math.hypot(x - w.x - w.ux * a, z - w.z - w.uz * a) > .28; }); }
  tick(dt) {
    if (this.walking) {
      const d = this.walking * 1.25 * dt, x = this.x - Math.sin(this.heading) * d, z = this.z - Math.cos(this.heading) * d;
      if (this.clear(x, z)) { this.x = x; this.z = z; this.toStep -= Math.abs(d); }
      if (this.toStep < 0) { this.toStep = 0.6 + Math.random() * .1; this.onStep(Math.sign(this.walking)); }
    }
    this.pose();
  }
  // turn and walk along a line by itself. false when it has arrived.
  follow(dt, goal) {
    const want = Math.atan2(-(goal.x - this.x), -(goal.z - this.z)), off = Math.atan2(Math.sin(want - this.heading), Math.cos(want - this.heading));
    this.heading += Math.max(-1.7 * dt, Math.min(1.7 * dt, off * 4 * dt));
    this.walking = Math.abs(off) < .6 ? 1 : 0;
  }
}
const UP = new THREE.Vector3(0, 1, 0);
