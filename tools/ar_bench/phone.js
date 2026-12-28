// a pretend iPhone: its camera is a piece of the scan's film, its motion sensors say what the scan's phone said
window.phone = async (clip, from, to, { hold = 0, zoom = 1 } = {}) => {
  const base = "http://127.0.0.1:8197", all = (await (await fetch(base + "/clips/clips.json")).json())[clip].slice(from, to), pics = [];
  for (let i = 0; i < all.length; i += 24) pics.push(...await Promise.all(all.slice(i, i + 24).map(async (a) => createImageBitmap(await (await fetch(`${base}/clips/${a.n}.jpg`)).blob()))));
  const c = document.createElement("canvas"); c.width = 720; c.height = 960; const g = c.getContext("2d"); g.drawImage(pics[0], 0, 0);
  const mul = ([a, b, c_, d], [x, y, z, w]) => [d * x + a * w + b * z - c_ * y, d * y - a * z + b * w + c_ * x, d * z + a * y - b * x + c_ * w, d * w - a * x - b * y - c_ * z], s = Math.SQRT1_2;
  const turn = (q) => {                                           // direction -> alpha, beta, gamma as a phone reports them (sense.js the other way round)
    const [x, y, z, w] = mul(q, [s, 0, 0, s]), m23 = 2 * (y * z - w * x), m13 = 2 * (x * z + w * y), m33 = 1 - 2 * (x * x + y * y), m21 = 2 * (x * y + w * z), m22 = 1 - 2 * (x * x + z * z);
    const k = 180 / Math.PI; return { alpha: Math.atan2(m13, m33) * k, beta: Math.asin(Math.max(-1, Math.min(1, -m23))) * k, gamma: -Math.atan2(m21, m22) * k };
  };
  const P = window.phoneState = { i: 0, all, run: false, dir: 1 };
  const tell = () => { const e = new Event("deviceorientation"); Object.assign(e, turn(all[P.i].q)); dispatchEvent(e); const m = new Event("devicemotion"); m.accelerationIncludingGravity = { x: 0, y: 9.8, z: 0 }; m.rotationRate = { alpha: 0, beta: 0, gamma: 0 }; dispatchEvent(m); };
  setInterval(() => { if (P.run && P.i < all.length - 1) P.i++; if (zoom < 1) { g.fillStyle = "#888"; g.fillRect(0, 0, 720, 960); } g.drawImage(pics[P.i], 360 * (1 - zoom), 480 * (1 - zoom), 720 * zoom, 960 * zoom); g.fillStyle = P.i % 2 ? "#000" : "#010101"; g.fillRect(0, 0, 1, 1); tell(); }, 33);
  Object.defineProperty(navigator, "mediaDevices", { configurable: true, value: { enumerateDevices: async () => [{ kind: "videoinput", label: "Back Triple Camera", deviceId: "a" }], getUserMedia: async () => c.captureStream(30) } });
  if (navigator.xr) Object.defineProperty(navigator, "xr", { configurable: true, value: undefined });
  for (const k of [DeviceOrientationEvent, DeviceMotionEvent]) k.requestPermission = async () => "granted";
  return all.length;
};
