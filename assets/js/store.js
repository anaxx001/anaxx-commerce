/* ============================================================
   ANAXX COMMERCE — Vendor storefront renderer (store.html)
   ------------------------------------------------------------
   Reads ONE store by slug from ?s=slug out of public.stores and
   public.store_products using the public (anon) key. Row Level
   Security does the access control: an anonymous visitor can only
   read live stores and their visible products, so this file never
   has to trust itself. A signed-in admin sees drafts too, because
   admin_users have full access under RLS.

   States:
     no slug            -> "no store selected"
     store missing /
     not live (anon)    -> "this store isn't published yet"
     live               -> full storefront
   ============================================================ */
(function () {
  "use strict";

  var root = document.getElementById("store-root");
  var previewStrip = document.getElementById("store-preview-strip");
  var footerName = document.getElementById("store-footer-name");

  /* ---------- helpers ---------- */
  function esc(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }

  /* Same map the storefront runtime formats with (src/lib/format.ts). Keep it in
     step: a code missing here rendered as "KES 22,500" in this console while the
     storefront said "KSh 22,500", so the same price read two ways in one flow. */
  var MONEY_SYMBOLS = { NGN: "\u20a6", USD: "$", GBP: "\u00a3", EUR: "\u20ac", GHS: "GH\u20b5", KES: "KSh", ZAR: "R", CAD: "CA$", AED: "AED " };
  function money(value, currency) {
    if (value === null || value === undefined || value === "") return "";
    var n = Number(value);
    if (isNaN(n)) return esc(String(value));
    var c = (currency || "NGN").toUpperCase();
    var sym = MONEY_SYMBOLS[c] || c + " ";
    var body = n.toLocaleString("en-NG", { minimumFractionDigits: 0, maximumFractionDigits: 2 });
    return sym + body;
  }

  function waDigits(num) {
    var d = String(num || "").replace(/[^0-9]/g, "");
    if (!d) return "";
    /* local Nigerian numbers: 0803... -> 234803... */
    if (d.charAt(0) === "0" && d.length === 11) d = "234" + d.slice(1);
    return d;
  }

  function initials(name) {
    var parts = String(name || "").trim().split(/\s+/).filter(Boolean);
    if (!parts.length) return "?";
    return (parts[0].charAt(0) + (parts[1] ? parts[1].charAt(0) : "")).toUpperCase();
  }

  var WA_ICON = '<svg viewBox="0 0 24 24" width="19" height="19" aria-hidden="true" focusable="false"><path fill="currentColor" d="M17.47 14.38c-.3-.15-1.76-.87-2.03-.97-.27-.1-.47-.15-.67.15-.2.3-.77.97-.94 1.17-.17.2-.35.22-.65.07-.3-.15-1.13-.42-2.15-1.33-.79-.71-1.33-1.58-1.48-1.88-.15-.3-.02-.46.13-.61.13-.13.3-.35.45-.52.15-.17.2-.3.3-.5.1-.2.05-.37-.02-.52-.07-.15-.67-1.62-.92-2.22-.24-.58-.49-.5-.67-.51h-.57c-.2 0-.52.07-.79.37-.27.3-1.04 1.02-1.04 2.48s1.06 2.88 1.21 3.08c.15.2 2.09 3.19 5.06 4.47.71.31 1.26.49 1.69.63.71.23 1.36.19 1.87.12.57-.09 1.76-.72 2.01-1.42.25-.7.25-1.29.17-1.42-.07-.12-.27-.2-.57-.35zM12.04 2C6.58 2 2.13 6.45 2.13 11.91c0 1.75.46 3.46 1.32 4.96L2 22l5.25-1.38c1.45.79 3.08 1.21 4.75 1.21h.01c5.46 0 9.91-4.45 9.91-9.91 0-2.65-1.03-5.14-2.9-7.01C17.15 3.03 14.66 2 12.04 2zm0 1.67c2.21 0 4.29.86 5.85 2.42 1.56 1.56 2.42 3.64 2.42 5.85 0 4.56-3.71 8.27-8.28 8.27-1.55 0-3.06-.43-4.38-1.25l-.31-.19-3.12.82.83-3.04-.2-.32a8.23 8.23 0 0 1-1.26-4.39c0-4.56 3.71-8.27 8.28-8.27z"/></svg>';

  /* ---------- head meta kept in step with the store ---------- */
  function setMeta(store) {
    var title = store ? (store.name + (store.tagline ? " \u2014 " + store.tagline : " \u2014 Online store")) : "Store \u2014 Anaxx Commerce";
    document.title = title;
    var desc = store
      ? (store.tagline || ("Shop " + store.name + " online. Order on WhatsApp."))
      : "An online store powered by Anaxx Commerce.";
    var m = document.querySelector('meta[name="description"]');
    if (m) m.setAttribute("content", desc.slice(0, 300));
    var ot = document.querySelector('meta[property="og:title"]');
    if (ot) ot.setAttribute("content", title);
    var od = document.querySelector('meta[property="og:description"]');
    if (od) od.setAttribute("content", desc.slice(0, 300));
    if (store && store.logo_url) {
      var fav = document.createElement("link");
      fav.rel = "icon";
      fav.href = store.logo_url;
      document.head.appendChild(fav);
    }
  }

  /* ---------- state screens ---------- */
  function renderState(opts) {
    var btn = opts.cta
      ? '<a class="store-state-link" href="' + esc(opts.cta.href) + '">' + esc(opts.cta.label) + "</a>"
      : "";
    root.innerHTML =
      '<div class="container store-state">' +
        '<div class="store-state-card">' +
          '<div class="store-state-badge" aria-hidden="true">' + esc(opts.mark || "A") + "</div>" +
          "<h1>" + esc(opts.title) + "</h1>" +
          "<p>" + opts.body + "</p>" +
          btn +
        "</div>" +
      "</div>";
  }

  function notPublished() {
    renderState({
      mark: "\u2014",
      title: "This store isn\u2019t published yet",
      body: "The owner is still setting things up. Check back soon, or ask them to send you the link once it\u2019s live."
    });
  }

  function notFound() {
    renderState({
      mark: "?",
      title: "We couldn\u2019t find that store",
      body: "This link may be wrong or the store may have been removed. Ask the owner to send the link again."
    });
  }

  function noSlug() {
    renderState({
      mark: "A",
      title: "No store selected",
      body: "Open a store link that ends in <code>?s=store-name</code>.",
      cta: { href: "index.html", label: "Go to Anaxx Commerce" }
    });
  }

  function broken() {
    renderState({
      mark: "!",
      title: "This store can\u2019t load right now",
      body: "The catalogue didn\u2019t come through. Refresh in a moment, or contact the store owner directly."
    });
  }

  /* ---------- product card ---------- */
  function productCard(store, p) {
    var price = money(p.price, p.currency || store.currency);
    var was = p.price_was && Number(p.price_was) > Number(p.price);
    var wasTxt = was ? money(p.price_was, p.currency || store.currency) : "";
    var off = "";
    if (was && Number(p.price) > 0) {
      var pct = Math.round((1 - Number(p.price) / Number(p.price_was)) * 100);
      if (pct >= 5) off = '<span class="store-price-off">' + pct + "% off</span>";
    }

    var stock = p.stock_status || "in_stock";
    var stockTxt = stock === "sold_out" ? "Sold out" : stock === "low_stock" ? "Low stock" : "In stock";
    var stockCls = stock === "sold_out" ? "out" : stock === "low_stock" ? "low" : "in";

    var flag = "";
    if (p.__hidden) flag = '<span class="store-flag hidden-flag">Hidden</span>';
    else if (stock === "sold_out") flag = '<span class="store-flag sold-flag">Sold out</span>';

    var media = p.image_url
      ? '<div class="store-media"><img src="' + esc(p.image_url) + '" alt="' + esc(p.name) + '" width="480" height="360" loading="lazy" decoding="async">' + flag + "</div>"
      : '<div class="store-media"><span class="store-media-fallback" aria-hidden="true">' + esc(initials(p.name)) + "</span>" + flag + "</div>";

    var num = waDigits(store.whatsapp_number);
    var wa = "";
    if (stock === "sold_out") {
      wa = '<span class="store-wa" aria-disabled="true">Sold out</span>';
    } else if (num) {
      var msg = "Hello " + (store.name || "there") + ", I\u2019d like to order " +
        p.name + (price ? " (" + price + ")" : "") + " from your store.";
      var href = "https://wa.me/" + num + "?text=" + encodeURIComponent(msg);
      wa = '<a class="store-wa" href="' + esc(href) + '" target="_blank" rel="noopener" ' +
        'aria-label="Order ' + esc(p.name) + ' on WhatsApp">' + WA_ICON + "<span>Order on WhatsApp</span></a>";
    } else {
      wa = '<p class="store-wa-note">WhatsApp ordering isn\u2019t set up for this store yet.</p>';
    }

    return '<article class="store-card" id="p-' + esc(p.id) + '">' +
      media +
      '<div class="store-body">' +
        '<h3 class="store-prod-name">' + esc(p.name) + "</h3>" +
        (p.description ? '<p class="store-prod-desc">' + esc(p.description) + "</p>" : "") +
        '<div class="store-price-row">' +
          '<span class="store-price">' + (price || "Ask for price") + "</span>" +
          (wasTxt ? '<span class="store-price-was">' + wasTxt + "</span>" : "") +
          off +
        "</div>" +
        '<span class="store-stock ' + stockCls + '">' + stockTxt + "</span>" +
        wa +
      "</div>" +
    "</article>";
  }

  /* ---------- full store ---------- */
  function renderStore(store, products, isAdmin) {
    var visible = products.filter(function (p) { return p.is_visible !== false; });
    var list = isAdmin ? products : visible;
    var hiddenCount = products.length - visible.length;

    setMeta(store);
    if (footerName) footerName.textContent = store.name;

    var isPublicLive = store.status === "live";
    if (isAdmin && !isPublicLive) {
      previewStrip.hidden = false;
      previewStrip.innerHTML = "<span>Preview \u2014 this store is <strong>" + esc(store.status) +
        "</strong>, so it is not public yet. Only you can see this page.</span>";
    }

    var wa = waDigits(store.whatsapp_number);
    var hero =
      '<section class="store-hero">' +
        '<div class="container store-hero-inner">' +
          (store.logo_url
            ? '<img class="store-logo-lg" src="' + esc(store.logo_url) + '" alt="' + esc(store.name) + ' logo" width="84" height="84" decoding="async">'
            : '<div class="store-logo-fallback" aria-hidden="true">' + esc(initials(store.name)) + "</div>") +
          "<h1 class=\"store-name\">" + esc(store.name) + "</h1>" +
          (store.tagline ? '<p class="store-tagline">' + esc(store.tagline) + "</p>" : "") +
          '<div class="store-hero-meta">' +
            '<span class="store-chip">' + list.length + (list.length === 1 ? " item" : " items") + "</span>" +
            (wa ? '<span class="store-chip">Orders on WhatsApp</span>' : "") +
            (isAdmin && hiddenCount ? '<span class="store-chip">' + hiddenCount + " hidden</span>" : "") +
          "</div>" +
        "</div>" +
      "</section>";

    var body;
    if (!list.length) {
      body = '<section class="store-section"><div class="container">' +
        '<div class="store-state-card"><div class="store-state-badge" aria-hidden="true">0</div>' +
        "<h1>Nothing on the shelf yet</h1>" +
        "<p>This store hasn\u2019t added any products. Check back soon.</p></div></div></section>";
    } else {
      /* group by category only when at least one product has one */
      var hasCats = list.some(function (p) { return p.category && String(p.category).trim(); });
      var html = "";
      if (hasCats) {
        var order = [];
        var groups = {};
        list.forEach(function (p) {
          var key = (p.category && String(p.category).trim()) || "More";
          if (!groups[key]) { groups[key] = []; order.push(key); }
          groups[key].push(p);
        });
        /* uncategorised last */
        order.sort(function (a, b) { return a === "More" ? 1 : b === "More" ? -1 : 0; });
        html = order.map(function (key) {
          return '<div class="store-cat">' +
            '<h2 class="store-cat-title">' + esc(key) + "</h2>" +
            '<div class="store-grid">' + groups[key].map(function (p) { return productCard(store, p); }).join("") + "</div>" +
          "</div>";
        }).join("");
      } else {
        html = '<div class="store-grid">' + list.map(function (p) { return productCard(store, p); }).join("") + "</div>";
      }
      body = '<section class="store-section"><div class="container">' +
        '<div class="store-section-head"><h2>' + (hasCats ? "Shop by category" : "Products") + "</h2>" +
        '<span class="store-count">' + list.length + (list.length === 1 ? " product" : " products") + "</span></div>" +
        html +
      "</div></section>";
    }

    root.innerHTML = hero + body;

    /* broken product images fall back to the initials tile instead of a gap */
    Array.prototype.forEach.call(root.querySelectorAll(".store-media img"), function (img) {
      img.addEventListener("error", function () {
        var box = img.parentNode;
        if (!box) return;
        img.remove();
        if (!box.querySelector(".store-media-fallback")) {
          var fb = document.createElement("span");
          fb.className = "store-media-fallback";
          fb.setAttribute("aria-hidden", "true");
          var card = box.closest(".store-card");
          var nm = card ? (card.querySelector(".store-prod-name") || {}).textContent || "" : "";
          fb.textContent = initials(nm || "");
          box.insertBefore(fb, box.firstChild);
        }
      });
    });

    /* admin preview deep-link: #p-<id> scrolls to that product */
    if (location.hash && location.hash.indexOf("#p-") === 0) {
      var el = document.getElementById(location.hash.slice(1));
      if (el) {
        el.classList.add("is-target");
        el.scrollIntoView({ behavior: "smooth", block: "center" });
      }
    }
  }

  /* ---------- boot ---------- */
  function getSlug() {
    try {
      var q = new URLSearchParams(location.search);
      var s = q.get("s") || q.get("slug") || q.get("store");
      if (s) return String(s).trim().toLowerCase();
    } catch (e) {}
    /* also support /store/<slug> style paths if someone rewrites to store.html */
    var m = location.pathname.match(/\/store\/([^/]+)\/?$/);
    if (m) return decodeURIComponent(m[1]).toLowerCase();
    return "";
  }

  async function isAdmin() {
    try {
      var db = window.AnaxxDB.getClient();
      if (!db) return false;
      var s = await db.auth.getSession();
      var session = s && s.data && s.data.session;
      if (!session || !session.user) return false;
      var r = await db.from("admin_users").select("user_id").eq("user_id", session.user.id).maybeSingle();
      return !!(r && r.data);
    } catch (e) {
      return false;
    }
  }

  async function boot() {
    var slug = getSlug();
    if (!slug) return noSlug();

    var db = window.AnaxxDB && window.AnaxxDB.getClient();
    if (!db) return broken();

    var admin = await isAdmin();

    var storeRes;
    try {
      storeRes = await db.from("stores").select("*").eq("slug", slug).maybeSingle();
    } catch (e) {
      return broken();
    }
    if (storeRes.error) {
      /* 406/PGRST116 = no row for maybeSingle; anything else is a real failure */
      if (String(storeRes.error.code || "").indexOf("PGRST") === 0 || /0 rows|multiple/i.test(storeRes.error.message || "")) {
        return admin ? notFound() : notPublished();
      }
      return broken();
    }

    var store = storeRes.data;
    if (!store) return admin ? notFound() : notPublished();

    var isLive = store.status === "live";
    if (!isLive && !admin) return notPublished();

    var prodRes;
    try {
      var q = db.from("store_products").select("*").eq("store_id", store.id);
      if (!admin) q = q.eq("is_visible", true);
      prodRes = await q.order("sort_order", { ascending: true }).order("created_at", { ascending: true });
    } catch (e) {
      return broken();
    }
    if (prodRes.error) return broken();

    var products = (prodRes.data || []).map(function (p) {
      p.__hidden = p.is_visible === false;
      return p;
    });

    renderStore(store, products, admin);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }
})();
