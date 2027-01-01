/* ============================================================
   ANAXX COMMERCE, Site favicon sync
   ------------------------------------------------------------
   One job: make every page show the favicon saved in
   site_settings.favicon_url, with a <link rel="icon"> whose type
   matches the file that href actually points at.

   Why this file exists:
   - index.html / privacy.html declare the bundled default
     (assets/images/favicon.svg, type image/svg+xml). public.js used
     to swap only the href, so an uploaded JPG kept
     type="image/svg+xml", Chrome sniffs its way around that, Safari
     and Firefox can refuse the icon.
   - /admin/, /vendor.html, /apply/, /intake/ and /store.html never
     loaded public.js at all, so they kept the default SVG forever.

   How it is loaded: assets/js/config.js appends this script, and every
   page (public site, admin, vendor console, apply, intake, store)
   loads config.js. One bootstrap instead of seven <head> blocks that
   drift apart, so a new page gets the behaviour for free.

   Rules:
   - No upload saved -> the page's own default link is left alone,
     including its type.
   - Upload saved    -> href and type both come from the file: svg,
     png, jpg/jpeg, webp, gif, avif, ico, bmp, and data:image/… URLs.
   - An unrecognised extension drops the type attribute instead of
     claiming SVG: the browser then sniffs the bytes, which is correct,
     where a wrong type is a real failure.
   - public.js still writes href and leaves the old type behind; the
     observer below re-checks the type whenever the href changes, so
     that stale attribute cannot survive.
   - Cache busting is opt-in: favicon_version, when set, is appended as
     ?v=… so a replaced file at the same URL refreshes. Nothing is
     appended when the setting is empty.
   ============================================================ */
(function () {
  "use strict";

  var LINK_SELECTOR = 'link[rel~="icon"]';
  var TYPES = {
    svg: "image/svg+xml",
    png: "image/png",
    jpg: "image/jpeg",
    jpeg: "image/jpeg",
    jfif: "image/jpeg",
    webp: "image/webp",
    gif: "image/gif",
    avif: "image/avif",
    ico: "image/x-icon",
    bmp: "image/bmp"
  };

  var original = null; /* { href, type } captured before our first write */
  var applied = "";    /* the uploaded URL currently in the link */
  var booted = false;

  function typeFor(url) {
    if (!url) return "";
    var value = String(url).trim();
    var data = /^data:([^;,]+)[;,]/.exec(value);
    if (data) return data[1].toLowerCase();
    var clean = value.split("#")[0].split("?")[0];
    var dot = clean.lastIndexOf(".");
    var slash = clean.lastIndexOf("/");
    if (dot === -1 || dot < slash) return "";
    return TYPES[clean.slice(dot + 1).toLowerCase()] || "";
  }

  function withVersion(url, version) {
    if (!url) return "";
    var value = String(url).trim();
    var v = String(version == null ? "" : version).trim();
    if (!v || /^data:/i.test(value)) return value;
    return value + (value.indexOf("?") === -1 ? "?" : "&") + "v=" + encodeURIComponent(v);
  }

  function iconLink() {
    return document.querySelector(LINK_SELECTOR);
  }

  /* Replace the icon link in place so the <link> element the browser is
     already watching keeps its position in head; duplicate
     rel="icon" links are removed because browsers pick between them
     unpredictably. */
  function apply(url, version) {
    var link = iconLink();
    if (!link) return false;
    if (!original) {
      original = { href: link.getAttribute("href") || "", type: link.getAttribute("type") };
    }

    var wanted = String(url == null ? "" : url).trim();
    var href = wanted ? withVersion(wanted, version) : original.href;
    var type = wanted ? typeFor(wanted) : original.type;

    if (link.getAttribute("href") !== href) link.setAttribute("href", href);
    if (type && link.getAttribute("type") !== type) link.setAttribute("type", type);
    else if (!type && link.hasAttribute("type")) link.removeAttribute("type");

    var links = document.querySelectorAll(LINK_SELECTOR);
    for (var i = links.length - 1; i > 0; i -= 1) {
      if (links[i].parentNode) links[i].parentNode.removeChild(links[i]);
    }

    var touch = document.querySelector('link[rel="apple-touch-icon"]');
    if (touch && wanted && touch.getAttribute("href") !== href) touch.setAttribute("href", href);

    applied = wanted;
    window.__anaxxFaviconApplied = wanted;
    return true;
  }

  /* Keep the type honest for whatever href the link ends up with, which
     includes hrefs written by public.js. Setting an identical value is a
     no-op, so this cannot loop against its own mutation. */
  function syncType(link) {
    var href = link.getAttribute("href");
    if (!href) return;
    var type = typeFor(href);
    if (!type) return;
    if (link.getAttribute("type") !== type) link.setAttribute("type", type);
  }

  function watch() {
    var link = iconLink();
    if (!link || typeof MutationObserver !== "function") return;
    new MutationObserver(function (records) {
      for (var i = 0; i < records.length; i += 1) {
        if (records[i].attributeName === "href" || records[i].attributeName === "type") {
          syncType(link);
        }
      }
    }).observe(link, { attributes: true, attributeFilter: ["href", "type"] });
  }

  /* AnaxxDB is loaded by supabase-client.js, which sits after config.js in
     every page, so the client may not exist on the first tick. Wait a
     little rather than give up and leave the default icon in place. */
  function waitForDb(attempt) {
    var db = window.AnaxxDB && window.AnaxxDB.getClient && window.AnaxxDB.getClient();
    if (db) return Promise.resolve(db);
    if (attempt >= 40) return Promise.resolve(null);
    return new Promise(function (resolve) {
      setTimeout(function () { resolve(waitForDb(attempt + 1)); }, 100);
    });
  }

  function load() {
    watch();
    if (window.__anaxxFaviconLoaded) return Promise.resolve(false);
    window.__anaxxFaviconLoaded = true;
    return waitForDb(0)
      .then(function (db) {
        if (!db) return null;
        return db
          .from("site_settings")
          .select("key,value")
          .in("key", ["favicon_url", "favicon_version"]);
      })
      .then(function (res) {
        if (!res || res.error || !res.data) return false;
        var map = {};
        res.data.forEach(function (row) { if (row && row.key) map[row.key] = row.value; });
        return apply(map.favicon_url || "", map.favicon_version || "");
      })
      .catch(function () { return false; });
  }

  window.AnaxxFavicon = { apply: apply, load: load, typeFor: typeFor, refresh: load };

  if (!booted) {
    booted = true;
    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", function () { load(); });
    } else {
      load();
    }
  }
})();
