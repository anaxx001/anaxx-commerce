"""Generate the header logo mark at every density from the ONE real master.

Run:  python3 assets/images/generate-mark-sizes.py

Why this script exists
----------------------
1. Density. The header <img> is 36 CSS px tall, so a phone at DPR 3 asks for
   108 device px and the browser picks the 108-tall candidate from the srcset.
   Every size here is a DOWNSCALE from the 571x340 monogram inside the
   1280x853 master (assets/media/anaxx-logo.jpg), so each file holds true
   detail at that size. Never regenerate these by enlarging a smaller file.

2. Aspect. The monogram is a WIDE glyph: 571 wide by 340 tall, ratio 1.679.
   The old set pasted that wide glyph into a SQUARE tile at 84% of the tile
   width, which left ~50% of the tile height empty black and shrank the copper
   A to about 32x19 CSS px in a 38 px box. That letterboxing is what read as
   "dull" in the header. These tiles carry the glyph's own ratio instead, with
   a small 7% breathing margin so the rounded corner never clips the swoosh,
   so the artwork fills the plate and every pixel is brand.

Outputs (next to this script), named by their real pixel size:
  anaxx-mark-121x72.png    2x for a 60x36 box
  anaxx-mark-181x108.png   3x for a 60x36 box (most phones)
  anaxx-mark-242x144.png   4x
  anaxx-mark-363x216.png   6x
"""
import os
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
MASTER = os.path.join(HERE, "..", "media", "anaxx-logo.jpg")

# Monogram bbox inside the master, measured once and pinned here so every run
# crops the same region.
CROP = (370, 141, 941, 481)          # left, top, right, bottom (exclusive right)
TILE_BG = (6, 6, 7)                  # matches the master's black field
INK_FRACTION = 0.86                  # glyph height / tile height
HEIGHTS = (72, 108, 144, 216)        # device px tall; width follows the glyph


def build(height):
    master = Image.open(MASTER).convert("RGB")
    mark = master.crop(CROP)
    ratio = mark.width / mark.height

    ink_h = max(1, round(height * INK_FRACTION))
    ink_w = max(1, round(ink_h * ratio))
    tile_w = max(1, round(ink_w / INK_FRACTION))
    mark = mark.resize((ink_w, ink_h), Image.LANCZOS)

    tile = Image.new("RGB", (tile_w, height), TILE_BG)
    tile.paste(mark, ((tile_w - ink_w) // 2, (height - ink_h) // 2))
    return tile


def main():
    if not os.path.exists(MASTER):
        raise SystemExit("master not found: %s" % MASTER)
    out = []
    for height in HEIGHTS:
        tile = build(height)
        path = os.path.join(HERE, "anaxx-mark-%dx%d.png" % (tile.width, tile.height))
        tile.save(path, "PNG", optimize=True)
        out.append(path)
    return out


if __name__ == "__main__":
    for p in main():
        print(p, os.path.getsize(p), "bytes")
