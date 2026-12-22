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
["heroCardFromTheme", "withHeroCard", "textOverridesFromTheme", "setTextOverride", "withTextOverrides", "storefrontTextBlock"]
  .forEach((n) => vm.runInContext(declaration(n), context));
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
