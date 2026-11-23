// The restored monument shown in AR, shared by both AR pages (tap-to-place and the marker card).
// Today it is a Rajasthani chhatri (domed pavilion) built from simple shapes; a scanned model can replace it here.
import * as THREE from "three";
// ------------------------------------------------------------------ the pavilion, built from simple shapes
const MAT = {
  red: new THREE.MeshStandardMaterial({ color: 0xb8653f, roughness: 0.85 }),      // red sandstone
  sand: new THREE.MeshStandardMaterial({ color: 0xdcb07a, roughness: 0.9 }),      // buff sandstone
  marble: new THREE.MeshStandardMaterial({ color: 0xf3ead8, roughness: 0.55 }),   // dome
  gold: new THREE.MeshStandardMaterial({ color: 0xd9a441, roughness: 0.35, metalness: 0.6 }),
};

function mesh(geo, mat, x, y, z) {
  const m = new THREE.Mesh(geo, mat.clone());       // own material per piece, so each can fade in on its own
  m.position.set(x, y, z);
  m.castShadow = true;
  return m;
}

export function buildChhatri() {
  const steps = [];                                   // build order: each entry is one group that flies in
  const add = (...meshes) => { const g = new THREE.Group(); meshes.forEach((m) => g.add(m)); steps.push(g); return g; };
  // plinth, two tiers
  add(mesh(new THREE.BoxGeometry(0.46, 0.04, 0.46), MAT.red, 0, 0.02, 0));
  add(mesh(new THREE.BoxGeometry(0.40, 0.03, 0.40), MAT.sand, 0, 0.055, 0));
  // eight pillars on a ring, each with a small capital
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4, x = 0.15 * Math.cos(a), z = 0.15 * Math.sin(a);
    add(mesh(new THREE.CylinderGeometry(0.011, 0.013, 0.16, 12), MAT.red, x, 0.15, z),
        mesh(new THREE.BoxGeometry(0.03, 0.012, 0.03), MAT.sand, x, 0.236, z));
  }
  // eave (chhajja), drum, lotus ring, dome, finial
  add(mesh(new THREE.CylinderGeometry(0.205, 0.185, 0.014, 8), MAT.red, 0, 0.249, 0));
  add(mesh(new THREE.CylinderGeometry(0.15, 0.155, 0.03, 8), MAT.sand, 0, 0.271, 0));
  const lotus = mesh(new THREE.TorusGeometry(0.135, 0.012, 8, 32), MAT.marble, 0, 0.288, 0);
  lotus.rotation.x = Math.PI / 2;
  add(lotus);
  const dome = mesh(new THREE.SphereGeometry(0.135, 40, 20, 0, Math.PI * 2, 0, Math.PI / 2), MAT.marble, 0, 0.288, 0);
  dome.scale.y = 1.15;
  add(dome);
  add(mesh(new THREE.SphereGeometry(0.022, 16, 12), MAT.gold, 0, 0.455, 0),
      mesh(new THREE.SphereGeometry(0.014, 16, 12), MAT.gold, 0, 0.485, 0),
      mesh(new THREE.ConeGeometry(0.008, 0.05, 12), MAT.gold, 0, 0.52, 0));
  // four small corner kiosks on the plinth
  for (const [sx, sz] of [[1, 1], [-1, 1], [-1, -1], [1, -1]]) {
    const cx = 0.185 * sx, cz = 0.185 * sz, parts = [];
    for (const [px, pz] of [[1, 1], [-1, 1], [-1, -1], [1, -1]]) {
      parts.push(mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.05, 8), MAT.red, cx + 0.016 * px, 0.095, cz + 0.016 * pz));
    }
    const mini = mesh(new THREE.SphereGeometry(0.026, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), MAT.marble, cx, 0.122, cz);
    mini.scale.y = 1.2;
    parts.push(mesh(new THREE.BoxGeometry(0.05, 0.006, 0.05), MAT.red, cx, 0.12, cz), mini,
               mesh(new THREE.ConeGeometry(0.004, 0.02, 8), MAT.gold, cx, 0.162, cz));
    add(...parts);
  }
  const root = new THREE.Group();
  const rng = mulberry(7);
  steps.forEach((g, i) => {
    // where each piece starts: below the card, tumbled, like rubble being lifted back into place
    g.userData.from = {
      pos: new THREE.Vector3((rng() - 0.5) * 0.25, -0.18 - rng() * 0.1, (rng() - 0.5) * 0.25),
      rot: new THREE.Euler((rng() - 0.5) * 2.4, (rng() - 0.5) * 2.4, (rng() - 0.5) * 2.4),
    };
    g.userData.window = [0.75 * (i / steps.length), 0.75 * (i / steps.length) + 0.25];
    root.add(g);
  });
  root.userData.steps = steps;
  return root;
}

export function mulberry(seed) {
  return () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

const easeOutBack = (t) => { const c = 1.4; return 1 + (c + 1) * (t - 1) ** 3 + c * (t - 1) ** 2; };
const IDENTITY = new THREE.Quaternion();

export function setProgress(root, p) {
  for (const g of root.userData.steps) {
    const [a, b] = g.userData.window;
    const t = Math.min(1, Math.max(0, (p - a) / (b - a)));
    const e = easeOutBack(t);
    g.position.lerpVectors(g.userData.from.pos, new THREE.Vector3(), e);
    g.quaternion.setFromEuler(g.userData.from.rot).slerp(IDENTITY, Math.min(1, t * 1.3));
    g.visible = t > 0;
    g.traverse((m) => {
      if (m.isMesh) { m.material.transparent = t < 1; m.material.opacity = Math.min(1, t * 2.5); }
    });
  }
}

// A faint see-through copy of the finished monument, used to line it up over the real ruin before restoring.
export function setGhost(root, on) {
  for (const g of root.userData.steps) {
    if (!on) continue;
    g.position.set(0, 0, 0);
    g.quaternion.identity();
    g.visible = true;
    g.traverse((m) => { if (m.isMesh) { m.material.transparent = true; m.material.opacity = 0.28; } });
  }
}

export function addLights(scene) {
  scene.add(new THREE.HemisphereLight(0xfff4e0, 0x5a4630, 1.4));
  const sun = new THREE.DirectionalLight(0xffffff, 1.6);
  sun.position.set(0.6, 1.2, 1.5);
  scene.add(sun);
}
