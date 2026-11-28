"""Grid image of the Campus Live (RIC) map, for picking spots to pin to GPS or to add points and paths.

    .venv\\Scripts\\python site_sources\\campus\\make_campus_grid.py

Writes campus_layout_check.jpg next to this script: the aerial map with a 100-px grid (numbers on the edges),
the zones, walkways, walkway point IDs, gates and markers, all taken from data/campus.json.
"""
import json
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

HERE = Path(__file__).resolve().parent
LIVE = HERE.parents[1]
ZONE_COLOURS = {"A": "#1EA7E1", "B": "#E53935", "C": "#43A047"}


def main():
    site = json.loads((LIVE / "data/campus.json").read_text(encoding="utf-8"))
    m = site["site"]["map"]
    im = Image.open(LIVE / "web" / m["image"].replace("/static/", "", 1)).convert("RGB")
    W, H = im.size
    d = ImageDraw.Draw(im, "RGBA")
    try:
        f, fb = ImageFont.truetype("arialbd.ttf", 17), ImageFont.truetype("arialbd.ttf", 24)
    except OSError:
        f = fb = ImageFont.load_default()

    def px(p):
        return p[0] * W, p[1] * H

    for z in site["zones"]:
        col = ZONE_COLOURS.get(z["id"], "#FFB300")
        pts = [px(p) for p in z["polygon"]]
        d.polygon(pts, fill=col + "30")
        d.line(pts + [pts[0]], fill=col, width=4)
    for x in range(0, W + 1, 100):
        d.line([(x, 0), (x, H)], fill=(255, 255, 255, 70), width=1)
        d.text((x + 3, 3), str(x), fill=(255, 255, 255), font=f, stroke_width=2, stroke_fill=(0, 0, 0))
    for y in range(0, H + 1, 100):
        d.line([(0, y), (W, y)], fill=(255, 255, 255, 70), width=1)
        d.text((3, y + 3), str(y), fill=(255, 255, 255), font=f, stroke_width=2, stroke_fill=(0, 0, 0))

    nodes = site["paths"]["nodes"]
    for a, b in site["paths"]["edges"]:
        d.line([px((nodes[a]["x"], nodes[a]["y"])), px((nodes[b]["x"], nodes[b]["y"]))], fill=(255, 140, 0), width=4)
    for k, n in nodes.items():
        x, y = px((n["x"], n["y"]))
        col = (0, 200, 255) if k.startswith(("D", "I")) else (255, 140, 0)
        d.ellipse([x - 7, y - 7, x + 7, y + 7], fill=col, outline=(0, 0, 0), width=2)
        d.text((x + 9, y - 10), k, fill=(255, 255, 255), font=f, stroke_width=3, stroke_fill=(0, 0, 0))
    for g in site["gates"]:
        x, y = px((g["x"], g["y"]))
        d.rectangle([x - 30, y - 12, x + 30, y + 12], outline=(0, 90, 255), width=5)
        d.text((x - 34, y + 15), g["name"].upper(), fill=(255, 255, 255), font=fb, stroke_width=3, stroke_fill=(0, 60, 200))
    for i, mo in enumerate(site["monuments"], 1):
        x, y = px((mo["x"], mo["y"]))
        d.ellipse([x - 14, y - 14, x + 14, y + 14], fill=(20, 33, 61), outline=(255, 255, 255), width=3)
        d.text((x - 6, y - 10), str(i), fill=(255, 255, 255), font=f)
    for z in site["zones"]:
        cx = sum(p[0] for p in z["polygon"]) / len(z["polygon"]) * W
        cy = sum(p[1] for p in z["polygon"]) / len(z["polygon"]) * H
        d.text((cx - 70, cy - 40), f"{z['id']} {z['name']}", fill=(255, 255, 255), font=fb, stroke_width=4,
               stroke_fill=(0, 0, 0))
    out = HERE / "campus_layout_check.jpg"
    im.save(out, quality=88)
    print(f"wrote {out} ({W} x {H})")


if __name__ == "__main__":
    main()
