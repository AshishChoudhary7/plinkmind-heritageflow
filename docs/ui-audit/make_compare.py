"""Builds the before/after pictures in compare/ from screens/ (old app) and screens-new/ (new app).
Run from this folder: python make_compare.py"""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

HERE = Path(__file__).parent
OUT = HERE / "compare"
OUT.mkdir(exist_ok=True)
W, H = 390, 844                     # one phone screen
PAD, HEAD, FOOT = 24, 92, 70

# (file name, title, old screenshot, new screenshot, one-line note)
PAIRS = [
    ("01-welcome", "Welcome", "01-welcome-en.png", "01-welcome-en.png",
     "Language buttons up front; one 'Get my pass' button; no tab bar before the visit starts"),
    ("02-after-start", "Straight after the first tap", "02-ticket-empty-en.png", "02-pass-en.png",
     "Old: an empty ticket page and a second button. New: the pass is already made"),
    ("03-home-before-entry", "Home, before entering", "04b-home-first-view-en.png", "03-home-pass-en.png",
     "Old: the city guide fills Home. New: 'Your pass is ready', then crowd and buildings"),
    ("04-home-inside", "Home, once inside", "04b-home-first-view-en.png", "04-home-inside-en.png",
     "Old: the same Home for everyone. New: 'Where to?' with a one-tap route per building"),
    ("05-map-route", "Map with a route", "06-map-route-en.png", "05-map-route-en.png",
     "'Where to?' first; crowd shown by area name above the map; colour key instead of a sentence"),
    ("06-crowd", "Crowd", "07-crowd-en.png", "04-home-inside-en.png",
     "Crowd tab removed: one line on Home and on the Map, area names, Quiet / Busy / Crowded"),
    ("07-building", "Building page", "09-place-detail-en.png", "06-building-en.png",
     "'Take me there' is the main button; area name instead of 'Zone A'"),
    ("08-pass", "Pass at the gate", "03-ticket-en.png", "09-pass-inside-en.png",
     "Ticket is now Pass; status says what to do next"),
    ("09-me", "Me & my data", "08-me-en.png", "08-me-en.png",
     "Moved from a tab to the round header button; GPS test link removed for visitors"),
    ("10-city-guide", "City guide (Near me / Must visit)", "04c-home-places-en.png", "07-explore-en.png",
     "Moved from Home to the Explore tab; filter labels were invisible, now fixed"),
    ("11-home-hindi", "Home in Hindi", "12-home-hi.png", "12-home-inside-hi.png",
     "Same structure in Hindi; only proper names stay in English"),
    ("12-after-visit", "After the exit scan", None, "10-after-visit-en.png",
     "New: thanks + 'Around Jaipur' and the close-by sheet appear when leaving (they used to pop up on entry)"),
]


def font(size, bold=False):
    for name in (["segoeuib.ttf", "arialbd.ttf"] if bold else ["segoeui.ttf", "arial.ttf"]):
        try:
            return ImageFont.truetype(name, size)
        except OSError:
            pass
    return ImageFont.load_default()


def phone(path):
    """First screen of a screenshot, scaled to one phone width."""
    im = Image.open(path).convert("RGB")
    if im.width != W:
        im = im.resize((W, round(im.height * W / im.width)))
    return im.crop((0, 0, W, H)) if im.height > H else im


def blank(text):
    im = Image.new("RGB", (W, H), "#eeeae2")
    d = ImageDraw.Draw(im)
    d.multiline_text((W // 2, H // 2), text, fill="#6b7280", font=font(20), anchor="mm", align="center")
    return im


for key, title, old, new, note in PAIRS:
    a = phone(HERE / "screens" / old) if old else blank("Nothing happened\nin the old app")
    b = phone(HERE / "screens-new" / new)
    canvas = Image.new("RGB", (PAD * 3 + W * 2, HEAD + H + FOOT + PAD), "#f7f3ec")
    d = ImageDraw.Draw(canvas)
    d.text((PAD, 14), title, fill="#14213d", font=font(24, True))
    for i, (im, tag, col) in enumerate([(a, "BEFORE", "#9b2c2c"), (b, "AFTER", "#1f7a46")]):
        x = PAD + i * (W + PAD)
        canvas.paste(im, (x, HEAD))
        d.rectangle((x - 1, HEAD - 1, x + W, HEAD + H), outline="#cfc6b6", width=1)
        d.rounded_rectangle((x, HEAD - 34, x + 88, HEAD - 8), radius=8, fill=col)
        d.text((x + 44, HEAD - 21), tag, fill="#fff", font=font(14, True), anchor="mm")
    d.text((PAD, HEAD + H + 18), note, fill="#1b2433", font=font(17))
    canvas.save(OUT / f"{key}.png", optimize=True)
    print("made", key)
