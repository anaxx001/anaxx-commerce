/* ============================================================
   ANAXX COMMERCE — /apply public vendor application
   ------------------------------------------------------------
   What this file does, and nothing else:
     1. checks the required answers client-side and writes a readable
        message under the field that is wrong;
     2. inserts ONE row into public.vendor_applications (anon insert, the
        only thing the anon role is allowed to do on that table);
     3. shows a success panel that says what happens next.

   What it does NOT do: no store row, no product, no vendor row, no
   account, no auth, no publish. The insert is the whole side effect.

   If the table does not exist yet (migration 015 not applied), the form
   says so plainly instead of showing a raw database error.
   ============================================================ */
(function () {
  "use strict";

  var form, done, errorBox, submitBtn;
  var fields = {};

  function $(id) { return document.getElementById(id); }

  function trim(v) { return (v == null ? "" : String(v)).trim(); }

  /* ---------- show / clear one field error ---------- */
  var ERROR_ID = { contact_name: "contact", business_name: "business", whatsapp: "whatsapp", email: "email", description: "description" };

  function setError(name, message) {
    var input = fields[name];
    var box = $("e-" + (ERROR_ID[name] || name));
    var wrap = input ? input.closest(".field") : null;
    if (wrap) wrap.classList.toggle("bad", !!message);
    if (box) { box.textContent = message || ""; box.classList.toggle("show", !!message); }
    if (input) {
      if (message) input.setAttribute("aria-invalid", "true");
      else input.removeAttribute("aria-invalid");
    }
  }

  /* ---------- validators ---------- */
  function checkContact() {
    var v = trim(fields.contact_name.value);
    if (!v) return "Add your name so we know who to reply to.";
    if (v.length < 2) return "That looks too short, use your real name.";
    return "";
  }
  function checkBusiness() {
    var v = trim(fields.business_name.value);
    if (!v) return "Tell us the business name so we know what the store is for.";
    if (v.length < 2) return "That looks too short, use the real business name.";
    return "";
  }
  function checkWhatsapp() {
    var raw = trim(fields.whatsapp.value);
    if (!raw) return "We need a WhatsApp number to reply on.";
    var digits = raw.replace(/[\s\-().]/g, "");
    if (!/^\+?\d{7,15}$/.test(digits)) {
      return "Use digits only, with the country code. Example: +234 803 000 0000";
    }
    if (digits.charAt(0) !== "+") {
      return "Start with the country code and a +, e.g. +234, so the number works from our phone.";
    }
    return "";
  }
  function checkEmail() {
    var v = trim(fields.email.value);
    if (!v) return "";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v)) return "That email doesn't look complete. Check it, or leave it empty.";
    return "";
  }
  function checkDescription() {
    var v = trim(fields.description.value);
    if (!v) return "Tell us what you sell, one line is enough.";
    if (v.length < 10) return "A few more words, e.g. 'handmade shea butter creams and soaps'.";
    return "";
  }

  var CHECKS = {
    contact_name: checkContact,
    business_name: checkBusiness,
    whatsapp: checkWhatsapp,
    email: checkEmail,
    description: checkDescription
  };

  function validateAll() {
    var firstBad = null;
    Object.keys(CHECKS).forEach(function (name) {
      var msg = CHECKS[name]();
      setError(name, msg);
      if (msg && !firstBad) firstBad = fields[name];
    });
    return firstBad;
  }

  /* ---------- read the form ---------- */
  function plan() {
    var picked = form.querySelector('input[name="preferred_plan"]:checked');
    return picked ? picked.value : "Not sure";
  }
  function payload() {
    return {
      contact_name: trim(fields.contact_name.value),
      business_name: trim(fields.business_name.value),
      whatsapp: trim(fields.whatsapp.value),
      email: trim(fields.email.value) || null,
      category: trim(fields.category.value) || null,
      description: trim(fields.description.value),
      instagram_url: trim(fields.instagram_url.value) || null,
      tiktok_url: trim(fields.tiktok_url.value) || null,
      facebook_url: trim(fields.facebook_url.value) || null,
      other_link: trim(fields.other_link.value) || null,
      preferred_plan: plan()
      /* status and source are left to the database defaults ('new',
         'inbound'); the anon insert policy refuses anything else. */
    };
  }

  /* ---------- what went wrong, in words a business owner can act on ---------- */
  function describeFailure(err) {
    var msg = (err && (err.message || err.error_description)) || "";
    var code = (err && (err.code || "")) || "";
    var missing = code === "42P01" || code === "PGRST205" ||
      /does not exist|Could not find the table|schema cache/i.test(msg);
    if (missing) {
      return "This application form isn't switched on yet: the list it sends to hasn't been set up. Nothing was saved. Message Anaxx on WhatsApp and we'll take your details there.";
    }
    if (code === "42501" || /permission denied|row-level security/i.test(msg)) {
      return "The form couldn't save just now. Nothing was saved. Please try again in a minute, or send the same details on WhatsApp.";
    }
    if (/Failed to fetch|NetworkError|Load failed/i.test(msg)) {
      return "The connection dropped before your application was saved. Nothing was saved. Check your data and try again.";
    }
    return "Something went wrong sending this. Nothing was saved. Try once more, or send the same details on WhatsApp.";
  }

  function showError(text) {
    errorBox.textContent = text;
    errorBox.hidden = false;
    errorBox.scrollIntoView({ block: "center", behavior: "smooth" });
  }

  /* ---------- submit ---------- */
  async function onSubmit(e) {
    e.preventDefault();
    errorBox.hidden = true;
    errorBox.textContent = "";

    var bad = validateAll();
    if (bad) {
      bad.focus({ preventScroll: true });
      bad.scrollIntoView({ block: "center", behavior: "smooth" });
      return;
    }

    var status = window.AnaxxDB && window.AnaxxDB.getStatus ? window.AnaxxDB.getStatus() : "config";
    if (status !== "ok") {
      showError(status === "config"
        ? "This form can't send from this device right now (the connection settings didn't load). Nothing was saved. Message Anaxx on WhatsApp instead."
        : "This form can't send right now because a script didn't load. Nothing was saved. Message Anaxx on WhatsApp instead.");
      return;
    }

    submitBtn.setAttribute("aria-busy", "true");
    submitBtn.disabled = true;
    var label = submitBtn.textContent;
    submitBtn.textContent = "Sending…";

    try {
      var db = window.AnaxxDB.getClient();
      var res = await db.from("vendor_applications").insert([payload()]);
      if (res.error) throw res.error;

      form.hidden = true;
      done.hidden = false;
      done.focus({ preventScroll: true });
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (err) {
      showError(describeFailure(err));
      submitBtn.disabled = false;
      submitBtn.textContent = label;
    } finally {
      submitBtn.removeAttribute("aria-busy");
    }
  }

  /* ---------- theme toggle (same key as the rest of the site) ---------- */
  function initTheme() {
    var btn = $("theme-toggle");
    if (!btn) return;
    var root = document.documentElement;
    function paint() {
      var dark = root.getAttribute("data-theme") === "dark";
      btn.setAttribute("aria-pressed", dark ? "true" : "false");
      btn.setAttribute("aria-label", dark ? "Switch to light mode" : "Switch to dark mode");
      var icon = btn.querySelector(".theme-icon");
      if (icon) icon.innerHTML = dark ? '<svg class="theme-glyph theme-glyph-sun" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="3.8"/><path d="M12 2.5v2M12 19.5v2M4.2 4.2l1.4 1.4M18.4 18.4l1.4 1.4M2.5 12h2M19.5 12h2M4.2 19.8l1.4-1.4M18.4 5.6l1.4-1.4"/></svg>' : '<svg class="theme-glyph theme-glyph-moon" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19.2 15.1A7.8 7.8 0 0 1 8.9 4.8 8.2 8.2 0 1 0 19.2 15.1Z"/><path d="M16.8 4.2v3.2M15.2 5.8h3.2"/></svg>';
    }
    paint();
    btn.addEventListener("click", function () {
      var dark = root.getAttribute("data-theme") === "dark";
      if (dark) root.removeAttribute("data-theme");
      else root.setAttribute("data-theme", "dark");
      try { localStorage.setItem("anaxx-theme", dark ? "light" : "dark"); } catch (e) {}
      paint();
    });
  }

  /* ---------- boot ---------- */
  function init() {
    form = $("apply-form");
    done = $("apply-done");
    errorBox = $("apply-error");
    submitBtn = $("apply-submit");
    if (!form) return;

    fields = {
      contact_name: $("f-contact"),
      business_name: $("f-business"),
      whatsapp: $("f-whatsapp"),
      email: $("f-email"),
      category: $("f-category"),
      description: $("f-description"),
      instagram_url: $("f-instagram"),
      tiktok_url: $("f-tiktok"),
      facebook_url: $("f-facebook"),
      other_link: $("f-other")
    };

    /* clear a field's error as soon as it is answered correctly */
    Object.keys(CHECKS).forEach(function (name) {
      var el = fields[name];
      if (!el) return;
      el.addEventListener("blur", function () { setError(name, CHECKS[name]()); });
      el.addEventListener("input", function () {
        if (el.closest(".field") && el.closest(".field").classList.contains("bad")) {
          setError(name, CHECKS[name]());
        }
      });
    });

    form.addEventListener("submit", onSubmit);
    initTheme();
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
