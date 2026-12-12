"""Generate the header logo mark at every density from the ONE real master.

Run:  python3 assets/images/generate-mark-sizes.py

Why this script exists
----------------------
The header <img> is 36 CSS px, so a phone at DPR 3 asks for 108 device px and
the browser picks the 108w candidate from the srcset. Those candidates used to
be produced by resizing the smallest one up, which meant the "2x" and "3x"
files carried no more detail than the 72 px file: the header looked like a
40 px render stretched over 108 real pixels, i.e. blurry.

Everything here is a DOWNSCALE from the 571 px wide monogram inside the
1280x853 master (assets/media/anaxx-logo.jpg), so each size holds true detail
at that size. Never regenerate these by enlarging a smaller file.

Outputs (next to this script):
  anaxx-mark-72.png   2x for a 36 px box
  anaxx-mark-108.png  3x for a 36 px box (most phones)
  anaxx-mark-144.png  4x for a 36 px box / 3x for the 38 px privacy header
  anaxx-mark-216.png  6x, covers 36-38 px boxes on the densest screens
"""
import os
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
MASTER = os.path.join(HERE, "..", "media", "anaxx-logo.jpg")

# Monogram bbox inside the master, measured once and pinned here so every run
# crops the same region.
CROP = (370, 141, 941, 481)          # left, top, right, bottom (exclusive right)
TILE_BG = (6, 6, 7)                  # matches the master's black field
INK_WIDTH_FRACTION = 0.8403          # monogram width / tile width, keeps the
                                     # existing header framing unchanged
SIZES = (72, 108, 144, 216)


def build(size):
    master = Image.open(MASTER).convert("RGB")
    mark = master.crop(CROP)
    ink_w = max(1, round(size * INK_WIDTH_FRACTION))
    ink_h = max(1, round(ink_w * mark.height / mark.width))
    mark = mark.resize((ink_w, ink_h), Image.LANCZOS)

    tile = Image.new("RGB", (size, size), TILE_BG)
    tile.paste(mark, ((size - ink_w) // 2, (size - ink_h) // 2))
    return tile


def main():
    if not os.path.exists(MASTER):
        raise SystemExit("master not found: %s" % MASTER)
    out = []
    for size in SIZES:
        path = os.path.join(HERE, "anaxx-mark-%d.png" % size)
        build(size).save(path, "PNG", optimize=True)
        out.append(path)
    return out


if __name__ == "__main__":
    for p in main():
        print(p, os.path.getsize(p), "bytes")
