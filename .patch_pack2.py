import glob, re

# 1. footer sentence: pack no longer publishes messages
n = 0
for f in ["pack/index.html"] + sorted(glob.glob("pack/*/index.html")):
    s = open(f, encoding="utf-8").read()
    o = s
    s = s.replace("Forms and messages are operational aids", "Forms are operational aids")
    s = s.replace('<a href="../">← All forms</a> · <a href="../messages/">Message library</a>',
                  '<a href="../">← All forms</a>')
    if s != o:
        open(f, "w", encoding="utf-8").write(s)
        n += 1
print("footer/trail cleaned in", n, "files")

# 2. index page: drop the messages section, ghost CTA and message wording
f = "pack/index.html"
s = open(f, encoding="utf-8").read()
s = s.replace("Forms, checklists and client messages used to onboard and run",
              "Forms and checklists used to onboard and run")
s = s.replace("<h1 class=\"pack-h1\">Forms, checklists and messages for every Anaxx Commerce client</h1>",
              "<h1 class=\"pack-h1\">Forms and checklists for every Anaxx Commerce client</h1>")
s = s.replace('    <a class="pack-btn pack-btn--ghost" href="messages/">Message library</a>\n', '')
s = re.sub(r'\n  <h2 class="pack-section-title" id="messages">Standard client messages</h2>\n'
           r'  <p class="pack-section-note">.*?</p>\n'
           r'  <ul class="pack-list" id="pack-index-messages">.*?</ul>\n', '\n', s, flags=re.S)
open(f, "w", encoding="utf-8").write(s)
print("index patched")
