// What the camera guide draws over the real world: the blue path on the floor, the portals at the doors and the marker at the end.
// Sizes are real metres. x = right on the site map, y = up from the floor, z = down the site map.
import * as THREE from "three";

export const BLUE = 0x1f7bff, GREEN = 0x24f58a;
const DOOR_GAP = 0.6;                                     // half the width of a doorway

// ------------------------------------------------------------------ the site's plan in metres
export function planOf(site, width) {
  const m = site.site.map, W = width || site.paths.metres_per_map_width, H = W * m.height / m.width;
  const at = (p) => ({ x: p.x * W, z: p.y * H });
  const isDoor = (n) => /\b(door|entrance|gate)\b/i.test(n?.name || "");
  const doors = Object.values(site.paths.nodes).filter(isDoor).map(at);
  const walls = [];                                       // straight pieces of wall, with the doorways left open
  for (const z of site.zones) {
    const pts = z.polygon.map(([x, y]) => at({ x, y }));
    pts.forEach((a, i) => {
      const b = pts[(i + 1) % pts.length], len = Math.hypot(b.x - a.x, b.z - a.z);
      if (len < 0.05) return;
      const u = { x: (b.x - a.x) / len, z: (b.z - a.z) / len };
      const gaps = doors.map((d) => ({ along: (d.x - a.x) * u.x + (d.z - a.z) * u.z, off: Math.abs((d.x - a.x) * u.z - (d.z - a.z) * u.x) }))
        .filter((g) => g.off < 1.3 && g.along > -0.5 && g.along < len + 0.5).map((g) => g.along).sort((p, q) => p - q);
      let from = 0;
      for (const g of [...gaps, len + DOOR_GAP]) {
        const to = g - DOOR_GAP;
        if (to - from > 0.1) walls.push({ x: a.x + u.x * from, z: a.z + u.z * from, ux: u.x, uz: u.z, len: to - from });
        from = g + DOOR_GAP;
      }
    });
  }
  return { W, H, at, isDoor, walls };
}

// ------------------------------------------------------------------ the line to walk
// Corners are rounded, but never cut into a doorway: people follow the line exactly, even into a wall.
export function smooth(points, radius = 0.9) {
  const out = [points[0]];
  for (let i = 1; i < points.length - 1; i++) {
    const [a, b, c] = [points[i - 1], points[i], points[i + 1]], ab = Math.hypot(b.x - a.x, b.z - a.z), bc = Math.hypot(c.x - b.x, c.z - b.z);
    if (ab < 0.05 || bc < 0.05) continue;
    const r = b.door ? Math.min(0.35, ab / 2, bc / 2) : Math.min(radius, ab / 2, bc / 2);
    const p = { x: b.x + (a.x - b.x) * r / ab, z: b.z + (a.z - b.z) * r / ab }, q = { x: b.x + (c.x - b.x) * r / bc, z: b.z + (c.z - b.z) * r / bc };
    for (let k = 0; k <= 6; k++) {
      const t = k / 6, s = 1 - t;
      out.push({ x: s * s * p.x + 2 * s * t * b.x + t * t * q.x, z: s * s * p.z + 2 * s * t * b.z + t * t * q.z });
    }
  }
  out.push(points[points.length - 1]);
  let run = 0;
  return out.map((p, i) => ({ x: p.x, z: p.z, s: i ? (run += Math.hypot(p.x - out[i - 1].x, p.z - out[i - 1].z)) : 0 }));
}

// the closest spot on the line: how far along it is, and how far away the person stands
export function along(line, x, z) {
  let best = { s: 0, away: Infinity };
  for (let i = 1; i < line.length; i++) {
    const a = line[i - 1], b = line[i], dx = b.x - a.x, dz = b.z - a.z, l2 = dx * dx + dz * dz || 1e-9;
    const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / l2)), px = a.x + dx * t, pz = a.z + dz * t, away = Math.hypot(x - px, z - pz);
    if (away < best.away - 1e-6) best = { s: a.s + (b.s - a.s) * t, away, x: px, z: pz, dir: Math.atan2(dx, -dz) };
  }
  return best;
}

export function pointAt(line, s) {
  for (let i = 1; i < line.length; i++) if (line[i].s >= s) {
    const a = line[i - 1], b = line[i], t = (s - a.s) / (b.s - a.s || 1);
    return { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t };
  }
  return line[line.length - 1];
}

// ------------------------------------------------------------------ drawing
const FOG = "float far = 1.0 - smoothstep(9.0, 17.0, vDist);";
const ribbonMaterial = (ghost) => new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, side: THREE.DoubleSide, depthFunc: ghost ? THREE.GreaterDepth : THREE.LessEqualDepth,
  uniforms: { time: { value: 0 }, me: { value: 0 }, show: { value: 1 }, ghost: { value: ghost ? 0.16 : 1 } },
  vertexShader: `attribute float s; attribute float side; varying float vS; varying float vSide; varying float vDist;
    void main() { vS = s; vSide = side; vec4 p = modelViewMatrix * vec4(position, 1.0); vDist = length(p.xyz); gl_Position = projectionMatrix * p; }`,
  fragmentShader: `uniform float time, me, show, ghost; varying float vS, vSide, vDist;
    void main() {
      ${FOG}
      float edge = 1.0 - smoothstep(0.82, 1.0, abs(vSide));
      float rim = smoothstep(0.62, 0.8, abs(vSide)) * edge;
      float c = fract((vS - time * 1.1 + abs(vSide) * 0.34) / 0.9);              // arrows running the way to walk
      float chevron = smoothstep(0.0, 0.07, c) * (1.0 - smoothstep(0.2, 0.32, c)) * (1.0 - smoothstep(0.5, 0.72, abs(vSide)));
      vec3 col = mix(vec3(0.05, 0.38, 1.0), vec3(0.55, 0.85, 1.0), max(rim * 0.8, chevron));
      float a = edge * (0.62 + 0.38 * max(rim, chevron)) * far * smoothstep(me - 0.4, me + 0.7, vS);        // it begins just ahead of the feet
      gl_FragColor = vec4(col, a * show * ghost);
    }` });

export class Path3D {
  constructor() {
    this.group = new THREE.Group();
    this.show = 0; this.want = 1; this.time = 0; this.portals = []; this.mats = [];
    this.walls = new THREE.Group(); this.group.add(this.walls);
    this.route = new THREE.Group(); this.group.add(this.route);
  }

  // invisible walls: they hide what is behind them, as the real ones do
  setWalls(walls, height = 2.7) {
    this.walls.clear();
    const mat = new THREE.MeshBasicMaterial({ colorWrite: false, side: THREE.DoubleSide });
    for (const w of walls) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w.len, height), mat);
      m.position.set(w.x + w.ux * w.len / 2, height / 2, w.z + w.uz * w.len / 2);
      m.rotation.y = Math.atan2(-w.uz, w.ux); m.renderOrder = -10;
      this.walls.add(m);
    }
  }

  // points: [{x, z, door?: name}], in walking order; end: what to call the destination
  setRoute(points, end) {
    this.route.traverse((o) => { o.geometry?.dispose(); if (o.material) { o.material.map?.dispose(); o.material.dispose(); } });
    this.route.clear(); this.mats = [];
    const line = this.line = smooth(points), n = line.length, pos = new Float32Array(n * 6), s = new Float32Array(n * 2), side = new Float32Array(n * 2), idx = [];
    line.forEach((p, i) => {
      const a = line[Math.max(0, i - 1)], b = line[Math.min(n - 1, i + 1)], l = Math.hypot(b.x - a.x, b.z - a.z) || 1, nx = -(b.z - a.z) / l * 0.3, nz = (b.x - a.x) / l * 0.3;
      pos.set([p.x + nx, 0.02, p.z + nz, p.x - nx, 0.02, p.z - nz], i * 6); s.set([p.s, p.s], i * 2); side.set([1, -1], i * 2);
      if (i) idx.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2, i * 2 - 1, i * 2 + 1);
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3)); g.setAttribute("s", new THREE.BufferAttribute(s, 1)); g.setAttribute("side", new THREE.BufferAttribute(side, 1)); g.setIndex(idx);
    for (const ghost of [true, false]) {                    // faint through walls, bright in the open
      const mesh = new THREE.Mesh(g, ribbonMaterial(ghost)); mesh.frustumCulled = false; mesh.renderOrder = ghost ? 1 : 2;
      this.mats.push(mesh.material); this.route.add(mesh);
    }
    this.portals = [];
    points.forEach((p, i) => {
      if (!p.door || i === 0 || i === points.length - 1) return;
      const a = points[i - 1], b = points[i + 1], here = along(line, p.x, p.z);
      this.portals.push(this.portal(p, Math.atan2(b.x - a.x, b.z - a.z), here.s));
    });
    this.end = this.marker(line[n - 1], end);
  }

  portal(p, turn, s) {
    const g = new THREE.Group(), w = 0.56, h = 2.1, arch = new THREE.CurvePath();
    arch.add(new THREE.LineCurve3(new THREE.Vector3(-w, 0, 0), new THREE.Vector3(-w, h - w, 0)));
    arch.add(new THREE.CubicBezierCurve3(new THREE.Vector3(-w, h - w, 0), new THREE.Vector3(-w, h, 0), new THREE.Vector3(w, h, 0), new THREE.Vector3(w, h - w, 0)));
    arch.add(new THREE.LineCurve3(new THREE.Vector3(w, h - w, 0), new THREE.Vector3(w, 0, 0)));
    const u = { time: { value: 0 }, show: { value: 1 }, tint: { value: new THREE.Color(GREEN) }, pop: { value: 0 } };
    const vert = `varying vec2 vUv; varying float vDist, vFace; void main() { vUv = uv; vec4 p = modelViewMatrix * vec4(position, 1.0); vDist = length(p.xyz); vFace = abs(dot(normalize(normalMatrix * normal), normalize(p.xyz))); gl_Position = projectionMatrix * p; }`;
    const frame = (r, soft, ghost) => new THREE.Mesh(new THREE.TubeGeometry(arch, 48, r, 10), new THREE.ShaderMaterial({ transparent: true, depthWrite: false,
      depthFunc: ghost ? THREE.GreaterDepth : THREE.LessEqualDepth, blending: soft ? THREE.AdditiveBlending : THREE.NormalBlending, uniforms: u, vertexShader: vert,
      fragmentShader: `uniform float time, show, pop; uniform vec3 tint; varying vec2 vUv; varying float vDist, vFace;
        void main() { float run = 0.5 + 0.5 * sin(vUv.x * 26.0 - time * 5.0); gl_FragColor = vec4(mix(tint, vec3(1.0), ${soft ? "0.0" : "0.35 + 0.45 * run"}), ${soft ? "0.42 * vFace * vFace * vFace * smoothstep(0.0, 0.06, vUv.x) * smoothstep(1.0, 0.94, vUv.x)" : "1.0"} * show * ${ghost ? "0.2" : "1.0"} * (1.0 - smoothstep(14.0, 24.0, vDist))); }` }));
    const inside = new THREE.Mesh(new THREE.PlaneGeometry(w * 2, h), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: u, vertexShader: vert,
      fragmentShader: `uniform float time, show, pop; uniform vec3 tint; varying vec2 vUv; varying float vDist;
        void main() {
          vec2 q = (vUv - vec2(0.5, 0.46)) * vec2(1.0, 1.85); float r = length(q), a = atan(q.y, q.x);
          float waves = 0.5 + 0.5 * sin(r * 30.0 - time * 4.0 + 1.5 * sin(a * 3.0 + time * 0.8));
          float inside = 1.0 - smoothstep(0.86, 1.0, max(abs(vUv.x - 0.5) * 2.0, vUv.y > 0.73 ? length(vec2((vUv.x - 0.5) * 2.0, (vUv.y - 0.73) / 0.27)) : 0.0));
          float close = smoothstep(0.7, 2.2, vDist);                                   // clears as you walk through, so it never blocks the view
          gl_FragColor = vec4(mix(tint, vec3(1.0), pop), inside * (0.10 + 0.30 * waves * smoothstep(0.05, 0.6, r) + 0.6 * pop) * show * close * (1.0 - smoothstep(14.0, 24.0, vDist)));
        }` }));
    inside.position.y = h / 2; inside.renderOrder = 3;
    const parts = [frame(0.035, false, true), frame(0.12, true, false), frame(0.035, false, false), inside];
    parts.forEach((m, i) => { m.renderOrder = 3 + i; });
    const label = sign(p.door, "#0d5a35"); label.position.y = h + 0.22;
    g.add(...parts, label); g.position.set(p.x, 0, p.z); g.rotation.y = turn;
    this.route.add(g);
    return { s, name: p.door, u, label, passed: false };
  }

  marker(p, name) {
    const g = new THREE.Group();
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.34, 0.46, 48).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: GREEN, transparent: true, depthWrite: false }));
    const pulse = new THREE.Mesh(new THREE.RingGeometry(0.42, 0.46, 48).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: GREEN, transparent: true, depthWrite: false }));
    const pin = new THREE.Mesh(new THREE.OctahedronGeometry(0.17), new THREE.MeshBasicMaterial({ color: GREEN, transparent: true }));
    pin.scale.y = 1.5; ring.position.y = pulse.position.y = 0.03;
    const label = sign(name, "#0b4fb8"); label.position.y = 1.95;
    [ring, pulse, pin, label].forEach((m, i) => { m.renderOrder = 7 + i; });
    g.add(ring, pulse, pin, label); g.position.set(p.x, 0, p.z); this.route.add(g);
    return { ring, pulse, pin, label };
  }

  // me: metres along the line. Returns the portal just walked through, if any.
  tick(dt, me) {
    this.time += dt;
    this.show += (this.want - this.show) * Math.min(1, dt * 6);
    let through = null, next = true;
    for (const m of this.mats) { m.uniforms.time.value = this.time; m.uniforms.me.value += (me - m.uniforms.me.value) * Math.min(1, dt * 8); m.uniforms.show.value = this.show; }
    for (const p of this.portals) {
      if (!p.passed && me > p.s + 0.25) { p.passed = true; p.u.pop.value = 1; through = p; }
      p.u.time.value = this.time; p.u.pop.value *= Math.exp(-dt * 4);
      p.u.show.value = this.show * (p.passed ? Math.max(0, p.u.pop.value) : 1);
      p.u.tint.value.set(!p.passed && next ? GREEN : BLUE);                          // the next one is green, those after it blue
      p.label.material.opacity = this.show * (!p.passed && next ? Math.max(0, Math.min(1, p.s - me - 1.6)) : 0);          // the card at the top says it once you are close
      if (!p.passed) next = false;
    }
    if (this.end) {
      const { ring, pulse, pin, label } = this.end, t = this.time % 1.8 / 1.8;
      pin.position.y = 1.35 + 0.08 * Math.sin(this.time * 2.2); pin.rotation.y = this.time;
      pulse.scale.setScalar(1 + t * 1.3); pulse.material.opacity = (1 - t) * this.show;
      ring.material.opacity = pin.material.opacity = this.show; label.material.opacity = this.show;
    }
    return through;
  }
}

// a small sign that always faces the person
function sign(text, colour) {
  const c = document.createElement("canvas"), g = c.getContext("2d"), font = '650 52px -apple-system, Roboto, "Noto Sans", "Noto Sans Devanagari", "Segoe UI", sans-serif';
  g.font = font; c.width = Math.ceil(g.measureText(text).width) + 72; c.height = 96;
  g.font = font; g.fillStyle = colour; g.beginPath(); g.roundRect(0, 0, c.width, c.height, 48); g.fill();
  g.fillStyle = "#fff"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(text, c.width / 2, 51);
  const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true, depthTest: false, depthWrite: false }));
  s.scale.set(0.26 * c.width / c.height, 0.26, 1); s.renderOrder = 12;
  return s;
}
