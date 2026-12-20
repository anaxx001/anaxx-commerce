#!/usr/bin/env python3
"""Remove the duplicate standalone "Hero images" shortcut from the desktop store
dashboard, keeping the responsive mobile/desktop hero upload controls that live
inside the Edit store modal.

Idempotent by assertion: every replacement must match exactly once the first
time, and a second run is a no-op that exits 0 only if the change is already in.
"""
import os
import sys

ROOT = sys.argv[1] if len(sys.argv) > 1 else "."

PAGE = os.path.join(ROOT, "admin", "index.html")
JS = os.path.join(ROOT, "assets", "js", "admin.js")
TEST = os.path.join(ROOT, "tests", "admin-hero.test.cjs")


def read(path):
    with open(path, encoding="utf-8") as fh:
        return fh.read()


def write(path, text):
    with open(path, "w", encoding="utf-8") as fh:
        fh.write(text)


def replace_once(text, old, new, label, allow_zero=False):
    count = text.count(old)
    if count == 1:
        return text.replace(old, new)
    if count == 0 and allow_zero:
        return text
    raise SystemExit("expected exactly 1 match for %s, found %d" % (label, count))


PAGE_BTN_OLD = (
    '        <button class="btn btn-outline btn-sm" id="store-edit-btn">Edit store</button>\n'
    '        <button class="btn btn-outline btn-sm" id="store-hero-btn">Hero images</button>\n'
)
PAGE_BTN_NEW = (
    '        <button class="btn btn-outline btn-sm" id="store-edit-btn">Edit store</button>\n'
)

JS_BLOCK_OLD = '''    /* Jump straight to the hero uploaders: the desktop uploader sits several
       screens down the store editor and is easy to miss. */
    var storeHeroBtn = $("#store-hero-btn");
    if (storeHeroBtn) storeHeroBtn.addEventListener("click", function () {
      var s = cache.stores.filter(function (x) { return x.id === storesState.activeId; })[0];
      if (!s) return;
      storeForm(s);
      setTimeout(function () {
        var panel = $("#st-hero-images-panel") || $("#st-hero-desktop-wrap");
        if (panel && panel.scrollIntoView) panel.scrollIntoView({ block: "start" });
        ["#st-hero-mobile-wrap", "#st-hero-desktop-wrap"].forEach(function (sel) {
          var el = $(sel);
          if (!el) return;
          el.classList.remove("field-flash");
          void el.offsetWidth;
          el.classList.add("field-flash");
          setTimeout(function () { el.classList.remove("field-flash"); }, 1800);
        });
        var d = $("#st-hero-desktop");
        if (d && d.focus) d.focus();
      }, 60);
    });
'''

TEST_OLD = '''describe("admin hero shortcut from the store page", () => {
  it("offers a Hero images button that jumps to the uploaders and flashes both", () => {
    assert.ok(adminPage.includes('id="store-hero-btn"'));
    assert.ok(adminPage.includes(">Hero images</button>"));
    assert.ok(adminPage.includes("admin.css?v=dashboard3"));
    assert.ok(source.includes('$("#store-hero-btn")'));
    assert.ok(source.includes('$("#st-hero-images-panel")'));
    assert.ok(source.includes('el.classList.add("field-flash")'));
    const css = readFileSync(join(__dirname, "../assets/css/admin.css"), "utf8");
    assert.match(css, /\\.field-flash\\{animation:fieldFlash/);
  });
'''

TEST_NEW = '''describe("admin hero controls live only in the store editor", () => {
  it("does not offer a standalone Hero images shortcut on the store page", () => {
    assert.ok(!adminPage.includes('id="store-hero-btn"'), "the duplicate Hero images button is back on the store page");
    assert.ok(!adminPage.includes(">Hero images</button>"), "a Hero images button label is back on the store page");
    assert.ok(!source.includes('$("#store-hero-btn")'), "the removed Hero images shortcut handler is back");
  });
  it("keeps the responsive mobile and desktop hero controls inside Edit store", () => {
    assert.ok(source.includes('id="st-hero-images-panel"'), "the responsive hero panel is gone from the store editor");
    assert.ok(source.includes("Responsive hero images"));
    assert.ok(source.includes('id="st-hero-mobile-wrap"'));
    assert.ok(source.includes('id="st-hero-desktop-wrap"'));
    assert.ok(source.includes('id="st-hero-mobile-file"'));
    assert.ok(source.includes('id="st-hero-desktop-file"'));
    assert.ok(source.includes('id="st-hero-desktop-clear"'));
    assert.ok(adminPage.includes('id="store-edit-btn"'), "the Edit store entry point is gone");
  });
'''

page = read(PAGE)
page = replace_once(page, PAGE_BTN_OLD, PAGE_BTN_NEW, "store-hero-btn button", allow_zero=True)
if "admin.js?v=dashboard9" not in page:
    page = replace_once(page, "admin.js?v=dashboard8", "admin.js?v=dashboard9", "admin.js cache version")
write(PAGE, page)

js = read(JS)
js = replace_once(js, JS_BLOCK_OLD, "", "store-hero-btn handler", allow_zero=True)
write(JS, js)

test = read(TEST)
test = replace_once(test, TEST_OLD, TEST_NEW, "shortcut test block", allow_zero=True)
if "admin\\\\.js\\\\?v=dashboard9" not in test:
    test = replace_once(test, "admin\\\\.js\\\\?v=dashboard8", "admin\\\\.js\\\\?v=dashboard9", "test cache version assertion")
write(TEST, test)

# The responsive controls must survive, the shortcut must not.
for needle in ['id="st-hero-images-panel"', 'id="st-hero-mobile-file"', 'id="st-hero-desktop-file"', 'id="st-hero-desktop-clear"']:
    if needle not in js:
        raise SystemExit("responsive control %s went missing from admin.js" % needle)
for needle in ['id="store-hero-btn"', '>Hero images</button>']:
    if needle in page:
        raise SystemExit("shortcut %s is still in admin/index.html" % needle)
if '$("#store-hero-btn")' in js:
    raise SystemExit("shortcut handler is still in admin.js")

print("ok: standalone Hero images shortcut removed, responsive hero controls intact")
