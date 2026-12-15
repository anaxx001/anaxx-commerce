const assert = require("node:assert/strict");
const { describe, it } = require("node:test");
const normaliseWhatsAppNumber = require("../assets/js/whatsapp-number.js");

describe("admin WhatsApp number normalisation", () => {
  it("normalises local and international Nigerian formats", () => {
    assert.equal(normaliseWhatsAppNumber("0703 123 4567"), "2347031234567");
    assert.equal(normaliseWhatsAppNumber("7031234567"), "2347031234567");
    assert.equal(normaliseWhatsAppNumber("+234 703 123 4567"), "2347031234567");
    assert.equal(normaliseWhatsAppNumber("2347031234567"), "2347031234567");
  });

  it("rejects malformed, too-short, and all-zero values", () => {
    for (const value of ["", "abc", "12345", "0000000000", "000000000000"]) {
      assert.equal(normaliseWhatsAppNumber(value), null, value);
    }
  });
});
