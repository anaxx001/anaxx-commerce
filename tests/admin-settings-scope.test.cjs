const assert = require("node:assert/strict");
const { describe, it } = require("node:test");
const { readFileSync } = require("node:fs");
const { join } = require("node:path");
const vm = require("node:vm");

const source = readFileSync(join(__dirname, "../assets/js/admin.js"), "utf8");
const adminPage = readFileSync(join(__dirname, "../admin/index.html"), "utf8");
const start = source.indexOf("  function settingsKeysForView(");
const end = source.indexOf("\n  async function saveSettings()", start);
assert.ok(start >= 0 && end > start, "Missing settingsKeysForView helper");

const context = vm.createContext({});
vm.runInContext(source.slice(start, end), context);
const keysFor = (view) => Array.from(vm.runInContext("settingsKeysForView", context)(view));

describe("page-scoped admin Settings saves", () => {
  it("assigns each editable page only its own site_settings keys", () => {
    const groups = {
      "settings-business": [
        "business_name", "tagline", "hero_title", "hero_subtitle",
        "hero_primary_cta_label", "hero_primary_cta_url",
        "hero_secondary_cta_label", "hero_secondary_cta_url",
        "hero_image_url", "hero_gold_cta_label", "hero_gold_cta_url",
        "hero_eyebrow", "hero_badge", "hero_proof_1", "hero_proof_2",
        "hero_proof_3", "hero_showcase_caption"
      ],
      "settings-founder": [
        "founder_studio_line", "about_clients_title", "about_clients_body",
        "founder_image_url", "founder_image_alt", "founder_name",
        "founder_role", "founder_bio", "founder_social_links", "about_title", "about_body",
        "about_mission"
      ],
      "settings-contact": ["whatsapp_number", "email", "address"],
      "settings-offers": ["offer_schedule"],
      "settings-design": [
        "brand_primary", "brand_secondary", "brand_accent", "brand_bg",
        "brand_surface", "button_style", "heading_font", "body_font",
        "border_radius"
      ],
      "settings-seo": ["seo_title", "seo_description", "logo_url", "favicon_url", "og_image_url"]
    };
    for (const [view, expected] of Object.entries(groups)) {
      assert.deepEqual(keysFor(view), expected, view);
    }
  });

  it("does not silently present failed data loads as empty or published content", () => {
    assert.match(source, /saved\.data\.length !== updates\.length/);
    assert.match(source, /if \(res\.error\) throw res\.error/);
    assert.match(source, /button\.disabled = !settingsLoaded/);
    assert.match(source, /Some admin data could not be loaded/);
    assert.match(source, /contentUnavailable/);
    assert.match(adminPage, /id="admin-data-alert"/);
  });

  it("keeps settings pages isolated from each other", () => {
    const views = [
      "settings-business", "settings-founder", "settings-contact",
      "settings-offers", "settings-design", "settings-seo"
    ];
    const seen = new Set();
    for (const view of views) {
      for (const key of keysFor(view)) {
        assert.equal(seen.has(key), false, `Duplicate ownership for ${key}`);
        seen.add(key);
      }
    }
    assert.deepEqual(keysFor("settings-security"), []);
    assert.deepEqual(keysFor("dashboard"), []);
  });

  it("writes the selected page's update batch and only builds offers on the offers page", () => {
    assert.ok(source.includes("var settingsKeys = settingsKeysForView(currentView)"));
    assert.ok(source.includes('db.from("site_settings").upsert(updates, { onConflict: "key" }).select("key")'));
    assert.match(source, /if \(currentView === "settings-offers"\) \{[\s\S]*?buildOfferSchedule\(\)/);
    assert.doesNotMatch(source, /for \(var k in map\)/);
  });
});
