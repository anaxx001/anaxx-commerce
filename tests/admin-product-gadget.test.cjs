const assert = require("node:assert/strict");
const { describe, it } = require("node:test");
const { readFileSync } = require("node:fs");
const { join } = require("node:path");
const vm = require("node:vm");

const root = join(__dirname, "..");
const editorSource = readFileSync(join(root, "assets/js/product-gadget-editor.js"), "utf8");
const variantsSource = readFileSync(join(root, "assets/js/product-variants-editor.js"), "utf8");
const admin = readFileSync(join(root, "assets/js/admin.js"), "utf8");
const adminPage = readFileSync(join(root, "admin/index.html"), "utf8");
const migration = readFileSync(join(root, "supabase/migrations/20270102180000_gadget_product_attributes.sql"), "utf8");
const rollback = readFileSync(join(root, "supabase/rollback/20270102180000_gadget_product_attributes.sql"), "utf8");

function loadEditor() {
  const sandbox = { window: {}, document: { getElementById: () => null } };
  vm.createContext(sandbox);
  vm.runInContext(editorSource, sandbox, { filename: "product-gadget-editor.js" });
  return sandbox.window.AnaxxProductGadget;
}

function loadVariants() {
  const sandbox = { window: {}, document: { getElementById: () => null } };
  vm.createContext(sandbox);
  vm.runInContext(variantsSource, sandbox, { filename: "product-variants-editor.js" });
  return sandbox.window.AnaxxProductVariants;
}

describe("Gadget product editor integration", () => {
  it("recognizes Gadget markers only and handles serialized themes", () => {
    const gadget = loadEditor();
    for (const theme of [
      { template: "gadget-growth" },
      { template: "gadget_growth" },
      { template: "Gadget Growth" },
      { template: "gadget" },
      '{"template":"gadget-growth"}'
    ]) assert.equal(gadget.storeIsGadget({ theme }), true);
    for (const marker of ["wig", "wig-starter", "skin-growth", "skin-starter", ""]) {
      assert.equal(gadget.storeIsGadget({ theme: { template: marker } }), false);
    }
    assert.equal(gadget.storeIsGadget(null), false);
  });

  it("mounts only in the existing product form for Gadget stores and saves editor fields", () => {
    assert.match(admin, /var storeEditor = window\.AnaxxStoreEditorRegistry \? window\.AnaxxStoreEditorRegistry\.resolve\(store\) : null;/);
    assert.match(admin, /var gadgetStore = !!\(storeEditor && storeEditor\.id === "gadget-growth"\);/);
    assert.match(admin, /\(gadgetStore \? '<div id="pr-gadget-editor"><\/div>' : ''\)/);
    assert.match(admin, /window\.AnaxxStoreEditorRegistry\.mountProductEditor\(store, "pr-gadget-editor", p\)/);
    assert.match(admin, /window\.AnaxxStoreEditorRegistry\.productFields\(store\)\.forEach\(function \(field\) \{ row\[field\] = gadget\[field\]; \}\)/);
    assert.match(admin, /var variantsEditor = mountProductVariants\(p\.variants \|\| \[\]\)/);
    assert.match(admin, /AnaxxStoreEditorRegistry\.variationPresets\(store, selectedProductCategory\(\)\)/);
    assert.doesNotMatch(admin, /AnaxxProductGadget\.mount\("pr-gadget-editor", p\) : window\.AnaxxProductGadget\.mount/);
  });

  it("uses category-specific Gadget variation suggestions and never returns wig presets", () => {
    const gadget = loadEditor();
    const phones = gadget.presetsForCategory("Phones");
    assert.deepEqual(Object.keys(phones).sort(), ["Colour", "Connectivity", "Memory / RAM", "Storage"].sort());
    const laptops = gadget.presetsForCategory("Laptops");
    assert.ok(laptops["Screen size"]);
    assert.ok(laptops["Memory / RAM"]);
    const audio = gadget.presetsForCategory("Audio");
    assert.ok(audio.Colour);
    assert.ok(audio.Connectivity);
    assert.equal(audio.Storage, undefined);
    const headphones = gadget.presetsForCategory("Headphones");
    assert.equal(headphones.Storage, undefined, "headphones must not be classified as phones");
    assert.ok(headphones["Cable length"]);
    const power = gadget.presetsForCategory("Power & accessories");
    assert.ok(power["Plug type"]);
    assert.ok(power["Cable length"]);
    assert.deepEqual(Object.keys(gadget.presetsForCategory("")).length, 0);
    assert.deepEqual(Object.keys(gadget.presetsForCategory("Unknown category")).length, 0);
    for (const presets of [phones, laptops, audio, power]) {
      for (const name of ["Length", "Texture", "Lace type", "Lace size", "Density", "Cap size"]) {
        assert.equal(presets[name], undefined, name + " wig preset must not appear for Gadget stores");
      }
    }
    assert.match(editorSource, /Compatibility \/ compatible models/);
    assert.match(editorSource, /compatible device or model names/);
  });

  it("does not fall back to wig presets when a template explicitly supplies an empty preset set", () => {
    const variants = loadVariants();
    const noSuggestions = variants.resolvePresets({ presets: {} });
    assert.deepEqual(Object.keys(noSuggestions), []);
    assert.ok(variants.resolvePresets(undefined).Length, "the legacy default remains available to existing Wig forms");
    assert.ok(variants.resolvePresets({ presets: { Storage: ["128 GB"] } }).Storage);
  });

  it("refreshes Gadget variation suggestions when the product category changes without discarding existing variants", () => {
    assert.match(admin, /var presets = window\.AnaxxStoreEditorRegistry[\s\S]{0,140}variationPresets\(store, selectedProductCategory\(\)\)/);
    assert.match(admin, /function refreshGadgetVariantSuggestions\(\)/);
    assert.match(admin, /categoryControl\.addEventListener\(categoryControl\.tagName === "SELECT" \? "change" : "input", refreshGadgetVariantSuggestions\)/);
    assert.match(admin, /newCategoryControl\.addEventListener\("input", refreshGadgetVariantSuggestions\)/);
    assert.match(admin, /variantsEditor = mountProductVariants\(current\)/);
  });

  it("offers Gadget as a Growth-locked template without changing new-store filtering", () => {
    assert.match(admin, /\{ id: "gadget-growth", label: "Gadget Commerce", tagline:/);
    assert.match(admin, /marker: "gadget-growth", markers: \["gadget-growth", "gadgetgrowth", "gadget"\]/);
    assert.match(admin, /minTier: "growth", lockTier: true,[\s\S]{0,100}categories: \["Phones", "Laptops", "Smart watches", "Audio", "Power & accessories"\]/);
    assert.match(admin, /STORE_TEMPLATES\.filter\(function \(t\) \{ return t\.minTier === "growth"; \}\)/);
    assert.match(admin, /if \(t\.id === "gadget-growth"\)[\s\S]{0,240}Growth only/);
    for (const id of ["wig-starter", "wig", "skin-growth", "skin-starter"]) {
      assert.ok(admin.includes(`{ id: "${id}",`), `${id} must remain available`);
    }
  });

  it("loads the editor before admin.js and gives it a cache-busted asset URL", () => {
    const editorIndex = adminPage.indexOf("product-gadget-editor.js?v=gadget-growth-");
    const adminIndex = adminPage.indexOf('<script src="../assets/js/admin.js?');
    assert.ok(editorIndex >= 0);
    assert.ok(editorIndex < adminIndex);
  });

  it("retries only missing Gadget-column saves and keeps the warning in the final toast", () => {
    assert.match(admin, /missingGadgetColumn = \/\(\?:could not find\|column\|schema cache\)/);
    assert.match(admin, /if \(!gadgetEditor \|\| !missingGadgetColumn\) throw saveErr/);
    assert.match(admin, /delete retryRow\[field\]/);
    assert.match(admin, /gadgetMigrationWarning = " Gadget attributes were not saved/);
    assert.match(admin, /toast\(\(p\.id \? "Product saved\." : "Product added\."\) \+ gadgetMigrationWarning\)/);
    assert.doesNotMatch(admin, /toast\("Product saved without gadget attributes:[\s\S]{0,180}toast\(p\.id/);
  });

  it("keeps the proposed migration nullable and store-scoped without widening policies", () => {
    const columns = [...loadEditor().fields];
    for (const column of columns) {
      assert.match(migration, new RegExp(`add column if not exists ${column} [a-z]+ null`));
    }
    assert.match(migration, /create index if not exists store_products_brand_idx/);
    assert.match(migration, /on public\.store_products \(store_id, lower\(brand\)\)/);
    assert.match(migration, /where brand is not null/);
    assert.match(migration, /condition is null or condition in \('new', 'refurbished', 'open_box', 'used'\)/);
    assert.match(migration, /jsonb_typeof\(specs\) = 'array'/);
    assert.match(migration, /jsonb_typeof\(compatible_models\) = 'array'/);
    assert.doesNotMatch(migration, /^\s*(grant|revoke|create policy|alter policy|drop policy)\b/im);
    assert.doesNotMatch(migration, /tier/i);
  });

  it("ships a clearly destructive rollback for only the new Gadget columns", () => {
    for (const column of [...loadEditor().fields].reverse()) {
      assert.match(rollback, new RegExp(`drop column if exists ${column}`));
    }
    assert.match(rollback, /drop index if exists public\.store_products_brand_idx/);
    assert.match(rollback, /permanently removes all Gadget attribute values/i);
    assert.doesNotMatch(rollback, /drop table|drop policy|revoke/i);
  });
});
