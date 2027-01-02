const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const source = fs.readFileSync(path.join(__dirname, "..", "assets/js/admin.js"), "utf8");
function declaration(name) {
  const asyncStart = source.indexOf("async function " + name + "(");
  const start = asyncStart >= 0 ? asyncStart : source.indexOf("function " + name + "(");
  assert.ok(start >= 0, name);
  const end = source.indexOf("\n  }\n", start);
  return source.slice(start, end + 4);
}

function seedContext(initialRows) {
  const rows = initialRows.map((row) => ({ ...row }));
  const inserts = [];
  const context = {
    GADGET_DEFAULT_CATEGORIES: ["Phones", "Laptops", "Smart watches", "Audio", "Power & accessories"],
    catKey: (name) => String(name == null ? "" : name).trim().toLowerCase(),
    db: {
      from(table) {
        assert.equal(table, "store_categories");
        let storeId = null;
        let pendingInsert = null;
        const builder = {
          select() { return this; },
          eq(field, value) { assert.equal(field, "store_id"); storeId = value; return this; },
          insert(values) { pendingInsert = values; return this; },
          then(resolve, reject) {
            try {
              if (pendingInsert) {
                inserts.push(...pendingInsert);
                rows.push(...pendingInsert);
                resolve({ data: pendingInsert, error: null });
              } else {
                resolve({ data: rows.filter((row) => row.store_id === storeId), error: null });
              }
            } catch (error) { reject(error); }
          }
        };
        return builder;
      }
    }
  };
  vm.createContext(context);
  vm.runInContext(declaration("seedGadgetDefaultCategories"), context);
  return { context, rows, inserts };
}

describe("Gadget Growth default categories", () => {
  it("creates all five categories for the new store in the defined order", async () => {
    const { context, inserts } = seedContext([]);
    const result = await vm.runInContext('seedGadgetDefaultCategories("store-gadget")', context);
    assert.deepEqual(Array.from(result), ["Phones", "Laptops", "Smart watches", "Audio", "Power & accessories"]);
    assert.deepEqual(inserts.map((row) => [row.store_id, row.name, row.display_order]), [
      ["store-gadget", "Phones", 10],
      ["store-gadget", "Laptops", 20],
      ["store-gadget", "Smart watches", 30],
      ["store-gadget", "Audio", 40],
      ["store-gadget", "Power & accessories", 50]
    ]);
  });

  it("preserves existing categories and inserts only missing defaults without case duplicates", async () => {
    const { context, inserts } = seedContext([
      { store_id: "store-gadget", name: "phones", display_order: 5 },
      { store_id: "store-gadget", name: "Custom Parts", display_order: 20 },
      { store_id: "other-store", name: "Phones", display_order: 10 }
    ]);
    await vm.runInContext('seedGadgetDefaultCategories("store-gadget")', context);
    assert.deepEqual(inserts.map((row) => row.name), ["Laptops", "Smart watches", "Audio", "Power & accessories"]);
    assert.ok(inserts.every((row) => row.store_id === "store-gadget"));
    assert.deepEqual(inserts.map((row) => row.display_order), [30, 40, 50, 60]);
  });

  it("runs the seeding hook only when the selected template is Gadget Growth", () => {
    assert.match(source, /if \(tplId === "gadget-growth"\)\s*\{\s*try \{ await seedGadgetDefaultCategories\(created\.id\);/);
    assert.doesNotMatch(source, /if \(tplId !== "gadget-growth"\)[\s\S]{0,180}seedGadgetDefaultCategories/);
  });

  it("does not change the five categories shown as Gadget template defaults", () => {
    assert.match(source, /var GADGET_DEFAULT_CATEGORIES = \["Phones", "Laptops", "Smart watches", "Audio", "Power & accessories"\]/);
  });
});
