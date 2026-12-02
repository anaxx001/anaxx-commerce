/* ============================================================
   ANAXX COMMERCE — Public site renderer v2
   - Dynamic section ordering + admin-created sections
   - Global design controls (CSS variables)
   - Private draft preview for signed-in admin (?preview=draft)
   - Enquiry honeypot + rate limiting
   ============================================================ */
(function () {
  "use strict";
  var ICONS = { store: "🏪", grid: "▦", chat: "💬", edit: "✎", shield: "🛡", globe: "🌐", sparkle: "✦", box: "📦", truck: "🚚", heart: "♥" };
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

  function applyDesign(s) {
    var root = document.documentElement.style;
    var primary = s.brand_primary || DESIGN_DEFAULTS.brand_primary;
    var secondary = s.brand_secondary || DESIGN_DEFAULTS.brand_secondary;
    var accent = s.brand_accent || DESIGN_DEFAULTS.brand_accent;
    var bg = s.brand_bg || DESIGN_DEFAULTS.brand_bg;
    var surface = s.brand_surface || DESIGN_DEFAULTS.brand_surface;
    root.setProperty("--brand-primary", primary);
    root.setProperty("--brand-secondary", secondary);
    root.setProperty("--brand-accent", accent);
    root.setProperty("--brand-bg", bg);
    root.setProperty("--brand-surface", surface);
    root.setProperty("--heading-font", FONT_MAP[s.heading_font] || FONT_MAP.serif);
    root.setProperty("--body-font", FONT_MAP[s.body_font] || FONT_MAP.sans);
    var radius = s.border_radius || DESIGN_DEFAULTS.border_radius;
    root.setProperty("--card-radius", radius + "px");
    var btnRadius = s.button_style === "square" ? "6px" : s.button_style === "rounded" ? "12px" : "999px";
    root.setProperty("--btn-radius", btnRadius);
  }

  function applySettings(s) {
    state.settings = s;
    applyDesign(s);
    document.title = s.seo_title || s.business_name || "Anaxx Commerce";
    var meta = $('meta[name="description"]'); if (meta && s.seo_description) meta.setAttribute("content", s.seo_description);
    var ogt = $('meta[property="og:title"]'); if (ogt && s.seo_title) ogt.setAttribute("content", s.seo_title);
    var ogd = $('meta[property="og:description"]'); if (ogd && s.seo_description) ogd.setAttribute("content", s.seo_description);
    var ogi = $('meta[property="og:image"]'); if (ogi && s.og_image_url) ogi.setAttribute("content", s.og_image_url);
    if (s.favicon_url) { var f = $('link[rel="icon"]'); if (f) f.setAttribute("href", s.favicon_url); }
    var brand = $("#brand-name"); if (brand) brand.textContent = s.business_name || "Anaxx Commerce";
    var logo = $("#brand-logo");
    if (logo && s.logo_url) { logo.src = s.logo_url; logo.style.display = "block"; var m = $("#brand-mark"); if (m) m.style.display = "none"; }
    var tag = $("#brand-tagline"); if (tag) tag.textContent = s.tagline || "";
    var foot = $("#footer-brand"); if (foot) foot.textContent = s.business_name || "Anaxx Commerce";
    var footTag = $("#footer-tagline"); if (footTag) footTag.textContent = s.tagline || "";
    /* FIX 6: the same WhatsApp number now drives two buttons: the contact
       section one and the compact one in the sticky header. */
    var waBtns = [$("#whatsapp-btn"), $("#header-whatsapp-btn")].filter(Boolean);
    if (waBtns.length) {
      if (s.whatsapp_number) {
        var num = String(s.whatsapp_number).replace(/[^0-9]/g, "");
        var waHref = "https://wa.me/" + num + "?text=" + encodeURIComponent("Hello " + (s.business_name || "Anaxx Commerce") + ", I'd like to enquire about an online store.");
        waBtns.forEach(function (b) { b.href = waHref; b.style.display = ""; });
      } else {
        waBtns.forEach(function (b) { b.style.display = "none"; });
      }
    }
    var mailLink = $("#email-link");
    if (mailLink) {
      if (s.email) { mailLink.href = "mailto:" + s.email; mailLink.textContent = s.email; mailLink.style.display = ""; }
      else mailLink.style.display = "none";
    }
    var addr = $("#address-line");
    if (addr) { if (s.address) { addr.textContent = s.address; addr.style.display = ""; } else addr.style.display = "none"; }
    var heroTitle = $("#hero-title"); if (heroTitle) heroTitle.textContent = s.hero_title || s.tagline || "";
    var heroSub = $("#hero-subtitle"); if (heroSub) heroSub.textContent = s.hero_subtitle || "";
    var p1 = $("#hero-primary-cta"); if (p1) { p1.textContent = s.hero_primary_cta_label || "Explore Our Services"; p1.setAttribute("href", s.hero_primary_cta_url || "#services"); }
    var p2 = $("#hero-secondary-cta"); if (p2) { p2.textContent = s.hero_secondary_cta_label || "View Our Work"; p2.setAttribute("href", s.hero_secondary_cta_url || "#portfolio"); }
    /* Hero visual: admin-uploaded image replaces the mock when set.
       Falls back to the illustrative mock if the image fails to load. */
    var heroImg = $("#hero-image"), heroMock = $("#hero-mock");
    if (heroImg && heroMock) {
      if (s.hero_image_url) {
        heroImg.onerror = function () { heroImg.style.display = "none"; heroMock.style.display = ""; };
        heroImg.src = s.hero_image_url; heroImg.style.display = ""; heroMock.style.display = "none";
      } else { heroImg.style.display = "none"; heroMock.style.display = ""; }
    }
    var aboutTitle = $("#about-title"); if (aboutTitle) aboutTitle.textContent = s.about_title || "";
    var aboutBody = $("#about-body");
    if (aboutBody && s.about_body) aboutBody.innerHTML = esc(s.about_body).split(/\n{2,}/).map(function (p) { return "<p>" + p.replace(/\n/g, "<br>") + "</p>"; }).join("");
    var mission = $("#about-mission"); if (mission) mission.textContent = s.about_mission || "";
  }

  function renderNav() {
    var nav = $("#main-nav"); if (!nav) return;
    var items = state.nav.slice().sort(function (a, b) { return (a.sort_order || 0) - (b.sort_order || 0); });
    nav.innerHTML = items.map(function (n, i) {
      var cls = i === items.length - 1 ? ' class="nav-cta"' : "";
      return '<a' + cls + ' href="' + esc(n.url) + '">' + esc(n.label) + "</a>";
    }).join("");
  }
  function renderServices() {
    var el = $("#services-grid"); if (!el) return;
    var items = state.services.slice().sort(function (a, b) { return (a.sort_order || 0) - (b.sort_order || 0); });
    if (!items.length) { el.innerHTML = '<div class="empty">Services coming soon.</div>'; return; }
    el.innerHTML = items.map(function (s) {
      var img = s.image_url ? '<img src="' + esc(s.image_url) + '" alt="" style="width:100%;height:160px;object-fit:cover;border-radius:12px;margin-bottom:14px" loading="lazy">' : '<div class="card-icon">' + esc(icon(s.icon)) + "</div>";
      var draft = state.preview && s.status === "draft" ? '<span class="draft-badge">DRAFT</span>' : "";
      return '<article class="card reveal"><div>' + img + "</div><h3>" + esc(s.title) + draft + "</h3><p>" + esc(s.description || "") + "</p></article>";
    }).join("");
  }
  function renderPortfolio() {
    var el = $("#portfolio-grid"); if (!el) return;
    var items = state.portfolio.slice().sort(function (a, b) { return (a.sort_order || 0) - (b.sort_order || 0); });
    if (!items.length) { el.innerHTML = '<div class="empty">Portfolio coming soon.</div>'; return; }
    el.innerHTML = items.map(function (p) {
      var media = p.image_url ? '<img src="' + esc(p.image_url) + '" alt="' + esc(p.title) + '" loading="lazy">' : '<div style="height:220px;background:linear-gradient(135deg,var(--ivory-2),var(--bronze-soft));display:grid;place-items:center;font-family:var(--serif);font-size:1.3rem;color:var(--charcoal);padding:20px;text-align:center">' + esc(p.title) + "</div>";
      var demo = p.is_demo ? '<span class="demo-tag">DEMONSTRATION</span>' : "";
      var draft = state.preview && p.status === "draft" ? '<span class="draft-badge">DRAFT</span>' : "";
      var link = p.project_url ? '<p><a href="' + esc(p.project_url) + '" target="_blank" rel="noopener">View project →</a></p>' : "";
      return '<article class="card portfolio-card reveal">' + media + '<div class="portfolio-body">' + demo + draft + "<h3>" + esc(p.title) + "</h3>" + (p.category ? '<p class="muted">' + esc(p.category) + "</p>" : "") + "<p>" + esc(p.description || "") + "</p>" + link + "</div></article>";
    }).join("");
  }
  function renderPricing() {
    var el = $("#pricing-grid"); if (!el) return;
    var items = state.pricing.slice().sort(function (a, b) { return (a.sort_order || 0) - (b.sort_order || 0); });
    if (!items.length) { el.innerHTML = '<div class="empty">Pricing coming soon.</div>'; return; }
    el.innerHTML = items.map(function (p) {
      var feats = Array.isArray(p.features) ? p.features : [];
      var draft = state.preview && p.status === "draft" ? '<span class="draft-badge">DRAFT</span>' : "";
      return '<article class="card price-card reveal' + (p.is_featured ? " featured" : "") + '"><h3>' + esc(p.name) + draft + '</h3><div class="price">' + esc(p.price) + "</div><p>" + esc(p.description || "") + '</p><ul class="check-list">' + feats.map(function (f) { return "<li>" + esc(f) + "</li>"; }).join("") + '</ul><a class="btn btn-outline btn-block" href="#contact">Enquire about this package</a></article>';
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
    var items = state.testimonials.slice().sort(function (a, b) { return (a.sort_order || 0) - (b.sort_order || 0); });
    if (!items.length) { el.innerHTML = '<div class="empty">Testimonials will appear here once added.</div>'; return; }
    el.innerHTML = items.map(function (t) {
      var stars = t.rating ? "★".repeat(Math.max(0, Math.min(5, t.rating))) : "";
      return '<article class="card reveal"><p style="font-size:1.05rem">“' + esc(t.quote || "") + '”</p>' + (stars ? '<p style="color:#7A5A2E">' + stars + "</p>" : "") + "<p><strong>" + esc(t.name) + "</strong>" + (t.role ? '<br><span class="muted">' + esc(t.role) + "</span>" : "") + "</p></article>";
    }).join("");
  }
  function renderSocials() {
    var el = $("#social-links"); if (!el) return;
    var items = state.socials.slice().sort(function (a, b) { return (a.sort_order || 0) - (b.sort_order || 0); });
    el.innerHTML = items.map(function (s) { return '<a href="' + esc(s.url) + '" target="_blank" rel="noopener">' + esc(s.platform) + "</a>"; }).join("");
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
    var main = $("#main"); if (!main) return;
    var secs = state.sections.slice().sort(function (a, b) { return (a.sort_order || 0) - (b.sort_order || 0); });
    var used = {};
    var ordered = [];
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
      if (icon) icon.textContent = dark ? "☀" : "☾";
      btn.setAttribute("aria-pressed", String(dark));
      btn.setAttribute("aria-label", dark ? "Switch to light mode" : "Switch to dark mode");
      btn.title = dark ? "Switch to light mode" : "Switch to dark mode";
    }
    sync();
    btn.addEventListener("click", function () {
      var next = document.documentElement.getAttribute("data-theme") === "dark" ? "light" : "dark";
      document.documentElement.setAttribute("data-theme", next);
      try { localStorage.setItem("anaxx-theme", next); } catch (e) {}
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
    if (toggle && nav) {
      toggle.addEventListener("click", function () { var open = nav.classList.toggle("open"); toggle.setAttribute("aria-expanded", String(open)); });
      /* Keyboard: Escape closes, focus returns to toggle */
      document.addEventListener("keydown", function (e) {
        if (e.key === "Escape" && nav.classList.contains("open")) { nav.classList.remove("open"); toggle.setAttribute("aria-expanded", "false"); toggle.focus(); }
      });
    }
    if (nav) nav.addEventListener("click", function (e) { if (e.target.tagName === "A") { nav.classList.remove("open"); if (toggle) toggle.setAttribute("aria-expanded", "false"); } });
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
      /* Close mobile nav if open */
      var nav = $("#main-nav"), toggle = $("#nav-toggle");
      if (nav && nav.classList.contains("open")) { nav.classList.remove("open"); if (toggle) toggle.setAttribute("aria-expanded", "false"); }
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
      if (db) db.from("enquiries").insert([payload]).then(function (res) { if (res.error) err(); else done(); });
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
  function loadFromSeed() {
    var s = window.ANAXX_SEED || {};
    state.settings = s.settings || {}; state.nav = s.nav || []; state.services = s.services || [];
    state.portfolio = s.portfolio || []; state.pricing = s.pricing || []; state.faqs = s.faqs || [];
    state.testimonials = s.testimonials || []; state.socials = s.socials || []; state.sections = s.sections || [];
    renderAll();
    var badge = $("#preview-badge"); if (badge) badge.style.display = "";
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
        showContentError(new Error("Supabase is configured but the SDK did not load. Check the CDN script tag and its integrity hash."));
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

  function renderAll() {
    applySettings(state.settings); renderNav(); renderServices(); renderPortfolio();
    renderPricing(); renderFaqs(); renderTestimonials(); renderSocials(); applySections(); initReveal();
  }

  document.addEventListener("DOMContentLoaded", function () {
    initNav(); initTheme(); initForm(); initImageFade(); initScrollSpy(); initAnchors();
    /* FIX 3: one loader. Seed/preview data only when Supabase is genuinely
       unconfigured; otherwise a real fetch, and an honest error state (with a
       working retry) if that fetch fails. */
    loadSite(false);
  });
})();
