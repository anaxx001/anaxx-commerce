/* Anaxx Commerce — appearance bootstrap.
   Extracted from an inline <script> so the Content-Security-Policy in
   _headers can keep script-src 'self' without 'unsafe-inline'.
   Runs synchronously in <head>, before the stylesheets paint, so the visitor's
   light/dark choice is already on <html> at first paint: no flash.

   This is the VISITOR APPEARANCE preference. It is a separate concern from the
   selected website theme, which lives in the site_settings record and is
   applied as data-site-theme by public.js. Storage keys are separate
   ("anaxx-theme" here, "public_site_theme" in the database), so changing one
   never clears the other. */
(function () {
  var KEY = "anaxx-theme";
  var root = document.documentElement;
  root.classList.add("js");

  function systemDark() {
    try { return !!(window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches); }
    catch (e) { return false; }
  }
  function stored() {
    try {
      var v = localStorage.getItem(KEY);
      return v === "light" || v === "dark" ? v : null;
    } catch (e) { return null; }
  }
  function paint(v, source) {
    root.setAttribute("data-theme", v);
    root.setAttribute("data-appearance", v);
    root.setAttribute("data-appearance-source", source);
  }

  var had = stored();
  paint(had || (systemDark() ? "dark" : "light"), had ? "visitor" : "system");

  // While the visitor has not chosen, keep following the operating system.
  try {
    var mq = window.matchMedia("(prefers-color-scheme: dark)");
    var onChange = function () { if (!stored()) paint(systemDark() ? "dark" : "light", "system"); };
    if (mq.addEventListener) mq.addEventListener("change", onChange);
    else if (mq.addListener) mq.addListener(onChange);
  } catch (e) {}

  // Single writer used by the public toggle and the admin console, so both
  // write the same key with validated values.
  window.AnaxxAppearance = {
    get: function () { return root.getAttribute("data-theme") === "dark" ? "dark" : "light"; },
    set: function (v) {
      var next = v === "dark" ? "dark" : "light";
      try { localStorage.setItem(KEY, next); } catch (e) {}
      paint(next, "visitor");
      return next;
    },
    clear: function () {
      try { localStorage.removeItem(KEY); } catch (e) {}
      paint(systemDark() ? "dark" : "light", "system");
    }
  };
})();
