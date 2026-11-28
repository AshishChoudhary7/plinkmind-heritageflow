// GPS -> map. A site pins its map to the earth with 3 or more points (map x, y and their latitude, longitude);
// from those we fit a flat transform and turn any phone GPS reading into a spot on the map.

const R = 6371008.8;   // earth radius in metres

// Returns { toMap(lat, lon) -> {x, y} } or null if the map isn't pinned.
export function makeGeo(geo) {
  const pts = geo?.points || [];
  if (pts.length < 3) return null;
  const lat0 = pts.reduce((s, p) => s + p.lat, 0) / pts.length;
  const lon0 = pts.reduce((s, p) => s + p.lon, 0) / pts.length;
  const k = Math.cos(lat0 * Math.PI / 180);
  // metres east / north of the pins' middle
  const en = (lat, lon) => [(lon - lon0) * Math.PI / 180 * R * k, (lat - lat0) * Math.PI / 180 * R];
  const rows = pts.map((p) => [...en(p.lat, p.lon), 1]);
  const fx = leastSquares(rows, pts.map((p) => p.x));
  const fy = leastSquares(rows, pts.map((p) => p.y));
  if (!fx || !fy) return null;
  return {
    toMap(lat, lon) {
      const [e, n] = en(lat, lon);
      return { x: fx[0] * e + fx[1] * n + fx[2], y: fy[0] * e + fy[1] * n + fy[2] };
    },
  };
}

// Solve rows * c = vals for 3 unknowns, best fit (normal equations).
function leastSquares(rows, vals) {
  const A = [[0, 0, 0], [0, 0, 0], [0, 0, 0]], b = [0, 0, 0];
  rows.forEach((r, i) => {
    for (let a = 0; a < 3; a++) {
      b[a] += r[a] * vals[i];
      for (let c = 0; c < 3; c++) A[a][c] += r[a] * r[c];
    }
  });
  return solve3(A, b);
}

function solve3(A, b) {
  const m = A.map((r, i) => [...r, b[i]]);
  for (let c = 0; c < 3; c++) {
    let p = c;
    for (let r = c + 1; r < 3; r++) if (Math.abs(m[r][c]) > Math.abs(m[p][c])) p = r;
    if (Math.abs(m[p][c]) < 1e-12) return null;          // the pins are in a straight line
    [m[c], m[p]] = [m[p], m[c]];
    for (let r = 0; r < 3; r++) {
      if (r === c) continue;
      const f = m[r][c] / m[c][c];
      for (let k = c; k < 4; k++) m[r][k] -= f * m[c][k];
    }
  }
  return [m[0][3] / m[0][0], m[1][3] / m[1][1], m[2][3] / m[2][2]];
}

// Indoor GPS jumps about. Smooth the readings, and only move the visitor to another zone once two readings in a
// row agree, so the control room doesn't flicker people between sections.
export const MAX_ACCURACY_M = 50;     // ignore readings vaguer than this

export function makeSmoother(zoneAt) {
  let pos = null, zone, pending = null, shown = null;
  return {
    // returns the position to show and send: the smoothed spot, or the last agreed one while a zone change waits
    add(p, acc) {
      const a = Math.min(0.8, Math.max(0.25, 15 / Math.max(acc, 1)));   // sharper reading = bigger step
      pos = pos ? { x: pos.x + a * (p.x - pos.x), y: pos.y + a * (p.y - pos.y) } : { ...p };
      const z = zoneAt(pos.x, pos.y);
      if (shown === null || z === zone || pending === z) {
        zone = z; pending = null; shown = { ...pos };
        return { ...shown, zone, waiting: false };
      }
      pending = z;                                          // wait for one more reading before changing zone
      return { ...shown, zone, waiting: true };
    },
    reset() { pos = shown = pending = null; zone = undefined; },
  };
}
