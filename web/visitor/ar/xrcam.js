// Chrome on Android phones with Google's AR support: the phone follows its own movement through the camera, step for step, and
// hands us the camera picture. Used by the camera guide and by the site scan. (iPhones don't offer this in the browser.)
import * as THREE from "three";

export const xrPossible = async () => !!(window.isSecureContext && window.XRWebGLBinding && await navigator.xr?.isSessionSupported("immersive-ar").catch(() => false));

export class XRCam {
  constructor(renderer) { this.renderer = renderer; this.pos = new THREE.Vector3(); this.q = new THREE.Quaternion(); this.tracking = false; }

  // null if the phone refuses, or doesn't hand over the camera picture
  async start(overlay, { needPicture = true, floor = false } = {}) {
    try {
      this.session = await navigator.xr.requestSession("immersive-ar", { requiredFeatures: needPicture ? ["camera-access"] : [], optionalFeatures: ["dom-overlay", "local-floor"], domOverlay: { root: overlay } });
    } catch { return null; }
    const r = this.renderer;
    r.xr.enabled = true;
    this.floor = floor && !this.session.enabledFeatures || !!this.session.enabledFeatures?.includes("local-floor");
    r.xr.setReferenceSpaceType(this.floor ? "local-floor" : "local");
    await r.xr.setSession(this.session);
    this.binding = new XRWebGLBinding(this.session, r.getContext());
    return this;
  }

  // call first in every frame
  update(frame) {
    const pose = frame?.getViewerPose(this.renderer.xr.getReferenceSpace());
    this.tracking = !!pose && !pose.emulatedPosition;
    this.view = pose?.views[0];
    if (!this.view) return false;
    const { position: p, orientation: o } = this.view.transform;
    this.pos.set(p.x, p.y, p.z); this.q.set(o.x, o.y, o.z, o.w);
    return this.tracking;
  }

  // the camera picture of this frame as a JPEG, with its focal length in pixels
  picture(side = 960) {
    const cam = this.view?.camera;
    if (!cam) return null;
    const gl = this.renderer.getContext(), tex = this.binding.getCameraImage(cam);
    if (!tex) return null;
    const { width: w, height: h } = cam, buf = new Uint8Array(w * h * 4), before = gl.getParameter(gl.FRAMEBUFFER_BINDING), fb = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, buf);
    gl.bindFramebuffer(gl.FRAMEBUFFER, before); gl.deleteFramebuffer(fb);
    this.renderer.resetState();
    const k = Math.min(1, side / Math.max(w, h));
    return { jpeg: toJpeg(buf, w, h, k), f: this.view.projectionMatrix[5] * h / 2 * k, pos: this.pos.clone(), q: this.q.clone() };
  }
}

// pixels as WebGL gives them (bottom row first) -> JPEG as text
let full, small;
export function toJpeg(buf, w, h, k = 1) {
  full ||= document.createElement("canvas"); small ||= document.createElement("canvas");
  full.width = w; full.height = h;
  full.getContext("2d").putImageData(new ImageData(new Uint8ClampedArray(buf.buffer), w, h), 0, 0);
  small.width = Math.round(w * k); small.height = Math.round(h * k);
  const g = small.getContext("2d"); g.setTransform(1, 0, 0, -1, 0, small.height); g.drawImage(full, 0, 0, small.width, small.height);
  return small.toDataURL("image/jpeg", 0.85).split(",")[1];
}

// what a three.js camera sees, as a JPEG (the practice floor)
let target;
export function snap(renderer, scene, camera, w, h) {
  if (!target || target.width !== w || target.height !== h) { target?.dispose(); target = new THREE.WebGLRenderTarget(w, h, { samples: 4, colorSpace: THREE.SRGBColorSpace }); }
  const buf = new Uint8Array(w * h * 4), aspect = camera.aspect;
  camera.aspect = w / h; camera.updateProjectionMatrix();
  renderer.setRenderTarget(target); renderer.clear(); renderer.render(scene, camera);
  renderer.readRenderTargetPixels(target, 0, 0, w, h, buf); renderer.setRenderTarget(null);
  const f = camera.projectionMatrix.elements[5] * h / 2;
  camera.aspect = aspect; camera.updateProjectionMatrix();
  return { jpeg: toJpeg(buf, w, h), f };
}
