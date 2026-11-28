"""Build the "Office Floor" prototype site from the top-view photo of the floor model.

Inputs (this folder): floor_photo.jpg (clean) and floor_marked.jpg (zones in colour), both 2000 x 1500 px.
Writes, inside the live project:
  data/office.json                     zones, entrance, doors, walkways, temporary markers (normalised 0-1 coords)
  web/shared/map/office_floor.jpg      the map (photo, cropped to the model)
  web/shared/images/office/*.jpg       one picture per marker, cut from the photo
and, next to this script, office_layout_check.jpg: the marked photo with our zones, doors, walkways, marker IDs and a
100-px grid. To add a point or path, read its x, y off that grid and add it to NODES / EDGES / STOPS below.

All positions are pixels on the 2000 x 1500 photo.  Run:  .venv\\Scripts\\python site_sources\\office\\make_office_site.py
"""
import json
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

HERE = Path(__file__).resolve().parent
LIVE = HERE.parents[1]
CROP = (70, 270, 1910, 1360)                  # the model plus a little margin
METRES_ACROSS = 45                            # rough real width of the floor; only used for walking distances

# Zones, in the colours of the marked photo. Every section holds 10 people (prototype figure).
ZONES = [
    {"id": "A", "name": "Main Hall", "colour": "#1EA7E1", "door_note": "entrance at the bottom middle",
     "description": "The hall you enter. Doors from here lead to every section except the green one.",
     "poly": [(530, 800), (795, 795), (795, 1120), (1190, 1110), (1190, 785), (1400, 780), (1440, 1095),
              (1290, 1095), (1290, 1120), (535, 1130)]},
    {"id": "B", "name": "Tinkering Zone", "colour": "#E53935", "description": "Workshop space. Door into the Main Hall.",
     "poly": [(488, 358), (492, 1285), (440, 1275), (310, 1190), (215, 1060), (160, 900), (145, 780), (170, 640),
              (230, 520), (330, 420), (430, 365)]},
    {"id": "C", "name": "Pink Room", "colour": "#F48FB1", "description": "Enclosed room. Door into the Main Hall.",
     "poly": [(515, 360), (660, 340), (690, 740), (525, 755)]},
    {"id": "D", "name": "Yellow Hall 1", "colour": "#FDD835", "description": "Left hall. Door into the Main Hall.",
     "poly": [(705, 420), (945, 420), (975, 770), (710, 790)]},
    {"id": "E", "name": "Yellow Hall 2", "colour": "#FBC02D", "description": "Right hall. Door into the Main Hall.",
     "poly": [(982, 420), (1200, 402), (1250, 755), (1000, 770)]},
    {"id": "F", "name": "Purple Section", "colour": "#9C27B0",
     "description": "Top-right section. Its door to the Main Hall is a guess; the Green Section opens into it.",
     "poly": [(1237, 305), (1350, 295), (1480, 320), (1620, 400), (1760, 530), (1860, 700), (1840, 712),
              (1265, 745)]},
    {"id": "G", "name": "Green Section", "colour": "#43A047", "description": "Bottom-right section. Door into the Purple Section.",
     "poly": [(1415, 770), (1650, 745), (1825, 750), (1810, 1000), (1740, 1130), (1630, 1235), (1495, 1300),
              (1445, 780)]},
]
CAPACITY = 10

# Walkway junctions: E = entrance, H* = Main Hall, D* = doors, R* = inside a section
NODES = {
    "E01": (1000, 1125, "Entrance"),
    "H1": (680, 1085, "Main Hall, front left"), "H2": (1310, 1080, "Main Hall, front right"),
    "H3": (660, 960, "Main Hall, left side"), "H4": (1310, 950, "Main Hall, right side"),
    "H5": (680, 835, "Main Hall, back left"), "H6": (1290, 830, "Main Hall, back right"),
    "DB": (515, 960, "Tinkering Zone door"), "DC": (600, 785, "Pink Room door"),
    "DD": (745, 788, "Yellow Hall 1 door"), "DE": (1220, 782, "Yellow Hall 2 door"),
    "DF": (1330, 760, "Purple Section door (guess)"), "DG": (1600, 742, "Green Section door"),
    "RB": (320, 900, "Tinkering Zone"), "RC": (600, 560, "Pink Room"), "RD": (840, 600, "Yellow Hall 1"),
    "RE": (1110, 600, "Yellow Hall 2"), "RF": (1540, 560, "Purple Section"), "RG": (1640, 1000, "Green Section"),
}
EDGES = [
    ("E01", "H1"), ("E01", "H2"), ("H1", "H3"), ("H3", "H5"), ("H2", "H4"), ("H4", "H6"),
    ("H3", "DB"), ("DB", "RB"), ("H5", "DC"), ("DC", "RC"), ("H5", "DD"), ("DD", "RD"),
    ("H6", "DE"), ("DE", "RE"), ("H6", "DF"), ("DF", "RF"), ("RF", "DG"), ("DG", "RG"),
]
GATES = [{"id": "G1", "name": "Entrance", "xy": (1000, 1125), "node": "E01"}]
SCANNERS = [{"id": "SC1", "gate_id": "G1", "label": "Entrance (phone)"}]

# Temporary markers, one per section, so each shows on the map. Rename or move them once we know what's there.
STOPS = [
    {"id": "M01", "zone": "A", "title": "Main Hall", "xy": (660, 1000), "node": "H3", "photo": (530, 790, 1440, 1130)},
    {"id": "M02", "zone": "B", "title": "Tinkering Zone", "xy": (320, 900), "node": "RB", "photo": (140, 350, 500, 1290)},
    {"id": "M03", "zone": "C", "title": "Pink Room", "xy": (600, 560), "node": "RC", "photo": (510, 335, 695, 760)},
    {"id": "M04", "zone": "D", "title": "Yellow Hall 1", "xy": (840, 600), "node": "RD", "photo": (700, 410, 980, 795)},
    {"id": "M05", "zone": "E", "title": "Yellow Hall 2", "xy": (1110, 600), "node": "RE", "photo": (975, 395, 1255, 775)},
    {"id": "M06", "zone": "F", "title": "Purple Section", "xy": (1540, 560), "node": "RF", "photo": (1230, 290, 1865, 750)},
    {"id": "M07", "zone": "G", "title": "Green Section", "xy": (1640, 1000), "node": "RG", "photo": (1410, 740, 1830, 1305)},
]
WORDS = {
    "place": "the floor", "inside": "On the floor", "inside_heading": "On the floor",
    "poi": "point", "pois": "Points", "map_tile": "Find rooms and halls",
    "at_gate": "Show this at the entrance", "rush": "Event rush",
    "welcome_line": "Your pass, map and live crowd levels for the office floor.",
}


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
            "note": "Prototype on the office floor (top view of the floor model). Seven sections of 10 people; "
                    "one entrance. Zone names and markers are temporary.",
            "wifi_name": "Office Wi-Fi", "opening_hours": "09:30-18:30", "site_capacity": total,
            "crowd_levels": {"amber_from_pct": 60, "red_from_pct": 80},
            "features": {"explore": False, "ar": False},
            "words": WORDS,
            "map": {"image": "/static/shared/map/office_floor.jpg", "width": cw, "height": ch,
                    "coords": "normalised: x 0 (left) to 1 (right), y 0 (top) to 1 (bottom)", "placeholder": False},
        },
        "zones": [{"id": z["id"], "name": z["name"], "capacity": CAPACITY, "description": z["description"],
                   "polygon": [n(*p) for p in z["poly"]]} for z in ZONES],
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
    """The marked photo with a grid, zones, doors, walkways and IDs, for adding points by their x, y."""
    im = Image.open(HERE / "floor_marked.jpg").convert("RGB")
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
        d.polygon(z["poly"], fill=z["colour"] + "33", outline=z["colour"])
        cx = sum(p[0] for p in z["poly"]) / len(z["poly"])
        cy = sum(p[1] for p in z["poly"]) / len(z["poly"])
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
