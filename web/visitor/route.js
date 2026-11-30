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

export function metres(site, a, b) {
  const m = site.site.map, aspect = m.height / m.width;
  return Math.hypot(a.x - b.x, (a.y - b.y) * aspect) * site.paths.metres_per_map_width;
}

export function nearestNode(site, x, y) {
  let best = null, bestD = Infinity;
  for (const [id, n] of Object.entries(site.paths.nodes)) {
    const d = Math.hypot(n.x - x, n.y - y);
    if (d < bestD) { best = id; bestD = d; }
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
    list.push({ key: "z:" + z.id, label: `Zone ${z.id} · ${z.name}`, node, group: "Zones" });
  });
  return list;
}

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

function heading(a, b, map = {}) {
  // map y grows downwards; up is north unless the site says where north is (map.north_deg, clockwise from up)
  const dx = (b.x - a.x) * (map.width || 1), dy = (b.y - a.y) * (map.height || 1);
  const deg = ((Math.atan2(dx, -dy) * 180 / Math.PI - (map.north_deg || 0)) % 360 + 360) % 360;
  return ["north", "north-east", "east", "south-east", "south", "south-west", "west", "north-west"][Math.round(deg / 45) % 8];
}

function turn(a, b, c) {
  const v1 = [b.x - a.x, b.y - a.y], v2 = [c.x - b.x, c.y - b.y];
  const cross = v1[0] * v2[1] - v1[1] * v2[0], dot = v1[0] * v2[0] + v1[1] * v2[1];
  const ang = Math.atan2(cross, dot) * 180 / Math.PI;   // positive = clockwise on screen = right
  if (Math.abs(ang) < 28) return "straight";
  if (Math.abs(ang) > 140) return "back";
  return (ang > 0 ? "right" : "left") + (Math.abs(ang) > 100 ? "-sharp" : "");
}

const TURN_WORDS = { left: "Turn left", right: "Turn right", "left-sharp": "Turn sharp left", "right-sharp": "Turn sharp right",
  back: "Turn around", straight: "Continue straight" };

export function planRoute(site, fromPlace, toPlace, { levels = {}, avoid = false, fromPoint = null, oneWay = [] } = {}) {
  const nodes = site.paths.nodes;
  const startNode = fromPoint ? nearestNode(site, fromPoint.x, fromPoint.y) : fromPlace.node;
  const path = shortestPath(site, startNode, toPlace.node, levels, avoid, oneWay);
  if (!path) return null;
  const landmarkAt = (id) => site.monuments.find((m) => m.node === id) || null;
  const pts = path.map((id) => ({ id, ...nodes[id] }));
  const steps = [];
  const startName = fromPoint ? "your position" : fromPlace.label;
  if (pts.length === 1) {
    steps.push({ text: `You're already at ${toPlace.label}.`, node: pts[0], metres: 0, landmark: landmarkAt(pts[0].id) });
  } else {
    steps.push({ text: `From ${startName}, head ${heading(pts[0], pts[1], site.site.map)} towards the ${pts[1].name}.`,
      node: pts[0], to: pts[1], metres: metres(site, pts[0], pts[1]), landmark: landmarkAt(pts[0].id), kind: "start" });
    for (let i = 1; i < pts.length - 1; i++) {
      const t = turn(pts[i - 1], pts[i], pts[i + 1]);
      const seg = metres(site, pts[i], pts[i + 1]);
      const lm = landmarkAt(pts[i].id);
      if (t === "straight" && steps.length) {                // merge straight walking into the previous step
        const prevStep = steps[steps.length - 1];
        prevStep.metres += seg; prevStep.to = pts[i + 1];
        if (lm && !prevStep.passes) prevStep.passes = lm;
        continue;
      }
      steps.push({ text: `${TURN_WORDS[t]} at the ${pts[i].name}${lm ? ` (by the ${lm.title})` : ""}, towards the ${pts[i + 1].name}.`,
        node: pts[i], to: pts[i + 1], metres: seg, landmark: lm, kind: t });
    }
    const end = pts[pts.length - 1];
    const endName = toPlace.monument ? `the ${toPlace.monument.title}` : toPlace.label;
    steps.push({ text: `Arrive at ${endName}.`, node: end, metres: 0, landmark: toPlace.monument || landmarkAt(end.id), kind: "arrive" });
  }
  const total = steps.reduce((s, x) => s + x.metres, 0);
  const crowded = [...new Set(pts.map((p) => zoneAt(site, p.x, p.y)).filter((z) => levels[z] === "red"))];
  return { path: pts, steps, metres: Math.round(total), minutes: Math.max(1, Math.round(total / 70)), crowdedZones: crowded };
}
