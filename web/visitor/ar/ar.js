// Digital reconstruction: the phone camera finds the printed site card, and a restored Rajasthani chhatri (domed pavilion)
// rises piece by piece out of the "ruin" placed on the card. Real camera tracking (MindAR), drawn with three.js,
// everything served from the site server so it works without internet.
// Add ?preview to the address to see it on a laptop screen without a camera (the card is drawn on screen instead).
import * as THREE from "three";

const $ = (id) => document.getElementById(id);
const PREVIEW = new URLSearchParams(location.search).has("preview");
const CARD_ASPECT = 1754 / 1240;                     // card.png height / width; card width = 1 unit
const RUIN_CENTRE = { x: 0, y: -40 / 1240 };         // the circle is 40 px below the card's centre

import { buildChhatri, mulberry, setProgress, addLights } from "./model.js";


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
