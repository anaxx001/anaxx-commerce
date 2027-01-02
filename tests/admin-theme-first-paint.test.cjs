const assert = require("node:assert/strict");
const { describe, it } = require("node:test");
const { readFileSync } = require("node:fs");
const { join } = require("node:path");

const html = readFileSync(join(__dirname, "../admin/index.html"), "utf8");
const bootstrap = readFileSync(join(__dirname, "../assets/js/admin-theme-init.js"), "utf8");
const admin = readFileSync(join(__dirname, "../assets/js/admin.js"), "utf8");
const bridge = readFileSync(join(__dirname, "../assets/css/admin-theme-bridge.css"), "utf8");

describe("admin theme first paint and palette consistency", () => {
  it("runs the appearance and site-theme bootstraps before admin stylesheets", () => {
    const appearance = html.indexOf("../assets/js/theme-init.js");
    const siteTheme = html.indexOf("../assets/js/admin-theme-init.js");
    const adminCss = html.indexOf("../assets/css/admin.css");
    const bridgeCss = html.indexOf("../assets/css/admin-theme-bridge.css");
    assert.ok(appearance >= 0 && siteTheme > appearance && adminCss > siteTheme);
    assert.ok(bridgeCss > adminCss);
  });
  it("uses a non-green safe first-paint theme and caches confirmed site settings", () => {
    assert.match(bootstrap, /paint\("copper-gold", \{\}, false\)/);
    assert.match(bootstrap, /anaxx-admin-site-theme/);
    assert.match(bootstrap, /localStorage\.setItem/);
    assert.match(bootstrap, /data-site-theme/);
    assert.match(admin, /window\.AnaxxAdminTheme\.apply\(theme, settings\)/);
  });
  it("keeps the browser theme colour in sync with the selected palette and appearance", () => {
    assert.match(bootstrap, /meta\[name="theme-color"\]/);
    assert.match(bootstrap, /darkColors/);
    assert.match(bridge, /color-scheme:light/);
    assert.match(bridge, /Admin first-paint and legacy-accent correction/);
  });
  it("replaces remaining hard-coded Forest & Cream admin accents with theme tokens", () => {
    assert.match(bridge, /\.dashboard-kicker\{color:var\(--bronze-2\)!important\}/);
    assert.match(bridge, /\.attention-unavailable\{border-color:var\(--line-strong\)!important\}/);
    assert.match(bridge, /\.bnav-btn:active/);
  });
});
