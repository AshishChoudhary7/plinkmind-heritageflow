"""Put the office site on its real floor plan, measured by the scans of 26 and 28 December 2026.

Changes data/office.json (areas, doors, walkways, markers, the AR wall) and draws web/shared/map/office_plan.jpg. Everything else in
the site file stays as it is. It replaces the photo of the floor model that make_office_site.py worked from.

All positions are metres on the plan: u to the right, v down, in the scan turned by TURN so that the hall lies flat. The plan's top
left corner is at ORIGIN. The camera map data/look/office/main/map.npz is in the same metres, so a spot here is a spot there.

    .venv\\Scripts\\python site_sources\\office\\make_office_plan.py
"""
import json
import math
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter

HERE = Path(__file__).resolve().parent
LIVE = HERE.parents[1]
TURN = 64.0                                   # degrees between the scan and the plan
ORIGIN, WIDE, HIGH = (-36.3, -5.1), 43.0, 23.4
PX = 1840                                     # width of the picture

LAB = [(-27.8, -2.7), (-30, -1.95), (-32, -.75), (-33.8, .95), (-34.6, 2.3), (-34.7, 4), (-34.7, 10.2), (-33.8, 11.4), (-32.2, 13.9), (-30.5, 15.2), (-28.9, 15.9), (-27.8, 16)]
ZONES = {
    "A": ("Main Hall", "The open hall between the Tinkering Lab and the open office, with the lifts in the middle. Every section's door opens into it.",
          [(-27.55, 5.15), (-7.75, 5.15), (-7.75, -3.15), (-2.1, -3.15), (-2.1, -2.6), (0, -2.1), (2, -1), (3.6, .5), (4.75, 2.2), (4.95, 4.2), (4, 5), (4, 8.3), (4.9, 8.4), (4.6, 10.45), (-6.5, 10.45), (-6.5, 12.4), (-8.35, 12.4), (-8.35, 10.45), (-27.55, 10.45)], (-17.5, 7.9)),
    "B": ("Tinkering Lab", "Robots, 3D printers and VR headsets, behind the glass door at the end of the hall.", LAB, None),
    "C": ("Pink Room", "The glass room beside the Tinkering Lab.", [(-27.2, 2.1), (-21.95, 2.1), (-21.95, 5), (-27.2, 5)], None),
    "D": ("Gyan Zone", "The room behind the long wall, by the glass room.", [(-21.75, -3.15), (-14.85, -3.15), (-14.85, 4.95), (-21.75, 4.95)], None),
    "E": ("Yellow Hall 2", "The room behind the long wall, across from the washroom.", [(-14.65, -3.15), (-7.95, -3.15), (-7.95, 4.95), (-14.65, 4.95)], None),
    "G": ("Green Section", "Behind the green glass, beyond the meeting pod.", [(-3.7, 10.7), (4.7, 10.7), (4, 12.4), (2.9, 13.9), (1.3, 15.1), (-.5, 15.8), (-2.4, 16.1), (-3.7, 16.1)], None),
}
NODES = {                                     # walked in the scans, except the insides of the Gyan Zone, Yellow Hall 2, Pink Room and Green Section
    "E01": (-14.8, 9.35, "Entrance"), "HC": (-14.8, 7.9, "Main Hall, centre"),
    "H1": (-24.5, 8.95, "Main Hall, Tinkering Lab end"), "H2": (-21.9, 8.7, "Main Hall, by the glass room"), "H3": (-19.8, 9.45, "Main Hall, by the fire exit"),
    "H4": (-11.6, 9.3, "Main Hall, by the lifts"), "H5": (-9.2, 8.6, "Main Hall, by the washroom"), "H6": (-6.8, 8.45, "Main Hall, by the white cupboard"), "H7": (-4.7, 8.75, "meeting pod corner"),
    "U1": (-21.6, 6.7, "long counter"), "U2": (-15.1, 6.5, "middle of the long counter"), "U4": (-9.4, 6.5, "end of the long counter"),
    "DB": (-27.68, 8.85, "Tinkering Lab door"), "L1": (-29.5, 8.9, "Tinkering Lab, by the door"), "RB": (-29.9, 6.1, "Tinkering Lab"),
    "DC": (-22.6, 5.08, "Pink Room door"), "RC": (-22.8, 3.8, "Pink Room"),
    "DD": (-20.5, 5.05, "Gyan Zone door"), "RD": (-20.4, 3.2, "Gyan Zone"),
    "DE": (-9.4, 5.05, "Yellow Hall 2 door"), "RE": (-9.6, 3.2, "Yellow Hall 2"),
    "K1": (-3.8, 7, "Main Hall, by the Computer Room"), "DK": (-3.6, 4.85, "Computer Room door"), "RK": (-3.25, 2.9, "Computer Room"),
    "O1": (-2.4, 6.15, "panelled wall"), "O2": (-.6, 5.6, "open office, near side"), "O3": (1.3, 5.3, "open office, middle"), "RO": (2.4, 2.6, "Open Office"),
    "RP": (-2.1, 7.15, "Meeting Pod"),
    "S1": (-3.7, 9.6, "corridor behind the meeting pod"), "S2": (-1.2, 9.8, "corridor, middle"), "S3": (.9, 9.35, "corridor, green glass"), "DG": (2.4, 10.57, "Green Section door"), "RG": (2.3, 12.4, "Green Section"),
    "W1": (-7.4, 9.7, "washroom corner"), "RW": (-7.35, 11.2, "Washroom"),
}
EDGES = """E01 HC, E01 H3, E01 H4, HC U2, HC H4, H1 H2, H2 H3, H4 H5, H5 H6, H6 H7, U1 U2, U1 H2, U2 U4, U4 H5, DB H1, DB L1, L1 RB, U1 DC, DC RC, U1 DD, DD RD, U4 DE, DE RE,
 H7 K1, K1 DK, DK RK, K1 O1, O1 O2, O2 O3, O3 RO, O1 RP, H7 S1, S1 S2, S2 S3, S3 DG, DG RG, H5 W1, H6 W1, W1 RW"""
MARKERS = {"M01": ("Main Hall", "HC"), "M02": ("Tinkering Lab", "RB"), "M03": ("Pink Room", "RC"), "M04": ("Gyan Zone", "RD"), "M05": ("Yellow Hall 2", "RE"), "M06": ("Green Section", "RG")}
PINS = {"M01": (-19.3, 8.9), "M02": (-31.2, 6), "M03": (-24.8, 3.7), "M04": (-18.3, .8), "M05": (-11.3, .8), "M06": (.3, 13)}          # where each name stands on the map: apart from each other
PLACE_PINS = {"computer-room": (-5.1, .7), "open-office": (1.7, 1.2), "meeting-pod": (-2.1, 7.7), "washroom": (-7.4, 11.4)}
PLACES = [("computer-room", "Computer Room", "facilities", "RK", "Desks with PCs."), ("open-office", "Open Office", "facilities", "RO", "Desks by the curved windows."),
          ("meeting-pod", "Meeting Pod", "facilities", "RP", "The blue pod with a round table."), ("washroom", "Washroom", "facilities", "RW", "Off the hall, past the lifts.")]
HINDI = {"Tinkering Lab": "टिंकरिंग लैब", "Gyan Zone": "ज्ञान ज़ोन", "Computer Room": "कंप्यूटर कक्ष", "Open Office": "खुला ऑफ़िस", "Meeting Pod": "मीटिंग पॉड", "Washroom": "शौचालय"}
# where the AR wall stands, in the metres of the scan (see docs/CAMERA_GUIDE.md)
WALL = {"o": (-6.2434, .883), "a0": -.5188, "a1": 1.9247, "behind": [(-5.48, .42, -5.05, .5), (-5.05, .5, -1.0, -1.7), (-5.48, .42, -6.0, -.5)]}

# drawn on the plan: walls (thick lines) and furniture (boxes)
WALLS = [[*LAB, (-27.7, 16), (-27.7, 9.5)], [(-27.7, 8.2), (-27.7, -2.7)], [(-27.2, 5.05), (-27.2, 2.1), (-21.9, 2.1), (-21.9, 5.05)], [(-27.7, 10.45), (-26.9, 10.45), (-26.9, 12.1), (-24.2, 12.1), (-24.2, 10.45), (-23.1, 10.45)],
         [(-23.8, 12.1), (-23.8, 13.8), (-21.9, 13.8), (-21.9, 10.45), (-21.2, 10.45), (-21.2, 12.6), (-19.8, 12.6), (-19.8, 10.45), (-10, 10.45), (-10, 12.4), (-6.5, 12.4), (-6.5, 10.45), (1.8, 10.45)], [(-8.4, 10.45), (-8.4, 12.4)], [(3, 10.45), (4.6, 10.45), (4.95, 8.35), (4.05, 8.35), (4.05, 5.1), (3, 5.1), (3, 4.2), (5, 4.2), (4.8, 2.2), (3.6, .5), (2, -1), (0, -2.1), (-2.1, -2.6), (-2.1, 5.05), (-3, 5.05)],
         [(-22, 5.05), (-21.1, 5.05)], [(-19.9, 5.05), (-10, 5.05)], [(-8.8, 5.05), (-4.2, 5.05)], [(-21.85, 5.05), (-21.85, -3.15), (-7.8, -3.15), (-7.8, 5.05)], [(-14.75, -3.15), (-14.75, 5.05)], [(-7.7, -3.15), (-2.5, -3.15), (-2.5, 4.6)],
         [(-3.75, 10.6), (-3.75, 16.1), (-2.4, 16.1), (-.5, 15.8), (1.3, 15.1), (2.9, 13.9), (4, 12.4), (4.7, 10.45)]]
GLASS = [[(-27.7, 9.5), (-27.7, 8.2)], [(-27.2, 5.05), (-23.1, 5.05)], [(1, 10.45), (1.8, 10.45)]]
POD = [[(-3.6, 8), (-2.75, 6.75)], [(-1.5, 6.75), (-.7, 7.9)], [(-2.85, 9.2), (-1.4, 9.2)]]
POD_BLOCKS = [[(-3.65, 7.95), (-3.2, 8.15), (-2.48, 6.85), (-2.92, 6.58)], [(-1.48, 6.72), (-1.2, 6.58), (-.55, 7.8), (-.85, 8)], [(-2.92, 8.68), (-1.35, 8.68), (-1.35, 9.33), (-2.92, 9.33)]]
BOXES = [(-19.9, 5.25, -11.7, 5.9), (-21, 7.4, -15.8, 8.75), (-13.4, 7.4, -10, 8.75), (-26.2, 5.7, -23.4, 7), (-33.2, 5.2, -32.1, 9.8), (-28.5, 4.4, -27.95, 6.6), (-28.3, 10.6, -27.9, 15.4), (-32.4, .8, -30, 2.9), (-33.2, 11.1, -31, 12.6),
         (-7.5, 5.35, -6.9, 6), (-6.6, 5.6, -5.4, 8), (-7.6, -.9, -3.8, .8), (-6.4, 2.4, -3.8, 3.6), (-1.2, 6.2, 0, 6.8), (.2, 6.2, 3, 7.4), (-.4, .6, 1.8, 3.6), (4, 2.2, 4.7, 4), (-4.7, 9.95, -3.6, 10.35)]
LIFTS = [(-16.4, 10.5, -15.3, 11.6), (-14.4, 10.5, -13.3, 11.6)]


def share(u, v):
    return [round((u - ORIGIN[0]) / WIDE, 4), round((v - ORIGIN[1]) / HIGH, 4)]


def turned(x, z):
    """scan metres -> plan metres"""
    c, s = math.cos(math.radians(TURN)), math.sin(math.radians(TURN))
    return x * c + z * s, -x * s + z * c


def draw(path):
    k = 3 * PX / WIDE
    im = Image.new("RGB", (3 * PX, round(HIGH * k)), "#dfe5ec")
    d = ImageDraw.Draw(im)
    p = lambda pts: [((u - ORIGIN[0]) * k, (v - ORIGIN[1]) * k) for u, v in pts]
    line = lambda pts, colour, wide: (d.line(p(pts), fill=colour, width=round(wide * k), joint="curve"), [d.ellipse([x - wide * k / 2, y - wide * k / 2, x + wide * k / 2, y + wide * k / 2], fill=colour) for x, y in p(pts)])
    nooks = [[(-26.9, 10.4), (-24.2, 10.4), (-24.2, 12.1), (-26.9, 12.1)], [(-23.8, 10.4), (-21.9, 10.4), (-21.9, 13.8), (-23.8, 13.8)], [(-21.2, 10.4), (-19.8, 10.4), (-19.8, 12.6), (-21.2, 12.6)], [(-10, 10.4), (-6.5, 10.4), (-6.5, 12.4), (-10, 12.4)]]
    for q in [z[2] for z in ZONES.values()] + nooks:
        d.polygon(p(q), fill="#fbfcfd")
    for a, b, c, e in BOXES:
        (x0, y0), (x1, y1) = p([(a, b), (c, e)])
        d.rounded_rectangle([x0, y0, x1, y1], radius=.12 * k, fill="#d3dbe6")
    for a, b, c, e in LIFTS:
        (x0, y0), (x1, y1) = p([(a, b), (c, e)])
        d.rectangle([x0, y0, x1, y1], fill="#b9c4d3")
        d.line([x0, y0, x1, y1], fill="#8492a8", width=round(.05 * k))
        d.line([x0, y1, x1, y0], fill="#8492a8", width=round(.05 * k))
    for w in WALLS:
        line(w, "#33415a", .2)
    for w in GLASS:
        line(w, "#7fc4c9", .12)
    for w in POD:
        line(w, "#5f93ad", .34)
    im.resize((PX, round(HIGH * PX / WIDE)), Image.LANCZOS).filter(ImageFilter.UnsharpMask(1, 40)).save(path, quality=90, optimize=True)
    return round(HIGH * PX / WIDE)


def main():
    f = LIVE / "data/office.json"
    site = json.loads(f.read_text(encoding="utf-8"))
    high = draw(LIVE / "web/shared/map/office_plan.jpg")
    s = site["site"]
    s["note"] = "The BTH office floor, on the plan measured by the scans of December 2026. Six sections of 10 people; one entrance, at the lifts."
    s["map"].update(image="/static/shared/map/office_plan.jpg", width=PX, height=high, plain=True)
    at = {k: share(u, v) for k, (u, v, _) in NODES.items()}
    for g, node, name in zip(s["map"]["geo"]["points"], ("DB", "HC", "DG"), ("Tinkering Lab door", "Main Hall, centre", "Green Section door")):
        g.update(name=name, x=at[node][0], y=at[node][1])
    s["translations"]["hi"].update(HINDI)
    s["words"].update(poi="room", pois="Rooms")
    s["ar_view"]["text"] = "Hold up your phone. It rises from the floor in the real room."
    o = turned(*WALL["o"])
    s["ar_wall"].update(note="The curved wall of the digital reconstruction, in metres on the plan (site_sources/office/make_office_plan.py).", map="main", zone="A", o=[round(o[0] - ORIGIN[0], 4), round(o[1] - ORIGIN[1], 4)],
                        a0=round(WALL["a0"] - math.radians(TURN), 4), a1=round(WALL["a1"] - math.radians(TURN), 4),
                        behind=[[round(v - ORIGIN[i % 2], 3) for i, v in enumerate((*turned(a, b), *turned(c, e)))] for a, b, c, e in WALL["behind"]]
                        + [[round(v - ORIGIN[i % 2], 3) for i, v in enumerate((*a, *b))] for q in POD_BLOCKS for a, b in zip(q, q[1:] + q[:1])])          # what hides the new wall: the real walls and the pod
    s["ar_wall"].setdefault("start", "both")
    for z in site["zones"]:
        name, text, poly, label = ZONES[z["id"]]
        z.update(name=name, description=text, polygon=[share(*q) for q in poly])
        z.pop("label", None)
        if label:
            z["label"] = share(*label)
    for m in site["monuments"]:
        name, node = MARKERS[m["id"]]
        m.update(title=name, node=node, x=share(*PINS[m["id"]])[0], y=share(*PINS[m["id"]])[1], summary=ZONES[m["zone_id"]][1], story=f"{name} is one of the six sections of the floor.")
    g = site["gates"][0]
    g["x"], g["y"] = share(-14.8, 10)
    site["places"] = [{"id": i, "name": n, "category": c, "inside_site": True, "description": t, "location": "On the floor", "x": share(*PLACE_PINS[i])[0], "y": share(*PLACE_PINS[i])[1], "node": k, "last_updated": "2026-12-28"} for i, n, c, k, t in PLACES]
    site["paths"] = {"metres_per_map_width": WIDE, "nodes": {k: {"x": at[k][0], "y": at[k][1], "name": NODES[k][2]} for k in NODES}, "edges": [e.split() for e in EDGES.replace("\n", " ").split(",")]}
    f.write_text(json.dumps(site, indent=1, ensure_ascii=False) + "\n", encoding="utf-8")
    print(f"wrote data/office.json: {len(NODES)} walkway points, plan {PX} x {high}")


if __name__ == "__main__":
    main()
