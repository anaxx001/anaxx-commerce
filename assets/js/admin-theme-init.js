/* Admin-only first-paint theme bootstrap.
   Site theme is distinct from the visitor's light/dark preference. The last
   confirmed setting is cached locally so the console never paints Forest &
   Cream as a temporary fallback while Supabase settings are loading. */
(function () {
  var root = document.documentElement;
  var KEY = "anaxx-admin-site-theme";
  var allowed = ["legacy-presets", "copper-gold", "off-white-deep-night"];
  function validHex(value, fallback) {
    var v = String(value || "").trim();
    return /^#[0-9a-f]{6}$/i.test(v) ? v : fallback;
  }
  var activePalette = {};
  function updateMeta(theme, palette) {
    var dark = root.getAttribute("data-theme") === "dark";
    var lightColors = { "copper-gold": "#FAF7F1", "off-white-deep-night": "#F4F6F8" };
    var darkColors = { "copper-gold": "#14120E", "off-white-deep-night": "#090D12" };
    var color = theme === "legacy-presets"
      ? validHex(dark ? palette.primary : palette.bg, dark ? "#1E3A2F" : "#F4F1E8")
      : (dark ? darkColors[theme] : lightColors[theme]);
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute("content", color);
  }
  function paint(theme, palette, persist) {
    if (allowed.indexOf(theme) < 0) theme = "copper-gold";
    palette = palette && typeof palette === "object" ? palette : {};
    root.setAttribute("data-site-theme", theme);
    var keys = ["primary", "secondary", "accent", "bg", "surface"];
    var vars = ["--admin-site-primary", "--admin-site-secondary", "--admin-site-accent", "--admin-site-bg", "--admin-site-surface"];
    if (theme === "legacy-presets") {
      var defaults = ["#1E3A2F", "#2F6B4F", "#A8C3A0", "#F4F1E8", "#FFFFFF"];
      vars.forEach(function (key, i) {
        root.style.setProperty(key, validHex(palette[keys[i]], defaults[i]));
      });
    } else {
      vars.forEach(function (key) { root.style.removeProperty(key); });
    }
    activePalette = palette;
    updateMeta(theme, activePalette);
    if (persist) {
      try { localStorage.setItem(KEY, JSON.stringify({ theme: theme, palette: palette })); } catch (e) {}
    }
  }
  var cached = null;
  try { cached = JSON.parse(localStorage.getItem(KEY) || "null"); } catch (e) {}
  if (cached && cached.theme) paint(cached.theme, cached.palette, false);
  else paint("copper-gold", {}, false);
  var observer = typeof MutationObserver === "function" ? new MutationObserver(function () {
    updateMeta(root.getAttribute("data-site-theme") || "copper-gold", activePalette);
  }) : null;
  if (observer) observer.observe(root, { attributes: true, attributeFilter: ["data-theme"] });
  window.AnaxxAdminTheme = {
    refresh: function () { updateMeta(root.getAttribute("data-site-theme") || "copper-gold", activePalette); },
    apply: function (theme, settings) {
      settings = settings || {};
      paint(theme, {
        primary: settings.brand_primary,
        secondary: settings.brand_secondary,
        accent: settings.brand_accent,
        bg: settings.brand_bg,
        surface: settings.brand_surface
      }, true);
    }
  };
})();
