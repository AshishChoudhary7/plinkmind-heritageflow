// Movement: springs, the sheet that slides over the map, and the map itself (drag, pinch, fly to a place).
// Everything that moves can be caught mid-way: a new target or a finger takes over from wherever it is, at the speed it has.

export const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
// past a limit, a drag still follows the finger but less and less
const rubber = (over, room = 300) => over / (1 + Math.abs(over) / (room * 0.55));

// Several numbers moving together, like {x, y, z}. apply(values) draws them.
export class Spring {
  constructor(values, apply, { stiffness = 260, damping = 30, rest = {} } = {}) {
    Object.assign(this, { v: { ...values }, to: { ...values }, speed: {}, apply, stiffness, damping, rest, frame: 0 });
    for (const k in values) this.speed[k] = 0;
  }
  jump(values) { this.stop(); Object.assign(this.v, values); Object.assign(this.to, values); this.apply(this.v); }
  stop() { cancelAnimationFrame(this.frame); this.frame = 0; for (const k in this.speed) this.speed[k] = 0; }
  go(values, speed = {}) {
    if (calm() || document.hidden) { this.jump(values); this.done?.(); return; }
    Object.assign(this.to, values); Object.assign(this.speed, speed);
    if (this.frame) return;
    let last = performance.now();
    const step = (now) => {
      let left = Math.min(0.25, (now - last) / 1000); last = now;      // real time, so a slow phone skips frames instead of crawling
      let moving = false;
      while (left > 0) {                                  // small steps keep it steady on slow phones
        const dt = Math.min(0.008, left); left -= dt;
        for (const k in this.v) {
          this.speed[k] += (this.stiffness * (this.to[k] - this.v[k]) - this.damping * this.speed[k]) * dt;
          this.v[k] += this.speed[k] * dt;
        }
      }
      for (const k in this.v) {
        const near = this.rest[k] ?? 0.3;
        if (Math.abs(this.to[k] - this.v[k]) > near || Math.abs(this.speed[k]) > near * 12) moving = true;
      }
      if (!moving) { Object.assign(this.v, this.to); this.frame = 0; for (const k in this.speed) this.speed[k] = 0; }
      this.apply(this.v);
      if (moving) this.frame = requestAnimationFrame(step); else this.done?.();
    };
    this.frame = requestAnimationFrame(step);
  }
}

// how fast a finger was moving when it let go (pixels per second), from its last few positions
class Track {
  constructor() { this.points = []; }
  add(x, y) { const t = performance.now(); this.points.push([t, x, y]); while (this.points.length > 2 && t - this.points[0][0] > 90) this.points.shift(); }
  speed() {
    const a = this.points[0], b = this.points[this.points.length - 1];
    if (!a || a === b || performance.now() - b[0] > 80) return [0, 0];
    const dt = Math.max(0.012, (b[0] - a[0]) / 1000);
    return [(b[1] - a[1]) / dt, (b[2] - a[2]) / dt];
  }
}

// ------------------------------------------------------------------ the sheet
// Rests at one of its stops: "peek" (just the top), "low" (one thing under the search), "half", "tall", "most", "full", or "fit" (as tall as its content).
export class Sheet {
  constructor(el, body, grip, { peek = () => 160, low = () => 214, top = 64, onMove = () => {} } = {}) {
    Object.assign(this, { el, body, grip, peek, low, top, onMove, stops: ["peek", "half", "full"], at: "half" });
    this.spring = new Spring({ h: 0 }, ({ h }) => {
      this.h = h;
      el.style.transform = `translate3d(0, ${(this.max() - h).toFixed(1)}px, 0)`;
      onMove(h);
    }, { stiffness: 320, damping: 34 });
    this.listen();
  }
  max() { return innerHeight - this.top; }
  height(stop) {
    if (stop === "peek") return this.peek();
    if (stop === "low") return clamp(this.low(), 160, this.max());
    if (stop === "tall") return Math.round(clamp(innerHeight * 0.66, 340, this.max()));
    if (stop === "most") return Math.round(clamp(innerHeight * 0.85, 340, this.max()));
    if (stop === "half") return Math.round(clamp(innerHeight * 0.5, 300, this.max()));
    if (stop === "fit") {
      const last = this.body.lastElementChild;
      const tall = last ? last.offsetTop + last.offsetHeight + parseFloat(getComputedStyle(this.body).paddingBottom) : 0;
      return clamp(tall + this.body.offsetTop, 200, this.max());
    }
    return this.max();
  }
  // where it will come to rest, for placing the map in the part that stays visible
  get resting() { return this.height(this.at); }
  setStops(stops, start) { this.stops = stops; this.snap(start); }
  snap(stop, speed = 0) {
    this.at = this.stops.includes(stop) ? stop : this.stops[0];
    this.el.dataset.at = this.at;
    this.grip.setAttribute("aria-expanded", String(this.at === "full"));
    if (this.at !== "full" && this.at !== "fit") this.body.scrollTop = 0;
    this.spring.go({ h: this.height(this.at) }, { h: speed });
  }
  resize() { this.el.style.height = this.max() + "px"; this.spring.jump({ h: this.height(this.at) }); }

  listen() {
    const { el, body } = this;
    let from = null;                                   // the drag in progress: {x, y, h, track, on}
    const start = (x, y, inBody) => { from = { x, y, h: this.h, track: new Track(), on: false, inBody }; from.track.add(x, y); };
    const move = (x, y, e) => {
      if (!from) return;
      const dx = x - from.x, dy = y - from.y;
      if (!from.on) {
        if (Math.abs(dx) < 6 && Math.abs(dy) < 6) return;
        const reading = from.inBody && (this.at === "full" || this.at === "fit") && !(dy > 0 && body.scrollTop <= 0);
        if (Math.abs(dx) > Math.abs(dy) || reading) { from = null; return; }     // a carousel, or scrolling the text
        from.on = true; from.h = this.h + dy; this.spring.stop(); el.classList.add("dragging");
        document.activeElement?.blur?.();
      }
      if (e.cancelable) e.preventDefault();
      from.track.add(x, y);
      const lo = this.height(this.stops[0]), hi = this.height(this.stops[this.stops.length - 1]), want = from.h - dy;
      const h = want > hi ? hi + rubber(want - hi) : want < lo ? lo - rubber(lo - want) : want;
      this.spring.v.h = h; this.spring.apply(this.spring.v);
    };
    const end = () => {
      if (from?.on) {
        el.classList.remove("dragging");
        const speed = clamp(-from.track.speed()[1], -2600, 2600);
        const landing = this.h + speed * 0.18;                         // where a flick would carry it
        const stop = [...this.stops].sort((a, b) => Math.abs(this.height(a) - landing) - Math.abs(this.height(b) - landing))[0];
        this.snap(stop, speed);
        const swallow = (e) => { e.stopPropagation(); e.preventDefault(); };       // letting go isn't a tap
        el.addEventListener("click", swallow, { capture: true, once: true });
        setTimeout(() => el.removeEventListener("click", swallow, { capture: true }), 60);
      }
      from = null;
    };
    const inBody = (e) => body.contains(e.target);
    el.addEventListener("touchstart", (e) => { if (e.touches.length === 1 && !e.target.closest("select, input[type=checkbox]")) start(e.touches[0].clientX, e.touches[0].clientY, inBody(e)); }, { passive: true });
    el.addEventListener("touchmove", (e) => move(e.touches[0].clientX, e.touches[0].clientY, e), { passive: false });
    el.addEventListener("touchend", end); el.addEventListener("touchcancel", end);
    el.addEventListener("pointerdown", (e) => { if (e.pointerType === "mouse" && e.button === 0 && !e.target.closest("select, input")) start(e.clientX, e.clientY, inBody(e)); });
    addEventListener("pointermove", (e) => { if (e.pointerType === "mouse") move(e.clientX, e.clientY, e); });
    addEventListener("pointerup", (e) => { if (e.pointerType === "mouse") end(); });
    // the same without a drag: tap or press the handle
    this.grip.addEventListener("click", () => {
      const i = this.stops.indexOf(this.at);
      this.snap(this.stops[i + 1] || this.stops[Math.max(0, i - 1)]);
    });
  }
}

// ------------------------------------------------------------------ the map
// `world` is laid out W x H pixels and moved with one transform. Things inside that should keep their size on screen
// (pins, line widths) use the CSS variable --k, which is 1 / zoom.
export class Camera {
  constructor(stage, world, { onTap = () => {}, onRest = () => {} } = {}) {
    Object.assign(this, { stage, world, W: 1000, H: 1000, pad: { top: 80, bottom: 300 } });
    this.spring = new Spring({ x: 0, y: 0, z: 1 }, ({ x, y, z }) => {
      world.style.transform = `translate3d(${x.toFixed(2)}px, ${y.toFixed(2)}px, 0) scale(${z.toFixed(4)})`;
      world.style.setProperty("--k", (1 / z).toFixed(4));
    }, { stiffness: 170, damping: 26, rest: { z: 0.0015 } });
    this.spring.done = onRest;
    this.listen(onTap, onRest);
  }
  size(W, H) { this.W = W; this.H = H; this.world.style.width = W + "px"; this.world.style.height = H + "px"; }
  room() { return { w: innerWidth, h: Math.max(160, innerHeight - this.pad.top - this.pad.bottom) }; }
  minZoom() { const r = this.room(); return Math.min(r.w / this.W, r.h / this.H); }
  // the zoom at which the map fills the screen; on a map much wider than the screen, most of it
  fillZoom() { const r = this.room(); return Math.max(r.w / this.W, Math.min((innerHeight - this.pad.bottom) / this.H, this.minZoom() * 2.2)); }
  // keep the map on screen. Its top edge can be pulled down below the controls, so nothing is stuck under them.
  bound({ x, y, z }) {
    const r = this.room(), w = this.W * z, h = this.H * z, open = innerHeight - this.pad.bottom;
    return {
      x: w <= r.w ? (r.w - w) / 2 : clamp(x, r.w - w, 0),
      y: h <= r.h ? this.pad.top + (r.h - h) / 2 : h <= open ? open - h : clamp(y, open - h, this.pad.top),
      z };
  }
  // show this box (map pixels) in the part of the screen the sheet leaves free
  fit(box, { max = 1.5, margin = 48, jump = false, fill = false } = {}) {
    this.last = [box, { max, margin, fill }]; this.touched = false;
    const r = this.room();
    margin = Math.min(margin, r.h * 0.14);
    const z = fill ? this.fillZoom() : clamp(Math.min((r.w - margin * 2) / Math.max(1, box.w), (r.h - margin * 2) / Math.max(1, box.h)), this.minZoom(), max);
    const to = this.bound({ z, x: r.w / 2 - (box.x + box.w / 2) * z, y: this.pad.top + r.h / 2 - (box.y + box.h / 2) * z });
    if (fill && this.H * z > innerHeight - this.pad.bottom) to.y = Math.min(to.y, 0);
    if (jump) { this.spring.jump(to); this.spring.done(); } else this.spring.go(to);
  }
  // the free part of the screen changed: show the same thing in it, unless the visitor has moved the map themselves
  refit() { if (this.last && !this.touched) this.fit(...this.last); else this.spring.go(this.bound(this.spring.to)); }
  zoomBy(f, cx = innerWidth / 2, cy = this.pad.top + this.room().h / 2) {
    this.touched = true;
    const { x, y, z } = this.spring.to, nz = clamp(z * f, this.minZoom(), 4);
    this.spring.go(this.bound({ z: nz, x: cx - (cx - x) * nz / z, y: cy - (cy - y) * nz / z }));
  }
  toMap(cx, cy) { const { x, y, z } = this.spring.v; return { x: (cx - x) / z / this.W, y: (cy - y) / z / this.H }; }

  listen(onTap, onRest) {
    const { stage } = this, fingers = new Map();
    let g = null, lastTap = 0, tapTimer = 0;                      // g: the gesture in progress
    const middle = () => { const p = [...fingers.values()]; return { x: p.reduce((s, q) => s + q.x, 0) / p.length, y: p.reduce((s, q) => s + q.y, 0) / p.length }; };
    const spread = () => { const [a, b] = [...fingers.values()]; return b ? Math.hypot(a.x - b.x, a.y - b.y) : 0; };
    const begin = () => { this.spring.stop(); g = { ...g, m: middle(), d: spread(), at: { ...this.spring.v }, track: new Track() }; };
    stage.addEventListener("pointerdown", (e) => {
      if (e.button) return;
      fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (fingers.size === 1) g = { moved: false };
      begin();
    });
    addEventListener("pointermove", (e) => {
      if (!fingers.has(e.pointerId) || !g) return;
      fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      const m = middle();
      if (!g.moved && fingers.size === 1 && Math.hypot(m.x - g.m.x, m.y - g.m.y) < 7) return;
      g.moved = this.touched = true;
      const lo = this.minZoom(), raw = g.d ? g.at.z * spread() / g.d : g.at.z;
      const z = clamp(raw, lo * 0.85, 4.6);
      let x = m.x - (g.m.x - g.at.x) * z / g.at.z, y = m.y - (g.m.y - g.at.y) * z / g.at.z;
      const b = this.bound({ x, y, z });
      x = b.x + rubber(x - b.x); y = b.y + rubber(y - b.y);
      Object.assign(this.spring.v, { x, y, z }); this.spring.apply(this.spring.v);
      g.track.add(m.x, m.y);
    });
    const up = (e) => {
      if (!fingers.delete(e.pointerId) || !g) return;
      if (fingers.size) { begin(); return; }
      if (g.moved) {
        const [vx, vy] = g.track.speed(), v = this.spring.v, z = clamp(v.z, this.minZoom(), 4);
        // glide on in the direction of the flick, then settle inside the edges
        this.spring.go(this.bound({ z, x: v.x + (innerWidth / 2 - v.x) * (1 - z / v.z) + vx * 0.22, y: v.y + (innerHeight / 2 - v.y) * (1 - z / v.z) + vy * 0.22 }), { x: vx, y: vy });
        const swallow = (c) => { c.stopPropagation(); c.preventDefault(); };       // a drag that ends on a pin isn't a tap on it
        stage.addEventListener("click", swallow, { capture: true, once: true });
        setTimeout(() => stage.removeEventListener("click", swallow, { capture: true }), 60);
      } else if (e.type === "pointerup" && !e.target.closest?.("a, button")) {
        const now = performance.now(), { clientX: cx, clientY: cy } = e;
        clearTimeout(tapTimer);
        if (now - lastTap < 280) { lastTap = 0; this.zoomBy(1.9, cx, cy); }
        else { lastTap = now; tapTimer = setTimeout(() => onTap(this.toMap(cx, cy)), 290); }
      } else onRest();
      g = null;
    };
    addEventListener("pointerup", up); addEventListener("pointercancel", up);
    stage.addEventListener("wheel", (e) => { e.preventDefault(); this.zoomBy(Math.exp(-e.deltaY * 0.0016), e.clientX, e.clientY); }, { passive: false });
  }
}
