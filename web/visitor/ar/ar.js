// AR restoration: the phone camera finds the printed site card, and a restored Rajasthani chhatri (domed pavilion)
// rises piece by piece out of the "ruin" placed on the card. Real camera tracking (MindAR), drawn with three.js,
// everything served from the site server so it works without internet.
// Add ?preview to the address to see it on a laptop screen without a camera (the card is drawn on screen instead).
import * as THREE from "three";

const $ = (id) => document.getElementById(id);
const PREVIEW = new URLSearchParams(location.search).has("preview");
const CARD_ASPECT = 1754 / 1240;                     // card.png height / width; card width = 1 unit
const RUIN_CENTRE = { x: 0, y: -40 / 1240 };         // the circle is 40 px below the card's centre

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

function buildChhatri() {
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

function mulberry(seed) {
  return () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

const easeOutBack = (t) => { const c = 1.4; return 1 + (c + 1) * (t - 1) ** 3 + c * (t - 1) ** 2; };
const IDENTITY = new THREE.Quaternion();

function setProgress(root, p) {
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

// ------------------------------------------------------------------ the scene that sits on the card
function cardContent() {
  // in the card's own space: x right, y up the card, z out of the paper towards the viewer
  const holder = new THREE.Group();
  const site = new THREE.Group();                     // turns "up" (y) into "out of the card" (z)
  site.rotation.x = Math.PI / 2;
  site.position.set(RUIN_CENTRE.x, RUIN_CENTRE.y, 0);
  holder.add(site);

  // an invisible floor at the paper: pieces below it are hidden, so they appear to rise out of the ruin
  const occluder = new THREE.Mesh(new THREE.PlaneGeometry(1, CARD_ASPECT),
    new THREE.MeshBasicMaterial({ colorWrite: false }));
  occluder.renderOrder = -1;
  holder.add(occluder);

  // a gold ring on the ruin circle that glows once the card is found
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.235, 0.25, 64),
    new THREE.MeshBasicMaterial({ color: 0xe0a458, transparent: true, opacity: 0.0, side: THREE.DoubleSide }));
  ring.position.set(RUIN_CENTRE.x, RUIN_CENTRE.y, 0.002);
  holder.add(ring);

  const chhatri = buildChhatri();
  chhatri.scale.setScalar(1.0);
  site.add(chhatri);
  setProgress(chhatri, 0);
  return { holder, chhatri, ring };
}

function addLights(scene) {
  scene.add(new THREE.HemisphereLight(0xfff4e0, 0x5a4630, 1.4));
  const sun = new THREE.DirectionalLight(0xffffff, 1.6);
  sun.position.set(0.6, 1.2, 1.5);
  scene.add(sun);
}

// ------------------------------------------------------------------ controls: restore button and slider
let progress = 0, target = 0, playing = false, content = null;

function bindControls() {
  $("btnRestore").onclick = () => {
    if (progress >= 0.999) { progress = 0; }          // play it again from the ruin
    target = 1; playing = true;
    $("msg").textContent = "Restoring the pavilion…";
  };
  $("btnRuin").onclick = () => { target = 0; playing = true; $("msg").textContent = "Back to the ruin as it is today."; };
  $("slider").oninput = (e) => { playing = false; target = progress = e.target.value / 100; };
}

function tick(dt) {
  if (!content) return;
  if (playing) {
    const speed = 1 / 7;                               // full restoration in about 7 seconds
    progress += Math.sign(target - progress) * Math.min(Math.abs(target - progress), speed * dt);
    if (Math.abs(target - progress) < 1e-4) {
      playing = false;
      $("msg").textContent = target === 1 ? "Restored: how the pavilion looked when it was built." : "";
    }
    $("slider").value = Math.round(progress * 100);
  }
  setProgress(content.chhatri, progress);
  $("btnRestore").textContent = progress >= 0.999 ? "↻ Replay" : "▶ Restore";
}

// ------------------------------------------------------------------ live AR with the phone camera
async function startCamera() {
  if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
    showError(`<b>The camera is blocked on this address.</b><br><br>On this phone, open <code>chrome://flags</code>,
      enable <b>Insecure origins treated as secure</b>, add <code>${location.origin}</code>, then tap Relaunch.<br><br>
      Or <a href="?preview">see it on screen without the camera</a>.`);
    return;
  }
  const { MindARThree } = await import("mindar-image-three");
  const mindar = new MindARThree({
    container: $("stage"), imageTargetSrc: "card.mind", uiLoading: "no", uiScanning: "no", uiError: "no",
    filterMinCF: 0.0005, filterBeta: 0.01,           // a little extra smoothing so the model doesn't shake
  });
  const { renderer, scene, camera } = mindar;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  addLights(scene);
  const anchor = mindar.addAnchor(0);
  content = cardContent();
  anchor.group.add(content.holder);
  anchor.onTargetFound = () => {
    $("badge").className = "badge on"; $("badge").textContent = "Locked on the card";
    $("hint").hidden = true;
    if (progress === 0 && !playing) { target = 1; playing = true; $("msg").textContent = "Restoring the pavilion…"; }
  };
  anchor.onTargetLost = () => {
    $("badge").className = "badge wait"; $("badge").textContent = "Looking for the card…";
    $("hint").hidden = false;
  };
  try {
    await mindar.start();
  } catch (e) {
    showError(`<b>Couldn't start the camera.</b><br>${(e && e.message) || "Camera access was refused."}<br><br>Allow camera access for this page and reload,
      or <a href="?preview">see it on screen without the camera</a>.`);
    return;
  }
  $("badge").textContent = "Looking for the card…";
  $("hint").hidden = false;
  const clock = new THREE.Clock();
  renderer.setAnimationLoop(() => {
    const dt = clock.getDelta();
    tick(dt);
    content.ring.material.opacity = anchor.visible ? 0.55 + 0.35 * Math.sin(clock.elapsedTime * 3) : 0;
    renderer.render(scene, camera);
  });
}

// ------------------------------------------------------------------ on-screen preview (no camera)
function startPreview() {
  $("badge").className = "badge"; $("badge").textContent = "On-screen preview";
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  $("stage").appendChild(renderer.domElement);
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x2b2420);
  const camera = new THREE.PerspectiveCamera(40, 1, 0.01, 20);
  addLights(scene);
  // the printed card lying on a table, with a crumpled-paper "ruin" on the circle
  const card = new THREE.Mesh(new THREE.PlaneGeometry(1, CARD_ASPECT),
    new THREE.MeshStandardMaterial({ map: new THREE.TextureLoader().load("card.png", (t) => { t.colorSpace = THREE.SRGBColorSpace; }) }));
  const table = new THREE.Group();
  table.rotation.x = -Math.PI / 2;                     // card space (z up out of paper) -> world (y up)
  table.add(card);
  const paper = new THREE.Mesh(new THREE.IcosahedronGeometry(0.11, 1), new THREE.MeshStandardMaterial({ color: 0xf2f0ea, flatShading: true }));
  const pos = paper.geometry.attributes.position, rng = mulberry(3);
  for (let i = 0; i < pos.count; i++) pos.setXYZ(i, pos.getX(i) * (0.7 + rng() * 0.5), pos.getY(i) * (0.7 + rng() * 0.5), pos.getZ(i) * (0.35 + rng() * 0.3));
  paper.geometry.computeVertexNormals();
  paper.position.set(RUIN_CENTRE.x, RUIN_CENTRE.y, 0.03);
  table.add(paper);
  content = cardContent();
  table.add(content.holder);
  scene.add(table);
  const resize = () => {
    const w = innerWidth, h = innerHeight;
    renderer.setSize(w, h); camera.aspect = w / h; camera.updateProjectionMatrix();
  };
  addEventListener("resize", resize); resize();
  const clock = new THREE.Clock();
  target = 1; playing = true; $("msg").textContent = "Restoring the pavilion…";
  renderer.setAnimationLoop(() => {
    const dt = clock.getDelta(), t = clock.elapsedTime * 0.25;
    tick(dt);
    const d = 1.15 * Math.max(1, 0.85 / camera.aspect);   // step back on tall (phone) screens
    camera.position.set(d * Math.sin(t), 0.85 * d, d * Math.cos(t) + 0.1);
    camera.lookAt(0, 0.18, 0.05);
    content.ring.material.opacity = 0.5 + 0.3 * Math.sin(clock.elapsedTime * 3);
    renderer.render(scene, camera);
  });
}

function showError(html) { $("errText").innerHTML = html; $("err").hidden = false; }

bindControls();
if (PREVIEW) startPreview(); else startCamera();
