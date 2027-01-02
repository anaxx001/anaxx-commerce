const assert = require("node:assert/strict");
const { describe, it } = require("node:test");
const { readFileSync } = require("node:fs");
const { join } = require("node:path");

const root = join(__dirname, "..");
const pricing = readFileSync(join(root, "assets/js/international-pricing-admin.js"), "utf8");
const partnerEmail = readFileSync(join(root, "assets/js/business-partner-email-admin.js"), "utf8");
const businessPartners = readFileSync(join(root, "assets/js/business-partners-admin.js"), "utf8");
const adminPage = readFileSync(join(root, "admin/index.html"), "utf8");
const admin = readFileSync(join(root, "assets/js/admin.js"), "utf8");
const adminCss = readFileSync(join(root, "assets/css/admin.css"), "utf8");
const brandCss = readFileSync(join(root, "assets/css/brand-system.css"), "utf8");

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
    assert.match(adminCss, /\.admin-shell \.main thead\{display:table-header-group\}/);
    assert.match(adminCss, /\.admin-shell \.main tbody\{display:table-row-group\}/);
    assert.match(adminCss, /\.admin-shell \.main table\{display:table;width:100%\}/);
    assert.doesNotMatch(adminCss, /\.admin-shell \.main thead\{display:none\}/);
  });

  it("distinguishes an administrator access-check failure from a non-admin account", () => {
    assert.match(admin, /if \(res\.error\) throw res\.error/);
    assert.match(admin, /Administrator access could not be verified/);
    assert.match(admin, /This account is not an administrator/);
  });

  it("retains all supported password recovery link flows", () => {
    assert.match(admin, /exchangeCodeForSession/);
    assert.match(admin, /verifyOtp\(\{ type: "recovery", token_hash:/);
    assert.match(admin, /updateUser\(\{ password: newPw \}\)/);
    assert.match(admin, /switchView\("settings-security"\)/);
    assert.match(admin, /finally \{\s*loginButton\.disabled = false/);
    assert.match(admin, /catch \(resetError\)/);
  });

  it("uses the dedicated Account & Security page after password recovery", () => {
    assert.match(admin, /currentView === "settings-security"/);
    assert.doesNotMatch(admin, /currentView === "settings"/);
  });

  it("preserves the Forest & Cream dark theme on the admin shell", () => {
    assert.match(brandCss, /\.admin-shell\{[\s\S]*?var\(--ivory\)!important/);
    assert.match(brandCss, /html\[data-theme="dark"\] \.admin-shell \.topbar/);
    assert.match(brandCss, /html\[data-theme="dark"\] \.admin-shell \.panel/);
  });

  it("verifies international price and global discount writes before reporting success", () => {
    assert.match(pricing, /update\(\{regional_prices:map\}\)\.eq\("id",pkg\.id\)\.select\("id"\)/);
    assert.match(pricing, /global_discount_schedule[\s\S]*?\.select\("key"\)\.maybeSingle\(\)/);
  });

  it("verifies business partner record updates before reporting success", () => {
    assert.match(businessPartners, /function requireUpdated\(result,message\)/);
    assert.match(businessPartners, /\.select\('id'\);requireUpdated\(u0/);
    assert.match(businessPartners, /\.select\('id'\);requireUpdated\(u1/);
    assert.match(businessPartners, /\.select\('id'\);requireUpdated\(v/);
  });

  it("initialises the business partner email module only once", () => {
    assert.match(partnerEmail, /var db=null,started=false/);
    assert.match(partnerEmail, /function start\(\)\{if\(started\)return;db=/);
    assert.match(partnerEmail, /started=true;db\.auth\.onAuthStateChange/);
  });
});
