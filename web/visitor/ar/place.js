// Digital reconstruction, tap-to-place: the phone finds the table (WebXR hit-test, Android Chrome with Google's AR support),
// you tap to stand the monument there, line it up over the real ruin, and press Restore to watch it rebuild.
// Runs from the site server with no internet.
import * as THREE from "three";
import { buildChhatri, setProgress, setGhost, addLights } from "./model.js";

const $ = (id) => document.getElementById(id);
const BASE_UNITS = 0.46;                 // width of the model's platform, in model units
let baseCm = 15;                         // real-world width of the platform; matches a table-top ruin

// ------------------------------------------------------------------ scene
const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
renderer.setPixelRatio(window.devicePixelRatio);
renderer.setSize(innerWidth, innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.xr.enabled = true;
renderer.domElement.hidden = true;
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(70, innerWidth / innerHeight, 0.01, 30);
addLights(scene);

// the ring that shows where a tap will place the monument
const reticle = new THREE.Mesh(new THREE.RingGeometry(0.05, 0.065, 48).rotateX(-Math.PI / 2),
  new THREE.MeshBasicMaterial({ color: 0xe0a458, transparent: true, opacity: 0.9 }));
reticle.matrixAutoUpdate = false;
reticle.visible = false;
scene.add(reticle);

const site = new THREE.Group();          // everything that stands on the table
site.visible = false;
scene.add(site);
const chhatri = buildChhatri();
site.add(chhatri);
// invisible table top: pieces below it are hidden, so they appear to rise out of the ruin
const occluder = new THREE.Mesh(new THREE.PlaneGeometry(6, 6).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ colorWrite: false }));
occluder.renderOrder = -1;
site.add(occluder);
// soft contact shadow, so the monument sits on the table instead of floating
const shadowTex = (() => {
  const c = document.createElement("canvas"); c.width = c.height = 128;
  const g = c.getContext("2d"), r = g.createRadialGradient(64, 64, 8, 64, 64, 64);
  r.addColorStop(0, "rgba(0,0,0,0.55)"); r.addColorStop(1, "rgba(0,0,0,0)");
  g.fillStyle = r; g.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
})();
const shadow = new THREE.Mesh(new THREE.PlaneGeometry(0.75, 0.75).rotateX(-Math.PI / 2),
  new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false, opacity: 0 }));
shadow.position.y = 0.001;
chhatri.add(shadow);

function applyScale() {
  site.scale.setScalar(baseCm / 100 / BASE_UNITS);
  $("size").textContent = `${Math.round(baseCm)} cm`;
}
applyScale();

// ------------------------------------------------------------------ restore animation
let progress = 0, target = 0, playing = false, placed = false;

function tick(dt) {
  if (playing) {
    progress += Math.sign(target - progress) * Math.min(Math.abs(target - progress), dt / 7);   // ~7 s end to end
    if (Math.abs(target - progress) < 1e-4) playing = false;
    $("slider").value = Math.round(progress * 100);
  }
  setProgress(chhatri, progress);
  if (placed && progress === 0 && !playing) setGhost(chhatri, true);   // outline to line up over the ruin
  shadow.visible = true;
  shadow.material.opacity = 0.15 + 0.85 * progress;
  $("btnRestore").textContent = progress >= 0.999 ? "↻ Replay" : "▶ Restore";
  if (placed && playing && target === 1) hint("Restoring the monument…");
  else if (placed && progress >= 0.999) hint("Restored: how it looked when it was built. Walk around it.");
}

function hint(text) { if ($("hint").textContent !== text) $("hint").textContent = text; }

// ------------------------------------------------------------------ AR session
let session = null, hitSource = null;

async function startAR() {
  try {
    session = await navigator.xr.requestSession("immersive-ar", {
      requiredFeatures: ["hit-test"], optionalFeatures: ["dom-overlay"], domOverlay: { root: $("overlay") },
    });
  } catch (e) {
    showWhy(`Couldn't start AR: ${(e && e.message) || "the phone refused"}. Allow camera access and try again.`);
    return;
  }
  renderer.xr.setReferenceSpaceType("local");
  await renderer.xr.setSession(session);
  hitSource = await session.requestHitTestSource({ space: await session.requestReferenceSpace("viewer") });
  session.addEventListener("select", onTap);
  session.addEventListener("end", onEnd);
  $("intro").hidden = true; $("overlay").hidden = false; renderer.domElement.hidden = false;
  hint("Move the phone slowly over the table…");
  const clock = new THREE.Clock();
  renderer.setAnimationLoop((time, frame) => {
    if (frame && hitSource) {
      const hits = frame.getHitTestResults(hitSource);
      if (hits.length) {
        reticle.visible = true;
        reticle.matrix.fromArray(hits[0].getPose(renderer.xr.getReferenceSpace()).transform.matrix);
        if (!placed) hint("Tap the table where the ruin is");
      } else {
        reticle.visible = false;
      }
      reticle.material.opacity = placed ? 0.35 : 0.9;
    }
    tick(Math.min(0.1, clock.getDelta()));
    renderer.render(scene, camera);
  });
}

function onTap() {
  if (!reticle.visible) return;
  site.position.setFromMatrixPosition(reticle.matrix);
  if (!placed) {                         // first placement: face the person holding the phone
    const cam = renderer.xr.getCamera().position;
    site.rotation.y = Math.atan2(cam.x - site.position.x, cam.z - site.position.z);
    placed = true;
    site.visible = true;
    $("tools").hidden = false;
    ["btnRestore", "btnRuin", "slider"].forEach((id) => { $(id).disabled = false; });
  }
  if (progress === 0) hint("Line the outline up over the ruin: tap to move it, ⟲ ⟳ to turn, − + to resize. Then press Restore.");
}

function onEnd() {
  renderer.setAnimationLoop(null);
  hitSource = null; session = null;
  $("overlay").hidden = true; renderer.domElement.hidden = true; $("intro").hidden = false;
}

// buttons on the overlay must not also count as a tap on the table
$("overlay").addEventListener("beforexrselect", (e) => { if (e.target.closest("button, input")) e.preventDefault(); });
$("rotL").onclick = () => { site.rotation.y += Math.PI / 18; };
$("rotR").onclick = () => { site.rotation.y -= Math.PI / 18; };
$("smaller").onclick = () => { baseCm = Math.max(4, baseCm / 1.06); applyScale(); };
$("bigger").onclick = () => { baseCm = Math.min(200, baseCm * 1.06); applyScale(); };
$("btnRestore").onclick = () => { if (progress >= 0.999) progress = 0; target = 1; playing = true; };
$("btnRuin").onclick = () => { target = 0; playing = true; hint("Back to the ruin as it is today."); };
$("slider").oninput = (e) => { playing = false; target = progress = e.target.value / 100; };
$("exit").onclick = () => session?.end();
addEventListener("resize", () => { renderer.setSize(innerWidth, innerHeight); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); });

// ------------------------------------------------------------------ can this phone do it?
function showWhy(html) { $("why").innerHTML = html; $("why").hidden = false; }

(async () => {
  const btn = $("start");
  if (!window.isSecureContext) {
    btn.textContent = "Camera blocked on this address";
    showWhy(`On this phone, open <code>chrome://flags</code>, enable <b>Insecure origins treated as secure</b>, add
      <code>${location.origin}</code>, then tap Relaunch and open this page again.`);
    return;
  }
  const ok = navigator.xr && await navigator.xr.isSessionSupported("immersive-ar").catch(() => false);
  if (!ok) {
    btn.textContent = "AR isn't available on this phone";
    showWhy(`Tap-to-place AR needs <b>Chrome on an Android phone</b> with <b>Google Play Services for AR</b>
      (install or update it from the Play Store). iPhones and laptops can use the
      <a href="card.html">site card version</a> or <a href="card.html?preview">see it on screen</a>.`);
    return;
  }
  btn.disabled = false;
  btn.textContent = "Start AR";
  btn.onclick = startAR;
})();
