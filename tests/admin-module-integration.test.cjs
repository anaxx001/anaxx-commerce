const assert = require("node:assert/strict");
const { describe, it } = require("node:test");
const { readFileSync } = require("node:fs");
const { join } = require("node:path");

const root = join(__dirname, "..");
const pricing = readFileSync(join(root, "assets/js/international-pricing-admin.js"), "utf8");
const partnerEmail = readFileSync(join(root, "assets/js/business-partner-email-admin.js"), "utf8");
const adminPage = readFileSync(join(root, "admin/index.html"), "utf8");
const admin = readFileSync(join(root, "assets/js/admin.js"), "utf8");
const adminCss = readFileSync(join(root, "assets/css/admin.css"), "utf8");

describe("admin module integration after Settings page split", () => {
  it("mounts international prices and global discounts in Offers & Pricing", () => {
    assert.match(adminPage, /id="view-settings-offers"/);
    assert.match(pricing, /\$\("#view-settings-offers"\)/);
    assert.match(pricing, /settings\.querySelector\("#offers-panel"\)/);
    assert.match(pricing, /\[data-view="settings-offers"\]/);
    assert.doesNotMatch(pricing, /\$\("#view-settings"\)/);
    assert.doesNotMatch(pricing, /\[data-view="settings"\]/);
  });

  it("keeps table headers and columns usable on narrow screens", () => {
    assert.match(adminCss, /\\.admin-shell \\.main thead\\{display:table-header-group\\}/);
    assert.match(adminCss, /\\.admin-shell \\.main tbody\\{display:table-row-group\\}/);
    assert.match(adminCss, /\\.admin-shell \\.main table\\{display:table;width:100%;min-width:600px\\}/);
    assert.doesNotMatch(adminCss, /\\.admin-shell \\.main thead\\{display:none\\}/);
  });

  it("uses the dedicated Account & Security page after password recovery", () => {
    assert.match(admin, /currentView === "settings-security"/);
    assert.doesNotMatch(admin, /currentView === "settings"/);
  });

  it("initialises the business partner email module only once", () => {
    assert.match(partnerEmail, /var db=null,started=false/);
    assert.match(partnerEmail, /function start\(\)\{if\(started\)return;db=/);
    assert.match(partnerEmail, /started=true;db\.auth\.onAuthStateChange/);
  });
});
