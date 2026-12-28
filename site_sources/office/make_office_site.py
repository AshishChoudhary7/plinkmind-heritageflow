"""Build the "Office Floor" prototype site from the top-view photo of the floor model.

Replaced on 28 December 2026 by make_office_plan.py, which uses the scanned floor. Running this one again brings the old photo map back.

Inputs (this folder): floor_photo.jpg (clean) and floor_marked.jpg (zones in colour), both 2000 x 1500 px.
Writes, inside the live project:
  data/office.json                     zones, entrance, doors, walkways, temporary markers (normalised 0-1 coords)
  web/shared/map/office_floor.jpg      the map (photo, cropped to the model)
  web/shared/images/office/*.jpg       one picture per marker, cut from the photo
and, next to this script, office_layout_check.jpg: the floor photo with our zones, doors, walkways, marker IDs and a
100-px grid. To add a point or path, read its x, y off that grid and add it to NODES / EDGES / STOPS below.

All positions are pixels on the 2000 x 1500 photo.  Run:  .venv\\Scripts\\python site_sources\\office\\make_office_site.py
"""
import json
import math
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

HERE = Path(__file__).resolve().parent
LIVE = HERE.parents[1]
CROP = (70, 270, 1910, 1360)                  # the model plus a little margin
METRES_ACROSS = 43                            # real width of the floor (from the GEO points below)

# The model is a rectangle with a half-ellipse at each end. Zone edges follow its walls: straight lines plus points
# sampled along the curved outer wall, so the boundaries are tidy (the paint marks were only a guide).
LEFT_END = (495, 820, 350, 465)               # centre x, centre y, radius across, radius down (inside the outer wall)
RIGHT_END = (1495, 800, 335, 495)


def arc(end, y_from, y_to, side, steps=14):
    """Points along one curved end wall, from height y_from to y_to. side -1 = left end, +1 = right end."""
    cx, cy, rx, ry = end
    a0 = math.asin(max(-1, min(1, (y_from - cy) / ry)))
    a1 = math.asin(max(-1, min(1, (y_to - cy) / ry)))
    return [(round(cx + side * rx * math.cos(a0 + (a1 - a0) * i / steps)),
             round(cy + ry * math.sin(a0 + (a1 - a0) * i / steps))) for i in range(steps + 1)]


TOP, HALL_TOP, HALL_BOTTOM, SPLIT = 305, 790, 1120, 755    # SPLIT: the wall between the purple area and Green
HALL_RIGHT = 1455                                           # wall between the Main Hall and the Green Section

# Zones. Every section holds 10 people (prototype figure).
ZONES = [
    {"id": "A", "name": "Main Hall", "colour": "#1EA7E1",
     "description": "One open, flat hall: the entrance at the bottom middle, and the open area at the top right. "
                    "Every section's door opens into it.",
     "label": (1000, 1050), "poly": [(530, HALL_TOP), (1250, HALL_TOP), (1250, TOP), (RIGHT_END[0], TOP),
              *arc(RIGHT_END, TOP + 1, SPLIT, +1)[1:], (HALL_RIGHT, SPLIT), (HALL_RIGHT, HALL_BOTTOM),
              (530, HALL_BOTTOM)]},
    {"id": "B", "name": "Tinkering Zone", "colour": "#E53935", "description": "Workshop space. Door into the Main Hall.",
     "poly": [(495, 1285), *arc(LEFT_END, 1284, 356, -1, 20)[1:-1], (495, 355)]},
    {"id": "C", "name": "Pink Room", "colour": "#EC407A", "description": "Enclosed room. Door into the Main Hall.",
     "poly": [(512, 345), (690, 345), (690, 760), (512, 760)]},
    {"id": "D", "name": "Yellow Hall 1", "colour": "#FBC02D", "description": "Left hall. Door into the Main Hall.",
     "poly": [(705, 415), (970, 415), (970, 775), (705, 775)]},
    {"id": "E", "name": "Yellow Hall 2", "colour": "#F9A825", "description": "Right hall. Door into the Main Hall.",
     "poly": [(982, 415), (1245, 415), (1245, 775), (982, 775)]},
    {"id": "G", "name": "Green Section", "colour": "#43A047",
     "description": "Bottom-right section. Its door opens into the open area of the Main Hall.",
     "poly": [(HALL_RIGHT + 8, SPLIT + 3), *arc(RIGHT_END, SPLIT + 3, 1294, +1)[:-1], (RIGHT_END[0], 1294),
              (HALL_RIGHT + 8, 1294)]},
]
CAPACITY = 10

# Walkway points: E = entrance, H* = Main Hall (a flat open floor, so routes can cross it), D* = doors,
# R* = inside a section
NODES = {
    "E01": (1000, 1110, "Entrance"),
    "HC": (1000, 950, "Main Hall, centre"),
    "HL": (660, 960, "Main Hall, left side"), "HR": (1340, 960, "Main Hall, right side"),
    "HBL": (700, 835, "Main Hall, back left"), "HBR": (1300, 835, "Main Hall, back right"),
    "HP1": (1350, 720, "Main Hall, open area (bottom)"), "HP2": (1520, 540, "Main Hall, open area"),
    "HP3": (1600, 700, "Main Hall, by the Green Section door"),
    "DB": (515, 960, "Tinkering Zone door"), "DC": (600, 785, "Pink Room door"),
    "DD": (745, 785, "Yellow Hall 1 door"), "DE": (1220, 785, "Yellow Hall 2 door"),
    "DG": (1600, SPLIT + 2, "Green Section door"),
    "RB": (320, 900, "Tinkering Zone"), "RC": (600, 560, "Pink Room"), "RD": (840, 600, "Yellow Hall 1"),
    "RE": (1110, 600, "Yellow Hall 2"), "RG": (1640, 1000, "Green Section"),
}
EDGES = [
    ("E01", "HC"), ("E01", "HL"), ("E01", "HR"), ("HC", "HL"), ("HC", "HR"), ("HC", "HBL"), ("HC", "HBR"),
    ("HL", "HBL"), ("HR", "HBR"), ("HBR", "HP1"), ("HR", "HP1"), ("HP1", "HP2"), ("HP1", "HP3"), ("HP2", "HP3"),
    ("HL", "DB"), ("DB", "RB"), ("HBL", "DC"), ("DC", "RC"), ("HBL", "DD"), ("DD", "RD"),
    ("HBR", "DE"), ("DE", "RE"), ("HP3", "DG"), ("DG", "RG"),
]
# Pins the map to the earth (from Google Maps, 2026-11-28): walkway point -> latitude, longitude.
# With these the phone's GPS reading becomes a spot on the map. 3 or more points; more make it steadier.
GEO = [("DB", 26.868049194600637, 75.81825116248729),
       ("HC", 26.867942775894953, 75.81823302937642),
       ("DG", 26.867835505738267, 75.81831128806539)]
GATES = [{"id": "G1", "name": "Entrance", "xy": (1000, 1110), "node": "E01"}]
SCANNERS = [{"id": "SC1", "gate_id": "G1", "label": "Entrance (phone)"}]

# Temporary markers, one per section, so each shows on the map. Rename or move them once we know what's there.
STOPS = [
    {"id": "M01", "zone": "A", "title": "Main Hall", "xy": (1000, 950), "node": "HC", "photo": (530, 290, 1870, 1130)},
    {"id": "M02", "zone": "B", "title": "Tinkering Zone", "xy": (320, 900), "node": "RB", "photo": (140, 350, 500, 1290)},
    {"id": "M03", "zone": "C", "title": "Pink Room", "xy": (600, 560), "node": "RC", "photo": (510, 335, 695, 760)},
    {"id": "M04", "zone": "D", "title": "Yellow Hall 1", "xy": (840, 600), "node": "RD", "photo": (700, 410, 980, 795)},
    {"id": "M05", "zone": "E", "title": "Yellow Hall 2", "xy": (1110, 600), "node": "RE", "photo": (975, 395, 1255, 775)},
    {"id": "M06", "zone": "G", "title": "Green Section", "xy": (1640, 1000), "node": "RG", "photo": (1410, 740, 1830, 1305)},
]
WORDS = {
    "place": "the floor", "inside": "On the floor", "inside_heading": "On the floor",
    "poi": "point", "pois": "Points", "map_tile": "Find rooms and halls",
    "at_gate": "Show this at the entrance", "rush": "Event rush",
    "welcome_line": "Your pass, map and live crowd levels for the office floor.",
}


def north_deg():
    """Which way north points on the photo, in degrees clockwise from straight up (from the GEO pins)."""
    lat0 = sum(g[1] for g in GEO) / len(GEO)
    k = math.cos(math.radians(lat0))
    # fit photo pixels = a * east + b * north + c, separately for x and y (least squares on the pins)
    rows = [((g[2] - GEO[0][2]) * k * 111195, (g[1] - GEO[0][1]) * 111195, 1.0) for g in GEO]
    xs = [NODES[g[0]][0] for g in GEO]
    ys = [NODES[g[0]][1] for g in GEO]

    def fit(vals):
        A = [[sum(r[i] * r[j] for r in rows) for j in range(3)] for i in range(3)]
        b = [sum(r[i] * v for r, v in zip(rows, vals)) for i in range(3)]
        m = [A[i] + [b[i]] for i in range(3)]
        for c in range(3):
            piv = max(range(c, 3), key=lambda r: abs(m[r][c]))
            m[c], m[piv] = m[piv], m[c]
            for r in range(3):
                if r != c:
                    f = m[r][c] / m[c][c]
                    m[r] = [x - f * y for x, y in zip(m[r], m[c])]
        return [m[i][3] / m[i][i] for i in range(3)]

    nx, ny = fit(xs)[1], fit(ys)[1]          # how the photo moves per metre north
    return round(math.degrees(math.atan2(nx, -ny)) % 360, 1)


def main():
    photo = Image.open(HERE / "floor_photo.jpg").convert("RGB")
    cw, ch = CROP[2] - CROP[0], CROP[3] - CROP[1]

    def n(x, y):
        return [round((x - CROP[0]) / cw, 4), round((y - CROP[1]) / ch, 4)]

    photo.crop(CROP).save(LIVE / "web/shared/map/office_floor.jpg", quality=86, optimize=True)
    pdir = LIVE / "web/shared/images/office"
    pdir.mkdir(parents=True, exist_ok=True)
    monuments = []
    for s in STOPS:
        p = photo.crop(s["photo"])
        p.thumbnail((900, 900))
        name = f"{s['id']}.jpg"
        p.save(pdir / name, quality=86, optimize=True)
        zone = next(z for z in ZONES if z["id"] == s["zone"])
        monuments.append({"id": s["id"], "zone_id": s["zone"], "title": s["title"], "x": n(*s["xy"])[0],
                          "y": n(*s["xy"])[1], "summary": "Temporary marker: " + zone["description"],
                          "story": f"This is a placeholder for the {s['title']}. Tell us what happens here and it "
                                   "will appear in this space.",
                          "image": f"/static/shared/images/office/{name}", "node": s["node"]})
    ids = [z["id"] for z in ZONES]
    total = CAPACITY * len(ZONES)
    even = {i: round(1 / len(ids), 3) for i in ids}
    site = {
        "site": {
            "id": "office", "name": "Office Floor",
            "note": "Prototype on the office floor (top view of the floor model). Six sections of 10 people; "
                    "one entrance. Zone names and markers are temporary.",
            "wifi_name": "Office Wi-Fi", "opening_hours": "09:30-18:30", "site_capacity": total,
            "crowd_levels": {"amber_from_pct": 60, "red_from_pct": 80},
            "features": {"explore": False, "ar": False},
            "words": WORDS,
            "map": {"image": "/static/shared/map/office_floor.jpg", "width": cw, "height": ch,
                    "coords": "normalised: x 0 (left) to 1 (right), y 0 (top) to 1 (bottom)", "placeholder": False,
                    "geo": {"points": [{"name": NODES[k][2], "x": n(*NODES[k][:2])[0], "y": n(*NODES[k][:2])[1],
                                        "lat": la, "lon": lo} for k, la, lo in GEO]},
                    "north_deg": north_deg()},
        },
        "zones": [{"id": z["id"], "name": z["name"], "capacity": CAPACITY, "description": z["description"],
                   "polygon": [n(*p) for p in z["poly"]],
                   **({"label": n(*z["label"])} if "label" in z else {})} for z in ZONES],
        "gates": [{"id": g["id"], "name": g["name"], "directions": ["entry", "exit"], "x": n(*g["xy"])[0],
                   "y": n(*g["xy"])[1], "node": g["node"]} for g in GATES],
        "scanners": SCANNERS,
        "monuments": monuments,
        "places": [],
        # small numbers: the whole floor holds 70 people
        "simulation": {
            "entry_scanners": ["SC1"], "exit_choices": [["SC1", 1.0]], "offline_scanner": "SC1",
            "warm_share": even, "move_by_capacity": True,
            "scenarios": {
                "normal": {"rate": 0.12, "first": {"A": 0.4, **{i: 0.1 for i in ids if i != "A"}},
                           "visits": [2, 4], "dwell": {i: [40, 100] for i in ids},
                           "groups": {"every": [60, 120], "size": [3, 6], "first": even}},
                "festival_rush": {"rate": 0.45, "first": {"A": 0.25, "D": 0.6, **{i: 0.03 for i in ids if i not in "AD"}},
                                  "visits": [1, 2], "dwell": {i: ([120, 180] if i == "D" else [40, 80]) for i in ids},
                                  "groups": {"every": [40, 70], "size": [4, 8], "first": {"D": 1.0}},
                                  "hold": {"zone": "D", "band": [86, 96]}},
            },
        },
        "paths": {"metres_per_map_width": METRES_ACROSS,
                  "nodes": {k: {"x": n(x, y)[0], "y": n(x, y)[1], "name": nm} for k, (x, y, nm) in NODES.items()},
                  "edges": [list(e) for e in EDGES]},
    }
    (LIVE / "data/office.json").write_text(json.dumps(site, indent=1, ensure_ascii=False) + "\n", encoding="utf-8")
    check_image()
    print(f"wrote data/office.json: {len(ZONES)} zones x {CAPACITY} = {total} people, {len(NODES)} walkway points")


def check_image():
    """The floor photo with a grid, zones, doors, walkways and IDs, for adding points by their x, y."""
    im = Image.open(HERE / "floor_photo.jpg").convert("RGB")
    d = ImageDraw.Draw(im, "RGBA")
    try:
        f, fb = ImageFont.truetype("arialbd.ttf", 20), ImageFont.truetype("arialbd.ttf", 26)
    except OSError:
        f = fb = ImageFont.load_default()
    for x in range(0, 2001, 100):
        d.line([(x, 0), (x, 1500)], fill=(255, 255, 255, 60), width=1)
        d.text((x + 3, 3), str(x), fill=(255, 255, 255), font=f)
    for y in range(0, 1501, 100):
        d.line([(0, y), (2000, y)], fill=(255, 255, 255, 60), width=1)
        d.text((3, y + 3), str(y), fill=(255, 255, 255), font=f)
    for z in ZONES:
        d.polygon(z["poly"], fill=z["colour"] + "40")
        d.line(z["poly"] + [z["poly"][0]], fill=z["colour"], width=6, joint="curve")
        cx, cy = next(s["xy"] for s in STOPS if s["zone"] == z["id"])
        d.text((cx - 60, cy - 60), f"{z['id']} {z['name']}", fill=(0, 0, 0), font=fb, stroke_width=3,
               stroke_fill=(255, 255, 255))
    for a, b in EDGES:
        d.line([NODES[a][:2], NODES[b][:2]], fill=(255, 140, 0), width=5)
    for k, (x, y, _) in NODES.items():
        col = (0, 200, 255) if k.startswith("D") else (255, 140, 0)
        d.ellipse([x - 9, y - 9, x + 9, y + 9], fill=col, outline=(0, 0, 0), width=2)
        d.text((x + 11, y - 12), k, fill=(0, 0, 0), font=f, stroke_width=3, stroke_fill=(255, 255, 255))
    for g in GATES:
        x, y = g["xy"]
        d.rectangle([x - 40, y - 14, x + 40, y + 14], outline=(0, 90, 255), width=6)
        d.text((x - 50, y + 18), "ENTRANCE", fill=(0, 60, 200), font=fb, stroke_width=3, stroke_fill=(255, 255, 255))
    for s in STOPS:
        x, y = s["xy"]
        d.ellipse([x - 16, y - 16, x + 16, y + 16], fill=(20, 33, 61), outline=(255, 255, 255), width=3)
        d.text((x - 9, y - 11), s["id"][-1], fill=(255, 255, 255), font=f)
    im.save(HERE / "office_layout_check.jpg", quality=88)


if __name__ == "__main__":
    main()
