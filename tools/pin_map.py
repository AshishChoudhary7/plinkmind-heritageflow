"""Pin a site map to the earth (GPS) using walkway points whose real latitude, longitude you know.

    .venv\\Scripts\\python tools\\pin_map.py campus.json DA=26.8664369,75.8184845 J07=26.8675752,75.8186567 ...
    .venv\\Scripts\\python tools\\pin_map.py campus.json --check      # only report how well the pins fit

Needs 3 or more points (more = steadier, and lets us spot a wrong one). Writes into the site file's map:
  "geo": {"points": [...]}  used by the visitor app to turn a phone's GPS reading into a spot on the map
  "north_deg"               which way north points on the map (for "head north-east" in directions)
and prints how far each pin is from where the fit puts it, plus the map's real width (compare it with
paths.metres_per_map_width).
"""
import json
import math
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
R = 6371008.8


def fit(site: dict, pins: dict) -> dict:
    """pins: node id -> (lat, lon). Least-squares map (pixels) = A * (east, north metres) + b."""
    m = site["site"]["map"]
    W, H = m["width"], m["height"]
    nodes = site["paths"]["nodes"]
    lat0 = sum(p[0] for p in pins.values()) / len(pins)
    lon0 = sum(p[1] for p in pins.values()) / len(pins)
    k = math.cos(math.radians(lat0))

    def en(lat, lon):
        return ((lon - lon0) * math.pi / 180 * R * k, (lat - lat0) * math.pi / 180 * R)

    rows = [(*en(*pins[n]), 1.0) for n in pins]
    xs = [nodes[n]["x"] * W for n in pins]
    ys = [nodes[n]["y"] * H for n in pins]
    cx, cy = solve(rows, xs), solve(rows, ys)
    # how far each pin lands from its map spot, in metres (map pixels -> metres via the fitted scale)
    scale = math.sqrt(abs(cx[0] * cy[1] - cx[1] * cy[0]))          # pixels per metre
    err = {}
    for n, r in zip(pins, rows):
        px, py = sum(a * b for a, b in zip(cx, r)), sum(a * b for a, b in zip(cy, r))
        err[n] = math.hypot(px - nodes[n]["x"] * W, py - nodes[n]["y"] * H) / scale
    north = math.degrees(math.atan2(cx[1], -cy[1])) % 360
    return {"north_deg": round(north, 1), "metres_across": round(W / scale, 1), "error_m": err,
            "pixels_per_m": scale}


def solve(rows, vals):
    A = [[sum(r[i] * r[j] for r in rows) for j in range(3)] for i in range(3)]
    b = [sum(r[i] * v for r, v in zip(rows, vals)) for i in range(3)]
    m = [A[i] + [b[i]] for i in range(3)]
    for c in range(3):
        piv = max(range(c, 3), key=lambda r: abs(m[r][c]))
        m[c], m[piv] = m[piv], m[c]
        if abs(m[c][c]) < 1e-12:
            sys.exit("These pins are in a straight line; pick points that make a triangle.")
        for r in range(3):
            if r != c:
                f = m[r][c] / m[c][c]
                m[r] = [x - f * y for x, y in zip(m[r], m[c])]
    return [m[i][3] / m[i][i] for i in range(3)]


def main():
    if len(sys.argv) < 3:
        sys.exit(__doc__)
    path = ROOT / "data" / sys.argv[1]
    site = json.loads(path.read_text(encoding="utf-8"))
    nodes = site["paths"]["nodes"]
    if sys.argv[2] == "--check":
        pins = {p["node"]: (p["lat"], p["lon"]) for p in site["site"]["map"].get("geo", {}).get("points", [])}
    else:
        pins = {}
        for arg in sys.argv[2:]:
            node, _, ll = arg.partition("=")
            node = node.strip().upper()
            if node not in nodes:
                sys.exit(f"{node} isn't a walkway point in {sys.argv[1]}")
            lat, lon = (float(v) for v in ll.split(","))
            pins[node] = (lat, lon)
    if len(pins) < 3:
        sys.exit("Need at least 3 pins.")
    r = fit(site, pins)
    print(f"north points {r['north_deg']} deg clockwise from the top of the map")
    print(f"map is {r['metres_across']} m across (site file says {site['paths'].get('metres_per_map_width')})")
    for n, e in r["error_m"].items():
        print(f"   {n:<6} {nodes[n]['name']:<40} off by {e:.1f} m{'   <-- check this one' if e > 6 else ''}")
    if sys.argv[2] == "--check":
        return
    m = site["site"]["map"]
    m["geo"] = {"points": [{"node": n, "name": nodes[n]["name"], "x": nodes[n]["x"], "y": nodes[n]["y"],
                            "lat": lat, "lon": lon} for n, (lat, lon) in pins.items()]}
    m["north_deg"] = r["north_deg"]
    path.write_text(json.dumps(site, indent=1, ensure_ascii=False) + "\n", encoding="utf-8")
    print(f"pinned {sys.argv[1]} with {len(pins)} points")


if __name__ == "__main__":
    main()
