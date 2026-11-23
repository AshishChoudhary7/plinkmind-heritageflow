# Draws the app icon (same design as the visitor app's icon.svg) at each Android screen density.
import sys
from pathlib import Path
from PIL import Image, ImageDraw

RES = Path(__file__).parent / "app" / "src" / "main" / "res"
SIZES = {"mdpi": 48, "hdpi": 72, "xhdpi": 96, "xxhdpi": 144, "xxxhdpi": 192}
FORT = [(18, 70), (18, 40), (26, 34), (26, 26), (34, 26), (34, 34), (40, 38), (40, 30), (56, 30), (56, 38),
        (62, 34), (62, 26), (70, 26), (70, 34), (78, 40), (78, 70)]


def draw(px):
    k = 8                                   # draw big, then shrink, for smooth edges
    s = px * k / 96
    im = Image.new("RGBA", (px * k, px * k), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    d.rounded_rectangle([0, 0, px * k - 1, px * k - 1], radius=20 * s, fill="#14213d")
    d.polygon([(x * s, y * s) for x, y in FORT], fill="#e0a458")
    d.rectangle([42 * s, 56 * s, 54 * s, 70 * s], fill="#14213d")
    d.ellipse([42 * s, 50 * s, 54 * s, 62 * s], fill="#14213d")
    for cx, col in ((30, "#3baa6a"), (48, "#e8a93a"), (66, "#d9534f")):
        d.ellipse([(cx - 4) * s, 16 * s, (cx + 4) * s, 24 * s], fill=col)
    return im.resize((px, px), Image.LANCZOS)


for name, px in SIZES.items():
    draw(px).save(RES / f"mipmap-{name}" / "ic_launcher.png")
print("icons written")
