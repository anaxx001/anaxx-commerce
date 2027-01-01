const assert = require("node:assert/strict");
const { describe, it } = require("node:test");
const { readFileSync } = require("node:fs");
const { join } = require("node:path");
const vm = require("node:vm");

const source = readFileSync(join(__dirname, "../assets/js/admin.js"), "utf8");

function declaration(name) {
  const match = new RegExp(`^  (?:async )?function ${name}\\\\(`, "m").exec(source);
  assert.ok(match, `Missing admin function ${name}`);
  const start = match.index;
  const open = source.indexOf("{", match.index + match[0].length);
  let depth = 0;
  let quote = "";
  let escaped = false;
  let lineComment = false;
  let blockComment = false;
  for (let i = open; i < source.length; i++) {
    const char = source[i];
    const next = source[i + 1];
    if (lineComment) { if (char === "\\n") lineComment = false; continue; }
    if (blockComment) {
      if (char === "*" && next === "/") { blockComment = false; i++; }
      continue;
    }
    if (quote) {
      if (escaped) escaped = false;
      else if (char === "\\\\") escaped = true;
      else if (char === quote) quote = "";
      continue;
    }
    if (char === "/" && next === "/") { lineComment = true; i++; continue; }
    if (char === "/" && next === "*") { blockComment = true; i++; continue; }
    if (char === "\"" || char === "'" || char === "`") { quote = char; continue; }
    if (char === "{") depth++;
    if (char === "}" && --depth === 0) return source.slice(start, i + 1);
  }
  throw new Error(`Unclosed admin function ${name}`);
}

const context = vm.createContext({});
vm.runInContext(declaration("settingsKeysForView"), context);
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
        "founder_role", "founder_bio", "about_title", "about_body",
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
    assert.match(source, /var settingsKeys = settingsKeysForView\\(currentView\\)/);
    assert.match(source, /db\\.from\\("site_settings"\\)\\.upsert\\(updates, \\{ onConflict: "key" \\}\\)/);
    assert.match(source, /if \\(currentView === "settings-offers"\\) \\{[\\s\\S]*?buildOfferSchedule\\(\\)/);
    assert.doesNotMatch(source, /for \\(var k in map\\)/);
  });
});
