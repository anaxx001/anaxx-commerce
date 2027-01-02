const assert = require("node:assert/strict");
const { describe, it } = require("node:test");
const { readFileSync } = require("node:fs");
const { join } = require("node:path");

const html = readFileSync(join(__dirname, "../admin/index.html"), "utf8");
const referrals = readFileSync(join(__dirname, "../assets/js/referrals-admin.js"), "utf8");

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
      "settings-business", "settings-contact",
      "settings-design", "settings-founder", "settings-offers", "settings-seo", "settings-security"
    ].sort());
    assert.doesNotMatch(html, /id="view-settings"/);
    assert.doesNotMatch(html, /data-view="settings"/);
  });

  it("gives the seven Settings destinations distinct navigation icons", () => {
    const buttons = [...html.matchAll(/<button class="nav-btn nav-btn-sub" data-view="settings-[^"]+">([\s\S]*?)<\/button>/g)];
    const icons = buttons.map((match) => (match[1].match(/<svg[\s\S]*?<\/svg>/) || [])[0]);
    assert.equal(buttons.length, 7);
    assert.equal(new Set(icons).size, 7);
  });

  it("places Prospects with the dynamically inserted Growth navigation group", () => {
    const applications = html.indexOf('data-view="applications"');
    const prospects = html.indexOf('data-view="prospects"');
    const internal = html.indexOf('>Internal</p>');
    assert.ok(applications >= 0 && prospects > applications && internal > prospects);
    assert.match(referrals, /\$\("#nav-prospects",sidebar\)/);
  });

  it("has no duplicate IDs or broken explicit label targets", () => {
    const ids = [...html.matchAll(/\bid="([^"]+)"/g)].map((match) => match[1]);
    const unique = new Set(ids);
    assert.equal(unique.size, ids.length, "Duplicate HTML IDs found");
    const labels = [...html.matchAll(/<label\b[^>]*for="([^"]+)"/g)].map((match) => match[1]);
    for (const id of labels) assert.ok(ids.includes(id), `Label points to missing control: ${id}`);
  });
});
