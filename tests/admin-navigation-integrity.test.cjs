const assert = require("node:assert/strict");
const { describe, it } = require("node:test");
const { readFileSync } = require("node:fs");
const { join } = require("node:path");

const html = readFileSync(join(__dirname, "../admin/index.html"), "utf8");

describe("admin navigation and page structure", () => {
  it("maps every static navigation target to an existing view", () => {
    const targets = [...html.matchAll(/data-view="([^"]+)"/g)].map((match) => match[1]);
    const views = [...html.matchAll(/<section\b[^>]*id="view-([^"]+)"/g)].map((match) => match[1]);
    assert.ok(targets.length > 0, "No admin navigation targets found");
    for (const target of new Set(targets)) {
      assert.ok(views.includes(target), `Navigation target has no view: ${target}`);
    }
  });

  it("keeps the seven Settings pages separate and removes the obsolete combined route", () => {
    const settingsViews = [...html.matchAll(/<section\b[^>]*id="view-(settings-[^"]+)"/g)].map((match) => match[1]);
    assert.deepEqual(settingsViews.sort(), [
      "settings-account", "settings-business", "settings-contact",
      "settings-design", "settings-founder", "settings-offers", "settings-security"
    ].sort());
    assert.doesNotMatch(html, /id="view-settings"/);
    assert.doesNotMatch(html, /data-view="settings"/);
  });

  it("has no duplicate IDs or broken explicit label targets", () => {
    const ids = [...html.matchAll(/\bid="([^"]+)"/g)].map((match) => match[1]);
    const unique = new Set(ids);
    assert.equal(unique.size, ids.length, "Duplicate HTML IDs found");
    const labels = [...html.matchAll(/<label\b[^>]*for="([^"]+)"/g)].map((match) => match[1]);
    for (const id of labels) assert.ok(ids.includes(id), `Label points to missing control: ${id}`);
  });
});
