"""Make the printable A4 'AR restoration point' card.

The phone recognises this card and stands the restored monument on it. Put the ruin (crumpled paper or a 3D print)
on the circle in the middle. Tracking needs lots of irregular detail, so the border is a dense, non-repeating
scatter of shapes and marks; the middle may be covered.

    .venv\\Scripts\\python tools\\make_ar_card.py      -> web/visitor/ar/card.png and card.pdf
"""
import math
import random
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "web" / "visitor" / "ar"
W, H = 1240, 1754                      # A4 at 150 dpi
SAND, STONE, INK, RUST, TEAL = (236, 219, 186), (201, 170, 120), (38, 30, 22), (160, 72, 40), (30, 98, 104)
FONT = "C:/Windows/Fonts/arialbd.ttf"
FONT2 = "C:/Windows/Fonts/georgiab.ttf"


def font(path, size):
    try:
        return ImageFont.truetype(path, size)
    except OSError:
        return ImageFont.load_default()


def main():
    rng = random.Random(2026)
    img = Image.new("RGB", (W, H), SAND)
    d = ImageDraw.Draw(img)
    cx, cy, R = W // 2, H // 2 + 40, 300           # the circle where the ruin goes

    # 1. stone-floor texture: irregular slabs with dark joints
    y = 0
    while y < H:
        h = rng.randint(60, 140)
        x = -rng.randint(0, 80)
        while x < W:
            w = rng.randint(70, 210)
            shade = tuple(max(0, min(255, c + rng.randint(-26, 18))) for c in STONE)
            d.rectangle((x + 3, y + 3, x + w - 3, y + h - 3), fill=shade)
            x += w
        y += h

    # 2. dense scatter of irregular marks: polygons, arcs, numerals and short strokes (no two alike)
    glyphs = "ABCDEFGHJKLMNPRSTUVWXYZ0123456789"
    for _ in range(950):
        x, yy = rng.uniform(0, W), rng.uniform(0, H)
        if math.hypot(x - cx, yy - cy) < R + 30:
            continue                                # keep the ruin circle clear
        col = rng.choice([INK, INK, RUST, TEAL, (90, 70, 45), (250, 244, 230)])
        kind = rng.random()
        s = rng.uniform(10, 46)
        if kind < 0.38:
            n = rng.randint(3, 6)
            pts = [(x + s * math.cos(a) * rng.uniform(.5, 1.2), yy + s * math.sin(a) * rng.uniform(.5, 1.2))
                   for a in sorted(rng.uniform(0, 2 * math.pi) for _ in range(n))]
            d.polygon(pts, fill=col if rng.random() < .6 else None, outline=col, width=3)
        elif kind < 0.58:
            d.text((x, yy), rng.choice(glyphs), font=font(FONT, int(s * 1.3)), fill=col)
        elif kind < 0.78:
            a0 = rng.uniform(0, 360)
            d.arc((x - s, yy - s, x + s, yy + s), a0, a0 + rng.uniform(60, 260), fill=col, width=rng.randint(3, 7))
        else:
            a = rng.uniform(0, math.pi)
            d.line((x, yy, x + s * 1.8 * math.cos(a), yy + s * 1.8 * math.sin(a)), fill=col, width=rng.randint(3, 8))

    # 3. the ruin circle: a plan of the pavilion's platform, so it reads as "the site"
    d.ellipse((cx - R, cy - R, cx + R, cy + R), fill=(245, 236, 214), outline=INK, width=8)
    for k in range(8):
        a = k * math.pi / 4
        px, py = cx + 0.62 * R * math.cos(a), cy + 0.62 * R * math.sin(a)
        d.ellipse((px - 22, py - 22, px + 22, py + 22), outline=RUST, width=6)
    d.rectangle((cx - 0.8 * R, cy - 0.8 * R, cx + 0.8 * R, cy + 0.8 * R), outline=(120, 95, 60), width=4)
    f = font(FONT, 34)
    d.text((cx, cy - 18), "Place the ruin here", font=f, fill=INK, anchor="mm")
    d.text((cx, cy + 26), "(crumpled paper or a 3D print)", font=font(FONT, 24), fill=(90, 70, 45), anchor="mm")

    # 4. title and footer bands
    d.rectangle((0, 0, W, 190), fill=INK)
    d.text((60, 58), "HERITAGE FORT", font=font(FONT2, 64), fill=(240, 200, 120))
    d.text((60, 134), "AR restoration point  ·  Chhatri pavilion", font=font(FONT, 32), fill=(245, 236, 214))
    d.rectangle((0, H - 150, W, H), fill=INK)
    d.text((60, H - 112), "Open the visitor app  >  AR / XR  >  Try it live,", font=font(FONT, 30), fill=(245, 236, 214))
    d.text((60, H - 68), "then point the camera at this whole card.", font=font(FONT, 30), fill=(245, 236, 214))
    d.text((W - 60, H - 90), "Plinkmind Audience Flow", font=font(FONT, 26), fill=(240, 200, 120), anchor="rm")
    # a few large, distinct anchor shapes in the corners help the first lock-on
    for (x, yy) in ((150, 330), (W - 150, 330), (150, H - 300), (W - 150, H - 300)):
        n = rng.randint(3, 5)
        pts = [(x + 70 * math.cos(a), yy + 70 * math.sin(a)) for a in sorted(rng.uniform(0, 6.28) for _ in range(n))]
        d.polygon(pts, fill=rng.choice([RUST, TEAL, INK]), outline=(250, 244, 230), width=5)

    OUT.mkdir(parents=True, exist_ok=True)
    img.save(OUT / "card.png", optimize=True)
    img.save(OUT / "card.pdf", resolution=150)
    print("wrote", OUT / "card.png", "and card.pdf")


if __name__ == "__main__":
    main()
