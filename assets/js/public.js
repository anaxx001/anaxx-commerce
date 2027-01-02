/* ============================================================
   ANAXX COMMERCE — Public site renderer v2
   - Dynamic section ordering + admin-created sections
   - Global design controls (CSS variables)
   - Private draft preview for signed-in admin (?preview=draft)
   - Enquiry honeypot + rate limiting
   ============================================================ */
(function () {
  "use strict";
  /* line icons, drawn inline so they inherit the copper colour and stay
     sharp on phones. No emoji: mixed emoji + glyphs looked unfinished. */
  var SVG = function (d, extra) {
    return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"' + (extra || "") + ">" + d + "</svg>";
  };
  var ICONS = {
    store: SVG('<path d="M3 9.5 4.6 4h14.8L21 9.5"/><path d="M4 9.5V20h16V9.5"/><path d="M3 9.5a3 3 0 0 0 6 0 3 3 0 0 0 6 0 3 3 0 0 0 6 0"/><path d="M9.5 20v-5.5h5V20"/>'),
    grid: SVG('<rect x="3" y="3" width="7.5" height="7.5" rx="1.5"/><rect x="13.5" y="3" width="7.5" height="7.5" rx="1.5"/><rect x="3" y="13.5" width="7.5" height="7.5" rx="1.5"/><rect x="13.5" y="13.5" width="7.5" height="7.5" rx="1.5"/>'),
    chat: SVG('<path d="M21 11.5a8.4 8.4 0 0 1-9 8.4 9.7 9.7 0 0 1-3.6-.7L3 21l1.8-4.7A8.3 8.3 0 0 1 3.6 11.5 8.4 8.4 0 0 1 12 3.1a8.4 8.4 0 0 1 9 8.4Z"/><path d="M8.5 11.5h.01M12 11.5h.01M15.5 11.5h.01"/>'),
    edit: SVG('<path d="M4 20h4l10.5-10.5a2.1 2.1 0 0 0-3-3L5 17v3Z"/><path d="M14.5 6.5 17.5 9.5"/>'),
    shield: SVG('<path d="M12 3 5 6v6c0 4.4 3 8 7 9 4-1 7-4.6 7-9V6l-7-3Z"/><path d="m9.2 12.2 2 2 3.6-4"/>'),
    globe: SVG('<circle cx="12" cy="12" r="9"/><path d="M3.2 9.5h17.6M3.2 14.5h17.6"/><path d="M12 3c2.4 2.5 3.6 5.5 3.6 9s-1.2 6.5-3.6 9c-2.4-2.5-3.6-5.5-3.6-9S9.6 5.5 12 3Z"/>'),
    sparkle: SVG('<path d="M12 3.5 13.8 9l5.5 1.8-5.5 1.9L12 18.2 10.2 12.7 4.7 10.8 10.2 9 12 3.5Z"/>'),
    box: SVG('<path d="m12 3 8 4.2v9.6L12 21l-8-4.2V7.2L12 3Z"/><path d="m4.3 7.3 7.7 4 7.7-4M12 21v-9.7"/>'),
    truck: SVG('<path d="M3 7h10v9H3zM13 10h4.5L21 13.4V16h-8z"/><circle cx="7" cy="18.5" r="1.8"/><circle cx="17.5" cy="18.5" r="1.8"/>'),
    heart: SVG('<path d="M12 20s-7.5-4.6-7.5-9.4A4.1 4.1 0 0 1 12 7.6a4.1 4.1 0 0 1 7.5 3C19.5 15.4 12 20 12 20Z"/>')
  };
  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function toast(msg) { var t = $("#toast"); if (!t) return; t.textContent = msg; t.classList.add("show"); setTimeout(function () { t.classList.remove("show"); }, 3200); }
  function icon(name) { return ICONS[name] || "✦"; }
  function isPreviewMode() { return /[?&]preview=draft/.test(window.location.search); }

  var state = { settings: {}, nav: [], services: [], portfolio: [], pricing: [], faqs: [], testimonials: [], socials: [], sections: [], preview: false, fromDb: false };

  var DESIGN_DEFAULTS = { brand_primary: "#1C1B18", brand_secondary: "#A67C44", brand_accent: "#C9A96A", brand_bg: "#FAF7F1", brand_surface: "#FFFFFF", heading_font: "serif", body_font: "sans", button_style: "pill", border_radius: "20" };
  var FONT_MAP = {
    serif: '"Playfair Display",Georgia,"Times New Roman",serif',
    sans: '-apple-system,BlinkMacSystemFont,"Segoe UI",Inter,Roboto,Arial,sans-serif',
    elegant: 'Georgia,"Times New Roman",serif',
    modern: '"Segoe UI",Inter,Roboto,Arial,sans-serif'
  };

  var PUBLIC_THEME_PALETTES = {
    "copper-gold": {
      light: { primary: "#1C1B18", secondary: "#A67C44", accent: "#C9A96A", bg: "#FAF7F1", surface: "#FFFFFF" },
      dark:  { primary: "#1C1B18", secondary: "#C08350", accent: "#E8BD91", bg: "#FAF7F1", surface: "#FFFFFF" }
    },
    /* "off-white-deep-night" is deliberately absent. It used to carry a
       slate-blue palette plus a second set of dark --ivory/--ink values that
       were pushed as inline styles on <html>, which beat every stylesheet and
       is why half the site stayed on the old palette. That theme now owns its
       colours entirely in assets/css/tokens.css, so nothing here may write
       palette values for it. See applyDesign below. */
  };
  function applyDesign(s) {
    var root = document.documentElement.style;
    var themeKey = ["legacy-presets","off-white-deep-night"].indexOf(s.public_site_theme) >= 0 ? s.public_site_theme : "copper-gold";
    var mode = document.documentElement.getAttribute("data-theme") === "dark" ? "dark" : "light";
    if (themeKey === "off-white-deep-night") {
      /* Single source of truth: stylesheets only. Clear anything a previous
         theme wrote inline so it cannot outrank tokens.css. */
      ["--brand-primary","--brand-secondary","--brand-accent","--brand-bg","--brand-surface",
       "--ivory","--ivory-2","--sand","--charcoal","--ink","--line","--white","--muted",
       "--shadow","--shadow-lg","--heading-font","--body-font","--card-radius","--btn-radius"]
        .forEach(function (key) { root.removeProperty(key); });
      document.documentElement.setAttribute("data-site-theme", themeKey);
      return;
    }
    var palette = themeKey === "legacy-presets" ? {
      primary: s.brand_primary || "#1E3A2F",
      secondary: s.brand_secondary || "#2F6B4F",
      accent: s.brand_accent || "#A8C3A0",
      bg: s.brand_bg || "#F4F1E8",
      surface: s.brand_surface || "#FFFFFF"
    } : PUBLIC_THEME_PALETTES[themeKey][mode];
    document.documentElement.setAttribute("data-site-theme", themeKey);
    root.setProperty("--brand-primary", palette.primary);
    root.setProperty("--brand-secondary", palette.secondary);
    root.setProperty("--brand-accent", palette.accent);
    root.setProperty("--brand-bg", palette.bg);
    root.setProperty("--brand-surface", palette.surface);
    /* Only Copper Gold and the presets reach here; Off-White / Deep Night
       returned above. The old twin of this block also carried a second
       Off-White/Deep Night palette and font stack that could never run but
       read as a second source of truth, so it is gone. */
    ["--ivory","--ivory-2","--sand","--charcoal","--ink","--line","--white","--muted","--shadow","--shadow-lg"].forEach(function (key) { root.removeProperty(key); });
    root.setProperty("--heading-font", FONT_MAP[s.heading_font] || FONT_MAP.serif);
    root.setProperty("--body-font", FONT_MAP[s.body_font] || FONT_MAP.sans);
    var radius = s.border_radius == null || s.border_radius === "" ? DESIGN_DEFAULTS.border_radius : s.border_radius;
    root.setProperty("--card-radius", radius + "px");
    var btnRadius = s.button_style === "square" ? "6px" : s.button_style === "rounded" ? "12px" : "999px";
    root.setProperty("--btn-radius", btnRadius);
  }

  /* ---------- Date-scoped offers (site_settings.offer_schedule) ----------
     The strip, the pricing offer line, both price ranges and the countdown
     target are all decided here from the clock, in West Africa Time, so the
     Christmas -> new year -> standard switch happens with nobody present.
     Missing, empty or unparseable data resolves to state.offer === null, which
     leaves the hand-written fallback markup in index.html exactly as it is. */
  function parseSchedule(raw) {
    if (!raw) return null;
    var val = raw;
    if (typeof val === "string") {
      var text = val.trim();
      if (!text) return null;
      try { val = JSON.parse(text); } catch (e) { return null; }
    }
    if (!val || typeof val !== "object") return null;
    if (!Array.isArray(val.periods) || !val.periods.length) return null;
    return val;
  }

  /* Proof/preview hook: ?offer_at=<ISO instant> shows the site as it will look
     at that instant. Only honoured for a signed-in admin on ?preview=draft, so
     a public visitor can never be shown a price that is not real. */
  function offerPreviewClock() {
    if (!state.preview) return null;
    var m = /[?&]offer_at=([^&]+)/.exec(window.location.search);
    if (!m) return null;
    var raw = decodeURIComponent(m[1]);
    var t = AnaxxOffers.toInstant(raw);
    return isNaN(t) ? null : t;
  }

  function resolveOffer() {
    state.offer = null;
    state.offerSource = "fallback";
    if (typeof AnaxxOffers === "undefined") return;
    var schedule = parseSchedule(state.settings ? state.settings.offer_schedule : null);
    if (!schedule) return;
    state.offerSource = "schedule";
    var override = offerPreviewClock();
    if (override !== null) state.offerSource = "schedule-preview";
    var nowMs = override !== null ? override : Date.now();
    state.offer = AnaxxOffers.resolve(schedule, nowMs);
  }

  function applyOffer() {
    if (typeof AnaxxOffers === "undefined") return;
    AnaxxOffers.applyToDom(state.offer, document);
    /* The countdown module ran on page load against the fallback deadline;
       tell it to re-read data-deadline now that the real target is known. */
    if (state.offer && state.offer.strip.show && state.offer.strip.countdown) {
      try { document.dispatchEvent(new CustomEvent("anaxx:offerchange", { detail: state.offer })); } catch (e) {}
    }
  }

  function applySettings(rawSettings) {
    var s = rawSettings || {};
    state.settings = s;
    applyDesign(s);
    /* Preserve each standalone case-study page's own title and description. */
    if (!document.body.getAttribute("data-page")) {
      document.title = s.seo_title || s.business_name || "Anaxx Commerce";
      var meta = $('meta[name="description"]'); if (meta && s.seo_description) meta.setAttribute("content", s.seo_description);
      var ogt = $('meta[property="og:title"]'); if (ogt && s.seo_title) ogt.setAttribute("content", s.seo_title);
      var ogd = $('meta[property="og:description"]'); if (ogd && s.seo_description) ogd.setAttribute("content", s.seo_description);
      var ogi = $('meta[property="og:image"]'); if (ogi && s.og_image_url) ogi.setAttribute("content", s.og_image_url);
      var twi = $('meta[name="twitter:image"]'); if (twi && s.og_image_url) twi.setAttribute("content", s.og_image_url);
    }
    if (s.favicon_url) { var f = $('link[rel="icon"]'); if (f && f.href !== s.favicon_url) f.setAttribute("href", s.favicon_url); }
    var brand = $("#brand-name"); if (brand) brand.textContent = s.business_name || "Anaxx Commerce";
    var logo = $("#brand-logo");
    /* The current brand mark is declared and preloaded in the HTML, so visitors
       see the approved logo before settings finish loading. Only swap it when
       the saved setting points to a genuinely different uploaded logo. */
    var bundledLockup = /anaxx-logo(-sm)?\.jpg$/.test(s.logo_url || "");
    if (logo && s.logo_url && !bundledLockup && logo.src !== s.logo_url) {
      logo.removeAttribute("srcset"); logo.removeAttribute("sizes");
      logo.src = s.logo_url; logo.style.display = "block";
    } else if (logo && logo.getAttribute("src")) {
      logo.style.display = "block";
    }
    var tag = $("#brand-tagline"); if (tag) tag.textContent = s.tagline || "";
    var foot = $("#footer-brand"); if (foot) foot.textContent = s.business_name || "Anaxx Commerce";
    var footTag = $("#footer-tagline"); if (footTag) footTag.textContent = s.tagline || "";
    /* WhatsApp controls are hardcoded in the markup to wa.me/2349049787588,
       so they work with no JS, no settings and no admin data. The settings
       number may only REPLACE that href when one is actually stored — it
       must never hide the buttons again (that was the broken-button bug:
       seed.js ships whatsapp_number:"", which hid every control). */
    var waBtns = [$("#header-whatsapp-btn")].filter(Boolean);
    if (waBtns.length && s.whatsapp_number) {
      var num = String(s.whatsapp_number).replace(/[^0-9]/g, "");
      var waHref = "https://wa.me/" + num + "?text=" + encodeURIComponent("Hello " + (s.business_name || "Anaxx Commerce") + ", I'd like to enquire about an online store.");
      waBtns.forEach(function (b) { b.href = waHref; });
    }
    var offerCtas = document.querySelectorAll("[data-wa-cta]");
    if (offerCtas.length && s.whatsapp_number) {
      var offerNum = String(s.whatsapp_number).replace(/[^0-9]/g, "");
      /* The prefilled message follows whichever offer is live, so a visitor
         arriving in January never opens WhatsApp with the Christmas wording.
         With no schedule stored it stays on the Christmas text (fallback). */
      var offerMsg = state.offer && state.offer.strip && state.offer.strip.ctaMessage
        ? state.offer.strip.ctaMessage
        : (state.offer && state.offer.kind === "standard"
            ? "Hello " + (s.business_name || "Anaxx Commerce") + ", I'd like to know more about your storefront packages."
            : "Hello " + (s.business_name || "Anaxx Commerce") + ", I saw the Christmas offer (40% off Starter packs, 25% off Growth packs) and I'd like to know more.");
      var offerHref = "https://wa.me/" + offerNum + "?text=" + encodeURIComponent(offerMsg);
      Array.prototype.forEach.call(offerCtas, function (b) { b.href = offerHref; b.target = "_blank"; b.rel = "noopener"; });
    }
    var mailLink = $("#email-link");
    if (mailLink) {
      if (s.email) { mailLink.href = "mailto:" + s.email; mailLink.textContent = s.email; mailLink.style.display = ""; }
      else mailLink.style.display = "none";
    }
    var addr = $("#address-line");
    if (addr) { if (s.address) { addr.textContent = s.address; addr.style.display = ""; } else addr.style.display = "none"; }
    /* Hero headline: the last two words get the copper accent, the rest
       stays off-white (the poster's split headline). Falls back to plain
       text when the admin title is too short to split. */
    var heroTitle = $("#hero-title");
    if (heroTitle) {
      var ht = String(s.hero_title || s.tagline || "").trim();
      var hw = ht.split(/\s+/);
      if (hw.length > 2) {
        heroTitle.innerHTML = esc(hw.slice(0, -2).join(" ")) + ' <span class="hero-accent">' + esc(hw.slice(-2).join(" ")) + "</span>";
      } else {
        heroTitle.textContent = ht;
      }
    }
    var heroSub = $("#hero-subtitle"); if (heroSub) heroSub.textContent = s.hero_subtitle || "";
    var p1 = $("#hero-primary-cta"); if (p1) { p1.textContent = s.hero_primary_cta_label || "Get Your Store"; p1.setAttribute("href", s.hero_primary_cta_url || "apply/"); }
    var p2 = $("#hero-secondary-cta"); if (p2) { p2.textContent = s.hero_secondary_cta_label || "Explore Storefronts"; p2.setAttribute("href", s.hero_secondary_cta_url || "#portfolio"); }
    /* A saved hero image replaces the device showcase. If it fails to load,
       restore the real storefront screenshots rather than leaving an empty stage. */
    var heroImg = $("#hero-image"), deviceShowcase = $(".device-showcase");
    var showcaseCaption = $("#hero-showcase-caption");
    if (heroImg && deviceShowcase) {
      var showDeviceShowcase = function () {
        heroImg.style.display = "none";
        deviceShowcase.style.display = "";
        if (showcaseCaption) showcaseCaption.style.display = "";
      };
      if (s.hero_image_url) {
        heroImg.onload = function () {
          heroImg.style.display = "";
          deviceShowcase.style.display = "none";
          if (showcaseCaption) showcaseCaption.style.display = "none";
        };
        heroImg.onerror = showDeviceShowcase;
        heroImg.src = s.hero_image_url;
        if (heroImg.complete && heroImg.naturalWidth > 0) {
          heroImg.style.display = "";
          deviceShowcase.style.display = "none";
          if (showcaseCaption) showcaseCaption.style.display = "none";
        }
      } else {
        showDeviceShowcase();
      }
    }
    var aboutTitle = $("#about-title"); if (aboutTitle) aboutTitle.textContent = s.about_title || "";
    var aboutBody = $("#about-body");
    if (aboutBody && s.about_body) aboutBody.innerHTML = esc(s.about_body).split(/\n{2,}/).map(function (p) { return "<p>" + p.replace(/\n/g, "<br>") + "</p>"; }).join("");
    var mission = $("#about-mission"); if (mission) mission.textContent = s.about_mission || "";

    /* ---------- Previously hardcoded marketing copy ----------
       Every one of these renders from site_settings when a value is stored and
       keeps the string that already ships in the markup otherwise, so a site
       whose settings are empty looks exactly as it did before these fields
       existed. */
    var eyebrow = $("#hero-eyebrow"); if (eyebrow) eyebrow.textContent = s.hero_eyebrow || "A digital commerce studio for growing brands";
    var badge = $("#hero-badge"); if (badge) badge.textContent = s.hero_badge || "Your own branded storefront";
    var p3 = $("#hero-apply-cta");
    if (p3) {
      p3.textContent = s.hero_gold_cta_label || "Explore Storefronts";
      p3.setAttribute("href", s.hero_gold_cta_url || "#portfolio");
    }
    var proofs = [[$("#hero-proof-1"), s.hero_proof_1, "10\u201315 working days after deposit and complete materials"],
                  [$("#hero-proof-2"), s.hero_proof_2, "WhatsApp ordering built in"],
                  [$("#hero-proof-3"), s.hero_proof_3, "Your brand and catalogue stay yours"]];
    proofs.forEach(function (row) { if (row[0]) row[0].textContent = row[1] || row[2]; });
    var sc = $("#hero-showcase-caption");
    if (sc) sc.textContent = s.hero_showcase_caption || "A demonstration storefront by Anaxx Commerce \u00b7 Your own store is designed around your brand.";

    var studio = $("#about-studio"); if (studio) studio.textContent = s.founder_studio_line || "A founder-led digital commerce studio";
    var ct = $("#about-clients-title"); if (ct) ct.textContent = s.about_clients_title || "Who we work with";
    var cb = $("#about-clients-body"); if (cb) cb.textContent = s.about_clients_body || "Small and medium-sized businesses across different industries, from wig vendors and skincare brands to retailers, makers, and service businesses ready to sell online.";

    /* Founder block: photo, alt text, name, role and short bio. The bundled
       assets/founder.jpg and the "The founder, Anaxx Commerce" caption stay the
       defaults until the owner uploads his own photo or types his name. */
    var fImg = $("#founder-image");
    if (fImg) {
      if (s.founder_image_url) fImg.src = s.founder_image_url;
      fImg.alt = s.founder_image_alt || "The founder of Anaxx Commerce";
    }
    var fName = $("#founder-name"); if (fName) fName.textContent = s.founder_name || "The founder, Anaxx Commerce";
    var fRole = $("#founder-role");
    if (fRole) {
      var roleText = String(s.founder_role || "").trim();
      if (roleText) { fRole.textContent = roleText; fRole.hidden = false; } else { fRole.textContent = ""; fRole.hidden = true; }
    }
    var fBio = $("#founder-bio");
    if (fBio) {
      var bioText = String(s.founder_bio || "").trim();
      if (bioText) { fBio.textContent = bioText; fBio.hidden = false; } else { fBio.textContent = ""; fBio.hidden = true; }
    }
    renderFounderSocials(s.founder_social_links);
  }

  function renderNav() {
    var nav = $("#main-nav"); if (!nav) return;
    var items = state.nav.slice().sort(function (a, b) { return (a.sort_order || 0) - (b.sort_order || 0); });
    var primary = [], more = [];
    function keyOf(item) {
      var label = String(item.label || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
      var url = String(item.url || "").toLowerCase();
      if (label === "home" || url === "#home" || url === "/" || /index\.html$/.test(url)) return "home";
      if (/how it works|process/.test(label) || /how-it-works/.test(url)) return "how";
      if (label === "about" || /#about(?:$|[?#])/.test(url)) return "about";
      return "";
    }
    items.forEach(function (item) {
      var key = keyOf(item);
      if (key && !primary.some(function (x) { return x.key === key; })) primary.push({ key:key, label:key === "home" ? "Home" : key === "how" ? "How it works" : "About", url:item.url });
      else if (!key) more.push(item);
    });
    [["home","Home","#home"],["how","How it works","#how-it-works"],["about","About","#about"]].forEach(function (fallback) {
      if (!primary.some(function (x) { return x.key === fallback[0]; })) primary.push({key:fallback[0],label:fallback[1],url:fallback[2]});
    });
    var staticMore = [
      {label:"Services",url:"#services"},{label:"Storefronts",url:"#portfolio"},
      {label:"Pricing",url:"#pricing"},{label:"Contact",url:"#contact"},
      {label:"Get Your Store",url:"apply/"},{label:"Client pack",url:"pack/"},
      {label:"Privacy Policy",url:"privacy.html"},{label:"Affiliate Programme",url:"referrals/"},
      {label:"Business Partnerships",url:"business-partners/"},
      {label:"Our Work",url:"work/"},
      {label:"Client Reviews",url:"reviews/"}
    ];
    staticMore.forEach(function (item) {
      var exists = more.some(function (x) { return String(x.url || "").replace(/\/$/,"") === item.url.replace(/\/$/,"") || String(x.label || "").toLowerCase() === item.label.toLowerCase(); });
      if (!exists) more.push(item);
    });
    function link(item, extra) {
      var target = item.url || "#";
      if (document.body.getAttribute("data-page")) {
        if (target.charAt(0) === "#") target = "/" + target;
        else if (!/^(?:[a-z]+:|\/)/i.test(target)) target = "../" + target;
      }
      return '<a href="' + esc(target) + '"' + (extra ? ' class="' + extra + '"' : "") + '>' + esc(item.label || "Explore") + '</a>';
    }
    nav.innerHTML = primary.map(function (item) { return link(item); }).join("") +
      '<details class="nav-more"><summary aria-label="More website links">More <svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true" focusable="false"><path d="m3.5 6 4.5 4 4.5-4" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg></summary>' +
      '<div class="nav-more-menu">' + more.map(function (item) { return link(item); }).join("") + '</div></details>';
  }
  function renderServices() {
    var el = $("#services-grid"); if (!el) return;
    var items = state.services.slice().sort(function (a, b) { return (a.sort_order || 0) - (b.sort_order || 0); });
    if (!items.length) { el.innerHTML = '<div class="empty">Services coming soon.</div>'; return; }
    el.innerHTML = items.map(function (s) {
      var img = s.image_url ? '<img src="' + esc(s.image_url) + '" alt="" style="width:100%;height:160px;object-fit:cover;border-radius:12px;margin-bottom:14px" loading="lazy">' : '<div class="card-icon">' + icon(s.icon) + "</div>";
      var draft = state.preview && s.status === "draft" ? '<span class="draft-badge">DRAFT</span>' : "";
      return '<article class="card reveal"><div>' + img + "</div><h3>" + esc(s.title) + draft + "</h3><p>" + esc(s.description || "") + "</p></article>";
    }).join("");
  }
  /* Brand + tier are optional columns. If the database row has them we use
     them; otherwise we read them off the fields that already exist, so the
     page works with the current schema and with the seed data. */
  function brandKey(p) {
    var b = String(p.brand || "").toLowerCase().trim();
    if (b === "velora" || b === "neria") return b;
    var hay = String((p.title || "") + " " + (p.category || "")).toLowerCase();
    if (hay.indexOf("velora") > -1 || hay.indexOf("wig") > -1 || hay.indexOf("hair") > -1) return "velora";
    if (hay.indexOf("neria") > -1 || hay.indexOf("néria") > -1 || hay.indexOf("skin") > -1) return "neria";
    return "default";
  }
  function tierOf(p) {
    if (p.tier) return String(p.tier);
    var hay = String((p.category || "") + " " + (p.title || "")).toLowerCase();
    if (hay.indexOf("growth") > -1) return "Growth";
    if (hay.indexOf("starter") > -1) return "Starter";
    if (hay.indexOf("care") > -1) return "Care";
    return "";
  }

  function renderPortfolio() {
    var el = $("#portfolio-grid"); if (!el) return;
    var workPage = document.body.getAttribute("data-page") === "work";
    var items = state.portfolio.filter(function (p) {
      if (workPage) return p.is_demo !== true && p.permission_confirmed === true && (state.preview || p.status === "published");
      return p.is_demo === true && (state.preview || p.status === "published");
    }).slice().sort(function (a,b) { return (a.sort_order || 0) - (b.sort_order || 0); });
    if (!items.length) {
      el.innerHTML = workPage ? '<div class="work-empty"><h2>Client projects are being prepared.</h2><p>Completed projects will appear here once clients approve their publication.</p></div>' : "";
      return;
    }
    if (workPage) {
      el.innerHTML = items.map(function (p) {
        var screenshotsAllowed = p.screenshots_permission === true;
        var cover = screenshotsAllowed ? (p.image_url || p.desktop_screenshot_url || p.mobile_screenshot_url || "") : "";
        var logo = p.brand_permission === true && p.business_logo_url ? '<img class="work-logo" src="' + esc(p.business_logo_url) + '" alt="' + esc(p.title) + ' logo" loading="lazy">' : "";
        var coverHtml = cover ? '<img class="work-cover" src="' + esc(cover) + '" alt="' + esc(p.title) + ' storefront preview" loading="lazy" decoding="async">' : '<div class="work-cover work-cover-empty">Storefront preview</div>';
        var shots = screenshotsAllowed ? [p.desktop_screenshot_url,p.mobile_screenshot_url].filter(function (u) { return !!u && u !== cover; }) : [];
        var shotHtml = shots.length ? '<div class="work-shots">' + shots.map(function (u,i) { return '<img src="' + esc(u) + '" alt="' + esc(p.title) + ' ' + (i ? 'mobile' : 'desktop') + ' screenshot" loading="lazy">'; }).join("") + '</div>' : "";
        var link = p.project_url ? '<a class="work-link" href="' + esc(p.project_url) + '" target="_blank" rel="noopener">Visit live storefront <span aria-hidden="true">→</span></a>' : "";
        return '<article class="work-card">' + coverHtml + '<div class="work-card-body">' + logo + '<p class="work-category">' + esc(p.category || "Client project") + (p.package_tier ? ' · ' + esc(p.package_tier) : '') + '</p><h2>' + esc(p.title) + '</h2><p>' + esc(p.description || "") + '</p>' + shotHtml + link + '</div></article>';
      }).join("");
      return;
    }
    el.innerHTML = items.map(function (p) {
      var brand = brandKey(p), tier = tierOf(p);
      var featured = p.is_featured ? '<span class="dc-featured">Featured</span>' : "";
      var tierHtml = tier ? '<span class="dc-tier">' + esc(tier) + '</span>' : "";
      var image = p.image_url ? '<img src="' + esc(p.image_url) + '" alt="' + esc(p.title) + ' demonstration storefront" width="800" height="1000" loading="lazy" decoding="async">' : '<div class="dc-image-fallback" data-brand="' + esc(brand) + '">' + esc(p.title) + '</div>';
      var link = p.project_url ? '<span class="dc-open">Open the demo <span aria-hidden="true">→</span></span>' : "";
      return '<a class="demo-card" href="' + (p.project_url ? esc(p.project_url) : '#portfolio') + '"' + (p.project_url ? ' target="_blank" rel="noopener"' : '') + '><div class="dc-media">' + tierHtml + featured + image + '</div><div class="dc-body"><p class="dc-cat">' + esc(p.category || "") + '</p><p class="dc-name">' + esc(p.title) + '</p><p class="dc-line">' + esc(p.description || "") + '</p>' + link + '</div></a>';
    }).join("");
  }
  /* Which stored price range belongs to this card. The schedule row names the
     package (starter / growth); the card is matched on its own name, so a card
     the schedule does not mention keeps its stored price. A live schedule with
     no match for this package also leaves the stored price alone. */
  function schedulePriceFor(name) {
    if (!state.offer || !state.offer.prices) return null;
    var n = String(name || "").toLowerCase();
    if (n.indexOf("starter") === -1 && n.indexOf("growth") === -1) return null;
    var range = n.indexOf("starter") !== -1 ? state.offer.prices.starter : state.offer.prices.growth;
    return range || null;
  }

  function renderPricing() {
    var el = $("#pricing-grid"); if (!el) return;
    var items = state.pricing.slice().filter(function (p) {
      return !/care\s*plan/i.test(String(p.name || ""));
    }).sort(function (a, b) { return (a.sort_order || 0) - (b.sort_order || 0); });
    if (!items.length) { el.innerHTML = '<div class="empty">Pricing coming soon.</div>'; return; }
    el.innerHTML = items.map(function (p) {
      var feats = Array.isArray(p.features) ? p.features : [];
      var draft = state.preview && p.status === "draft" ? '<span class="draft-badge">DRAFT</span>' : "";
      var scheduled = schedulePriceFor(p.name);
      var priceHtml = '<div class="price"' + (scheduled ? ' data-offer-price="' + esc(scheduled) + '"' : "") + ">" + esc(scheduled || p.price) + "</div>";
      return '<article class="card price-card reveal' + (p.is_featured ? " featured" : "") + '"><h3>' + esc(p.name) + draft + "</h3>" + priceHtml + "<p>" + esc(p.description || "") + '</p><ul class="check-list">' + feats.map(function (f) { return "<li>" + esc(f) + "</li>"; }).join("") + '</ul><a class="btn btn-outline btn-block" href="#contact">Enquire about this package</a></article>';
    }).join("");
  }
  function renderFaqs() {
    var el = $("#faq-list"); if (!el) return;
    var items = state.faqs.slice().sort(function (a, b) { return (a.sort_order || 0) - (b.sort_order || 0); });
    if (!items.length) { el.innerHTML = '<div class="empty">No FAQs yet.</div>'; return; }
    el.innerHTML = items.map(function (f, i) {
      return '<div class="faq-item"><button class="faq-q" aria-expanded="false" data-faq="' + i + '">' + esc(f.question) + '<span aria-hidden="true">+</span></button><div class="faq-a" id="faq-a-' + i + '" hidden>' + esc(f.answer || "") + "</div></div>";
    }).join("");
    $$(".faq-q", el).forEach(function (btn) {
      btn.addEventListener("click", function () {
        var idx = btn.getAttribute("data-faq");
        var panel = document.getElementById("faq-a-" + idx);
        var open = btn.getAttribute("aria-expanded") === "true";
        btn.setAttribute("aria-expanded", String(!open));
        if (panel) panel.hidden = open;
        var sp = btn.querySelector("span"); if (sp) sp.textContent = open ? "+" : "−";
      });
    });
  }
  function renderTestimonials() {
    var el = $("#testimonials-grid"); if (!el) return;
    var items = state.testimonials.filter(function (t) {
      return t.permission_confirmed === true && String(t.status || "").toLowerCase() === "published";
    }).slice().sort(function (a, b) { return (a.sort_order || 0) - (b.sort_order || 0); });
    if (!items.length) { el.innerHTML = '<div class="work-empty"><h2>Client reviews will appear here.</h2><p>We publish genuine feedback only when clients choose to share it.</p></div>'; return; }
    function starMarkup(rating) {
      var value = Number(rating) || 0;
      var label = value ? value + " out of 5 stars" : "No rating supplied";
      return '<span class="review-stars" role="img" aria-label="' + esc(label) + '">' +
        [1,2,3,4,5].map(function (n) {
          return '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false" class="' + (n <= value ? 'is-rated' : 'is-empty') + '"><path d="M12 2.7 14.8 8.5 21.2 9.4 16.6 13.9 17.7 20.3 12 17.3 6.3 20.3 7.4 13.9 2.8 9.4 9.2 8.5Z"/></svg>';
        }).join("") + '</span>';
    }
    el.innerHTML = items.map(function (t, index) {
      var rating = Number(t.rating) || 0;
      var avatar = t.avatar_url ? '<img class="review-avatar" src="' + esc(t.avatar_url) + '" alt="" loading="lazy">' : '<span class="review-avatar review-avatar-fallback" aria-hidden="true">' + esc((t.name || "A").trim().charAt(0).toUpperCase()) + '</span>';
      var business = t.business_name || t.role || "";
      var project = t.project_url ? '<a class="review-project-link" href="' + esc(t.project_url) + '" target="_blank" rel="noopener">View related storefront <span aria-hidden="true">→</span></a>' : "";
      var safeIndex = "review-" + index;
      return '<article class="card reveal review-card" data-review-card>' +
        '<button class="review-flip-toggle" type="button" aria-expanded="false" aria-label="Show reviewer details for ' + esc(t.name) + '">' +
          '<span class="review-flip-inner">' +
            '<span class="review-face review-face-front"><span class="review-face-kicker">CLIENT FEEDBACK</span><span class="review-quote">“' + esc(t.quote || "") + '”</span>' + starMarkup(rating) + '<span class="review-flip-hint"><span aria-hidden="true">↻</span> Tap to meet the reviewer</span></span>' +
            '<span class="review-face review-face-back"><span class="review-face-kicker">SHARED WITH PERMISSION</span><span class="review-reviewer">' + avatar + '<span><strong>' + esc(t.name) + '</strong>' + (business ? '<small>' + esc(business) + '</small>' : '') + '</span></span><span class="review-back-note">Thank you for sharing your experience with Anaxx Commerce.</span><span class="review-flip-hint"><span aria-hidden="true">↻</span> Tap to read feedback</span></span>' +
          '</span>' +
        '</button>' + project + '</article>';
    }).join("");
    $$(".review-flip-toggle", el).forEach(function (button) {
      button.addEventListener("click", function () {
        var card = button.closest("[data-review-card]");
        var flipped = card.classList.toggle("is-flipped");
        button.setAttribute("aria-expanded", String(flipped));
        button.setAttribute("aria-label", flipped ? "Show customer feedback" : "Show reviewer details");
      });
    });
  }
  /* Proper labels + inline brand glyphs. The database stores the platform as a
     slug ("x", "tiktok"); printing that raw looked cheap, so each slug maps to a
     readable name and a small inline SVG. Unknown slugs fall back to a
     capitalised label with no icon, so a new platform never breaks the row. */
  var SOCIAL_META = {
    tiktok: { label: "TikTok", d: "M16.5 3a5.6 5.6 0 0 0 1.4 3.7A5.9 5.9 0 0 0 21.6 8v3a9 9 0 0 1-4.6-1.4v6.1a6.3 6.3 0 1 1-5.4-6.2v3.1a3.2 3.2 0 1 0 2.3 3.1V3h2.6Z" },
    x: { label: "X", d: "M3 3h4.2l4.6 6.1L16.9 3H21l-6.7 7.8L21.4 21H17l-5-6.6L6 21H3l7.2-8.4L3 3Zm2.9 1.7 11.2 14.6h1.6L7.5 4.7H5.9Z" },
    instagram: { label: "Instagram", d: "M12 2.2c2.7 0 3 .01 4.1.06 1 .05 1.7.2 2.3.44a4.6 4.6 0 0 1 1.7 1.1c.5.5.8 1 1.1 1.7.2.6.4 1.3.4 2.3.06 1.1.06 1.4.06 4.1s0 3-.06 4.1c0 1-.2 1.7-.4 2.3a4.6 4.6 0 0 1-1.1 1.7 4.6 4.6 0 0 1-1.7 1.1c-.6.2-1.3.4-2.3.4-1.1.06-1.4.06-4.1.06s-3 0-4.1-.06c-1 0-1.7-.2-2.3-.4a4.6 4.6 0 0 1-1.7-1.1 4.6 4.6 0 0 1-1.1-1.7c-.2-.6-.4-1.3-.4-2.3C2.2 15 2.2 14.7 2.2 12s0-3 .06-4.1c0-1 .2-1.7.4-2.3a4.6 4.6 0 0 1 1.1-1.7 4.6 4.6 0 0 1 1.7-1.1c.6-.2 1.3-.4 2.3-.44C9 2.2 9.3 2.2 12 2.2Zm0 1.8c-2.6 0-2.9 0-4 .06-.9 0-1.4.2-1.7.3-.4.2-.7.4-1 .7-.3.3-.5.6-.7 1-.1.3-.3.8-.3 1.7-.06 1.1-.06 1.4-.06 4s0 2.9.06 4c0 .9.2 1.4.3 1.7.2.4.4.7.7 1 .3.3.6.5 1 .7.3.1.8.3 1.7.3 1.1.06 1.4.06 4 .06s2.9 0 4-.06c.9 0 1.4-.2 1.7-.3.4-.2.7-.4 1-.7.3-.3.5-.6.7-1 .1-.3.3-.8.3-1.7.06-1.1.06-1.4.06-4s0-2.9-.06-4c0-.9-.2-1.4-.3-1.7a2.8 2.8 0 0 0-.7-1 2.8 2.8 0 0 0-1-.7c-.3-.1-.8-.3-1.7-.3-1.1-.06-1.4-.06-4-.06Zm0 3.1a4.9 4.9 0 1 1 0 9.8 4.9 4.9 0 0 1 0-9.8Zm0 1.8a3.1 3.1 0 1 0 0 6.2 3.1 3.1 0 0 0 0-6.2Zm5.1-2.3a1.15 1.15 0 1 1 0 2.3 1.15 1.15 0 0 1 0-2.3Z" },
    facebook: { label: "Facebook", d: "M13.5 21v-8h2.7l.4-3.1h-3.1V7.9c0-.9.25-1.5 1.55-1.5h1.65V3.6c-.3 0-1.3-.13-2.45-.13-2.4 0-4 1.47-4 4.16v2.27H7.5V13h2.7v8h3.3Z" },
    whatsapp: { label: "WhatsApp", d: "M12 2a9.9 9.9 0 0 0-8.5 15L2 22l5.2-1.4A9.9 9.9 0 1 0 12 2Zm0 1.8a8.1 8.1 0 0 1 0 16.2 8 8 0 0 1-4.1-1.1l-.3-.2-3 .8.8-2.9-.2-.3A8.1 8.1 0 0 1 12 3.8Zm-3.3 4c-.2 0-.5 0-.7.3-.3.3-.8.8-.8 1.7 0 1 .7 1.9.8 2 .1.2 1.3 2.1 3.3 2.9 1.6.7 2 .6 2.3.5.4 0 1.2-.5 1.3-1 .2-.5.2-.9.1-1l-.6-.3-1.4-.7c-.2-.1-.4-.1-.5.1l-.6.8c-.1.1-.2.2-.4.1-.2 0-.9-.3-1.7-1.1-.6-.6-1-1.3-1.2-1.5-.1-.2 0-.3.1-.4l.4-.5c.1-.2.2-.3.3-.5v-.4l-.6-1.4c-.1-.4-.3-.4-.4-.4h-.3Z" },
    youtube: { label: "YouTube", d: "M21.6 7.2a2.5 2.5 0 0 0-1.8-1.8C18.2 5 12 5 12 5s-6.2 0-7.8.4A2.5 2.5 0 0 0 2.4 7.2C2 8.8 2 12 2 12s0 3.2.4 4.8a2.5 2.5 0 0 0 1.8 1.8C5.8 19 12 19 12 19s6.2 0 7.8-.4a2.5 2.5 0 0 0 1.8-1.8C22 15.2 22 12 22 12s0-3.2-.4-4.8ZM10 15.2V8.8L15.5 12 10 15.2Z" },
    linkedin: { label: "LinkedIn", d: "M4.98 3.5a2.5 2.5 0 1 1 0 5 2.5 2.5 0 0 1 0-5ZM3 9.5h4V21H3V9.5Zm6.5 0h3.8v1.6h.05c.5-.95 1.8-1.95 3.7-1.95 3.95 0 4.68 2.6 4.68 6V21h-4v-5.1c0-1.2 0-2.8-1.7-2.8-1.7 0-2 1.33-2 2.7V21h-4V9.5Z" }
  };

  SOCIAL_META["facebook-page"] = { label: "Facebook Page", d: SOCIAL_META.facebook.d };
  SOCIAL_META["facebook-profile"] = { label: "Facebook Profile", d: SOCIAL_META.facebook.d };

  function socialPlatformKey(value) {
    var key = String(value || "").toLowerCase().trim().replace(/[_\\s]+/g, "-");
    if (key === "twitter") return "x";
    if (key === "wa") return "whatsapp";
    return key;
  }

  function socialMeta(slug) {
    var key = socialPlatformKey(slug);
    if (SOCIAL_META[key]) return SOCIAL_META[key];
    var label = key ? key.replace(/-/g, " ").replace(/\\b\\w/g, function (c) { return c.toUpperCase(); }) : "Link";
    return { label: label, d: "" };
  }

  /* Company social links live in the footer. A personal Facebook profile is
     routed to the founder block, never displayed as an official company account. */
  function renderSocials() {
    var el = $("#social-links"); if (!el) return;
    var items = state.socials.filter(function (item) {
      return socialPlatformKey(item.platform) !== "facebook-profile";
    }).slice().sort(function (a, b) { return (a.sort_order || 0) - (b.sort_order || 0); });
    var configured = {};
    items.forEach(function (item) { configured[socialPlatformKey(item.platform)] = true; });
    var preserved = [];
    if (el.hasAttribute("data-static")) {
      Array.prototype.forEach.call(el.querySelectorAll("a"), function (anchor) {
        var classes = String(anchor.className || "");
        var match = classes.match(/(?:^|\\s)social-([a-z0-9-]+)/i);
        var key = match ? socialPlatformKey(match[1]) : "";
        if (key === "whatsapp" || !configured[key]) preserved.push(anchor.outerHTML);
      });
    }
    var managed = items.filter(function (s) { return s.status !== "draft" || state.preview; }).map(function (s) {
      var m = socialMeta(s.platform);
      var glyph = m.d ? '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path fill="currentColor" d="' + m.d + '"/></svg>' : "";
      return '<a href="' + esc(s.url) + '" target="_blank" rel="noopener" aria-label="Anaxx Commerce on ' + esc(m.label) + '" title="' + esc(m.label) + '">' + glyph + "<span>" + esc(m.label) + "</span></a>";
    });
    el.innerHTML = preserved.concat(managed).join("");
  }

  function renderFounderSocials(raw) {
    var wrap = $("#founder-socials"), el = $("#founder-social-links");
    if (!wrap || !el) return;
    var links = [];
    try {
      var parsed = typeof raw === "string" ? JSON.parse(raw || "[]") : raw;
      if (Array.isArray(parsed)) links = parsed;
    } catch (_) { links = []; }
    /* Older Facebook personal-profile rows are routed here automatically.
       A new Founder & About setting takes precedence to prevent duplicates. */
    if (!links.some(function (item) { return socialPlatformKey(item.platform) === "facebook-profile"; })) {
      state.socials.filter(function (item) {
        return socialPlatformKey(item.platform) === "facebook-profile" && (item.status !== "draft" || state.preview);
      }).forEach(function (item) { links.push(item); });
    }
    links = links.filter(function (item) {
      return item && item.url && item.platform && (item.status !== "draft" || state.preview);
    }).sort(function (a, b) { return (a.sort_order || 0) - (b.sort_order || 0); });
    el.innerHTML = links.map(function (item) {
      var meta = socialMeta(item.platform);
      var glyph = meta.d ? '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path fill="currentColor" d="' + meta.d + '"/></svg>' : "";
      var label = meta.label === "Facebook Profile" ? "Facebook · Personal Profile" : meta.label;
      return '<a href="' + esc(item.url) + '" target="_blank" rel="noopener" aria-label="Founder on ' + esc(label) + '" title="' + esc(label) + '">' + glyph + '<span>' + esc(label) + '</span></a>';
    }).join("");
    wrap.hidden = !links.length;
  }

  /* ---------- Dynamic sections: reorder + create ---------- */
  var TYPE_TO_ID = { hero: "home", services: "services", portfolio: "portfolio", how_it_works: "how-it-works", pricing: "pricing", about: "about", testimonials: "testimonials", faq: "faq", contact_cta: "contact" };

  function styleClass(variant) {
    if (variant === "sand") return "section-sand";
    if (variant === "charcoal") return "section-charcoal";
    if (variant === "bronze") return "section-bronze";
    return "";
  }

  function buildDynamicSection(s) {
    var sec = document.createElement("section");
    sec.className = "section dynamic-section " + styleClass(s.style_variant);
    sec.setAttribute("data-dynamic-id", s.id || "");
    var content = s.content || {};
    var body = content.body || s.subtitle || "";
    var img = content.image_url || "";
    var draft = state.preview && s.status === "draft" ? '<span class="draft-badge">DRAFT SECTION</span>' : "";
    var inner = '<div class="container">';
    if (s.layout === "split" && img) {
      inner += '<div class="layout-split"><div><p class="eyebrow">' + esc(s.type.replace(/_/g, " ")) + "</p><h2>" + esc(s.title || "") + draft + "</h2><div class='rich-body'>" + esc(body).split(/\n{2,}/).map(function (p) { return "<p>" + p.replace(/\n/g, "<br>") + "</p>"; }).join("") + "</div></div><div><img class='dynamic-img' src='" + esc(img) + "' alt='" + esc(s.title || "") + "' loading='lazy'></div></div>";
    } else if (s.layout === "centered") {
      inner += '<div class="layout-centered"><p class="eyebrow">' + esc(s.type.replace(/_/g, " ")) + "</p><h2>" + esc(s.title || "") + draft + "</h2><div class='rich-body'>" + esc(body).split(/\n{2,}/).map(function (p) { return "<p>" + p.replace(/\n/g, "<br>") + "</p>"; }).join("") + "</div>" + (img ? "<img class='dynamic-img' style='max-width:640px;margin:20px auto 0' src='" + esc(img) + "' alt='' loading='lazy'>" : "") + "</div>";
    } else {
      inner += "<p class='eyebrow'>" + esc(s.type.replace(/_/g, " ")) + "</p><h2>" + esc(s.title || "") + draft + "</h2><div class='rich-body'>" + esc(body).split(/\n{2,}/).map(function (p) { return "<p>" + p.replace(/\n/g, "<br>") + "</p>"; }).join("") + "</div>" + (img ? "<img class='dynamic-img' style='margin-top:18px' src='" + esc(img) + "' alt='' loading='lazy'>" : "");
    }
    inner += "</div>";
    sec.innerHTML = inner;
    return sec;
  }

  function applySections() {
    var main = $("main#main") || $("main"); if (!main) return;
    var secs = state.sections.slice().sort(function (a, b) { return (a.sort_order || 0) - (b.sort_order || 0); });
    var used = {};
    var ordered = [];
    /* Static markup order, captured BEFORE anything is moved. Hand-written
       sections that have no DB row (e.g. #benefits) are not in state.sections,
       so they must be re-anchored to their old neighbour after the reorder —
       otherwise the appendChild pass leaves them stranded at the top of #main. */
    var originalOrder = [];
    for (var k = 0; k < main.children.length; k++) {
      if (main.children[k].tagName === "SECTION") originalOrder.push(main.children[k]);
    }
    /* Remove previously injected dynamic sections */
    $$(".dynamic-section", main).forEach(function (el) { el.remove(); });
    /* Track which built-in IDs are backed by a DB row */
    var backedIds = {};
    secs.forEach(function (s) { var id = TYPE_TO_ID[s.type]; if (id) backedIds[id] = true; });
    secs.forEach(function (s) {
      var id = TYPE_TO_ID[s.type];
      var el = id ? document.getElementById(id) : null;
      /* Only reuse built-in element for the FIRST section of each type; extras become dynamic */
      if (el && !used[id]) {
        used[id] = true;
        /* Visibility is ALWAYS respected — draft preview reveals drafts but never overrides is_visible=false */
        var show = s.is_visible !== false;
        el.style.display = show ? "" : "none";
        el.setAttribute("data-section-id", s.id || "");
        var t = el.querySelector("[data-section-title]"); if (t && s.title) t.textContent = s.title;
        var sub = el.querySelector("[data-section-subtitle]"); if (sub && s.subtitle) sub.textContent = s.subtitle;
        el.classList.remove("section-sand", "section-charcoal", "section-bronze");
        var sc = styleClass(s.style_variant); if (sc) el.classList.add(sc);
        /* Remove stale draft badge, re-add only in preview for drafts */
        var stale = el.querySelector(".draft-badge"); if (stale) stale.remove();
        if (state.preview && s.status === "draft") {
          var b = document.createElement("span"); b.className = "draft-badge"; b.textContent = "DRAFT"; var h = el.querySelector("h2"); if (h) h.appendChild(b);
        }
        if (show) ordered.push(el);
      } else {
        /* New / duplicate / text_image / rich_text sections — visibility always respected */
        if (s.is_visible === false) return;
        var dyn = buildDynamicSection(s);
        ordered.push(dyn);
      }
    });
    /* Append in order (reorders built-ins + inserts dynamics) */
    ordered.forEach(function (el) { main.appendChild(el); });
    /* Re-seat static sections that no DB row owns (e.g. #benefits): put each
       back immediately after the nearest DB-ordered section that preceded it
       in the static markup, or before the first ordered one if there is none. */
    originalOrder.forEach(function (el, i) {
      if (ordered.indexOf(el) !== -1) return;
      if (el.style.display === "none") return;
      var anchor = null;
      for (var j = i - 1; j >= 0; j--) {
        if (ordered.indexOf(originalOrder[j]) !== -1) { anchor = originalOrder[j]; break; }
      }
      if (anchor && anchor.parentNode === main) main.insertBefore(el, anchor.nextSibling);
      else if (ordered.length) main.insertBefore(el, ordered[0]);
    });
    /* The hero is the top of the page by definition: if it is in the DOM and
       visible, nothing may sit above it. */
    var hero = document.getElementById("home");
    if (hero && hero.parentNode === main && hero.style.display !== "none") {
      var firstSection = null;
      for (var m = 0; m < main.children.length; m++) {
        if (main.children[m].tagName === "SECTION") { firstSection = main.children[m]; break; }
      }
      if (firstSection && firstSection !== hero) main.insertBefore(hero, firstSection);
    }
    /* The reorder above only ever appends SECTION elements, so a decorative
       non-section block sits between sections (the seasonal divider) is
       dragged to the top of #main and then jumps back down, which is a real
       layout shift. Re-seat it on its own anchor so it never moves. */
    var seasonDivider = main.querySelector(".season-divider");
    var faqAnchor = document.getElementById("faq");
    if (seasonDivider && faqAnchor && faqAnchor.parentNode === main &&
        seasonDivider.nextElementSibling !== faqAnchor) {
      main.insertBefore(seasonDivider, faqAnchor);
    }

    /* FIX: deleted built-in sections must disappear. In DB mode, hide any
       built-in whose type has no row in the database. In seed/preview mode
       (no DB), keep the static markup visible so the demo renders. */
    Object.keys(TYPE_TO_ID).forEach(function (type) {
      var id = TYPE_TO_ID[type];
      var el = document.getElementById(id);
      if (!el) return;
      if (state.fromDb && !backedIds[id]) {
        el.style.display = "none";
      }
    });
  }

  function showPreviewBanner() {
    if (!state.preview) return;
    var banner = document.createElement("div");
    banner.className = "preview-banner";
    banner.innerHTML = "👁 Draft preview — you are seeing unpublished content. <a href='./'>Exit preview</a> · <a href='admin/'>Back to dashboard</a>";
    document.body.insertBefore(banner, document.body.firstChild);
  }

  function initReveal() {
    var reduced = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    var els = $$(".reveal");
    /* Stagger siblings inside grids for a natural cascade (capped, subtle) */
    els.forEach(function (el) {
      var parent = el.parentElement;
      if (parent && parent.classList.contains("grid")) {
        var idx = Array.prototype.indexOf.call(parent.children, el);
        if (idx > 0 && idx < 6) el.style.transitionDelay = (idx * 70) + "ms";
      }
    });
    if (reduced || !("IntersectionObserver" in window)) { els.forEach(function (e) { e.classList.add("visible"); }); return; }
    var io = new IntersectionObserver(function (entries) { entries.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add("visible"); io.unobserve(e.target); } }); }, { threshold: 0.12, rootMargin: "0px 0px -40px 0px" });
    els.forEach(function (e) { io.observe(e); });
  }

  function initTheme() {
    var btn = $("#theme-toggle"); if (!btn) return;
    function sync() {
      var dark = document.documentElement.getAttribute("data-theme") === "dark";
      var icon = btn.querySelector(".theme-icon");
      if (icon) icon.innerHTML = dark
        ? '<svg class="theme-glyph theme-glyph-sun" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="3.8"/><path d="M12 2.5v2M12 19.5v2M4.2 4.2l1.4 1.4M18.4 18.4l1.4 1.4M2.5 12h2M19.5 12h2M4.2 19.8l1.4-1.4M18.4 5.6l1.4-1.4"/></svg>'
        : '<svg class="theme-glyph theme-glyph-moon" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19.2 15.1A7.8 7.8 0 0 1 8.9 4.8 8.2 8.2 0 1 0 19.2 15.1Z"/><path d="M16.8 4.2v3.2M15.2 5.8h3.2"/></svg>';
      btn.setAttribute("aria-pressed", String(dark));
      btn.setAttribute("aria-label", dark ? "Switch to light mode" : "Switch to dark mode");
      btn.title = dark ? "Switch to light mode" : "Switch to dark mode";
    }
    sync();
    btn.addEventListener("click", function () {
      var next = document.documentElement.getAttribute("data-theme") === "dark" ? "light" : "dark";
      if (window.AnaxxAppearance) {
        next = window.AnaxxAppearance.set(next);
      } else {
        document.documentElement.setAttribute("data-theme", next);
        try { localStorage.setItem("anaxx-theme", next); } catch (e) {}
      }
      applyDesign(state.settings || {});
      sync();
    });
  }

  function initImageFade() {
    $$("img").forEach(function (img) {
      if (img.complete && img.naturalWidth > 0) img.classList.add("loaded");
      else img.addEventListener("load", function () { img.classList.add("loaded"); });
      img.addEventListener("error", function () { img.classList.add("loaded"); });
    });
  }

  function initScrollSpy() {
    var nav = $("#main-nav"); if (!nav || !("IntersectionObserver" in window)) return;
    var links = $$("a", nav);
    var map = {};
    links.forEach(function (a) { var href = a.getAttribute("href") || ""; if (href.charAt(0) === "#") map[href.slice(1)] = a; });
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (!e.isIntersecting) return;
        links.forEach(function (a) { a.classList.remove("active"); });
        var a = map[e.target.id]; if (a) a.classList.add("active");
      });
    }, { rootMargin: "-40% 0px -55% 0px" });
    ["home", "services", "portfolio", "how-it-works", "pricing", "about", "contact"].forEach(function (id) {
      var el = document.getElementById(id); if (el) io.observe(el);
    });
  }

  function initNav() {
    var toggle = $("#nav-toggle"), nav = $("#main-nav");
    var backdrop = $("#nav-backdrop");
    function setMenu(open) {
      if (!nav) return;
      nav.classList.toggle("open", open);
      if (toggle) {
        toggle.setAttribute("aria-expanded", String(open));
        toggle.setAttribute("aria-label", open ? "Close navigation" : "Toggle navigation");
        toggle.textContent = open ? "\u2715" : "\u2630";
      }
      if (backdrop) backdrop.classList.toggle("open", open);
      document.body.classList.toggle("nav-locked", open);
    }
    if (toggle && nav) {
      toggle.addEventListener("click", function () { setMenu(!nav.classList.contains("open")); });
      /* Keyboard: Escape closes, focus returns to toggle */
      document.addEventListener("keydown", function (e) {
        if (e.key === "Escape" && nav.classList.contains("open")) { setMenu(false); toggle.focus(); }
      });
    }
    if (nav) nav.addEventListener("click", function (e) { var link = e.target.closest ? e.target.closest("a") : null; if (link) { var more = nav.querySelector(".nav-more"); if (more) more.open = false; setMenu(false); } });
    if (backdrop) backdrop.addEventListener("click", function () { setMenu(false); });
    window.addEventListener("resize", function () { if (window.innerWidth > 1023) setMenu(false); });
  }

  /* Anchor navigation: smooth scroll with sticky-header offset.
     CSS scroll-margin-top handles the offset; this handler ensures
     mobile nav closes and focus moves for keyboard users. */
  function initAnchors() {
    document.addEventListener("click", function (e) {
      var a = e.target.closest ? e.target.closest('a[href^="#"]') : null;
      if (!a) return;
      var hash = a.getAttribute("href");
      if (!hash || hash === "#") return;
      var target = document.getElementById(hash.slice(1));
      if (!target) return;
      e.preventDefault();
      var reduced = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      target.scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "start" });
      try { history.replaceState(null, "", hash); } catch (err) {}
      /* Close the complete mobile-nav state after anchor navigation:
         menu, backdrop, page scroll lock and accessible toggle state. */
      var nav = $("#main-nav"), toggle = $("#nav-toggle"), backdrop = $("#nav-backdrop");
      if (nav && nav.classList.contains("open")) {
        nav.classList.remove("open");
        if (toggle) {
          toggle.setAttribute("aria-expanded", "false");
          toggle.setAttribute("aria-label", "Toggle navigation");
          toggle.textContent = "☰";
        }
        if (backdrop) backdrop.classList.remove("open");
        document.body.classList.remove("nav-locked");
      }
      /* Move focus to section for keyboard/screen-reader users */
      if (!target.hasAttribute("tabindex")) target.setAttribute("tabindex", "-1");
      target.focus({ preventScroll: true });
    });
  }

  /* ---------- Enquiry form: validation + honeypot + UX throttle ----------
     NOTE: The localStorage check below is a UX convenience only — it is NOT
     secure server-side rate limiting (anyone can bypass it). Real server-side
     protection lives in the database: see database/migration_003_enquiry_protection.sql
     (Postgres trigger limiting inserts per email + per-hour volume). The
     honeypot + validation here reduce casual spam; the DB trigger enforces
     limits even if the browser check is bypassed. */
  function initForm() {
    var form = $("#enquiry-form"); if (!form) return;
    form.addEventListener("submit", function (e) {
      e.preventDefault();
      var msg = $("#form-msg");
      function fail(t) { msg.className = "form-msg error"; msg.textContent = t; msg.style.display = ""; msg.scrollIntoView({ behavior: "smooth", block: "center" }); }
      /* Honeypot: bots fill this hidden field */
      var hp = $("#f-website"); if (hp && hp.value) { fail("Submission blocked. Please try again."); return; }
      /* UX throttle only (bypassable) — server-side enforcement is in the DB trigger */
      try {
        var last = +localStorage.getItem("anaxx_last_enquiry") || 0;
        if (Date.now() - last < 30000) { fail("You've just sent an enquiry. Please wait a moment before sending another."); return; }
      } catch (err) {}
      var name = $("#f-name").value.trim(), email = $("#f-email").value.trim(), message = $("#f-message").value.trim();
      var phone = $("#f-phone").value.trim(), biz = $("#f-business").value.trim();
      if (!name || name.length < 2) return fail("Please enter your name (at least 2 characters).");
      if (name.length > 120) return fail("Name is too long. Please shorten it.");
      if (!message || message.length < 10) return fail("Please tell us a little more about your business (at least 10 characters).");
      if (message.length > 3000) return fail("Message is too long (max 3000 characters).");
      if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return fail("Please enter a valid email address.");
      if (email.length > 200) return fail("Email is too long.");
      if (phone && !/^[+\d][\d\s\-()]{6,20}$/.test(phone)) return fail("Please enter a valid phone number.");
      var btn = $("#form-submit"); btn.disabled = true; btn.textContent = "Sending…";
      var payload = { name: name, email: email || null, phone: phone || null, business_type: biz || null, message: message };
      var db = window.AnaxxDB && window.AnaxxDB.getClient();
      function done() {
        try { localStorage.setItem("anaxx_last_enquiry", String(Date.now())); } catch (e) {}
        msg.className = "form-msg success"; msg.textContent = "Thank you, " + name + ". Your enquiry has been received — we will be in touch shortly."; msg.style.display = "";
        form.reset(); btn.disabled = false; btn.textContent = "Send Enquiry"; toast("Enquiry sent successfully.");
      }
      function err() { msg.className = "form-msg error"; msg.textContent = "Something went wrong sending your enquiry. Please try again or message us on WhatsApp."; msg.style.display = ""; btn.disabled = false; btn.textContent = "Send Enquiry"; }
      if (db) {
        db.from("enquiries").insert([payload])
          .then(function (res) { if (res.error) err(); else done(); })
          .catch(function () { err(); });
      }
      else {
        try { var list = JSON.parse(localStorage.getItem("anaxx_preview_enquiries") || "[]"); list.push(Object.assign({ id: "preview-" + Date.now(), status: "new", created_at: new Date().toISOString() }, payload)); localStorage.setItem("anaxx_preview_enquiries", JSON.stringify(list)); } catch (e) {}
        setTimeout(done, 600);
      }
    });
  }

  /* FIX 3: seed content is ONLY for the genuinely unconfigured case
     (no Supabase URL or anon key in config.js). It is now called from one
     place only: the else branch below. If Supabase is configured but the
     fetch fails, we show an honest error instead (see showContentError). */
  /* The preview notice is built in the DOM at runtime instead of living in
     index.html, so the public page source never carries a line that reads
     like a broken site to crawlers, social previews or text-only readers.
     It appears only in the genuinely unconfigured case. */
  function showPreviewNotice() {
    if (document.getElementById("preview-badge")) return;
    var main = document.getElementById("main");
    if (!main) return;
    var wrap = document.createElement("div");
    wrap.id = "preview-badge";
    wrap.className = "container";
    wrap.style.marginTop = "14px";
    var box = document.createElement("div");
    box.className = "form-msg";
    box.style.background = "#FFF8E1";
    box.style.color = "#8A6D1B";
    box.style.border = "1px solid #F0DFA0";
    var strong = document.createElement("strong");
    strong.textContent = "Preview data.";
    box.appendChild(strong);
    box.appendChild(document.createTextNode(" Supabase is not configured yet, so this page is showing built-in sample (preview) content, not your real site content. Connect Supabase (see README) to go live."));
    wrap.appendChild(box);
    main.insertBefore(wrap, main.firstChild);
  }

  function loadFromSeed() {
    var s = window.ANAXX_SEED || {};
    state.settings = s.settings || {}; state.nav = s.nav || []; state.services = s.services || [];
    state.portfolio = s.portfolio || []; state.pricing = s.pricing || []; state.faqs = s.faqs || [];
    state.testimonials = s.testimonials || []; state.socials = s.socials || []; state.sections = s.sections || [];
    renderAll();
    showPreviewNotice();
  }

  /* FIX 3: honest error state. Used when Supabase IS configured but its
     queries fail. Shows a plain message and a working retry button, and logs
     the real error to the console. No demo content is rendered in this case,
     so a broken deploy never looks like a working site. */
  function showContentError(err) {
    try { console.error("[Anaxx] Could not load site content from Supabase:", err); } catch (e) {}
    var main = document.getElementById("main");
    if (!main) return;
    clearSkeletons();
    var existing = document.getElementById("content-error");
    if (existing) existing.remove();
    var box = document.createElement("section");
    box.id = "content-error";
    box.className = "content-error";
    box.setAttribute("role", "alert");
    box.innerHTML =
      '<div class="container"><div class="content-error-box">' +
      "<h2>Site content could not be loaded right now</h2>" +
      "<p>We could not reach this site's content. Please try again in a moment, or message us on WhatsApp.</p>" +
      '<div class="btn-row center"><button class="btn btn-primary" id="content-retry" type="button">Try again</button></div>' +
      "</div></div>";
    main.insertBefore(box, main.firstElementChild);
    var retry = box.querySelector("#content-retry");
    if (retry) retry.addEventListener("click", function () { loadSite(true); });
  }

  function clearSkeletons() {
    $$(".skeleton").forEach(function (el) {
      var parent = el.parentElement;
      el.remove();
      if (parent && !parent.children.length) parent.innerHTML = '<div class="empty">Could not load content.</div>';
    });
  }

  /* Single entry point for loading content, used on first paint and by the
     retry button (isRetry = true). */
  function loadSite(isRetry) {
    /* Static pages (privacy.html) have no content sections: never fetch,
       never show the error card. */
    var isHomePage = !!document.getElementById("services");
    var hasStandaloneContent = !!(document.getElementById("testimonials-grid") || document.getElementById("work-grid"));
    if (!isHomePage && !hasStandaloneContent) return;
    var existing = document.getElementById("content-error");
    if (existing) {
      if (isRetry) {
        /* keep the box visible and show activity while the retry runs */
        var b = existing.querySelector("#content-retry");
        if (b) { b.disabled = true; b.textContent = "Retrying…"; }
      } else {
        existing.remove();
      }
    }
    var db = window.AnaxxDB && window.AnaxxDB.getClient();
    if (!db) {
      /* Configured but the SDK object is missing (CDN blocked, or the
         integrity hash did not match). Honest error, not demo content. */
      var configured = window.ANAXX_CONFIG && window.ANAXX_CONFIG.isConfigured && window.ANAXX_CONFIG.isConfigured();
      if (configured) {
        showContentError(new Error("Supabase is configured but its script (assets/js/vendor/supabase-2.120.0.min.js) did not load. Reload the page; if it repeats, that file is missing from the deploy."));
        initImageFade();
        return Promise.resolve();
      }
      loadFromSeed(); initImageFade(); return Promise.resolve();
    }
    return loadFromSupabase(db)
      .then(function () {
        var box = document.getElementById("content-error"); if (box) box.remove();
        initImageFade();
      })
      .catch(function (err) { showContentError(err); initImageFade(); });
  }

  async function isAdminSession(db) {
    try {
      var sess = await db.auth.getSession();
      var user = sess.data && sess.data.session && sess.data.session.user;
      if (!user) return false;
      var res = await db.from("admin_users").select("user_id").eq("user_id", user.id).maybeSingle();
      return !!(res.data && res.data.user_id);
    } catch (e) { return false; }
  }

  async function loadFromSupabase(db) {
    state.fromDb = true;
    state.preview = isPreviewMode() && (await isAdminSession(db));
    function q(table, order) { var req = db.from(table).select("*"); if (order) req = req.order(order, { ascending: true }); return req; }
    var results = await Promise.all([
      db.from("site_settings").select("*"),
      q("nav_items", "sort_order"), q("services", "sort_order"), q("portfolio_projects", "sort_order"),
      q("pricing_packages", "sort_order"), q("faqs", "sort_order"), q("testimonials", "sort_order"),
      q("social_links", "sort_order"), q("sections", "sort_order")
    ]);
    /* FIX 3: Supabase resolves (it does not throw) when a query fails, so the
       old code sailed past errors and rendered empty/demo content. Surface the
       real error here so the caller can show the honest error state. */
    var failed = results.filter(function (r) { return r && r.error; });
    if (failed.length) {
      throw new Error(
        "Supabase returned " + failed.length + " error(s). First: " +
        (failed[0].error.message || failed[0].error.code || "unknown error")
      );
    }
    var settings = {}; (results[0].data || []).forEach(function (r) { settings[r.key] = r.value; });
    state.settings = settings;
    state.nav = results[1].data || []; state.services = results[2].data || [];
    state.portfolio = results[3].data || []; state.pricing = results[4].data || [];
    state.faqs = results[5].data || []; state.testimonials = results[6].data || [];
    state.socials = results[7].data || []; state.sections = results[8].data || [];
    /* RLS already filters drafts for anon; in preview (admin) we see all rows */
    renderAll();
    showPreviewBanner();
  }

  /* A page left open across a boundary re-resolves itself the moment its
     current period ends, so an open tab does not sit on a dead offer. Chunked
     at 6 hours because a single setTimeout cannot be trusted with long gaps
     (and a laptop asleep simply misses it; the reload fixes that). */
  var offerTimer = null;
  function scheduleOfferRefresh() {
    if (offerTimer !== null) { clearTimeout(offerTimer); offerTimer = null; }
    if (!state.offer || !state.offer.endsAtIso || state.offerSource === "fallback") return;
    var left = Date.parse(state.offer.endsAtIso) - Date.now();
    if (!(left > 0)) return;
    offerTimer = setTimeout(function () {
      offerTimer = null;
      var before = state.offer ? state.offer.id : null;
      resolveOffer();
      var after = state.offer ? state.offer.id : null;
      if (after !== before) {
        renderPricing();
        applyOffer();
      }
      scheduleOfferRefresh();
    }, Math.min(left + 1000, 6 * 3600 * 1000));
  }

  function renderAll() {
    resolveOffer();
    applySettings(state.settings); renderNav(); renderServices(); renderPortfolio(); renderTestimonials();
    /* Standalone public pages (portfolio, reviews, privacy) reuse shared theme
       and content rendering without requiring the homepage sections. */
    if (!document.getElementById("services")) { applyOffer(); scheduleOfferRefresh(); initReveal(); return; }
    renderPricing(); applyOffer(); renderFaqs(); renderSocials(); applySections(); initReveal();
    scheduleOfferRefresh();
  }

  function initBackToTop() {
    var btn = $("#back-to-top");
    if (!btn) return;
    var THRESHOLD = 400;
    function sync() {
      var y = window.pageYOffset || document.documentElement.scrollTop || 0;
      var nearTop = y < THRESHOLD;
      btn.classList.toggle("show", y > 60);
      btn.classList.toggle("is-top", nearTop);
      btn.setAttribute("aria-label", nearTop ? "Scroll down" : "Scroll to top");
      btn.setAttribute("title", nearTop ? "Scroll down" : "Scroll to top");
    }
    btn.addEventListener("click", function () {
      var y = window.pageYOffset || document.documentElement.scrollTop || 0;
      if (y < THRESHOLD) {
        window.scrollBy({ top: Math.round(window.innerHeight * 0.85), behavior: "smooth" });
      } else {
        window.scrollTo({ top: 0, behavior: "smooth" });
      }
    });
    window.addEventListener("scroll", sync, { passive: true });
    sync();
  }

  document.addEventListener("DOMContentLoaded", function () {
    initNav(); initTheme(); initForm(); initImageFade(); initScrollSpy(); initAnchors(); initBackToTop();
    /* FIX 3: one loader. Seed/preview data only when Supabase is genuinely
       unconfigured; otherwise a real fetch, and an honest error state (with a
       working retry) if that fetch fails. */
    loadSite(false);
  });
})();
