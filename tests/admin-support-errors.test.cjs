const assert = require("node:assert/strict");
const { describe, it } = require("node:test");
const { readFileSync } = require("node:fs");
const { join } = require("node:path");

const source = readFileSync(join(__dirname, "../assets/js/admin.js"), "utf8");

describe("admin support inbox load errors", () => {
  it("keeps vendor support query failures visible after rendering", () => {
    assert.match(source, /cache\.supportTicketsError = err\.message/);
    assert.match(source, /if \(cache\.supportTicketsError\)/);
    assert.match(source, /Could not load vendor support:/);
  });

  it("keeps client support query failures visible after rendering", () => {
    assert.match(source, /cache\.clientSupportTicketsError = err\.message/);
    assert.match(source, /if \(cache\.clientSupportTicketsError\)/);
    assert.match(source, /Could not load client support:/);
  });
});
