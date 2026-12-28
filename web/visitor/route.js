// Walking directions inside the site, worked out on the phone (no server needed, so it works offline).
// The site's walkways are a small network of junctions; we find the shortest walk and turn it into steps.

const CROWD_COST = { green: 1, amber: 1.6, red: 4 };   // "avoid crowded areas" makes busy zones look longer

function pointInPolygon(x, y, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

export function zoneAt(site, x, y) {
  return site.zones.find((z) => pointInPolygon(x, y, z.polygon))?.id || null;
}

// From a to b in metres: [across, down]. Map positions are fractions of its width and height, so on a wide map the same
// fraction is a longer walk across than down: distances and angles only make sense after this.
function walk(site, a, b) {
  const m = site.site.map, scale = site.paths.metres_per_map_width;
  return [(b.x - a.x) * scale, (b.y - a.y) * scale * m.height / m.width];
}

export function metres(site, a, b) { return Math.hypot(...walk(site, a, b)); }

const wrap = (deg) => ((deg % 360) + 540) % 360 - 180;

// which way the walk from a to b points: degrees clockwise from the top of the map
export function bearing(site, a, b) {
  const [across, down] = walk(site, a, b);
  return (Math.atan2(across, -down) * 180 / Math.PI + 360) % 360;
}

export function nearestNode(site, x, y) {
  let best = null, bestD = Infinity;
  for (const [id, n] of Object.entries(site.paths.nodes)) {
    const d = metres(site, n, { x, y });
    if (d < bestD) { best = id; bestD = d; }
  }
  return best;
}

// The closest spot on any walkway: {x, y, edge: [a, b], away (metres)}. People stand between junctions, not on them.
export function nearestOnPath(site, x, y) {
  const nodes = site.paths.nodes;
  let best = null;
  for (const [a, b] of site.paths.edges) {
    const A = nodes[a], B = nodes[b];
    const [ex, ey] = walk(site, A, B), [px, py] = walk(site, A, { x, y });
    const t = Math.max(0, Math.min(1, (px * ex + py * ey) / (ex * ex + ey * ey || 1)));
    const spot = { x: A.x + t * (B.x - A.x), y: A.y + t * (B.y - A.y) };
    const away = metres(site, spot, { x, y });
    if (!best || away < best.away) best = { ...spot, edge: [a, b], away };
  }
  return best;
}

// Places a visitor can pick as start or destination
export function places(site) {
  const role = (g) => (g.directions?.length === 1 ? (g.directions[0] === "exit" ? " (exit)" : " (entrance)") : "");
  const list = site.gates.filter((g) => g.node).map((g) => ({ key: "gate:" + g.id, label: g.name + role(g), node: g.node, group: "Gates" }));
  site.monuments.forEach((m, i) => list.push({ key: "m:" + m.id, label: `${i + 1}. ${m.title}`, node: m.node, group: "Monuments", monument: m }));
  site.places.filter((p) => p.inside_site && p.node).forEach((p) => list.push({ key: "p:" + p.id, label: p.name, node: p.node, group: "Facilities" }));
  site.zones.forEach((z) => {
    const cx = z.label ? z.label[0] : z.polygon.reduce((s, p) => s + p[0], 0) / z.polygon.length,
      cy = z.label ? z.label[1] : z.polygon.reduce((s, p) => s + p[1], 0) / z.polygon.length;
    const inZone = Object.entries(site.paths.nodes).filter(([, n]) => pointInPolygon(n.x, n.y, z.polygon));
    const node = (inZone.length ? inZone : Object.entries(site.paths.nodes))
      .sort(([, a], [, b]) => Math.hypot(a.x - cx, a.y - cy) - Math.hypot(b.x - cx, b.y - cy))[0][0];
    list.push({ key: "z:" + z.id, label: `${z.name} area`, node, group: "Zones" });
  });
  return list;
}

const START = "@start";          // the visitor's own spot on a walkway, when they aren't at a junction
const AT_JUNCTION_M = 2;         // this close to a junction counts as standing on it

function shortestPath(site, from, to, levels, avoid, oneWay = []) {
  const against = new Set(oneWay.map((o) => o.to + ">" + o.from));     // the forbidden direction of each one-way
  const nodes = site.paths.nodes, adj = {};
  for (const id of Object.keys(nodes)) adj[id] = [];
  for (const [a, b] of site.paths.edges) {
    const len = metres(site, nodes[a], nodes[b]);
    const mid = { x: (nodes[a].x + nodes[b].x) / 2, y: (nodes[a].y + nodes[b].y) / 2 };
    const lv = levels[zoneAt(site, mid.x, mid.y)] || "green";
    const cost = len * (avoid ? CROWD_COST[lv] : 1);
    if (!against.has(a + ">" + b)) adj[a].push([b, cost]);
    if (!against.has(b + ">" + a)) adj[b].push([a, cost]);
  }
  const dist = { [from]: 0 }, prev = {}, done = new Set();
  while (true) {
    let u = null;
    for (const [id, d] of Object.entries(dist)) if (!done.has(id) && (u === null || d < dist[u])) u = id;
    if (u === null || u === to) break;
    done.add(u);
    for (const [v, w] of adj[u]) {
      if (dist[u] + w < (dist[v] ?? Infinity)) { dist[v] = dist[u] + w; prev[v] = u; }
    }
  }
  if (from !== to && !(to in prev)) return null;
  const path = [to];
  while (path[0] !== from) path.unshift(prev[path[0]]);
  return path;
}

function heading(site, a, b) {
  // up is north unless the site says where north is (map.north_deg, clockwise from up)
  const deg = (bearing(site, a, b) - (site.site.map.north_deg || 0) + 360) % 360;
  return ["north", "north-east", "east", "south-east", "south", "south-west", "west", "north-west"][Math.round(deg / 45) % 8];
}

function turn(site, a, b, c) {
  const ang = wrap(bearing(site, b, c) - bearing(site, a, b));        // positive = right
  if (Math.abs(ang) < 28) return "straight";
  if (Math.abs(ang) > 140) return "back";
  return (ang > 0 ? "right" : "left") + (Math.abs(ang) > 100 ? "-sharp" : "");
}

const TURN_WORDS = { left: "Turn left", right: "Turn right", "left-sharp": "Turn sharp left", "right-sharp": "Turn sharp right",
  back: "Turn around", straight: "Continue straight" };

export function planRoute(site, fromPlace, toPlace, { levels = {}, avoid = false, fromPoint = null, oneWay = [] } = {}) {
  let startNode = fromPlace?.node;
  if (fromPoint) {
    const spot = nearestOnPath(site, fromPoint.x, fromPoint.y);
    const near = spot.edge.find((id) => metres(site, site.paths.nodes[id], spot) <= AT_JUNCTION_M);
    startNode = near || START;
    if (!near) {                                    // add the visitor's spot as a junction in the middle of that walkway
      const [a, b] = spot.edge;
      const banned = oneWay.find((o) => (o.from === a && o.to === b) || (o.from === b && o.to === a));
      site = { ...site, paths: { ...site.paths,
        nodes: { ...site.paths.nodes, [START]: { x: spot.x, y: spot.y, name: "your position" } },
        edges: [...site.paths.edges, [START, a], [START, b]] } };
      if (banned) oneWay = [...oneWay, { from: banned.from, to: START }];
    }
  }
  const nodes = site.paths.nodes;
  const path = shortestPath(site, startNode, toPlace.node, levels, avoid, oneWay);
  if (!path) return null;
  const landmarkAt = (id) => site.monuments.find((m) => m.node === id) || null;
  const pts = path.map((id) => ({ id, ...nodes[id] }));
  const steps = [];
  const startName = fromPoint ? "your position" : fromPlace.label;
  if (pts.length === 1) {
    steps.push({ text: `You're already at ${toPlace.label}.`, node: pts[0], metres: 0, landmark: landmarkAt(pts[0].id) });
  } else {
    steps.push({ text: `From ${startName}, head ${heading(site, pts[0], pts[1])} towards the ${pts[1].name}.`,
      node: pts[0], to: pts[1], metres: metres(site, pts[0], pts[1]), landmark: landmarkAt(pts[0].id), kind: "start",
      bearing: bearing(site, pts[0], pts[1]) });
    for (let i = 1; i < pts.length - 1; i++) {
      const t = turn(site, pts[i - 1], pts[i], pts[i + 1]);
      const seg = metres(site, pts[i], pts[i + 1]);
      const lm = landmarkAt(pts[i].id);
      if (t === "straight" && steps.length) {                // merge straight walking into the previous step
        const prevStep = steps[steps.length - 1];
        prevStep.metres += seg; prevStep.to = pts[i + 1];
        if (lm && !prevStep.passes) prevStep.passes = lm;
        continue;
      }
      steps.push({ text: `${TURN_WORDS[t]} at the ${pts[i].name}${lm ? ` (by the ${lm.title})` : ""}, towards the ${pts[i + 1].name}.`,
        node: pts[i], to: pts[i + 1], metres: seg, landmark: lm, kind: t,
        bearing: bearing(site, pts[i], pts[i + 1]) });
    }
    const end = pts[pts.length - 1];
    const endName = toPlace.monument ? `the ${toPlace.monument.title}` : toPlace.label;
    steps.push({ text: `Arrive at ${endName}.`, node: end, metres: 0, landmark: toPlace.monument || landmarkAt(end.id), kind: "arrive" });
  }
  const total = steps.reduce((s, x) => s + x.metres, 0);
  const crowded = [...new Set(pts.map((p) => zoneAt(site, p.x, p.y)).filter((z) => levels[z] === "red"))];
  return { path: pts, steps, metres: Math.round(total), minutes: Math.max(1, Math.round(total / 70)), crowdedZones: crowded };
}

// ------------------------------------------------------------------ the best route: the main places, in the order that walks least
const MOST_STOPS = 9;
let kept = {};
// A site can name its own route ("best_route": ["M03", "M01", ...] in the site file). Until then it is worked out: the shortest walk
// from the entrance through every main place. -> { stops: [{ m, metres, minutes (from the stop before) }], path: [{x, y}], metres, minutes }
export function bestRoute(site) {
  const from = (site.gates.find((g) => g.node && (g.directions || []).includes("entry")) || site.gates.find((g) => g.node))?.node;
  const named = (site.site.best_route || []).map((id) => site.monuments.find((m) => m.id === id)).filter((m) => m?.node);
  const main = named.length ? named : site.monuments.filter((m) => m.node).slice(0, MOST_STOPS);
  if (!from || !site.paths || !main.length) return null;
  const key = [site.site.id, site.site.content_version, from, ...main.map((m) => m.id)].join();
  if (kept.key === key) return kept.route;
  const far = (a, b) => (a === b ? 0 : planRoute(site, { node: a, label: a }, { node: b, label: b })?.metres ?? 1e6);
  const n = main.length, first = main.map((m) => far(from, m.node)), d = main.map((a) => main.map((b) => far(a.node, b.node)));
  let order = main.map((_, i) => i);
  if (!named.length) {
    // the best way to have seen a set of places and be standing at one of them, built up from smaller sets
    const best = Array.from({ length: 1 << n }, () => new Array(n).fill(Infinity)), prev = best.map(() => new Array(n).fill(-1));
    for (let i = 0; i < n; i++) best[1 << i][i] = first[i];
    for (let s = 1; s < 1 << n; s++) for (let i = 0; i < n; i++) if (best[s][i] < Infinity) for (let j = 0; j < n; j++) if (!(s & (1 << j))) {
      const t = s | (1 << j), c = best[s][i] + d[i][j];
      if (c < best[t][j]) { best[t][j] = c; prev[t][j] = i; }
    }
    let s = (1 << n) - 1, i = best[s].indexOf(Math.min(...best[s]));
    order = [];
    while (i >= 0) { order.unshift(i); const p = prev[s][i]; s ^= 1 << i; i = p; }
  }
  const legs = order.map((i, k) => (k ? d[order[k - 1]][i] : first[i])), metres = legs.reduce((a, b) => a + b, 0);
  let at = from; const path = [];                                             // the whole walk, for drawing it on a map
  for (const i of order) { const p = at === main[i].node ? null : planRoute(site, { node: at, label: at }, { node: main[i].node, label: main[i].node }); path.push(...(p?.path || [])); at = main[i].node; }
  const route = { path, stops: order.map((i, k) => ({ m: main[i], metres: legs[k], minutes: Math.max(1, Math.round(legs[k] / 70)) })), metres, minutes: Math.max(1, Math.round(metres / 70)) };
  kept = { key, route };
  return route;
}
