/* ============================================================
   ANAXX COMMERCE — Vendor portal
   A vendor signs in with email + password and manages only her own
   store: name/status are read-only here (Anaxx can also edit them),
   products are fully editable. All access is enforced by RLS on the
   database, not by this file.
   ============================================================ */
(function () {
  "use strict";

  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  /* first element that exists out of a list of selectors: the markup and the
     script have drifted apart before, and a single missing id used to throw
     and leave the whole page blank. */
  function one(sels) { for (var i = 0; i < sels.length; i++) { var el = $(sels[i]); if (el) return el; } return null; }
  /* bind only when the element is there, so one absent node can never abort init */
  function on(sel, evt, fn) { var el = typeof sel === "string" ? one([sel]) : sel; if (el) el.addEventListener(evt, fn); return el; }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function toast(msg) { var t = $("#toast"); if (!t) return; t.textContent = msg; t.classList.add("show"); setTimeout(function () { t.classList.remove("show"); }, 3200); }
  function stuckAlert(id, msg, ok) { var el = $("#" + id); if (!el) return; el.className = "alert " + (ok ? "alert-ok" : "alert-error"); el.textContent = msg; el.style.display = ""; }
  function clearAlert(id) { var el = $("#" + id); if (el) { el.style.display = "none"; el.textContent = ""; } }
  function copyText(text, btn) {
    function done() {
      toast("Link copied.");
      if (btn) { var old = btn.textContent; btn.textContent = "Copied"; btn.classList.add("is-copied"); setTimeout(function () { btn.textContent = old; btn.classList.remove("is-copied"); }, 1800); }
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done, function () { window.prompt("Copy this link:", text); });
    } else {
      var tmp = document.createElement("textarea");
      tmp.value = text; tmp.setAttribute("readonly", ""); tmp.style.position = "fixed"; tmp.style.opacity = "0";
      document.body.appendChild(tmp); tmp.select();
      try { document.execCommand("copy"); done(); } catch (e) { window.prompt("Copy this link:", text); }
      document.body.removeChild(tmp);
    }
  }
  function money(v, cur) {
    if (v === null || v === undefined || v === "") return "Price not set";
    var n = Number(v);
    if (isNaN(n)) return esc(String(v));
    var c = cur || "NGN";
    var sym = c === "NGN" ? "\u20a6" : c + " ";
    return sym + n.toLocaleString("en-NG", { minimumFractionDigits: 0, maximumFractionDigits: 2 });
  }
  function stockBadge(s) {
    var v = s || "in_stock";
    if (v === "sold_out") return '<span class="badge badge-hidden">sold out</span>';
    if (v === "low_stock") return '<span class="badge badge-draft">low stock</span>';
    return '<span class="badge badge-new">in stock</span>';
  }
  function storeSlug(v) {
    return String(v || "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60);
  }

  var STOCK_STATES = ["in_stock", "low_stock", "sold_out"];
  var STORE_RUNTIME_BASE = "https://anaxx-storefront-preview.pages.dev";
  /* The shared runtime resolves every store from its slug. A saved external
     live URL wins; missing legacy URLs use the current runtime route. */
  function storeLink(s) {
    if (!s) return "";
    var live = (s.live_url || "").trim();
    if (live) return live;
    return storeUrl(s.slug);
  }
  function storeUrl(slug) {
    var base = (window.STOREFRONT_RUNTIME_ORIGIN || STORE_RUNTIME_BASE).replace(/\/+$/, "");
    return base + "/s/" + encodeURIComponent(slug || "");
  }

  var db = null;
  var vendorRefreshTimer = null;
  var state = { user: null, member: null, memberships: [], store: null, products: [], categories: [], categoriesMissing: false, contact: null, tickets: [], notifications: [], announcements: [], activity: [], busy: false };

  /* ---------- screens ---------- */
  function show(id) {
    ["#auth-screen", "#pending-screen", "#portal-screen", "#fatal-screen"].forEach(function (s) {
      var el = $(s); if (el) el.hidden = s !== id;
    });
  }

  function fatal(msg) {
    show("#fatal-screen");
    var el = $("#fatal-msg"); if (el) el.textContent = msg;
  }

  /* init trouble: never a blank page. The login stays on screen with the
     reason written above the fields, because a vendor with no visible form
     has nothing to do but think the site is broken. */
  function softFail(msg) {
    try { show("#auth-screen"); } catch (e) {}
    try { stuckAlert("auth-alert", msg, false); } catch (e) {}
  }

  /* ---------- init ---------- */
  function boot() {
    /* 1. the login is shown before anything async runs, so the page is never
       empty even if the SDK, the network or the database is slow or broken. */
    show("#auth-screen");

    var status = (window.AnaxxDB && window.AnaxxDB.getStatus) ? window.AnaxxDB.getStatus() : "sdk";
    if (status !== "ok") {
      softFail(status === "config"
        ? "This page cannot reach the store database: the site config is missing its keys. Tell Anaxx and he will fix it."
        : "The sign-in library did not load. Refresh the page; if it stays like this, tell Anaxx.");
      return;
    }

    try {
      db = window.AnaxxDB.getClient();
    } catch (e) {
      db = null;
    }
    if (!db) {
      softFail("The sign-in library did not load. Refresh the page; if it stays like this, tell Anaxx.");
      return;
    }

    /* 2. wiring is isolated: a broken control must not stop the login appearing */
    try { wireAuthForms(); } catch (e) { if (window.console) console.error("vendor auth wiring:", e); }
    try { wirePortal(); } catch (e) { if (window.console) console.error("vendor portal wiring:", e); }

    try {
      db.auth.getSession().then(function (res) {
        var s = res && res.data && res.data.session;
        onSession(s);
      }, function () { onSession(null); });
      db.auth.onAuthStateChange(function (_evt, session) { onSession(session); });
    } catch (e) {
      onSession(null);
    }
  }


  /* ---------- show/hide password toggles ----------
     Every password field gets its own independent button. The button is
     type="button" so it can never submit a form, it sits inside the field's
     reserved right padding (no layout shift), and pointer/mouse down is
     prevented so tapping it does not steal focus from the input. The SVG
     pair is swapped by aria-pressed in CSS. */
  function initPwToggles() {
    var wraps = document.querySelectorAll(".pw-wrap");
    for (var i = 0; i < wraps.length; i++) {
      (function (wrap) {
        var btn = wrap.querySelector("[data-pw-toggle]");
        var input = wrap.querySelector("input");
        if (!btn || !input || btn.getAttribute("data-pw-ready")) return;
        btn.setAttribute("data-pw-ready", "1");
        function keepFocus(e) { e.preventDefault(); }
        if (window.PointerEvent) btn.addEventListener("pointerdown", keepFocus);
        else btn.addEventListener("mousedown", keepFocus);
        btn.addEventListener("click", function () {
          var show = input.type === "password";
          var wasFocused = document.activeElement === input;
          var caret = null;
          try { caret = input.selectionStart; } catch (e) { caret = null; }
          input.type = show ? "text" : "password";
          btn.setAttribute("aria-pressed", show ? "true" : "false");
          btn.setAttribute("aria-label", show ? "Hide password" : "Show password");
          btn.setAttribute("title", show ? "Hide password" : "Show password");
          if (wasFocused) {
            try { input.focus({ preventScroll: true }); } catch (e) { input.focus(); }
            if (caret !== null) { try { input.setSelectionRange(caret, caret); } catch (e) {} }
          }
        });
      })(wraps[i]);
    }
  }
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initPwToggles);
  } else {
    initPwToggles();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }

  async function onSession(session) {
    state.user = session && session.user ? session.user : null;
    if (!state.user) {
      state.member = null; state.store = null; state.products = [];
      show("#auth-screen");
      var who = $("#auth-signed-out-note");
      if (who) who.hidden = true;
      return;
    }
    /* a failure while loading the store must land somewhere visible: the
       login with the reason, never a portal shell that never fills in */
    try {
      await loadVendor();
    } catch (e) {
      softFail("Signed in, but your store could not be loaded: " + ((e && e.message) || "unknown error") + ". Reload the page; if it repeats, tell Anaxx.");
    }
  }
  /* ---------- auth forms ---------- */
  function wireAuthForms() {
    /* the markup names these #mode-signin / #mode-signup; older builds used
       #signin-form / #signup-form. Accept either, and never assume. */
    var signinForm = one(["#signin-form", "#mode-signin"]);
    var signupForm = one(["#signup-form", "#mode-signup"]);
    var modes = { in: signinForm, up: signupForm };

    $$("[data-auth-mode]").forEach(function (b) {
      b.addEventListener("click", function () {
        var m = b.getAttribute("data-auth-mode");
        if (modes.in) modes.in.hidden = m !== "in";
        if (modes.up) modes.up.hidden = m !== "up";
        clearAlert("auth-alert");
        $$("[data-auth-mode]").forEach(function (x) { x.classList.toggle("is-active", x === b); });
      });
    });

    if (signinForm) signinForm.addEventListener("submit", async function (e) {
      e.preventDefault();
      clearAlert("auth-alert");
      var btn = $("#signin-btn");
      var email = $("#si-email").value.trim();
      var pw = $("#si-pw").value;
      if (!email || !pw) return stuckAlert("auth-alert", "Enter your email and password.", false);
      btn.disabled = true; btn.textContent = "Signing in\u2026";
      try {
        var r = await db.auth.signInWithPassword({ email: email, password: pw });
        if (r.error) throw r.error;
        signinForm.reset();
      } catch (err) {
        stuckAlert("auth-alert", friendlyAuthError(err), false);
      } finally {
        btn.disabled = false; btn.textContent = "Sign in";
      }
    });

    if (signupForm) signupForm.addEventListener("submit", async function (e) {
      e.preventDefault();
      clearAlert("auth-alert");
      var btn = $("#signup-btn");
      var email = $("#su-email").value.trim();
      var pw = $("#su-pw").value;
      var pw2 = $("#su-pw2").value;
      if (!email || !pw) return stuckAlert("auth-alert", "Enter your email and a password.", false);
      if (pw.length < 8) return stuckAlert("auth-alert", "Password must be at least 8 characters.", false);
      if (pw !== pw2) return stuckAlert("auth-alert", "The two passwords do not match.", false);
      btn.disabled = true; btn.textContent = "Creating\u2026";
      try {
        var r = await db.auth.signUp({ email: email, password: pw });
        if (r.error) throw r.error;
        if (r.data && r.data.session) {
          signupForm.reset();
        } else {
          stuckAlert("auth-alert", "Account created but not signed in. Email confirmation is switched on, so check your inbox and open the link, then sign in here.", true);
        }
      } catch (err) {
        stuckAlert("auth-alert", friendlyAuthError(err), false);
      } finally {
        btn.disabled = false; btn.textContent = "Create my sign-in";
      }
    });

    on("#auth-signout-btn", "click", signOut);
  }

  function friendlyAuthError(err) {
    var m = String((err && err.message) || "something went wrong");
    if (/invalid login credentials/i.test(m)) return "That email and password do not match. Check both and try again.";
    if (/email not confirmed/i.test(m)) return "This email has not been confirmed yet. Open the confirmation link in your inbox, then sign in.";
    if (/already registered|already exists/i.test(m)) return "That email already has a sign-in. Use the sign-in tab instead.";
    if (/rate limit|too many/i.test(m)) return "Too many attempts in a short time. Wait a few minutes and try again.";
    if (/password.*(short|weak|characters)/i.test(m)) return "Password is too short. Use at least 8 characters.";
    return m;
  }

  async function signOut() {
    try { await db.auth.signOut(); } catch (e) {}
    state.user = null; state.member = null; state.memberships = []; state.store = null; state.products = [];
    show("#auth-screen");
  }

  /* ---------- load my store ---------- */
  async function loadVendor() {
    // 1. if Anaxx attached this email before she signed up, take the invite now
    try { await db.rpc("claim_store_invite"); } catch (e) {}

    /* Only this account's memberships. This used to be an unfiltered select
       plus rows.filter(r => r.stores)[0], which handed whoever signed in the
       first membership in the table. is_admin() lets the admin read every row,
       so the admin landed in a stranger's store. Two explicit lookups now: by
       auth user id, and by email for an invite row not claimed onto that id
       yet. A row matched by both is kept once. */
    var uid = state.user.id;
    var mail = String(state.user.email || "").trim();
    var SEL = "id,store_id,role,email,user_id,stores(id,name,slug,status,currency,logo_url,tagline,whatsapp_number,live_url,theme,tier)";
    var rows = [];
    var firstErr = null;

    var byId = await db.from("store_members").select(SEL).eq("user_id", uid)
      .order("created_at", { ascending: true });
    if (byId.error) firstErr = byId.error;
    else rows = rows.concat(byId.data || []);

    if (mail) {
      var byMail = await db.from("store_members").select(SEL).ilike("email", mail)
        .order("created_at", { ascending: true });
      if (byMail.error) { if (!firstErr) firstErr = byMail.error; }
      else {
        (byMail.data || []).forEach(function (r) {
          var seen = false;
          for (var k = 0; k < rows.length; k++) { if (rows[k].id === r.id) { seen = true; break; } }
          if (!seen) rows.push(r);
        });
      }
    }

    if (firstErr && !rows.length) {
      // a missing table means the migration was not run; say so plainly
      if (/does not exist|schema cache/i.test(firstErr.message || "")) {
        fatal("The vendor accounts table is not in the database yet. Ask Anaxx to run database/migration_007_store_members.sql.");
        return;
      }
      fatal("Could not load your store: " + firstErr.message);
      return;
    }

    /* a membership whose store is gone, or hidden by RLS, is not a store */
    var usable = rows.filter(function (r) { return r.stores; });

    if (!usable.length) {
      var em = $("#pending-email");
      if (em) em.textContent = mail || "";
      /* The admin account carries no store of its own and must not be handed
         someone else's. Say where the admin work actually lives. */
      var isAdmin = false;
      try {
        var adm = await db.rpc("is_admin");
        if (!adm.error && adm.data === true) isAdmin = true;
      } catch (e) {}
      if (!isAdmin) {
        /* same server-side role test the admin console uses */
        try {
          var arow = await db.from("admin_users").select("user_id").eq("user_id", uid).maybeSingle();
          if (!arow.error && arow.data) isAdmin = true;
        } catch (e) {}
      }
      if (isAdmin) {
        var pend = $("#pending-screen");
        if (pend) {
          var h1 = pend.querySelector(".vendor-h1");
          var copies = pend.querySelectorAll(".vendor-copy");
          if (h1) h1.textContent = "This is the vendor portal";
          if (copies[0]) copies[0].innerHTML = "You are signed in as <strong>" + esc(mail) + "</strong>, the Anaxx admin account. No store is attached to it, so there is nothing here to manage.";
          if (copies[1]) copies[1].innerHTML = 'Every store is managed from the admin console: <a href="/admin/">open /admin</a>. The vendor portal is for vendor logins, one store each.';
        }
      }
      show("#pending-screen");
      return;
    }

    /* More than one store on this login: keep the pick and allow a switch from
       the top bar, instead of silently opening whichever row came first. */
    state.memberships = usable;
    var remembered = null;
    try { remembered = sessionStorage.getItem("anaxx.vendorMember"); } catch (e) {}
    var pick = null;
    for (var m = 0; m < usable.length; m++) { if (usable[m].id === remembered) pick = usable[m]; }
    state.member = pick || usable[0];
    state.store = state.member.stores;

    await renderPortal();
  }

  /* ---------- render ---------- */
  /* Shown only when the login owns more than one store. */
  function paintStorePicker() {
    var wrap = $("#vendor-store-pick-wrap"), sel = $("#vendor-store-pick");
    if (!wrap || !sel) return;
    var list = state.memberships || [];
    if (list.length < 2) { wrap.hidden = true; sel.innerHTML = ""; return; }
    wrap.hidden = false;
    sel.innerHTML = list.map(function (r) {
      return '<option value="' + esc(r.id) + '"' + (state.member && r.id === state.member.id ? " selected" : "") + ">" + esc(r.stores.name) + "</option>";
    }).join("");
  }
  async function switchStore(memberId) {
    var hit = null;
    (state.memberships || []).forEach(function (r) { if (r.id === memberId) hit = r; });
    if (!hit || !hit.stores || (state.member && hit.id === state.member.id)) return;
    state.member = hit;
    state.store = hit.stores;
    try { sessionStorage.setItem("anaxx.vendorMember", hit.id); } catch (e) {}
    state.categories = []; state.products = [];
    paintPortal();
    paintStorePicker();
    await loadProducts();
    await loadCategories();
    await loadVendorContact();
    await loadVendorTickets();
  }

  async function renderPortal() {
    show("#portal-screen");
    try {
      paintPortal();
    } catch (e) {
      /* a rendering fault shows the login with the reason instead of an empty shell */
      softFail("Your store opened but part of the page failed to draw. Reload the page; if it repeats, tell Anaxx: " + ((e && e.message) || "unknown error"));
      return;
    }
    paintStorePicker();
    await loadProducts();
    await loadCategories();
    await loadVendorContact();
    await loadVendorTickets();
    await loadVendorUpdates();
    startVendorTargetRefresh();
  }

  function startVendorTargetRefresh() {
    if (vendorRefreshTimer) return;
    vendorRefreshTimer = window.setInterval(async function() {
      if (!state.user || !state.store || $("#modal").classList.contains("open")) return;
      var active = document.activeElement;
      if (active && /^(INPUT|TEXTAREA|SELECT)$/.test(active.tagName)) return;
      var contactForm = $("#vendor-contact-form"), careForm = $("#vendor-care-form");
      if ((contactForm && contactForm.dataset.dirty === "1") || (careForm && careForm.dataset.dirty === "1")) return;
      try { await loadProducts(); await loadCategories(); await loadVendorContact(); await loadVendorTickets(); await loadVendorUpdates(); }
      catch (err) { if (window.console) console.warn("Targeted vendor refresh failed:", err); }
    }, 15000);
  }

  function paintPortal() {
    var s = state.store;

    var nameEl = $("#vendor-store-name");
    if (nameEl) nameEl.textContent = s.name || "Your store";
    var planEl = $("#vendor-plan-badge");
    if (planEl) {
      var rawTier = String(s.tier || "").trim().toLowerCase().replace(/[ _]+/g, "-");
      var isGrowth = rawTier === "growth" || rawTier === "growth-pack" || rawTier === "growthpack";
      var isStarter = rawTier === "starter" || rawTier === "starter-pack" || rawTier === "starterpack";
      planEl.dataset.tier = isGrowth ? "growth" : isStarter ? "starter" : "unknown";
      planEl.textContent = isGrowth ? "GROWTH PACK" : isStarter ? "STARTER PACK" : "PLAN NOT SET";
      planEl.title = isGrowth ? "Your current store plan: Growth Pack" : isStarter ? "Your current store plan: Starter Pack" : "Your current plan could not be identified. Contact Anaxx.";
    }
    var statusEl = $("#vendor-store-status");
    if (statusEl) statusEl.innerHTML = '<span class="badge ' + (s.status === "live" ? "badge-new" : s.status === "archived" ? "badge-hidden" : "badge-draft") + '">' +
      esc(s.status || "draft") + "</span>";
    var statusNote = $("#vendor-status-note");
    if (statusNote) {
      statusNote.textContent = s.status === "live"
        ? "Your store is live. Shoppers with the link can see it."
        : s.status === "archived"
          ? "This store is archived, so it is not public. Anaxx can restore it."
          : "Your store is still a draft, so it is not public yet. Anaxx publishes it.";
    }
    var logo = $("#vendor-logo");
    if (logo) {
      if (s.logo_url) { logo.src = s.logo_url; logo.hidden = false; }
      else { logo.hidden = true; logo.removeAttribute("src"); }
    }
    var signedEmail = $("#vendor-who");
    if (signedEmail) signedEmail.textContent = state.user.email || "";

    var url = storeLink(s);
    var linkInput = $("#vendor-link-input");
    if (linkInput) linkInput.value = url;
    var copyBtn = $("#vendor-copy-link-btn");
    if (copyBtn) copyBtn.onclick = function () { copyText(url, copyBtn); };
    var prev = $("#vendor-preview-btn");
    if (prev) {
      prev.href = url || "#";
      prev.textContent = url ? "Open my store" : "Preview my store";
    }
    var linkNote = $("#vendor-link-note");
    if (linkNote) {
      linkNote.textContent = (s.live_url || "").trim()
        ? "This is your live storefront. Send it to customers; they order through WhatsApp."
        : "Send this link to customers. They order through WhatsApp.";
    }
    var brandBtn = $("#vendor-brand-btn");
    if (brandBtn) brandBtn.onclick = function () { brandForm(); };
    var voiceBtn = $("#vendor-brand-voice-btn");
    if (voiceBtn) voiceBtn.onclick = function () { brandVoiceForm(); };

    var pwMail = $("#pw-email");
    if (pwMail) pwMail.textContent = state.user.email || "";
  }

  async function loadProducts() {
    var s = state.store;
    if (!s) return;
    var res = await db.from("store_products").select("*").eq("store_id", s.id)
      .order("sort_order", { ascending: true }).order("created_at", { ascending: true });
    if (res.error) {
      $("#vendor-products").innerHTML = '<div class="empty">Could not load your products: ' + esc(res.error.message) + "</div>";
      return;
    }
    state.products = res.data || [];
    renderProducts();
  }

  function renderProducts() {
    var el = $("#vendor-products");
    var count = $("#vendor-product-count");
    if (count) count.textContent = state.products.length ? "(" + state.products.length + ")" : "";
    if (!state.products.length) {
      el.innerHTML = '<div class="empty">No products yet. Tap <strong>Add product</strong> to put the first one up.</div>';
      return;
    }
    el.innerHTML = state.products.map(function (p, i) {
      var thumb = p.image_url
        ? '<img class="vp-thumb" src="' + esc(p.image_url) + '" alt="" loading="lazy">'
        : '<span class="vp-thumb vp-thumb-empty" aria-hidden="true">' + esc((p.name || "?").slice(0, 1).toUpperCase()) + "</span>";
      var was = p.price_was ? ' <s class="vp-was">' + money(p.price_was, p.currency || state.store.currency) + "</s>" : "";
      return '<article class="vp-card' + (p.is_visible === false ? " is-hidden" : "") + '">' +
        thumb +
        '<div class="vp-card-main">' +
          '<div class="vp-card-title"><strong>' + esc(p.name) + "</strong>" +
            (p.is_visible === false ? ' <span class="badge badge-hidden">hidden</span>' : "") +
            " " + stockBadge(p.stock_status) +
          "</div>" +
          (p.category ? '<span class="vp-cat">' + esc(p.category) + "</span>" : "") +
          '<div class="vp-price">' + money(p.price, p.currency || state.store.currency) + was + "</div>" +
        "</div>" +
        '<div class="vp-card-actions">' +
          '<button class="btn btn-outline btn-sm" data-pact="edit" data-i="' + i + '">Edit</button>' +
          '<button class="btn btn-ghost btn-sm" data-pact="vis" data-i="' + i + '">' + (p.is_visible === false ? "Show" : "Hide") + "</button>" +
          '<button class="btn btn-danger btn-sm" data-pact="del" data-i="' + i + '">Delete</button>' +
        "</div></article>";
    }).join("");

    $$("button[data-pact]", el).forEach(function (b) {
      b.addEventListener("click", async function () {
        var i = +b.getAttribute("data-i"), act = b.getAttribute("data-pact"), p = state.products[i];
        if (!p) return;
        if (act === "edit") return productForm(p);
        if (act === "vis") {
          b.disabled = true;
          var r = await db.from("store_products").update({ is_visible: !p.is_visible }).eq("id", p.id);
          b.disabled = false;
          if (r.error) return toast("Could not change that: " + r.error.message);
          await loadProducts();
          return toast(p.is_visible ? "Product hidden from your storefront." : "Product is showing on your storefront.");
        }
        if (act === "del") {
          var approved = await confirmInPortal("Delete product?", "Delete “" + p.name + "”? This cannot be undone.", "Delete product");
          if (!approved) return;
          b.disabled = true;
          var d = await db.from("store_products").delete().eq("id", p.id);
          b.disabled = false;
          if (d.error) return toast("Could not delete: " + d.error.message);
          await loadProducts();
          return toast("Product deleted.");
        }
      });
    });
  }

  /* ---------- categories (migration_011) ----------
     The vendor owns the chip list for her own store: she can add, rename,
     reorder and delete. RLS lets her write only rows whose store_id is her
     store. Deleting a category never deletes a product: the product keeps
     the category text it had and simply stops having that chip. */
  function catKey(name) { return String(name == null ? "" : name).trim().toLowerCase(); }
  function plural(n, one, many) { return n + " " + (n === 1 ? one : many); }
  function catCount(name) {
    var k = catKey(name);
    if (!k) return 0;
    return state.products.filter(function (p) { return catKey(p.category) === k; }).length;
  }
  function findCategory(raw) {
    var k = catKey(raw);
    if (!k) return null;
    for (var i = 0; i < state.categories.length; i++) {
      if (catKey(state.categories[i].name) === k) return state.categories[i];
    }
    return null;
  }
  function nextCatOrder() {
    var max = 0;
    state.categories.forEach(function (c) { var n = Number(c.display_order) || 0; if (n > max) max = n; });
    return max + 10;
  }
  function catNameRules(raw) {
    var clean = String(raw == null ? "" : raw).replace(/\s+/g, " ").trim();
    if (!clean) throw new Error("Give the category a name.");
    if (clean.length > 60) throw new Error("Keep category names under 60 characters.");
    return clean;
  }
  async function loadCategories() {
    var s = state.store;
    if (!s) return;
    state.categories = [];
    state.categoriesMissing = false;
    var res = await db.from("store_categories").select("id,name,display_order")
      .eq("store_id", s.id)
      .order("display_order", { ascending: true })
      .order("name", { ascending: true });
    if (res.error) {
      state.categoriesMissing = /does not exist|schema cache|relation|no such table/i.test(res.error.message || "");
    } else {
      state.categories = res.data || [];
    }
    renderCategories();
  }
  async function ensureCategory(raw) {
    var clean = catNameRules(raw);
    var hit = findCategory(clean);
    if (hit) return hit.name;
    var r = await db.from("store_categories")
      .insert([{ store_id: state.store.id, name: clean, display_order: nextCatOrder() }]).select();
    if (r.error) {
      if (/does not exist|schema cache|relation/i.test(r.error.message || "")) return clean;
      if (/duplicate|unique/i.test(r.error.message || "")) {
        await loadCategories();
        var again = findCategory(clean);
        if (again) return again.name;
      }
      throw r.error;
    }
    if (!r.data || !r.data.length) throw new Error("Could not save that category.");
    await loadCategories();
    return r.data[0].name || clean;
  }

  function renderCategories() {
    var el = $("#vendor-categories");
    var count = $("#vendor-category-count");
    var form = $("#vc-add-form");
    if (!el) return;
    wireCategoryAdd();
    if (state.categoriesMissing) {
      if (count) count.textContent = "";
      if (form) form.hidden = true;
      el.innerHTML = '<div class="empty">Categories are not switched on for your shop yet. Anaxx turns them on; until then each product keeps the category you typed on it.</div>';
      return;
    }
    if (form) form.hidden = false;
    var rows = state.categories;
    if (count) count.textContent = rows.length ? "(" + rows.length + ")" : "";

    if (!rows.length) {
      var seen = {}, sug = [];
      state.products.forEach(function (p) {
        var name = String(p.category || "").trim();
        if (!name || seen[catKey(name)]) return;
        seen[catKey(name)] = 1;
        sug.push({ name: name, count: catCount(name) });
      });
      el.innerHTML = sug.length
        ? '<div class="empty empty-action"><strong>No category list yet.</strong>Your products are grouped by the category typed on each one. Tap the ones you already use to make them editable chips.' +
          '<div class="cat-suggest">' + sug.map(function (x, i) {
            return '<button type="button" class="chip-btn" data-cat-use="' + i + '">' + esc(x.name) + '<span class="cat-count">' + x.count + "</span></button>";
          }).join("") + "</div></div>"
        : '<div class="empty">No categories yet. Add the first one below, then pick it when you add a product.</div>';
      $$("button[data-cat-use]", el).forEach(function (b) {
        b.addEventListener("click", async function () {
          b.disabled = true;
          try { await ensureCategory(sug[+b.getAttribute("data-cat-use")].name); toast("Category saved."); }
          catch (err) { b.disabled = false; toast("Could not add that: " + ((err && err.message) || "unknown error")); }
        });
      });
      return;
    }

    el.innerHTML = '<div class="cat-list">' + rows.map(function (c, i) {
      var n = catCount(c.name);
      return '<div class="cat-row">' +
        '<span class="cat-name">' + esc(c.name) + "</span>" +
        '<span class="cat-count">' + (n ? plural(n, "product", "products") : "no products") + "</span>" +
        '<span class="cat-actions">' +
          '<button type="button" class="btn btn-ghost cat-move" data-cact="up" data-i="' + i + '"' + (i === 0 ? " disabled" : "") + ' aria-label="Move ' + esc(c.name) + ' up">&uarr;</button>' +
          '<button type="button" class="btn btn-ghost cat-move" data-cact="down" data-i="' + i + '"' + (i === rows.length - 1 ? " disabled" : "") + ' aria-label="Move ' + esc(c.name) + ' down">&darr;</button>' +
          '<button type="button" class="btn btn-outline btn-sm" data-cact="rename" data-i="' + i + '">Rename</button>' +
          '<button type="button" class="btn btn-danger btn-sm" data-cact="del" data-i="' + i + '">Delete</button>' +
        "</span></div>";
    }).join("") + "</div>";

    $$("button[data-cact]", el).forEach(function (b) {
      b.addEventListener("click", async function () {
        var i = +b.getAttribute("data-i"), act = b.getAttribute("data-cact"), c = state.categories[i];
        if (!c) return;
        if (act === "up" || act === "down") {
          var to = i + (act === "up" ? -1 : 1);
          if (to < 0 || to >= state.categories.length) return;
          var a = c, z = state.categories[to];
          var ao = Number(a.display_order) || 0, zo = Number(z.display_order) || 0;
          if (ao === zo) { ao = (i + 1) * 10; zo = (to + 1) * 10; }
          var r1 = await db.from("store_categories").update({ display_order: zo }).eq("id", a.id);
          if (r1.error) return toast("Could not move it: " + r1.error.message);
          var r2 = await db.from("store_categories").update({ display_order: ao }).eq("id", z.id);
          if (r2.error) return toast("Could not move it: " + r2.error.message);
          await loadCategories();
          return toast("Order saved.");
        }
        if (act === "rename") return renameCategory(c);
        if (act === "del") {
          var used = catCount(c.name);
          var approved = await confirmInPortal("Delete category?", "Delete “" + c.name + "”? " +
            (used ? plural(used, "product uses", "products use") + " this spelling. " : "") +
            "No product is deleted. Products in this category become uncategorised, and the category leaves your shop.", "Delete category");
          if (!approved) return;
          b.disabled = true;
          var key = catKey(c.name);
          var ids = state.products.filter(function (p) { return catKey(p.category) === key; }).map(function (p) { return p.id; });
          if (ids.length) {
            var up = await db.from("store_products").update({ category: null }).in("id", ids);
            if (up.error) { b.disabled = false; return toast("Could not delete: " + up.error.message); }
          }
          var d = await db.from("store_categories").delete().eq("id", c.id);
          b.disabled = false;
          if (d.error) return toast("Could not delete: " + d.error.message);
          await loadCategories();
          if (typeof loadProducts === "function") await loadProducts();
          return toast(used ? "Category deleted. " + plural(used, "product", "products") + " now uncategorised." : "Category deleted.");
        }
      });
    });
  }

  function wireCategoryAdd() {
    var form = $("#vc-add-form");
    if (!form || form.getAttribute("data-wired")) return;
    form.setAttribute("data-wired", "1");
    form.addEventListener("submit", async function (e) {
      e.preventDefault();
      var input = $("#vc-new-name"), btn = form.querySelector("button");
      btn.disabled = true;
      try {
        var clean = catNameRules(input.value);
        if (findCategory(clean)) throw new Error("\u201c" + clean + "\u201d is already a category in your shop.");
        var r = await db.from("store_categories").insert([{ store_id: state.store.id, name: clean, display_order: nextCatOrder() }]).select();
        if (r.error) throw r.error;
        if (!r.data || !r.data.length) throw new Error("Could not save that category.");
        input.value = "";
        await loadCategories();
        toast("Category added.");
      } catch (err) { toast("Could not add: " + ((err && err.message) || "unknown error")); }
      finally { btn.disabled = false; }
    });
  }

  function renameCategory(c) {
    var used = catCount(c.name);
    openModal("Rename category",
      '<form id="vc-rename-form"><div id="vc-rename-alert" class="alert" style="display:none"></div>' +
      '<div class="field"><label for="vc-rename-name">Category name</label>' +
      '<input id="vc-rename-name" value="' + esc(c.name) + '" maxlength="60" required>' +
      '<span class="hint">' + (used
        ? plural(used, "product uses", "products use") + ' \u201c' + esc(c.name) + '\u201d. They move to the new spelling with the rename.'
        : "No product uses this spelling yet, so this only changes the chip label.") + "</span></div>" +
      '<div class="modal-actions"><button type="button" class="btn btn-ghost" id="vc-rename-cancel">Cancel</button><button type="button" class="btn btn-primary" id="vc-rename-save">Save name</button></div></form>');
    on("#vc-rename-cancel", "click", closeModal);
    on("#vc-rename-save", "click", async function () {
      var btn = $("#vc-rename-save");
      btn.disabled = true; btn.textContent = "Saving\u2026";
      try {
        var clean = catNameRules($("#vc-rename-name").value);
        var clash = findCategory(clean);
        if (clash && clash.id !== c.id) throw new Error("You already have a category called \u201c" + clash.name + "\u201d.");
        if (clean === c.name) { closeModal(); return; }
        var r = await db.from("store_categories").update({ name: clean }).eq("id", c.id).select();
        if (r.error) throw r.error;
        if (!r.data || !r.data.length) throw new Error("The change was refused, so nothing was saved.");
        var k = catKey(c.name);
        var ids = state.products.filter(function (p) { return catKey(p.category) === k; }).map(function (p) { return p.id; });
        if (ids.length) {
          var up = await db.from("store_products").update({ category: clean }).in("id", ids);
          if (up.error) throw new Error("The category was renamed, but its products could not be updated: " + up.error.message);
        }
        closeModal();
        await loadProducts();
        await loadCategories();
        toast(used ? "Renamed. " + plural(used, "product", "products") + " moved with it." : "Category renamed.");
      } catch (err) {
        stuckAlert("vc-rename-alert", (err && err.message) || "unknown error", false);
        btn.disabled = false; btn.textContent = "Save name";
      }
    });
  }

  /* The product form gets the same dropdown: her list, plus a type-new
     option that creates the row when the product is saved. */
  function categoryFieldHtml(id, current) {
    var cur = String(current || "").trim();
    if (state.categoriesMissing) {
      return '<input id="' + id + '" value="' + esc(cur) + '" placeholder="Skincare" maxlength="60"><span class="hint">Categories are not switched on for your shop yet, so this is typed per product.</span>';
    }
    var rows = state.categories;
    var hit = findCategory(cur);
    var html = '<select id="' + id + '"><option value=""' + (cur ? "" : " selected") + ">No category</option>";
    if (cur && !hit) html += '<option value="' + esc(cur) + '" selected>' + esc(cur) + " (typed, not in the list)</option>";
    html += rows.map(function (c) {
      return '<option value="' + esc(c.name) + '"' + (hit && hit.id === c.id ? " selected" : "") + ">" + esc(c.name) + "</option>";
    }).join("");
    html += '<option value="__new">+ New category\u2026</option></select>';
    html += '<input id="' + id + '-new" type="text" maxlength="60" placeholder="New category name" aria-label="New category name" hidden>';
    return html;
  }
  function wireCategorySelect(id) {
    var sel = $("#" + id), extra = $("#" + id + "-new");
    if (!sel || !extra || sel.tagName !== "SELECT") return;
    function sync() { var on = sel.value === "__new"; extra.hidden = !on; if (on) extra.focus(); }
    sel.addEventListener("change", sync);
    sync();
  }
  async function readCategoryChoice(id) {
    var sel = $("#" + id);
    if (!sel) return null;
    if (sel.tagName !== "SELECT") return sel.value.trim() || null;
    if (sel.value !== "__new") return sel.value.trim() || null;
    var typed = ($("#" + id + "-new").value || "").trim();
    if (!typed) throw new Error("Type the new category name, or pick one from the list.");
    return await ensureCategory(typed);
  }

  /* ---------- product form ---------- */
  function openModal(title, html) {
    $("#modal-title").textContent = title;
    $("#modal-body").innerHTML = html;
    $("#modal").classList.add("open");
  }
  var pendingConfirmResolve = null;
  function closeModal() {
    $("#modal").classList.remove("open");
    if (pendingConfirmResolve) {
      var resolve = pendingConfirmResolve;
      pendingConfirmResolve = null;
      resolve(false);
    }
  }
  function confirmInPortal(title, message, confirmLabel) {
    return new Promise(function (resolve) {
      pendingConfirmResolve = resolve;
      openModal(title, '<div class="confirm-copy">' + esc(message) + '</div>' +
        '<div class="modal-actions"><button type="button" class="btn btn-ghost" id="vp-confirm-cancel">Cancel</button>' +
        '<button type="button" class="btn btn-danger" id="vp-confirm-yes">' + esc(confirmLabel || "Delete") + '</button></div>');
      $("#vp-confirm-cancel").addEventListener("click", closeModal);
      $("#vp-confirm-yes").addEventListener("click", function () {
        var done = pendingConfirmResolve;
        pendingConfirmResolve = null;
        $("#modal").classList.remove("open");
        if (done) done(true);
      });
    });
  }

  /* ---------- product gallery (up to 5 images) ----------
     Vendor uploads live under stores/<her-slug>/vendor/ to stay separate from
     admin-managed store assets. images[0] is primary and is mirrored into
     image_url so the storefront cards keep working. */
  var MAX_PRODUCT_IMAGES = 5;

  function productImages(p) {
    var out = [];
    function add(u) {
      if (typeof u === "string") u = u.trim();
      else if (u && typeof u === "object" && typeof u.src === "string") u = u.src.trim();
      else return;
      if (u && out.indexOf(u) === -1) out.push(u);
    }
    if (p && Array.isArray(p.images)) p.images.forEach(add);
    if (p && p.image_url) add(p.image_url);
    return out.slice(0, MAX_PRODUCT_IMAGES);
  }

  function galleryFieldHtml(prefix) {
    return '<div class="field gal">' +
      '<label id="' + prefix + '-label">Product images <span class="hint">Up to 5. The first one is primary and shows on your storefront cards.</span></label>' +
      '<div class="gal__grid" id="' + prefix + '-grid" role="list" aria-labelledby="' + prefix + '-label"></div>' +
      '<div class="gal__add">' +
        '<label class="btn btn-outline btn-sm gal__pick" for="' + prefix + '-file">Upload from device</label>' +
        '<input type="file" id="' + prefix + '-file" class="gal__file" accept="image/jpeg,image/png,image/webp,image/gif,image/svg+xml">' +
        '<div class="gal__url">' +
          '<input id="' + prefix + '-url" inputmode="url" autocomplete="off" placeholder="or paste an image URL" aria-label="Paste an image URL">' +
          '<button type="button" class="btn btn-ghost btn-sm" id="' + prefix + '-add">Add</button>' +
        '</div>' +
      '</div>' +
      '<p class="gal__msg" id="' + prefix + '-msg" role="status" aria-live="polite"></p>' +
      '<span class="hint">JPG, PNG, WebP, GIF or SVG, under 5 MB each.</span>' +
    '</div>';
  }

  function wireGallery(prefix, initial, uploader) {
    var images = (initial || []).slice(0, MAX_PRODUCT_IMAGES);
    var grid = $("#" + prefix + "-grid");
    var msg = $("#" + prefix + "-msg");
    var fileInput = $("#" + prefix + "-file");
    var urlInput = $("#" + prefix + "-url");

    function say(text, warn) {
      if (!msg) return;
      msg.textContent = text || "";
      msg.className = "gal__msg" + (warn ? " is-warn" : "");
    }
    function full() { return images.length >= MAX_PRODUCT_IMAGES; }

    function render() {
      if (!grid) return;
      if (!images.length) {
        grid.innerHTML = '<p class="gal__empty">No images yet. Upload one from your device or paste a link.</p>';
      } else {
        grid.innerHTML = images.map(function (u, i) {
          return '<div class="gal__card" role="listitem" data-i="' + i + '">' +
            '<img class="gal__img" src="' + esc(u) + '" alt="Product image ' + (i + 1) + '">' +
            (i === 0 ? '<span class="gal__tag">Primary</span>' : '') +
            '<div class="gal__acts">' +
              (i === 0 ? '' : '<button type="button" class="gal__btn" data-gal="primary" data-i="' + i + '">Make primary</button>') +
              '<button type="button" class="gal__btn gal__btn--rm" data-gal="rm" data-i="' + i + '">Remove</button>' +
            '</div>' +
          '</div>';
        }).join("");
      }
      if (urlInput) urlInput.disabled = full();
      var addBtn = $("#" + prefix + "-add");
      if (addBtn) addBtn.disabled = full();
      if (fileInput) fileInput.disabled = full();
      if (full()) say("That is all 5 images. Remove one to add another.", true);
      else if (msg && msg.textContent && /all 5 images/.test(msg.textContent)) say("", false);
    }

    if (grid) {
      grid.addEventListener("click", function (e) {
        var b = e.target && e.target.closest ? e.target.closest("[data-gal]") : null;
        if (!b) return;
        var i = Number(b.getAttribute("data-i"));
        if (isNaN(i) || !images[i]) return;
        if (b.getAttribute("data-gal") === "rm") {
          images.splice(i, 1);
          render();
          say(images.length ? "Image removed." : "All images removed. This product will show no photo.", false);
        } else {
          var u = images.splice(i, 1)[0];
          images.unshift(u);
          render();
          say("Primary image updated.", false);
        }
      });
    }

    if (fileInput) {
      fileInput.addEventListener("change", async function () {
        var f = this.files && this.files[0];
        if (!f) return;
        if (full()) { say("That is all 5 images. Remove one to add another.", true); this.value = ""; return; }
        say("Uploading image…", false);
        try {
          var url = await uploader(f);
          if (url && images.indexOf(url) === -1) images.push(url);
          say("Image added. Save the product to keep it.", false);
        } catch (err) {
          say("Could not upload that image: " + ((err && err.message) || "unknown error"), true);
        }
        this.value = "";
        render();
      });
    }

    function addUrl() {
      if (!urlInput) return;
      var v = urlInput.value.trim();
      if (!v) { say("Paste an image link first, or upload one from your device.", true); return; }
      if (!/^https?:\/\//i.test(v)) { say("That does not look like a link. It should start with https://", true); return; }
      if (full()) { say("That is all 5 images. Remove one to add another.", true); return; }
      if (images.indexOf(v) !== -1) { say("That image is already in the gallery.", true); return; }
      images.push(v);
      urlInput.value = "";
      render();
      say("Image added. Save the product to keep it.", false);
    }

    var addBtn = $("#" + prefix + "-add");
    if (addBtn) addBtn.addEventListener("click", addUrl);
    if (urlInput) urlInput.addEventListener("keydown", function (e) {
      if (e.key === "Enter") { e.preventDefault(); addUrl(); }
    });

    render();
    return { get: function () { return images.slice(); } };
  }

  function productForm(p) {
    var s = state.store;
    var isNew = !p;
    p = p || {
      name: "", description: "", price: "", price_was: "", currency: s.currency || "NGN",
      category: "", image_url: "", stock_status: "in_stock", is_visible: true,
      is_featured: false, is_new: false, sort_order: (state.products.length + 1) * 10
    };
    openModal(isNew ? "Add product" : "Edit product",
      '<form id="vp-form"><div id="vp-alert" class="alert" style="display:none"></div>' +
      '<div class="field"><label for="vp-name">Product name</label><input id="vp-name" value="' + esc(p.name) + '" required placeholder="Shea body butter"></div>' +
      '<div class="field"><label for="vp-desc">Description</label><textarea id="vp-desc" rows="4" placeholder="What it is, size, why they should buy">' + esc(p.description || "") + "</textarea></div>" +
      '<div class="two-col">' +
        '<div class="field"><label for="vp-price">Price (' + esc(s.currency || "NGN") + ')</label><input id="vp-price" type="number" step="0.01" min="0" inputmode="decimal" value="' + esc(p.price == null ? "" : p.price) + '" placeholder="4500"></div>' +
        '<div class="field"><label for="vp-was">Was price (optional)</label><input id="vp-was" type="number" step="0.01" min="0" inputmode="decimal" value="' + esc(p.price_was == null ? "" : p.price_was) + '" placeholder="6000"></div>' +
      "</div>" +
      '<div class="field"><label for="vp-cat">Category</label>' + categoryFieldHtml("vp-cat", p.category) + "</div>" +
      galleryFieldHtml("vpg") +
      '<div class="two-col">' +
        '<div class="field"><label for="vp-stock">Stock</label><select id="vp-stock">' +
          STOCK_STATES.map(function (t) { return '<option value="' + t + '"' + (t === p.stock_status ? " selected" : "") + ">" + t.replace(/_/g, " ") + "</option>"; }).join("") +
        "</select></div>" +
        '<div class="field"><label for="vp-sort">Sort order</label><input id="vp-sort" type="number" step="1" inputmode="numeric" value="' + esc(p.sort_order || 0) + '"><span class="hint">Lower numbers show first.</span></div>' +
      "</div>" +
      '<div class="field"><label class="vp-check"><input type="checkbox" id="vp-visible"' + (p.is_visible === false ? "" : " checked") + "> Show on my storefront</label></div>" +
      '<div class="two-col"><div class="field"><label class="vp-check"><input type="checkbox" id="vp-featured"' + (p.is_featured ? " checked" : "") + '> Show in Bestsellers</label></div>' +
      '</div>' +
      '<p class="hint">Bestsellers displays up to 8 products. New Arrivals is automatic: newest uploads first, with a NEW badge for 72 hours.</p>' +
      '<div class="modal-actions"><button type="button" class="btn btn-ghost" id="vp-cancel">Cancel</button><button class="btn btn-primary">Save product</button></div>' +
      "</form>");

    $("#vp-cancel").addEventListener("click", closeModal);
    var gallery = wireGallery("vpg", productImages(p), function (file) {
      return uploadImage(file);
    });
    wireCategorySelect("vp-cat");
    $("#vp-form").addEventListener("submit", async function (e) {
      e.preventDefault();
      clearAlert("vp-alert");
      var btn = $("#vp-form").querySelector(".btn-primary");
      btn.disabled = true; btn.textContent = "Saving\u2026";
      try {
        var galleryImages = gallery.get();
        var priceRaw = $("#vp-price").value.trim();
        var wasRaw = $("#vp-was").value.trim();
        var row = {
          store_id: s.id,
          name: $("#vp-name").value.trim(),
          description: $("#vp-desc").value.trim() || null,
          price: priceRaw === "" ? null : Number(priceRaw),
          price_was: wasRaw === "" ? null : Number(wasRaw),
          currency: s.currency || "NGN",
          category: (await readCategoryChoice("vp-cat")) || null,
          image_url: galleryImages.length ? galleryImages[0] : null,
          images: galleryImages.length ? galleryImages : null,
          stock_status: $("#vp-stock").value,
          is_visible: $("#vp-visible").checked,
          is_featured: $("#vp-featured").checked,
          sort_order: Number($("#vp-sort").value) || 0
        };
        if (!row.name) throw new Error("A product name is required.");
        if (row.price != null && isNaN(row.price)) throw new Error("Price must be a number.");
        if (row.price_was != null && isNaN(row.price_was)) throw new Error("Was price must be a number.");
        if (p.id) row.id = p.id;

        var r;
        if (row.id) {
          r = await db.from("store_products").update(row).eq("id", row.id).select();
          if (r.error) throw r.error;
          if (!r.data || !r.data.length) {
            throw new Error("the database did not change any row. Reload the page and try again.");
          }
        } else {
          r = await db.from("store_products").insert([row]).select().single();
          if (r.error) throw r.error;
        }

        closeModal();
        await loadProducts();
        toast(p.id ? "Product saved." : "Product added to your store.");
      } catch (err) {
        stuckAlert("vp-alert", "Could not save the product: " + ((err && err.message) || "unknown error"), false);
        btn.disabled = false; btn.textContent = "Save product";
      }
    });
  }

  /* ---------- store details (brand fields) ----------
     The vendor may change approved business details and storefront wording, never
     the store name, status, link or theme. Writes go through a narrow RPC. */
  function brandForm() {
    var s = state.store;
    if (!s) return;
    var cur = s.currency || "NGN";
    openModal("Store details",
      '<form id="brand-form"><div id="brand-alert" class="alert" style="display:none"></div>' +
      '<p class="hint" style="margin-top:0">Your store name, status and web address are handled by Anaxx. Everything below you can change yourself.</p>' +
      '<div class="field"><label for="bd-tagline">Tagline</label><input id="bd-tagline" value="' + esc(s.tagline || "") + '" placeholder="Skincare that actually works" maxlength="120"></div>' +
      '<div class="field"><label for="bd-wa">WhatsApp number for orders</label><input id="bd-wa" inputmode="tel" value="' + esc(s.whatsapp_number || "") + '" placeholder="0803 000 0000"><span class="hint">Customers tapping order land in this chat.</span></div>' +
      '<div class="field"><label for="bd-logo">Logo (paste a link, or upload)</label><input id="bd-logo" value="' + esc(s.logo_url || "") + '" placeholder="https://…">' +
        '<input type="file" id="bd-logo-file" accept="image/*" style="margin-top:8px"><span class="hint">JPG, PNG, WebP, GIF or SVG, under 5 MB.</span></div>' +
      '<div class="field"><label for="bd-currency">Currency</label><select id="bd-currency">' +
        ["NGN", "USD", "GBP", "EUR", "GHS", "KES", "ZAR", "CAD", "AED"].map(function (c) { return '<option value="' + c + '"' + (c === cur ? " selected" : "") + ">" + c + "</option>"; }).join("") +
      "</select></div>" +
      '<div class="modal-actions"><button type="button" class="btn btn-ghost" id="bd-cancel">Cancel</button><button class="btn btn-primary">Save details</button></div>' +
      "</form>");

    $("#bd-cancel").addEventListener("click", closeModal);
    $("#brand-form").addEventListener("submit", async function (e) {
      e.preventDefault();
      clearAlert("brand-alert");
      var btn = $("#brand-form").querySelector(".btn-primary");
      btn.disabled = true; btn.textContent = "Saving\u2026";
      try {
        var logo = $("#bd-logo").value.trim();
        var f = $("#bd-logo-file").files[0];
        if (f) { btn.textContent = "Uploading logo\u2026"; logo = await uploadImage(f); }
        var row = {
          tagline: $("#bd-tagline").value.trim() || null,
          whatsapp_number: $("#bd-wa").value.trim() || null,
          logo_url: logo || null,
          currency: $("#bd-currency").value
        };
        var r = await db.rpc("vendor_update_store_content", { p_store_id: s.id, p_details: row, p_copy_container: null, p_copy: {} });
        if (r.error) throw r.error;
        for (var k in row) s[k] = row[k];
        closeModal();
        await renderPortal();
        toast("Store details saved.");
      } catch (err) {
        stuckAlert("brand-alert", "Could not save: " + ((err && err.message) || "unknown error"), false);
        btn.disabled = false; btn.textContent = "Save details";
      }
    });
  }


  /* ---------- brand voice / storefront copy ---------- */
  function vendorTheme() {
    var raw = state.store && state.store.theme;
    if (raw && typeof raw === "object") return raw;
    if (typeof raw === "string" && raw.trim().charAt(0) === "{") {
      try { return JSON.parse(raw); } catch (e) {}
    }
    return {};
  }

  var SKIN_GROWTH_COPY_FIELDS = [
    ["announcement","Announcement bar"],["heroEyebrow","Hero eyebrow"],["heroHeadline","Hero headline"],
    ["heroSubtext","Hero paragraph"],["floatingTitle","Hero floating card title"],["floatingText","Hero floating card text"],
    ["floatingLabel","Hero floating card label"],["promoEyebrow","Promotion eyebrow"],["promoHeading","Promotion heading"],
    ["promoText","Promotion paragraph"],["storyEyebrow","Brand story eyebrow"],["storyHeading","Brand story heading"],
    ["storyParagraph1","Brand story paragraph 1"],["storyParagraph2","Brand story paragraph 2"],
    ["newsletterHeading","Newsletter heading"],["newsletterText","Newsletter paragraph"],["newsletterEyebrow","Newsletter eyebrow"],
    ["newsletterSuccessNote","Newsletter success message"],["newsletterPrivacyNote","Newsletter privacy note"],
    ["orderNote","Footer order note"],["whatsappNote","WhatsApp note"],["heroPrimaryCta","Hero primary button"],
    ["heroSecondaryCta","Hero secondary button"],["storyCta","Story button"],["promoCta","Promotion button"]
  ];
  var SKIN_STARTER_COPY_FIELDS = [
    ["announcement","Announcement bar"],["heroEyebrow","Hero eyebrow"],["heroHeadline","Hero headline"],
    ["heroSubtext","Hero paragraph"],["heroPrimaryCta","Hero button"],["heroImageAlt","Hero image description"],
    ["benefit1Title","Benefit 1 title"],["benefit1Text","Benefit 1 text"],["benefit2Title","Benefit 2 title"],
    ["benefit2Text","Benefit 2 text"],["benefit3Title","Benefit 3 title"],["benefit3Text","Benefit 3 text"],
    ["featuredEyebrow","Featured section eyebrow"],["featuredTitle","Featured section heading"],["featuredDesc","Featured section text"],
    ["collectionEyebrow","Collection eyebrow"],["collectionTitle","Collection heading"],["collectionDesc","Collection description"],
    ["bagEyebrow","Cart eyebrow"],["bagTitle","Cart heading"],["bagEmptyTitle","Empty cart heading"],
    ["bagEmptyText","Empty cart message"],["bagNote","Cart note"],["bagCta","Cart button"]
  ];
  var WIG_GROWTH_COPY_FIELDS = [
    ["heroTitle","Hero headline"],["heroSub","Hero paragraph"],
    ["aboutTitle","About heading"],["aboutBody","About section text"],["announce","Announcement bar"],
    ["footerBlurb","Footer description"],["contactLine","Contact message"],["heroEyebrow","Hero eyebrow"],
    ["heroButton","Hero button"],["featuredTitle","Featured products heading"],["wordmark","Header wordmark"],
    ["wordmarkAccent","Header descriptor"],["benefit1","Benefit 1"],["benefit2","Benefit 2"],
    ["benefit3","Benefit 3"],["benefit4","Benefit 4"],["email","Contact email"],
    ["hours","Business hours"],["location","Business location"]
  ];
  var WIG_STARTER_COPY_KEYS = [
    "site.tagline","site.description","hero.eyebrow","hero.support","hero.imageAlt","hero.cta.primary","hero.cta.secondary",
    "editorial.eyebrow","editorial.heading","editorial.body.1","editorial.body.2","editorial.imageAlt","editorial.caption",
    "promo.eyebrow","promo.heading","promo.body","promo.cta.label","reassurance.1.body","reassurance.2.body",
    "reassurance.3.body","reassurance.4.body","footer.email","footer.address.line1","footer.hours","footer.note",
    "about.hero.prefix","about.hero.emphasis","about.eyebrow","about.heading","about.body.1","about.body.2","about.body.3",
    "about.media.alt","collections.support","collections.imageAlt","collections.intro","collections.newArrivals.body",
    "collections.standards.1.title","collections.standards.1.body","collections.standards.2.title","collections.standards.2.body",
    "collections.standards.3.title","collections.standards.3.body","collections.help.heading","collections.help.body",
    "contact.hero.prefix","contact.hero.emphasis","contact.support","contact.whatsapp.body","contact.studio.body",
    "contact.ordering.body","contact.recommend.body","shop.eyebrow","shop.heading","shop.description","home.categories.eyebrow",
    "home.categories.heading","home.bestsellers.eyebrow","home.bestsellers.heading","home.bestsellers.body",
    "home.styles.eyebrow","home.styles.heading","home.styles.body","home.new.eyebrow","home.new.heading",
    "home.help.eyebrow","home.help.heading","whatsapp.float","whatsapp.floatLabel","whatsapp.contactQuestion",
    "whatsapp.askRecommendation","whatsapp.productQuestion","checkout.intro","marquee.label","social.instagram.label",
    "social.tiktok.label","cart.empty","cart.deliveryNote","footer.address.line2","footer.address.country",
    "footer.social.instagram","footer.social.tiktok","hero.headline","announcement","trust"
  ];
  function copyLabel(key) {
    return String(key).replace(/\./g," ").replace(/([a-z])([A-Z])/g,"$1 $2").replace(/\b\w/g,function(x){return x.toUpperCase();});
  }
  function brandVoiceSpec() {
    var t = vendorTheme();
    var marker = String(t.template || "").toLowerCase();
    var tier = String(state.store && state.store.tier || "").toLowerCase();
    if (marker === "skin-starter" || marker === "skin_growth_starter") return { container:"copy", fields:SKIN_STARTER_COPY_FIELDS, kind:"skin" };
    if (marker === "skin-growth" || marker === "skin") return { container:"copy", fields:SKIN_GROWTH_COPY_FIELDS, kind:"skin" };
    if (marker === "wig" && tier === "growth") return { container:"copy", fields:WIG_GROWTH_COPY_FIELDS, kind:"wig-growth" };
    if ((marker === "wig-starter" || marker === "wigstarter") && tier === "starter") {
      var fields = WIG_STARTER_COPY_KEYS.map(function(k){return [k,copyLabel(k)];});
      ["lace-front-wigs","glueless-wigs","hd-lace-wigs","human-hair-bundles","closures-frontals","hair-accessories"].forEach(function(id){
        ["name","shortName","caption","description"].forEach(function(part){var k="category."+id+"."+part;fields.push([k,copyLabel(k)]);});
      });
      ["hero.headline.1","hero.headline.2","hero.headline.3","announcement.1","announcement.2","announcement.3","trust.1","trust.2","trust.3","trust.4"].forEach(function(k){fields.push([k,copyLabel(k)]);});
      return { container:"starterCopy", fields:fields, kind:"wig" };
    }
    return null;
  }
  function brandVoiceForm() {
    var s=state.store, spec=brandVoiceSpec();
    if(!s) return;
    if(!spec) return toast("Brand voice editing for this template is being prepared. Contact Anaxx to update its copy for now.");
    var t=vendorTheme(), saved=spec.kind==="wig"?(t.starterCopy||{}):(t.copy||{});
    if(typeof saved==="string"){try{saved=JSON.parse(saved);}catch(e){saved={};}}
    var groups={}, fields=spec.fields;
    fields.forEach(function(pair){var key=pair[0],label=pair[1];var group=key.split(".")[0];(groups[group]||(groups[group]=[])).push({key:key,label:label});});
    var body=Object.keys(groups).map(function(group){
      return '<section class="brand-copy-group"><h3>'+esc(copyLabel(group))+'</h3>'+groups[group].map(function(field){
        var value=saved[field.key]; if(value==null && spec.kind==="skin") value=t["copy_"+field.key]||"";
        var long=/body|description|paragraph|support|text|note|intro|delivery/i.test(field.key);
        var fieldId="copy-"+field.key.replace(/[^a-z0-9]+/gi,"-");
        return '<div class="field"><label for="'+esc(fieldId)+'">'+esc(field.label)+'</label>'+
          (long?'<textarea rows="3" id="'+esc(fieldId)+'" data-copy-key="'+esc(field.key)+'" maxlength="3000" placeholder="Leave blank until you are ready to add your wording">'+esc(value||"")+'</textarea>':
          '<input type="text" id="'+esc(fieldId)+'" data-copy-key="'+esc(field.key)+'" maxlength="3000" placeholder="Leave blank until you are ready to add your wording" value="'+esc(value||"")+'">')+'</div>';
      }).join("")+'</section>';
    }).join("");
    openModal("Brand voice & storefront content",
      '<form id="brand-voice-form"><div id="brand-voice-alert" class="alert" style="display:none"></div>'+
      '<p class="hint" style="margin-top:0">Edit the words customers see on your storefront. Leave any field blank if you do not want to provide that wording yet. Theme colours, fonts and layout are controlled by Anaxx.</p>'+
      body+'<div class="modal-actions"><button type="button" class="btn btn-ghost" id="bvc-cancel">Cancel</button>'+
      '<button class="btn btn-primary">Save brand voice</button></div></form>');
    $("#bvc-cancel").addEventListener("click",closeModal);
    $("#brand-voice-form").addEventListener("submit",async function(e){
      e.preventDefault(); clearAlert("brand-voice-alert");
      var btn=$("#brand-voice-form").querySelector(".btn-primary");btn.disabled=true;btn.textContent="Saving…";
      var copy={}; $("[data-copy-key]",$("#brand-voice-form")).forEach(function(el){copy[el.getAttribute("data-copy-key")]=el.value;});
      try{
        var r=await db.rpc("vendor_update_store_content",{p_store_id:s.id,p_details:{},p_copy_container:spec.container,p_copy:copy});
        if(r.error)throw r.error;
        if(spec.kind==="wig"){t.starterCopy=JSON.stringify(Object.assign({},saved,copy));}else{t.copy=JSON.stringify(Object.assign({},saved,copy));}
        s.theme=JSON.stringify(t);closeModal();toast("Brand voice saved. Refresh your storefront to see the changes.");
      }catch(err){stuckAlert("brand-voice-alert","Could not save brand voice: "+((err&&err.message)||"unknown error"),false);btn.disabled=false;btn.textContent="Save brand voice";}
    });
  }

  async function uploadImage(file) {
    if (!state.store || !state.store.slug) throw new Error("Select a store before uploading images.");
    var allowed = ["image/jpeg", "image/png", "image/webp", "image/gif", "image/svg+xml"];
    if (allowed.indexOf(file.type) === -1) throw new Error("Only image files (JPG, PNG, WebP, GIF, SVG) are allowed.");
    if (file.size > 5 * 1024 * 1024) throw new Error("Image must be under 5 MB.");
    var bucket = (window.ANAXX_CONFIG && window.ANAXX_CONFIG.STORAGE_BUCKET) || "media";
    // Vendor-owned uploads use a separate namespace from admin-managed store assets.
    // Unique IDs prevent simultaneous admin/vendor uploads from colliding on the same object path.
    var uploadId = (window.crypto && typeof window.crypto.randomUUID === "function") ? window.crypto.randomUUID() : Math.random().toString(36).slice(2) + Math.random().toString(36).slice(2);
    var path = "stores/" + state.store.slug + "/vendor/" + Date.now() + "-" + uploadId + "-" + file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
    var res = await db.storage.from(bucket).upload(path, file, { upsert: false, contentType: file.type });
    if (res.error) throw res.error;
    var pub = db.storage.from(bucket).getPublicUrl(path);
    return pub.data.publicUrl;
  }


  /* ---------- Private vendor contact profile ---------- */
  function contactValue(id) { var el = $("#" + id); return el ? String(el.value || "").trim() : ""; }
  async function loadVendorContact() {
    if (!state.store) return;
    var r = await db.from("vendor_contact_profiles").select("*").eq("store_id", state.store.id).maybeSingle();
    if (r.error) {
      stuckAlert("vendor-contact-alert", "Your private contact profile could not load: " + r.error.message, false);
      return;
    }
    state.contact = r.data || {};
    var p = state.contact;
    $("#vc-full-name").value = p.full_name || "";
    $("#vc-email").value = p.contact_email || state.user.email || "";
    $("#vc-whatsapp").value = p.whatsapp_number || "";
    $("#vc-alt-phone").value = p.alternate_phone || "";
    $("#vc-country").value = p.country || "";
    $("#vc-city").value = p.city || "";
    $("#vc-preferred").value = p.preferred_contact_method || "whatsapp";
  }
  async function saveVendorContact(e) {
    e.preventDefault();
    clearAlert("vendor-contact-alert");
    var btn = $("#vendor-contact-save");
    var row = {
      store_id: state.store.id,
      full_name: contactValue("vc-full-name"),
      contact_email: contactValue("vc-email"),
      whatsapp_number: contactValue("vc-whatsapp"),
      alternate_phone: contactValue("vc-alt-phone"),
      country: contactValue("vc-country"),
      city: contactValue("vc-city"),
      preferred_contact_method: $("#vc-preferred").value
    };
    if (!row.full_name || !row.contact_email || !row.whatsapp_number) {
      return stuckAlert("vendor-contact-alert", "Add your name, contact email and WhatsApp number.", false);
    }
    if (!/^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/.test(row.contact_email)) {
      return stuckAlert("vendor-contact-alert", "Enter a valid contact email.", false);
    }
    btn.disabled = true; btn.textContent = "Saving…";
    try {
      var res = await db.from("vendor_contact_profiles").upsert(row, { onConflict: "store_id" }).select().single();
      if (res.error) throw res.error;
      state.contact = res.data;
      $("#vendor-contact-form").dataset.dirty = "0";
      stuckAlert("vendor-contact-alert", "Your private contact details have been saved.", true);
      toast("Contact profile updated.");
    } catch (err) {
      stuckAlert("vendor-contact-alert", "Could not save your details: " + ((err && err.message) || "unknown error"), false);
    } finally { btn.disabled = false; btn.textContent = "Save contact details"; }
  }

  /* ---------- Vendor Care Centre ---------- */
  function ticketDate(value) {
    if (!value) return "—";
    try { return new Date(value).toLocaleString(); } catch (e) { return String(value); }
  }
  function ticketStatusLabel(value) {
    return ({open:"Open",in_progress:"In progress",waiting_vendor:"Waiting for you",resolved:"Resolved",closed:"Closed"})[value] || value;
  }
  async function loadVendorTickets() {
    if (!state.store) return;
    var el = $("#vendor-care-tickets");
    var r = await db.from("vendor_support_tickets").select("id,reference,category,subject,description,attachment_urls,status,priority,created_at,updated_at")
      .eq("store_id", state.store.id).order("updated_at", { ascending: false }).limit(50);
    if (r.error) {
      el.innerHTML = '<div class="empty">Could not load support history: ' + esc(r.error.message) + "</div>";
      return;
    }
    state.tickets = r.data || [];
    renderVendorTickets();
  }
  function renderVendorTickets() {
    var el = $("#vendor-care-tickets");
    if (!el) return;
    if (!state.tickets.length) { el.innerHTML = '<div class="empty">No support requests yet. Your submitted requests will appear here.</div>'; return; }
    el.innerHTML = '<h3 class="vendor-h2">Your requests</h3>' + state.tickets.map(function(t) {
      return '<article class="care-ticket"><div class="care-ticket-top"><strong>' + esc(t.reference) + '</strong><span class="badge badge-' + (t.status === "resolved" || t.status === "closed" ? "new" : "draft") + '">' + esc(ticketStatusLabel(t.status)) + '</span></div><strong>' + esc(t.subject) + '</strong><p class="hint">' + esc(t.category) + ' · ' + esc(ticketDate(t.updated_at || t.created_at)) + '</p><button type="button" class="btn btn-outline btn-sm" data-ticket-open="' + esc(t.id) + '">View conversation</button></article>';
    }).join("");
    $("button[data-ticket-open]", el).forEach(function(b) { b.addEventListener("click", function(){ openVendorTicket(b.getAttribute("data-ticket-open")); }); });
  }
  async function submitVendorTicket(e) {
    e.preventDefault();
    clearAlert("vendor-care-alert");
    var btn = $("#care-submit");
    var files = Array.prototype.slice.call(($("#care-files") && $("#care-files").files) || []);
    var row = { store_id: state.store.id, submitted_by: state.user.id, category: $("#care-category").value, subject: contactValue("care-subject"), description: contactValue("care-description") };
    if (row.subject.length < 4 || row.description.length < 10) return stuckAlert("vendor-care-alert", "Add a subject and at least 10 characters of detail.", false);
    if (files.length > 3) return stuckAlert("vendor-care-alert", "Attach no more than 3 images.", false);
    if (files.some(function(f){return !/^image\\/(jpeg|png|webp|gif)$/.test(f.type) || f.size > 5*1024*1024;})) return stuckAlert("vendor-care-alert", "Each attachment must be a JPG, PNG, WebP or GIF under 5 MB.", false);
    btn.disabled = true; btn.textContent = "Uploading…";
    try {
      var paths = [];
      for (var i=0;i<files.length;i++) {
        var f=files[i], id=(window.crypto&&window.crypto.randomUUID)?window.crypto.randomUUID():Date.now()+"-"+Math.random().toString(36).slice(2);
        var ext=(f.name.split(".").pop()||"jpg").toLowerCase().replace(/[^a-z0-9]/g,"")||"jpg";
        var path=state.store.id+"/"+id+"."+ext;
        var up=await db.storage.from("vendor-support").upload(path,f,{upsert:false,contentType:f.type});
        if(up.error)throw up.error;
        paths.push(path);
      }
      row.attachment_urls = paths;
      btn.textContent = "Submitting…";
      var r = await db.from("vendor_support_tickets").insert(row).select("id,reference").single();
      if (r.error) throw r.error;
      $("#vendor-care-form").reset();
      $("#vendor-care-form").dataset.dirty = "0";
      stuckAlert("vendor-care-alert", "Request submitted. Reference: " + r.data.reference, true);
      await loadVendorTickets();
    } catch (err) { stuckAlert("vendor-care-alert", "Could not submit your request: " + ((err && err.message) || "unknown error"), false); }
    finally { btn.disabled = false; btn.textContent = "Submit to Anaxx"; }
  }
  async function openVendorTicket(id) {
    var t = state.tickets.filter(function(x){return x.id === id;})[0];
    if (!t) return;
    var r = await db.from("vendor_support_messages").select("id,author_role,message,created_at").eq("ticket_id",id).order("created_at",{ascending:true});
    if (r.error) return toast("Could not load conversation: " + r.error.message);
    var attachmentHtml = "";
    for (var ai=0;ai<(t.attachment_urls||[]).length;ai++) {
      var signed=await db.storage.from("vendor-support").createSignedUrl(t.attachment_urls[ai],3600);
      if (!signed.error && signed.data && signed.data.signedUrl) attachmentHtml += '<p><a href="' + esc(signed.data.signedUrl) + '" target="_blank" rel="noopener">Open supporting image ' + (ai+1) + '</a></p>';
    }
    var body = '<div class="care-thread"><p><strong>' + esc(t.reference) + ' · ' + esc(ticketStatusLabel(t.status)) + '</strong></p><p>' + esc(t.description) + '</p>' + attachmentHtml +
      (r.data || []).map(function(m){return '<div class="care-message"><strong>' + (m.author_role === "admin" ? "Anaxx" : "You") + '</strong><p>' + esc(m.message) + '</p><span class="hint">' + esc(ticketDate(m.created_at)) + '</span></div>';}).join("") +
      '</div><form id="care-reply-form"><div class="field"><label for="care-reply">Add a message</label><textarea id="care-reply" rows="3" maxlength="8000" required></textarea></div><div class="modal-actions"><button type="button" class="btn btn-ghost" id="care-close">Close</button><button class="btn btn-primary">Send reply</button></div></form>';
    openModal("Support request · " + t.reference, body);
    $("#care-close").addEventListener("click",closeModal);
    $("#care-reply-form").addEventListener("submit",async function(e){
      e.preventDefault(); var msg=$("#care-reply").value.trim(); if(!msg)return;
      var btn=$("#care-reply-form").querySelector(".btn-primary");btn.disabled=true;
      try {
        var ins=await db.from("vendor_support_messages").insert({ticket_id:id,author_id:state.user.id,author_role:"vendor",message:msg});
        if(ins.error)throw ins.error;
        closeModal(); await loadVendorTickets(); toast("Reply sent.");
      } catch(err){toast("Could not send reply: "+((err&&err.message)||"unknown error"));btn.disabled=false;}
    });
  }


  /* ---------- Vendor notifications, announcements and activity ---------- */
  function updateDate(value) {
    if (!value) return "—";
    try { return new Date(value).toLocaleString(); } catch(e) { return String(value); }
  }
  async function loadVendorUpdates() {
    if (!state.store || !state.user) return;
    var results = await Promise.all([
      db.from("console_notifications").select("id,title,body,event_type,entity_type,entity_id,read_at,created_at").eq("recipient_user_id",state.user.id).order("created_at",{ascending:false}).limit(30),
      db.from("vendor_announcements").select("id,title,body,published_at,created_at").eq("status","published").order("published_at",{ascending:false}).limit(20),
      db.from("store_activity_events").select("id,event_type,summary,created_at").eq("store_id",state.store.id).order("created_at",{ascending:false}).limit(25)
    ]);
    if (results[0].error) throw results[0].error;
    if (results[1].error) throw results[1].error;
    if (results[2].error) throw results[2].error;
    state.notifications=results[0].data||[];
    state.announcements=results[1].data||[];
    state.activity=results[2].data||[];
    renderVendorUpdates();
  }
  function renderVendorUpdates() {
    var unread=state.notifications.filter(function(n){return !n.read_at;}).length;
    var count=$("#vendor-unread-count");if(count)count.textContent=unread?"("+unread+" unread)":"";
    var notes=$("#vendor-notifications");
    if(notes) notes.innerHTML=state.notifications.length?state.notifications.map(function(n){
      return '<article class="vendor-update'+(n.read_at?'':' is-unread')+'"><div><strong>'+esc(n.title)+'</strong><p>'+esc(n.body)+'</p><span class="hint">'+esc(updateDate(n.created_at))+'</span></div>'+(n.read_at?'':'<button type="button" class="btn btn-ghost btn-sm" data-vendor-read="'+esc(n.id)+'">Mark read</button>')+'</article>';
    }).join(""):'<div class="empty">No notifications yet.</div>';
    var ann=$("#vendor-announcements");
    if(ann) ann.innerHTML=state.announcements.length?state.announcements.map(function(a){return '<article class="vendor-update"><div><strong>'+esc(a.title)+'</strong><p>'+esc(a.body)+'</p><span class="hint">'+esc(updateDate(a.published_at||a.created_at))+'</span></div></article>';}).join(""):'<div class="empty">No announcements at the moment.</div>';
    var act=$("#vendor-activity");
    if(act) act.innerHTML=state.activity.length?state.activity.map(function(a){return '<article class="vendor-update"><div><strong>'+esc(a.summary)+'</strong><span class="hint">'+esc(updateDate(a.created_at))+'</span></div></article>';}).join(""):'<div class="empty">No recent store activity recorded.</div>';
    $("button[data-vendor-read]",notes).forEach(function(b){b.addEventListener("click",async function(){
      b.disabled=true;var r=await db.from("console_notifications").update({read_at:new Date().toISOString()}).eq("id",b.getAttribute("data-vendor-read")).eq("recipient_user_id",state.user.id).select("id");
      if(r.error||!r.data||!r.data.length){b.disabled=false;return toast("Could not mark notification as read.");}
      var row=state.notifications.filter(function(n){return n.id===b.getAttribute("data-vendor-read");})[0];if(row)row.read_at=new Date().toISOString();renderVendorUpdates();
    });});
  }
  async function markAllVendorNotificationsRead() {
    var unread=state.notifications.filter(function(n){return !n.read_at;});if(!unread.length)return toast("No unread notifications.");
    var r=await db.from("console_notifications").update({read_at:new Date().toISOString()}).eq("recipient_user_id",state.user.id).is("read_at",null).select("id");
    if(r.error)return toast("Could not mark notifications as read: "+r.error.message);
    state.notifications.forEach(function(n){if(!n.read_at)n.read_at=new Date().toISOString();});renderVendorUpdates();toast("All notifications marked as read.");
  }

  /* ---------- password change ---------- */
  function wirePortal() {
    on("#signout-btn", "click", signOut);
    on("#vendor-store-pick", "change", function () { switchStore(this.value); });
    on("#add-product-btn", "click", function () { productForm(null); });
    on("#modal-close", "click", closeModal);
    on("#modal", "click", function (e) { if (e.target === this) closeModal(); });
    on("#vendor-link-input", "focus", function () { this.select(); });
    on("#pending-signout-btn", "click", signOut);
    on("#vendor-mark-all-read", "click", markAllVendorNotificationsRead);

    var contactForm = $("#vendor-contact-form");
    if (contactForm) {
      contactForm.addEventListener("input", function(){contactForm.dataset.dirty="1";});
      contactForm.addEventListener("change", function(){contactForm.dataset.dirty="1";});
      contactForm.addEventListener("submit", saveVendorContact);
    }
    var careForm = $("#vendor-care-form");
    if (careForm) {
      careForm.addEventListener("input", function(){careForm.dataset.dirty="1";});
      careForm.addEventListener("change", function(){careForm.dataset.dirty="1";});
      careForm.addEventListener("submit", submitVendorTicket);
    }

    var pwForm = $("#pw-form");
    if (pwForm) pwForm.addEventListener("submit", async function (e) {
      e.preventDefault();
      clearAlert("pw-alert");
      var np = $("#pw-new").value, cp = $("#pw-confirm").value;
      if (!np || !cp) return stuckAlert("pw-alert", "Fill in both password fields.", false);
      if (np.length < 8) return stuckAlert("pw-alert", "Password must be at least 8 characters.", false);
      if (np !== cp) return stuckAlert("pw-alert", "The two passwords do not match.", false);
      var btn = $("#pw-save-btn");
      btn.disabled = true; btn.textContent = "Updating\u2026";
      try {
        var res = await db.auth.updateUser({ password: np });
        if (res.error) throw res.error;
        pwForm.reset();
        stuckAlert("pw-alert", "Password updated. Use the new one next time you sign in.", true);
        toast("Password updated.");
      } catch (err) {
        stuckAlert("pw-alert", "Could not update the password: " + ((err && err.message) || "unknown error"), false);
      } finally {
        btn.disabled = false; btn.textContent = "Update password";
      }
    });
  }

  window.AnaxxVendor = { reload: loadVendor };
})();
