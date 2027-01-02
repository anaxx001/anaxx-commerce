const assert = require("node:assert/strict");
const { describe, it } = require("node:test");
const { readFileSync } = require("node:fs");
const { join } = require("node:path");
const vm = require("node:vm");

const root = join(__dirname, "..");
const registrySource = readFileSync(join(root, "assets/js/store-editor-registry.js"), "utf8");
const schemaSource = readFileSync(join(root, "assets/js/catalogue-schema.js"), "utf8");
const gadgetSource = readFileSync(join(root, "assets/js/product-gadget-editor.js"), "utf8");
const variantsSource = readFileSync(join(root, "assets/js/product-variants-editor.js"), "utf8");
const adminSource = readFileSync(join(root, "assets/js/admin.js"), "utf8");
const adminPage = readFileSync(join(root, "admin/index.html"), "utf8");

function loadRegistry() {
  const sandbox = { window: {}, document: { getElementById: () => null } };
  vm.createContext(sandbox);
  vm.runInContext(schemaSource, sandbox, { filename: "catalogue-schema.js" });
  vm.runInContext(gadgetSource, sandbox, { filename: "product-gadget-editor.js" });
  vm.runInContext(variantsSource, sandbox, { filename: "product-variants-editor.js" });
  vm.runInContext(registrySource, sandbox, { filename: "store-editor-registry.js" });
  return sandbox.window.AnaxxStoreEditorRegistry;
}

describe("template-aware Store Management editor registry", () => {
  it("resolves current Wig Growth and Starter markers, including serialised themes", () => {
    const registry = loadRegistry();
    for (const theme of [
      { template: "wig" },
      { template: "wig-master" },
      { vertical: "wigs" },
      '{"template":"wig"}',
      { template: "wig-starter" },
      { design: "Wig Starter" }
    ]) {
      const resolved = registry.resolve({ theme });
      assert.ok(resolved.id === "wig-growth" || resolved.id === "wig-starter");
      assert.equal(resolved.known, true);
    }
  });

  it("resolves Skin Growth and Starter without borrowing Wig variation presets", () => {
    const registry = loadRegistry();
    const growth = registry.resolve({ theme: { template: "skin-growth" } });
    const starter = registry.resolve({ theme: '{"template":"skin-starter"}' });
    assert.equal(growth.id, "skin-growth");
    assert.equal(starter.id, "skin-starter");
    for (const store of [
      { theme: { template: "skin-growth" } },
      { theme: { template: "skin-starter" } }
    ]) {
      const presets = registry.variationPresets(store, "Serums");
      assert.ok(presets.Shade);
      assert.ok(presets.Size);
      assert.equal(presets.Length, undefined);
      assert.equal(presets.Texture, undefined);
      assert.equal(presets["Lace type"], undefined);
    }
  });

  it("resolves Gadget Growth and preserves category-aware Gadget suggestions", () => {
    const registry = loadRegistry();
    const store = { theme: '{"template":"gadget-growth"}' };
    assert.equal(registry.resolve(store).id, "gadget-growth");
    const phones = registry.variationPresets(store, "Phones");
    const audio = registry.variationPresets(store, "Audio");
    assert.ok(phones.Storage);
    assert.ok(phones["Memory / RAM"]);
    assert.ok(audio["Cable length"]);
    assert.equal(audio.Storage, undefined);
    assert.deepEqual(Object.keys(registry.variationPresets(store, "Unknown")), []);
  });

  it("keeps Wig variation presets for Wig templates", () => {
    const registry = loadRegistry();
    const presets = registry.variationPresets({ theme: { template: "wig" } }, "Wigs");
    assert.ok(presets.Length);
    assert.ok(presets.Texture);
    assert.ok(presets["Lace type"]);
  });

  it("does not guess a specialised template for an unknown store", () => {
    const registry = loadRegistry();
    const resolved = registry.resolve({ theme: { preset: "navy-amber" } });
    assert.equal(resolved.id, "legacy");
    assert.equal(resolved.known, false);
    assert.equal(registry.variationPresets({ theme: { preset: "navy-amber" } }, "Products"), undefined);
    assert.equal(registry.contextMarkup({ theme: { preset: "navy-amber" } }), "");
  });

  it("provides an escaped, accessible template context panel for known stores", () => {
    const registry = loadRegistry();
    const html = registry.contextMarkup({ theme: { template: "gadget-growth" } });
    assert.match(html, /aria-label="Gadget Commerce Growth product editor"/);
    assert.match(html, /Template-specific product editor/);
    assert.doesNotMatch(registry.contextMarkup({ theme: { template: '<img src=x>' } }), /<img/);
  });

  it("mounts and exposes Gadget fields only for the Gadget template", () => {
    const registry = loadRegistry();
    const gadget = { theme: { template: "gadget-growth" } };
    const wig = { theme: { template: "wig" } };
    assert.equal(typeof registry.mountProductEditor(gadget, "unused", {}), "object");
    assert.equal(registry.mountProductEditor(wig, "unused", {}), null);
    assert.ok(registry.productFields(gadget).includes("brand"));
    assert.deepEqual(registry.productFields(wig), []);
  });

  it("loads the registry and its styles before the main admin script", () => {
    const style = adminPage.indexOf("store-editor-registry.css");
    const registry = adminPage.indexOf("store-editor-registry.js");
    const admin = adminPage.indexOf('assets/js/admin.js?');
    assert.ok(style >= 0 && style < admin);
    assert.ok(registry >= 0 && registry < admin);
  });

  it("uses the registry for product editor resolution and variation suggestions", () => {
    assert.match(adminSource, /AnaxxStoreEditorRegistry\.resolve\(store\)/);
    assert.match(adminSource, /AnaxxStoreEditorRegistry\.variationPresets\(store, selectedProductCategory\(\)\)/);
    assert.match(adminSource, /AnaxxStoreEditorRegistry\.mountProductEditor\(store, "pr-gadget-editor", p\)/);
    assert.match(adminSource, /AnaxxStoreEditorRegistry\.productFields\(store\)/);
  });
});
