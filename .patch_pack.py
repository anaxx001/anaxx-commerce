import re, glob, os

TOGGLE = ('    <button class="theme-toggle" id="theme-toggle" type="button" aria-label="Switch to dark mode" '
          'aria-pressed="false" title="Toggle dark / light mode"><span class="theme-icon" aria-hidden="true">&#9790;</span></button>')

files = ["pack/index.html"] + sorted(glob.glob("pack/*/index.html"))
changed = []
for f in files:
    if "/messages/" in f:
        continue
    s = open(f, encoding="utf-8").read()
    orig = s
    # 1. nav link
    s = re.sub(r'\n\s*<a href="[^"]*pack/messages/">Messages</a>', '', s)
    # 2. theme toggle after the header nav
    s = re.sub(r'(\n    <nav class="pack-header-links" aria-label="Client pack">.*?\n    </nav>)',
               lambda m: m.group(1) + "\n" + TOGGLE, s, count=1, flags=re.S)
    # 3. footer cross-link
    s = s.replace('<a href="../messages/">Message library</a> · ', '')
    # 4. cache-bust
    s = s.replace("pack.css?v=pack3", "pack.css?v=pack4").replace("pack.js?v=pack3", "pack.js?v=pack4")
    if s != orig:
        open(f, "w", encoding="utf-8").write(s)
        changed.append(f)
print(len(changed), "files changed")
for c in changed:
    print(" ", c)
