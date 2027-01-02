const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const source = fs.readFileSync(path.join(__dirname, "..", "assets/js/admin.js"), "utf8");
/* Functions in admin.js sit at two-space indentation and close at the same depth. */
function declaration(name) {
  const start = source.indexOf("function " + name + "(");
  assert.ok(start >= 0, name);
  const end = source.indexOf("\n  }\n", start);
  return source.slice(start, end + 4);
}
const context = {
  themeObject: (t) => (typeof t === "string" ? (t[0] === "{" ? JSON.parse(t) : null) : t),
  esc: (v) => String(v).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;"),
  window: {}
};
vm.createContext(context);
vm.runInContext(fs.readFileSync(path.join(__dirname, "..", "assets/js/storefront-text.js"), "utf8"), context);
["heroCardFromTheme", "withHeroCard", "heroCardCopyFromTheme", "withHeroCardCopy", "decorativeImagesFromTheme", "withDecorativeImages", "decorativeImagesBlock", "textOverridesFromTheme", "setTextOverride", "withTextOverrides", "storefrontTextBlock"]
  .forEach((n) => vm.runInContext(declaration(n), context));
vm.runInContext(source.slice(source.indexOf("var DECORATIVE_IMAGE_SLOTS = {"), source.indexOf("function decorativeImagesFromTheme(")), context);
const run = (code) => JSON.parse(vm.runInContext("JSON.stringify(" + code + ")", context) || "null");

describe("hero overlay card", () => {
  it("saves visibility and button without touching other theme keys", () => {
    assert.deepEqual(run('withHeroCard({preset:"x",hero_image_url:"https://a/b.jpg"},{hidden:false,hide_text:true,button_text:"Order",button_url:"/shop"})'),
      { preset: "x", hero_image_url: "https://a/b.jpg", hero_card: { hide_text: true, button_text: "Order", button_url: "/shop" } });
  });
  it("rejects unsafe or half-filled buttons", () => {
    assert.throws(() => run('withHeroCard({},{button_text:"Go",button_url:"javascript:alert(1)"})'));
    assert.throws(() => run('withHeroCard({},{button_text:"Go",button_url:""})'));
  });
});

describe("storefront wording", () => {
  it("stores only changes, and clearing restores the default", () => {
    assert.deepEqual(run('setTextOverride({},"Shop","Boutique")'), { Shop: "Boutique" });
    assert.deepEqual(run('setTextOverride({Shop:"Boutique"},"Shop","")'), {});
    assert.deepEqual(run('setTextOverride({Shop:"Boutique"},"Shop","Shop")'), {});
  });
  it("leaves an untouched theme identical", () => {
    assert.equal(vm.runInContext('var t={preset:"x"}; withTextOverrides(t,{})===t', context), true);
  });
  it("shows the real default wording for all four templates", () => {
    for (const id of ["wig-starter", "wig", "skin-starter", "skin-growth"]) {
      const html = vm.runInContext(`storefrontTextBlock(${JSON.stringify(id)}, {blankCopy:true}, {})`, context);
      assert.match(html, /<details>/);
      assert.match(html, />Home</);
    }
  });
});

describe("saving a store whose theme is stored as JSON text", () => {
  it("keeps every existing key through the template step", () => {
    const stored = JSON.stringify({ preset: "forest-cream", template: "skin-growth", blankCopy: true, favicon_url: "https://a/f.png" });
    const ctx = {
      themeObject: (t) => (typeof t === "string" ? JSON.parse(t) : t),
      templateMarker: (id) => id,
      themeParts: (t) => ({ kind: "preset", id: "forest-cream", raw: t })
    };
    vm.createContext(ctx);
    vm.runInContext(declaration("withTemplate"), ctx);
    const out = JSON.parse(vm.runInContext(`JSON.stringify(withTemplate(${JSON.stringify(stored)}, "skin-growth"))`, ctx));
    assert.deepEqual(out, JSON.parse(stored));
  });
});

describe("favicon clear intent", () => {
  it("allows a replacement URL to cancel a pending clear", () => {
    assert.match(source, /#st-favicon"\)\.addEventListener\("input", function \(\) \{ faviconCleared = false; \}\)/);
  });
});

describe("removed Storefront content section vs preserved controls", () => {
  it("removes the redundant Storefront content accordion while preserving All other storefront wording", () => {
    assert.doesNotMatch(source, /<h3>Storefront content<\/h3>/);
    assert.doesNotMatch(source, /id="st-copy-controls"/);
    assert.doesNotMatch(source, /withDesignCopy\(nextTheme/);
    assert.match(source, /<h3>All other storefront wording<\/h3>/);
    assert.match(source, /id="st-text-search"/);
    assert.match(source, /id="st-text-controls"/);
  });
  it("preserves wordmark upload and favicon controls under Brand assets & header", () => {
    assert.match(source, /<h3>Brand assets &amp; header<\/h3>/);
    assert.match(source, /id="st-wordmark-file"/);
    assert.match(source, /id="st-favicon"/);
    assert.match(source, /id="st-favicon-file"/);
    assert.match(source, /id="st-favicon-clear"/);
  });
  it("relocates hero overlay card label, heading, and supporting text into the Hero overlay card panel", () => {
    assert.match(source, /id="st-card-label"/);
    assert.match(source, /id="st-card-title"/);
    assert.match(source, /id="st-card-text"/);
    assert.deepEqual(
      run('withHeroCardCopy({preset:"x",copy_floatingLabel:"Old"},{label:"Ritual",title:"Glow",text:"Simple care."})'),
      { preset: "x", copy_floatingLabel: "Ritual", copy_floatingTitle: "Glow", copy_floatingText: "Simple care." }
    );
    assert.deepEqual(
      run('withHeroCardCopy({preset:"x",copy_floatingLabel:"Old",copy_floatingTitle:"Keep"},{label:"",title:"Keep",text:""})'),
      { preset: "x", copy_floatingTitle: "Keep" }
    );
  });
  it("keeps newsletter controls permanently absent from admin.js", () => {
    assert.doesNotMatch(source, /copy_newsletterHeading/);
    assert.doesNotMatch(source, /copy_newsletterEyebrow/);
  });
});

describe("editable decorative images", () => {
  it("saves valid https URLs, removes decorative images on blank, and rejects unsafe URLs", () => {
    assert.deepEqual(
      run('withDecorativeImages({preset:"x"},{promo:"https://img.test/p.jpg",story:""})'),
      { preset: "x", decorative_images: { promo: "https://img.test/p.jpg" } }
    );
    assert.deepEqual(
      run('withDecorativeImages({preset:"x",decorative_images:{promo:"https://img.test/p.jpg"}},{promo:""})'),
      { preset: "x" }
    );
    assert.throws(() => run('withDecorativeImages({},{promo:"javascript:alert(1)"})'));
  });
  it("renders slots for skincare templates only", () => {
    assert.match(vm.runInContext('decorativeImagesBlock("skin-growth", {})', context), /st-dec-story/);
    assert.match(vm.runInContext('decorativeImagesBlock("skin-starter", {})', context), /st-dec-promo/);
    assert.equal(vm.runInContext('decorativeImagesBlock("wig", {})', context), "");
  });
});


describe("new storefront creation is Growth-only", () => {
  it("offers only Growth templates while leaving existing-store template settings separate", () => {
    const ctx = {
      esc: (v) => String(v).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;"),
      TEMPLATE_STANDARD_LABELS: { create: "Standard (no template)" },
      STORE_TEMPLATES: [
        { id: "wig-starter", label: "Wig Starter", minTier: "starter" },
        { id: "wig-growth", label: "Wig Growth", minTier: "growth" },
        { id: "skin-growth", label: "Skin Growth", minTier: "growth" }
      ]
    };
    vm.createContext(ctx);
    vm.runInContext(declaration("growthTemplateSelect"), ctx);
    const html = vm.runInContext('growthTemplateSelect("sc-template", null, "Standard (no template)")', ctx);
    assert.match(html, /wig-growth/);
    assert.match(html, /skin-growth/);
    assert.doesNotMatch(html, /wig-starter/);
  });

  it("locks the new-store form to Growth and persists Growth regardless of intake preference", () => {
    assert.match(source, /growthTemplateSelect\("sc-template", null, TEMPLATE_STANDARD_LABELS\.create\)/);
    assert.match(source, /id="sc-tier" value="growth" readonly/);
    assert.match(source, /\$\("#sc-tier"\)\.value = "growth";/);
    assert.match(source, /tier: "growth",/);
    assert.doesNotMatch(source, /tier: templateTierFor\(tpl, \$\("#sc-tier"\)\.value\) \|\| "starter"/);
  });

  it("does not remove Starter templates from the existing-store template picker", () => {
    assert.match(source, /function templateSelect\(id, current, standardLabel\)/);
    assert.match(source, /STORE_TEMPLATES\.forEach\(function \(t\)/);
  });
});
