(function (root) {
  "use strict";

  function normaliseWhatsAppNumber(raw) {
    if (typeof raw !== "string" && typeof raw !== "number") return null;
    var digits = String(raw).replace(/[^\d]/g, "");
    if (!digits) return null;
    if (digits.indexOf("00") === 0) digits = digits.slice(2);
    if (digits.indexOf("0") === 0) {
      digits = "234" + digits.slice(1);
    } else if (digits.length === 10 && /^[789]/.test(digits)) {
      digits = "234" + digits;
    }
    if (digits.length < 10 || digits.length > 15 || /^0+$/.test(digits)) return null;
    var national = digits.indexOf("234") === 0 ? digits.slice(3) : digits.slice(-10);
    if (!/^[1-9]/.test(national)) return null;
    return digits;
  }

  root.ANAXXWhatsApp = root.ANAXXWhatsApp || {};
  root.ANAXXWhatsApp.normaliseWhatsAppNumber = normaliseWhatsAppNumber;
  if (typeof module === "object" && module.exports) {
    module.exports = normaliseWhatsAppNumber;
  }
})(typeof window !== "undefined" ? window : globalThis);
