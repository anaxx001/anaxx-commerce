"""Generate the placeholder social card + favicon for Anaxx Commerce.

Run:  python3 assets/images/generate-placeholders.py
Outputs (next to this script):
  og-default.png  - 1200x630 social share card
  favicon.svg     - the actual copper Anaxx mark, embedded from anaxx-mark-121x72.png

The favicon embeds the mark so it remains self-contained. Colours match assets/css/main.css
(charcoal #1C1B18, ivory #FAF7F1, bronze #A67C44, light bronze #C9A96A).
"""
import base64
import os
from PIL import Image, ImageDraw, ImageFont

HERE = os.path.dirname(os.path.abspath(__file__))
CHARCOAL = (28, 27, 24)
IVORY = (250, 247, 241)
BRONZE = (166, 124, 68)
BRONZE_LIGHT = (201, 169, 106)

SERIF_B = "/usr/share/fonts/truetype/dejavu/DejaVuSerif-Bold.ttf"
SERIF = "/usr/share/fonts/truetype/dejavu/DejaVuSerif.ttf"
SANS = "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"


def font(path, size):
    try:
        return ImageFont.truetype(path, size)
    except OSError:
        return ImageFont.load_default()


def centred(draw, text, fnt, y, fill, width):
    box = draw.textbbox((0, 0), text, font=fnt)
    draw.text(((width - (box[2] - box[0])) / 2 - box[0], y), text, font=fnt, fill=fill)


def make_og():
    W, H = 1200, 630
    img = Image.new("RGB", (W, H), IVORY)
    d = ImageDraw.Draw(img)

    # thin double border, brand feel without clutter
    d.rectangle([28, 28, W - 29, H - 29], outline=(216, 207, 184), width=2)
    d.rectangle([40, 40, W - 41, H - 41], outline=BRONZE_LIGHT, width=1)

    # monogram tile
    tile = 132
    tx, ty = (W - tile) // 2, 96
    d.rounded_rectangle([tx, ty, tx + tile, ty + tile], radius=28, fill=CHARCOAL)
    mono = font(SERIF_B, 86)
    b = d.textbbox((0, 0), "A", font=mono)
    d.text((tx + (tile - (b[2] - b[0])) / 2 - b[0], ty + (tile - (b[3] - b[1])) / 2 - b[1] - 4),
           "A", font=mono, fill=BRONZE_LIGHT)

    centred(d, "ANAXX COMMERCE", font(SERIF_B, 84), 272, CHARCOAL, W)

    # rule
    d.line([(W / 2 - 70, 400), (W / 2 + 70, 400)], fill=BRONZE, width=3)

    centred(d, "Your business deserves its own space online.",
            font(SERIF, 40), 434, (90, 86, 76), W)

    centred(d, "CUSTOM STOREFRONTS  ·  WHATSAPP ORDERING  ·  LAUNCH & CARE",
            font(SANS, 22), 530, BRONZE, W)

    out = os.path.join(HERE, "og-default.png")
    img.save(out, "PNG", optimize=True)
    return out


def make_favicon():
    mark_path = os.path.join(HERE, "anaxx-mark-121x72.png")
    if not os.path.exists(mark_path):
        raise SystemExit("Anaxx mark not found: %s" % mark_path)
    with open(mark_path, "rb") as fh:
        mark = base64.b64encode(fh.read()).decode("ascii")
    favicon = """<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" role="img" aria-label="Anaxx Commerce">
  <rect width="100" height="100" rx="22" fill="#0B0A09"/>
  <image href="data:image/png;base64,%s" x="5" y="23" width="90" height="54" preserveAspectRatio="xMidYMid meet"/>
</svg>
""" % mark
    out = os.path.join(HERE, "favicon.svg")
    with open(out, "w", encoding="utf-8") as fh:
        fh.write(favicon)
    return out

if __name__ == "__main__":
    print(make_og())
    print(make_favicon())
