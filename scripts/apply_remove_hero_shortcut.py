#!/usr/bin/env python3
"""Remove the duplicate standalone Hero images shortcut from the store page.

The responsive mobile and desktop hero upload controls that live inside the
Edit store editor are the real feature and are left untouched.
"""
import os
import sys

ROOT = sys.argv[1] if len(sys.argv) > 1 else "."


def read(p):
    with open(p, encoding="utf-8") as fh:
        return fh.read()


def write(p, t):
    with open(p, "w", encoding="utf-8") as fh:
        fh.write(t)


page_path = os.path.join(ROOT, "admin", "index.html")
js_path = os.path.join(ROOT, "assets", "js", "admin.js")
test_path = os.path.join(ROOT, "tests", "admin-hero.test.cjs")

# 1. page: drop the shortcut button, bump the admin script version
page = read(page_path)
rows = page.split("\n")
hits = [ln for ln in rows if 'id="store-hero-btn"' in ln]
if len(hits) > 1:
    raise SystemExit("found %d shortcut buttons, expected 1" % len(hits))
if hits:
    rows = [ln for ln in rows if 'id="store-hero-btn"' not in ln]
page = "\n".join(rows)
if page.count("admin.js?v=dashboard8") == 1:
    page = page.replace("admin.js?v=dashboard8", "admin.js?v=dashboard9")
write(page_path, page)

# 2. js: drop the click handler that jumped to and flashed the uploaders
rows = read(js_path).split("\n")
start = None
for i, ln in enumerate(rows):
    if "Jump straight to the hero uploaders" in ln:
        start = i
        break
if start is not None:
    end = None
    for j in range(start, min(start + 60, len(rows))):
        if rows[j].startswith("    });"):
            end = j
            break
    if end is None:
        raise SystemExit("could not find the end of the hero shortcut handler")
    chunk = "\n".join(rows[start:end + 1])
    if "storeHeroBtn" not in chunk:
        raise SystemExit("the block starting at the shortcut comment is not the handler")
    if end - start > 40:
        raise SystemExit("refusing to delete %d lines as the shortcut handler" % (end - start))
    rows = rows[:start] + rows[end + 1:]
write(js_path, "\n".join(rows))

# 3. tests: shorten the shortcut suite to the absence check, retitle it,
#    and keep the desktop label assertions
rows = read(test_path).split("\n")
out = []
skipping = False
for ln in rows:
    if "offers a Hero images button that jumps to the uploaders" in ln:
        skipping = True
        continue
    if skipping:
        if ln.startswith("  });"):
            skipping = False
        continue
    if "admin hero shortcut from the store page" in ln:
        ln = ln.replace(
            "admin hero shortcut from the store page",
            "admin hero controls live only in the store editor",
        )
    out.append(ln)

NEW_IT = '''
  it("does not offer a standalone Hero images shortcut on the store page", () => {
    assert.ok(!adminPage.includes('id="store-hero-btn"'), "the duplicate Hero images button is back on the store page");
    assert.ok(!adminPage.includes(">Hero images</button>"), "a Hero images button label is back on the store page");
    assert.ok(!source.includes('$("#store-hero-btn")'), "the removed hero shortcut handler is back");
  });'''.split("\n")

final = []
inserted = False
for ln in out:
    final.append(ln)
    if not inserted and "admin hero controls live only in the store editor" in ln:
        final.extend(NEW_IT)
        inserted = True
text = "\n".join(final)
if text.count("v=dashboard8") == 1:
    text = text.replace("v=dashboard8", "v=dashboard9")
write(test_path, text)

# 4. guards: shortcut gone everywhere, responsive controls intact
page = read(page_path)
js = read(js_path)
for needle in ['id="store-hero-btn"', ">Hero images</button>"]:
    if needle in page:
        raise SystemExit("%s is still in admin/index.html" % needle)
if "store-hero-btn" in js:
    raise SystemExit("the shortcut handler is still in admin.js")
for needle in [
    'id="st-hero-images-panel"',
    'id="st-hero-mobile-wrap"',
    'id="st-hero-desktop-wrap"',
    'id="st-hero-mobile-file"',
    'id="st-hero-desktop-file"',
    'id="st-hero-desktop-clear"',
]:
    if needle not in js:
        raise SystemExit("responsive control %s went missing from admin.js" % needle)

print("ok: standalone Hero images shortcut removed, responsive hero controls intact")
