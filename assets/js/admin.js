/* ============================================================
   ANAXX COMMERCE — Admin CMS
   Supabase Auth + RLS-protected CRUD. No fake auth.
   ============================================================ */
(function () {
  "use strict";
  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  var pendingRevisionWarning = "";
  function toast(msg) {
    if (pendingRevisionWarning) {
      msg += " — " + pendingRevisionWarning;
      pendingRevisionWarning = "";
    }
    var t = $("#toast"); if (!t) return;
    var message = $(".toast-message", t);
    if (message) message.textContent = msg;
    else t.textContent = msg;
    t.classList.remove("show");
    void t.offsetWidth;
    t.classList.add("show");
    if (t._hideTimer) clearTimeout(t._hideTimer);
    t._hideTimer = setTimeout(function () { t.classList.remove("show"); }, 3600);
  }

  // copy a URL to the clipboard with a graceful fallback + button feedback
  function copyText(text, btn) {
    function done() {
      toast("Link copied.");
      if (btn) {
        var old = btn.textContent;
        btn.textContent = "Copied";
        btn.classList.add("is-copied");
        setTimeout(function () { btn.textContent = old; btn.classList.remove("is-copied"); }, 1800);
      }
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
  function alertBox(id, msg, ok) { var el = $("#" + id); if (!el) return; el.className = "alert " + (ok ? "alert-ok" : "alert-error"); el.textContent = msg; el.style.display = ""; setTimeout(function () { el.style.display = "none"; }, 5000); }
  /* Persistent inline alert (stays until the next attempt) */
  function stuckAlert(id, msg, ok) { var el = $("#" + id); if (!el) return; el.className = "alert " + (ok ? "alert-ok" : "alert-error"); el.textContent = msg; el.style.display = ""; }
  function clearAlert(id) { var el = $("#" + id); if (el) { el.style.display = "none"; el.textContent = ""; } }

  var db = null, user = null, currentView = "dashboard";
  var pendingLegacyPreset = false;
  var clientSupportRealtimeChannel = null, activeClientSupportId = null;
  var cache = { services: [], portfolio: [], pricing: [], faqs: [], testimonials: [], nav: [], socials: [], sections: [], enquiries: [], settings: {}, revisions: [], storeCategories: [], storeCategoriesMissing: false, intakes: [], intakesMissing: false, intakesMessage: "", applications: [], applicationsMissing: false, applicationsMessage: "", internalDocs: [], internalMissing: false, internalMessage: "", supportTickets: [], clientSupportTickets: [] };

  async function refreshAdminAttentionCount() {
    if (!db || !user) return;
    var sources = [
      { label: "Vendor applications", view: "applications", query: db.from("vendor_applications").select("id", { count: "exact", head: true }).eq("status", "new") },
      { label: "Website enquiries", view: "enquiries", query: db.from("enquiries").select("id", { count: "exact", head: true }).eq("status", "new") },
      { label: "Client intakes", view: "intakes", query: db.from("client_intakes").select("id", { count: "exact", head: true }).eq("status", "new") },
      { label: "Referral applications", view: "referrals", query: db.from("referral_applications").select("id", { count: "exact", head: true }).eq("status", "pending") },
      { label: "Vendor support tickets", view: "support", query: db.from("vendor_support_tickets").select("id", { count: "exact", head: true }).in("status", ["open", "in_progress"]) },
      { label: "Client support conversations", view: "client-support", query: db.from("client_project_support_tickets").select("id", { count: "exact", head: true }).in("status", ["open", "in_progress", "waiting_client"]) }
    ];
    try {
      var results = await Promise.all(sources.map(function (source) { return source.query; }));
      var total = 0, failed = 0, visible = [];
      results.forEach(function (result, index) {
        var source = sources[index];
        if (result.error) {
          failed++;
          visible.push({ label: source.label, view: source.view, unavailable: true });
          if (window.console) console.warn("Action queue could not load " + source.label + ":", result.error);
          return;
        }
        var count = Number(result.count || 0);
        total += count;
        if (count > 0) visible.push({ label: source.label, view: source.view, count: count });
      });
      var totalEl = $("#admin-attention-total");
      var list = $("#admin-attention-list");
      if (totalEl) totalEl.textContent = failed ? (total + (total === 1 ? " item" : " items") + " · partial") : (total + (total === 1 ? " item" : " items"));
      if (!list) return;
      if (!visible.length) {
        list.innerHTML = '<p class="attention-clear">You’re all caught up. No outstanding applications or support items.</p>';
        return;
      }
      list.innerHTML = visible.map(function (item) {
        if (item.unavailable) return '<div class="attention-row attention-unavailable"><span><strong>' + esc(item.label) + '</strong><small>Could not check this queue. Open the section to verify.</small></span><button class="btn btn-outline btn-sm" type="button" data-attention-view="' + esc(item.view) + '">Open section</button></div>';
        return '<div class="attention-row"><span><strong>' + esc(item.label) + '</strong><small>' + item.count + (item.count === 1 ? ' item needs' : ' items need') + ' attention</small></span><button class="btn btn-outline btn-sm" type="button" data-attention-view="' + esc(item.view) + '">Review <span aria-hidden="true">→</span></button></div>';
      }).join("");
    } catch (e) {
      var totalEl = $("#admin-attention-total"), list = $("#admin-attention-list");
      if (totalEl) totalEl.textContent = "Unavailable";
      if (list) list.innerHTML = '<p class="attention-warning">The action queue could not be refreshed. Open the relevant inbox sections to check for new items.</p>';
      if (window.console) console.warn("Admin action queue failed:", e);
    }
  }

  /* ---------- Auth ---------- */
  function showLogin() { $("#login-screen").style.display = ""; $("#app-shell").style.display = "none"; }
  function showApp() { $("#login-screen").style.display = "none"; $("#app-shell").style.display = ""; refreshAdminAttentionCount(); }

  async function checkAdmin(userId) {
    /* Server-side role check via RLS: admin_users row must exist */
    var res = await db.from("admin_users").select("user_id").eq("user_id", userId).maybeSingle();
    if (res.error) throw res.error;
    return !!(res.data && res.data.user_id);
  }

  /* ---------- Recovery link handling ----------
     A password-recovery link (from the reset email, or from the admin
     generate-link endpoint) lands here with the session in one of three shapes:
       #access_token=...&type=recovery   (implicit flow, the default)
       ?code=...                          (PKCE flow)
       ?token_hash=...&type=recovery      (server verify link)
     supabase-js reads the hash itself on client creation, but only if we then
     ask for the session; PKCE and token_hash need an explicit exchange. Without
     this the link opened the login screen with no session and looked broken. */
  var recoveryMode = false;

  function recoveryParams() {
    var q = null;
    try { q = new URLSearchParams(window.location.search); } catch (e) { q = null; }
    var hash = window.location.hash || "";
    var inHash = /(^|[#&])type=recovery/.test(hash) || /(^|[#&])error_description=/.test(hash);
    var code = q && q.get("code");
    var tokenHash = q && q.get("token_hash");
    var typed = q && q.get("type") === "recovery";
    var flagged = false;
    try { flagged = sessionStorage.getItem("anaxx-recovery") === "1"; } catch (e) {}
    return { active: !!(inHash || code || tokenHash || typed || flagged), code: code, tokenHash: tokenHash, hash: hash };
  }

  async function establishRecoverySession(p) {
    try {
      if (p.code) {
        var ex = await db.auth.exchangeCodeForSession(p.code);
        if (ex.error) throw ex.error;
      } else if (p.tokenHash) {
        var vo = await db.auth.verifyOtp({ type: "recovery", token_hash: p.tokenHash });
        if (vo.error) throw vo.error;
      } else {
        /* implicit flow: supabase-js already parsed the hash off the URL */
        var gs = await db.auth.getSession();
        if (!gs.data || !gs.data.session) {
          var m = /error_description=([^&]+)/.exec(p.hash || "");
          throw new Error(m ? decodeURIComponent(m[1].replace(/\+/g, " ")) : "the link did not produce a session (it may have expired or already been used)");
        }
      }
    } catch (err) {
      return (err && err.message) || "unknown error";
    }
    try { window.history.replaceState(null, "", window.location.pathname); } catch (e) {}
    try { sessionStorage.setItem("anaxx-recovery", "1"); } catch (e) {}
    return null;
  }

  function showRecoveryUI() {
    recoveryMode = true;
    var banner = $("#recovery-banner"); if (banner) banner.style.display = "";
    var heading = $("#recovery-panel-title"); if (heading) heading.textContent = "Set a new password";
    switchView("settings-security");
    var title = $("#view-title"); if (title) title.textContent = "Set a new password";
    toast("Recovery link accepted. Set a new password.");
    setTimeout(function () {
      var el = $("#recovery-panel");
      if (el && el.scrollIntoView) el.scrollIntoView({ behavior: "smooth", block: "center" });
      var pw = $("#pw-new"); if (pw && pw.focus) pw.focus();
    }, 400);
  }

  async function initAuth() {
    db = window.AnaxxDB && window.AnaxxDB.getClient();
    if (!db) {
      var reason = (window.AnaxxDB && window.AnaxxDB.getStatus) ? window.AnaxxDB.getStatus() : "config";
      $("#login-alert").className = "alert alert-warn";
      $("#login-alert").textContent = reason === "sdk"
        ? "The Supabase library did not load (assets/js/vendor/supabase-2.120.0.min.js). Reload the page; if it keeps failing, that file is missing from the deploy."
        : "Supabase is not configured yet. Edit assets/js/config.js with your Supabase URL and anon key (see README).";
      $("#login-alert").style.display = "";
      $("#login-btn").disabled = true;
      return;
    }
    var rec = recoveryParams();
    var recError = null;
    if (rec.active) recError = await establishRecoverySession(rec);

    var sessionRes;
    try { sessionRes = await db.auth.getSession(); }
    catch (sessionError) {
      showLogin();
      $("#login-alert").className = "alert alert-warn";
      $("#login-alert").textContent = "Could not verify your sign-in session. Check the connection and reload the admin console.";
      $("#login-alert").style.display = "";
      return;
    }
    if (sessionRes.error) {
      showLogin();
      $("#login-alert").className = "alert alert-warn";
      $("#login-alert").textContent = "Could not verify your sign-in session. Check the connection and reload the admin console.";
      $("#login-alert").style.display = "";
      return;
    }
    var session = sessionRes.data && sessionRes.data.session;
    if (recError) {
      showLogin();
      $("#login-alert").className = "alert alert-error";
      $("#login-alert").textContent = "That recovery link could not be used: " + recError + ". Request a fresh one with “Forgot password?”.";
      $("#login-alert").style.display = "";
    } else if (session && session.user) {
      var adminAllowed = null;
      try { adminAllowed = await checkAdmin(session.user.id); }
      catch (adminError) {
        showLogin();
        $("#login-alert").className = "alert alert-warn";
        $("#login-alert").textContent = "Administrator access could not be verified. Check the connection and try again.";
        $("#login-alert").style.display = "";
      }
      if (adminAllowed === true) {
        user = session.user; showApp();
        if (rec.active) loadAll().then(showRecoveryUI); else loadAll();
      } else if (adminAllowed === false) {
        showLogin();
        $("#login-alert").className = "alert alert-error";
        $("#login-alert").textContent = "This account is not an administrator. Contact the site owner.";
        $("#login-alert").style.display = "";
      }
    } else showLogin();

    if (!window.__anaxxAdminTargetRefresh) {
      window.__anaxxAdminTargetRefresh = window.setInterval(async function () {
        if (!user || !db || recoveryMode || adminRefreshRunning || $("#modal").classList.contains("open") || ($("#view-referrals") && $("#view-referrals").style.display !== "none")) return;
        var active = document.activeElement;
        if (active && /^(INPUT|TEXTAREA|SELECT)$/.test(active.tagName)) return;
        var dirtyForm = document.querySelector("form[data-dirty='1']");
        if (dirtyForm) return;
        adminRefreshRunning = true;
        try {
          await refreshAdminAttentionCount();
          if (currentView === "dashboard") {
            var en = await db.from("enquiries").select("*").order("created_at", {ascending:false}).limit(200);
            if (!en.error) { cache.enquiries = en.data || []; await loadApplications(); renderDashboard(); }
          } else if (currentView === "enquiries") {
            var enq = await db.from("enquiries").select("*").order("created_at", {ascending:false}).limit(200);
            if (!enq.error) { cache.enquiries = enq.data || []; renderEnquiries(); }
          } else if (currentView === "intakes") { await loadIntakes(); renderIntakes(); }
          else if (currentView === "applications") { await loadApplications(); renderApplications(); }
          else if (currentView === "stores") { await loadStores(); renderStores(); }
          else if (currentView === "store-detail") { await loadStores(); await renderStoreDetail(); }
          else if (currentView === "support") { await loadSupportTickets(); renderSupportTickets(); }
          else if (currentView === "client-support") { await loadClientSupportTickets(); renderClientSupportTickets(); }
        } catch (err) { if (window.console) console.warn("Targeted admin refresh failed:", err); }
        finally { adminRefreshRunning = false; }
      }, 15000);
    }

    db.auth.onAuthStateChange(async function (event, sess) {
      if (recoveryMode) return;
      if (sess && sess.user) {
        try {
          if (await checkAdmin(sess.user.id)) { user = sess.user; showApp(); loadAll(); }
          else { user = null; showLogin(); }
        } catch (adminError) {
          user = null;
          showLogin();
          $("#login-alert").className = "alert alert-warn";
          $("#login-alert").textContent = "Administrator access could not be verified. Check the connection and try again.";
          $("#login-alert").style.display = "";
        }
      } else { user = null; showLogin(); }
    });

    $("#login-form").addEventListener("submit", async function (e) {
      e.preventDefault();
      var email = $("#login-email").value.trim(), password = $("#login-password").value;
      var loginButton = $("#login-btn");
      loginButton.disabled = true; loginButton.textContent = "Signing in…";
      var res;
      try {
        res = await db.auth.signInWithPassword({ email: email, password: password });
      } catch (signInError) {
        $("#login-alert").className = "alert alert-warn";
        $("#login-alert").textContent = "Sign-in could not reach the authentication service. Check your connection and try again.";
        $("#login-alert").style.display = "";
        return;
      } finally {
        loginButton.disabled = false;
        loginButton.textContent = "Sign in";
      }
      if (res.error) { $("#login-alert").className = "alert alert-error"; $("#login-alert").textContent = res.error.message; $("#login-alert").style.display = ""; return; }
      var adminAllowed = false;
      try { adminAllowed = await checkAdmin(res.data.user.id); }
      catch (adminError) {
        await db.auth.signOut();
        $("#login-alert").className = "alert alert-warn";
        $("#login-alert").textContent = "Administrator access could not be verified. Check the connection and try again.";
        $("#login-alert").style.display = "";
        return;
      }
      if (!adminAllowed) {
        await db.auth.signOut();
        $("#login-alert").className = "alert alert-error"; $("#login-alert").textContent = "This account is not an administrator."; $("#login-alert").style.display = "";
      }
    });

    $("#logout-btn").addEventListener("click", async function () {
      try { sessionStorage.removeItem("anaxx-recovery"); } catch (e) {}
      recoveryMode = false;
      try { await db.auth.signOut(); toast("Signed out."); } catch (signOutError) { toast("Could not sign out. Check the connection and try again."); }
    });

    $("#forgot-link").addEventListener("click", async function (e) {
      e.preventDefault();
      var email = $("#login-email").value.trim();
      if (!email) { $("#login-alert").className = "alert alert-warn"; $("#login-alert").textContent = "Enter your admin email above, then click “Forgot password?” again."; $("#login-alert").style.display = ""; return; }
      try {
        var res = await db.auth.resetPasswordForEmail(email, { redirectTo: window.location.origin + window.location.pathname });
        if (res.error) { $("#login-alert").className = "alert alert-error"; $("#login-alert").textContent = res.error.message; }
        else { $("#login-alert").className = "alert alert-ok"; $("#login-alert").textContent = "Password reset email sent. Check your inbox."; }
      } catch (resetError) {
        $("#login-alert").className = "alert alert-warn";
        $("#login-alert").textContent = "The password reset request could not reach the authentication service. Check the connection and try again.";
      }
      $("#login-alert").style.display = "";
    });
  }

  /* ---------- Navigation ---------- */
  function switchView(view) {
    currentView = view;
    var isSettingsPage = view.indexOf("settings-") === 0;
    var navKey = view === "store-detail" ? "stores" : view;
    $$( ".nav-btn[data-view]" ).forEach(function (b) { b.classList.toggle("active", b.getAttribute("data-view") === navKey); });
    $$( ".view" ).forEach(function (v) { v.style.display = v.id === "view-" + view ? "" : "none"; });
    var settingsTitles = {"settings-business":"Business & Hero","settings-founder":"Founder & About","settings-contact":"Contact","settings-offers":"Offers & Pricing","settings-design":"Design & Branding","settings-seo":"SEO & Brand Assets","settings-security":"Account & Security"};
    $("#view-title").textContent = view === "store-detail" ? "Store" : (settingsTitles[view] || view.charAt(0).toUpperCase() + view.slice(1).replace("-", " "));
    $("#sidebar").classList.remove("open");
    if (isSettingsPage) {
      document.querySelectorAll("[data-save-settings]").forEach(function (button) { button.onclick = async function () { button.disabled = true; try { await saveSettings(); } catch (err) { toast("Error: " + err.message); } finally { button.disabled = false; } }; });
    }
    if (view === "dashboard") renderDashboard();
    if (view === "enquiries") renderEnquiries();
    if (view === "intakes") { renderIntakes(); loadIntakes().then(renderIntakes); }
    if (view === "onboarding") { renderOnboarding(); loadIntakes().then(renderOnboarding); }
    if (view === "prospects" && window.AnaxxProspectsAdmin) window.AnaxxProspectsAdmin.load();
    if (view === "support") {
      ["support-status-filter","support-priority-filter","support-store-filter","support-category-filter"].forEach(function(id){var el=$("#"+id);if(el)el.onchange=renderSupportTickets;});
      loadSupportTickets().then(function(){
        var storeFilter=$("#support-store-filter");
        if(storeFilter){var selected=storeFilter.value;var stores={};cache.supportTickets.forEach(function(t){if(t.stores&&t.stores.name)stores[t.store_id]=t.stores.name;});storeFilter.innerHTML='<option value="all">All stores</option>'+Object.keys(stores).sort(function(a,b){return stores[a].localeCompare(stores[b]);}).map(function(id){return '<option value="'+esc(id)+'">'+esc(stores[id])+'</option>';}).join("");storeFilter.value=selected;}
        renderSupportTickets();
      });
    }
    if (view === "client-support") { ensureClientSupportRealtime(); $("#client-support-filter").onchange = renderClientSupportTickets; $("#client-support-priority-filter").onchange = renderClientSupportTickets; $("#client-support-new").onclick = clientSupportForm; $("#client-support-reload").onclick = function(){loadClientSupportTickets().then(function(){renderClientSupportTickets();refreshAdminAttentionCount();});}; loadClientSupportTickets().then(renderClientSupportTickets); }
    if (view === "applications") { renderApplications(); loadApplications().then(renderApplications); }
    if (view === "internal") { renderInternalDocs(); loadInternalDocs().then(renderInternalDocs); }
    if (view === "sections") renderSections();
    if (view === "services") renderServices();
    if (view === "portfolio") renderPortfolio();
    if (view === "client-portfolio") renderClientPortfolio();
    if (view === "pricing") renderPricing();
    if (view === "faqs") renderFaqs();
    if (view === "testimonials") renderTestimonials();
    if (view === "navigation") renderNavSocial();
    if (view === "media") renderMedia();
    if (view === "themes") renderThemes();
    if (isSettingsPage) renderSettings();
    if (view === "revisions") renderRevisions();
    if (view === "stores") renderStores();
    if (view === "store-detail") renderStoreDetail();
  }

  /* ---------- Data loading ---------- */
  async function loadAll() {
    var tables = { services: "services", portfolio: "portfolio_projects", pricing: "pricing_packages", faqs: "faqs", testimonials: "testimonials", nav: "nav_items", socials: "social_links", sections: "sections", enquiries: "enquiries", revisions: "content_revisions" };
    var labels = { services: "Services", portfolio: "Portfolio", pricing: "Pricing", faqs: "FAQs", testimonials: "Testimonials", nav: "Navigation", socials: "Social links", sections: "Website sections", enquiries: "Enquiries", revisions: "Revision history" };
    var loadErrors = [];
    var settingsLoaded = false;
    Array.prototype.forEach.call(document.querySelectorAll("[data-save-settings]"), function (button) { button.disabled = true; });

    for (var k in tables) {
      try {
        var res = await db.from(tables[k]).select("*").order(k === "enquiries" || k === "revisions" ? "created_at" : "sort_order", { ascending: k === "enquiries" || k === "revisions" ? false : true });
        if (res.error) throw res.error;
        cache[k] = res.data || [];
      } catch (err) {
        cache[k] = [];
        loadErrors.push(labels[k]);
      }
    }

    try {
      var settingsResult = await db.from("site_settings").select("*");
      if (settingsResult.error) throw settingsResult.error;
      cache.settings = {};
      (settingsResult.data || []).forEach(function (r) { cache.settings[r.key] = r.value; });
      settingsLoaded = true;
      applyAdminSiteTheme();
      applyAdminBranding();
      if (currentView.indexOf("settings-") === 0) renderSettings();
    } catch (settingsError) {
      loadErrors.push("Settings");
    }
    Array.prototype.forEach.call(document.querySelectorAll("[data-save-settings]"), function (button) {
      button.disabled = !settingsLoaded;
      if (!settingsLoaded) button.title = "Settings could not be loaded. Reload the page before saving.";
      else button.removeAttribute("title");
    });

    try { await loadStores(); }
    catch (storeError) {
      storesState.ready = false;
      storesState.error = storeError.message || "The store list could not be loaded.";
      cache.stores = [];
    }
    if (!storesState.ready) loadErrors.push("Stores");

    try { await loadApplications(); }
    catch (e) {
      cache.applications = [];
      cache.applicationsMissing = true;
      cache.applicationsMessage = "Applications could not be loaded.";
    }
    if (cache.applicationsMissing) loadErrors.push("Vendor applications");

    cache.loadErrors = loadErrors;
    var alert = $("#admin-data-alert");
    if (alert) {
      alert.hidden = !loadErrors.length;
      alert.textContent = loadErrors.length
        ? "Some admin data could not be loaded: " + loadErrors.join(", ") + ". Empty lists may be incomplete. Check the connection and administrator access, then reload."
        : "";
    }
    renderDashboard();
  }

  /* Apply the centrally selected site identity to the admin shell. The
     visitor's light/dark preference remains independently controlled. */
  function applyAdminSiteTheme() {
    var settings = cache.settings || {};
    var theme = settings.public_site_theme;
    if (["legacy-presets", "copper-gold", "off-white-deep-night"].indexOf(theme) < 0) theme = "copper-gold";
    var root = document.documentElement, style = root.style;
    root.setAttribute("data-site-theme", theme);
    if (theme === "legacy-presets") {
      style.setProperty("--admin-site-primary", settings.brand_primary || "#1E3A2F");
      style.setProperty("--admin-site-secondary", settings.brand_secondary || "#2F6B4F");
      style.setProperty("--admin-site-accent", settings.brand_accent || "#A8C3A0");
      style.setProperty("--admin-site-bg", settings.brand_bg || "#F4F1E8");
      style.setProperty("--admin-site-surface", settings.brand_surface || "#FFFFFF");
    } else {
      ["--admin-site-primary","--admin-site-secondary","--admin-site-accent","--admin-site-bg","--admin-site-surface"].forEach(function (key) { style.removeProperty(key); });
    }
  }

  function applyAdminBranding() {
    var settings = cache.settings || {};
    var configured = String(settings.logo_url || "").trim();
    var lowerLogo = configured.toLowerCase();
    var bundledLockup = lowerLogo.endsWith("anaxx-logo.jpg") || lowerLogo.endsWith("anaxx-logo-sm.jpg");
    var logoUrl = configured && !bundledLockup ? configured : "https://rartqeehwlaonuwibrzf.supabase.co/storage/v1/object/public/media/brand/1798665298921-87eadec9-4d71-4ec3-bd76-5787bb6774aa-1154736.png";
    Array.prototype.forEach.call(document.querySelectorAll(".admin-shell .monogram img, #login-screen .monogram img"), function(img) {
      img.src = logoUrl;
      img.alt = "Anaxx Commerce logo";
    });
    var brandName = settings.business_name || "Anaxx Commerce";
    Array.prototype.forEach.call(document.querySelectorAll(".login-brand-name, .topbar-brand .brand, .sidebar-brand .brand"), function(el) {
      el.textContent = brandName;
    });
  }

  function renderDashboard() {
    var stores = cache.stores || [];
    var apps = cache.applications || [];
    $("#stat-stores").textContent = storesState.ready ? stores.length : "—";
    $("#stat-live-stores").textContent = storesState.ready
      ? stores.filter(function (x) { return x.status === "live"; }).length
      : "—";
    $("#stat-applications").textContent = cache.applicationsMissing
      ? "—"
      : apps.filter(function (x) { return x.status === "new"; }).length;
    $("#stat-enquiries").textContent = (cache.loadErrors || []).indexOf("Enquiries") >= 0 ? "—" : cache.enquiries.filter(function (x) { return x.status === "new"; }).length;
    var drafts = cache.services.filter(function (x) { return x.status === "draft"; }).length
      + cache.portfolio.filter(function (x) { return x.status === "draft"; }).length
      + cache.pricing.filter(function (x) { return x.status === "draft"; }).length
      + cache.sections.filter(function (x) { return x.status === "draft"; }).length;
    var contentUnavailable = ["Services", "Portfolio", "Pricing", "FAQs", "Testimonials", "Navigation", "Social links", "Website sections"].some(function (label) {
      return (cache.loadErrors || []).indexOf(label) >= 0;
    });
    $("#content-status").innerHTML = contentUnavailable
      ? '<span class="badge badge-draft">● Content status unavailable</span>'
      : drafts > 0
        ? '<span class="badge badge-draft">● ' + drafts + " draft item(s) unpublished</span>"
        : '<span class="badge badge-published">● All content published</span>';
    var recent = cache.enquiries.slice(0, 5);
    $("#recent-enquiries").innerHTML = (cache.loadErrors || []).indexOf("Enquiries") >= 0 ? '<tr><td colspan="4">Enquiries could not be loaded. Reload the admin console to try again.</td></tr>' : recent.length ? recent.map(function (e) {
      return "<tr><td>" + esc(e.name) + "</td><td>" + esc(e.email || e.phone || "—") + "</td><td>" + esc(new Date(e.created_at).toLocaleString()) + '</td><td><span class="badge badge-' + esc(e.status) + '">' + esc(e.status) + "</span></td></tr>";
    }).join("") : '<tr><td colspan="4">No enquiries yet.</td></tr>';
  }

  /* ---------- Generic helpers ---------- */
  function statusBadge(s) { return '<span class="badge ' + (s === "published" ? "badge-published" : "badge-draft") + '">' + esc(s) + "</span>"; }
  function openModal(title, bodyHtml) { $("#modal-title").textContent = title; $("#modal-body").innerHTML = bodyHtml; $("#modal").classList.add("open"); }
  function closeModal() { $("#modal").classList.remove("open"); }
  function confirmDelete(msg, onYes) {
    if (!window.confirm(msg)) return;
    try {
      var result = onYes();
      if (result && typeof result.then === "function") {
        result.catch(function (err) { toast("Couldn't complete the deletion: " + ((err && err.message) || err)); });
      }
    } catch (err) {
      toast("Couldn't complete the deletion: " + ((err && err.message) || err));
    }
  }
  async function saveRow(table, row) {
    /* .select() on purpose: an UPDATE that RLS refuses (or that matches no row)
       comes back as a 200 with an empty array and no error, which used to look
       like a successful save. Ask for the row back and fail loudly if it is empty. */
    if (row.id) {
      /* Preserve the exact pre-edit row for supported content types. Store and
         product records use their own operational history and are not revision
         entities in the main-site history table. */
      if (TABLE_MAP && TABLE_MAP[table]) {
        var before = await db.from(table).select("*").eq("id", row.id).maybeSingle();
        if (before.error) throw before.error;
        if (!before.data) throw new Error("This record no longer exists. Reload before editing it.");
        await snapshot(table, row.id, before.data, "Auto-saved before edit");
      }
      var r = await db.from(table).update(row).eq("id", row.id).select();
      if (r.error) throw r.error;
      if (!r.data || !r.data.length) {
        throw new Error("the database did not change any row. Either the save was blocked by permissions or that record no longer exists. Reload the page and try again.");
      }
      return r.data[0];
    }
    var r2 = await db.from(table).insert([row]).select().single(); if (r2.error) throw r2.error; return r2.data;
  }
  async function deleteRow(table, id) {
    /* Main-site content deletions are recoverable: save the full row before
       removing it. Store products/categories are deliberately excluded from
       this content revision system. */
    if (TABLE_MAP && TABLE_MAP[table]) {
      var before = await db.from(table).select("*").eq("id", id).maybeSingle();
      if (before.error) throw before.error;
      if (!before.data) throw new Error("This record no longer exists. Reload before deleting it.");
      await snapshot(table, id, before.data, "Auto-saved before deletion");
    }
    var r = await db.from(table).delete().eq("id", id).select("id");
    if (r.error) throw r.error;
    if (!r.data || !r.data.length) throw new Error("No record was deleted. It may already be gone or the database denied the operation.");
  }
  async function moveRow(list, idx, dir, table) {
    var target = idx + dir; if (target < 0 || target >= list.length) return;
    var a = list[idx], b = list[target];
    try {
      await snapshot(table, a.id, a, "Auto-saved before reorder");
      await snapshot(table, b.id, b, "Auto-saved before reorder");
      var r1 = await db.from(table).update({ sort_order: b.sort_order }).eq("id", a.id).select("id");
      if (r1.error) throw r1.error;
      if (!r1.data || !r1.data.length) throw new Error("The first item was not reordered; check permissions and reload.");
      var r2 = await db.from(table).update({ sort_order: a.sort_order }).eq("id", b.id).select("id");
      if (r2.error) throw r2.error;
      if (!r2.data || !r2.data.length) throw new Error("The first item moved, but the second did not. Reload and check the order before trying again.");
      await loadAll(); switchView(currentView);
      await snapshotAfterChange(table, a.id, Object.assign({}, a, { sort_order: b.sort_order }), "Reordered");
      await snapshotAfterChange(table, b.id, Object.assign({}, b, { sort_order: a.sort_order }), "Reordered");
      toast("Order updated.");
    } catch (err) { toast("Could not reorder: " + (err.message || err)); }
  }
  async function toggleStatus(list, idx, table) {
    var item = list[idx]; if (!item) return;
    var next = item.status === "published" ? "draft" : "published";
    try {
      await snapshot(table, item.id, item, "Auto-saved before status change");
      var r = await db.from(table).update({ status: next }).eq("id", item.id).select("id");
      if (r.error) throw r.error;
      if (!r.data || !r.data.length) throw new Error("No record changed. The update may have been blocked by permissions.");
      await loadAll(); switchView(currentView);
      await snapshotAfterChange(table, item.id, Object.assign({}, item, { status: next }), "Status → " + next);
      toast("Status updated to " + next + ".");
    } catch (err) { toast("Could not update status: " + (err.message || err)); }
  }
  async function snapshot(entityType, entityId, data, note) {
    var r = await db.from("content_revisions")
      .insert([{ entity_type: entityType, entity_id: String(entityId), snapshot: data, note: note || "" }])
      .select("id");
    if (r.error) throw r.error;
    if (!r.data || !r.data.length) throw new Error("The change was saved, but its revision could not be recorded.");
    return r.data[0].id;
  }
  /* A post-change history entry is useful but cannot roll back an already
     successful write. Report the history warning separately from the write. */
  async function snapshotAfterChange(entityType, entityId, data, note) {
    try { await snapshot(entityType, entityId, data, note); return true; }
    catch (err) {
      pendingRevisionWarning = "The change was saved, but its latest revision could not be recorded: " + (err.message || err);
      return false;
    }
  }

  /* ---------- Image upload ---------- */
  async function compressStoreImage(file) {
    var limit = 5 * 1024 * 1024;
    if (file.size <= limit) return file;
    if (file.type === "image/gif" || file.type === "image/svg+xml") {
      throw new Error("This GIF or SVG is larger than the 5 MB storage limit. Choose a smaller file.");
    }
    var bitmap = null, objectUrl = "";
    try {
      if (typeof createImageBitmap === "function") {
        try { bitmap = await createImageBitmap(file); } catch (err) { bitmap = null; }
      }
      // Older mobile browsers may not implement createImageBitmap. Fall back
      // to an image element so oversized category photos can still compress.
      if (!bitmap) {
        objectUrl = URL.createObjectURL(file);
        bitmap = await new Promise(function (resolve, reject) {
          var image = new Image();
          image.onload = function () { resolve(image); };
          image.onerror = function () { reject(new Error("This photo could not be opened for compression. Try saving it as JPG or PNG first.")); };
          image.src = objectUrl;
        });
      }
      var maxSide = 2200;
      var scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
      var canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(bitmap.width * scale));
      canvas.height = Math.max(1, Math.round(bitmap.height * scale));
      var ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("Image compression is unavailable in this browser.");
      ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      async function encode(quality, maxDimension) {
        if (maxDimension) {
          var factor = Math.min(1, maxDimension / Math.max(bitmap.width, bitmap.height));
          canvas.width = Math.max(1, Math.round(bitmap.width * factor));
          canvas.height = Math.max(1, Math.round(bitmap.height * factor));
          ctx = canvas.getContext("2d");
          ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
        }
        var blob = await new Promise(function (resolve) { canvas.toBlob(resolve, "image/webp", quality); });
        if (!blob) throw new Error("The browser could not compress this image.");
        var base = file.name.replace(/\\.[^.]+$/, "").replace(/[^a-zA-Z0-9._-]/g, "_") || "store-image";
        return new File([blob], base + ".webp", { type: "image/webp", lastModified: Date.now() });
      }
      var compressed = await encode(0.84, null);
      if (compressed.size > limit) compressed = await encode(0.72, 1600);
      if (compressed.size > limit) throw new Error("This photo is still over 5 MB after compression. Choose a smaller image.");
      return compressed;
    } finally {
      if (bitmap && typeof bitmap.close === "function") bitmap.close();
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    }
  }

  async function uploadImage(file, folder, preserveOriginal) {
    if (!file) return "";
    var allowed = ["image/jpeg", "image/png", "image/webp", "image/avif", "image/gif", "image/svg+xml"];
    if (allowed.indexOf(file.type) === -1) throw new Error("Only image files (JPG, PNG, WebP, AVIF, GIF, SVG) are allowed.");
    /* Desktop hero images opt out of resizing so their approved 16:9 dimensions
       survive upload. Every existing caller keeps the original compression. */
    var ready = preserveOriginal === true ? file : await compressStoreImage(file);
    var uploadId = (window.crypto && typeof window.crypto.randomUUID === "function") ? window.crypto.randomUUID() : Math.random().toString(36).slice(2) + Math.random().toString(36).slice(2);
    var path = (folder || "uploads") + "/" + Date.now() + "-" + uploadId + "-" + ready.name.replace(/[^a-zA-Z0-9._-]/g, "_");
    var res = await db.storage.from(window.ANAXX_CONFIG.STORAGE_BUCKET || "media").upload(path, ready, { upsert: false, contentType: ready.type, cacheControl: "3600" });
    if (res.error) throw res.error;
    var pub = db.storage.from(window.ANAXX_CONFIG.STORAGE_BUCKET || "media").getPublicUrl(path);
    return pub.data.publicUrl;
  }

  async function uploadOriginalStoreImage(file, folder, kind) {
    if (!file) return "";
    var favicon = kind === "favicon";
    var types = favicon ? ["image/svg+xml", "image/png", "image/x-icon", "image/vnd.microsoft.icon"] : ["image/svg+xml", "image/png"];
    if (types.indexOf(file.type) === -1) throw new Error(favicon ? "Only SVG, PNG or ICO favicons are supported." : "Only SVG or PNG wordmarks are supported.");
    if (file.size > 5 * 1024 * 1024) throw new Error("The wordmark must be 5 MB or smaller.");
    var id = (window.crypto && typeof window.crypto.randomUUID === "function") ? window.crypto.randomUUID() : Math.random().toString(36).slice(2);
    var path = folder + "/" + (favicon ? "favicon" : "wordmark") + "-" + Date.now() + "-" + id + "-" + file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
    var storage = db.storage.from(window.ANAXX_CONFIG.STORAGE_BUCKET || "media");
    var res = await storage.upload(path, file, { upsert: false, contentType: file.type, cacheControl: "3600" });
    if (res.error) throw res.error;
    return storage.getPublicUrl(path).data.publicUrl;
  }

  /* ---------- Image previews ----------
     A picked file previews from a local blob at once, so the logo and the hero
     can be seen before anything is uploaded. Nothing leaves the browser until
     the form is submitted; the submit handler then reports the real upload. */
  var PREVIEW_TYPES = ["image/jpeg", "image/png", "image/webp", "image/avif", "image/gif", "image/svg+xml"];

  function setPreview(boxId, url, note, state) {
    var box = $(boxId); if (!box) return;
    var img = box.querySelector("img");
    var msg = box.querySelector(".hint");
    box.dataset.state = state || "";
    box.setAttribute("aria-busy", state === "busy" ? "true" : "false");
    if (!url) { box.hidden = true; if (img) img.removeAttribute("src"); if (msg) msg.textContent = ""; return; }
    box.hidden = false;
    if (img) img.src = url;
    if (msg) msg.textContent = note || "";
  }

  function previewFileIssue(file) {
    if (!file) return "";
    if (/\.ico$/i.test(file.name || "")) return "";
    if (PREVIEW_TYPES.indexOf(file.type) === -1) return "Only image files (JPG, PNG, WebP, GIF, SVG) are allowed.";
    return "";
    return "";
  }

  function heroFileIssue(file) {
    if (!file) return "";
    if (!/^image\/(jpeg|png|webp|avif)$/.test(file.type) || file.size > 12 * 1024 * 1024) {
      return "Choose a JPG, PNG, WebP or AVIF hero image no larger than 12 MB.";
    }
    return "";
  }

  function heroDesktopRatioIssue(width, height) {
    var w = Number(width), h = Number(height);
    if (!Number.isFinite(w) || !Number.isFinite(h) || w <= 0 || h <= 0) {
      return "The desktop banner dimensions could not be read. Choose a 16:9 JPG, PNG, WebP or AVIF image.";
    }
    /* Allow one-pixel export rounding, but not a portrait or 4:3 photograph. */
    if (Math.abs(w / h - 16 / 9) > 0.002) {
      return "The desktop banner must be 16:9 (for example 1920×1080 or 2560×1440). The selected image is " + w + "×" + h + ".";
    }
    return "";
  }

  function heroDesktopFileIssue(file, width, height) {
    var issue = heroFileIssue(file);
    if (issue) return issue;
    return width == null && height == null ? "" : heroDesktopRatioIssue(width, height);
  }

  async function storeImageDimensions(file) {
    if (typeof createImageBitmap === "function") {
      try {
        var bitmap = await createImageBitmap(file);
        var size = { width: bitmap.width, height: bitmap.height };
        if (typeof bitmap.close === "function") bitmap.close();
        return size;
      } catch (err) {
        /* Fall through to an Image for browsers without this codec. */
      }
    }
    var objectUrl = URL.createObjectURL(file);
    try {
      return await new Promise(function (resolve, reject) {
        var image = new Image();
        image.onload = function () { resolve({ width: image.naturalWidth, height: image.naturalHeight }); };
        image.onerror = function () { reject(new Error("The desktop banner could not be opened. Choose a valid 16:9 image.")); };
        image.src = objectUrl;
      });
    } finally {
      URL.revokeObjectURL(objectUrl);
    }
  }

  function wirePreview(inputId, fileId, boxId) {
    var input = $(inputId), file = $(fileId);
    if (input) input.addEventListener("input", function () {
      var v = input.value.trim();
      setPreview(boxId, /^https?:\/\//i.test(v) ? v : "", "");
    });
    if (!file) return;
    file.addEventListener("change", function () {
      var f = file.files && file.files[0];
      if (!f) return;
      var issue = previewFileIssue(f);
      if (issue) { toast("Error: " + issue); file.value = ""; setPreview(boxId, input ? input.value.trim() : "", ""); return; }
      if (boxId === "#st-hero-preview" && heroFileIssue(f)) {
        toast(heroFileIssue(f)); file.value = ""; setPreview(boxId, input ? input.value.trim() : "", ""); return;
      }
      setPreview(boxId, URL.createObjectURL(f), f.size > 5 * 1024 * 1024 ? "Large photo — it will be compressed to fit the 5 MB limit when saved." : "Not uploaded yet — Save settings to upload this file.", "");
    });
  }

  function wireDesktopBannerPreview(inputId, fileId, boxId) {
    var input = $(inputId), file = $(fileId);
    var savedPreview = function () {
      var value = input ? input.value.trim() : "";
      setPreview(boxId, /^(https:\/\/|\/(?!\/))/i.test(value) ? value : "", "Preview only — Save settings to apply changes.");
    };
    if (input) input.addEventListener("input", function () {
      /* Typing a URL is an explicit choice to use it instead of a picked file. */
      if (file) file.value = "";
      savedPreview();
    });
    if (!file) return;
    file.addEventListener("change", async function () {
      var picked = file.files && file.files[0];
      if (!picked) return;
      var issue = heroDesktopFileIssue(picked);
      if (issue) { toast(issue); file.value = ""; savedPreview(); return; }
      var localUrl = URL.createObjectURL(picked);
      setPreview(boxId, localUrl, "Checking 16:9 dimensions…", "busy");
      try {
        var dimensions = await storeImageDimensions(picked);
        issue = heroDesktopRatioIssue(dimensions.width, dimensions.height);
        if (issue) {
          toast(issue); file.value = ""; savedPreview(); return;
        }
        setPreview(boxId, localUrl, dimensions.width + "×" + dimensions.height + " · Not uploaded yet — Save settings to upload this file.", "");
      } catch (err) {
        toast(err.message || "The desktop banner could not be read.");
        file.value = ""; savedPreview();
      }
    });
  }

  /* ---------- Sections ---------- */
  var SECTION_TYPES = ["hero", "text_image", "services", "portfolio", "pricing", "faq", "testimonials", "contact_cta", "rich_text", "how_it_works", "about"];
  var LAYOUTS = ["centered", "split", "grid-2", "grid-3", "cards-3", "steps", "accordion"];
  var STYLES = ["ivory", "sand", "charcoal", "bronze"];

  function renderSections() {
    var el = $("#sections-list");
    if (!cache.sections.length) { el.innerHTML = '<div class="empty">No sections yet. Add your first section.</div>'; return; }
    el.innerHTML = cache.sections.map(function (s, i) {
      return "<tr><td><strong>" + esc(s.title || s.type) + '</strong><br><span class="hint">' + esc(s.type) + " · " + esc(s.layout) + " · " + esc(s.style_variant) + "</span></td><td>" + statusBadge(s.status) + (s.is_visible ? "" : ' <span class="badge badge-hidden">hidden</span>') + '</td><td><div class="row-actions"><button class="btn btn-ghost btn-sm" data-act="up" data-i="' + i + '">↑</button><button class="btn btn-ghost btn-sm" data-act="down" data-i="' + i + '">↓</button><button class="btn btn-outline btn-sm" data-act="edit" data-i="' + i + '">Edit</button><button class="btn btn-ghost btn-sm" data-act="toggle" data-i="' + i + '">' + (s.is_visible ? "Hide" : "Show") + '</button><button class="btn btn-ghost btn-sm" data-act="status" data-i="' + i + '">Publish/Draft</button><button class="btn btn-danger btn-sm" data-act="del" data-i="' + i + '">Delete</button></div></td></tr>';
    }).join("");
    $$("button[data-act]", el).forEach(function (b) {
      b.addEventListener("click", async function () {
        var i = +b.getAttribute("data-i"), act = b.getAttribute("data-act"), s = cache.sections[i];
        if (act === "up") return moveRow(cache.sections, i, -1, "sections");
        if (act === "down") return moveRow(cache.sections, i, 1, "sections");
        if (act === "edit") return sectionForm(s);
        if (act === "toggle") {
          var vis = await db.from("sections").update({ is_visible: !s.is_visible }).eq("id", s.id).select("id");
          if (vis.error) return toast("Could not change section visibility: " + vis.error.message);
          if (!vis.data || !vis.data.length) return toast("No section changed. Reload and try again.");
          await loadAll(); renderSections();
        }
        if (act === "status") return toggleStatus(cache.sections, i, "sections");
        if (act === "del") confirmDelete("Delete section “" + (s.title || s.type) + "”? This cannot be undone.", async function () { await deleteRow("sections", s.id); await loadAll(); renderSections(); toast("Section deleted."); });
      });
    });
  }
  function sectionForm(s) {
    s = s || { type: "rich_text", title: "", subtitle: "", layout: "centered", style_variant: "ivory", is_visible: true, status: "published", sort_order: (cache.sections.length + 1) * 10, content: {} };
    openModal(s.id ? "Edit section" : "Add section",
      '<form id="section-form"><div class="two-col"><div class="field"><label>Type</label><select id="sf-type">' + SECTION_TYPES.map(function (t) { return '<option value="' + t + '"' + (t === s.type ? " selected" : "") + ">" + t + "</option>"; }).join("") + '</select></div><div class="field"><label>Layout</label><select id="sf-layout">' + LAYOUTS.map(function (t) { return '<option value="' + t + '"' + (t === s.layout ? " selected" : "") + ">" + t + "</option>"; }).join("") + '</select></div></div>' +
      '<div class="field"><label>Title</label><input id="sf-title" value="' + esc(s.title) + '"></div>' +
      '<div class="field"><label>Subtitle</label><input id="sf-subtitle" value="' + esc(s.subtitle || "") + '"></div>' +
      '<div class="field"><label>Body text (for text / rich-text sections)</label><textarea id="sf-body" rows="4">' + esc((s.content && s.content.body) || "") + '</textarea></div>' +
      '<div class="field"><label>Image URL (for text+image sections; or pick from Media Library)</label><input id="sf-img" value="' + esc((s.content && s.content.image_url) || "") + '"><input type="file" id="sf-file" accept="image/*" style="margin-top:8px"></div>' +
      '<div class="two-col"><div class="field"><label>Style</label><select id="sf-style">' + STYLES.map(function (t) { return '<option value="' + t + '"' + (t === s.style_variant ? " selected" : "") + ">" + t + "</option>"; }).join("") + '</select></div><div class="field"><label>Status</label><select id="sf-status"><option value="published"' + (s.status === "published" ? " selected" : "") + '>Published</option><option value="draft"' + (s.status === "draft" ? " selected" : "") + '>Draft</option></select></div></div>' +
      '<div class="field"><label><input type="checkbox" id="sf-visible"' + (s.is_visible ? " checked" : "") + '> Visible on public website</label></div>' +
      '<div class="modal-actions"><button type="button" class="btn btn-ghost" id="sf-cancel">Cancel</button><button class="btn btn-primary">Save section</button></div></form>');
    $("#sf-cancel").addEventListener("click", closeModal);
    $("#section-form").addEventListener("submit", async function (e) {
      e.preventDefault();
      try {
        var imgUrl = $("#sf-img").value.trim();
        var f = $("#sf-file").files[0]; if (f) imgUrl = await uploadImage(f, "sections");
        var content = Object.assign({}, s.content || {}, { body: $("#sf-body").value.trim(), image_url: imgUrl });
        var row = { type: $("#sf-type").value, title: $("#sf-title").value.trim(), subtitle: $("#sf-subtitle").value.trim(), layout: $("#sf-layout").value, style_variant: $("#sf-style").value, status: $("#sf-status").value, is_visible: $("#sf-visible").checked, sort_order: s.sort_order || 0, content: content };
        if (s.id) row.id = s.id;
        var saved = await saveRow("sections", row); await snapshotAfterChange("sections", saved.id, saved, "Saved"); closeModal(); await loadAll(); renderSections(); toast("Section saved. Use Preview drafts to check before publishing.");
      } catch (err) { toast("Error: " + err.message); }
    });
  }

  /* ---------- Services ---------- */
  function renderServices() {
    var el = $("#services-list");
    if (!cache.services.length) { el.innerHTML = '<div class="empty">No services yet.</div>'; return; }
    el.innerHTML = cache.services.map(function (s, i) {
      return "<tr><td><strong>" + esc(s.title) + '</strong><br><span class="hint">' + esc((s.description || "").slice(0, 90)) + "</span></td><td>" + statusBadge(s.status) + '</td><td><div class="row-actions"><button class="btn btn-ghost btn-sm" data-act="up" data-i="' + i + '">↑</button><button class="btn btn-ghost btn-sm" data-act="down" data-i="' + i + '">↓</button><button class="btn btn-outline btn-sm" data-act="edit" data-i="' + i + '">Edit</button><button class="btn btn-ghost btn-sm" data-act="status" data-i="' + i + '">Publish/Draft</button><button class="btn btn-danger btn-sm" data-act="del" data-i="' + i + '">Delete</button></div></td></tr>';
    }).join("");
    $$("button[data-act]", el).forEach(function (b) { b.addEventListener("click", async function () {
      var i = +b.getAttribute("data-i"), act = b.getAttribute("data-act"), s = cache.services[i];
      if (act === "up") return moveRow(cache.services, i, -1, "services");
      if (act === "down") return moveRow(cache.services, i, 1, "services");
      if (act === "edit") return serviceForm(s);
      if (act === "status") return toggleStatus(cache.services, i, "services");
      if (act === "del") confirmDelete("Delete service “" + s.title + "”?", async function () { await deleteRow("services", s.id); await loadAll(); renderServices(); toast("Deleted."); });
    }); });
  }
  function serviceForm(s) {
    s = s || { title: "", description: "", icon: "store", image_url: "", status: "published", sort_order: (cache.services.length + 1) * 10 };
    openModal(s.id ? "Edit service" : "Add service",
      '<form id="svc-form"><div class="field"><label>Title *</label><input id="svc-title" required value="' + esc(s.title) + '"></div><div class="field"><label>Description</label><textarea id="svc-desc" rows="3">' + esc(s.description || "") + '</textarea></div><div class="two-col"><div class="field"><label>Icon key (store, grid, chat, edit, shield, globe)</label><input id="svc-icon" value="' + esc(s.icon || "store") + '"></div><div class="field"><label>Status</label><select id="svc-status"><option value="published"' + (s.status === "published" ? " selected" : "") + '>Published</option><option value="draft"' + (s.status === "draft" ? " selected" : "") + '>Draft</option></select></div></div><div class="field"><label>Image URL (or upload below)</label><input id="svc-img" value="' + esc(s.image_url || "") + '"><input type="file" id="svc-file" accept="image/*" style="margin-top:8px"></div><div class="modal-actions"><button type="button" class="btn btn-ghost" id="svc-cancel">Cancel</button><button class="btn btn-primary">Save</button></div></form>');
    $("#svc-cancel").addEventListener("click", closeModal);
    $("#svc-form").addEventListener("submit", async function (e) {
      e.preventDefault();
      try {
        var imgUrl = $("#svc-img").value.trim();
        var f = $("#svc-file").files[0]; if (f) imgUrl = await uploadImage(f, "services");
        var row = { title: $("#svc-title").value.trim(), description: $("#svc-desc").value.trim(), icon: $("#svc-icon").value.trim(), image_url: imgUrl, status: $("#svc-status").value, sort_order: s.sort_order || 0 };
        if (s.id) row.id = s.id;
        var saved = await saveRow("services", row); await snapshotAfterChange("services", saved.id, saved, "Saved");
        closeModal(); await loadAll(); renderServices(); toast("Service saved.");
      } catch (err) { toast("Error: " + err.message); }
    });
  }

  /* ---------- Portfolio ---------- */
  function renderPortfolio() {
    var el = $("#portfolio-list");
    var demos = cache.portfolio.filter(function (p) { return p.is_demo === true; });
    if (!demos.length) { el.innerHTML = '<tr><td colspan="3"><div class="empty">No demo stores yet. Add your first demo store.</div></td></tr>'; return; }
    el.innerHTML = demos.map(function (p) {
      var i = cache.portfolio.indexOf(p);
      return "<tr><td>" + (p.image_url ? '<img class="thumb" src="' + esc(p.image_url) + '" alt=""> ' : "") + "<strong>" + esc(p.title) + "</strong>" + (p.is_featured ? ' <span class="badge badge-published">FEATURED</span>' : "") + '<br><span class="hint">' + esc(p.category || "") + "</span></td><td>" + statusBadge(p.status) + '</td><td><div class="row-actions"><button class="btn btn-ghost btn-sm" data-act="up" data-i="' + i + '">↑</button><button class="btn btn-ghost btn-sm" data-act="down" data-i="' + i + '">↓</button><button class="btn btn-outline btn-sm" data-act="edit" data-i="' + i + '">Edit</button><button class="btn btn-ghost btn-sm" data-act="feature" data-i="' + i + '">' + (p.is_featured ? "Unfeature" : "Feature") + '</button><button class="btn btn-ghost btn-sm" data-act="status" data-i="' + i + '">Publish/Draft</button><button class="btn btn-danger btn-sm" data-act="del" data-i="' + i + '">Delete</button></div></td></tr>';
    }).join("");
    $$("button[data-act]", el).forEach(function (b) { b.addEventListener("click", async function () {
      var i = +b.getAttribute("data-i"), act = b.getAttribute("data-act"), p = cache.portfolio[i];
      if (act === "up") return moveRow(cache.portfolio, i, -1, "portfolio_projects");
      if (act === "down") return moveRow(cache.portfolio, i, 1, "portfolio_projects");
      if (act === "edit") return portfolioForm(p);
      if (act === "feature") { var next = !p.is_featured; try { await saveRow("portfolio_projects", Object.assign({}, p, { is_featured: next })); await loadAll(); renderPortfolio(); toast(next ? "Demo featured." : "Demo unfeatured."); } catch (err) { toast("Error: " + err.message); } return; }
      if (act === "status") return toggleStatus(cache.portfolio, i, "portfolio_projects");
      if (act === "del") confirmDelete("Delete demo “" + p.title + "”?", async function () { await deleteRow("portfolio_projects", p.id); await loadAll(); renderPortfolio(); toast("Demo deleted."); });
    }); });
  }
  function portfolioForm(p) {
    p = p || { title: "", category: "", description: "", image_url: "", project_url: "", is_demo: true, is_featured: false, status: "published", sort_order: (cache.portfolio.length + 1) * 10 };
    openModal(p.id ? "Edit demo store" : "Add demo store",
      '<form id="pf-form"><div class="field"><label>Demo name *</label><input id="pf-title" required value="' + esc(p.title) + '"></div><div class="field"><label>Category</label><input id="pf-cat" value="' + esc(p.category || "") + '"></div><div class="field"><label>Description</label><textarea id="pf-desc" rows="3">' + esc(p.description || "") + '</textarea></div><div class="field"><label>Thumbnail URL (or upload)</label><input id="pf-img" value="' + esc(p.image_url || "") + '"><input type="file" id="pf-file" accept="image/*" style="margin-top:8px"></div><div class="field"><label>Live demo URL</label><input id="pf-url" type="url" value="' + esc(p.project_url || "") + '"></div><div class="two-col"><div class="field"><label><input type="checkbox" id="pf-featured"' + (p.is_featured ? " checked" : "") + '> Featured demo</label></div><div class="field"><label>Status</label><select id="pf-status"><option value="published"' + (p.status === "published" ? " selected" : "") + '>Published</option><option value="draft"' + (p.status === "draft" ? " selected" : "") + '>Draft</option></select></div></div><div class="modal-actions"><button type="button" class="btn btn-ghost" id="pf-cancel">Cancel</button><button class="btn btn-primary">Save</button></div></form>');
    $("#pf-cancel").addEventListener("click", closeModal);
    $("#pf-form").addEventListener("submit", async function (e) {
      e.preventDefault();
      try {
        var imgUrl = $("#pf-img").value.trim(), f = $("#pf-file").files[0];
        if (f) imgUrl = await uploadImage(f, "portfolio");
        var row = { title: $("#pf-title").value.trim(), category: $("#pf-cat").value.trim(), description: $("#pf-desc").value.trim(), image_url: imgUrl, project_url: $("#pf-url").value.trim(), is_demo: true, is_featured: $("#pf-featured").checked, status: $("#pf-status").value, sort_order: p.sort_order || 0 };
        if (p.id) row.id = p.id;
        var saved = await saveRow("portfolio_projects", row); await snapshotAfterChange("portfolio_projects", saved.id, saved, "Saved");
        closeModal(); await loadAll(); renderPortfolio(); toast("Demo store saved.");
      } catch (err) { toast("Error: " + err.message); }
    });

  /* ---------- Real client portfolio (separate from demo stores) ---------- */
  function renderClientPortfolio() {
    var el = $("#client-portfolio-list"); if (!el) return;
    var projects = cache.portfolio.filter(function (p) { return p.is_demo !== true; }).slice()
      .sort(function (a, b) { return (a.sort_order || 0) - (b.sort_order || 0); });
    if (!projects.length) { el.innerHTML = '<tr><td colspan="4"><div class="empty">No client projects yet. Completed, permission-approved projects will appear here.</div></td></tr>'; return; }
    el.innerHTML = projects.map(function (p) {
      var i = cache.portfolio.indexOf(p);
      var permission = p.permission_confirmed === true ? '<span class="badge badge-published">Approved</span>' : '<span class="badge badge-draft">Not approved</span>';
      return '<tr><td>' + (p.image_url ? '<img class="thumb" src="' + esc(p.image_url) + '" alt=""> ' : '') + '<strong>' + esc(p.title) + '</strong>' +
        (p.is_featured ? ' <span class="badge badge-published">FEATURED</span>' : '') + '<br><span class="hint">' + esc(p.category || '') +
        (p.package_tier ? ' · ' + esc(p.package_tier) : '') + '</span></td><td>' + permission + '</td><td>' + statusBadge(p.status) +
        '</td><td><div class="row-actions"><button class="btn btn-ghost btn-sm" data-client-act="up" data-i="' + i + '">↑</button>' +
        '<button class="btn btn-ghost btn-sm" data-client-act="down" data-i="' + i + '">↓</button><button class="btn btn-outline btn-sm" data-client-act="edit" data-i="' + i + '">Edit</button>' +
        '<button class="btn btn-ghost btn-sm" data-client-act="feature" data-i="' + i + '">' + (p.is_featured ? 'Unfeature' : 'Feature') + '</button>' +
        '<button class="btn btn-ghost btn-sm" data-client-act="status" data-i="' + i + '">Publish/Draft</button>' +
        '<button class="btn btn-danger btn-sm" data-client-act="del" data-i="' + i + '">Delete</button></div></td></tr>';
    }).join('');
    $("button[data-client-act]", el).forEach(function (b) { b.addEventListener("click", async function () {
      var i = +b.getAttribute("data-i"), act = b.getAttribute("data-client-act"), p = cache.portfolio[i];
      if (!p || p.is_demo === true) return;
      if (act === "edit") return clientPortfolioForm(p);
      if (act === "status") {
        if (p.permission_confirmed !== true) { toast("Client publication permission must be confirmed before publishing."); return; }
        try { await saveRow("portfolio_projects", Object.assign({}, p, { status: p.status === "published" ? "draft" : "published" })); await loadAll(); renderClientPortfolio(); toast("Client project status updated."); }
        catch (err) { toast("Error: " + err.message); } return;
      }
      if (act === "feature") {
        try { await saveRow("portfolio_projects", Object.assign({}, p, { is_featured: !p.is_featured })); await loadAll(); renderClientPortfolio(); toast("Featured status updated."); }
        catch (err) { toast("Error: " + err.message); } return;
      }
      if (act === "del") { confirmDelete("Delete client project “" + p.title + "”?", async function () { await deleteRow("portfolio_projects", p.id); await loadAll(); renderClientPortfolio(); toast("Client project deleted."); }); return; }
      if (act === "up" || act === "down") {
        var list = cache.portfolio.filter(function (x) { return x.is_demo !== true; }).slice().sort(function (a,b) { return (a.sort_order || 0)-(b.sort_order || 0); });
        var at = list.findIndex(function (x) { return x.id === p.id; }), other = at + (act === "up" ? -1 : 1);
        if (at < 0 || other < 0 || other >= list.length) return;
        var a = list[at], c = list[other], order = a.sort_order;
        try { await saveRow("portfolio_projects", Object.assign({}, a, {sort_order:c.sort_order})); await saveRow("portfolio_projects", Object.assign({}, c, {sort_order:order})); await loadAll(); renderClientPortfolio(); }
        catch (err) { toast("Error: " + err.message); }
      }
    }); });
  }

  function clientPortfolioForm(p) {
    p = p || {title:"",category:"",description:"",image_url:"",project_url:"",package_tier:"",business_logo_url:"",
      desktop_screenshot_url:"",mobile_screenshot_url:"",permission_confirmed:false,is_demo:false,is_featured:false,status:"draft",
      sort_order:(cache.portfolio.filter(function(x){return x.is_demo!==true;}).length+1)*10};
    openModal(p.id ? "Edit client project" : "Add client project",
      '<form id="cp-form"><div class="field"><label>Business / project name *</label><input id="cp-title" required maxlength="160" value="' + esc(p.title || '') + '"></div>' +
      '<div class="two-col"><div class="field"><label>Industry / category</label><input id="cp-category" maxlength="100" value="' + esc(p.category || '') + '"></div>' +
      '<div class="field"><label>Package delivered</label><select id="cp-tier"><option value="">Not specified</option><option value="Starter"' + (p.package_tier === "Starter" ? " selected" : "") + '>Starter</option><option value="Growth"' + (p.package_tier === "Growth" ? " selected" : "") + '>Growth</option></select></div></div>' +
      '<div class="field"><label>Project description</label><textarea id="cp-description" rows="3" maxlength="1200">' + esc(p.description || '') + '</textarea></div>' +
      '<div class="field"><label>Live storefront URL</label><input id="cp-url" type="url" placeholder="https://" value="' + esc(p.project_url || '') + '"></div>' +
      '<div class="field"><label>Portfolio cover image URL (or upload)</label><input id="cp-image" type="url" placeholder="https://" value="' + esc(p.image_url || '') + '"><input type="file" id="cp-file" accept="image/jpeg,image/png,image/webp" style="margin-top:8px"></div>' +
      '<div class="field"><label>Business logo URL</label><input id="cp-logo" type="url" placeholder="https://" value="' + esc(p.business_logo_url || '') + '"></div>' +
      '<div class="two-col"><div class="field"><label>Desktop screenshot URL</label><input id="cp-desktop" type="url" placeholder="https://" value="' + esc(p.desktop_screenshot_url || '') + '"></div>' +
      '<div class="field"><label>Mobile screenshot URL</label><input id="cp-mobile" type="url" placeholder="https://" value="' + esc(p.mobile_screenshot_url || '') + '"></div></div>' +
      '<div class="field"><label><input type="checkbox" id="cp-permission"' + (p.permission_confirmed === true ? " checked" : "") + '> Client approved listing the business name and live storefront in Our Work.</label></div>' +
      '<div class="field"><label><input type="checkbox" id="cp-screenshots"' + (p.screenshots_permission === true ? " checked" : "") + '> Client approved use of storefront screenshots and preview images.</label></div>' +
      '<div class="field"><label><input type="checkbox" id="cp-brand"' + (p.brand_permission === true ? " checked" : "") + '> Client approved display of their business logo and brand identity.</label></div>' +
      '<div class="two-col"><div class="field"><label><input type="checkbox" id="cp-featured"' + (p.is_featured ? " checked" : "") + '> Featured project</label></div>' +
      '<div class="field"><label>Status</label><select id="cp-status"><option value="draft"' + (p.status !== "published" ? " selected" : "") + '>Draft</option><option value="published"' + (p.status === "published" ? " selected" : "") + '>Published</option></select></div></div>' +
      '<p class="hint">A project cannot be published until permission is confirmed. Exclude private customer and order information from screenshots.</p>' +
      '<div class="modal-actions"><button type="button" class="btn btn-ghost" id="cp-cancel">Cancel</button><button class="btn btn-primary">Save project</button></div></form>');
    $("#cp-cancel").addEventListener("click", closeModal);
    $("#cp-form").addEventListener("submit", async function(e) {
      e.preventDefault();
      var permission=$("#cp-permission").checked, status=$("#cp-status").value;
      if(status==="published"&&!permission){toast("Confirm the client's publication permission before publishing.");return;}
      try {
        var imageUrl=$("#cp-image").value.trim(), file=$("#cp-file").files[0];
        if(file) imageUrl=await uploadImage(file,"portfolio");
        var row={title:$("#cp-title").value.trim(),category:$("#cp-category").value.trim(),description:$("#cp-description").value.trim(),
          project_url:$("#cp-url").value.trim(),image_url:imageUrl,business_logo_url:$("#cp-logo").value.trim(),
          desktop_screenshot_url:$("#cp-desktop").value.trim(),mobile_screenshot_url:$("#cp-mobile").value.trim(),
          package_tier:$("#cp-tier").value||null,permission_confirmed:permission,
          screenshots_permission:$("#cp-screenshots").checked,brand_permission:$("#cp-brand").checked,is_demo:false,
          is_featured:$("#cp-featured").checked,status:status,sort_order:p.sort_order||0};
        if(p.id) row.id=p.id;
        var saved=await saveRow("portfolio_projects",row); await snapshotAfterChange("portfolio_projects",saved.id,saved,"Saved");
        closeModal(); await loadAll(); renderClientPortfolio(); toast("Client project saved.");
      } catch(err){toast("Error: "+err.message);}
    });
  }

  }

  /* ---------- Pricing ---------- */
  function renderPricing() {
    var el = $("#pricing-list");
    if (!cache.pricing.length) { el.innerHTML = '<div class="empty">No packages yet.</div>'; return; }
    el.innerHTML = cache.pricing.map(function (p, i) {
      return "<tr><td><strong>" + esc(p.name) + '</strong> — ' + esc(p.price) + '<br><span class="hint">' + esc(p.description || "") + "</span></td><td>" + statusBadge(p.status) + '</td><td><div class="row-actions"><button class="btn btn-ghost btn-sm" data-act="up" data-i="' + i + '">↑</button><button class="btn btn-ghost btn-sm" data-act="down" data-i="' + i + '">↓</button><button class="btn btn-outline btn-sm" data-act="edit" data-i="' + i + '">Edit</button><button class="btn btn-ghost btn-sm" data-act="status" data-i="' + i + '">Publish/Draft</button><button class="btn btn-danger btn-sm" data-act="del" data-i="' + i + '">Delete</button></div></td></tr>';
    }).join("");
    $$("button[data-act]", el).forEach(function (b) { b.addEventListener("click", async function () {
      var i = +b.getAttribute("data-i"), act = b.getAttribute("data-act"), p = cache.pricing[i];
      if (act === "up") return moveRow(cache.pricing, i, -1, "pricing_packages");
      if (act === "down") return moveRow(cache.pricing, i, 1, "pricing_packages");
      if (act === "edit") return pricingForm(p);
      if (act === "status") return toggleStatus(cache.pricing, i, "pricing_packages");
      if (act === "del") confirmDelete("Delete package “" + p.name + "”?", async function () { await deleteRow("pricing_packages", p.id); await loadAll(); renderPricing(); toast("Deleted."); });
    }); });
  }
  function pricingForm(p) {
    p = p || { name: "", price: "Custom quote", description: "", features: [], is_featured: false, status: "published", sort_order: (cache.pricing.length + 1) * 10 };
    var feats = Array.isArray(p.features) ? p.features.join("\n") : "";
    openModal(p.id ? "Edit package" : "Add package",
      '<form id="pr-form"><div class="field"><label>Package name *</label><input id="pr-name" required value="' + esc(p.name) + '"></div><div class="field"><label>Price (e.g. Custom quote, ₦150,000)</label><input id="pr-price" value="' + esc(p.price) + '"></div><div class="field"><label>Description</label><textarea id="pr-desc" rows="2">' + esc(p.description || "") + '</textarea></div><div class="field"><label>Inclusions (one per line)</label><textarea id="pr-feats" rows="5">' + esc(feats) + '</textarea></div><div class="two-col"><div class="field"><label><input type="checkbox" id="pr-feat"' + (p.is_featured ? " checked" : "") + '> Featured package</label></div><div class="field"><label>Status</label><select id="pr-status"><option value="published"' + (p.status === "published" ? " selected" : "") + '>Published</option><option value="draft"' + (p.status === "draft" ? " selected" : "") + '>Draft</option></select></div></div><div class="modal-actions"><button type="button" class="btn btn-ghost" id="pr-cancel">Cancel</button><button class="btn btn-primary">Save</button></div></form>');
    $("#pr-cancel").addEventListener("click", closeModal);
    $("#pr-form").addEventListener("submit", async function (e) {
      e.preventDefault();
      var row = { name: $("#pr-name").value.trim(), price: $("#pr-price").value.trim(), description: $("#pr-desc").value.trim(), features: $("#pr-feats").value.split("\n").map(function (x) { return x.trim(); }).filter(Boolean), is_featured: $("#pr-feat").checked, status: $("#pr-status").value, sort_order: p.sort_order || 0 };
      if (p.id) row.id = p.id;
      try { var saved = await saveRow("pricing_packages", row); await snapshotAfterChange("pricing_packages", saved.id, saved, "Saved"); closeModal(); await loadAll(); renderPricing(); toast("Package saved."); }
      catch (err) { toast("Error: " + err.message); }
    });
  }

  /* ---------- FAQs / Testimonials ---------- */
  function renderFaqs() {
    var el = $("#faqs-list");
    if (!cache.faqs.length) { el.innerHTML = '<div class="empty">No FAQs yet.</div>'; return; }
    el.innerHTML = cache.faqs.map(function (f, i) {
      return "<tr><td><strong>" + esc(f.question) + '</strong><br><span class="hint">' + esc((f.answer || "").slice(0, 100)) + "</span></td><td>" + statusBadge(f.status) + '</td><td><div class="row-actions"><button class="btn btn-ghost btn-sm" data-act="up" data-i="' + i + '">↑</button><button class="btn btn-ghost btn-sm" data-act="down" data-i="' + i + '">↓</button><button class="btn btn-outline btn-sm" data-act="edit" data-i="' + i + '">Edit</button><button class="btn btn-ghost btn-sm" data-act="status" data-i="' + i + '">Publish/Draft</button><button class="btn btn-danger btn-sm" data-act="del" data-i="' + i + '">Delete</button></div></td></tr>';
    }).join("");
    $$("button[data-act]", el).forEach(function (b) { b.addEventListener("click", async function () {
      var i = +b.getAttribute("data-i"), act = b.getAttribute("data-act"), f = cache.faqs[i];
      if (act === "up") return moveRow(cache.faqs, i, -1, "faqs");
      if (act === "down") return moveRow(cache.faqs, i, 1, "faqs");
      if (act === "edit") return faqForm(f);
      if (act === "status") return toggleStatus(cache.faqs, i, "faqs");
      if (act === "del") confirmDelete("Delete this FAQ?", async function () { await deleteRow("faqs", f.id); await loadAll(); renderFaqs(); toast("Deleted."); });
    }); });
  }
  function faqForm(f) {
    f = f || { question: "", answer: "", status: "published", sort_order: (cache.faqs.length + 1) * 10 };
    openModal(f.id ? "Edit FAQ" : "Add FAQ", '<form id="fq-form"><div class="field"><label>Question *</label><input id="fq-q" required value="' + esc(f.question) + '"></div><div class="field"><label>Answer</label><textarea id="fq-a" rows="4">' + esc(f.answer || "") + '</textarea></div><div class="field"><label>Status</label><select id="fq-s"><option value="published"' + (f.status === "published" ? " selected" : "") + '>Published</option><option value="draft"' + (f.status === "draft" ? " selected" : "") + '>Draft</option></select></div><div class="modal-actions"><button type="button" class="btn btn-ghost" id="fq-cancel">Cancel</button><button class="btn btn-primary">Save</button></div></form>');
    $("#fq-cancel").addEventListener("click", closeModal);
    $("#fq-form").addEventListener("submit", async function (e) {
      e.preventDefault();
      var row = { question: $("#fq-q").value.trim(), answer: $("#fq-a").value.trim(), status: $("#fq-s").value, sort_order: f.sort_order || 0 };
      if (f.id) row.id = f.id;
      try { var saved = await saveRow("faqs", row); await snapshotAfterChange("faqs", saved.id, saved, "Saved"); closeModal(); await loadAll(); renderFaqs(); toast("FAQ saved."); } catch (err) { toast("Error: " + err.message); }
    });
  }


  function renderTestimonials() {
    var el=$("#testimonials-list");
    if(!cache.testimonials.length){el.innerHTML='<tr><td colspan="3"><div class="empty">No testimonials yet. Add only genuine, permission-approved client feedback.</div></td></tr>';return;}
    el.innerHTML=cache.testimonials.map(function(t,i){
      var permission=t.permission_confirmed===true?'<span class="badge badge-published">Approved</span>':'<span class="badge badge-draft">Not approved</span>';
      var stars=t.rating?'<span class="tm-rating-summary" aria-label="'+Math.max(1,Math.min(5,Number(t.rating)))+' out of 5 stars">'+'★'.repeat(Math.max(1,Math.min(5,Number(t.rating))))+'</span>':'<span class="hint">Unrated</span>';
      return '<tr><td><strong>'+esc(t.name)+'</strong> — '+esc(t.business_name||t.role||'')+'<br><span class="hint">“'+esc((t.quote||'').slice(0,100))+'”</span><br>'+stars+'</td><td>'+permission+' '+statusBadge(t.status)+'</td><td><div class="row-actions"><button class="btn btn-ghost btn-sm" data-act="up" data-i="'+i+'">↑</button><button class="btn btn-ghost btn-sm" data-act="down" data-i="'+i+'">↓</button><button class="btn btn-outline btn-sm" data-act="edit" data-i="'+i+'">Edit</button><button class="btn btn-ghost btn-sm" data-act="status" data-i="'+i+'">Publish/Draft</button><button class="btn btn-danger btn-sm" data-act="del" data-i="'+i+'">Delete</button></div></td></tr>';
    }).join('');
    $$("button[data-act]",el).forEach(function(b){b.addEventListener("click",async function(){
      var i=+b.getAttribute("data-i"),act=b.getAttribute("data-act"),t=cache.testimonials[i];
      if(act==="up")return moveRow(cache.testimonials,i,-1,"testimonials");
      if(act==="down")return moveRow(cache.testimonials,i,1,"testimonials");
      if(act==="edit")return testimonialForm(t);
      if(act==="status"){if(t.permission_confirmed!==true){toast("Confirm the client's permission before publishing this review.");return;}return toggleStatus(cache.testimonials,i,"testimonials");}
      if(act==="del")confirmDelete("Delete this testimonial?",async function(){await deleteRow("testimonials",t.id);await loadAll();renderTestimonials();toast("Deleted.");});
    });});
  }
  function testimonialForm(t) {
    t=t||{name:"",role:"",business_name:"",quote:"",rating:null,avatar_url:"",project_url:"",permission_confirmed:false,status:"draft",sort_order:(cache.testimonials.length+1)*10};
    openModal(t.id?"Edit testimonial":"Add testimonial",
      '<form id="tm-form"><div class="two-col"><div class="field"><label>Client name *</label><input id="tm-name" required maxlength="120" value="'+esc(t.name)+'"></div><div class="field"><label>Business name</label><input id="tm-business" maxlength="160" value="'+esc(t.business_name||'')+'"></div></div>'+
      '<div class="field"><label>Role / description (optional)</label><input id="tm-role" maxlength="160" value="'+esc(t.role||'')+'"></div>'+
      '<div class="field"><label>Client’s exact feedback *</label><textarea id="tm-quote" rows="4" required maxlength="1800">'+esc(t.quote||'')+'</textarea></div>'+
      '<div class="two-col"><div class="field"><label>Client rating (optional)</label><input type="hidden" id="tm-rating" value="'+(t.rating||"")+'"><div class="tm-star-picker" id="tm-star-picker" role="group" aria-label="Client rating from 1 to 5">'+
      [1,2,3,4,5].map(function(n){return '<button type="button" class="tm-star'+(Number(t.rating)>=n?' is-active':'')+'" data-rating="'+n+'"  aria-label="'+n+' '+(n===1?'star':'stars')+'" aria-pressed="'+(Number(t.rating)===n?'true':'false')+'">★</button>';}).join("")+
      '</div><p class="hint">Select up to five stars, or leave unrated.</p></div><div class="field"><label>Status</label><select id="tm-s"><option value="draft"'+(t.status!=="published"?" selected":"")+'>Draft</option><option value="published"'+(t.status==="published"?" selected":"")+'>Published</option></select></div></div>'+
      '<div class="field"><label>Client photo (optional)</label><input id="tm-avatar-file" type="file" accept="image/jpeg,image/png,image/webp,image/avif,image/gif"><div class="tm-avatar-preview" id="tm-avatar-preview"'+(t.avatar_url?'':' hidden')+'><img src="'+esc(t.avatar_url||'')+'" alt="Client photo preview"><span class="hint">'+(t.avatar_url?'Current photo — choose another image to replace it.':'Selected photo preview')+'</span></div><p class="hint">Upload a JPG, PNG, WebP, AVIF or GIF image. Images are compressed to fit the 5 MB storage limit.</p></div>'+
      '<div class="field"><label>Related storefront URL (optional)</label><input id="tm-project-url" type="url" placeholder="https://" value="'+esc(t.project_url||'')+'"></div>'+
      '<div class="field"><label><input type="checkbox" id="tm-permission"'+(t.permission_confirmed===true?" checked":"")+'> Client has explicitly approved publication of this feedback and displayed identity/image.</label></div>'+
      '<p class="hint">Use the client’s actual words. Do not fabricate or strengthen an endorsement. Keep unpublished reviews private.</p>'+
      '<div class="modal-actions"><button type="button" class="btn btn-ghost" id="tm-cancel">Cancel</button><button class="btn btn-primary">Save</button></div></form>');
    $("#tm-cancel").addEventListener("click",closeModal);
    var avatarFile=$("#tm-avatar-file"),avatarPreview=$("#tm-avatar-preview");
    if(avatarFile)avatarFile.addEventListener("change",function(){
      var file=avatarFile.files&&avatarFile.files[0];
      if(!file)return;
      if(PREVIEW_TYPES.indexOf(file.type)===-1){toast("Choose a JPG, PNG, WebP, AVIF or GIF image.");avatarFile.value="";return;}
      var previewImage=avatarPreview.querySelector("img");
      previewImage.src=URL.createObjectURL(file);
      avatarPreview.hidden=false;
      avatarPreview.querySelector(".hint").textContent=file.size>5*1024*1024?"Selected — will be compressed to fit the 5 MB storage limit.":"Selected — upload will happen when you save.";
    });
    Array.prototype.forEach.call($("#tm-star-picker").querySelectorAll(".tm-star"),function(button){button.addEventListener("click",function(){var value=+button.getAttribute("data-rating");$("#tm-rating").value=String(value);Array.prototype.forEach.call($("#tm-star-picker").querySelectorAll(".tm-star"),function(star){var n=+star.getAttribute("data-rating");star.classList.toggle("is-active",n<=value);star.setAttribute("aria-pressed",n===value?"true":"false");});});});
    $("#tm-form").addEventListener("submit",async function(e){
      e.preventDefault();var permission=$("#tm-permission").checked,status=$("#tm-s").value;
      if(status==="published"&&!permission){toast("Confirm the client's publication permission before publishing.");return;}
      var ratingValue=$("#tm-rating").value;
      var rating=ratingValue?Number(ratingValue):null;
      if(rating!==null&&(!Number.isInteger(rating)||rating<1||rating>5)){toast("Choose a rating from one to five stars.");return;}
      var row={name:$("#tm-name").value.trim(),business_name:$("#tm-business").value.trim(),role:$("#tm-role").value.trim(),
        quote:$("#tm-quote").value.trim(),rating:rating,avatar_url:t.avatar_url||"",
        project_url:$("#tm-project-url").value.trim(),permission_confirmed:permission,status:status,sort_order:t.sort_order||0};
      if(t.id)row.id=t.id;
      try{
        var selectedAvatar=avatarFile&&avatarFile.files&&avatarFile.files[0];
        if(selectedAvatar){toast("Uploading client photo…");row.avatar_url=await uploadImage(selectedAvatar,"testimonials");}
        var saved=await saveRow("testimonials",row);await snapshotAfterChange("testimonials",saved.id,saved,"Saved");closeModal();await loadAll();renderTestimonials();toast("Testimonial saved.");
      }catch(err){toast("Error: "+err.message);}
    });
  }

  /* ---------- Navigation & Socials ---------- */
  function renderNavSocial() {
    var navEl = $("#nav-list");
    navEl.innerHTML = cache.nav.length ? cache.nav.map(function (n, i) {
      return "<tr><td><strong>" + esc(n.label) + '</strong> → ' + esc(n.url) + "</td><td>" + statusBadge(n.status) + '</td><td><div class="row-actions"><button class="btn btn-ghost btn-sm" data-act="up" data-i="' + i + '">↑</button><button class="btn btn-ghost btn-sm" data-act="down" data-i="' + i + '">↓</button><button class="btn btn-outline btn-sm" data-act="edit" data-i="' + i + '">Edit</button><button class="btn btn-ghost btn-sm" data-act="status" data-i="' + i + '">Publish/Draft</button><button class="btn btn-danger btn-sm" data-act="del" data-i="' + i + '">Delete</button></div></td></tr>';
    }).join("") : '<tr><td colspan="3">No navigation items.</td></tr>';
    $$("button[data-act]", navEl).forEach(function (b) { b.addEventListener("click", async function () {
      var i = +b.getAttribute("data-i"), act = b.getAttribute("data-act"), n = cache.nav[i];
      if (act === "up") return moveRow(cache.nav, i, -1, "nav_items");
      if (act === "down") return moveRow(cache.nav, i, 1, "nav_items");
      if (act === "edit") return navForm(n);
      if (act === "status") return toggleStatus(cache.nav, i, "nav_items");
      if (act === "del") confirmDelete("Delete nav item?", async function () { await deleteRow("nav_items", n.id); await loadAll(); renderNavSocial(); toast("Deleted."); });
    }); });
    var socEl = $("#social-list");
    socEl.innerHTML = cache.socials.length ? cache.socials.map(function (s, i) {
      var platform = String(s.platform || "").toLowerCase();
      var socialLabel = ({ linkedin: "LinkedIn", "facebook-page": "Facebook · Official Page", "facebook-profile": "Facebook · Personal Profile (Founder section)", tiktok: "TikTok", x: "X", whatsapp: "WhatsApp" })[platform] || s.platform;
      return "<tr><td><strong>" + esc(socialLabel) + '</strong> → ' + esc(s.url) + "</td><td>" + statusBadge(s.status) + '</td><td><div class="row-actions"><button class="btn btn-ghost btn-sm" data-act="up" data-i="' + i + '">↑</button><button class="btn btn-ghost btn-sm" data-act="down" data-i="' + i + '">↓</button><button class="btn btn-outline btn-sm" data-act="edit" data-i="' + i + '">Edit</button><button class="btn btn-ghost btn-sm" data-act="status" data-i="' + i + '">Publish/Draft</button><button class="btn btn-danger btn-sm" data-act="del" data-i="' + i + '">Delete</button></div></td></tr>';
    }).join("") : '<tr><td colspan="3">No social links.</td></tr>';
    $$("button[data-act]", socEl).forEach(function (b) { b.addEventListener("click", async function () {
      var i = +b.getAttribute("data-i"), act = b.getAttribute("data-act"), s = cache.socials[i];
      if (act === "up") return moveRow(cache.socials, i, -1, "social_links");
      if (act === "down") return moveRow(cache.socials, i, 1, "social_links");
      if (act === "edit") return socialForm(s);
      if (act === "status") return toggleStatus(cache.socials, i, "social_links");
      if (act === "del") confirmDelete("Delete social link?", async function () { await deleteRow("social_links", s.id); await loadAll(); renderNavSocial(); toast("Deleted."); });
    }); });
  }
  function navForm(n) {
    n = n || { label: "", url: "", status: "published", sort_order: (cache.nav.length + 1) * 10 };
    openModal(n.id ? "Edit nav item" : "Add nav item", '<form id="nv-form"><div class="field"><label>Label *</label><input id="nv-label" required value="' + esc(n.label) + '"></div><div class="field"><label>URL (e.g. #services or https://…)</label><input id="nv-url" required value="' + esc(n.url) + '"></div><div class="field"><label>Status</label><select id="nv-s"><option value="published"' + (n.status === "published" ? " selected" : "") + '>Published</option><option value="draft"' + (n.status === "draft" ? " selected" : "") + '>Draft</option></select></div><div class="modal-actions"><button type="button" class="btn btn-ghost" id="nv-cancel">Cancel</button><button class="btn btn-primary">Save</button></div></form>');
    $("#nv-cancel").addEventListener("click", closeModal);
    $("#nv-form").addEventListener("submit", async function (e) {
      e.preventDefault();
      var row = { label: $("#nv-label").value.trim(), url: $("#nv-url").value.trim(), status: $("#nv-s").value, sort_order: n.sort_order || 0 };
      if (n.id) row.id = n.id;
      try { var saved = await saveRow("nav_items", row); await snapshotAfterChange("nav_items", saved.id, saved, "Saved"); closeModal(); await loadAll(); renderNavSocial(); toast("Saved."); } catch (err) { toast("Error: " + err.message); }
    });
  }
  function socialForm(s) {
    s = s || { platform: "", url: "", status: "published", sort_order: (cache.socials.length + 1) * 10 };
    var rawPlatform = String(s.platform || "").trim();
    var platformKey = rawPlatform.toLowerCase().replace(/[_\\s]+/g, "-");
    if (platformKey === "twitter") platformKey = "x";
    if (platformKey === "facebook-page" || platformKey === "facebook-profile" || platformKey === "linkedin" || platformKey === "tiktok" || platformKey === "x") {
      // Keep the recognised platform key.
    } else if (platformKey === "facebook") {
      platformKey = "custom";
    } else if (!platformKey) {
      platformKey = "linkedin";
    } else {
      platformKey = "custom";
    }
    var customPlatform = platformKey === "custom" ? rawPlatform : "";
    openModal(s.id ? "Edit social link" : "Add social link", '<form id="sc-form"><div class="field"><label for="sc-p">Social profile *</label><select id="sc-p" required><option value="linkedin"' + (platformKey === "linkedin" ? " selected" : "") + '>LinkedIn profile</option><option value="facebook-page"' + (platformKey === "facebook-page" ? " selected" : "") + '>Facebook Page</option><option value="facebook-profile"' + (platformKey === "facebook-profile" ? " selected" : "") + '>Facebook personal profile · Founder section</option><option value="tiktok"' + (platformKey === "tiktok" ? " selected" : "") + '>TikTok</option><option value="x"' + (platformKey === "x" ? " selected" : "") + '>X</option><option value="custom"' + (platformKey === "custom" ? " selected" : "") + '>Other social link</option></select></div><div class="field" id="sc-custom-wrap"' + (platformKey === "custom" ? "" : ' hidden') + '><label for="sc-custom">Platform name *</label><input id="sc-custom" value="' + esc(customPlatform) + '" placeholder="Enter platform name"' + (platformKey === "custom" ? " required" : "") + '></div><div class="field"><label for="sc-u">Profile or page URL *</label><input id="sc-u" type="url" inputmode="url" autocomplete="url" required value="' + esc(s.url) + '" placeholder="https://…"><p class="hint">Use official Anaxx accounts here. Personal profiles belong under Settings → Founder &amp; About; existing Facebook personal-profile entries are automatically displayed in the founder section.</p></div><div class="field"><label for="sc-s">Status</label><select id="sc-s"><option value="published"' + (s.status === "published" ? " selected" : "") + '>Published</option><option value="draft"' + (s.status === "draft" ? " selected" : "") + '>Draft</option></select></div><div class="modal-actions"><button type="button" class="btn btn-ghost" id="sc-cancel">Cancel</button><button class="btn btn-primary">Save</button></div></form>');
    $("#sc-cancel").addEventListener("click", closeModal);
    $("#sc-p").addEventListener("change", function () {
      var custom = this.value === "custom";
      $("#sc-custom-wrap").hidden = !custom;
      $("#sc-custom").required = custom;
      if (custom) $("#sc-custom").focus();
    });
    $("#sc-form").addEventListener("submit", async function (e) {
      e.preventDefault();
      var selectedPlatform = $("#sc-p").value;
      var platform = selectedPlatform === "custom" ? $("#sc-custom").value.trim() : selectedPlatform;
      var url = $("#sc-u").value.trim();
      try {
        var parsedUrl = new URL(url);
        if (parsedUrl.protocol !== "https:" && parsedUrl.protocol !== "http:") throw new Error("Use a valid https:// or http:// profile URL.");
      } catch (urlError) {
        toast(urlError.message === "Use a valid https:// or http:// profile URL." ? urlError.message : "Enter a valid full profile URL beginning with https://.");
        return;
      }
      if (!platform) { toast("Enter a platform name."); return; }
      var row = { platform: platform, url: url, status: $("#sc-s").value, sort_order: s.sort_order || 0 };
      if (s.id) row.id = s.id;
      try { var saved = await saveRow("social_links", row); await snapshotAfterChange("social_links", saved.id, saved, "Saved"); closeModal(); await loadAll(); renderNavSocial(); toast("Saved."); } catch (err) { toast("Error: " + err.message); }
    });
  }

  /* ---------- Enquiries ---------- */
  function renderEnquiries() {
    var el = $("#enquiries-list");
    var filter = $("#enquiry-filter") ? $("#enquiry-filter").value : "all";
    var items = cache.enquiries.filter(function (e) { return filter === "all" || e.status === filter; });
    if (!items.length) { el.innerHTML = '<div class="empty">No enquiries in this view.</div>'; return; }
    el.innerHTML = items.map(function (e) {
      return "<tr><td><strong>" + esc(e.name) + '</strong><br><span class="hint">' + esc(e.email || "") + " " + esc(e.phone || "") + "</span></td><td>" + esc((e.message || "").slice(0, 80)) + '</td><td><span class="badge badge-' + esc(e.status) + '">' + esc(e.status) + '</span></td><td>' + esc(new Date(e.created_at).toLocaleString()) + '</td><td><div class="row-actions"><button class="btn btn-outline btn-sm" data-view="' + e.id + '">Open</button><button class="btn btn-danger btn-sm" data-del="' + e.id + '">Delete</button></div></td></tr>';
    }).join("");
    $$("button[data-view]", el).forEach(function (b) { b.addEventListener("click", function () { enquiryDetail(b.getAttribute("data-view")); }); });
    $$("button[data-del]", el).forEach(function (b) { b.addEventListener("click", function () {
      confirmDelete("Delete this enquiry permanently?", async function () { await deleteRow("enquiries", b.getAttribute("data-del")); await loadAll(); renderEnquiries(); toast("Enquiry deleted."); });
    }); });
  }
  function enquiryDetail(id) {
    var e = cache.enquiries.find(function (x) { return x.id === id; }); if (!e) return;
    openModal("Enquiry from " + e.name,
      "<p><strong>Name:</strong> " + esc(e.name) + "</p><p><strong>Email:</strong> " + esc(e.email || "—") + "</p><p><strong>Phone:</strong> " + esc(e.phone || "—") + "</p><p><strong>Business type:</strong> " + esc(e.business_type || "—") + "</p><p><strong>Received:</strong> " + esc(new Date(e.created_at).toLocaleString()) + "</p><div class='field'><label>Message</label><p style='background:var(--ivory);padding:14px;border-radius:10px'>" + esc(e.message || "") + "</p></div><div class='field'><label>Status</label><select id='en-status'><option value='new'" + (e.status === "new" ? " selected" : "") + ">New</option><option value='contacted'" + (e.status === "contacted" ? " selected" : "") + ">Contacted</option><option value='resolved'" + (e.status === "resolved" ? " selected" : "") + ">Resolved</option></select></div><div class='modal-actions'><button class='btn btn-ghost' id='en-close'>Close</button><button class='btn btn-primary' id='en-save'>Save status</button></div>");
    $("#en-close").addEventListener("click", closeModal);
    $("#en-save").addEventListener("click", async function () {
      var btn = $("#en-save");
      btn.disabled = true;
      try {
        var res = await db.from("enquiries").update({ status: $("#en-status").value }).eq("id", e.id).select("id");
        if (res.error) throw res.error;
        if (!res.data || !res.data.length) throw new Error("No enquiry was updated. It may have been removed or the database denied the operation.");
        closeModal(); await loadAll(); renderEnquiries(); toast("Status updated.");
      } catch (err) {
        toast("Couldn't update the enquiry: " + ((err && err.message) || err));
      } finally {
        btn.disabled = false;
      }
    });
  }

  /* ---------- Client intakes ----------
     Rows here come only from the /intake link you send personally on
     WhatsApp. This panel is read + status only: it never creates a store,
     a product, an account or a vendor row. If the table is missing the
     panel says so in plain words instead of showing a broken table. */
  var INTAKE_STATUSES = ["new", "contacted", "quoted", "approved", "won", "lost"];

  function intakeErrsAsMissing(err) {
    var code = (err && err.code) || "";
    var msg = (err && err.message) || "";
    return code === "42P01" || code === "PGRST205" ||
      /does not exist|Could not find the table|schema cache|permission denied/i.test(msg);
  }

  async function loadIntakes() {
    if (!db) {
      cache.intakes = []; cache.intakesMissing = true;
      cache.intakesMessage = "Supabase is not configured in this browser, so client intakes can't load.";
      return;
    }
    var res = await db.from("client_intakes").select("*").order("created_at", { ascending: false }).limit(200);
    if (res.error) {
      cache.intakes = [];
      cache.intakesMissing = true;
      cache.intakesMessage = intakeErrsAsMissing(res.error)
        ? "Client intakes aren't available yet - the client_intakes table doesn't exist in this database. Run database/migration_012_client_intakes.sql, then reload this page. Anyone opening the /intake link right now sees the same waiting message, and nothing they type is saved."
        : "Couldn't load client intakes: " + (res.error.message || "unknown error") + ". Nothing was changed.";
      return;
    }
    cache.intakes = res.data || [];
    cache.intakesMissing = false;
    cache.intakesMessage = "";
  }

  function intakeDate(v) {
    if (!v) return "-";
    try {
      return new Date(v).toLocaleString(undefined, { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
    } catch (e) { return String(v); }
  }

  function waHref(num) {
    var digits = String(num || "").replace(/[^\d]/g, "");
    return digits.length >= 7 ? "https://wa.me/" + digits : "";
  }

  function storeWhatsAppValue(inputSelector, errorSelector) {
    var input = $(inputSelector);
    var error = $(errorSelector);
    var raw = String(input.value || "").trim();
    var number = window.ANAXXWhatsApp.normaliseWhatsAppNumber(raw);
    if (raw && !number) {
      input.setAttribute("aria-invalid", "true");
      error.textContent = "Enter a valid phone number in local or international format.";
      var invalid = new Error(error.textContent);
      invalid.code = "INVALID_WHATSAPP";
      throw invalid;
    }
    input.removeAttribute("aria-invalid");
    error.textContent = "";
    return number;
  }

  function wireWhatsAppInput(inputSelector, errorSelector) {
    var input = $(inputSelector);
    var error = $(errorSelector);
    input.addEventListener("input", function () {
      input.removeAttribute("aria-invalid");
      error.textContent = "";
    });
  }

  function themeMarkerValue(theme) {
    var raw = theme;
    if (typeof raw === "string" && raw.trim().charAt(0) === "{") {
      try { raw = JSON.parse(raw); } catch (e) { return null; }
    }
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
    var marker = String(raw.template == null ? "" : raw.template).trim().toLowerCase();
    return marker || null;
  }

  function intakeStatusSelect(row) {
    return '<select class="intake-status" data-status-for="' + esc(row.id) + '" aria-label="Status for ' + esc(row.business_name) + '">' +
      INTAKE_STATUSES.map(function (s) {
        return '<option value="' + s + '"' + (row.status === s ? " selected" : "") + ">" + s.charAt(0).toUpperCase() + s.slice(1) + "</option>";
      }).join("") + "</select>";
  }

  function renderIntakes() {
    var el = $("#intakes-list");
    if (!el) return;
    var foot = $("#intake-foot");
    if (cache.intakesMissing) {
      el.innerHTML = '<div class="empty">' + esc(cache.intakesMessage || "Client intakes aren't available yet.") + "</div>";
      if (foot) foot.style.display = "none";
      return;
    }
    if (foot) foot.style.display = "";
    var filter = $("#intake-filter") ? $("#intake-filter").value : "all";
    var items = cache.intakes.filter(function (r) { return filter === "all" || r.status === filter; });
    if (!items.length) {
      el.innerHTML = '<div class="empty">' +
        (cache.intakes.length
          ? "No intake responses with that status."
          : "No intake responses yet. Copy the intake link above and send it to a business you're already talking to - their answers land here.") +
        "</div>";
      return;
    }
    el.innerHTML = items.map(function (r) {
      var wa = waHref(r.whatsapp);
      return "<tr>" +
        '<td><button type="button" class="intake-open" data-open="' + esc(r.id) + '">' + esc(r.business_name) + "</button>" +
        (r.city_state ? '<br><span class="hint">' + esc(r.city_state) + "</span>" : "") + "</td>" +
        "<td>" + esc(r.contact_name) +
        (wa ? '<br><a class="intake-wa" href="' + esc(wa) + '" target="_blank" rel="noopener" title="Chat on WhatsApp"><svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor" aria-hidden="true"><path d="M12 2a10 10 0 00-8.6 15.1L2 22l5-1.3A10 10 0 1012 2zm0 18.2a8.2 8.2 0 01-4.2-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1112 20.2zm4.6-6c-.2-.1-1.4-.7-1.6-.8-.2-.1-.4-.1-.5.1l-.7.9c-.1.1-.3.2-.5.1a6.7 6.7 0 01-3.3-2.9c-.1-.2 0-.4.1-.5l.6-.7c.1-.2.1-.3 0-.5l-.7-1.6c-.2-.4-.4-.4-.5-.4h-.5c-.2 0-.5.1-.7.4-.3.3-.9.9-.9 2.1s.9 2.5 1 2.6c.1.2 1.7 2.6 4.1 3.6 1.6.7 2.2.8 3 .6.5-.1 1.4-.6 1.6-1.2.2-.6.2-1 .1-1.1z"/></svg> ' + esc(r.whatsapp) + "</a>" : "") + "</td>" +
        "<td>" + esc(r.category || "-") + "</td>" +
        "<td>" + intakeStatusSelect(r) + "</td>" +
        '<td><span class="hint">' + esc(intakeDate(r.created_at)) + "</span></td>" +
        '<td><button type="button" class="row-del" data-del="' + esc(r.id) + '" title="Delete this row" aria-label="Delete intake from ' + esc(r.business_name) + '"><svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 7h16M9.5 7V5.2A1.2 1.2 0 0110.7 4h2.6a1.2 1.2 0 011.2 1.2V7M6.5 7l.8 12.1A1.9 1.9 0 009.2 21h5.6a1.9 1.9 0 001.9-1.9L17.5 7M10.5 11v6M13.5 11v6"/></svg></button></td>' +
        "</tr>";
    }).join("");

    $$("button[data-open]", el).forEach(function (b) {
      b.addEventListener("click", function () { intakeDetail(b.getAttribute("data-open")); });
    });
    $$("button[data-del]", el).forEach(function (b) {
      b.addEventListener("click", function () { deleteIntake(b.getAttribute("data-del"), b); });
    });
    $$("select[data-status-for]", el).forEach(function (sel) {
      sel.addEventListener("change", async function () {
        var prev = (cache.intakes.filter(function (x) { return x.id === sel.getAttribute("data-status-for"); })[0] || {}).status;
        sel.disabled = true;
        try {
          var intakePatch = { status: sel.value };
          if (sel.value === "approved") { intakePatch.onboarding_status = "awaiting_setup"; intakePatch.approved_at = new Date().toISOString(); }
          var res = await db.from("client_intakes").update(intakePatch).eq("id", sel.getAttribute("data-status-for")).select();
          if (res.error) throw res.error;
          if (!res.data || !res.data.length) throw new Error("no row updated");
          var row = cache.intakes.filter(function (x) { return x.id === sel.getAttribute("data-status-for"); })[0];
          if (row) row.status = sel.value;
          toast("Status set to " + sel.value + ".");
        } catch (err) {
          if (prev) sel.value = prev;
          toast("Couldn't change the status: " + (err.message || err));
        } finally {
          sel.disabled = false;
        }
      });
    });
  }

  function intakeDetail(id) {
    var r = cache.intakes.filter(function (x) { return x.id === id; })[0];
    if (!r) return;
    var wa = waHref(r.whatsapp);
    function line(label, value) {
      return "<p><strong>" + esc(label) + ":</strong> " + (value ? esc(value) : "-") + "</p>";
    }
    function block(label, value) {
      return "<div class='field'><label>" + esc(label) + "</label><p style='background:var(--ivory);padding:12px 14px;border-radius:10px;white-space:pre-wrap;margin:0'>" + (value ? esc(value) : "-") + "</p></div>";
    }
    var yn = function (v) { return v === true ? "Yes" : v === false ? "No" : "Not answered"; };
    openModal("Intake - " + r.business_name,
      line("Business", r.business_name) +
      line("Contact", r.contact_name) +
      "<p><strong>WhatsApp:</strong> " + (wa ? "<a href='" + esc(wa) + "' target='_blank' rel='noopener'>" + esc(r.whatsapp) + " (open chat)</a>" : esc(r.whatsapp || "-")) + "</p>" +
      line("Email", r.email) +
      line("City / state", r.city_state) +
      line("Received", intakeDate(r.created_at)) +
      "<hr style='border:none;border-top:1px solid var(--line);margin:16px 0'>" +
      line("Category", r.category) +
      block("What they sell", r.sells) +
      line("Selling channels", (r.channels && r.channels.length) ? r.channels.join(", ") : "-") +
      line("Rough product count", r.products_count) +
      "<hr style='border:none;border-top:1px solid var(--line);margin:16px 0'>" +
      block("What they want the storefront to do", r.needs) +
      line("Logo ready", yn(r.has_logo)) +
      line("Owns a domain", yn(r.has_domain) + (r.domain_name ? " - " + r.domain_name : "")) +
      line("Preferred plan", r.preferred_plan) +
      block("Anything else", r.notes) +
      "<hr style='border:none;border-top:1px solid var(--line);margin:16px 0'>" +
      "<p><strong>Optional permissions</strong></p>" +
      line("List business name and storefront in Our Work", yn(r.portfolio_permission)) +
      line("Use storefront screenshots / preview images", yn(r.screenshots_permission)) +
      line("Display business logo / brand identity", yn(r.brand_permission)) +
      line("Willing to provide honest feedback after testing", yn(r.feedback_willing)) +
      "<div class='field'><label>Status</label><select id='in-status'>" +
      INTAKE_STATUSES.map(function (s) { return "<option value='" + s + "'" + (r.status === s ? " selected" : "") + ">" + s.charAt(0).toUpperCase() + s.slice(1) + "</option>"; }).join("") +
      "</select></div>" +
      "<div class='modal-actions'><button class='btn btn-ghost' id='in-close'>Close</button><button class='btn btn-primary' id='in-save'>Save status</button></div>");
    $("#in-close").addEventListener("click", closeModal);
    $("#in-save").addEventListener("click", async function () {
      try {
        var v = $("#in-status").value;
        var intakePatch = { status: v };
        if (v === "approved") { intakePatch.onboarding_status = "awaiting_setup"; intakePatch.approved_at = new Date().toISOString(); }
        var res = await db.from("client_intakes").update(intakePatch).eq("id", r.id).select();
        if (res.error) throw res.error;
        if (!res.data || !res.data.length) throw new Error("no row updated");
        r.status = v;
        closeModal(); renderIntakes(); toast("Status updated.");
      } catch (err) {
        toast("Couldn't save the status: " + (err.message || err));
      }
    });
  }

  function intakeShareLink() {
    return location.origin + "/intake/";
  }
  var ONBOARDING_STATES = ["awaiting_setup","in_progress","awaiting_client","ready_for_review","live"];
  function onboardingLabel(value) {
    return String(value || "awaiting_setup").replace(/_/g," ").replace(/(^| )([a-z])/g,function(_,p,c){return p+c.toUpperCase();});
  }
  async function updateOnboardingState(row, value) {
    var res = await db.from("client_intakes").update({ onboarding_status: value }).eq("id",row.id).select("id,onboarding_status");
    if (res.error) throw res.error;
    if (!res.data || !res.data.length) throw new Error("No onboarding record was updated.");
    row.onboarding_status = value;
  }
  function renderOnboarding() {
    var el = $("#onboarding-list"); if (!el) return;
    if (cache.intakesMissing) {
      el.innerHTML = '<tr><td colspan="5"><div class="empty">' + esc(cache.intakesMessage || "Client onboarding is unavailable.") + "</div></td></tr>";
      return;
    }
    var rows = (cache.intakes || []).filter(function(r){return r.status === "approved" || (r.onboarding_status && r.onboarding_status !== "not_started");});
    if (!rows.length) {
      el.innerHTML = '<tr><td colspan="5"><div class="empty">No approved clients yet. Approve a submission in Client intakes and it will appear here.</div></td></tr>';
      return;
    }
    el.innerHTML = rows.map(function(r) {
      var state = r.onboarding_status || "awaiting_setup";
      var action = (r.store_id
        ? '<button type="button" class="btn btn-outline btn-sm" data-onboard-store="' + esc(r.store_id) + '">Open store</button>'
        : '<button type="button" class="btn btn-primary btn-sm" data-onboard-create="' + esc(r.id) + '">Prepare store</button>') +
        ' <button type="button" class="btn btn-ghost btn-sm" data-onboard-detail="' + esc(r.id) + '">View details</button>';
      return '<tr><td><strong>' + esc(r.business_name) + '</strong><br><span class="hint">' + esc(r.contact_name) + ' · ' + esc(r.email || r.whatsapp || "") + '</span></td>' +
        '<td>' + esc(r.preferred_plan || "Not specified") + '</td>' +
        '<td><select class="onboarding-status" data-onboard-status="' + esc(r.id) + '" aria-label="Onboarding status for ' + esc(r.business_name) + '">' +
        ONBOARDING_STATES.map(function(s){return '<option value="' + s + '"' + (state === s ? " selected" : "") + '>' + esc(onboardingLabel(s)) + '</option>';}).join("") +
        '</select></td><td><span class="hint">' + esc(intakeDate(r.created_at)) + '</span></td><td>' + action + '</td></tr>';
    }).join("");
    $$("button[data-onboard-create]",el).forEach(function(b){
      b.addEventListener("click",function(){
        var row=(cache.intakes||[]).filter(function(r){return r.id===b.getAttribute("data-onboard-create");})[0];
        if(row) createStoreForm(row);
      });
    });
    Array.prototype.forEach.call(el.querySelectorAll("button[data-onboard-detail]"),function(b){
      b.addEventListener("click",function(){intakeDetail(b.getAttribute("data-onboard-detail"));});
    });
    Array.prototype.forEach.call(el.querySelectorAll("button[data-onboard-store]"),function(b){
      b.addEventListener("click",function(){
        var store=(cache.stores||[]).filter(function(s){return s.id===b.getAttribute("data-onboard-store");})[0];
        if(store){storesState.activeId=store.id;switchView("store-detail");}
        else toast("The linked store could not be found. Refresh Stores and check the record.");
      });
    });
    $$("select[data-onboard-status]",el).forEach(function(sel){
      sel.addEventListener("change",async function(){
        var row=(cache.intakes||[]).filter(function(r){return r.id===sel.getAttribute("data-onboard-status");})[0];
        if(!row)return;
        var previous=row.onboarding_status||"awaiting_setup";sel.disabled=true;
        try{await updateOnboardingState(row,sel.value);toast("Onboarding status updated.");}
        catch(err){sel.value=previous;toast("Could not update onboarding: "+(err.message||err));}
        finally{sel.disabled=false;}
      });
    });
  }


  /* Delete one intake row. Admin-only (the delete policy is is_admin()),
     confirm first, and the row is only removed from the screen once the
     database has actually returned it as deleted. */
  async function deleteIntake(id, btn) {
    var row = cache.intakes.filter(function (x) { return x.id === id; })[0];
    if (!row) return;
    var ok = window.confirm("Delete the intake from \"" + row.business_name + "\"?\n\nThis removes it from the database for good. It cannot be undone.");
    if (!ok) return;
    if (btn) btn.disabled = true;
    try {
      var res = await db.from("client_intakes").delete().eq("id", id).select();
      if (res.error) throw res.error;
      if (!res.data || !res.data.length) throw new Error("nothing was deleted");
      cache.intakes = cache.intakes.filter(function (x) { return x.id !== id; });
      renderIntakes();
      toast("Intake deleted.");
    } catch (err) {
      if (btn) btn.disabled = false;
      toast("Couldn't delete it: " + (err.message || err));
    }
  }

  /* ---------- Vendor applications ----------
     Rows here come only from the public /apply page. Same rules as the
     intakes panel: read, relabel, delete. Approving an application never
     creates a store, a login, a product or a vendor row - that stays a
     manual job in Stores. If the table is missing (migration 015 not run)
     the panel says so in plain words instead of showing a broken table. */
  var APPLICATION_STATUSES = ["new", "contacted", "approved", "rejected"];

  async function loadApplications() {
    if (!db) {
      cache.applications = []; cache.applicationsMissing = true;
      cache.applicationsMessage = "Supabase is not configured in this browser, so applications can't load.";
      return;
    }
    var res = await db.from("vendor_applications").select("*").order("created_at", { ascending: false }).limit(200);
    if (res.error) {
      cache.applications = [];
      cache.applicationsMissing = true;
      cache.applicationsMessage = intakeErrsAsMissing(res.error)
        ? "Applications aren't available yet - the vendor_applications table doesn't exist in this database. Run database/migration_015_vendor_applications.sql, then reload this page. Anyone opening /apply right now sees the same waiting message, and nothing they type is saved."
        : "Couldn't load applications: " + (res.error.message || "unknown error") + ". Nothing was changed.";
      return;
    }
    cache.applications = res.data || [];
    cache.applicationsMissing = false;
    cache.applicationsMessage = "";
  }

  function applicationStatusSelect(row) {
    return '<select class="intake-status" data-app-status="' + esc(row.id) + '" aria-label="Status for ' + esc(row.business_name) + '">' +
      APPLICATION_STATUSES.map(function (s) {
        return '<option value="' + s + '"' + (row.status === s ? " selected" : "") + ">" + s.charAt(0).toUpperCase() + s.slice(1) + "</option>";
      }).join("") + "</select>";
  }

  function renderApplications() {
    var el = $("#applications-list");
    if (!el) return;
    var foot = $("#application-foot");
    if (cache.applicationsMissing) {
      el.innerHTML = '<div class="empty">' + esc(cache.applicationsMessage || "Applications aren't available yet.") + "</div>";
      if (foot) foot.style.display = "none";
      return;
    }
    if (foot) foot.style.display = "";
    var filter = $("#application-filter") ? $("#application-filter").value : "all";
    var items = cache.applications.filter(function (r) { return filter === "all" || r.status === filter; });
    if (!items.length) {
      el.innerHTML = '<div class="empty">' +
        (cache.applications.length
          ? "No applications with that status."
          : "No applications yet. The /apply page is live on the site - anyone who wants to sell with Anaxx fills it there and lands here.") +
        "</div>";
      return;
    }
    el.innerHTML = items.map(function (r) {
      var wa = waHref(r.whatsapp);
      return "<tr>" +
        '<td><button type="button" class="intake-open" data-app-open="' + esc(r.id) + '">' + esc(r.business_name) + "</button>" +
        (r.category ? '<br><span class="hint">' + esc(r.category) + "</span>" : "") + "</td>" +
        "<td>" + esc(r.contact_name) +
        (wa ? '<br><a class="intake-wa" href="' + esc(wa) + '" target="_blank" rel="noopener" title="Chat on WhatsApp"><svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor" aria-hidden="true"><path d="M12 2a10 10 0 00-8.6 15.1L2 22l5-1.3A10 10 0 1012 2zm0 18.2a8.2 8.2 0 01-4.2-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1112 20.2zm4.6-6c-.2-.1-1.4-.7-1.6-.8-.2-.1-.4-.1-.5.1l-.7.9c-.1.1-.3.2-.5.1a6.7 6.7 0 01-3.3-2.9c-.1-.2 0-.4.1-.5l.6-.7c.1-.2.1-.3 0-.5l-.7-1.6c-.2-.4-.4-.4-.5-.4h-.5c-.2 0-.5.1-.7.4-.3.3-.9.9-.9 2.1s.9 2.5 1 2.6c.1.2 1.7 2.6 4.1 3.6 1.6.7 2.2.8 3 .6.5-.1 1.4-.6 1.6-1.2.2-.6.2-1 .1-1.1z"/></svg> ' + esc(r.whatsapp) + "</a>" : "") + "</td>" +
        "<td>" + esc(r.preferred_plan || "-") + "</td>" +
        "<td>" + applicationStatusSelect(r) + "</td>" +
        '<td><span class="hint">' + esc(intakeDate(r.created_at)) + "</span></td>" +
        '<td><button type="button" class="row-del" data-app-del="' + esc(r.id) + '" title="Delete this application" aria-label="Delete application from ' + esc(r.business_name) + '"><svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 7h16M9.5 7V5.2A1.2 1.2 0 0110.7 4h2.6a1.2 1.2 0 011.2 1.2V7M6.5 7l.8 12.1A1.9 1.9 0 009.2 21h5.6a1.9 1.9 0 001.9-1.9L17.5 7M10.5 11v6M13.5 11v6"/></svg></button></td>' +
        "</tr>";
    }).join("");

    $$("button[data-app-open]", el).forEach(function (b) {
      b.addEventListener("click", function () { applicationDetail(b.getAttribute("data-app-open")); });
    });
    $$("button[data-app-del]", el).forEach(function (b) {
      b.addEventListener("click", function () { deleteApplication(b.getAttribute("data-app-del"), b); });
    });
    $$("select[data-app-status]", el).forEach(function (sel) {
      sel.addEventListener("change", async function () {
        var id = sel.getAttribute("data-app-status");
        var row = cache.applications.filter(function (x) { return x.id === id; })[0] || {};
        var prev = row.status;
        sel.disabled = true;
        try {
          var res = await db.from("vendor_applications").update({ status: sel.value }).eq("id", id).select();
          if (res.error) throw res.error;
          if (!res.data || !res.data.length) throw new Error("no row updated");
          row.status = sel.value;
          toast("Status set to " + sel.value + ".");
        } catch (err) {
          if (prev) sel.value = prev;
          toast("Couldn't change the status: " + (err.message || err));
        } finally {
          sel.disabled = false;
        }
      });
    });
  }

  function applicationDetail(id) {
    var r = cache.applications.filter(function (x) { return x.id === id; })[0];
    if (!r) return;
    var wa = waHref(r.whatsapp);
    function line(label, value) {
      return "<p><strong>" + esc(label) + ":</strong> " + (value ? esc(value) : "-") + "</p>";
    }
    function block(label, value) {
      return "<div class='field'><label>" + esc(label) + "</label><p style='background:var(--ivory);padding:12px 14px;border-radius:10px;white-space:pre-wrap;margin:0'>" + (value ? esc(value) : "-") + "</p></div>";
    }
    function link(label, url) {
      if (!url) return line(label, "");
      var href = /^https?:\/\//i.test(url) ? url : "https://" + url.replace(/^\/+/, "");
      return "<p><strong>" + esc(label) + ":</strong> <a href='" + esc(href) + "' target='_blank' rel='noopener'>" + esc(url) + "</a></p>";
    }
    openModal("Application - " + r.business_name,
      line("Business", r.business_name) +
      line("Contact", r.contact_name) +
      "<p><strong>WhatsApp:</strong> " + (wa ? "<a href='" + esc(wa) + "' target='_blank' rel='noopener'>" + esc(r.whatsapp) + " (open chat)</a>" : esc(r.whatsapp || "-")) + "</p>" +
      line("Email", r.email) +
      line("Category", r.category) +
      line("Preferred plan", r.preferred_plan) +
      line("Received", intakeDate(r.created_at)) +
      line("Source", r.source) +
      "<hr style='border:none;border-top:1px solid var(--line);margin:16px 0'>" +
      block("What they sell", r.description) +
      link("Instagram", r.instagram_url) +
      link("TikTok", r.tiktok_url) +
      link("Facebook", r.facebook_url) +
      link("Other link", r.other_link) +
      "<div class='field'><label>Status</label><select id='app-status'>" +
      APPLICATION_STATUSES.map(function (s) { return "<option value='" + s + "'" + (r.status === s ? " selected" : "") + ">" + s.charAt(0).toUpperCase() + s.slice(1) + "</option>"; }).join("") +
      "</select></div>" +
      "<div class='modal-actions'><button class='btn btn-ghost' id='app-close'>Close</button><button class='btn btn-primary' id='app-save'>Save status</button></div>");
    $("#app-close").addEventListener("click", closeModal);
    $("#app-save").addEventListener("click", async function () {
      try {
        var v = $("#app-status").value;
        var res = await db.from("vendor_applications").update({ status: v }).eq("id", r.id).select();
        if (res.error) throw res.error;
        if (!res.data || !res.data.length) throw new Error("no row updated");
        r.status = v;
        closeModal(); renderApplications(); toast("Status updated.");
      } catch (err) {
        toast("Couldn't save the status: " + (err.message || err));
      }
    });
  }

  async function deleteApplication(id, btn) {
    var row = cache.applications.filter(function (x) { return x.id === id; })[0];
    if (!row) return;
    var ok = window.confirm("Delete the application from \"" + row.business_name + "\"?\n\nThis removes it from the database for good. It cannot be undone.");
    if (!ok) return;
    if (btn) btn.disabled = true;
    try {
      var res = await db.from("vendor_applications").delete().eq("id", id).select();
      if (res.error) throw res.error;
      if (!res.data || !res.data.length) throw new Error("nothing was deleted");
      cache.applications = cache.applications.filter(function (x) { return x.id !== id; });
      renderApplications();
      toast("Application deleted.");
    } catch (err) {
      if (btn) btn.disabled = false;
      toast("Couldn't delete it: " + (err.message || err));
    }
  }

  function applyShareLink() {
    return location.origin + "/apply/";
  }


  /* ---------- Client project support register (admin only) ---------- */
  function ensureClientSupportRealtime() {
    if (!db || clientSupportRealtimeChannel) return;
    clientSupportRealtimeChannel = db.channel("admin-client-support-inbox")
      .on("postgres_changes", { event: "*", schema: "public", table: "client_project_support_messages" }, function(payload) {
        loadClientSupportTickets().then(renderClientSupportTickets);
        var ticketId = payload && payload.new && payload.new.ticket_id;
        if (ticketId && ticketId === activeClientSupportId) refreshClientSupportHistory(ticketId);
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "client_project_support_tickets" }, function() {
        loadClientSupportTickets().then(function(){renderClientSupportTickets();refreshAdminAttentionCount();});
      })
      .subscribe();
  }
  async function refreshClientSupportHistory(id) {
    var target = $("#client-support-history"); if (!target || !id) return;
    var res = await db.from("client_project_support_messages").select("*").eq("ticket_id", id).order("created_at", { ascending: true });
    if (res.error || !$("#client-support-history")) return;
    $("#client-support-history").innerHTML = (res.data || []).map(function(m) {
      var internal = !!m.is_internal;
      var author = internal ? "Private Anaxx note" : (m.author_role === "client" ? "Client" : "Anaxx Commerce · reply");
      return '<div class="care-message ' + (internal ? 'care-message-internal' : '') + '"><strong>' + esc(author) + '</strong><p>' + esc(m.message) + '</p><span class="hint">' + esc(intakeDate(m.created_at)) + '</span></div>';
    }).join("");
  }
  async function loadClientSupportTickets() {
    try {
      var r = await db.from("client_project_support_tickets").select("*").order("updated_at", { ascending: false }).limit(300);
      if (r.error) throw r.error;
      cache.clientSupportTickets = r.data || [];
      cache.clientSupportTicketsError = "";
    } catch (err) {
      cache.clientSupportTickets = [];
      cache.clientSupportTicketsError = err.message || "The client support inbox could not be loaded.";
    }
  }
  function renderClientSupportTickets() {
    var el = $("#client-support-list"); if (!el) return;
    if (cache.clientSupportTicketsError) {
      el.innerHTML = '<tr><td colspan="6"><div class="empty">Could not load client support: ' + esc(cache.clientSupportTicketsError) + '</div></td></tr>';
      return;
    }
    var filter = $("#client-support-filter").value;
    var priority = $("#client-support-priority-filter") ? $("#client-support-priority-filter").value : "all";
    var rows = cache.clientSupportTickets.filter(function(t) { return (filter === "all" || t.status === filter) && (priority === "all" || t.priority === priority); });
    if (!rows.length) { el.innerHTML = '<tr><td colspan="6"><div class="empty">No client project support records in this view.</div></td></tr>'; return; }
    el.innerHTML = rows.map(function(t) {
      return '<tr><td><strong>' + esc(t.reference) + '</strong><br>' + esc(t.client_name) + '<br><span class="hint">' + esc(t.business_name || "") + '</span></td><td><strong>' + esc(t.subject) + '</strong><br><span class="hint">' + esc(t.category.replace(/_/g, " ")) + '</span></td><td>' + esc(t.priority) + '</td><td>' + esc(t.status.replace(/_/g, " ")) + '</td><td>' + esc(intakeDate(t.updated_at)) + '</td><td><button type="button" class="btn btn-outline btn-sm" data-client-support-open="' + esc(t.id) + '">Open</button></td></tr>';
    }).join("");
    $$("button[data-client-support-open]", el).forEach(function(b) { b.addEventListener("click", function() { openClientSupportTicket(b.getAttribute("data-client-support-open")); }); });
  }
  function clientSupportForm() {
    openModal("Log client project support",
      '<form id="client-support-form"><div class="two-col"><div class="field"><label>Client full name *</label><input id="cs-name" required maxlength="160"></div><div class="field"><label>Business</label><input id="cs-business" maxlength="180"></div></div>' +
      '<div class="two-col"><div class="field"><label>Project email (required for portal access)</label><input id="cs-email" type="email" required maxlength="254"></div><div class="field"><label>WhatsApp</label><input id="cs-wa" maxlength="40"></div></div>' +
      '<div class="field"><label>Project reference / store</label><input id="cs-project" maxlength="180"></div>' +
      '<div class="two-col"><div class="field"><label>Category</label><select id="cs-category"><option value="complaint">Complaint</option><option value="technical">Technical issue</option><option value="assistance">Assistance</option><option value="change_request">Change request</option><option value="question">Question</option><option value="billing">Billing</option></select></div><div class="field"><label>Priority</label><select id="cs-priority"><option>low</option><option selected>normal</option><option>high</option><option>urgent</option></select></div></div>' +
      '<div class="field"><label>Subject *</label><input id="cs-subject" required minlength="4" maxlength="180"></div><div class="field"><label>Request / issue details *</label><textarea id="cs-description" rows="4" required minlength="10" maxlength="8000"></textarea></div>' +
      '<div class="modal-actions"><button type="button" class="btn btn-ghost" id="cs-cancel">Cancel</button><button type="submit" class="btn btn-primary">Save record</button></div></form>');
    $("#cs-cancel").onclick = closeModal;
    $("#client-support-form").addEventListener("submit", async function(e) {
      e.preventDefault(); var btn = this.querySelector(".btn-primary"); btn.disabled = true;
      var row = { client_name: $("#cs-name").value.trim(), business_name: $("#cs-business").value.trim(), contact_email: $("#cs-email").value.trim(), whatsapp_number: $("#cs-wa").value.trim(), project_reference: $("#cs-project").value.trim(), category: $("#cs-category").value, priority: $("#cs-priority").value, subject: $("#cs-subject").value.trim(), description: $("#cs-description").value.trim() };
      try { var r = await db.from("client_project_support_tickets").insert(row).select().single(); if (r.error) throw r.error; closeModal(); await loadClientSupportTickets(); renderClientSupportTickets(); toast("Client support record " + r.data.reference + " saved."); }
      catch(err) { toast("Could not save record: " + ((err && err.message) || "unknown error")); btn.disabled = false; }
    });
  }
  async function openClientSupportTicket(id) {
    activeClientSupportId = id;
    var t = cache.clientSupportTickets.filter(function(x) { return x.id === id; })[0]; if (!t) return;
    var res = await db.from("client_project_support_messages").select("*").eq("ticket_id", id).order("created_at", { ascending: true });
    if (res.error) return toast("Could not load client support history: " + res.error.message);
    var wa = supportWhatsAppHref(t.whatsapp_number);
    var history = (res.data || []).map(function(m) {
      var internal = !!m.is_internal;
      var author = internal ? "Private Anaxx note" : (m.author_role === "client" ? "Client" : "Anaxx Commerce · reply");
      return '<div class="care-message ' + (internal ? 'care-message-internal' : '') + '"><strong>' + esc(author) + '</strong><p>' + esc(m.message) + '</p><span class="hint">' + esc(intakeDate(m.created_at)) + '</span></div>';
    }).join("");
    openModal("Client support · " + t.reference,
      '<p><strong>Client:</strong> ' + esc(t.client_name) + ' · ' + esc(t.business_name || "") + '</p>' +
      '<p><strong>Email:</strong> ' + (t.contact_email ? '<a href="mailto:' + esc(t.contact_email) + '">' + esc(t.contact_email) + '</a>' : "—") + ' · <strong>WhatsApp:</strong> ' + (wa ? '<a href="' + esc(wa) + '" target="_blank" rel="noopener">' + esc(t.whatsapp_number) + '</a>' : esc(t.whatsapp_number || "—")) + '</p>' +
      '<p><strong>Project:</strong> ' + esc(t.project_reference || "—") + '</p><div class="care-thread"><h4>' + esc(t.subject) + '</h4><div class="care-message"><strong>Original request</strong><p>' + esc(t.description) + '</p><span class="hint">' + esc(intakeDate(t.created_at)) + '</span></div><div id="client-support-history">' + history + '</div></div>' +
      '<form id="client-support-update"><div class="two-col"><div class="field"><label>Priority</label><select id="cs-edit-priority">' + ["low","normal","high","urgent"].map(function(v) { return '<option value="' + v + '"' + (t.priority === v ? " selected" : "") + '>' + v + '</option>'; }).join("") + '</select></div>' +
      '<div class="field"><label>Status</label><select id="cs-edit-status">' + ["open","in_progress","waiting_client","resolved","closed"].map(function(v) { return '<option value="' + v + '"' + (t.status === v ? " selected" : "") + '>' + v.replace(/_/g, " ") + '</option>'; }).join("") + '</select></div></div>' +
      '<div class="field"><label>Reply to client</label><textarea id="cs-reply" rows="3" maxlength="8000" placeholder="Write a reply the client can see…"></textarea></div>' +
      '<div class="field"><label class="check-label"><input id="cs-internal" type="checkbox"> Save this as a private internal note (the client will not see it)</label></div>' +
      '<div class="modal-actions"><button type="button" class="btn btn-ghost" id="cs-detail-close">Close</button><button type="submit" class="btn btn-primary">Save update</button></div></form>');
    $("#cs-detail-close").onclick = closeModal;
    $("#client-support-update").addEventListener("submit", async function(e) {
      e.preventDefault(); var btn = this.querySelector(".btn-primary"); btn.disabled = true;
      try {
        var up = await db.from("client_project_support_tickets").update({ status: $("#cs-edit-status").value, priority: $("#cs-edit-priority").value, updated_at: new Date().toISOString() }).eq("id", id).select("id");
        if (up.error || !up.data || !up.data.length) throw up.error || new Error("No update saved.");
        var message = $("#cs-reply").value.trim();
        if (message) {
          var internal = $("#cs-internal").checked;
          var ins = await db.from("client_project_support_messages").insert({ ticket_id: id, author_id: user.id, author_role: "admin", is_internal: internal, message: message });
          if (ins.error) throw ins.error;
        }
        var wasInternal = message && $("#cs-internal").checked;
        closeModal(); await loadClientSupportTickets(); renderClientSupportTickets(); refreshAdminAttentionCount();
        toast(message ? (wasInternal ? "Support status and private note saved." : "Reply sent to the client.") : "Support status updated.");
      } catch(err) { toast("Could not update record: " + ((err && err.message) || "unknown error")); btn.disabled = false; }
    });
  }

  /* ---------- Internal pack documents ----------
     These used to be static pages at /pack/internal/. A static site cannot
     gate a path by session, so the pages were removed from the build and the
     text now lives only in public.pack_internal, which has RLS on and a
     single admin-only policy. This panel is read-only: it renders whatever
     the database returns and nothing is hard-coded here, so no internal text
     ever ships inside a public JS file. If the table is missing (or the
     signed-in user is somehow not an admin) the panel says so in plain words
     instead of showing a broken screen. */
  function internalErrsAsMissing(err) {
    var code = (err && err.code) || "";
    var msg = (err && err.message) || "";
    return code === "42P01" || code === "PGRST205" ||
      /does not exist|Could not find the table|schema cache|permission denied/i.test(msg);
  }

  async function loadInternalDocs() {
    if (!db) {
      cache.internalDocs = [];
      cache.internalMissing = true;
      cache.internalMessage = "Supabase is not configured in this browser, so the internal documents can't load.";
      return;
    }
    var res = await db.from("pack_internal").select("slug,title,body,updated_at").order("title", { ascending: true });
    if (res.error) {
      cache.internalDocs = [];
      cache.internalMissing = true;
      cache.internalMessage = internalErrsAsMissing(res.error)
        ? "Internal documents aren't available yet - the pack_internal table isn't readable from this account. If you are signed in as an admin and still see this, the table is missing or empty: run database/migration_013_pack_internal.sql in Supabase, then press Reload. Nothing on the public site depends on this."
        : "Couldn't load the internal documents: " + (res.error.message || "unknown error") + ". Nothing was changed.";
      return;
    }
    cache.internalDocs = res.data || [];
    cache.internalMissing = false;
    cache.internalMessage = "";
  }

  function docSectionBlock(sec) {
    if (!sec) return "";
    var out = '<div class="doc-sec">';
    if (sec.legend) out += "<h4>" + esc(sec.legend) + "</h4>";
    if (sec.items && sec.items.length) {
      out += '<ul class="doc-list">' + sec.items.map(function (t) {
        return "<li>" + esc(typeof t === "string" ? t : (t.text || t.label || "")) + "</li>";
      }).join("") + "</ul>";
    }
    if (sec.fields && sec.fields.length) {
      out += '<div class="doc-fields">' + sec.fields.map(function (f) {
        var opts = (f.options && f.options.length) ? '<span class="doc-opts">' + f.options.map(esc).join(" · ") + "</span>" : "";
        return '<div class="doc-field"><span class="doc-label">' + esc(f.label || "") + "</span>" +
          (f.type ? '<span class="doc-type">' + esc(f.type) + "</span>" : "") + opts + "</div>";
      }).join("") + "</div>";
    }
    return out + "</div>";
  }

  function docCard(row, index) {
    var b = row.body || {};
    if (typeof b === "string") { try { b = JSON.parse(b); } catch (e) { b = {}; } }
    var out = '<details class="doc-card"' + (index === 0 ? " open" : "") + ">";
    out += "<summary><span class=\"doc-chev\" aria-hidden=\"true\">›</span><span class=\"doc-t\">" + esc(row.title || b.title || row.slug) + "</span></summary>";
    out += '<div class="doc-body">';
    if (b.form_no) out += '<p class="doc-meta">Form ' + esc(String(b.form_no)) + "</p>";
    if (b.purpose) out += '<p class="doc-purpose">' + esc(b.purpose) + "</p>";
    if (b.summary) out += '<p class="doc-sum">' + esc(b.summary) + "</p>";
    (b.sections || []).forEach(function (sec) { out += docSectionBlock(sec); });
    if (b.items && b.items.length) {
      var tag = b.numbered ? "ol" : "ul";
      out += '<div class="doc-sec"><' + tag + ' class="doc-list">' + b.items.map(function (t) {
        return "<li>" + esc(typeof t === "string" ? t : (t.text || t.label || "")) + "</li>";
      }).join("") + "</" + tag + "></div>";
    }
    if (b.closing) out += '<p class="doc-close">' + esc(b.closing) + "</p>";
    if (row.updated_at) out += '<p class="doc-meta">Updated ' + esc(new Date(row.updated_at).toLocaleString()) + "</p>";
    return out + "</div></details>";
  }

  function renderInternalDocs() {
    var el = $("#internal-list");
    if (!el) return;
    if (cache.internalMissing) {
      el.innerHTML = '<div class="empty">' + esc(cache.internalMessage || "Internal documents aren't available yet.") + "</div>";
      return;
    }
    if (!cache.internalDocs.length) {
      el.innerHTML = '<div class="empty">No internal documents in the database yet. The table exists but is empty. Nothing on the public site depends on this.</div>';
      return;
    }
    el.innerHTML = cache.internalDocs.map(docCard).join("");
  }

  /* ---------- Settings ---------- */
  /* ---------- Founder photo preview ----------
     Shows the photo the live site will use: the uploaded file when one is
     stored, otherwise the bundled assets/founder.jpg, so the owner can see
     exactly what the circular portrait gets. */
  function renderFounderPreview(url) {
    var img = $("#founder-preview-img"), note = $("#founder-preview-note");
    var src = url || "../assets/founder.jpg";
    if (img) img.src = src;
    if (note) note.textContent = url ? "Current photo (uploaded to storage)." : "Current photo: the bundled headshot. Upload to replace it.";
  }
  /* ---------- Public website themes ---------- */
  var PUBLIC_SITE_THEMES = [
    { id: "legacy-presets", name: "Existing colour presets", description: "Apply the selected Site Settings palette across the public website and admin console: Forest & Cream, Classic Ivory & Bronze, Navy & Gold, or Plum & Blush." },
    { id: "copper-gold", name: "Copper Gold", description: "The Anaxx signature palette: warm ivory, deep charcoal, copper and champagne, shared across the website and admin console." },
    { id: "off-white-deep-night", name: "Off-White / Deep Night", description: "A cool off-white light mode paired with a deep charcoal dark mode, shared across the website and admin console." }
  ];
  function renderThemes() {
    var host = $("#public-theme-options");
    if (!host) return;
    var active = ["legacy-presets","off-white-deep-night"].indexOf(cache.settings.public_site_theme) >= 0 ? cache.settings.public_site_theme : "copper-gold";
    var current = $("#public-theme-current");
    var activeName = active === "legacy-presets" ? "Existing colour presets" : active === "copper-gold" ? "Copper Gold" : "Off-White / Deep Night";
    if (current) current.textContent = "Active: " + activeName;
    host.innerHTML = PUBLIC_SITE_THEMES.map(function (theme) {
      var isActive = active === theme.id;
      var cls = theme.id === "off-white-deep-night" ? "theme-preview-night" : "theme-preview-copper";
      return '<article class="public-theme-card' + (isActive ? ' is-active' : '') + '">' +
        '<div class="theme-preview ' + cls + '" aria-hidden="true"><div class="tp-top"><i></i><i></i><i></i></div><div class="tp-copy"><b></b><span></span><span></span><em></em></div><div class="tp-bottom"><i></i><i></i><i></i></div></div>' +
        '<div class="theme-card-copy"><div><h3>' + esc(theme.name) + '</h3><p>' + esc(theme.description) + '</p></div><span class="theme-status">' + (isActive ? 'Active' : 'Available') + '</span></div>' +
        '<div class="theme-card-modes"><span>Light mode</span><span>Dark mode</span></div>' +
        '<button type="button" class="btn ' + (isActive ? 'btn-outline' : 'btn-primary') + ' btn-block" data-theme-choice="' + esc(theme.id) + '"' + (isActive ? ' disabled aria-pressed="true"' : ' aria-pressed="false"') + '>' + (isActive ? 'Currently active' : 'Set as active theme') + '</button></article>';
    }).join("");
    Array.prototype.forEach.call(host.querySelectorAll("[data-theme-choice]"), function (button) {
      button.addEventListener("click", function () { savePublicSiteTheme(button.getAttribute("data-theme-choice")); });
    });
  }
  async function savePublicSiteTheme(themeId) {
    if (!PUBLIC_SITE_THEMES.some(function (x) { return x.id === themeId; })) return;
    if (!db) { toast("Not connected. Reload the admin console and try again."); return; }
    var buttons = $$("#public-theme-options [data-theme-choice]");
    buttons.forEach(function (b) { b.disabled = true; });
    try {
      var result = await db.from("site_settings").upsert({ key: "public_site_theme", value: themeId }, { onConflict: "key" });
      if (result.error) throw result.error;
      cache.settings.public_site_theme = themeId;
      applyAdminSiteTheme();
      renderThemes();
      toast("Website and admin console theme updated.");
    } catch (error) {
      buttons.forEach(function (b) { b.disabled = false; });
      toast("Theme was not saved: " + ((error && error.message) || "unknown error"));
    }
  }

  function renderSettings() {
    var s = cache.settings;
    $("#set-business").value = s.business_name || "";
    $("#set-tagline").value = s.tagline || "";
    $("#set-hero-title").value = s.hero_title || "";
    $("#set-hero-sub").value = s.hero_subtitle || "";
    $("#set-hero-p1").value = s.hero_primary_cta_label || "";
    $("#set-hero-p1u").value = s.hero_primary_cta_url || "";
    $("#set-hero-p2").value = s.hero_secondary_cta_label || "";
    $("#set-hero-p2u").value = s.hero_secondary_cta_url || "";
    var hi = $("#set-hero-img"); if (hi) hi.value = s.hero_image_url || "";
    /* Hero copy that used to be hardcoded in the markup. Empty is allowed: the
       public page then keeps its built-in default string. */
    var heroExtra = {
      "#set-hero-p3": s.hero_gold_cta_label, "#set-hero-p3u": s.hero_gold_cta_url,
      "#set-hero-eyebrow": s.hero_eyebrow, "#set-hero-badge": s.hero_badge,
      "#set-hero-proof-1": s.hero_proof_1, "#set-hero-proof-2": s.hero_proof_2, "#set-hero-proof-3": s.hero_proof_3,
      "#set-hero-caption": s.hero_showcase_caption,
      "#set-founder-studio": s.founder_studio_line,
      "#set-clients-title": s.about_clients_title, "#set-clients-body": s.about_clients_body,
      "#set-founder-img": s.founder_image_url, "#set-founder-alt": s.founder_image_alt,
      "#set-founder-name": s.founder_name, "#set-founder-role": s.founder_role, "#set-founder-bio": s.founder_bio
    };
    Object.keys(heroExtra).forEach(function (sel) {
      var el = $(sel); if (el) el.value = heroExtra[sel] || "";
    });
    renderFounderPreview(s.founder_image_url || "");
    var founderLinks = [];
    try { founderLinks = JSON.parse(s.founder_social_links || "[]"); } catch (_) { founderLinks = []; }
    if (!Array.isArray(founderLinks)) founderLinks = [];
    var founderLinkMap = {};
    founderLinks.forEach(function (link) { if (link && link.platform) founderLinkMap[link.platform] = link.url || ""; });
    $("#set-founder-linkedin").value = founderLinkMap.linkedin || "";
    $("#set-founder-facebook").value = founderLinkMap["facebook-profile"] || "";
    $("#set-founder-x").value = founderLinkMap.x || "";
    $("#set-founder-tiktok").value = founderLinkMap.tiktok || "";
    $("#set-about-title").value = s.about_title || "";
    $("#set-about-body").value = s.about_body || "";
    $("#set-mission").value = s.about_mission || "";
    $("#set-whatsapp").value = s.whatsapp_number || "";
    $("#set-email").value = s.email || "";
    $("#set-address").value = s.address || "";
    $("#set-seo-title").value = s.seo_title || "";
    $("#set-seo-desc").value = s.seo_description || "";
    $("#set-logo").value = s.logo_url || "";
    $("#set-favicon").value = s.favicon_url || "";
    $("#set-og").value = s.og_image_url || "";
    setPreview("#set-og-preview", s.og_image_url || "", s.og_image_url ? "Currently saved social-sharing thumbnail." : "No custom thumbnail uploaded.");
    var d = DESIGN_PRESETS.classic;
    ["primary","secondary","accent","bg","surface"].forEach(function (key) {
      var settingKey = "brand_" + key, input = $("#set-brand-" + key), hex = $("#set-brand-" + key + "-hex");
      var value = s[settingKey] || DESIGN_PRESETS.forest[settingKey];
      if (input) input.value = value;
      if (hex) hex.value = value;
    });
    $("#set-button-style").value = s.button_style || d.button_style;
    $("#set-heading-font").value = s.heading_font || d.heading_font;
    $("#set-body-font").value = s.body_font || d.body_font;
    $("#set-border-radius").value = s.border_radius == null || s.border_radius === "" ? d.border_radius : s.border_radius;
    /* Date-scoped offers: show what is stored, and which period the clock is
       currently inside, so the owner can see the switch state before saving. */
    var offerSchedule = parseOfferSchedule(s.offer_schedule);
    fillOfferFields(offerSchedule);
    renderOfferStatus(offerSchedule);
  }
  /* ---------- Date-scoped offers (site_settings.offer_schedule) ----------
     The console owns three periods, each with its own start, end, headline,
     wording and price ranges. Saving serialises them to the single setting
     the public site reads, so the Christmas -> new year -> standard switch
     happens on the clock (West Africa Time) with nobody present. */
  var OFFER_PERIODS = [
    { id: "christmas-2026", prefix: "#off-christmas-", kind: "offer", label: "Christmas offer (40% / 25%)" },
    { id: "new-year-2027", prefix: "#off-ny-", kind: "offer", label: "New year offer (50% off both)" },
    { id: "standard-2027", prefix: "#off-std-", kind: "standard", label: "Standard pricing (no offer)" }
  ];

  function offerDefaults() {
    var d = (window.AnaxxOffers && window.AnaxxOffers.DEFAULT_SCHEDULE) || { version: 1, timezone: "Africa/Lagos", periods: [] };
    return JSON.parse(JSON.stringify(d));
  }

  function parseOfferSchedule(raw) {
    if (!raw) return null;
    var val = raw;
    if (typeof val === "string") {
      var t = val.trim();
      if (!t) return null;
      try { val = JSON.parse(t); } catch (e) { return null; }
    }
    if (!val || typeof val !== "object") return null;
    if (!Array.isArray(val.periods) || !val.periods.length) return null;
    return val;
  }

  function offerPeriodOf(schedule, id) {
    var periods = (schedule && schedule.periods) || [];
    for (var i = 0; i < periods.length; i++) {
      if (periods[i] && periods[i].id === id) return periods[i];
    }
    return null;
  }

  function offersLiveText(schedule) {
    if (!window.AnaxxOffers) return "the offer engine did not load, the live site is unaffected";
    var o = window.AnaxxOffers.resolve(schedule, Date.now());
    if (!o) return "no period covers this moment, so the site keeps its built-in Christmas strip";
    if (o.kind === "standard") return "standard pricing, no offer strip (Starter " + (o.prices.starter || "?") + ", Growth " + (o.prices.growth || "?") + ")";
    return o.label + " until " + o.endsFull + " (Starter " + (o.prices.starter || "?") + ", Growth " + (o.prices.growth || "?") + ")";
  }

  function renderOfferStatus(schedule) {
    var el = $("#offers-live-value");
    if (el) el.textContent = offersLiveText(schedule);
  }

  function fillOfferFields(schedule) {
    var base = offerDefaults();
    OFFER_PERIODS.forEach(function (meta) {
      var row = offerPeriodOf(schedule, meta.id) || offerPeriodOf(base, meta.id) || {};
      var strip = row.strip || {}, pricing = row.pricing || {}, prices = row.prices || {};
      var set = function (suffix, value) {
        var el = $(meta.prefix + suffix);
        if (!el) return;
        el.value = value == null ? "" : String(value);
      };
      set("start", row.starts_at || "");
      set("end", row.ends_at || "");
      set("starter", prices.starter || "");
      set("growth", prices.growth || "");
      set("kicker", strip.kicker || "");
      set("note", strip.note || "");
      set("terms", Array.isArray(strip.terms) ? strip.terms.join("\n") : (strip.terms || ""));
      set("ctalabel", strip.cta_label || "");
      set("ctamsg", strip.cta_message || "");
      set("line", pricing.line || "");
    });
  }

  /* Read the panel back into the exact JSON the public site consumes. The
     engine's own defaults supply anything the panel does not expose (the
     pricing footnote, the strip's aria label, kind, enabled). */
  function buildOfferSchedule() {
    var schedule = offerDefaults();
    var out = { version: 1, timezone: "Africa/Lagos", periods: [] };
    var errors = [];
    OFFER_PERIODS.forEach(function (meta) {
      var baseRow = offerPeriodOf(schedule, meta.id) || {};
      var row = JSON.parse(JSON.stringify(baseRow));
      var val = function (suffix) { var el = $(meta.prefix + suffix); return el ? String(el.value || "").trim() : ""; };
      row.id = meta.id;
      row.kind = meta.kind;
      row.label = baseRow.label || meta.label;
      row.starts_at = val("start");
      row.ends_at = val("end");
      row.prices = { starter: val("starter"), growth: val("growth") };
      row.strip = row.strip || {};
      row.pricing = row.pricing || {};
      if (row.starts_at) {
        var t = window.AnaxxOffers ? window.AnaxxOffers.toInstant(row.starts_at) : Date.parse(row.starts_at);
        if (isNaN(t)) errors.push(meta.label + ": the start date is not readable (" + row.starts_at + ")");
      }
      if (row.ends_at) {
        var e = window.AnaxxOffers ? window.AnaxxOffers.toInstant(row.ends_at) : Date.parse(row.ends_at);
        if (isNaN(e)) errors.push(meta.label + ": the end date is not readable (" + row.ends_at + ")");
        else if (row.starts_at && !isNaN(Date.parse(row.starts_at)) && e <= Date.parse(row.starts_at)) {
          errors.push(meta.label + ": it ends before it starts");
        }
      }
      if (meta.kind === "offer") {
        row.strip.kicker = val("kicker");
        row.strip.note = val("note");
        row.strip.terms = val("terms").split(/\r?\n/).map(function (t) { return t.trim(); }).filter(Boolean);
        row.strip.cta_label = val("ctalabel");
        row.strip.cta_message = val("ctamsg");
        row.pricing.line = val("line");
        if (!row.prices.starter || !row.prices.growth) errors.push(meta.label + ": both price ranges are needed");
      }
      out.periods.push(row);
    });
    return { schedule: out, errors: errors };
  }

  /* Keep each Settings page responsible only for its own keys. This prevents
     a save from one page from rewriting unrelated settings loaded elsewhere. */
  function settingsKeysForView(view) {
    var groups = {
      "settings-business": [
        "business_name", "tagline", "hero_title", "hero_subtitle",
        "hero_primary_cta_label", "hero_primary_cta_url",
        "hero_secondary_cta_label", "hero_secondary_cta_url",
        "hero_image_url", "hero_gold_cta_label", "hero_gold_cta_url",
        "hero_eyebrow", "hero_badge", "hero_proof_1", "hero_proof_2",
        "hero_proof_3", "hero_showcase_caption"
      ],
      "settings-founder": [
        "founder_studio_line", "about_clients_title", "about_clients_body",
        "founder_image_url", "founder_image_alt", "founder_name",
        "founder_role", "founder_bio", "founder_social_links", "about_title", "about_body",
        "about_mission"
      ],
      "settings-contact": ["whatsapp_number", "email", "address"],
      "settings-offers": ["offer_schedule"],
      "settings-design": [
        "brand_primary", "brand_secondary", "brand_accent", "brand_bg",
        "brand_surface", "button_style", "heading_font", "body_font",
        "border_radius"
      ],
      "settings-seo": ["seo_title", "seo_description", "logo_url", "favicon_url", "og_image_url"]
    };
    return groups[view] ? groups[view].slice() : [];
  }

  async function saveSettings() {
    var radiusInput = String($("#set-border-radius").value || "").trim();
    var radiusValue = radiusInput === "" ? 20 : Number(radiusInput);
    if (!Number.isFinite(radiusValue)) radiusValue = 20;
    radiusValue = Math.max(0, Math.min(32, radiusValue));
    var map = {
      business_name: $("#set-business").value, tagline: $("#set-tagline").value,
      hero_title: $("#set-hero-title").value, hero_subtitle: $("#set-hero-sub").value,
      hero_primary_cta_label: $("#set-hero-p1").value, hero_primary_cta_url: $("#set-hero-p1u").value,
      hero_secondary_cta_label: $("#set-hero-p2").value, hero_secondary_cta_url: $("#set-hero-p2u").value,
      hero_image_url: $("#set-hero-img") ? $("#set-hero-img").value : "",
      hero_gold_cta_label: $("#set-hero-p3").value, hero_gold_cta_url: $("#set-hero-p3u").value,
      hero_eyebrow: $("#set-hero-eyebrow").value, hero_badge: $("#set-hero-badge").value,
      hero_proof_1: $("#set-hero-proof-1").value, hero_proof_2: $("#set-hero-proof-2").value, hero_proof_3: $("#set-hero-proof-3").value,
      hero_showcase_caption: $("#set-hero-caption").value,
      founder_studio_line: $("#set-founder-studio").value,
      about_clients_title: $("#set-clients-title").value, about_clients_body: $("#set-clients-body").value,
      founder_image_url: $("#set-founder-img").value, founder_image_alt: $("#set-founder-alt").value,
      founder_name: $("#set-founder-name").value, founder_role: $("#set-founder-role").value, founder_bio: $("#set-founder-bio").value,
      founder_social_links: JSON.stringify([
        { platform: "linkedin", url: $("#set-founder-linkedin").value.trim() },
        { platform: "facebook-profile", url: $("#set-founder-facebook").value.trim() },
        { platform: "x", url: $("#set-founder-x").value.trim() },
        { platform: "tiktok", url: $("#set-founder-tiktok").value.trim() }
      ].filter(function (link) { return !!link.url; })),
      about_title: $("#set-about-title").value, about_body: $("#set-about-body").value, about_mission: $("#set-mission").value,
      whatsapp_number: $("#set-whatsapp").value, email: $("#set-email").value, address: $("#set-address").value,
      seo_title: $("#set-seo-title").value, seo_description: $("#set-seo-desc").value,
      logo_url: $("#set-logo").value, favicon_url: $("#set-favicon").value, og_image_url: $("#set-og").value,
      brand_primary: $("#set-brand-primary-hex").value || $("#set-brand-primary").value,
      brand_secondary: $("#set-brand-secondary-hex").value || $("#set-brand-secondary").value,
      brand_accent: $("#set-brand-accent-hex").value || $("#set-brand-accent").value,
      brand_bg: $("#set-brand-bg-hex").value || $("#set-brand-bg").value,
      brand_surface: $("#set-brand-surface-hex").value || $("#set-brand-surface").value,
      button_style: $("#set-button-style").value, heading_font: $("#set-heading-font").value,
      body_font: $("#set-body-font").value, border_radius: String(radiusValue)
    };
    if (currentView === "settings-founder") {
      ["#set-founder-linkedin", "#set-founder-facebook", "#set-founder-x", "#set-founder-tiktok"].forEach(function (selector) {
        var value = $(selector).value.trim();
        if (!value) return;
        var parsed = new URL(value);
        if (parsed.protocol !== "https:" && parsed.protocol !== "http:") throw new Error("Founder social links must use a valid http or https URL.");
      });
    }
    var settingsKeys = settingsKeysForView(currentView);
    if (!settingsKeys.length) throw new Error("Open a Settings page before saving.");

    /* The offer editor is the only page that builds or writes the schedule.
       Other Settings pages must not validate or replace hidden offer fields. */
    if (currentView === "settings-offers") {
      var offerBuilt = buildOfferSchedule();
      if (offerBuilt.errors.length) throw new Error(offerBuilt.errors.join(". "));
      map.offer_schedule = JSON.stringify(offerBuilt.schedule);
    }

    var updates = settingsKeys.map(function (key) {
      return { key: key, value: map[key] };
    });
    if (currentView === "settings-design" && pendingLegacyPreset) {
      updates.push({ key: "public_site_theme", value: "legacy-presets" });
    }

    await snapshot("site_settings", "all", Object.assign({}, cache.settings), "Auto-saved before settings update");
    var saved = await db.from("site_settings").upsert(updates, { onConflict: "key" }).select("key");
    if (saved.error) throw saved.error;
    if (!saved.data || saved.data.length !== updates.length) throw new Error("Some settings were not saved. Refresh and check your administrator access.");

    var nextSettings = Object.assign({}, cache.settings);
    updates.forEach(function (row) { nextSettings[row.key] = row.value; });
    await snapshotAfterChange("site_settings", "all", nextSettings, "Saved " + currentView.replace("settings-", "") + " settings");
    if (currentView === "settings-design") pendingLegacyPreset = false;
    await loadAll();
    toast("Settings saved and published.");
  }

  /* ---------- Revisions (with restore) ---------- */
  var TABLE_MAP = { services: "services", portfolio_projects: "portfolio_projects", pricing_packages: "pricing_packages", faqs: "faqs", testimonials: "testimonials", nav_items: "nav_items", social_links: "social_links", sections: "sections", site_settings: "site_settings" };
  function renderRevisions() {
    var el = $("#revisions-list");
    if (!cache.revisions.length) { el.innerHTML = '<div class="empty">No revisions yet. Revisions are recorded when you publish or save content.</div>'; return; }
    el.innerHTML = cache.revisions.slice(0, 50).map(function (r) {
      var canRestore = !!TABLE_MAP[r.entity_type] && r.entity_id && r.entity_id !== "new";
      /* site_settings revisions use entity_id "all" and ARE restorable */
      return "<tr><td>" + esc(r.entity_type) + " · " + esc(String(r.entity_id).slice(0, 8)) + "</td><td>" + esc(r.note || "") + "</td><td>" + esc(new Date(r.created_at).toLocaleString()) + '</td><td>' + (canRestore ? '<button class="btn btn-outline btn-sm" data-restore="' + r.id + '">Restore</button>' : '<span class="hint">—</span>') + "</td></tr>";
    }).join("");
    $$("button[data-restore]", el).forEach(function (b) {
      b.addEventListener("click", function () {
        var rev = cache.revisions.find(function (x) { return x.id === b.getAttribute("data-restore"); });
        if (!rev) return;
        if (!window.confirm("Restore this revision of " + rev.entity_type + " (" + new Date(rev.created_at).toLocaleString() + ")?\n\nThe current version will be saved as a new revision first, so nothing is lost.")) return;
        restoreRevision(rev);
      });
    });
  }
  async function restoreRevision(rev) {
    var table = TABLE_MAP[rev.entity_type];
    if (!table) { toast("Restore failed: unsupported revision type."); return; }
    var snap = rev.snapshot || {};
    try {
      /* Site settings: snapshot is a key→value map; restore via upserts */
      if (rev.entity_type === "site_settings") {
        await snapshot("site_settings", "all", Object.assign({}, cache.settings), "Auto-saved before restore");
        var keys = Object.keys(snap);
        if (!keys.length) { toast("Restore failed: empty snapshot."); return; }
        for (var i = 0; i < keys.length; i++) {
          var r = await db.from("site_settings").upsert({ key: keys[i], value: String(snap[keys[i]] == null ? "" : snap[keys[i]]) }, { onConflict: "key" });
          if (r.error) throw r.error;
        }
        await snapshotAfterChange("site_settings", "all", snap, "Restored from revision " + rev.id.slice(0, 8));
        await loadAll(); renderRevisions(); toast("Site settings restored successfully.");
        return;
      }
      /* Content rows: verify the row still exists (no silent failure) */
      var cur = await db.from(table).select("*").eq("id", rev.entity_id).maybeSingle();
      if (cur.error) throw cur.error;
      var clean = Object.assign({}, snap);
      delete clean.created_at; delete clean.updated_at;
      if (!cur.data) {
        /* A pre-delete snapshot can recreate the row with its original id. */
        clean.id = rev.entity_id;
        var recreated = await db.from(table).insert([clean]).select().single();
        if (recreated.error) throw recreated.error;
        await snapshotAfterChange(rev.entity_type, rev.entity_id, recreated.data, "Restored deleted record from revision " + rev.id.slice(0, 8));
        await loadAll(); renderRevisions(); toast("Deleted record restored successfully.");
        return;
      }
      /* Preserve current state as a new revision before overwriting */
      await snapshot(rev.entity_type, rev.entity_id, cur.data, "Auto-saved before restore");
      delete clean.id;
      var res = await db.from(table).update(clean).eq("id", rev.entity_id).select();
      if (res.error) throw res.error;
      if (!res.data || !res.data.length) { toast("Restore failed: no rows updated."); return; }
      await snapshotAfterChange(rev.entity_type, rev.entity_id, res.data[0], "Restored from revision " + rev.id.slice(0, 8));
      await loadAll(); renderRevisions(); toast("Revision restored successfully.");
    } catch (err) {
      toast("Restore failed: " + (err.message || err));
    }
  }

  /* ---------- Media library ---------- */
  var mediaCache = [];
  var mediaStoreRefs = [];
  var mediaProductRefs = [];
  var mediaReferenceScanReady = false;
  var mediaReferenceScanError = "";
  function mediaUrl(path) {
    var pub = db.storage.from(window.ANAXX_CONFIG.STORAGE_BUCKET || "media").getPublicUrl(path);
    return pub.data.publicUrl;
  }
  function findInUse(url) {
    var hits = [];
    cache.services.forEach(function (s) { if (s.image_url === url) hits.push("Service: " + s.title); });
    cache.portfolio.forEach(function (p) { if (p.image_url === url) hits.push("Project: " + p.title); });
    cache.sections.forEach(function (s) { if (s.content && s.content.image_url === url) hits.push("Section: " + (s.title || s.type)); });
    var st = cache.settings;
    if (st.logo_url === url) hits.push("Logo");
    if (st.favicon_url === url) hits.push("Favicon");
    if (st.og_image_url === url) hits.push("OG image");
    if (st.hero_image_url === url) hits.push("Hero image");
    mediaStoreRefs.forEach(function (s) {
      if (s.logo_url === url) hits.push("Store logo: " + s.name);
      var theme = themeObject(s.theme);
      if (theme && [theme.hero_image_url, theme.hero_image_left_url, theme.hero_image_center_url, theme.hero_image_right_url, theme.hero_desktop_image_url, theme.hero_mobile_image_url, theme.social_image_url].indexOf(url) !== -1) hits.push("Store hero: " + s.name);
    });
    mediaProductRefs.forEach(function (p) {
      var images = Array.isArray(p.images) ? p.images : [];
      if (p.image_url === url || images.some(function (v) { return (typeof v === "string" ? v : v && v.src) === url; })) {
        var store = mediaStoreRefs.filter(function (s) { return s.id === p.store_id; })[0];
        hits.push("Store product: " + (store ? store.name + " — " : "") + p.name);
      }
    });
    if (!mediaReferenceScanReady) hits.push("Store image reference scan unavailable — deletion disabled");
    return hits;
  }
  async function listMediaFiles(prefix, depth) {
    var storage = db.storage.from(window.ANAXX_CONFIG.STORAGE_BUCKET || "media");
    var entries = [];
    var offset = 0;
    /* Storage returns at most 100 objects by default. Page each folder so a
       busy store/library cannot silently hide older images from the owner. */
    while (true) {
      var res = await storage.list(prefix || "", {
        limit: 100,
        offset: offset,
        sortBy: { column: "created_at", order: "desc" }
      });
      if (res.error) throw res.error;
      var page = res.data || [];
      entries = entries.concat(page);
      if (page.length < 100) break;
      offset += page.length;
    }
    var files = [];
    var folders = [];
    entries.forEach(function (f) {
      if (!f.name || f.name === ".emptyFolderPlaceholder") return;
      if (f.metadata) {
        files.push({
          name: prefix ? prefix + "/" + f.name : f.name,
          metadata: f.metadata,
          created_at: f.created_at
        });
      } else if ((depth || 0) < 3) {
        folders.push(prefix ? prefix + "/" + f.name : f.name);
      }
    });
    for (var i = 0; i < folders.length; i++) {
      var nested = await listMediaFiles(folders[i], (depth || 0) + 1);
      files = files.concat(nested);
    }
    return files;
  }
  async function renderMedia() {
    var grid = $("#media-grid"), status = $("#media-status");
    if (!db) { status.textContent = "Supabase not configured."; return; }
    status.textContent = "Loading media…";
    mediaReferenceScanReady = false;
    mediaReferenceScanError = "";
    try {
      try {
        var refs = await Promise.all([
          db.from("stores").select("id,name,logo_url,theme"),
          db.from("store_products").select("store_id,name,image_url,images")
        ]);
        if (refs[0].error) throw refs[0].error;
        if (refs[1].error) throw refs[1].error;
        mediaStoreRefs = refs[0].data || [];
        mediaProductRefs = refs[1].data || [];
        mediaReferenceScanReady = true;
      } catch (scanErr) {
        mediaReferenceScanError = scanErr.message || "reference query failed";
        mediaStoreRefs = [];
        mediaProductRefs = [];
        mediaReferenceScanReady = false;
      }
      /* Recurse through nested folders (store uploads live under
         stores/<slug>/..., not just one folder below the bucket root). */
      var files = await listMediaFiles("", 0);
      mediaCache = files;
      if (!files.length) { grid.innerHTML = '<div class="empty">No images yet. Upload your first image.</div>'; status.textContent = "0 images"; return; }
      status.textContent = files.length + " image(s) in library" +
        (mediaReferenceScanReady ? "" : " · reference check unavailable; deletion is disabled");
      grid.innerHTML = files.map(function (f) {
        var url = mediaUrl(f.name);
        var inUse = findInUse(url);
        return '<div class="media-item"><img src="' + esc(url) + '" alt="' + esc(f.name) + '" loading="lazy"><div class="meta"><div class="name">' + esc(f.name.split("/").pop()) + '</div><div class="hint">' + esc(f.name) + "</div>" + (inUse.length ? '<div class="in-use">⚠ In use: ' + esc(inUse.join(", ")) + "</div>" : "") + '</div><div class="actions"><button class="btn btn-outline btn-sm" data-copy="' + esc(url) + '">Copy URL</button><button class="btn btn-ghost btn-sm" data-replace="' + esc(f.name) + '">Replace</button><button class="btn btn-danger btn-sm" data-delmedia="' + esc(f.name) + '">Delete</button></div></div>';
      }).join("");
      $$("button[data-copy]", grid).forEach(function (b) { b.addEventListener("click", function () {
        var url = b.getAttribute("data-copy");
        if (navigator.clipboard) navigator.clipboard.writeText(url).then(function () { toast("URL copied."); });
        else { window.prompt("Copy this URL:", url); }
      }); });
      $$("button[data-replace]", grid).forEach(function (b) { b.addEventListener("click", function () {
        var path = b.getAttribute("data-replace");
        var input = document.createElement("input"); input.type = "file"; input.accept = "image/*";
        input.onchange = async function () {
          var file = input.files[0]; if (!file) return;
          try {
            var allowed = ["image/jpeg", "image/png", "image/webp", "image/gif", "image/svg+xml"];
            if (allowed.indexOf(file.type) === -1) throw new Error("Only image files allowed.");
            if (file.size > 5 * 1024 * 1024) throw new Error("Image must be under 5 MB.");
            var res2 = await db.storage.from(window.ANAXX_CONFIG.STORAGE_BUCKET || "media").update(path, file, { upsert: true });
            if (res2.error) throw res2.error;
            toast("Image replaced."); renderMedia();
          } catch (err) { toast("Error: " + err.message); }
        };
        input.click();
      }); });
      $$("button[data-delmedia]", grid).forEach(function (b) { b.addEventListener("click", function () {
        var path = b.getAttribute("data-delmedia");
        var url = mediaUrl(path);
        var inUse = findInUse(url);
        if (inUse.length) { toast("Cannot delete — in use by: " + inUse.join(", ")); return; }
        if (!window.confirm("Delete image “" + path + "” permanently?")) return;
        b.disabled = true;
        db.storage.from(window.ANAXX_CONFIG.STORAGE_BUCKET || "media").remove([path]).then(function (res) {
          if (res.error) { b.disabled = false; toast("Delete failed: " + res.error.message); return; }
          if (!res.data || !res.data.length) {
            b.disabled = false;
            toast("The storage service did not confirm deletion. Refresh the library and check the file.");
            return;
          }
          toast("Image deleted."); renderMedia();
        }).catch(function (err) {
          b.disabled = false;
          toast("Delete failed: " + ((err && err.message) || "network error"));
        });
      }); });
    } catch (err) {
      mediaReferenceScanError = err.message || "unknown error";
      mediaReferenceScanReady = false;
      status.textContent = "Could not load media: " + err.message;
      if (!grid.innerHTML) grid.innerHTML = '<div class="empty">Media library unavailable. Check Storage access and database permissions.</div>';
    }
  }

  /* ---------- Design presets ---------- */
  var DESIGN_PRESETS = {
    classic: { brand_primary: "#1C1B18", brand_secondary: "#A67C44", brand_accent: "#C9A96A", brand_bg: "#FAF7F1", brand_surface: "#FFFFFF", heading_font: "serif", body_font: "sans", button_style: "pill", border_radius: "20" },
    forest: { brand_primary: "#1E3A2F", brand_secondary: "#2F6B4F", brand_accent: "#A8C3A0", brand_bg: "#F4F1E8", brand_surface: "#FFFFFF", heading_font: "elegant", body_font: "sans", button_style: "rounded", border_radius: "14" },
    navy: { brand_primary: "#14213D", brand_secondary: "#B08D2E", brand_accent: "#D4AF37", brand_bg: "#F7F5EF", brand_surface: "#FFFFFF", heading_font: "serif", body_font: "modern", button_style: "pill", border_radius: "18" },
    plum: { brand_primary: "#3D2C3A", brand_secondary: "#8E5A7A", brand_accent: "#D8A7B1", brand_bg: "#FBF5F7", brand_surface: "#FFFFFF", heading_font: "elegant", body_font: "sans", button_style: "rounded", border_radius: "24" }
  };
  function syncColorPair(colorId, hexId) {
    var c = $(colorId), h = $(hexId);
    if (!c || !h) return;
    c.addEventListener("input", function () { h.value = c.value; });
    h.addEventListener("input", function () { if (/^#[0-9a-fA-F]{6}$/.test(h.value)) c.value = h.value; });
  }

  /* ---------- Change password (signed-in admin, no reset email) ---------- */
  async function changePassword() {
    var newPw = $("#pw-new") ? $("#pw-new").value : "";
    var confirmPw = $("#pw-confirm") ? $("#pw-confirm").value : "";
    if (!db) { stuckAlert("pw-alert", "Not connected to Supabase. Reload the page and sign in again.", false); return; }
    if (!newPw || !confirmPw) { stuckAlert("pw-alert", "Fill in both password fields.", false); return; }
    if (newPw.length < 8) { stuckAlert("pw-alert", "Password must be at least 8 characters.", false); return; }
    if (newPw !== confirmPw) { stuckAlert("pw-alert", "The two passwords do not match.", false); return; }
    var btn = $("#pw-save-btn");
    if (btn) { btn.disabled = true; btn.textContent = "Updating…"; }
    try {
      /* supabase-js v2: updateUser on the live session — no email round trip */
      var res = await db.auth.updateUser({ password: newPw });
      if (res.error) throw res.error;
      var form = $("#pw-form"); if (form) form.reset();
      stuckAlert("pw-alert", "Password updated. Use the new password next time you sign in.", true);
      toast("Password updated.");
      /* recovery is finished: drop the sticky flag and the banner */
      try { sessionStorage.removeItem("anaxx-recovery"); } catch (e) {}
      recoveryMode = false;
      var rb = $("#recovery-banner"); if (rb) rb.style.display = "none";
      var rh = $("#recovery-panel-title"); if (rh) rh.textContent = "Account & security";
      if (currentView === "settings-security") { var vt = $("#view-title"); if (vt) vt.textContent = "Account & Security"; }
    } catch (err) {
      stuckAlert("pw-alert", "Could not update password: " + ((err && err.message) || "unknown error"), false);
    } finally {
      if (btn) { btn.disabled = false; btn.textContent = "Update password"; }
    }
  }

  /* ---------- Stores (multi-store support — Phase 1) ----------
     One row per vendor storefront plus its products. This phase is the
     data foundation and admin CRUD only: no per-vendor login, no public
     storefront template yet. If the tables are missing the admin says so
     plainly instead of failing silently. */
  /* Storefront design presets.
     Checked against src/lib/theme.ts in anaxx001/anaxx-storefront-runtime:
       parsePalette() turns any non-hex string into { preset: <lowercased> }
       familyFor()    only recognises preset "navy-amber" (or any palette that
                      carries a `navy` key); every other name falls through to
                      'neutral' and buildBase() then paints the store flat grey.
     So "navy-amber" is the one real preset the runtime implements. The two
     names this list used to offer (charcoal-gold, ivory-bronze) have no family
     in the runtime and silently rendered grey, so they are gone instead of
     being offered as choices that do nothing. A custom design is written as the
     three tokens the anaxx family actually reads: navy (ink), bg (page),
     amber (accent). */
  var STORE_PRESETS = [
    { id: "ivory-bronze", label: "Ivory + bronze", note: "Warm editorial cream, bronze accents, tight corners.", swatch: ["#FBF6EC", "#A9753C", "#2A211C"] },
    { id: "navy-amber", label: "Navy + amber", note: "The house look: deep navy hero, amber cues, quiet serif.", swatch: ["#0E1B2B", "#C0873C", "#FFFFFF"] },
    { id: "forest-cream", label: "Forest + cream", note: "Bottle-green ink on ivory, centred heads, no rounding.", swatch: ["#F7F4EB", "#1B3B2F", "#A98B4F"] },
    { id: "plum-rose", label: "Plum + rose", note: "Soft plum ink, rose accents, generously rounded cards.", swatch: ["#FCF4F8", "#A04C79", "#3B1B33"] },
    { id: "charcoal-gold", label: "Charcoal + gold", note: "Monochrome fashion-house: near-black ink, gold cues, spaced caps.", swatch: ["#FBF9F4", "#1D1D1B", "#A87F33"] },
    { id: "sand-espresso", label: "Sand + espresso", note: "Desert neutrals, espresso ink, spaced sans caps, square edges.", swatch: ["#F2E8D6", "#3A2A1C", "#86592C"] },
    { id: "slate-mist", label: "Slate + mist", note: "Cool blue-grey, light surfaces, medium sans display, soft corners.", swatch: ["#F2F7FA", "#152B3A", "#3F7186"] }
  ];
  /* Both pickers (designSelect on the create form, themeSelect in Store
     settings) are generated from the array above, and the ids must match
     DESIGN_PRESETS in the runtime's src/lib/theme.ts exactly. A mismatch is
     what left these stores rendering grey. tests/presets.test.ts on the runtime
     side holds that end of the contract. */
  var STORE_THEMES = STORE_PRESETS.map(function (p) { return p.id; });
  var STORE_THEME_LABELS = {};
  STORE_PRESETS.forEach(function (p) { STORE_THEME_LABELS[p.id] = p.label; });
  /* Custom design defaults: the same three values the navy-amber preset resolves
     to inside the runtime, so switching to custom starts where the preset is. */
  var CUSTOM_PALETTE_DEFAULT = { navy: "#0E1B2B", bg: "#FFFFFF", amber: "#C0873C" };
  /* Templates are cosmetic only. They prefill a design preset, a tagline idea
     and a starter list of categories. Nothing is generated, built or deployed:
     the shared runtime renders every store from the database. */
  var STORE_TEMPLATES = [
    /* Wig Starter. The marker below is copied from the runtime's own render
       gate, not invented: src/wig/starter.ts isWigStarterTenant() calls
       isWigStarter() in src/lib/theme.ts, whose STARTER_MARKS are
       "wig-starter" and "wigstarter", read from template / vertical / preset /
       design inside the store's theme. The same gate ALSO requires the store
       to resolve to tier "starter", which is why the package is locked to
       Starter instead of allowing a marker/tier mismatch and generic fallback.
       Written as {"preset":"<id>","template":"wig-starter"} — an object, so a
       colour-preset change can never flatten it to a bare string. */
    { id: "wig-starter", label: "Wig Starter", tagline: "Soft, natural hair — wigs and closures that look like your own",
      preset: "sand-espresso", marker: "wig-starter", markers: ["wig-starter", "wigstarter"],
      minTier: "starter", lockTier: true, capNote: "Starter catalogues cap at 20 products.",
      categories: ["Wigs", "Closures & frontals", "Bundles", "Wig care"] },
    { id: "wig", label: "Wig Growth", tagline: "Wigs that look like your own hair grew that way", preset: "navy-amber",
      /* The runtime's isWigMaster() gate accepts wig, wigs, wig-master and
         wigmaster. The picker writes the plain "wig" (the spelling the live
         velora store already carries), and every accepted spelling stays in
         markers below so an older row is never read as markerless and stripped
         on the next save. */
      marker: "wig", markers: ["wig", "wigs", "wig-master", "wigmaster"], minTier: "growth", lockTier: true, categories: ["Wigs", "Bundles", "Closures & frontals", "Wig care"] },
    /* Skin Growth. Marker copied from the runtime's own gate, not invented:
       src/wig/skin.ts isSkinGrowthTenant() calls isSkinGrowth() in
       src/lib/theme.ts, whose skin marks are "skin-growth" and "skingrowth" (no bare
       "skin"), read from template / vertical / preset / design inside the
       design inside the store's theme. The same gate requires the store to
       resolve to tier "growth", so the tier is locked to Growth here exactly
       like Wig Growth, and the skincare master only renders on that tier. */
    { id: "skin-growth", label: "Skin Growth", tagline: "Skincare that works, with room for the whole routine",
      preset: "ivory-bronze", marker: "skin-growth", markers: ["skin-growth", "skingrowth"],
      minTier: "growth", lockTier: true, capNote: "Growth catalogues cap at 60 products.",
      categories: ["Cleansers", "Serums & treatments", "Moisturisers", "Sunscreen", "Body care"] },
    /* Skin Starter. The toned-down skincare storefront: four routes, one cart,
       WhatsApp checkout. Marker "skin-starter"/"skinstarter" and Starter tier
       are both required by the runtime, so selecting it locks the package. */
    { id: "skin-starter", label: "Skin Starter", tagline: "Cleansers, serums and one honest routine",
      preset: "sand-espresso", marker: "skin-starter", markers: ["skin-starter", "skinstarter"],
      minTier: "starter", lockTier: true, capNote: "Starter catalogues cap at 20 products.",
      categories: ["Cleansers", "Serums & treatments", "Moisturisers", "Sunscreen"] },
    /* Gadget Commerce has no Starter variant. The Growth lock here also keeps
       the existing new-store selector from offering this template on Starter. */
    { id: "gadget-growth", label: "Gadget Commerce", tagline: "Phones, laptops and accessories",
      preset: "navy-amber", marker: "gadget-growth", markers: ["gadget-growth", "gadgetgrowth", "gadget"],
      minTier: "growth", lockTier: true,
      categories: ["Phones", "Laptops", "Smart watches", "Audio", "Power & accessories"] }
    /* The old generic "Skincare" entry is retired. It painted nothing of its
       own: it was a colour preset wearing a template label. The approved Skin
       Growth master replaces it, and per the owner's rule a new master
       replaces the old rendering instead of sitting beside it, so the picker
       offers the approved Wig, Skin and Gadget templates only. A store already
       carrying a plain preset theme keeps its palette. */
  ];
  var STORE_STATUSES = ["draft", "live", "archived"];
  /* Every code the runtime's currencySymbol() (src/lib/format.ts) can render.
     KES was missing here, which is why a Kenyan store could not be created
     through this console at all: the New store flow only offered NGN/USD/GBP/
     GHS, so a client billed in shillings fell back to naira. Keep this list and
     that map in step; adding a code in one place only is the bug returning. */
  var STORE_CURRENCIES = ["NGN", "USD", "GBP", "EUR", "GHS", "KES", "ZAR", "CAD", "AED"];
  var STORE_TIERS = ["starter", "growth"];
  /* A template that changes how the storefront RENDERS is not cosmetic: the
     runtime picks the Wig Growth master off the store row itself, so the choice
     has to be persisted somewhere the runtime reads on every render. That is
     the theme. The runtime's isWigMaster() (src/lib/theme.ts) reads template /
     vertical / preset / design / wig_master and accepts wig, wigs, wig-master
     and wigmaster, so the marker written here is template: "wig-master".
     It lives inside the theme OBJECT beside the preset or the colour keys for
     one load-bearing reason: the design picker rewrites `preset` (or the colour
     tokens) and knows nothing about templates, so a bare preset string lost the
     template on the next save. A key it never touches cannot be lost. */
  function templateSpec(id) {
    var t = null;
    STORE_TEMPLATES.forEach(function (x) { if (x.id === id) t = x; });
    return t;
  }
  function templateMarker(id) {
    var t = templateSpec(id);
    return t && t.marker ? t.marker : null;
  }
  /* Every stored spelling the runtime accepts for this template. The runtime's
     isWigMaster() takes wig / wigs / wig-master / wigmaster and isWigStarter()
     takes wig-starter / wigstarter, so a store written by an older form (the
     live velora store carries template:"wig") must still read back as its
     template instead of being treated as markerless and stripped on save. */
  function templateMarkers(t) {
    var list = t && t.markers ? t.markers.slice() : [];
    if (t && t.marker && list.indexOf(t.marker) === -1) list.push(t.marker);
    return list;
  }
  /* Which template a stored theme claims, or null. Object themes only: a bare
     preset string can never have carried a marker. */
  function currentTemplateId(theme) {
    var raw = theme;
    /* A theme can arrive as a jsonb object or as the JSON string some older rows
       hold. Read the marker off the object itself: gating this on the theme
       being a *palette* meant a preset store carrying {preset, template} read
       as "no template", and the next save stripped the marker it still had. */
    if (typeof raw === "string" && raw.trim().charAt(0) === "{") {
      try { raw = JSON.parse(raw); } catch (e) { raw = null; }
    }
    if (!raw || typeof raw !== "object") return null;
    var m = String(raw.template == null ? "" : raw.template).trim().toLowerCase();
    if (!m) return null;
    var found = null;
    STORE_TEMPLATES.forEach(function (t) { if (t.marker && templateMarkers(t).indexOf(m) !== -1) found = t.id; });
    return found;
  }
  /* Write (or strip) the marker without disturbing a single colour key. Called
     on every save that knows which template the store is on, so picking a
     different colour preset keeps the template and picking Starter or Skincare
     actively removes it instead of leaving a wig marker on a non-wig store. */
  function withTemplate(theme, templateId) {
    var mark = templateMarker(templateId);
    var parts = themeParts(theme);
    var base;
    if (parts.kind === "palette") {
      var pr = parts.raw;
      if (typeof pr === "string" && pr.charAt(0) === "{") { try { pr = JSON.parse(pr); } catch (e) { pr = null; } }
      base = Object.assign({}, pr && typeof pr === "object" ? pr : {});
    } else if (parts.kind === "preset" && parts.id && parts.raw) {
      /* Keep an object theme object-shaped: a preset store can also carry
         palette / hero / marker keys beside the id, and rewriting it to the
         bare id would drop them on a save that only switched template. */
      /* The column is text, so raw is normally a JSON string: parse it, or
         every other key (copy, blankCopy, icons) is lost on save. */
      base = Object.assign({}, themeObject(parts.raw) || { preset: parts.id });
    } else {
      /* No theme set at all. themeParts() fills in the first preset as a display
         default; carrying that here would stamp a design on a store that has
         deliberately never had one. */
      base = {};
    }
    var keys = Object.keys(base).filter(function (k) { return k !== "template"; });
    if (!mark) {
      if (!keys.length) return theme == null ? null : theme;
      if (keys.length === 1 && keys[0] === "preset") return base.preset;
      delete base.template;
      return base;
    }
    var out = Object.assign({}, base, { template: mark });
    return out;
  }
  /* stores.theme is a postgres `text` column (database/migration_006_stores.sql),
     so the value that goes to the database is a STRING. A theme with a template
     marker is always an object, and an object is written as its JSON text,
     never flattened to a bare preset name: a bare string cannot carry a marker,
     and it is exactly the shape that used to lose the template on the next
     save. A bare preset id (no marker, no extra keys) is a valid theme on its
     own and is passed through as-is. */
  function themeColumn(theme) {
    if (theme == null) return null;
    if (typeof theme === "string") return theme;
    try { return JSON.stringify(theme); } catch (e) { return null; }
  }
  /* The tier a save should write for the chosen template.
       - Wig Growth is the master and only renders on Growth: its picker is
         locked to Growth (lockTier), because a starter store carrying the
         master marker would silently render the standard layout.
       - Wig Starter has a FLOOR of Starter, not a lock. Its runtime gate needs
         tier starter, but a store already on Growth is never downgraded on the
         owner's behalf: Starter is the minimum written, and Growth is kept (the
         settings note tells the owner the starter design needs Starter tier). */
  function templateTierFor(tpl, currentTier) {
    var rank = { starter: 0, growth: 1 };
    var cur = String(currentTier == null ? "" : currentTier).trim();
    if (!tpl || !tpl.minTier) return cur || null;
    if (tpl.lockTier) return tpl.minTier;
    if (!cur || rank[cur] == null || rank[cur] < rank[tpl.minTier]) return tpl.minTier;
    return cur;
  }
  var STOCK_STATES = ["in_stock", "low_stock", "sold_out"];
  var storesState = { ready: false, error: "", activeId: null };
  var activeStoreReviews = [];
  cache.stores = []; cache.storeProducts = []; cache.storeMembers = [];

  /* The shared storefront runtime is a separate deployment from the marketing
     site. New stores are database-backed at /s/<slug>; no per-store site build. */
  var STORE_RUNTIME_BASE = "https://anaxx-storefront-preview.pages.dev";
  function storePreviewUrl(slug, productId) {
    var u = runtimeLiveUrl(slug);
    if (productId) u += "#p-" + encodeURIComponent(productId);
    return u;
  }
  /* A saved external live_url still wins. Missing legacy URLs fall back to the
     shared runtime rather than the retired static /store.html renderer. */
  function storeOpenUrl(s) {
    if (!s) return "";
    var live = (s.live_url || "").trim();
    var u = live || runtimeLiveUrl(s.slug);
    /* A draft store is only served behind ?preview=1, and the address saved at
       creation is the bare one, so every runtime link on an unpublished store
       carries the flag (an exempted or hand-registered address is left alone). */
    if ((s.status || "draft") !== "live" && isRuntimeUrl(u) && !/[?&]preview=1/.test(u)) {
      u += (u.indexOf("?") === -1 ? "?" : "&") + "preview=1";
    }
    return u;
  }
  /* The canonical public address of a store the shared runtime serves. This is
     what gets written to stores.live_url on create, and rewritten when the slug
     changes: no build and no deploy, because the runtime resolves /s/<slug>
     straight from the database. */
  function runtimeLiveUrl(slug) {
    return storeRuntimeOrigin() + "/s/" + encodeURIComponent(slug || "");
  }
  /* Is this live_url one we maintain (the shared runtime), or a site someone
     registered by hand? Only runtime URLs are safe to rewrite or to add the
     draft preview flag to. */
  function isRuntimeUrl(url) {
    var u = String(url || "").trim();
    return !!u && u.indexOf(storeRuntimeOrigin() + "/s/") === 0;
  }
  /* The Live store link panel. A runtime URL is the live store; anything else
     is somebody's hand-registered site and must never be shown as if the
     runtime served it, because the two can drift apart and the panel was the
     only place the owner could see it. */
  function liveLinkPanelHtml(s) {
    var live = (s.live_url || "").trim();
    if (!live) {
      return '<span class="hint" id="st-live-url">No live link yet. Saving will set it to <code>' +
        esc(runtimeLiveUrl(s.slug)) + "</code>.</span>";
    }
    if (isRuntimeUrl(live)) {
      return '<span class="hint" id="st-live-url">Live store: <code>' + esc(live) + "</code></span>";
    }
    return '<span class="hint" id="st-live-url"><strong>Legacy external link:</strong> <code>' + esc(live) +
      "</code>. This is a hand-registered address, not the shared runtime, so it does not follow the slug. " +
      "Changing the slug replaces it with <code>" + esc(runtimeLiveUrl(s.slug)) + "</code>.</span>";
  }

  /* The link that actually opens right now. A draft on the runtime needs
     ?preview=1; a published store (or an external site) opens as-is. */
  function storeViewUrl(s) {
    if (!s) return "";
    var base = (s.live_url || "").trim() || runtimeLiveUrl(s.slug);
    if ((s.status || "draft") === "live" || !isRuntimeUrl(base)) return base;
    return base + (base.indexOf("?") === -1 ? "?preview=1" : "&preview=1");
  }
  /* Preview opens the shared runtime at /s/<slug>. A store that is not live
     needs ?preview=1 or the runtime will not show it; a live store opens
     exactly as the public sees it. Always a new tab. Same origin when we
     are running on the live site, so previews stay local (same rule as
     vendorPortalUrl below). */
  function storeRuntimeOrigin() {
    // The shared runtime is a SEPARATE deployment from this admin. Using the
    // admin's own origin here is wrong: anaxx-commerce.pages.dev/s/<slug>
    // falls through to the marketing page, so preview opened the home page
    // instead of the store. Anaxx Commerce has no /s/ route of its own.
    var override = (window.STOREFRONT_RUNTIME_ORIGIN || "").trim();
    if (override) return override.replace(/\/+$/, "");
    return STORE_RUNTIME_BASE;
  }
  function openPreview(s, productId) {
    if (!s || !s.slug) return toast("This store has no slug yet. Save it first.");
    var u = storeRuntimeOrigin() + "/s/" + encodeURIComponent(s.slug);
    if ((s.status || "draft") !== "live") u += "?preview=1";
    if (productId) u += "#p-" + encodeURIComponent(productId);
    window.open(u, "_blank", "noopener");
  }
  /* status pill: one tap flips draft <-> live (archived restores to draft) */
  /* Tier, as a small badge in the list. starter/growth decide what the store's
     build covers, and until now it was only visible after opening the store,
     so "which one is the growth store?" needed a click per row. */
  function tierPill(s) {
    var t = String(s.tier || "").trim().toLowerCase();
    if (!t) return '<span class="badge badge-tier is-none" title="No tier set on this store">no tier</span>';
    return '<span class="badge badge-tier is-' + esc(t) + '" title="Store tier">' + esc(t) + "</span>";
  }
  /* Two stores can carry the same name (neria-skin and neria-skin-starter both
     read "Neria Skin"), which makes the list and every client conversation
     ambiguous. Flag the clash instead of hiding it. */
  function duplicateNameCount(name) {
    var n = String(name || "").trim().toLowerCase();
    if (!n) return 0;
    return (cache.stores || []).filter(function (x) { return String(x.name || "").trim().toLowerCase() === n; }).length;
  }
  /* Flag a runtime URL that points at a different store slug, so the owner
     can correct a cross-store link before sharing it. */
  function liveUrlMismatch(s) {
    var live = String((s && s.live_url) || "").trim();
    if (!live) return "";
    if (live === runtimeLiveUrl(s.slug)) return "";
    if (isRuntimeUrl(live)) return "This store's live link points at a different runtime store (" + live + ").";
    return "";
  }
  function statusPill(s) {
    var st = s.status || "draft";
    if (st === "archived") {
      return '<span class="status-pill is-archived" aria-label="Archived store"><span class="status-pill-indicator"><span class="status-dot" aria-hidden="true"></span></span><span class="status-pill-copy"><strong>Archived</strong><small>Not publicly visible</small></span></span>';
    }
    var live = st === "live";
    return '<button type="button" class="status-pill ' + (live ? "is-live" : "is-draft") +
      '" data-sact="toggle" data-id="' + esc(s.id) + '" aria-pressed="' + (live ? "true" : "false") +
      '" aria-label="' + (live ? "Live. Store is public. Unpublish this store." : "Draft. Store is private. Publish this store.") +
      '" title="' + (live ? "Unpublish this store (back to draft)" : "Publish this store so the public can see it") + '">' +
      '<span class="status-pill-indicator"><span class="status-dot" aria-hidden="true"></span></span>' +
      '<span class="status-pill-copy"><strong>' + (live ? "Live" : "Draft") + '</strong><small>' + (live ? "Public storefront" : "Not public yet") + '</small></span>' +
      '<span class="status-pill-action">' + (live ? "Unpublish" : "Publish") + '</span>' +
      "</button>";
  }

  function storeSlug(name) {
    return String(name || "").toLowerCase().trim()
      .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60);
  }
  /* Slug rules: lowercase letters, digits and hyphens only. The value is
     suggested from the name, but typed input is validated — never silently
     rewritten — so a paste with spaces or capitals is refused, not mangled. */
  var SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
  function slugIssue(raw) {
    var v = String(raw == null ? "" : raw).trim();
    if (!v) return "A slug is required.";
    if (!SLUG_RE.test(v)) return "Use lowercase letters, digits and hyphens only (e.g. glow-beauty).";
    return "";
  }
  /* Is this slug already used by another store? The admin sees every row
     (RLS: is_admin), so the answer is complete — but the insert still
     re-checks through the unique constraint, because this read is racy. */
  async function slugTaken(slug, excludeId) {
    var q = db.from("stores").select("id").eq("slug", slug);
    if (excludeId) q = q.neq("id", excludeId);
    var r = await q.limit(1);
    if (r.error) throw new Error(r.error.message || "the slug check failed.");
    return !!(r.data && r.data.length);
  }
  function setSlugCheck(id, state, msg) {
    var el = $("#" + id); if (!el) return;
    if (state === "clear") { el.style.display = "none"; el.textContent = ""; return; }
    el.className = "alert " + (state === "ok" ? "alert-ok" : state === "busy" ? "alert-warn" : "alert-error");
    el.textContent = msg;
    el.style.display = "";
  }
  /* Debounced availability line under the slug field. */
  function wireSlugCheck(inputId, checkId, excludeId) {
    var input = $(inputId); if (!input) return;
    var timer = null, run = 0;
    input.addEventListener("input", function () {
      var slug = input.value.trim();
      clearTimeout(timer);
      if (!slug || !SLUG_RE.test(slug)) { setSlugCheck(checkId, "clear"); return; }
      setSlugCheck(checkId, "busy", "Checking that slug…");
      var my = ++run;
      timer = setTimeout(async function () {
        try {
          var taken = await slugTaken(slug, excludeId);
          if (my !== run) return;
          if (taken) setSlugCheck(checkId, "err", "That slug is already taken.");
          else setSlugCheck(checkId, "ok", "That slug is available.");
        } catch (e) {
          /* the check is advisory — submit re-checks and reports properly */
          if (my === run) setSlugCheck(checkId, "clear");
        }
      }, 350);
    });
  }
  /* A duplicate slug arrives as Postgres 23505, never as a friendly string. */
  function isDuplicateSlug(err) {
    return !!(err && (err.code === "23505" || /duplicate key|unique/i.test(err.message || "")));
  }
  function money(v, cur) {
    if (v === null || v === undefined || v === "") return "—";
    var n = Number(v);
    if (isNaN(n)) return esc(String(v));
    var c = cur || "NGN";
    var sym = c === "NGN" ? "\u20a6" : esc(c) + " ";
    return sym + n.toLocaleString("en-NG", { minimumFractionDigits: 0, maximumFractionDigits: 2 });
  }
  function storeStatusBadge(s) {
    var cls = s === "live" ? "badge-new" : s === "draft" ? "badge-draft" : "badge-hidden";
    return '<span class="badge ' + cls + '">' + esc(s) + "</span>";
  }
  function stockBadge(s) {
    var v = s || "in_stock";
    if (v === "sold_out") return '<span class="badge badge-hidden">sold out</span>';
    if (v === "low_stock") return '<span class="badge badge-draft">low stock</span>';
    return '<span class="hint">in stock</span>';
  }

  /* Store social and pickup columns are part of the current schema (migration_010).
     Keep the fallback query for resilience if an older or partially restored
     database is ever connected, without blocking the core Stores view. */
  var STORE_OPTIONAL_COLUMNS = "instagram_url,tiktok_url,facebook_url,x_url,pickup_line,pickup_note";
  var adminRefreshRunning = false;
  /* Keep the visual picker and editable hex field in sync, including dynamically rendered palette editors. */
  document.addEventListener("input", function (e) {
    var el = e.target;
    if (!el || !el.id) return;
    var match = el.id.match(/^(.*-c-(?:navy|bg|surface|amber|line))(?:-hex)?$/);
    if (!match) return;
    var picker = document.getElementById(match[1]);
    var code = document.getElementById(match[1] + "-hex");
    if (!picker || !code) return;
    if (el === code) {
      var value = code.value.trim();
      if (/^#[0-9a-fA-F]{6}$/.test(value)) picker.value = value;
    } else {
      code.value = picker.value.toUpperCase();
    }
  }, true);
  document.addEventListener("input", function(e){var f=e.target&&e.target.closest?e.target.closest("form"):null;if(f)f.dataset.dirty="1";}, true);
  document.addEventListener("change", function(e){var f=e.target&&e.target.closest?e.target.closest("form"):null;if(f)f.dataset.dirty="1";}, true);
  document.addEventListener("reset", function(e){var f=e.target;if(f&&f.tagName==="FORM")f.dataset.dirty="0";}, true);
  var storeColumnsOptional = true;
  var STORE_BASE_COLUMNS = "id,name,slug,status,owner_email,whatsapp_number,tagline,logo_url,theme,currency,live_url,repo_url,cloudflare_project,customer_name,tier,notes,created_at,store_products(count)";

  async function loadStores() {
    var res;
    if (storeColumnsOptional) {
      res = await db.from("stores")
        .select(STORE_BASE_COLUMNS + "," + STORE_OPTIONAL_COLUMNS)
        .order("created_at", { ascending: false });
      /* If an older or partially restored database lacks optional social/pickup
         columns, remember that and retry with the guaranteed base columns. */
      if (res.error) storeColumnsOptional = false;
    }
    if (!storeColumnsOptional) {
      res = await db.from("stores")
        .select(STORE_BASE_COLUMNS)
        .order("created_at", { ascending: false });
    }
    if (res.error) {
      /* One retry before giving up: a load that races the session being
         restored, or a request the browser aborts mid-flight, used to leave the
         Stores view claiming the tables do not exist, which is a false and
         alarming message about the whole database. */
      await new Promise(function (r) { setTimeout(r, 800); });
      res = await db.from("stores")
        .select(storeColumnsOptional ? STORE_BASE_COLUMNS + "," + STORE_OPTIONAL_COLUMNS : STORE_BASE_COLUMNS)
        .order("created_at", { ascending: false });
    }
    if (res.error) {
      storesState.ready = false;
      storesState.error = res.error.message || res.error.details || res.error.hint || "the request failed";
      cache.stores = [];
      return;
    }
    storesState.ready = true;
    storesState.error = "";
    cache.stores = (res.data || []).map(function (r) {
      r.product_count = (r.store_products && r.store_products[0] && r.store_products[0].count) || 0;
      delete r.store_products;
      return r;
    });
    /* vendor logins: a separate tolerant query, so a missing
       store_members table never breaks the whole Stores view */
    try {
      var vm = await db.from("store_members").select("id,store_id,email,user_id");
      cache.storeMembers = vm.error ? [] : (vm.data || []);
    } catch (e) { cache.storeMembers = []; }
    try {
      var vp = await db.from("vendor_contact_profiles").select("store_id,full_name,contact_email,whatsapp_number,country,city");
      cache.vendorContacts = vp.error ? [] : (vp.data || []);
    } catch (e) { cache.vendorContacts = []; }
    /* The view can be opened while this fetch is still in flight; repaint it
       now that the rows are here instead of leaving the "not in this database"
       empty state up until something else happens to re-render. */
    if (currentView === "stores") renderStores();
  }

  function renderStores() {
    var el = $("#stores-list"); if (!el) return;
    if (!storesState.ready) {
      el.innerHTML = '<tr><td colspan="4"><div class="empty"><strong>The store list could not be loaded.</strong><br>Check the connection, admin permissions and database response below. Do not recreate or rerun the original store migration on the live database.<br><span class="hint">' + esc(storesState.error) + "</span></div></td></tr>";
      return;
    }
    if (!cache.stores.length) {
      el.innerHTML = '<tr><td colspan="4"><div class="empty">No stores yet. Tap “New store” to add your first vendor storefront.</div></td></tr>';
      return;
    }
    el.innerHTML = cache.stores.map(function (s) {
      var mem = (cache.storeMembers || []).filter(function (m) { return m.store_id === s.id; });
      var memLine = mem.length
        ? '<br><span class="hint">vendor login: ' + esc(mem[0].email) + (mem[0].user_id ? "" : " (not signed up yet)") + (mem.length > 1 ? " +" + (mem.length - 1) : "") + "</span>"
        : '<br><span class="hint">no vendor login</span>';
      var vp = (cache.vendorContacts || []).filter(function(p){return p.store_id===s.id;})[0];
      var profileFields = vp ? [vp.full_name,vp.contact_email,vp.whatsapp_number,vp.country,vp.city] : [];
      var profileComplete = profileFields.length===5 && profileFields.every(function(v){return String(v||"").trim().length>0;});
      var profileLine = '<br><span class="hint">vendor profile: ' + (profileComplete ? "complete" : (vp ? "incomplete" : "not submitted")) + '</span>';
      var liveUrl = (s.live_url || "").trim();
      /* A hand-registered address is marked, never dressed up as the live
         store, so the owner can spot a mismatched link before sharing it. */
      var where = liveUrl
        ? '<br><a class="hint store-live-link" href="' + esc(liveUrl) + '" target="_blank" rel="noopener">' + esc(liveUrl.replace(/^https?:\/\//, "")) + "</a>" +
          (isRuntimeUrl(liveUrl) ? "" : ' <span class="hint">(legacy external)</span>')
        : '<br><span class="hint">no live link yet</span>';
      var dupN = duplicateNameCount(s.name);
      var mism = liveUrlMismatch(s);
      return '<tr><td><strong>' + esc(s.name) + '</strong> ' + tierPill(s) +
        (dupN > 1 ? ' <span class="badge badge-dup" title="Another store has exactly this name">duplicate name</span>' : "") +
        (mism ? ' <span class="badge badge-dup" title="' + esc(mism) + '">check live link</span>' : "") +
        '<br><code class="hint">' + esc(s.slug) + "</code>" +
        (s.customer_name ? '<br><span class="hint">' + esc(s.customer_name) + "</span>" : "") +
        (s.owner_email ? '<br><span class="hint">' + esc(s.owner_email) + "</span>" : "") + where + memLine + profileLine +
        "</td><td>" + statusPill(s) +
        "</td><td>" + s.product_count +
        '</td><td><div class="row-actions">' +
        (liveUrl
          ? '<button class="btn btn-outline btn-sm" data-sact="live" data-id="' + esc(s.id) + '">Open site</button>'
          : "") +
        '<button class="btn btn-outline btn-sm" data-sact="open" data-id="' + esc(s.id) + '">Manage</button>' +
        '<button class="btn btn-ghost btn-sm" data-sact="copy" data-id="' + esc(s.id) + '">Copy link</button>' +
        '<button class="btn btn-ghost btn-sm" data-sact="edit" data-id="' + esc(s.id) + '">Edit</button>' +
        '<button class="btn btn-ghost btn-sm" data-sact="archive" data-id="' + esc(s.id) + '">' + (s.status === "archived" ? "Restore" : "Archive") + "</button></div></td></tr>";
    }).join("");
    $$("button[data-sact]", el).forEach(function (b) {
      b.addEventListener("click", async function () {
        var id = b.getAttribute("data-id"), act = b.getAttribute("data-sact");
        var s = cache.stores.filter(function (x) { return x.id === id; })[0];
        if (!s) return;
        if (act === "preview") return openPreview(s, null);
        if (act === "live") return window.open(storeOpenUrl(s), "_blank", "noopener");
        if (act === "copy") return copyText(storeOpenUrl(s), b);
        if (act === "open") { storesState.activeId = id; return switchView("store-detail"); }
        if (act === "edit") return storeForm(s);
        if (act !== "toggle" && act !== "archive") return;
        b.disabled = true;
        try {
          if (act === "toggle") {
            var next = s.status === "live" ? "draft" : "live";
            var r = await db.from("stores").update({ status: next }).eq("id", id).select("id");
            if (r.error) throw r.error;
            if (!r.data || !r.data.length) throw new Error("No store status changed. Reload and try again.");
            await loadStores();
            if (storesState.activeId === id && $("#store-summary")) await renderStoreDetail();
            renderStores();
            toast(next === "live"
              ? "“" + s.name + "” is live. Anyone with the link can now see it."
              : "“" + s.name + "” back to draft. The public can no longer see it; your preview still works.");
          } else {
            var nxt = s.status === "archived" ? "draft" : "archived";
            var r2 = await db.from("stores").update({ status: nxt }).eq("id", id).select("id");
            if (r2.error) throw r2.error;
            if (!r2.data || !r2.data.length) throw new Error("No store status changed. Reload and try again.");
            await loadStores(); renderStores();
            toast(nxt === "archived" ? "Store archived — it is no longer public." : "Store restored as a draft.");
          }
        } catch (err) {
          toast("Could not update the store: " + ((err && err.message) || "network error"));
        } finally {
          b.disabled = false;
        }
      });
    });
  }

  function storeThemeDetails(themeRaw) {
    var theme = {};
    var raw = typeof themeRaw === "string" ? themeRaw : "";
    if (themeRaw && typeof themeRaw === "object") theme = themeRaw;
    else if (raw.trim().charAt(0) === "{") {
      try { theme = JSON.parse(raw); } catch (e) { theme = {}; }
    }
    var preset = typeof theme.preset === "string" ? theme.preset : "";
    var template = typeof theme.template === "string" ? theme.template : "";
    var hero = [theme.hero_image_center_url, theme.hero_image_url, theme.hero_image_left_url, theme.hero_image_right_url].filter(function (v) { return typeof v === "string" && v.trim(); })[0] || "";
    var keys = Object.keys(theme);
    var label = [preset, template].filter(Boolean).join(" · ") || (keys.length ? "Saved settings" : "No custom theme");
    var pretty = keys.length ? JSON.stringify(theme, null, 2) : (raw || "No theme settings saved.");
    return '<details class="store-theme-details">' +
      '<summary>Theme settings <span>' + esc(label) + '</span>' +
        '<span class="store-theme-details__flag' + (hero ? " is-on" : "") + '">' +
          (hero ? "Hero image uploaded" : "No hero image") + '</span></summary>' +
      '<div class="store-theme-details__body">' +
        '<p class="store-theme-details__hero">' +
          (hero
            ? '<img class="store-hero-thumb" src="' + esc(hero) + '" alt="" loading="lazy" decoding="async">'
            : '') +
          '<span>' + (hero ? 'A hero image is uploaded for this store.' : 'No hero image uploaded. The template uses its own default artwork.') + '</span>' +
        '</p>' +
        '<details class="store-theme-details__raw"><summary>View saved theme data</summary><pre>' + esc(pretty) + '</pre></details>' +
      '</div>' +
    '</details>';
  }


  /* ---------- Private vendor contact profile ---------- */
  function supportWhatsAppHref(value) {
    var digits = String(value || "").replace(/[^\\d]/g, "");
    return digits.length >= 7 ? "https://wa.me/" + digits : "";
  }
  async function renderStoreContactProfile(store) {
    var el = $("#store-contact-body");
    if (!el) return;
    var r = await db.from("vendor_contact_profiles").select("*").eq("store_id", store.id).maybeSingle();
    if (r.error) {
      el.innerHTML = '<div class="empty">Could not load private contact profile: ' + esc(r.error.message) + '</div>';
      return;
    }
    var p = r.data;
    if (!p || !(p.full_name || p.contact_email || p.whatsapp_number)) {
      el.innerHTML = '<div class="empty">Vendor has not completed their private contact profile yet. Their vendor login email is ' + esc(store.owner_email || "not recorded") + '.</div>';
      return;
    }
    var wa = supportWhatsAppHref(p.whatsapp_number);
    var email = String(p.contact_email || "").trim();
    el.innerHTML = '<div class="store-contact-grid">' +
      '<div><span class="hint">Full name</span><strong>' + esc(p.full_name || "Not provided") + '</strong></div>' +
      '<div><span class="hint">Contact email</span><strong>' + (email ? '<a href="mailto:' + esc(email) + '">' + esc(email) + '</a>' : "Not provided") + '</strong></div>' +
      '<div><span class="hint">WhatsApp</span><strong>' + (wa ? '<a href="' + esc(wa) + '" target="_blank" rel="noopener">' + esc(p.whatsapp_number) + ' · Open chat</a>' : esc(p.whatsapp_number || "Not provided")) + '</strong></div>' +
      '<div><span class="hint">Alternative phone</span><strong>' + esc(p.alternate_phone || "Not provided") + '</strong></div>' +
      '<div><span class="hint">Location</span><strong>' + esc([p.city,p.country].filter(Boolean).join(", ") || "Not provided") + '</strong></div>' +
      '<div><span class="hint">Preferred contact</span><strong>' + esc(p.preferred_contact_method || "Not specified") + '</strong></div>' +
      '</div><p class="hint">Updated ' + esc(intakeDate(p.updated_at)) + '. These details are private and separate from the storefront order contact.</p>';
  }

  /* ---------- Vendor Support Desk ---------- */
  async function loadSupportTickets() {
    try {
      var res = await db.from("vendor_support_tickets").select("id,reference,store_id,category,subject,description,attachment_urls,priority,status,created_at,updated_at,stores(name,slug),vendor_support_messages(id,author_role,created_at)")
        .order("updated_at", {ascending:false}).limit(300);
      if (res.error) throw res.error;
      cache.supportTickets = res.data || [];
      cache.supportTicketsError = "";
    } catch (err) {
      cache.supportTickets = [];
      cache.supportTicketsError = err.message || "The vendor support inbox could not be loaded.";
    }
  }
  function renderSupportTickets() {
    var el = $("#support-list"); if (!el) return;
    if (cache.supportTicketsError) {
      el.innerHTML = '<tr><td colspan="6"><div class="empty">Could not load vendor support: ' + esc(cache.supportTicketsError) + '</div></td></tr>';
      return;
    }
    var status = $("#support-status-filter") ? $("#support-status-filter").value : "all";
    var priority = $("#support-priority-filter") ? $("#support-priority-filter").value : "all";
    var store = $("#support-store-filter") ? $("#support-store-filter").value : "all";
    var category = $("#support-category-filter") ? $("#support-category-filter").value : "all";
    var rows = cache.supportTickets.filter(function(t){return (status==="all"||t.status===status)&&(priority==="all"||t.priority===priority)&&(store==="all"||t.store_id===store)&&(category==="all"||t.category===category);});
    if (!rows.length) { el.innerHTML = '<tr><td colspan="6"><div class="empty">No vendor support requests in this view.</div></td></tr>'; return; }
    el.innerHTML = rows.map(function(t){
      return '<tr><td><strong>' + esc(t.reference) + '</strong><br><span class="hint">' + esc(t.stores && t.stores.name || "Store unavailable") + '</span></td>' +
        '<td><strong>' + esc(t.subject) + '</strong><br><span class="hint">' + esc(t.category) + ' · ' + ((t.vendor_support_messages||[]).length) + ' messages</span></td>' +
        '<td>' + esc(t.priority) + '</td><td>' + esc(t.status.replace(/_/g," ")) + '</td><td>' + esc(intakeDate(t.updated_at)) + '</td>' +
        '<td><button class="btn btn-outline btn-sm" type="button" data-support-open="' + esc(t.id) + '">Open</button></td></tr>';
    }).join("");
    $$("button[data-support-open]",el).forEach(function(b){b.addEventListener("click",function(){openSupportTicket(b.getAttribute("data-support-open"));});});
  }
  async function openSupportTicket(id) {
    var t=cache.supportTickets.filter(function(x){return x.id===id;})[0]; if(!t)return;
    var [messages,contact]=await Promise.all([
      db.from("vendor_support_messages").select("id,author_role,message,created_at").eq("ticket_id",id).order("created_at",{ascending:true}),
      db.from("vendor_contact_profiles").select("full_name,contact_email,whatsapp_number").eq("store_id",t.store_id).maybeSingle()
    ]);
    if(messages.error) return toast("Could not load conversation: "+messages.error.message);
    var p=contact.data||{}, wa=supportWhatsAppHref(p.whatsapp_number);
    var thread=(messages.data||[]).map(function(m){return '<div class="care-message"><strong>'+ (m.author_role==="admin"?"Anaxx":"Vendor") +'</strong><p>'+esc(m.message)+'</p><span class="hint">'+esc(intakeDate(m.created_at))+'</span></div>';}).join("");
    var attachments="";
    for(var ai=0;ai<(t.attachment_urls||[]).length;ai++){var signed=await db.storage.from("vendor-support").createSignedUrl(t.attachment_urls[ai],3600);if(!signed.error&&signed.data&&signed.data.signedUrl)attachments+='<p><a href="'+esc(signed.data.signedUrl)+'" target="_blank" rel="noopener">Open supporting image '+(ai+1)+'</a></p>';}
    openModal("Vendor support · "+t.reference,
      '<p><strong>Store:</strong> '+esc(t.stores&&t.stores.name||"Unknown")+'</p>'+
      '<p><strong>Contact:</strong> '+esc(p.full_name||"Not provided")+' · '+(p.contact_email?'<a href="mailto:'+esc(p.contact_email)+'">'+esc(p.contact_email)+'</a>':"No email")+' · '+(wa?'<a href="'+esc(wa)+'" target="_blank" rel="noopener">WhatsApp</a>':"No WhatsApp")+'</p>'+
      '<p><strong>Category:</strong> '+esc(t.category)+' · <strong>Received:</strong> '+esc(intakeDate(t.created_at))+'</p>'+
      '<div class="care-thread"><h4>'+esc(t.subject)+'</h4><p>'+esc(t.description)+'</p>'+attachments+thread+'</div>'+
      '<form id="support-reply-form"><div class="two-col"><div class="field"><label for="support-priority">Priority</label><select id="support-priority">'+["low","normal","high","urgent"].map(function(v){return '<option value="'+v+'"'+(t.priority===v?" selected":"")+'>'+v+'</option>';}).join("")+'</select></div>'+
      '<div class="field"><label for="support-status">Status</label><select id="support-status">'+["open","in_progress","waiting_vendor","resolved","closed"].map(function(v){return '<option value="'+v+'"'+(t.status===v?" selected":"")+'>'+v.replace(/_/g," ")+'</option>';}).join("")+'</select></div></div>'+
      '<div class="field"><label for="support-reply">Reply to vendor</label><textarea id="support-reply" rows="4" maxlength="8000" placeholder="Write a response or leave blank to update status only."></textarea></div>'+
      '<div class="modal-actions"><button type="button" class="btn btn-ghost" id="support-close">Close</button><button type="submit" class="btn btn-primary">Save and reply</button></div></form>');
    $("#support-close").addEventListener("click",closeModal);
    $("#support-reply-form").addEventListener("submit",async function(e){
      e.preventDefault(); var btn=$("#support-reply-form").querySelector(".btn-primary");btn.disabled=true;
      try{
        var status=$("#support-status").value, priority=$("#support-priority").value, msg=$("#support-reply").value.trim();
        var upd=await db.from("vendor_support_tickets").update({status:status,priority:priority,updated_at:new Date().toISOString()}).eq("id",id).select("id");
        if(upd.error||!upd.data||!upd.data.length)throw upd.error||new Error("Ticket update was not saved.");
        if(msg){var ins=await db.from("vendor_support_messages").insert({ticket_id:id,author_id:user.id,author_role:"admin",message:msg});if(ins.error)throw ins.error;}
        closeModal();await loadSupportTickets();renderSupportTickets();toast(msg?"Reply sent and ticket updated.":"Ticket updated.");
      }catch(err){toast("Could not save support update: "+((err&&err.message)||"unknown error"));btn.disabled=false;}
    });
  }

  /* ---------- Anaxx-managed customer reviews ---------- */
  function storeReviewStars(rating) {
    return '<span class="store-review-stars" role="img" aria-label="' + (rating == null ? 'No rating supplied' : String(rating) + ' out of 5 stars') + '">' +
      [1,2,3,4,5].map(function(n){return '<svg viewBox="0 0 24 24" aria-hidden="true" class="' + (rating != null && n <= rating ? 'is-rated' : '') + '"><path d="M12 2.35 14.96 8.34 21.57 9.3 16.78 13.97 17.91 20.58 12 17.47 6.09 20.58 7.22 13.97 2.43 9.3 9.04 8.34 12 2.35Z"/></svg>';}).join('') +
      '</span>';
  }

  async function loadStoreReviews(store) {
    var list = $("#store-reviews-list");
    if (list) list.innerHTML = '<div class="empty">Loading customer reviews…</div>';
    var res;
    try {
      res = await db.from("store_reviews").select("*").eq("store_id", store.id)
        .order("sort_order", { ascending: true }).order("created_at", { ascending: false });
    } catch (err) {
      activeStoreReviews = [];
      if (list) list.innerHTML = '<div class="empty">Could not load customer reviews: ' + esc(err.message || "network error") + '</div>';
      return;
    }
    if (res.error) {
      activeStoreReviews = [];
      if (list) list.innerHTML = '<div class="empty">Could not load customer reviews: ' + esc(res.error.message) + '</div>';
      return;
    }
    activeStoreReviews = res.data || [];
    renderStoreReviews(store);
  }

  function resetStoreReviewForm() {
    var form = $("#store-review-form");
    if (!form) return;
    form.reset();
    $("#store-review-id").value = "";
    $("#store-review-existing-photo").value = "";
    $("#store-review-cancel").hidden = true;
    $("#store-review-save").textContent = "Save review";
    form.dataset.dirty = "0";
  }

  function renderStoreReviews(store) {
    var list = $("#store-reviews-list");
    var form = $("#store-review-form");
    if (!list || !form) return;
    if (!activeStoreReviews.length) {
      list.innerHTML = '<div class="empty">No customer reviews have been entered for this store. Add one only after receiving real feedback and permission.</div>';
      return;
    }
    list.innerHTML = activeStoreReviews.map(function(r) {
      var status = r.status === "published" && r.permission_confirmed ? "Published" : "Draft";
      var photo = r.photo_url ? '<img class="store-review-photo" src="' + esc(r.photo_url) + '" alt="">' : '';
      return '<article class="store-review-row">' + photo +
        '<div class="store-review-copy"><div class="store-review-top"><strong>' + esc(r.customer_name) + '</strong><span class="store-review-status ' + (status === "Published" ? 'is-live' : '') + '">' + status + '</span></div>' +
        (r.rating == null ? '<span class="hint">No rating supplied</span>' : storeReviewStars(r.rating)) +
        '<p>' + esc(r.quote) + '</p>' +
        '<span class="hint">' + (r.permission_confirmed ? 'Permission confirmed' : 'Permission not confirmed') + (r.review_date ? ' · ' + esc(r.review_date) : '') + '</span>' +
        '<div class="store-review-row-actions"><button type="button" class="btn btn-outline btn-sm" data-review-edit="' + esc(r.id) + '">Edit</button>' +
        '<button type="button" class="btn btn-ghost btn-sm" data-review-toggle="' + esc(r.id) + '">' + (r.status === "published" ? 'Unpublish' : 'Publish') + '</button>' +
        '<button type="button" class="btn btn-danger btn-sm" data-review-delete="' + esc(r.id) + '">Delete</button></div></div></article>';
    }).join("");

    $("[data-review-edit]", list).forEach(function(b){b.addEventListener("click",function(){
      var r=activeStoreReviews.find(function(x){return x.id===b.getAttribute("data-review-edit");});if(!r)return;
      $("#store-review-id").value=r.id;$("#store-review-name").value=r.customer_name||"";
      $("#store-review-quote").value=r.quote||"";$("#store-review-rating").value=r.rating==null?"":String(r.rating);
      $("#store-review-date").value=r.review_date||"";$("#store-review-existing-photo").value=r.photo_url||"";
      $("#store-review-permission").checked=!!r.permission_confirmed;$("#store-review-status").value=r.status||"draft";
      $("#store-review-photo").value="";$("#store-review-cancel").hidden=false;$("#store-review-save").textContent="Update review";
      form.dataset.dirty="0";form.scrollIntoView({behavior:"smooth",block:"start"});
    });});
    $("[data-review-toggle]", list).forEach(function(b){b.addEventListener("click",async function(){
      var r=activeStoreReviews.find(function(x){return x.id===b.getAttribute("data-review-toggle");});if(!r)return;
      var next=r.status==="published"?"draft":"published";
      if(next==="published"&&!r.permission_confirmed){toast("Confirm the customer's permission before publishing.");return;}
      b.disabled=true;
      try{var saved=await db.from("store_reviews").update({status:next}).eq("id",r.id).eq("store_id",store.id).select("id");if(saved.error)throw saved.error;if(!saved.data||!saved.data.length)throw new Error("The review status change was not confirmed.");await loadStoreReviews(store);toast(next==="published"?"Review published.":"Review unpublished.");}
      catch(err){b.disabled=false;toast("Could not update review: "+(err.message||"unknown error"));}
    });});
    $("[data-review-delete]", list).forEach(function(b){b.addEventListener("click",async function(){
      var r=activeStoreReviews.find(function(x){return x.id===b.getAttribute("data-review-delete");});if(!r)return;
      if(!window.confirm("Delete this customer review permanently?"))return;b.disabled=true;
      try{var del=await db.from("store_reviews").delete().eq("id",r.id).eq("store_id",store.id).select("id");if(del.error)throw del.error;if(!del.data||!del.data.length)throw new Error("The delete was not confirmed.");await loadStoreReviews(store);toast("Review deleted.");}
      catch(err){b.disabled=false;toast("Could not delete review: "+(err.message||"unknown error"));}
    });});
  }

  async function saveStoreReview(event) {
    event.preventDefault();
    var store=cache.stores.find(function(x){return x.id===storesState.activeId;});
    if(!store)return;
    var id=$("#store-review-id").value.trim();
    var customerName=$("#store-review-name").value.trim();
    var quote=$("#store-review-quote").value.trim();
    var ratingValue=$("#store-review-rating").value;
    var permission=$("#store-review-permission").checked;
    var status=$("#store-review-status").value;
    if(!customerName||!quote){toast("Enter the customer's name and their actual feedback.");return;}
    if(status==="published"&&!permission){toast("Confirm the customer's permission before publishing.");return;}
    var file=$("#store-review-photo").files&&$("#store-review-photo").files[0];
    var btn=$("#store-review-save");btn.disabled=true;
    try{
      var photoUrl=$("#store-review-existing-photo").value||null;
      if(file){
        if(!permission)throw new Error("Confirm the customer's permission to publish the photo before uploading it.");
        if(["image/jpeg","image/png","image/webp"].indexOf(file.type)===-1)throw new Error("Choose a JPG, PNG or WebP photo.");
        if(file.size>5*1024*1024)throw new Error("The photo must be no larger than 5 MB.");
        photoUrl=await uploadImage(file,"stores/"+store.slug+"/reviews");
      }
      var existing=activeStoreReviews.find(function(x){return x.id===id;});
      var row={store_id:store.id,customer_name:customerName,quote:quote,rating:ratingValue?Number(ratingValue):null,
        photo_url:photoUrl,review_date:$("#store-review-date").value||null,permission_confirmed:permission,
        status:status,sort_order:existing?existing.sort_order:activeStoreReviews.length,created_by:user.id};
      var saved=id
        ? await db.from("store_reviews").update(row).eq("id",id).eq("store_id",store.id).select("id")
        : await db.from("store_reviews").insert([row]).select("id");
      if(saved.error)throw saved.error;
      if(!saved.data||!saved.data.length)throw new Error("The review was not confirmed as saved.");
      resetStoreReviewForm();await loadStoreReviews(store);toast(status==="published"?"Review saved and published.":"Review saved as draft.");
    }catch(err){toast("Could not save review: "+(err.message||"unknown error"));}
    finally{btn.disabled=false;}
  }

  async function renderStoreDetail() {
    var s = cache.stores.filter(function (x) { return x.id === storesState.activeId; })[0];
    if (!s) { switchView("stores"); return; }
    $("#view-title").textContent = s.name;
    var meta = [];
    meta.push("<span>slug <code>" + esc(s.slug) + "</code></span>");
    meta.push("<span>" + esc(s.currency || "NGN") + "</span>");
    /* Theme JSON and uploaded-image URLs are deliberately kept out of the
       always-visible metadata row. The compact disclosure below exposes them
       only when the owner asks to inspect the saved configuration. */
    if (s.whatsapp_number) meta.push("<span>WhatsApp " + esc(s.whatsapp_number) + "</span>");
    if (s.owner_email) meta.push("<span>" + esc(s.owner_email) + "</span>");
    $("#store-summary").innerHTML =
      (s.logo_url ? '<img class="store-logo" src="' + esc(s.logo_url) + '" alt="">' : "") +
      '<div class="store-summary-txt"><strong>' + esc(s.name) + "</strong>" +
      (s.tagline ? '<span class="hint">' + esc(s.tagline) + "</span>" : "") +
      storeThemeDetails(s.theme) +
      '<div class="store-meta">' + meta.join("") + "</div></div>";
    updateStoreWhatsAppWarning(s, [], false);

    /* status pill in the toolbar (one tap to publish / unpublish) */
    var slot = $("#store-status-slot");
    if (slot) {
      slot.innerHTML = statusPill(s);
      var pill = slot.querySelector("button[data-sact='toggle']");
      if (pill) pill.addEventListener("click", async function () {
        var next = s.status === "live" ? "draft" : "live";
        pill.disabled = true;
        try {
          var r = await db.from("stores").update({ status: next }).eq("id", s.id).select("id");
          if (r.error) throw r.error;
          if (!r.data || !r.data.length) throw new Error("No store status changed. Reload and try again.");
          await loadStores(); await renderStoreDetail();
          toast(next === "live" ? "Store published. The link now works for everyone." : "Store unpublished. Only your preview can open it now.");
        } catch (err) {
          pill.disabled = false;
          toast("Could not change store status: " + (err.message || "network error"));
        }
      });
    }

    /* copyable public link, so he can send it to the vendor */
    var linkRow = $("#store-linkrow");
    if (linkRow) {
      var url = storeOpenUrl(s);
      var savedLiveUrl = (s.live_url || "").trim();
      var external = !!savedLiveUrl && !isRuntimeUrl(savedLiveUrl);
      linkRow.hidden = false;
      linkRow.innerHTML =
        '<label class="store-link-label" for="store-link-input">' + (external ? "Live store link" : "Store link") + "</label>" +
        '<div class="store-link-controls">' +
          '<input id="store-link-input" type="text" readonly value="' + esc(url) + '" aria-label="Public store link">' +
          '<button type="button" class="btn btn-outline btn-sm" id="store-copy-btn">Copy</button>' +
          '<a class="btn btn-ghost btn-sm" href="' + esc(url) + '" target="_blank" rel="noopener">Open</a>' +
        "</div>" +
        '<span class="hint">' + (external
          ? "This is the storefront you built and deployed. Hand this link to the vendor."
          : (s.status === "live"
            ? "Built-in storefront \u2014 anyone with this link sees the store."
            : "Built-in storefront (draft) \u2014 only your preview opens it until you publish.")) + "</span>";
      if (!external) {
        linkRow.innerHTML += '<span class="hint">No live URL is saved, so the link above uses the shared runtime at <code>/s/' + esc(s.slug) + '</code>.</span>';
      }
      var copyBtn = $("#store-copy-btn");
      if (copyBtn) copyBtn.addEventListener("click", function () { copyText(url, copyBtn); });
      var linkInput = $("#store-link-input");
      if (linkInput) linkInput.addEventListener("focus", function () { linkInput.select(); });
    }

    var previewBtn = $("#store-preview-btn");
    if (previewBtn) {
      /* Always a preview, always the shared runtime, always a new tab. */
      previewBtn.textContent = "Preview store";
      previewBtn.title = "Opens /s/" + s.slug + ((s.status || "draft") !== "live" ? "?preview=1" : "") + " in a new tab";
      previewBtn.onclick = function () { openPreview(s, null); };
    }

    renderVendorPanel(s);
    await renderStoreContactProfile(s);
    renderDangerZone(s);

    /* The store's own category list (migration_011). Loaded before the
       products so the product form always opens with the real list. */
    await loadStoreCategories(s.id);
    await loadStoreReviews(s);
    if (window.AnaxxCatalogueAdmin) await window.AnaxxCatalogueAdmin.render(s, db, user);

    var res = await db.from("store_products").select("*").eq("store_id", s.id)
      .order("sort_order", { ascending: true }).order("created_at", { ascending: true });
    if (res.error) {
      cache.storeProducts = [];
      updateStoreWhatsAppWarning(s, [], false);
      $("#store-products-list").innerHTML = '<tr><td colspan="3"><div class="empty">Could not load products: ' + esc(res.error.message) + "</div></td></tr>";
      renderCategories();
      return;
    }
    cache.storeProducts = res.data || [];
    updateStoreWhatsAppWarning(s, cache.storeProducts, true);
    renderStoreProducts();
    renderCategories();
  }

  function updateStoreWhatsAppWarning(s, products, productsLoaded) {
    var warning = $("#store-wa-warning");
    if (!warning) return;
    var status = String(s.status || "draft").toLowerCase();
    var hasNumber = !!window.ANAXXWhatsApp.normaliseWhatsAppNumber(s.whatsapp_number);
    var needsNumber = status !== "draft" || (productsLoaded && products.length > 0);
    warning.hidden = hasNumber || !needsNumber;
    warning.textContent = warning.hidden
      ? ""
      : "No usable WhatsApp number is configured. The storefront's WhatsApp ordering buttons will be unavailable until you add one.";
  }

  /* ---------- Vendor logins (Phase 3 — per-vendor access) ----------
     There is no service_role key in this browser, so the admin cannot
     create an auth user for a vendor. What he does instead is attach the
     vendor's email to the store here; the vendor then creates her own
     sign-in at vendor.html with that same email, and the page claims the
     invitation by email (RPC claim_store_invite). Until she does, the row
     sits unclaimed with user_id empty. */
  var VENDOR_PORTAL_URL = "https://anaxx-commerce.pages.dev/vendor.html";
  function vendorPortalUrl() {
    // same origin when we are running on the live site, so previews stay local
    if (/^https?:/.test(window.location.protocol)) return window.location.origin + "/vendor.html";
    return VENDOR_PORTAL_URL;
  }

  async function renderVendorPanel(s) {
    var body = $("#store-vendor-body");
    var cap = $("#store-vendor-caption");
    if (!body) return;
    if (cap) cap.textContent = s.status === "live" ? "store is live" : "store is " + (s.status || "draft");

    var res;
    try {
      res = await db.from("store_members")
        .select("id,email,role,user_id,created_at")
        .eq("store_id", s.id)
        .order("created_at", { ascending: true });
    } catch (err) {
      body.innerHTML = '<div class="empty">Could not load vendor logins: ' + esc(err.message || "network error") + '</div>';
      return;
    }

    if (res.error) {
      var missing = /does not exist|schema cache/i.test(res.error.message || "");
      body.innerHTML = '<div class="empty">' + (missing
        ? "The vendor-login table could not be found or accessed. Check the live schema and admin permissions; do not blindly rerun the original migration."
        : "Could not load vendor logins: " + esc(res.error.message)) + "</div>";
      return;
    }

    var rows = res.data || [];
    var portal = vendorPortalUrl();

    body.innerHTML =
      (rows.length
        ? '<div class="vendor-rows">' + rows.map(function (m, i) {
            return '<div class="vendor-rowitem">' +
              '<div class="vendor-rowitem-txt">' +
                '<strong>' + esc(m.email) + "</strong>" +
                '<span class="hint">' + esc(m.role || "owner") + " &middot; " +
                  (m.user_id ? "sign-in active" : "invite waiting \u2014 she has not signed up yet") + "</span>" +
              "</div>" +
              '<div class="row-actions">' +
                '<button class="btn btn-outline btn-sm" data-vact="portal" data-i="' + i + '">Vendor link</button>' +
                '<button class="btn btn-danger btn-sm" data-vact="revoke" data-i="' + i + '">Revoke</button>' +
              "</div></div>";
          }).join("") + "</div>"
        : '<div class="empty">No vendor login attached. The store runs on your admin only right now.</div>') +
      '<div class="vendor-actions">' +
        '<button class="btn btn-primary btn-sm" id="vendor-add-btn">' + (rows.length ? "Attach another email" : "Attach a vendor by email") + "</button>" +
        '<span class="hint">The vendor creates her own password at the vendor link. You never see or set it.</span>' +
      "</div>";

    var addBtn = $("#vendor-add-btn");
    if (addBtn) addBtn.addEventListener("click", function () { vendorAccessForm(s, rows); });

    $$("button[data-vact]", body).forEach(function (b) {
      b.addEventListener("click", async function () {
        var m = rows[+b.getAttribute("data-i")];
        if (!m) return;
        if (b.getAttribute("data-vact") === "portal") {
          return copyText(portal, b);
        }
        if (!window.confirm("Revoke access for " + m.email + "? Her login stops working for this store immediately.")) return;
        b.disabled = true;
        try {
          var r = await db.from("store_members").delete().eq("id", m.id).select("id");
          if (r.error) throw r.error;
          if (!r.data || !r.data.length) throw new Error("No vendor access was revoked. Reload and try again.");
          await renderVendorPanel(s);
          toast("Access revoked for " + m.email + ".");
        } catch (err) {
          toast("Could not revoke vendor access: " + (err.message || "network error"));
        } finally {
          b.disabled = false;
        }
      });
    });
  }

  function vendorAccessForm(s, existing) {
    var portal = vendorPortalUrl();
    var suggestion = (s.owner_email || "").trim();
    openModal("Attach a vendor by email",
      '<form id="vendor-form">' +
      '<div id="vendor-form-alert" class="alert" style="display:none"></div>' +
      '<p class="hint" style="margin-top:0">Type the email the vendor will use. She then opens the vendor page, taps <strong>First time here</strong> and creates her own password with that exact email. The store connects to her automatically.</p>' +
      '<div class="field"><label for="vaf-email">Vendor email</label>' +
        '<input id="vaf-email" type="email" required inputmode="email" autocomplete="off" value="' + esc(suggestion) + '" placeholder="vendor@example.com"></div>' +
      '<div class="field"><label>Vendor link to send her</label>' +
        '<div class="store-link-controls"><input id="vaf-link" type="text" readonly value="' + esc(portal) + '">' +
        '<button type="button" class="btn btn-outline btn-sm" id="vaf-copy">Copy</button></div></div>' +
      '<div class="modal-actions"><button type="button" class="btn btn-ghost" id="vaf-cancel">Cancel</button>' +
        '<button class="btn btn-primary">Attach email</button></div>' +
      "</form>");

    $("#vaf-cancel").addEventListener("click", closeModal);
    $("#vaf-copy").addEventListener("click", function () { copyText(portal, $("#vaf-copy")); });
    $("#vendor-form").addEventListener("submit", async function (e) {
      e.preventDefault();
      var msg = $("#vendor-form-alert");
      msg.style.display = "none";
      var email = ($("#vaf-email").value || "").trim().toLowerCase();
      if (!email || email.indexOf("@") === -1) {
        msg.className = "alert alert-error"; msg.textContent = "Enter a valid email."; msg.style.display = ""; return;
      }
      if ((existing || []).some(function (m) { return (m.email || "").toLowerCase() === email; })) {
        msg.className = "alert alert-error"; msg.textContent = "That email is already attached to this store."; msg.style.display = ""; return;
      }
      var btn = $("#vendor-form").querySelector(".btn-primary");
      btn.disabled = true; btn.textContent = "Attaching\u2026";
      try {
        var r = await db.from("store_members").insert([{ store_id: s.id, email: email, role: "owner" }]);
        if (r.error) throw r.error;
        /* keep owner_email in step so the store row shows a contact */
        var contactWarning = "";
        if (!s.owner_email) {
          var ownerUpdate = await db.from("stores").update({ owner_email: email }).eq("id", s.id).select("id");
          if (ownerUpdate.error || !ownerUpdate.data || !ownerUpdate.data.length) {
            contactWarning = " The vendor login is attached, but the store contact email could not be updated: " +
              (ownerUpdate.error && ownerUpdate.error.message || "no store row changed") + ".";
          } else {
            s.owner_email = email;
            await loadStores();
          }
        }
        closeModal();
        await renderVendorPanel(s);
        toast("Email attached. Send her the vendor link so she can create her password." + contactWarning);
      } catch (err) {
        msg.className = "alert alert-error";
        msg.textContent = "Could not attach the vendor email: " + (err.message || "network error");
        msg.style.display = "";
      } finally {
        btn.disabled = false; btn.textContent = "Attach email";
      }
    });
  }

  function renderStoreProducts() {
    var el = $("#store-products-list"); if (!el) return;
    if (!cache.storeProducts.length) {
      /* A brand-new store lands here. The empty state has to carry the next
         step itself: a real Add product button, and a product brief he can
         copy straight into WhatsApp to collect details from the vendor. */
      var st = cache.stores.filter(function (x) { return x.id === storesState.activeId; })[0] || {};
      el.innerHTML = '<tr><td colspan="3"><div class="empty empty-action">' +
        "<strong>No products yet.</strong> The store already exists and its link works — it just opens as an empty shop until something is in it." +
        '<div class="empty-actions">' +
        '<button type="button" class="btn btn-primary btn-sm" id="empty-add-product">Add product</button>' +
        '<button type="button" class="btn btn-outline btn-sm" id="empty-copy-brief">Copy product brief</button>' +
        "</div>" +
        '<span class="hint">Copy the brief, paste it into WhatsApp, and fill in what the vendor sends back. One product is enough to make the shop look real.</span>' +
        "</div></td></tr>";
      $("#empty-add-product").addEventListener("click", function () { productForm(null); });
      $("#empty-copy-brief").addEventListener("click", function () {
        copyText(
          "Product details for " + (st.name || "the store") + "\n\n" +
          "Name:\nPrice:\nOld price (optional):\nCategory:\nIn stock or sold out:\nPhoto (send as an image):\n\n" +
          "Send these back and I'll add them to the store.\nPreview: " + storeViewUrl(st), this);
      });
      return;
    }
    el.innerHTML = cache.storeProducts.map(function (p, i) {
      return "<tr><td><strong>" + esc(p.name) + "</strong>" + (p.category ? '<br><span class="hint">' + esc(p.category) + "</span>" : "") +
        " " + stockBadge(p.stock_status) +
        "</td><td>" + money(p.price, p.currency) +
        (p.price_was ? ' <s class="hint">' + money(p.price_was, p.currency) + "</s>" : "") +
        '</td><td><div class="row-actions"><button class="btn btn-outline btn-sm" data-pact="peek" data-i="' + i + '" title="See this product on the store page">Preview</button>' +
        '<button class="btn btn-ghost btn-sm" data-pact="vis" data-i="' + i + '">' + (p.is_visible ? "Hide" : "Show") + "</button>" +
        '<button class="btn btn-ghost btn-sm" data-pact="edit" data-i="' + i + '">Edit</button>' +
        '<button class="btn btn-danger btn-sm" data-pact="del" data-i="' + i + '">Delete</button></div></td></tr>';
    }).join("");
    $$("button[data-pact]", el).forEach(function (b) {
      b.addEventListener("click", async function () {
        var i = +b.getAttribute("data-i"), act = b.getAttribute("data-pact"), p = cache.storeProducts[i];
        if (!p) return;
        if (act === "edit") return productForm(p);
        if (act === "peek") {
          var st = cache.stores.filter(function (x) { return x.id === storesState.activeId; })[0];
          if (!st) return toast("Open the store first.");
          if (p.is_visible === false) toast("Heads up: this product is hidden, so shoppers can't see it yet.");
          return openPreview(st, p.id);
        }
        if (act === "vis") {
          b.disabled = true;
          try {
            var r = await db.from("store_products").update({ is_visible: !p.is_visible }).eq("id", p.id).select("id");
            if (r.error) throw r.error;
            if (!r.data || !r.data.length) throw new Error("No product visibility changed. Reload and try again.");
            await renderStoreDetail();
            toast(p.is_visible ? "Product hidden from the storefront." : "Product visible on the storefront.");
          } catch (err) {
            toast("Could not change product visibility: " + (err.message || "network error"));
          } finally {
            b.disabled = false;
          }
        }
        if (act === "del") confirmDelete("Delete “" + p.name + "”? This cannot be undone.", async function () {
          try {
            await deleteRow("store_products", p.id);
            await loadStores(); await renderStoreDetail(); toast("Product deleted.");
          } catch (err) { toast("Error: " + err.message); }
        });
      });
    });
  }

  /* ---------- Per-store categories (migration_011) ----------
     store_categories is a store's own editable list. Two rules drive the
     whole block:

     1. The list is the owner's, so its spelling wins when the storefront
        groups products (see the runtime view model). Matching is
        case-insensitive and trimmed, so "wigs" and "Wigs" are one category.
     2. Nothing here ever writes to store_products except a rename, which
        moves the products that used the old spelling onto the new one. A
        delete only removes the chip: the product row keeps its text.

     If the table has not been created yet the panel says so and the product
     form falls back to the old free-text box, so the console keeps working. */
  function catKey(name) { return String(name == null ? "" : name).trim().toLowerCase(); }
  function plural(n, one, many) { return n + " " + (n === 1 ? one : many); }
  function catCount(name) {
    var k = catKey(name);
    if (!k) return 0;
    return cache.storeProducts.filter(function (p) { return catKey(p.category) === k; }).length;
  }
  function findCategory(raw) {
    var k = catKey(raw);
    if (!k) return null;
    for (var i = 0; i < cache.storeCategories.length; i++) {
      if (catKey(cache.storeCategories[i].name) === k) return cache.storeCategories[i];
    }
    return null;
  }
  function nextCatOrder() {
    var max = 0;
    cache.storeCategories.forEach(function (c) { var n = Number(c.display_order) || 0; if (n > max) max = n; });
    return max + 10;
  }
  function catNameRules(raw) {
    var clean = String(raw == null ? "" : raw).replace(/\s+/g, " ").trim();
    if (!clean) throw new Error("Give the category a name.");
    if (clean.length > 60) throw new Error("Keep category names under 60 characters.");
    return clean;
  }
  async function loadStoreCategories(storeId) {
    cache.storeCategories = [];
    cache.storeCategoriesMissing = false;
    var res = await db.from("store_categories").select("id,name,display_order,image_url")
      .eq("store_id", storeId)
      .order("display_order", { ascending: true })
      .order("name", { ascending: true });
    if (res.error) {
      cache.storeCategoriesMissing = /does not exist|schema cache|relation|no such table/i.test(res.error.message || "");
      return false;
    }
    cache.storeCategories = res.data || [];
    return true;
  }
  /* Add a category unless the store already has that spelling. Returns the
     canonical name, so typing "wigs" on a product lands on "Wigs". */
  async function ensureCategory(storeId, raw) {
    var clean = catNameRules(raw);
    var hit = findCategory(clean);
    if (hit) return hit.name;
    var r = await db.from("store_categories")
      .insert([{ store_id: storeId, name: clean, display_order: nextCatOrder() }]).select();
    if (r.error) {
      if (/does not exist|schema cache|relation/i.test(r.error.message || "")) return clean;
      if (/duplicate|unique/i.test(r.error.message || "")) {
        await loadStoreCategories(storeId);
        var again = findCategory(clean);
        if (again) return again.name;
      }
      throw r.error;
    }
    if (!r.data || !r.data.length) throw new Error("The database refused to save that category.");
    await loadStoreCategories(storeId);
    return r.data[0].name || clean;
  }

  /* Default categories are seeded only for Gadget Growth stores. The
     existing store-category list remains store-owned and editable; these are
     starting categories, not locked taxonomy. */
  var GADGET_DEFAULT_CATEGORIES = ["Phones", "Laptops", "Smart watches", "Audio", "Power & accessories"];
  async function seedGadgetDefaultCategories(storeId) {
    if (!storeId) throw new Error("A store id is required to seed Gadget categories.");
    var current = await db.from("store_categories").select("name,display_order").eq("store_id", storeId);
    if (current.error) throw current.error;
    var rows = current.data || [];
    var present = {};
    var maxOrder = 0;
    rows.forEach(function (row) {
      present[catKey(row.name)] = true;
      maxOrder = Math.max(maxOrder, Number(row.display_order) || 0);
    });
    var missing = GADGET_DEFAULT_CATEGORIES.filter(function (name) { return !present[catKey(name)]; });
    if (missing.length) {
      var inserts = missing.map(function (name, index) {
        return { store_id: storeId, name: name, display_order: maxOrder + ((index + 1) * 10) };
      });
      var saved = await db.from("store_categories").insert(inserts);
      if (saved.error) {
        /* A concurrent seed may win the unique (store_id, lower(name)) index.
           Verify the final state below before deciding whether this failed. */
        var afterRace = await db.from("store_categories").select("name").eq("store_id", storeId);
        if (afterRace.error) throw saved.error;
        var afterNames = {};
        (afterRace.data || []).forEach(function (row) { afterNames[catKey(row.name)] = true; });
        if (GADGET_DEFAULT_CATEGORIES.some(function (name) { return !afterNames[catKey(name)]; })) throw saved.error;
      }
    }
    var verified = await db.from("store_categories").select("name").eq("store_id", storeId);
    if (verified.error) throw verified.error;
    var finalNames = {};
    (verified.data || []).forEach(function (row) { finalNames[catKey(row.name)] = true; });
    var absent = GADGET_DEFAULT_CATEGORIES.filter(function (name) { return !finalNames[catKey(name)]; });
    if (absent.length) throw new Error("Some default Gadget categories could not be verified: " + absent.join(", "));
    return GADGET_DEFAULT_CATEGORIES.slice();
  }

  function renderCategories() {
    var body = $("#store-categories-body");
    if (!body) return;
    var form = $("#cat-add-form");
    var cap = $("#store-categories-caption");
    var store = cache.stores.filter(function (x) { return x.id === storesState.activeId; })[0];
    if (!store) return;

    if (cache.storeCategoriesMissing) {
      if (cap) cap.textContent = "";
      if (form) form.hidden = true;
      body.innerHTML = '<div class="empty">The store-category list could not be loaded. Check the live schema, connection and admin permissions. Until access is restored, each product keeps the category typed on it.</div>';
      return;
    }
    if (form) form.hidden = false;

    var rows = cache.storeCategories;
    if (cap) cap.textContent = rows.length ? plural(rows.length, "category", "categories") + " in this store" : "nothing saved yet";

    if (!rows.length) {
      /* Empty list: offer the spellings the products already use, so the
         owner adopts them in one tap instead of retyping every one. */
      var seen = {}, sug = [];
      cache.storeProducts.forEach(function (p) {
        var name = String(p.category || "").trim();
        if (!name || seen[catKey(name)]) return;
        seen[catKey(name)] = 1;
        sug.push({ name: name, count: catCount(name) });
      });
      body.innerHTML = sug.length
        ? '<div class="empty empty-action"><strong>No category list yet.</strong>Products are grouped by the category typed on each one. Adopt the spellings you already use and they become editable, reorderable chips.' +
          '<div class="cat-suggest">' + sug.map(function (x, i) {
            return '<button type="button" class="chip-btn" data-cat-use="' + i + '">' + esc(x.name) + '<span class="cat-count">' + x.count + "</span></button>";
          }).join("") + "</div></div>"
        : '<div class="empty">No categories yet. Add the first one below, then pick it on a product.</div>';
      $$("button[data-cat-use]", body).forEach(function (b) {
        b.addEventListener("click", async function () {
          b.disabled = true;
          try {
            await ensureCategory(store.id, sug[+b.getAttribute("data-cat-use")].name);
            renderCategories();
            toast("Category saved. It can be renamed and reordered now.");
          } catch (err) { b.disabled = false; toast("Could not add that: " + (err.message || "unknown error")); }
        });
      });
      wireCategoryForm();
      return;
    }

    body.innerHTML = '<div class="cat-list">' + rows.map(function (c, i) {
      var n = catCount(c.name);
      return '<div class="cat-row">' +
        (c.image_url ? '<img src="' + esc(c.image_url) + '" alt="" style="width:48px;height:48px;object-fit:cover;border-radius:8px">' : '<span class="cat-image-empty" aria-hidden="true">No image</span>') +
        '<span class="cat-name">' + esc(c.name) + "</span>" +
        '<span class="cat-count">' + (n ? plural(n, "product", "products") : "no products") + "</span>" +
        '<span class="cat-actions">' +
          '<label class="btn btn-outline btn-sm">Upload image<input type="file" accept="image/jpeg,image/png,image/webp,image/gif" data-cat-image="' + i + '" style="display:none"></label>' +
          (c.image_url ? '<button type="button" class="btn btn-ghost btn-sm" data-cact="clear-image" data-i="' + i + '">Remove image</button>' : '') +
          '<button type="button" class="btn btn-ghost cat-move" data-cact="up" data-i="' + i + '"' + (i === 0 ? " disabled" : "") + ' aria-label="Move ' + esc(c.name) + ' up">&uarr;</button>' +
          '<button type="button" class="btn btn-ghost cat-move" data-cact="down" data-i="' + i + '"' + (i === rows.length - 1 ? " disabled" : "") + ' aria-label="Move ' + esc(c.name) + ' down">&darr;</button>' +
          '<button type="button" class="btn btn-outline btn-sm" data-cact="rename" data-i="' + i + '">Rename</button>' +
          '<button type="button" class="btn btn-danger btn-sm" data-cact="del" data-i="' + i + '">Delete</button>' +
        "</span></div>";
    }).join("") + "</div>";

    $$("input[data-cat-image]", body).forEach(function (input) {
      input.addEventListener("change", async function () {
        var file = input.files && input.files[0], category = cache.storeCategories[+input.getAttribute("data-cat-image")];
        if (!file || !category) return;
        input.disabled = true;
        try {
          var url = await uploadImage(file, "stores/" + (store.slug || "store") + "/categories");
          var saved = await db.from("store_categories").update({ image_url: url }).eq("id", category.id).select("id");
          if (saved.error) throw saved.error;
          if (!saved.data || !saved.data.length) throw new Error("The category update was not confirmed.");
          await loadStoreCategories(store.id);
          renderCategories();
          toast("Category image saved.");
        } catch (err) { toast("Could not save category image: " + (err.message || "unknown error")); input.disabled = false; }
      });
    });
    $$("button[data-cact]", body).forEach(function (b) {
      b.addEventListener("click", async function () {
        var i = +b.getAttribute("data-i"), act = b.getAttribute("data-cact"), c = cache.storeCategories[i];
        if (!c) return;
        if (act === "up" || act === "down") return moveCategory(store.id, i, act === "up" ? -1 : 1);
        if (act === "clear-image") {
          var cleared = await db.from("store_categories").update({ image_url: null }).eq("id", c.id).select("id");
          if (cleared.error) return toast("Could not remove image: " + cleared.error.message);
          await loadStoreCategories(store.id); renderCategories(); return toast("Category image removed.");
        }
        if (act === "rename") return renameCategory(store.id, c);
        if (act === "del") return deleteCategory(store.id, c);
      });
    });
    wireCategoryForm();
  }

  /* Swap display_order with the neighbour. Same two-write swap the other
     sortable lists use, so nothing here invents a new ordering scheme. */
  async function moveCategory(storeId, index, dir) {
    var list = cache.storeCategories;
    var to = index + dir;
    if (to < 0 || to >= list.length) return;
    var a = list[index], b = list[to];
    var ao = Number(a.display_order) || 0, bo = Number(b.display_order) || 0;
    if (ao === bo) { ao = (index + 1) * 10; bo = (to + 1) * 10; }
    var r1 = await db.from("store_categories").update({ display_order: bo }).eq("id", a.id).select("id");
    if (r1.error) return toast("Could not move it: " + r1.error.message);
    if (!r1.data || !r1.data.length) return toast("No category order changed. Reload and try again.");
    var r2 = await db.from("store_categories").update({ display_order: ao }).eq("id", b.id).select("id");
    if (r2.error) return toast("The first category moved, but the second did not: " + r2.error.message + ". Reload and check the order.");
    if (!r2.data || !r2.data.length) return toast("The first category moved, but the second did not. Reload and check the order.");
    await loadStoreCategories(storeId);
    renderCategories();
    toast("Order saved.");
  }

  function renameCategory(storeId, c) {
    var used = catCount(c.name);
    openModal("Rename category",
      '<form id="cat-rename-form"><div id="cat-rename-alert" class="alert" style="display:none"></div>' +
      '<div class="field"><label for="cat-rename-name">Category name</label>' +
      '<input id="cat-rename-name" value="' + esc(c.name) + '" maxlength="60" required>' +
      '<span class="hint">' + (used
        ? plural(used, "product uses", "products use") + ' \u201c' + esc(c.name) + '\u201d. They move to the new spelling with the rename, so they stay in this category.'
        : "No product uses this spelling yet, so this only changes the chip label.") + "</span></div>" +
      '<div class="modal-actions"><button type="button" class="btn btn-ghost" id="cat-rename-cancel">Cancel</button><button type="button" class="btn btn-primary" id="cat-rename-save">Save name</button></div></form>');
    $("#cat-rename-cancel").addEventListener("click", closeModal);
    $("#cat-rename-save").addEventListener("click", async function () {
      var btn = this;
      btn.disabled = true; btn.textContent = "Saving\u2026";
      try {
        var clean = catNameRules($("#cat-rename-name").value);
        var clash = findCategory(clean);
        if (clash && clash.id !== c.id) throw new Error("This store already has a category called \u201c" + clash.name + "\u201d.");
        if (clean === c.name) { closeModal(); return; }
        var r = await db.from("store_categories").update({ name: clean }).eq("id", c.id).select();
        if (r.error) throw r.error;
        if (!r.data || !r.data.length) throw new Error("The database refused the change, so nothing was saved.");
        var k = catKey(c.name);
        var ids = cache.storeProducts.filter(function (p) { return catKey(p.category) === k; }).map(function (p) { return p.id; });
        if (ids.length) {
          var up = await db.from("store_products").update({ category: clean }).in("id", ids).select("id");
          if (up.error) throw new Error("The category was renamed, but its products could not be updated: " + up.error.message);
          if (!up.data || up.data.length !== ids.length) {
            throw new Error("The category was renamed, but only " + (up.data || []).length + " of " + ids.length + " products confirmed the new spelling. Reload and check the affected products.");
          }
        }
        closeModal();
        await loadStoreCategories(storeId);
        await renderStoreDetail();
        toast(used ? "Renamed. " + plural(used, "product", "products") + " moved with it." : "Category renamed.");
      } catch (err) {
        stuckAlert("cat-rename-alert", err.message || "unknown error", false);
        btn.disabled = false; btn.textContent = "Save name";
      }
    });
  }

  /* Delete is chip-only. The confirmation says that in plain words, because
     the owner needs to know his products survive it. */
  function deleteCategory(storeId, c) {
    var used = catCount(c.name);
    confirmDelete(
      "Delete the category \u201c" + c.name + "\u201d?\n\n" +
      (used ? plural(used, "product uses", "products use") + " this spelling. " : "") +
      "No product is deleted. Products in this category become uncategorised, and the category leaves the storefront.",
      async function () {
        try {
          var k = catKey(c.name);
          var ids = cache.storeProducts.filter(function (p) { return catKey(p.category) === k; }).map(function (p) { return p.id; });
          if (ids.length) {
            var up = await db.from("store_products").update({ category: null }).in("id", ids).select("id");
            if (up.error) throw up.error;
            if (!up.data || up.data.length !== ids.length) throw new Error("Some products could not be uncategorised, so the category was kept. Reload and try again.");
          }
          await deleteRow("store_categories", c.id);
          await loadStoreCategories(storeId);
          await renderStoreDetail();
          toast(used ? "Category deleted. " + plural(used, "product", "products") + " now uncategorised." : "Category deleted.");
        } catch (err) { toast("Error: " + (err.message || "unknown error")); }
      }
    );
  }

  function wireCategoryForm() {
    var form = $("#cat-add-form");
    if (!form || form.getAttribute("data-wired")) return;
    form.setAttribute("data-wired", "1");
    form.addEventListener("submit", async function (e) {
      e.preventDefault();
      var input = $("#cat-new-name");
      var btn = form.querySelector("button");
      var store = cache.stores.filter(function (x) { return x.id === storesState.activeId; })[0];
      if (!store) return;
      btn.disabled = true;
      try {
        var clean = catNameRules(input.value);
        if (findCategory(clean)) throw new Error("\u201c" + clean + "\u201d is already a category in this store.");
        var r = await db.from("store_categories")
          .insert([{ store_id: store.id, name: clean, display_order: nextCatOrder() }]).select();
        if (r.error) throw r.error;
        if (!r.data || !r.data.length) throw new Error("The database refused to save it.");
        input.value = "";
        await loadStoreCategories(store.id);
        renderCategories();
        toast("Category added.");
      } catch (err) { toast("Could not add: " + (err.message || "unknown error")); }
      finally { btn.disabled = false; }
    });
  }

  /* ---------- category control inside the product form ----------
     A dropdown of the store's list plus a type-new option, so a product is
     always filed under an existing spelling. Before migration_011 runs this
     falls back to the old free-text box. */
  function categoryFieldHtml(id, current) {
    var cur = String(current || "").trim();
    if (cache.storeCategoriesMissing) {
      return '<input id="' + id + '" value="' + esc(cur) + '" placeholder="Skincare" maxlength="60">' +
        '<span class="hint">The category list is not set up in this database yet, so this is typed per product.</span>';
    }
    var rows = cache.storeCategories;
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
    var sel = $("#" + id);
    var extra = $("#" + id + "-new");
    if (!sel || !extra || sel.tagName !== "SELECT") return;
    function sync() {
      var on = sel.value === "__new";
      extra.hidden = !on;
      if (on) extra.focus();
    }
    sel.addEventListener("change", sync);
    sync();
  }
  /* What the product should be filed under after Save. A brand-new name is
     created as a real category row first, so the dropdown stays the source. */
  async function readCategoryChoice(storeId, id) {
    var sel = $("#" + id);
    if (!sel) return null;
    if (sel.tagName !== "SELECT") return sel.value.trim() || null;
    if (sel.value !== "__new") return sel.value.trim() || null;
    var typed = ($("#" + id + "-new").value || "").trim();
    if (!typed) throw new Error("Type the new category name, or pick one from the list.");
    return await ensureCategory(storeId, typed);
  }

  /* ---------- Delete a store (draft / archived only) ----------
     A store row is the parent of store_products and store_members. The delete
     is only offered once the store is not live, and it always takes the
     children out first so nothing is orphaned.

     Every write here is checked against the number of rows it was supposed to
     touch. PostgREST answers a DELETE that RLS filtered out, or one whose
     USING clause matched nothing, with 200 and an empty body — the same shape
     as success. That is why each step asks for { count: "exact" } and compares
     it with what the pre-flight count said: a short write stops the flow with
     an error instead of looking like a clean delete.

     Order matters for honesty, not for the database: the FKs are ON DELETE
     CASCADE, so deleting the store row alone would also remove the children.
     Doing it explicitly means each table's own admin DELETE policy is the
     thing being exercised, and a partial failure can be named exactly. */
  async function countStoreChildren(table, storeId) {
    var r = await db.from(table).select("id", { count: "exact", head: true }).eq("store_id", storeId);
    if (r.error) return { error: r.error };
    return { count: r.count == null ? 0 : r.count };
  }

  function isMissingTable(err) {
    return /does not exist|schema cache|Could not find the table/i.test((err && err.message) || "");
  }
  function isPermissionError(err) {
    return /permission denied|row-level security|42501|not authorized/i.test((err && err.message) || "");
  }

  /* Deletes one store and its children. Never throws: returns
     { ok: true } or { ok: false, message, stage } where stage is the step that
     actually failed, so the caller can say what is left behind. */
  async function deleteStoreCascade(s) {
    var storeId = s.id;

    /* 0. Re-read the row: the cached copy may be minutes old, and a store that
       went live since the list was drawn must not be deleted. */
    var cur = await db.from("stores").select("id,slug,status").eq("id", storeId).maybeSingle();
    if (cur.error) return { ok: false, stage: "check", message: "Could not re-check the store: " + cur.error.message };
    if (!cur.data) return { ok: false, stage: "check", message: "That store row no longer exists. Nothing was deleted. Reload the list." };
    if ((cur.data.status || "draft") === "live") {
      return { ok: false, stage: "check", message: "This store is live now. Unpublish it first. Nothing was deleted." };
    }

    /* 1. Pre-flight write on the parent row. A write that RLS refuses (no
       policy for this account) fails here, before any child row is touched.
       It is a timestamp touch, so it changes nothing the owner cares about. */
    var probe = await db.from("stores")
      .update({ updated_at: new Date().toISOString() })
      .eq("id", storeId)
      .select("id");
    if (probe.error) {
      return {
        ok: false, stage: "permission",
        message: isPermissionError(probe.error)
          ? "Your login is not allowed to write to this store row (" + probe.error.message + "). Nothing was deleted. The admin delete policy is missing. See database/migration_009_store_delete_policy.sql."
          : "Could not write to the store row: " + probe.error.message + ". Nothing was deleted."
      };
    }
    if (!probe.data || !probe.data.length) {
      return { ok: false, stage: "permission", message: "The database refused the write to this store row (no row changed). Nothing was deleted." };
    }

    /* 2. What should be there, so the deletes can be checked. */
    var prod = await countStoreChildren("store_products", storeId);
    if (prod.error) return { ok: false, stage: "count", message: "Could not count this store's products: " + prod.error.message + ". Nothing was deleted." };

    var mem = await countStoreChildren("store_members", storeId);
    var membersPresent = !mem.error;
    if (mem.error && !isMissingTable(mem.error)) {
      return { ok: false, stage: "count", message: "Could not count this store's vendor logins: " + mem.error.message + ". Nothing was deleted." };
    }

    /* 3. Children first. */
    if (prod.count > 0) {
      var dP = await db.from("store_products").delete({ count: "exact" }).eq("store_id", storeId);
      if (dP.error) return { ok: false, stage: "products", message: "Could not delete the products (" + dP.error.message + "). The store is still there; reload and try again." };
      if ((dP.count || 0) < prod.count) {
        return {
          ok: false, stage: "products",
          message: "Only " + (dP.count || 0) + " of " + prod.count + " products could be deleted, so the store was left in place. Reload and try again."
        };
      }
    }

    if (membersPresent && mem.count > 0) {
      var dM = await db.from("store_members").delete({ count: "exact" }).eq("store_id", storeId);
      if (dM.error) return { ok: false, stage: "members", message: "Products are gone but the vendor logins could not be deleted (" + dM.error.message + "). The store row is still there." };
      if ((dM.count || 0) < mem.count) {
        return { ok: false, stage: "members", message: "Products are gone but only " + (dM.count || 0) + " of " + mem.count + " vendor logins were deleted. The store row is still there." };
      }
    }

    /* 4. The store itself. Exactly one row, or this is a failure. */
    var dS = await db.from("stores").delete({ count: "exact" }).eq("id", storeId);
    if (dS.error) {
      return {
        ok: false, stage: "store",
        message: "Products and vendor logins are deleted, but the store row itself could not be removed: " + dS.error.message + ". The row is still in the list — run the delete again after fixing permissions."
      };
    }
    if ((dS.count || 0) !== 1) {
      return {
        ok: false, stage: "store",
        message: "Products and vendor logins are deleted, but the store row was not removed (0 rows changed). The row is still listed. This is an RLS/permission failure, not a success — see database/migration_009_store_delete_policy.sql."
      };
    }
    return { ok: true, message: "Store deleted." };
  }

  function renderDangerZone(s) {
    var body = $("#store-danger-body");
    if (!body) return;
    var live = (s.status || "draft") === "live";
    var row = (cache.stores || []).filter(function (x) { return x.id === s.id; })[0] || {};
    var n = (row.product_count != null) ? row.product_count : (s.product_count || 0);
    body.innerHTML =
      '<p class="hint" style="margin-top:0">' +
        (live
          ? "This store is live, so delete is locked. Unpublish it first (tap the <strong>Live</strong> pill in the toolbar), then delete becomes available."
          : "Deleting destroys the store row, its " + n + " product" + (n === 1 ? "" : "s") + " and its vendor logins. There is no undo and no recycle bin.") +
      "</p>" +
      '<div class="panel-actions">' +
        '<button type="button" class="btn btn-danger btn-sm" id="store-delete-btn"' + (live ? " disabled" : "") + ">" +
          (live ? "Unpublish first" : "Delete this store") +
        "</button>" +
        '<span class="hint"><strong>Archive is the safer option:</strong> it hides the store from the site and keeps every row. Delete is for a store you will never use again.</span>' +
      "</div>";
    var btn = $("#store-delete-btn");
    if (btn && !live) btn.addEventListener("click", function () { deleteStoreDialog(s); });
  }

  function deleteStoreDialog(s) {
    if ((s.status || "draft") === "live") return toast("Unpublish this store before deleting it.");
    var row = (cache.stores || []).filter(function (x) { return x.id === s.id; })[0] || {};
    var n = (row.product_count != null) ? row.product_count : (s.product_count || 0);
    openModal("Delete “" + s.name + "”",
      '<form id="del-store-form">' +
      '<div id="del-store-alert" class="alert" style="display:none"></div>' +
      "<p>This permanently deletes:</p>" +
      "<ul class=\"del-list\">" +
        "<li>the store row itself (<code>" + esc(s.slug) + "</code>)</li>" +
        "<li>its " + n + " product row" + (n === 1 ? "" : "s") + "</li>" +
        "<li>its vendor login" + "s" + " (<code>store_members</code>)</li>" +
      "</ul>" +
      '<p class="hint">A deployed storefront hosted elsewhere is not touched by this. Take that down yourself if it is still online.</p>' +
      '<div class="field"><label for="del-store-slug">Type the store slug <code>' + esc(s.slug) + '</code> to confirm</label>' +
        '<input id="del-store-slug" type="text" autocomplete="off" autocapitalize="none" autocorrect="off" spellcheck="false" inputmode="text" placeholder="' + esc(s.slug) + '">' +
        '<span class="hint">Exactly as written. Wrong or partial text keeps the button locked.</span></div>' +
      '<div class="modal-actions">' +
        '<button type="button" class="btn btn-ghost" id="del-store-cancel">Cancel</button>' +
        '<button type="button" class="btn btn-danger" id="del-store-go" disabled>Delete permanently</button>' +
      "</div></form>");

    var input = $("#del-store-slug"), go = $("#del-store-go");
    $("#del-store-cancel").addEventListener("click", closeModal);
    input.addEventListener("input", function () {
      go.disabled = input.value.trim() !== s.slug;
    });
    input.focus();

    go.addEventListener("click", async function () {
      if (input.value.trim() !== s.slug) { stuckAlert("del-store-alert", "Type the slug exactly to confirm.", false); return; }
      go.disabled = true; go.textContent = "Deleting…";
      clearAlert("del-store-alert");
      var res;
      try {
        res = await deleteStoreCascade(s);
      } catch (err) {
        res = { ok: false, stage: "unknown", message: (err && err.message) || String(err) };
      }
      if (!res.ok) {
        go.textContent = "Delete permanently";
        go.disabled = input.value.trim() !== s.slug;
        stuckAlert("del-store-alert", res.message, false);
        return;
      }
      closeModal();
      storesState.activeId = null;
      await loadStores();
      switchView("stores");
      toast("“" + s.name + "” deleted.");
    });
  }

  /* A <select> built from a preset list. Any value already stored on the
     row is kept visible, so an untouched save never rewrites it. */
  function presetSelect(id, values, current, blankLabel) {
    var cur = current == null ? "" : String(current);
    var list = values.slice();
    if (cur && list.indexOf(cur) === -1) list.push(cur);
    var html = '<select id="' + id + '">';
    if (!cur) html += '<option value="">' + esc(blankLabel) + "</option>";
    list.forEach(function (v) {
      html += '<option value="' + esc(v) + '"' + (v === cur ? " selected" : "") + ">" + esc(v) + "</option>";
    });
    return html + "</select>";
  }
  /* ---------- Theme: a preset name or a palette object ----------
     The runtime's parsePalette() accepts a jsonb object, a JSON string, a bare
     hex colour or a preset name, and familyFor() picks the renderer from the
     keys a palette carries:
       navy (or the preset "navy-amber") -> anaxx    navy, bg, amber
       forest                            -> neria    forest, ivory, champagne
       ink / cream / espresso            -> velora   ink, cream, accent
       base                              -> neutral  base
     Two things follow, and both are load-bearing:
       1. the three colour inputs must write the *current family's* keys, and
       2. every other key in a stored palette must survive a save untouched.
     This was the palette-wipe bug: paletteOf() kept only navy/bg/amber and
     filled the rest from CUSTOM_PALETTE_DEFAULT, so opening a neria or velora
     store and pressing Save without touching a single field rewrote its theme
     to the navy defaults — and because the rewritten object carried a `navy`
     key, familyFor() then painted that store with the anaxx renderer. Data
     loss plus a silent design change, from a save nobody meant to change.
     The rule now: an untouched save writes back the exact stored value. */
  /* prefix -> what the form rendered and what was stored, so themeValue() can
     tell "untouched" from "edited" and "custom picked from a preset" apart. */
  var paletteMemo = {};
  var lastThemeSel = {};
  var PALETTE_FAMILIES = {
    anaxx:   { ink: "navy",   bg: "bg",    surface: "surface", accent: "amber", line: "line" },
    neria:   { ink: "forest", bg: "ivory", surface: "white",   accent: "champagne", line: "line" },
    velora:  { ink: "ink",    bg: "cream", surface: "sand",    accent: "accent", line: "line" },
    neutral: { ink: "base",   bg: "base",  surface: "base",    accent: "base", line: "base" }
  };
  /* Family defaults, copied from the runtime's familyBase() so an empty
     palette previews the colour the storefront will actually paint. */
  var PALETTE_DEFAULTS = {
    anaxx:   { navy: "#0E1B2B", bg: "#FFFFFF", surface: "#F6F4EF", amber: "#C0873C", line: "#D9DDE2" },
    neria:   { forest: "#193D32", ivory: "#F8F6F0", white: "#FFFFFF", champagne: "#C5AD7A", line: "#D9DED7" },
    velora:  { ink: "#291c1b", cream: "#faf6f0", sand: "#e9dfd3", accent: "#c5a16b", line: "#DED7CF" },
    neutral: { base: "#222222" }
  };
  var PALETTE_HEX = /^#([0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i;
  /* Same precedence as familyFor() in the runtime. Keep them in step. */
  function paletteFamily(o) {
    if (!o || typeof o !== "object") return "anaxx";
    /* A theme object that still carries one of our preset ids is ON that
       preset — the id just rides beside template / hero_image_url. Reading it
       as a plain object fell through to the house navy, so a store on
       forest-cream previewed navy-and-amber swatches in the settings dialog. */
    if (typeof o.preset === "string" && PRESET_FAMILY && PRESET_FAMILY[o.preset]) return PRESET_FAMILY[o.preset];
    if (o.preset === "navy-amber" || "navy" in o) return "anaxx";
    if ("forest" in o) return "neria";
    if ("ink" in o || "cream" in o || "espresso" in o) return "velora";
    if ("base" in o) return "neutral";
    return "anaxx";
  }
  /* Keys that are not colours: they ride on the theme object beside the design
     (the wig marker, a chosen hero, future flags) and must never be read as
     "this store has custom colours". */
  var THEME_NON_COLOUR_KEYS = ["preset", "template", "hero_image_url", "hero_image_position", "hero_desktop_image_url", "hero_desktop_image_position", "hero_mobile_image_url", "vertical", "design", "wig_master"];
  function themeHasColourKeys(o) {
    return Object.keys(o || {}).some(function (k) {
      if (THEME_NON_COLOUR_KEYS.indexOf(k) !== -1) return false;
      var v = o[k];
      return typeof v === "string" && PALETTE_HEX.test(v.trim());
    });
  }
  /* A preset's three colours, ordered by luminance the same way the custom
     picker seeds them: darkest is the ink, lightest the page, the middle the
     accent. Returns null for an unknown id or a preset with no swatch. */
  function presetSwatchPalette(id) {
    var p = null;
    STORE_PRESETS.forEach(function (x) { if (x.id === id) p = x; });
    if (!p || !p.swatch || p.swatch.length < 3) return null;
    var byLum = p.swatch.slice().sort(function (a, b) { return paletteLum(a) - paletteLum(b); });
    return { ink: byLum[0], bg: byLum[2], accent: byLum[1] };
  }
  function themeParts(current) {
    var v = current;
    if (v && typeof v === "object") {
      /* An object carrying a preset id and no colour keys of its own is a preset
         store with extras, not a custom palette. Calling it custom is what
         showed "Current palette (custom)" with the house colours for a store
         that was on forest-cream — and any colour edited in that state was
         silently dropped, because mergePalette only writes keys the palette
         already has and a preset object has none. */
      if (STORE_THEMES.indexOf(String(v.preset || "")) !== -1 && !themeHasColourKeys(v)) {
        return { kind: "preset", id: v.preset, raw: v, palette: paletteOf(v) };
      }
      /* An object with no colour keys and no known preset (for example a row
         that carries only a template marker) has no design of its own. Reading
         it as a custom palette showed "Current palette (custom)" with the house
         colours for a store whose colours come from its template. */
      if (!themeHasColourKeys(v) && !v.preset) {
        return { kind: "preset", id: "", unset: true, raw: v };
      }
      return { kind: "palette", raw: v, palette: paletteOf(v) };
    }
    var str = v == null ? "" : String(v).trim();
    if (!str) return { kind: "preset", id: STORE_PRESETS[0].id, raw: "" };
    if (str.charAt(0) === "{") {
      try {
        var parsed = JSON.parse(str);
        if (parsed && typeof parsed === "object" && STORE_THEMES.indexOf(String(parsed.preset || "")) !== -1 && !themeHasColourKeys(parsed)) {
          /* raw stays the original string so an untouched save writes it back
             exactly as the column holds it. */
          return { kind: "preset", id: parsed.preset, raw: v, palette: paletteOf(parsed) };
        }
        /* The same "no design of its own" case as the object branch above, for
           the JSON-string shape older rows hold (marker and nothing else). */
        if (parsed && typeof parsed === "object" && !themeHasColourKeys(parsed) && !parsed.preset) {
          return { kind: "preset", id: "", unset: true, raw: v };
        }
        return { kind: "palette", raw: v, palette: paletteOf(parsed) };
      } catch (e) { /* fall through */ }
    }
    if (STORE_THEMES.indexOf(str) !== -1) return { kind: "preset", id: str, raw: str };
    /* A bare hex colour is a one-colour palette in the runtime, so keep it as
       { base: … } rather than flattening it to the navy defaults. */
    if (str.charAt(0) === "#") return { kind: "palette", raw: { base: str }, palette: paletteOf({ base: str }) };
    return { kind: "preset", id: STORE_PRESETS[0].id, raw: str };
  }
  function paletteOf(o) {
    o = o || {};
    var family = paletteFamily(o);
    var keys = PALETTE_FAMILIES[family];
    var defs = PALETTE_DEFAULTS[family];
    /* A preset object previews with the preset's own three colours, so what the
       settings dialog shows is what the storefront paints. */
    var sw = typeof o.preset === "string" ? presetSwatchPalette(o.preset) : null;
    function pick(k) {
      var v = o[k];
      if (typeof v === "string" && PALETTE_HEX.test(v.trim())) return v.trim();
      if (sw && (k === keys.ink || k === keys.bg || k === keys.accent)) {
        return sw[k === keys.ink ? "ink" : k === keys.bg ? "bg" : "accent"];
      }
      return defs[k] || "#000000";
    }
    return { family: family, keys: keys, ink: pick(keys.ink), bg: pick(keys.bg), surface: pick(keys.surface), accent: pick(keys.accent), line: pick(keys.line) };
  }
  function themeSelect(id, current) {
    var parts = themeParts(current);
    var isPalette = parts.kind === "palette";
    /* A template store's design IS the template's preset: a row that carries
       only a marker ({template:"wig-starter"}) has no preset of its own, and
       showing the first preset in the list was both the wrong swatch and a
       preset the store never picked. */
    var tplId = currentTemplateId(current);
    var tplSpec = templateSpec(tplId);
    var presetId = parts.id || (tplSpec && tplSpec.preset) || "";
    var noOwnDesign = parts.raw === "" || parts.raw == null;
    var isUnset = !isPalette && (noOwnDesign || (!parts.id && !!parts.unset && !presetId));
    var html = '<select id="' + id + '">';
    /* A store with no theme at all keeps that "no theme" on save instead of
       being quietly stamped with the first preset in the list. */
    if (isUnset) html += '<option value="" selected>Store default (no design set)</option>';
    STORE_PRESETS.forEach(function (p) {
      var on = !isUnset && parts.kind !== "palette" && p.id === presetId;
      html += '<option value="' + esc(p.id) + '"' + (on ? " selected" : "") + ">" + esc(p.label) + (on && tplSpec && !parts.id ? " (from template)" : "") + "</option>";
    });
    /* Named for what it is: a store that already carries a palette object is
       on its own colours, not on a preset it never picked. */
    html += '<option value="custom"' + (isPalette ? " selected" : "") + ">" + (isPalette ? "Current palette (custom)" : "Custom colours…") + "</option>";
    return html + "</select>";
  }
  /* A template whose marker the runtime reads has a tier floor, and the tier
     picker is locked to it while that template is selected: the master only
     renders on Growth. Ordinary stores keep full control of their tier. */
  function templateNote(id) {
    var t = templateSpec(id);
    if (!t) return "Standard storefront: the shared runtime's default layout, at whatever tier this store is on.";
    if (t.id === "gadget-growth") return t.label + " is available on Growth only. New Gadget stores cannot use Starter. Changing the colour design later keeps the template.";
    if (t.id === "skin-growth") {
      return t.label + " renders the approved Skin Growth master and needs the Growth tier, so the tier above is locked to Growth while it is selected."
        + (t.capNote ? " " + t.capNote : "") + " Changing the colour design later keeps the template.";
    }
    if (t.id === "skin-starter") {
      return t.label + " renders the toned-down Skin Starter storefront: four routes, one cart, WhatsApp checkout."
        + " Its marker is saved in the store's theme and the tier floor is Starter, which is what the runtime checks."
        + (t.capNote ? " " + t.capNote : "") + " A store already on Growth keeps Growth. Changing the colour design later keeps the template.";
    }
    if (t.id === "wig-starter") {
      return t.label + " renders the approved Wig Starter storefront. Its marker is saved in the store's theme and the tier floor is Starter, which is the tier the runtime checks before serving that design."
        + " A store already on Growth keeps Growth rather than being downgraded here"
        + (t.capNote ? ", but the Starter design needs Starter tier to render. " + t.capNote : ".")
        + " Changing the colour design later keeps the template.";
    }
    if (t.minTier && t.lockTier) return t.label + " renders the approved Wig Growth master and needs the Growth tier, so the tier above is locked to Growth while it is selected. Changing the colour design later keeps the template.";
    return t.label + " prefills the design, tagline idea and starter categories.";
  }
  /* One picker, two forms. The settings editor and the New store form both list
     the approved templates plus an explicit "no template" option, so
     a store can be created on the right rendering instead of being created
     standard and fixed up afterwards. The standard label differs because the
     create form has no store yet to be "standard" of: it is the plain runtime
     layout. */
  var TEMPLATE_STANDARD_LABELS = {
    settings: "Standard storefront",
    create: "Standard (no template)"
  };
  function templateSelect(id, current, standardLabel) {
    var html = '<select id="' + id + '">';
    html += '<option value=""' + (current ? "" : " selected") + ">" + esc(standardLabel || TEMPLATE_STANDARD_LABELS.settings) + "</option>";
    STORE_TEMPLATES.forEach(function (t) {
      html += '<option value="' + esc(t.id) + '"' + (t.id === current ? " selected" : "") + ">" + esc(t.label) + "</option>";
    });
    return html + "</select>";
  }
  /* New stores are Growth-only from this point forward. Keep Starter template
     options available in Store settings for existing Starter tenants, but do
     not offer them in the creation flow. Growth templates are discovered from
     their own minTier declaration, so future Growth templates appear here
     without another special-case list. */
  function growthTemplateSelect(id, current, standardLabel) {
    var html = '<select id="' + id + '">';
    html += '<option value=""' + (current ? "" : " selected") + ">" + esc(standardLabel || TEMPLATE_STANDARD_LABELS.create) + "</option>";
    STORE_TEMPLATES.filter(function (t) { return t.minTier === "growth"; }).forEach(function (t) {
      html += '<option value="' + esc(t.id) + '"' + (t.id === current ? " selected" : "") + ">" + esc(t.label) + "</option>";
    });
    return html + "</select>";
  }
  /* The tier picker follows the template because every runtime master has an
     exact tier gate. Leaving a starter master paired with Growth silently
     rendered the generic storefront, so all four template selections lock the
     package to the tier that actually serves that master. */
  function syncTierLock(selectId, tierId) {
    var sel = $("#" + selectId), tier = $("#" + tierId);
    if (!sel || !tier) return;
    var t = templateSpec(sel.value);
    var floor = t && t.minTier ? t.minTier : null;
    var locked = !!(floor && t.lockTier);
    if (floor && locked) tier.value = floor;
    else if (floor && (!tier.value || tier.value === "starter")) tier.value = floor;
    else if (floor) tier.value = templateTierFor(t, tier.value);
    tier.disabled = locked;
    tier.setAttribute("aria-disabled", locked ? "true" : "false");
  }
  /* The custom colour block, shared by create and settings. prefix is the field
     prefix ("sc" on create, "st" in settings); the colour inputs become
     <prefix>-c-navy / -c-bg / -c-amber (ids kept from the original three-token
     form; the labels and the keys they write are family-aware). */
  function paletteColourField(prefix, key, label, value) {
    var id = prefix + "-c-" + key;
    return '<div class="field"><label for="' + id + '">' + label + '</label>' +
      '<div class="palette-code-row"><input type="color" id="' + id + '" value="' + esc(value) + '" aria-label="' + label + ' colour picker">' +
      '<input type="text" id="' + id + '-hex" class="palette-hex-input" value="' + esc(value) + '" maxlength="7" spellcheck="false" autocapitalize="off" placeholder="#RRGGBB" aria-label="' + label + ' hex colour code"></div></div>';
  }
  function paletteBlock(prefix, stored) {
    var parts = themeParts(stored);
    var p = parts.palette || paletteOf(null);
    paletteMemo[prefix] = { kind: parts.kind, raw: parts.raw, family: p.family,
      rendered: { ink: p.ink, bg: p.bg, surface: p.surface, accent: p.accent, line: p.line } };
    lastThemeSel[prefix] = null;
    var hint = "Five editable colours: text and headings, page background, soft surfaces, buttons and highlights, and borders. Existing palette keys and template settings are preserved.";
    return '<div class="field" id="' + prefix + '-custom" style="display:none">' +
      '<label>Custom colours</label>' +
      '<span class="hint">Admin-only controls. Set the storefront colours here; clients do not edit theme colours themselves.</span>' +
      '<div class="three-col">' +
      paletteColourField(prefix, "navy", "Text &amp; headings", p.ink) +
      paletteColourField(prefix, "bg", "Page background", p.bg) +
      paletteColourField(prefix, "surface", "Soft surfaces", p.surface) +
      paletteColourField(prefix, "amber", "Buttons &amp; highlights", p.accent) +
      paletteColourField(prefix, "line", "Borders", p.line) +
      "</div>" +
      '<span class="hint">' + hint + "</span></div>";
  }
  function readPalette(prefix) {
    return {
      ink: $('#' + prefix + '-c-navy').value,
      bg: $('#' + prefix + '-c-bg').value,
      surface: $('#' + prefix + '-c-surface').value,
      accent: $('#' + prefix + '-c-amber').value,
      line: $('#' + prefix + '-c-line').value
    };
  }
  /* Merge all five editable colours into the existing family-specific tokens.
     Unrelated theme metadata and additional legacy palette keys are preserved. */
  function mergePalette(prefix, now, memo) {
    var base = {};
    var rawObj = null;
    if (memo && memo.raw && typeof memo.raw === "object") rawObj = memo.raw;
    else if (memo && typeof memo.raw === "string" && memo.raw.charAt(0) === "{") {
      try { rawObj = JSON.parse(memo.raw); } catch (e) { rawObj = null; }
    }
    if (rawObj && typeof rawObj === "object") Object.keys(rawObj).forEach(function (k) {
      var value = rawObj[k];
      if (memo.kind === "fresh") {
        if (k === "preset") return;
        if (THEME_NON_COLOUR_KEYS.indexOf(k) !== -1 || !(typeof value === "string" && PALETTE_HEX.test(value.trim()))) base[k] = value;
      } else base[k] = value;
    });
    var family = (memo && memo.family) || paletteFamily(base);
    if (family === "neutral") family = "velora";
    var keys = PALETTE_FAMILIES[family];
    [["ink", keys.ink], ["bg", keys.bg], ["surface", keys.surface], ["accent", keys.accent], ["line", keys.line]].forEach(function (pair) {
      var val = now[pair[0]];
      if (!val) return;
      var prev = base[pair[1]];
      if (typeof prev === "string" && prev.toLowerCase() === String(val).toLowerCase()) return;
      base[pair[1]] = val;
    });
    return base;
  }
  /* Switching to a named preset changes the palette, not the store's media or content.
     Preserve every non-colour theme key (especially the independent desktop/mobile
     hero URLs) while dropping the previous custom swatches. */
  function themeWithPreset(raw, presetId) {
    var source = themeObject(raw) || {};
    var out = {};
    Object.keys(source).forEach(function (key) {
      var value = source[key];
      if (key === "preset") return;
      if (THEME_NON_COLOUR_KEYS.indexOf(key) !== -1) {
        out[key] = value;
        return;
      }
      if (typeof value === "string" && PALETTE_HEX.test(value.trim())) return;
      out[key] = value;
    });
    out.preset = String(presetId || "");
    return out;
  }

  function themeValue(prefix) {
    var sel = $("#" + prefix + "-theme");
    if (!sel) return "";
    var v = sel.value;
    if (v === "") return null;
    if (v !== "custom") {
      /* The store was already on this preset but its theme object carries more
         than the id (template marker, hero image). Hand back that object whole
         — returning the bare id drops the marker on the way to withTemplate()
         and the template is lost on a save that only touched the colours. */
      var mem = paletteMemo[prefix];
      var prevRaw = mem && mem.kind === "preset" ? mem.raw : null;
      if (prevRaw && typeof prevRaw === "object" && prevRaw.preset === v) return prevRaw;
      if (typeof prevRaw === "string" && prevRaw.trim().charAt(0) === "{") {
        try { var po = JSON.parse(prevRaw); if (po && po.preset === v) return prevRaw; } catch (e) { /* ignore */ }
      }
      /* A newly selected preset must not replace the whole theme object:
         that used to discard uploaded hero URLs, copy and template metadata. */
      var previous = paletteMemo[prefix] && paletteMemo[prefix].raw;
      return themeWithPreset(previous, v);
    }
    var now = readPalette(prefix);
    var memo = paletteMemo[prefix] || {};
    /* Nothing touched: hand back exactly what was in the row. Hex comparison is
       case-insensitive because <input type="color"> lowercases its value while
       the stored palette may hold #193D32 — that mismatch alone used to push an
       untouched save through the merge path. */
    var sameHex = function (a, b) { return String(a || "").toLowerCase() === String(b || "").toLowerCase(); };
    if (memo.rendered && sameHex(now.ink, memo.rendered.ink) && sameHex(now.bg, memo.rendered.bg) && sameHex(now.surface, memo.rendered.surface) && sameHex(now.accent, memo.rendered.accent) && sameHex(now.line, memo.rendered.line)) {
      if (memo.raw != null && memo.raw !== "") return memo.raw;
    }
    return mergePalette(prefix, now, memo);
  }
  /* Preset -> palette family, exactly as DESIGN_PRESETS in the runtime's
     src/lib/theme.ts declares it. Used only when an admin picks a preset and
     then switches to custom: the three inputs are seeded with that preset's own
     colours in that family's keys, so the custom design starts from the look
     just chosen instead of the house navy. */
  var PRESET_FAMILY = {
    "ivory-bronze": "velora", "navy-amber": "anaxx", "forest-cream": "neria",
    "plum-rose": "velora", "charcoal-gold": "anaxx", "sand-espresso": "neria",
    "slate-mist": "velora"
  };
  function paletteLum(hex) {
    var h = String(hex || "").replace("#", "");
    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    if (h.length < 6) return 0.5;
    var r = parseInt(h.slice(0, 2), 16) / 255, g = parseInt(h.slice(2, 4), 16) / 255, b = parseInt(h.slice(4, 6), 16) / 255;
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  }
  function seedPaletteFromPreset(prefix, presetId) {
    var p = null;
    STORE_PRESETS.forEach(function (x) { if (x.id === presetId) p = x; });
    if (!p || !p.swatch || p.swatch.length < 3) return;
    var inkEl = $("#" + prefix + "-c-navy"), bgEl = $("#" + prefix + "-c-bg");
    var surfaceEl = $("#" + prefix + "-c-surface"), accentEl = $("#" + prefix + "-c-amber"), lineEl = $("#" + prefix + "-c-line");
    if (!inkEl || !bgEl || !surfaceEl || !accentEl || !lineEl) return;
    /* Seed all five controls from the selected preset and its family defaults. */
    var byLum = p.swatch.slice().sort(function (a, b) { return paletteLum(a) - paletteLum(b); });
    var family = PRESET_FAMILY[presetId] || "anaxx";
    var keys = PALETTE_FAMILIES[family], defs = PALETTE_DEFAULTS[family];
    bgEl.value = byLum[2];
    accentEl.value = byLum[1];
    inkEl.value = byLum[0];
    surfaceEl.value = defs[keys.surface] || byLum[2];
    lineEl.value = defs[keys.line] || byLum[0];
    ["navy", "bg", "surface", "amber", "line"].forEach(function (key) {
      var picker = $("#" + prefix + "-c-" + key);
      var code = $("#" + prefix + "-c-" + key + "-hex");
      if (picker && code) code.value = picker.value;
    });
    var previous = paletteMemo[prefix] || {};
    paletteMemo[prefix] = { kind: "fresh", raw: previous.raw, family: family, rendered: null };
  }
  function syncDesignBlock(prefix, noteId) {
    var sel = $("#" + prefix + "-theme");
    if (!sel) return;
    var v = sel.value;
    var prev = lastThemeSel[prefix];
    lastThemeSel[prefix] = v;
    var box = $("#" + prefix + "-custom");
    if (box) box.style.display = v === "custom" ? "" : "none";
    if (v === "custom" && prev && prev !== "custom") seedPaletteFromPreset(prefix, prev);
    if (noteId && $("#" + noteId)) {
      $("#" + noteId).textContent = v === "custom"
        ? "Your own colours, saved as a palette object."
        : designNote(v);
    }
  }



  /* ---------- New store (creation screen, admin only) ----------
     One submit produces a runnable storefront: a single draft row in stores
     carrying a slug, a design, an optional logo, a WhatsApp number and a
     live_url that points at the shared runtime. Nothing is built, deployed or
     published here — the runtime reads the row and renders /s/<slug> from it,
     which is why a store can be created from a phone. */
  function designSelect(id, current) {
    var cur = current == null ? "" : String(current);
    var html = '<select id="' + id + '">';
    STORE_PRESETS.forEach(function (p) {
      html += '<option value="' + esc(p.id) + '"' + (p.id === cur ? " selected" : "") + ">" + esc(p.label) + "</option>";
    });
    html += '<option value="custom"' + (cur === "custom" ? " selected" : "") + ">Custom colours…</option>";
    return html + "</select>";
  }
  /* Social + pickup field helpers.
     Basic validation, deliberately forgiving about what a person types:
       - a bare "instagram.com/shop" gets https:// prefixed
       - http:// is refused rather than silently upgraded
       - the host must contain that network's own domain, so a typo cannot
         publish a link to the wrong site
     Empty is always allowed: these columns are optional, and blank means the
     icon simply does not render. */
  var SOCIAL_FIELDS = [
    { key: "instagram_url", input: "st-ig", label: "Instagram", hosts: ["instagram.com", "instagr.am"] },
    { key: "tiktok_url", input: "st-tt", label: "TikTok", hosts: ["tiktok.com"] },
    { key: "facebook_url", input: "st-fb", label: "Facebook", hosts: ["facebook.com", "fb.com"] },
    { key: "x_url", input: "st-x", label: "X", hosts: ["x.com", "twitter.com"] }
  ];
  function socialUrlValue(raw, hosts, label) {
    var v = String(raw == null ? "" : raw).trim();
    if (!v) return { value: null, error: "" };
    if (/^http:\/\//i.test(v)) {
      return { value: null, error: label + ": use https://, not http://" };
    }
    if (!/^https:\/\//i.test(v)) v = "https://" + v;
    var host = "";
    try { host = new URL(v).hostname.toLowerCase(); } catch (e) {
      return { value: null, error: label + ": that is not a valid URL" };
    }
    var ok = hosts.some(function (h) { return host === h || host.slice(-(h.length + 1)) === "." + h; });
    if (!ok) return { value: null, error: label + ": the link must be on " + hosts[0] };
    return { value: v, error: "" };
  }
  function readSocialFields() {
    var out = {}, errors = [];
    SOCIAL_FIELDS.forEach(function (f) {
      var el = $("#" + f.input);
      var r = socialUrlValue(el ? el.value : "", f.hosts, f.label);
      out[f.key] = r.value;
      if (r.error) {
        errors.push(r.error);
        if (el) el.setAttribute("aria-invalid", "true");
      } else if (el) {
        el.removeAttribute("aria-invalid");
      }
    });
    if (errors.length) throw new Error(errors.join(". ") + ".");
    return out;
  }
  function textOrNull(id) {
    var el = $("#" + id);
    var v = el ? String(el.value).trim() : "";
    return v ? v : null;
  }

  function designNote(id) {
    var p = STORE_PRESETS.filter(function (x) { return x.id === id; })[0];
    return p ? p.note : "Your own three colours: ink, page and accent.";
  }
  function swatchRow(colors) {
    return '<span class="swatch-row" aria-hidden="true">' + colors.map(function (c) {
      return '<span class="swatch" style="background:' + esc(c) + '"></span>';
    }).join("") + "</span>";
  }

  function createStoreForm(prefill) {
    openModal("New store",
      '<form id="store-create-form"><div id="create-alert" class="alert" style="display:none"></div>' +

      '<div class="field"><label for="sc-template">Storefront template</label>' +
        growthTemplateSelect("sc-template", null, TEMPLATE_STANDARD_LABELS.create) +
        '<span class="hint" id="sc-template-note">' + esc(templateNote(null)) + "</span>" +
        '<div id="sc-tpl-cats" class="tpl-cats" style="display:none"></div></div>' +

      '<div class="field"><label for="sc-name">Business name *</label><input id="sc-name" required placeholder="Ife Hair and Beauty Essentials" autocomplete="off"></div>' +
      '<div class="field"><label for="sc-display-name">Storefront display name (optional)</label><input id="sc-display-name" maxlength="60" placeholder="Ife Hair" autocomplete="off"><span class="hint">Short name shown in the storefront header and brand areas. Leave blank to use the full business name. Maximum 60 characters.</span></div>' +
      '<div class="field"><label for="sc-slug">Slug *</label><input id="sc-slug" required placeholder="glow-beauty" autocomplete="off" spellcheck="false">' +
      '<div id="sc-slug-check" class="alert" style="display:none"></div>' +
      '<span class="hint">The store’s address on the runtime (<code>/s/…</code>). Lowercase letters, digits and hyphens only — suggested from the name until you type your own.</span></div>' +
      '<div class="field"><label for="sc-tagline">Tagline</label><input id="sc-tagline" placeholder="Skincare that actually works"></div>' +

      '<div class="two-col">' +
      '<div class="field"><label for="sc-wa">WhatsApp number for orders</label><input id="sc-wa" inputmode="tel" placeholder="Store WhatsApp number" aria-describedby="sc-wa-error">' +
      '<span class="hint" id="sc-wa-error" role="status" aria-live="polite"></span>' +
      '<span class="hint">This store’s own ordering number. It is what the storefront’s WhatsApp buttons open.</span></div>' +
      '<div class="field"><label for="sc-currency">Currency</label>' + presetSelect("sc-currency", STORE_CURRENCIES, "NGN", "—") + "</div></div>" +

      '<div class="two-col">' +
      '<div class="field"><label for="sc-tier">Tier</label><input id="sc-tier" value="growth" readonly aria-readonly="true">' +
        '<span class="hint">All newly created storefronts use the Growth tier. Existing Starter stores are not changed.</span></div>' +
      '<div class="field"><label for="sc-theme">Storefront design</label>' + designSelect("sc-theme", "navy-amber") +
      '<span class="hint" id="sc-design-note">' + esc(designNote("navy-amber")) + "</span></div></div>" +

      '<div class="field" id="sc-custom" style="display:none">' +
        '<label>Custom colours</label>' +
        '<span class="hint">Admin-only controls. Set the colours here after the client tells you what they want; clients do not edit theme colours themselves.</span>' +
        '<div class="three-col">' +
          '<div class="field"><label for="sc-c-navy">Ink</label><input type="color" id="sc-c-navy" value="' + esc(CUSTOM_PALETTE_DEFAULT.navy) + '"></div>' +
          '<div class="field"><label for="sc-c-bg">Page</label><input type="color" id="sc-c-bg" value="' + esc(CUSTOM_PALETTE_DEFAULT.bg) + '"></div>' +
          '<div class="field"><label for="sc-c-amber">Accent</label><input type="color" id="sc-c-amber" value="' + esc(CUSTOM_PALETTE_DEFAULT.amber) + '"></div>' +
        "</div>" +
        '<span class="hint">Saved as a palette object with the three tokens the storefront actually reads: <code>navy</code> (ink), <code>bg</code> (page), <code>amber</code> (prices and buttons).</span></div>' +

      '<div class="field"><label for="sc-logo-file">Logo (optional)</label>' +
        '<input type="file" id="sc-logo-file" accept="image/*">' +
        '<div id="sc-logo-preview" class="logo-preview" style="display:none"><img alt="Logo preview"><button type="button" class="btn btn-ghost btn-sm" id="sc-logo-clear">Remove</button></div>' +
        '<span class="hint">Uploads to the same media bucket the rest of admin uses. Skip it and the store still works — you can add a logo later in Store settings.</span></div>' +

      '<div class="panel"><div class="panel-head"><h3>Hero images</h3><p class="hint">Optional. These image controls are available for every template, including Wig Starter, Wig Growth, Skin Starter and Skin Growth. You can also add or change them later in Store settings.</p></div>' +
        '<div class="field"><label for="sc-hero-mobile-file">Mobile hero image</label><input type="file" id="sc-hero-mobile-file" accept="image/jpeg,image/png,image/webp,image/avif">' +
        '<span class="hint">Used on phones and narrow screens. Portrait 4:5 recommended. JPG, PNG, WebP or AVIF, up to 12 MB.</span></div>' +
        '<div class="field"><label for="sc-hero-desktop-file">Desktop hero image — 16:9</label><input type="file" id="sc-hero-desktop-file" accept="image/jpeg,image/png,image/webp,image/avif">' +
        '<span class="hint">Used on wide screens (900px and wider). Upload exactly 16:9 — recommended 1920×1080 or 2560×1440. JPG, PNG, WebP or AVIF, up to 12 MB.</span></div></div>' +

      '<div class="field"><label>Store address</label>' +
        '<div class="link-preview" id="sc-live-url">—</div>' +
        '<span class="hint">Filled in automatically from the slug. The runtime serves it with no build and no deploy.</span></div>' +

      '<p class="hint">A new store is always created as a <strong>draft</strong>. Its template features remain intact, but it starts without demo products, sample brand copy or campaign imagery. Vendors can add their own content later. Nothing goes public until you publish it from the Stores list.</p>' +
      '<div class="modal-actions"><button type="button" class="btn btn-ghost" id="sc-cancel">Cancel</button><button class="btn btn-primary">Create store</button></div></form>');

    $("#sc-cancel").addEventListener("click", closeModal);
    wireWhatsAppInput("#sc-wa", "#sc-wa-error");
    var slugTouched = false;
    var tpl = null;

    function syncLive() {
      var slug = $("#sc-slug").value.trim() || storeSlug($("#sc-name").value);
      $("#sc-live-url").textContent = slug ? runtimeLiveUrl(slug) : "—";
    }
    function syncDesign() {
      var v = $("#sc-theme").value;
      $("#sc-custom").style.display = v === "custom" ? "" : "none";
      $("#sc-design-note").textContent = v === "custom"
        ? "Your own three colours, saved as a palette object."
        : designNote(v);
    }
    function applyTemplate(id) {
      var sel = $("#sc-template");
      if (sel) sel.value = id || "";
      tpl = STORE_TEMPLATES.filter(function (x) { return x.id === id; })[0] || null;
      /* The tier follows the template exactly as it does in Store settings:
         a locked master (Wig Growth, Skin Growth) forces its tier and disables
         the picker, a floor-only template (Wig Starter, Skin Starter) raises an
         empty/low tier to Starter without touching an existing Growth, and
         "Standard" hands the picker back. One helper, so the two forms cannot
         drift apart. */
      syncTierLock("sc-template", "sc-tier");
      var note = $("#sc-template-note");
      if (note) note.textContent = templateNote(id);
      var cats = $("#sc-tpl-cats");
      if (!tpl) { cats.style.display = "none"; cats.innerHTML = ""; return; }
      cats.style.display = "";
      cats.innerHTML = '<span class="hint">Starter categories for a ' + esc(tpl.label.toLowerCase()) +
        " store. Guidance only — nothing is created from this list:</span>" +
        '<span class="chip-row">' + tpl.categories.map(function (c) {
          return '<span class="chip">' + esc(c) + "</span>";
        }).join("") + "</span>" +
        (tpl.capNote ? '<span class="hint">' + esc(tpl.capNote) + "</span>" : "");
      if (!$("#sc-tagline").value.trim()) $("#sc-tagline").placeholder = tpl.tagline;
      /* The template owns the starting design. Picking a colour after this is a
         later, deliberate choice and only rewrites the design; the marker is
         merged in beside it on save, so the palette change never drops it. */
      $("#sc-theme").value = tpl.preset;
      syncDesign();
    }

    $("#sc-name").addEventListener("input", function () {
      if (!slugTouched) $("#sc-slug").value = storeSlug(this.value);
      syncLive();
    });
    $("#sc-slug").addEventListener("input", function () { slugTouched = true; syncLive(); });
    wireSlugCheck("#sc-slug", "sc-slug-check", null);

    $("#sc-template").addEventListener("change", function () { applyTemplate(this.value || null); });
    $("#sc-theme").addEventListener("change", syncDesign);
    $("#sc-logo-file").addEventListener("change", function () {
      var f = this.files && this.files[0];
      var box = $("#sc-logo-preview");
      if (!f) { box.style.display = "none"; return; }
      box.querySelector("img").src = URL.createObjectURL(f);
      box.style.display = "";
    });
    $("#sc-logo-clear").addEventListener("click", function () {
      $("#sc-logo-file").value = "";
      $("#sc-logo-preview").style.display = "none";
    });
    if (prefill) {
      $("#sc-name").value = prefill.business_name || "";
      $("#sc-slug").value = storeSlug(prefill.business_name || "");
      $("#sc-wa").value = prefill.whatsapp || "";
      $("#sc-currency").value = "NGN";
      $("#sc-tier").value = "growth";
      slugTouched = false;
    }
    syncLive();
    syncDesign();

    $("#store-create-form").addEventListener("submit", async function (e) {
      e.preventDefault();
      var btn = $("#store-create-form").querySelector(".btn-primary");
      clearAlert("create-alert");
      btn.disabled = true; btn.textContent = "Creating…";
      try {
        var name = $("#sc-name").value.trim();
        if (!name) throw new Error("A store name is required.");
        var slug = $("#sc-slug").value.trim() || storeSlug(name);
        var issue = slugIssue(slug);
        if (issue) throw new Error(issue);
        var whatsapp = storeWhatsAppValue("#sc-wa", "#sc-wa-error");
        setSlugCheck("sc-slug-check", "busy", "Checking that slug…");
        var taken = await slugTaken(slug, null);
        if (taken) {
          setSlugCheck("sc-slug-check", "err", "That slug is already taken.");
          throw new Error("That slug is already taken. Pick a different one.");
        }
        setSlugCheck("sc-slug-check", "ok", "That slug is available.");

        /* The logo is optional and must never block creation: a failed upload
           becomes a note on the result panel, not a dead end. */
        var logoUrl = "", logoWarn = "";
        var file = $("#sc-logo-file").files[0];
        if (file) {
          btn.textContent = "Uploading logo…";
          try { logoUrl = await uploadImage(file, "stores"); }
          catch (upErr) {
            logoWarn = "The logo did not upload (" + (upErr.message || "unknown error") + "), so the store was created without one. You can add it in Store settings.";
          }
          btn.textContent = "Creating…";
        }

        var design = $("#sc-theme").value;
        var theme = design === "custom"
          ? { navy: $("#sc-c-navy").value, bg: $("#sc-c-bg").value, amber: $("#sc-c-amber").value }
          : design;
        var mobileHeroUrl = "";
        var mobileHeroFile = $("#sc-hero-mobile-file").files[0];
        if (mobileHeroFile) {
          var mobileIssue = heroFileIssue(mobileHeroFile);
          if (mobileIssue) throw new Error(mobileIssue);
          btn.textContent = "Uploading mobile hero…";
          mobileHeroUrl = await uploadImage(mobileHeroFile, "stores/" + slug + "/hero");
        }
        var desktopHeroUrl = "";
        var desktopHeroFile = $("#sc-hero-desktop-file").files[0];
        if (desktopHeroFile) {
          var desktopIssue = heroDesktopFileIssue(desktopHeroFile);
          if (desktopIssue) throw new Error(desktopIssue);
          var desktopDimensions = await storeImageDimensions(desktopHeroFile);
          desktopIssue = heroDesktopFileIssue(desktopHeroFile, desktopDimensions.width, desktopDimensions.height);
          if (desktopIssue) throw new Error(desktopIssue);
          btn.textContent = "Uploading desktop banner…";
          /* Preserve the exact 16:9 source dimensions; do not resize this upload. */
          desktopHeroUrl = await uploadImage(desktopHeroFile, "stores/" + slug + "/hero", true);
        }
        /* Which template is picked, if any. The marker goes into the theme and
           a template with a tier floor (Wig Growth -> growth) overrides the tier
           picker: the master only renders on Growth, so a mismatched pair would
           silently render a starter store with a wig marker on it. The select is
           the source of truth: reading the DOM here means the pick holds even if
           the tier lock moved the tier afterwards. */
        var tplId = $("#sc-template").value || null;
        var tpl = tplId ? templateSpec(tplId) : null;
        theme = withTemplate(theme, tplId);
        theme = themeObject(theme) || {};
        var displayName = $("#sc-display-name") ? $("#sc-display-name").value.trim().slice(0, 60) : "";
        if (displayName) theme.display_name = displayName;
        theme = withHeroMobileImage(theme, mobileHeroUrl);
        theme = withHeroDesktopImage(theme, desktopHeroUrl);
        /* Fresh client stores start with no demo copy. The runtime keeps the template structure and functional UI while leaving brand voice fields empty until the vendor supplies them. */
        theme.blankCopy = true;

        var row = {
          name: name,
          slug: slug,
          customer_name: prefill && prefill.contact_name || null,
          owner_email: prefill && prefill.email || null,
          notes: prefill ? [
            "Created from approved client intake.",
            prefill.category ? "Category: " + prefill.category : "",
            prefill.city_state ? "Location: " + prefill.city_state : "",
            prefill.sells ? "Products sold: " + prefill.sells : "",
            prefill.channels && prefill.channels.length ? "Selling channels: " + prefill.channels.join(", ") : "",
            prefill.products_count ? "Approximate product count: " + prefill.products_count : "",
            prefill.has_logo === true ? "Logo: ready" : prefill.has_logo === false ? "Logo: not ready" : "Logo: not specified",
            prefill.has_domain === true ? "Owns domain: yes" + (prefill.domain_name ? " (" + prefill.domain_name + ")" : "") : prefill.has_domain === false ? "Owns domain: no" : "Domain: not specified",
            prefill.preferred_plan ? "Requested plan: " + prefill.preferred_plan : "",
            prefill.needs ? "Requested functionality: " + prefill.needs : "",
            prefill.notes || ""
          ].filter(Boolean).join("\n") : null,
          tagline: $("#sc-tagline").value.trim() || null,
          logo_url: logoUrl || null,
          whatsapp_number: whatsapp,
          currency: $("#sc-currency").value || "NGN",
          tier: "growth",
          theme: themeColumn(theme),
          live_url: runtimeLiveUrl(slug),
          status: "draft"
        };
        var created = await saveRow("stores", row);
        if (!created || !created.id) {
          var noIdError = new Error("The store was created, but the database did not return its id for verification. Check Stores before retrying.");
          noIdError.code = "CREATE_VERIFY";
          throw noIdError;
        }
        var verification;
        try {
          verification = await db.from("stores").select("slug,tier,theme").eq("id", created.id).maybeSingle();
        } catch (verifyErr) {
          var thrownReadError = new Error("The store was created, but read-back verification failed: " + (verifyErr.message || "unknown error") + ". Check Stores before retrying.");
          thrownReadError.code = "CREATE_VERIFY";
          throw thrownReadError;
        }
        if (!verification || verification.error) {
          var readError = new Error("The store was created, but read-back verification failed: " + (verification && verification.error && verification.error.message || "unknown error") + ". Check Stores before retrying.");
          readError.code = "CREATE_VERIFY";
          throw readError;
        }
        var actual = verification.data || {};
        var expectedMarker = templateMarker(tplId);
        var drift = [];
        if (actual.slug !== row.slug) drift.push("slug");
        if (String(actual.tier || "") !== String(row.tier || "")) drift.push("tier");
        if (themeMarkerValue(actual.theme) !== (expectedMarker ? String(expectedMarker).toLowerCase() : null)) drift.push("template marker");
        if (drift.length) {
          var driftError = new Error("The store was created, but read-back verification found drift in " + drift.join(", ") + ". Check Stores before retrying.");
          driftError.code = "CREATE_VERIFY";
          throw driftError;
        }
        created = Object.assign({}, created, actual);
        var resultWarnings = [logoWarn];
        /* Seed only the Gadget Growth template. Other store templates keep
           their existing category setup and existing stores are untouched. */
        if (tplId === "gadget-growth") {
          try { await seedGadgetDefaultCategories(created.id); }
          catch (categoryErr) {
            resultWarnings.push("The Gadget store was created, but its default categories could not be saved: " + (categoryErr.message || "unknown error") + ". Open Categories and retry before adding products.");
          }
        }
        if (prefill && prefill.id) {
          try {
            var linked = await db.from("client_intakes").update({ store_id: created.id, onboarding_status: "in_progress" }).eq("id", prefill.id).select("id");
            if (linked.error || !linked.data || !linked.data.length) throw (linked.error || new Error("intake link not confirmed"));
            prefill.store_id = created.id;
            prefill.onboarding_status = "in_progress";
            await loadIntakes(); renderOnboarding();
          } catch (linkErr) {
            resultWarnings.push("The draft store was created, but its intake record could not be linked automatically. Check Client Onboarding before creating another store.");
          }
        }
        try {
          await loadStores();
          renderStores();
          if (!storesState.ready && storesState.error) {
            resultWarnings.push("The store was created and verified, but the Stores list could not be refreshed: " + storesState.error);
          }
        } catch (refreshErr) {
          resultWarnings.push("The store was created and verified, but the Stores list could not be refreshed: " + (refreshErr.message || "unknown error"));
        }
        showStoreCreated(created, resultWarnings.filter(Boolean).join(" "));
      } catch (err) {
        if (err.code === "INVALID_WHATSAPP") {
          btn.disabled = false; btn.textContent = "Create store";
          return;
        }
        var msg = err.message || "unknown error";
        if (isDuplicateSlug(err)) {
          setSlugCheck("sc-slug-check", "err", "That slug is already taken.");
          msg = "That slug is already taken. Pick a different one.";
        }
        stuckAlert("create-alert", err.code === "CREATE_VERIFY"
          ? msg
          : (/^that slug/i.test(msg) ? msg : "Could not create the store: " + msg), false);
        btn.disabled = false; btn.textContent = "Create store";
      }
    });
  }

  /* Result panel after a successful create: the name, a link that actually
     opens (preview flag while the store is still a draft) and Copy. */
  function showStoreCreated(s, warn) {
    s = s || {};
    var view = storeViewUrl(s);
    openModal("Store created",
      '<div class="created-panel">' +
        '<div class="created-head">' +
          (s.logo_url ? '<img class="store-logo" src="' + esc(s.logo_url) + '" alt="">' : "") +
          "<div><strong>" + esc(s.name || "") + "</strong>" +
          (s.slug ? '<br><code class="hint">' + esc(s.slug) + "</code>" : "") + "</div>" +
        "</div>" +
        (warn ? '<div class="alert alert-warn">' + esc(warn) + "</div>" : "") +
        '<div class="link-preview" id="created-url">' + esc(view) + "</div>" +
        '<div class="created-actions">' +
          '<a class="btn btn-primary" href="' + esc(view) + '" target="_blank" rel="noopener">Open live store</a>' +
          '<button type="button" class="btn btn-outline" id="created-copy">Copy link</button>' +
        "</div>" +
        '<p class="hint">This store is a <strong>draft</strong>, so the link above carries <code>?preview=1</code> and opens the real storefront without publishing it. The public sees nothing until you publish from the Stores list. It also has no products yet — add some, or the shop opens empty.</p>' +
        '<div class="modal-actions">' +
          '<button type="button" class="btn btn-ghost" id="created-add-products">Add products</button>' +
          '<button type="button" class="btn btn-primary" id="created-done">Done</button>' +
        "</div>" +
      "</div>");
    $("#created-copy").addEventListener("click", function () { copyText(view, this); });
    $("#created-done").addEventListener("click", closeModal);
    $("#created-add-products").addEventListener("click", function () {
      storesState.activeId = s.id;
      closeModal();
      switchView("store-detail");
    });
  }

  /* ---------- Store settings (edit an existing store) ----------
     Only the public-facing settings live here: name, tagline, logo_url,
     currency, whatsapp_number, tier and theme preset. owner_email, notes,
     customer_name, cloudflare_project, repo_url and live_url stay out —
     they are internal and handled elsewhere. */
  /* Compare a form value against what the row holds. String() alone turned two
     different palettes into the same "[object Object]", so a real theme change
     could read as "nothing changed" and an unchanged one could read as drift. */
  function sameVal(a, b) {
    var norm = function (v) {
      if (v == null) return "";
      if (typeof v === "object") { try { return JSON.stringify(v); } catch (e) { return String(v); } }
      return String(v);
    };
    return norm(a) === norm(b);
  }
  /* The theme column is text, so the row comes back as the JSON string the
     database stored while the form holds a live object. Comparing those as
     strings flagged every design save as "Saved, but the database still shows
     old values for: theme" even though the write had landed — which reads
     exactly like a save that did not take. Compare the parsed value. */
  function themeComparable(v) {
    if (v == null) return null;
    if (typeof v === "object") return v;
    var str = String(v).trim();
    if (str.charAt(0) === "{") { try { return JSON.parse(str); } catch (e) { return str; } }
    return str;
  }
  function sortedTheme(o) {
    var out = {};
    Object.keys(o).sort().forEach(function (k) { out[k] = o[k]; });
    return out;
  }
  function sameTheme(a, b) {
    var x = themeComparable(a), y = themeComparable(b);
    if ((x && typeof x === "object") || (y && typeof y === "object")) {
      if (!x || !y || typeof x !== "object" || typeof y !== "object") return false;
      try { return JSON.stringify(sortedTheme(x)) === JSON.stringify(sortedTheme(y)); } catch (e) { return false; }
    }
    return sameVal(x == null ? "" : x, y == null ? "" : y);
  }
  /* ---------- Hero image, kept inside the store's theme object ----------
     The storefront used to pick the hero itself (first product photo). A client
     should be able to choose it, but stores has no hero column and this run
     allows no migration, so the choice rides in the theme JSON the row already
     carries, as `hero_image_url`. The runtime's resolveHeroImage() reads it
     first and only then falls back to the first product image.
     The merge rule is the palette rule: never rebuild the object, set or remove
     this one key and let every other theme key survive a save untouched. A
     preset-only store (theme is just "ivory-bronze") becomes
     {preset: "ivory-bronze", hero_image_url: …}, which the runtime's
     presetFor() reads for the preset's own tokens — the design does not move. */
  function themeObject(raw) {
    if (raw && typeof raw === "object") return raw;
    if (typeof raw !== "string") return null;
    var str = raw.trim();
    if (!str) return null;
    if (str.charAt(0) === "{") {
      try { var o = JSON.parse(str); return o && typeof o === "object" ? o : null; } catch (e) { return null; }
    }
    if (PALETTE_HEX.test(str)) return { base: str };
    return { preset: str };
  }
  function heroFromTheme(raw) {
    var o = themeObject(raw) || {};
    /* Older Growth stores may still carry the three-image settings. Prefer
       the centre image so the existing mobile hero remains the chosen image. */
    var candidates = [o.hero_image_center_url, o.hero_image_url, o.hero_image_left_url, o.hero_image_right_url];
    for (var i = 0; i < candidates.length; i++) {
      if (typeof candidates[i] === "string" && candidates[i].trim()) return candidates[i];
    }
    return "";
  }
  function withHeroImage(theme, url) {
    var v = String(url == null ? "" : url).trim();
    if (v && !/^(https?:\/\/|\/(?!\/))/i.test(v)) throw new Error("The hero image must be an https:// URL or a path starting with /.");
    var o = themeObject(theme), out = {};
    if (o) Object.keys(o).forEach(function (k) {
      if (k !== "hero_image_left_url" && k !== "hero_image_center_url" && k !== "hero_image_right_url") out[k] = o[k];
    });
    if (v) out.hero_image_url = v; else delete out.hero_image_url;
    return Object.keys(out).length ? out : null;
  }
  function withWordmarkImage(theme, url) {
    var v = String(url == null ? "" : url).trim(), o = themeObject(theme) || {};
    var current = typeof o.wordmark_image_url === "string" ? o.wordmark_image_url : "";
    if (v === current) return theme;
    if (v && !/^https:\/\//i.test(v)) throw new Error("The wordmark image must use an https:// URL.");
    var out = Object.assign({}, o);
    if (v) out.wordmark_image_url = v; else delete out.wordmark_image_url;
    return Object.keys(out).length ? out : null;
  }
  function wordmarkImageFromTheme(theme) {
    var o = themeObject(theme) || {};
    return typeof o.wordmark_image_url === "string" ? o.wordmark_image_url : "";
  }

  /* Curated system-font pairings for text-only storefront wordmarks. */
  var WORDMARK_FONT_PRESETS = [
    ["", "Template default"],
    ["editorial", "Editorial — refined serif + clean sans"],
    ["modern-luxury", "Modern Luxury — elegant serif + geometric sans"],
    ["minimal", "Minimal — crisp sans + neutral sans"],
    ["boutique", "Boutique — soft serif + humanist sans"],
    ["bold-modern", "Bold Modern — strong sans + compact sans"],
    ["classic", "Classic — traditional serif + classic sans"]
  ];
  function wordmarkFontFromTheme(theme) {
    var o = themeObject(theme) || {};
    var v = typeof o.wordmark_font_preset === "string" ? o.wordmark_font_preset : "";
    return WORDMARK_FONT_PRESETS.some(function (p) { return p[0] === v; }) ? v : "";
  }
  function withWordmarkFont(theme, value) {
    var v = String(value == null ? "" : value).trim();
    if (!WORDMARK_FONT_PRESETS.some(function (p) { return p[0] === v; })) throw new Error("Choose a valid wordmark font pairing.");
    var o = themeObject(theme) || {}, current = typeof o.wordmark_font_preset === "string" ? o.wordmark_font_preset : "";
    if (v === current) return theme;
    var out = Object.assign({}, o);
    if (v) out.wordmark_font_preset = v; else delete out.wordmark_font_preset;
    return Object.keys(out).length ? out : null;
  }
  /* Store-scoped wordmark width. The storefront derives height from the
     uploaded image's natural aspect ratio, so the complete artwork scales. */
  function wordmarkSizeFromTheme(theme, viewport) {
    var o = themeObject(theme) || {};
    var key = viewport === "mobile" ? "wordmark_width_mobile" : "wordmark_width_desktop";
    var fallback = viewport === "mobile" ? 180 : 260;
    var min = viewport === "mobile" ? 100 : 120;
    var max = viewport === "mobile" ? 360 : 480;
    var n = Number(o[key]);
    return Number.isFinite(n) && n >= min && n <= max ? Math.round(n) : fallback;
  }
  function withWordmarkSize(theme, mobile, desktop) {
    var values = [
      ["wordmark_width_mobile", mobile, 100, 360],
      ["wordmark_width_desktop", desktop, 120, 480]
    ];
    var o = themeObject(theme) || {}, out = Object.assign({}, o), changed = false;
    values.forEach(function (item) {
      var n = Number(item[1]);
      if (!Number.isFinite(n) || Math.floor(n) !== n || n < item[2] || n > item[3]) {
        throw new Error("Wordmark width must be a whole number between " + item[2] + " and " + item[3] + " px.");
      }
      if (Number(o[item[0]]) === n && o[item[0]] != null) return;
      out[item[0]] = n; changed = true;
    });
    return changed ? out : theme;
  }
  /* Per-store favicon: stored on the theme with a version stamp, so a replaced
     icon gets a new URL query and the browser cannot keep serving the old one. */
  function withStoreFavicon(theme, url) {
    var v = String(url == null ? "" : url).trim(), o = themeObject(theme) || {};
    var current = typeof o.favicon_url === "string" ? o.favicon_url : "";
    if (v === current) return theme;
    if (v && !/^(https:\/\/|\/(?!\/))/i.test(v)) throw new Error("The favicon must be an https:// URL or a path starting with /.");
    if (v && !/\.(svg|png|ico|jpe?g|webp|avif)(\?|$)/i.test(v) && !/^data:image\//i.test(v)) {
      throw new Error("That favicon URL is not an SVG, PNG, ICO or other image file.");
    }
    var out = Object.assign({}, o);
    if (v) { out.favicon_url = v; out.favicon_version = String(Date.now()); }
    else { delete out.favicon_url; delete out.favicon_version; }
    return Object.keys(out).length ? out : null;
  }
  function faviconFromTheme(theme) {
    var o = themeObject(theme) || {};
    return typeof o.favicon_url === "string" ? o.favicon_url : "";
  }

  /* The card laid over the hero (Skincare Growth). Its label, heading and
     text are the copy fields; this holds visibility and the button. */
  var HERO_CARD_TEMPLATES = ["skin-growth"];
  function heroCardFromTheme(theme) {
    var o = themeObject(theme) || {}, c = o.hero_card;
    return c && typeof c === "object" ? c : {};
  }
  function withHeroCard(theme, values) {
    var next = {};
    ["hidden", "hide_label", "hide_title", "hide_text"].forEach(function (k) { if (values[k] === true) next[k] = true; });
    var label = String(values.button_text || "").trim(), url = String(values.button_url || "").trim();
    if (url && !/^(whatsapp$|https:\/\/|#[\w-]+$|\/(?!\/))/i.test(url)) {
      throw new Error("The card button must go to a page such as /shop, an https:// link, or the word whatsapp.");
    }
    if (!!label !== !!url) throw new Error("A card button needs both its text and its destination.");
    if (label) { next.button_text = label.slice(0, 40); next.button_url = url; }
    var o = themeObject(theme) || {};
    if (JSON.stringify(next) === JSON.stringify(heroCardFromTheme(theme))) return theme;
    var out = Object.assign({}, o);
    if (Object.keys(next).length) out.hero_card = next; else delete out.hero_card;
    return Object.keys(out).length ? out : null;
  }
  function heroCardCopyFromTheme(theme) {
    var o = themeObject(theme) || {};
    return {
      label: typeof o.copy_floatingLabel === "string" ? o.copy_floatingLabel : "",
      title: typeof o.copy_floatingTitle === "string" ? o.copy_floatingTitle : "",
      text: typeof o.copy_floatingText === "string" ? o.copy_floatingText : ""
    };
  }
  function withHeroCardCopy(theme, values) {
    var o = themeObject(theme) || {};
    var map = [
      ["copy_floatingLabel", "label"],
      ["copy_floatingTitle", "title"],
      ["copy_floatingText", "text"]
    ];
    var changed = false;
    var out = Object.assign({}, o);
    map.forEach(function (pair) {
      var key = pair[0], field = pair[1];
      var next = String(values && values[field] != null ? values[field] : "").trim();
      var prev = typeof o[key] === "string" ? o[key] : "";
      if (next === prev) return;
      changed = true;
      if (next) out[key] = next;
      else delete out[key];
    });
    if (!changed) return theme;
    return Object.keys(out).length ? out : null;
  }

  /* Editable decorative & campaign image slots per template. Never touches
     product photography; blank removes the decorative image from the storefront's own default image. */
  var DECORATIVE_IMAGE_SLOTS = {
    "skin-growth": [
      { key: "promo", label: "Promotion banner image" },
      { key: "story", label: "Brand story image" },
      { key: "ritual", label: "Morning ritual image" },
      { key: "evening", label: "Evening ritual image" },
      { key: "texture", label: "Texture / detail image" }
    ],
    "skin-starter": [
      { key: "promo", label: "Promotion banner image" },
      { key: "ritual", label: "Morning ritual image" },
      { key: "evening", label: "Evening ritual image" },
      { key: "texture", label: "Texture / detail image" }
    ]
  };
  function decorativeImagesFromTheme(theme) {
    var o = themeObject(theme) || {}, d = o.decorative_images;
    if (typeof d === "string") { try { d = JSON.parse(d); } catch (e) { d = null; } }
    return d && typeof d === "object" ? Object.assign({}, d) : {};
  }
  function withDecorativeImages(theme, values) {
    var o = themeObject(theme) || {};
    var prev = decorativeImagesFromTheme(theme);
    var next = Object.assign({}, prev);
    Object.keys(values || {}).forEach(function (k) {
      var v = String(values[k] == null ? "" : values[k]).trim();
      if (v && (!/^(https:\/\/|\/(?!\/))/i.test(v) || /[\\\s]/.test(v))) {
        throw new Error("Decorative image URLs must start with https:// or /, without spaces.");
      }
      if (v) next[k] = v;
      else delete next[k];
    });
    if (JSON.stringify(next) === JSON.stringify(prev)) return theme;
    var out = Object.assign({}, o);
    if (Object.keys(next).length) out.decorative_images = next;
    else delete out.decorative_images;
    return Object.keys(out).length ? out : null;
  }
  function decorativeImagesBlock(templateId, theme) {
    var slots = DECORATIVE_IMAGE_SLOTS[templateId] || [];
    if (!slots.length) return "";
    var saved = decorativeImagesFromTheme(theme);
    return slots.map(function (slot) {
      var url = typeof saved[slot.key] === "string" ? saved[slot.key] : "";
      var id = "st-dec-" + slot.key;
      return '<div class="field" data-dec-slot="' + esc(slot.key) + '">' +
        '<label for="' + id + '">' + esc(slot.label) + '</label>' +
        '<input id="' + id + '" value="' + esc(url) + '" placeholder="https://… (blank = no image)">' +
        '<input type="file" id="' + id + '-file" accept="image/jpeg,image/png,image/webp,image/avif" style="margin-top:8px">' +
        '<button type="button" class="btn btn-outline btn-sm" id="' + id + '-clear" style="margin-top:8px">Remove image</button>' +
        '<div class="img-preview wide" id="' + id + '-preview" hidden><img alt="' + esc(slot.label) + ' preview" style="max-height:120px;object-fit:contain;background:#f4f1eb"><div class="img-preview-body"><span class="bar" aria-hidden="true"></span><span class="hint"></span></div></div>' +
      '</div>';
    }).join("");
  }
  function textOverridesFromTheme(theme) {
    var o = themeObject(theme) || {}, t = o.text_overrides;
    if (typeof t === "string") { try { t = JSON.parse(t); } catch (e) { t = null; } }
    return t && typeof t === "object" ? Object.assign({}, t) : {};
  }
  /* Only wording that differs from the default is stored, so a cleared box
     always falls back safely. Entries for other templates are left alone. */
  function setTextOverride(draft, original, value) {
    var v = String(value == null ? "" : value).trim();
    if (!v || v === original) delete draft[original]; else draft[original] = v;
    return draft;
  }
  function withTextOverrides(theme, draft) {
    if (JSON.stringify(draft) === JSON.stringify(textOverridesFromTheme(theme))) return theme;
    var out = Object.assign({}, themeObject(theme) || {});
    if (Object.keys(draft).length) out.text_overrides = draft; else delete out.text_overrides;
    return Object.keys(out).length ? out : null;
  }
  function storefrontTextBlock(templateId, theme, draft) {
    var all = (window.ANAXX_STOREFRONT_TEXT || {})[templateId];
    if (!all) return '<span class="hint">No wording list is available for this template.</span>';
    var o = themeObject(theme) || {};
    var groups = all[o.blankCopy === true ? "blank" : "sample"] || {};
    var n = 0;
    return Object.keys(groups).map(function (name) {
      var fields = groups[name].filter(function (t) { return !/^\d/.test(t); }).map(function (t) {
        var id = "st-text-" + (n++);
        var value = Object.prototype.hasOwnProperty.call(draft, t) ? draft[t] : t;
        return '<div class="field" data-text-field><label for="' + id + '">' + esc(t.length > 70 ? t.slice(0, 70) + "…" : t) + "</label>" +
          '<textarea id="' + id + '" rows="' + (t.length > 90 ? 4 : 1) + '" data-text-key="' + esc(t) + '">' + esc(value) + "</textarea></div>";
      }).join("");
      return '<details><summary style="padding:12px 0;cursor:pointer;font-weight:600">' + esc(name) + "</summary>" + fields + "</details>";
    }).join("");
  }

  var HERO_POSITIONS = [
    ["50% 50%", "Centre"],
    ["50% 35%", "Slightly above centre"],
    ["50% 65%", "Slightly below centre"],
    ["50% 20%", "Upper focus"],
    ["50% 80%", "Lower focus"],
    ["35% 50%", "Left focus"],
    ["65% 50%", "Right focus"]
  ];
  function heroPositionFromTheme(theme) {
    var o = themeObject(theme) || {};
    var v = String(o.hero_image_position || "50% 50%");
    return HERO_POSITIONS.some(function (p) { return p[0] === v; }) ? v : "50% 50%";
  }
  function withHeroPosition(theme, position) {
    var value = String(position || "50% 50%");
    if (!HERO_POSITIONS.some(function (p) { return p[0] === value; })) value = "50% 50%";
    if (heroPositionFromTheme(theme) === value) return theme;
    var o = themeObject(theme);
    var out = {};
    if (o) Object.keys(o).forEach(function (k) { out[k] = o[k]; });
    out.hero_image_position = value;
    return out;
  }

  /* Optional wide-desktop art direction. These keys are deliberately separate
     from hero_image_url / hero_image_position: clearing a banner must never
     clear the transparent portrait used on mobile and as the fallback. */
  function heroMobileFromTheme(theme) {
    var o = themeObject(theme) || {};
    return typeof o.hero_mobile_image_url === "string" ? o.hero_mobile_image_url : "";
  }
  function withHeroMobileImage(theme, url) {
    var v = String(url == null ? "" : url).trim();
    if (v && (!/^(https:\/\/|\/(?!\/))/i.test(v) || /[\\\s]/.test(v))) {
      throw new Error("The mobile hero image must be an https:// URL or a path starting with /, without spaces.");
    }
    var o = themeObject(theme), out = {};
    if (o) Object.keys(o).forEach(function (k) { out[k] = o[k]; });
    if (v) out.hero_mobile_image_url = v;
    else delete out.hero_mobile_image_url;
    return Object.keys(out).length ? out : null;
  }

  function heroDesktopFromTheme(theme) {
    var o = themeObject(theme) || {};
    return typeof o.hero_desktop_image_url === "string" ? o.hero_desktop_image_url : "";
  }
  function withHeroDesktopImage(theme, url) {
    var v = String(url == null ? "" : url).trim();
    if (v && (!/^(https:\/\/|\/(?!\/))/i.test(v) || /[\\\s]/.test(v))) {
      throw new Error("The desktop banner image must be an https:// URL or a path starting with /, without spaces.");
    }
    var o = themeObject(theme), out = {};
    if (o) Object.keys(o).forEach(function (k) { out[k] = o[k]; });
    if (v) out.hero_desktop_image_url = v;
    else {
      delete out.hero_desktop_image_url;
      delete out.hero_desktop_image_position;
    }
    return Object.keys(out).length ? out : null;
  }
  function heroDesktopPositionFromTheme(theme) {
    var o = themeObject(theme) || {};
    var v = String(o.hero_desktop_image_position || "50% 50%");
    return HERO_POSITIONS.some(function (p) { return p[0] === v; }) ? v : "50% 50%";
  }
  function withHeroDesktopPosition(theme, position) {
    var o = themeObject(theme) || {};
    if (typeof o.hero_desktop_image_url !== "string" || !o.hero_desktop_image_url.trim()) return theme;
    var value = String(position || "50% 50%");
    if (!HERO_POSITIONS.some(function (p) { return p[0] === value; })) value = "50% 50%";
    if (o.hero_desktop_image_position === value || (!o.hero_desktop_image_position && value === "50% 50%")) return theme;
    var out = Object.assign({}, o);
    out.hero_desktop_image_position = value;
    return out;
  }


  var WIG_STARTER_COPY_KEYS = "brand.wordmark brand.wordmarkAccent site.description hero.eyebrow hero.support hero.imageAlt hero.cta.primary hero.cta.secondary editorial.eyebrow editorial.heading editorial.body.1 editorial.body.2 editorial.imageAlt editorial.caption promo.eyebrow promo.heading promo.body promo.cta.label reassurance.1.body reassurance.2.body reassurance.3.body reassurance.4.body footer.email footer.address.line1 footer.hours footer.note about.hero.prefix about.hero.emphasis about.eyebrow about.heading about.body.1 about.body.2 about.body.3 about.media.alt collections.support collections.imageAlt collections.intro collections.newArrivals.body collections.standards.1.title collections.standards.1.body collections.standards.2.title collections.standards.2.body collections.standards.3.title collections.standards.3.body collections.help.heading collections.help.body contact.hero.prefix contact.hero.emphasis contact.support contact.whatsapp.body contact.studio.body contact.ordering.body contact.recommend.body shop.eyebrow shop.heading shop.description home.categories.eyebrow home.categories.heading home.bestsellers.eyebrow home.bestsellers.heading home.bestsellers.body home.styles.eyebrow home.styles.heading home.styles.body home.new.eyebrow home.new.heading home.help.eyebrow home.help.heading whatsapp.float whatsapp.floatLabel whatsapp.contactQuestion whatsapp.askRecommendation whatsapp.productQuestion checkout.intro marquee.label social.instagram.label social.tiktok.label cart.empty cart.deliveryNote".split(" ");
  var WIG_STARTER_ARRAY_KEYS = ["announcement", "trust"];
  var WIG_STARTER_CATEGORY_IDS = ["lace-front-wigs", "glueless-wigs", "hd-lace-wigs", "human-hair-bundles", "closures-frontals", "hair-accessories"];

  function copyGroup(key) {
    if (key.indexOf("category.") === 0) return "Categories";
    return key.split(".")[0].replace(/([a-z])([A-Z])/g, "$1 $2");
  }
  function copyLabel(key) {
    var parts = key.split(".");
    if (parts[0] === "category") {
      var id = parts[1].replace(/-/g, " ");
      return id.replace(/\b\w/g, function (c) { return c.toUpperCase(); }) + " — " + (parts[2] === "shortName" ? "Short name" : parts[2].replace(/([A-Z])/g, " $1").replace(/^./, function (c) { return c.toUpperCase(); }));
    }
    return parts.slice(1).join(" · ").replace(/([A-Z])/g, " $1").replace(/[._]/g, " ").replace(/\b\w/g, function (c) { return c.toUpperCase(); });
  }
  function designCopySpecs(templateId) {
    if (templateId === "skin-growth") {
      var growth = [
        ["copy_announcement","Announcement bar","Announcements",false],
        ["copy_heroEyebrow","Hero eyebrow","Hero",false],
        ["copy_heroHeadline","Hero heading","Hero",true],
        ["copy_heroSubtext","Hero description","Hero",true],
        ["copy_heroPrimaryCta","Primary hero button","Hero",false],
        ["copy_heroSecondaryCta","Secondary hero button","Hero",false],
        ["copy_floatingTitle","Floating card title","Hero",false],
        ["copy_floatingText","Floating card text","Hero",true],
        ["copy_floatingLabel","Floating card label","Hero",false],
        ["copy_promoEyebrow","Promotion eyebrow","Promotion",false],
        ["copy_promoHeading","Promotion heading","Promotion",false],
        ["copy_promoText","Promotion description","Promotion",true],
        ["copy_promoCta","Promotion button","Promotion",false],
        ["copy_storyEyebrow","Story eyebrow","Brand story",false],
        ["copy_storyHeading","Story heading","Brand story",false],
        ["copy_storyParagraph1","Story paragraph 1","Brand story",true],
        ["copy_storyParagraph2","Story paragraph 2","Brand story",true],
        ["copy_storyCta","Story button","Brand story",false],
        ["copy_orderNote","Footer order note","Contact & footer",true],
        ["copy_whatsappNote","WhatsApp note","Contact & footer",true],
        ["longDescription","Footer brand description","Brand identity",true],
        ["wordmark","Wordmark","Brand identity",false],
        ["wordmarkAccent","Wordmark accent","Brand identity",false],
        ["email","Contact email","Contact & footer",false],
        ["address","Business address","Contact & footer",true],
        ["hours","Opening hours","Contact & footer",false],
        ["siteUrl","Canonical website URL","Search & SEO",false],
        ["seoTitle","SEO page title","Search & SEO",false],
        ["seoDescription","SEO description","Search & SEO",true]
      ];
      return growth.map(function (x) { return { key:x[0], label:x[1], group:x[2], multiline:x[3] }; });
    }
    if (templateId === "skin-starter") {
      var starterSkin = [
        ["copy_announcement","Announcement bar","Announcements",false],
        ["copy_heroEyebrow","Hero eyebrow","Hero",false],
        ["copy_heroHeadline","Hero heading","Hero",true],
        ["copy_heroSubtext","Hero description","Hero",true],
        ["copy_heroPrimaryCta","Hero button label","Hero",false],
        ["copy_heroImageAlt","Hero image description (alt text)","Hero",true],
        ["copy_benefit1Title","Trust point 1 heading","Trust points",false],
        ["copy_benefit1Text","Trust point 1 description","Trust points",true],
        ["copy_benefit2Title","Trust point 2 heading","Trust points",false],
        ["copy_benefit2Text","Trust point 2 description","Trust points",true],
        ["copy_benefit3Title","Trust point 3 heading","Trust points",false],
        ["copy_benefit3Text","Trust point 3 description","Trust points",true],
        ["copy_featuredEyebrow","Featured section eyebrow","Featured products",false],
        ["copy_featuredTitle","Featured section heading","Featured products",false],
        ["copy_featuredDesc","Featured section description","Featured products",true],
        ["copy_collectionEyebrow","Collection eyebrow","Collection",false],
        ["copy_collectionTitle","Collection heading","Collection",false],
        ["copy_collectionDesc","Collection description","Collection",true],
        ["copy_bagEyebrow","Shopping bag eyebrow","Shopping bag",false],
        ["copy_bagTitle","Shopping bag heading","Shopping bag",false],
        ["copy_bagEmptyTitle","Empty bag heading","Shopping bag",false],
        ["copy_bagEmptyText","Empty bag description","Shopping bag",true],
        ["copy_bagNote","Checkout / delivery note","Shopping bag",true],
        ["copy_bagCta","Order button label","Shopping bag",false],
        ["copy_orderNote","Footer order note","Contact & footer",true],
        ["longDescription","Footer brand description","Brand identity",true],
        ["wordmark","Wordmark","Brand identity",false],
        ["wordmarkAccent","Wordmark accent","Brand identity",false],
        ["email","Contact email","Contact & footer",false],
        ["address","Business address","Contact & footer",true],
        ["hours","Opening hours","Contact & footer",false],
        ["siteUrl","Canonical website URL","Search & SEO",false],
        ["seoTitle","SEO page title","Search & SEO",false],
        ["seoDescription","SEO description","Search & SEO",true]
      ];
      return starterSkin.map(function (x) { return { key:x[0], label:x[1], group:x[2], multiline:x[3] }; });
    }
    if (templateId === "wig-starter") {
      var keys = WIG_STARTER_COPY_KEYS.slice();
      var headlineInsertAt = keys.indexOf("hero.eyebrow") + 1;
      keys.splice(headlineInsertAt, 0, "hero.headline.1", "hero.headline.2", "hero.headline.3");
      ["brand.wordmark","Wordmark","Brand identity",false],
      ["brand.wordmarkAccent","Wordmark accent / descriptor","Brand identity",false],
      ["footer.address.line2","footer.address.country","footer.social.instagram","footer.social.tiktok"].forEach(function (k) { keys.push(k); });
      WIG_STARTER_ARRAY_KEYS.forEach(function (k) { if (keys.indexOf(k) < 0) keys.push(k); });
      WIG_STARTER_CATEGORY_IDS.forEach(function (id) {
        ["name","shortName","caption","description"].forEach(function (field) { keys.push("category."+id+"."+field); });
      });
      return keys.map(function (key) {
        var isArray = WIG_STARTER_ARRAY_KEYS.indexOf(key) !== -1;
        var longText = isArray || /(?:description|support|body|intro|note|prefix|emphasis|caption|Alt|heading|tagline|hours)$/i.test(key);
        var headlineLabels = {"hero.headline.1":"Hero heading — line 1","hero.headline.2":"Hero heading — line 2","hero.headline.3":"Hero heading — line 3"};
        return { key:key, label:headlineLabels[key] || copyLabel(key), group: key.indexOf("hero.headline.") === 0 ? "Hero" : copyGroup(key), multiline:longText, array:isArray };
      });
    }
    if (templateId === "wig") {
      return [
        { key: "copy_heroTitle", label: "Hero heading", group:"Hero", multiline: true },
        { key: "copy_heroSub", label: "Hero description", group:"Hero", multiline: true },
        { key: "copy_heroEyebrow", label: "Hero eyebrow", group:"Hero", multiline: false },
        { key: "copy_heroButton", label: "Hero button label", group:"Hero", multiline: false },
        { key: "copy_featuredTitle", label: "Featured products heading", group:"Catalogue", multiline: false },
        { key: "copy_announce", label: "Announcement bar", group:"Announcements", multiline: false },
        { key: "copy_tagline", label: "Store tagline", group:"Brand identity", multiline: true },
        { key: "copy_wordmark", label: "Header wordmark", group:"Brand identity", multiline: false },
        { key: "copy_wordmarkAccent", label: "Header descriptor", group:"Brand identity", multiline: false },
        { key: "copy_aboutTitle", label: "About heading", group:"Brand story", multiline: false },
        { key: "copy_aboutBody", label: "About paragraphs (blank line between)", group:"Brand story", multiline: true },
        { key: "copy_contactLine", label: "Contact introduction", group:"Contact & footer", multiline: true },
        { key: "copy_footerBlurb", label: "Footer description", group:"Contact & footer", multiline: true },
        { key: "copy_benefit1", label: "Style guide text", group:"Trust points", multiline: false },
        { key: "benefit1_enabled", label: "Show Style guide", group:"Trust points", checkbox: true },
        { key: "copy_benefit2", label: "Length & fit text", group:"Trust points", multiline: false },
        { key: "benefit2_enabled", label: "Show Length & fit", group:"Trust points", checkbox: true },
        { key: "copy_benefit3", label: "Delivery service text", group:"Trust points", multiline: false },
        { key: "benefit3_enabled", label: "Show Delivery service", group:"Trust points", checkbox: true },
        { key: "copy_benefit4", label: "Styling support text", group:"Trust points", multiline: false },
        { key: "benefit4_enabled", label: "Show Styling support", group:"Trust points", checkbox: true },
        { key: "copy_email", label: "Contact email", group:"Contact & footer", multiline: false },
        { key: "copy_hours", label: "Opening hours", group:"Contact & footer", multiline: false },
        { key: "copy_location", label: "Store location", group:"Contact & footer", multiline: false }
      ];
    }
    return [];
  }

  function designCopyValue(theme, templateId, key) {
    var raw = themeObject(theme) || {};
    if (templateId === "wig-starter") {
      var overrides = raw.starterCopy;
      if (typeof overrides === "string") {
        try { overrides = JSON.parse(overrides); } catch (e) { overrides = {}; }
      }
      return overrides && typeof overrides[key] === "string" ? overrides[key] : "";
    }
    return typeof raw[key] === "string" || typeof raw[key] === "boolean" ? raw[key] : "";
  }

  function designCopyBlock(templateId, theme, drafts) {
    var specs = designCopySpecs(templateId);
    if (!specs.length) return '<div class="field"><span class="hint">This template has no additional text controls here. Store name, tagline and hero image remain editable above.</span></div>';
    var draft = drafts[templateId] || {};
    var groups = [];
    specs.forEach(function (spec) {
      var group = spec.group || "Storefront copy";
      var last = groups[groups.length - 1];
      if (!last || last.name !== group) groups.push({ name:group, fields:[] });
      groups[groups.length - 1].fields.push(spec);
    });
    return '<p class="hint copy-editor-hint">Only the text supported by this store template is shown. Leave a field blank to keep the template default. These changes apply to this store only.</p>' + groups.map(function (group, index) {
      var fields = group.fields.map(function (spec) {
        var value = Object.prototype.hasOwnProperty.call(draft, spec.key)
          ? draft[spec.key]
          : designCopyValue(theme, templateId, spec.key);
        var id = "st-copy-" + spec.key.replace(/[^a-z0-9]+/gi, "-");
        if (spec.checkbox && value === "") value = true;
        var control = spec.checkbox
          ? '<input type="checkbox" id="' + id + '" data-copy-key="' + esc(spec.key) + '"' + (value !== false ? " checked" : "") + '>'
          : spec.multiline
            ? '<textarea id="' + id + '" data-copy-key="' + esc(spec.key) + '" rows="' + (spec.array ? "4" : "3") + '">' + esc(value) + '</textarea>'
            : '<input id="' + id + '" data-copy-key="' + esc(spec.key) + '" value="' + esc(value) + '">';
        var hint = spec.array ? '<span class="hint">Enter one item per line; each line becomes one rotating message or headline line.</span>' : "";
        return '<div class="field"><label for="' + id + '">' + esc(spec.label) + '</label>' + control + hint + '</div>';
      }).join("");
      var open = index === 0 ? " open" : "";
      return '<details class="copy-group"' + open + '><summary>' + esc(group.name) + ' <span class="copy-group-count">' + group.fields.length + '</span></summary><div class="copy-group-body">' + fields + '</div></details>';
    }).join("");
  }

  function wigTrustCopyBlock(theme) {
    var specs = designCopySpecs("wig").filter(function (spec) { return spec.group === "Trust points"; });
    return '<p class="hint">Edit the four trust messages shown beneath the hero. Each message can be hidden independently. Leave text blank to use the template default.</p>' +
      specs.map(function (spec) {
        var value = designCopyValue(theme, "wig", spec.key);
        if (spec.checkbox && value === "") value = true;
        var id = "st-wig-trust-" + spec.key;
        var control = spec.checkbox
          ? '<label class="check-row"><input type="checkbox" id="' + id + '" data-wig-trust-key="' + esc(spec.key) + '"' + (value !== false ? " checked" : "") + '> ' + esc(spec.label) + '</label>'
          : '<div class="field"><label for="' + id + '">' + esc(spec.label) + '</label><input id="' + id + '" data-wig-trust-key="' + esc(spec.key) + '" value="' + esc(value) + '"></div>';
        return control;
      }).join("");
  }

  function readWigTrustCopy() {
    var values = {};
    document.querySelectorAll("#st-wig-trust-controls [data-wig-trust-key]").forEach(function (input) {
      values[input.getAttribute("data-wig-trust-key")] = input.type === "checkbox" ? input.checked : input.value;
    });
    return values;
  }

  function withWigTrustCopy(theme, values) {
    var out = Object.assign({}, themeObject(theme) || {});
    designCopySpecs("wig").filter(function (spec) { return spec.group === "Trust points"; }).forEach(function (spec) {
      if (spec.checkbox) {
        out[spec.key] = values[spec.key] !== false;
        return;
      }
      var value = String(values[spec.key] || "").trim();
      if (value) out[spec.key] = value; else delete out[spec.key];
    });
    return out;
  }

  function readDesignCopy(templateId) {
    var values = {};
    var arrayKeys = WIG_STARTER_ARRAY_KEYS;
    document.querySelectorAll("#st-copy-controls [data-copy-key]").forEach(function (input) {
      var key = input.getAttribute("data-copy-key");
      var value = input.type === "checkbox" ? input.checked : input.value;
      if (arrayKeys.indexOf(key) !== -1) value = value.split(/\r?\n/).map(function (v) { return v.trim(); }).filter(Boolean).join(" | ");
      values[key] = value;
    });
    return values;
  }

  function withDesignCopy(theme, templateId, values) {
    var specs = designCopySpecs(templateId);
    if (!specs.length) return theme;
    var out = themeObject(theme) || {};
    out = Object.assign({}, out);
    if (templateId === "wig-starter") {
      var starterCopy = out.starterCopy;
      if (typeof starterCopy === "string") {
        try { starterCopy = JSON.parse(starterCopy); } catch (e) { starterCopy = {}; }
      }
      starterCopy = starterCopy && typeof starterCopy === "object" ? Object.assign({}, starterCopy) : {};
      specs.forEach(function (spec) {
        var value = String(values[spec.key] || "").trim();
        if (value) starterCopy[spec.key] = value;
        else delete starterCopy[spec.key];
      });
      if (Object.keys(starterCopy).length) out.starterCopy = starterCopy;
      else delete out.starterCopy;
    } else {
      specs.forEach(function (spec) {
        if (spec.checkbox) {
          out[spec.key] = values[spec.key] !== false;
          return;
        }
        var value = String(values[spec.key] || "").trim();
        if (value) out[spec.key] = value;
        else delete out[spec.key];
      });
    }
    return out;
  }

  function storeForm(s) {
    if (!s) return createStoreForm();
    var textDraft = textOverridesFromTheme(s.theme);
    var socialMetaDraft = themeObject(s.theme) || {};
    openModal("Store settings",
      '<form id="store-form"><div id="store-alert" class="alert" style="display:none"></div>' +
      '<div class="field"><label for="st-name">Business name *</label><input id="st-name" value="' + esc(s.name) + '" required placeholder="Ife Hair and Beauty Essentials"></div>' +
      '<div class="field"><label for="st-display-name">Storefront display name (optional)</label><input id="st-display-name" maxlength="60" value="' + esc((themeObject(s.theme) || {}).display_name || "") + '" placeholder="Ife Hair"><span class="hint">Short name shown in the storefront header and brand areas. Leave blank to use the full business name. Maximum 60 characters.</span></div>' +
      '<div class="field"><label for="st-tagline">Tagline</label><input id="st-tagline" value="' + esc(s.tagline || "") + '" placeholder="Skincare that actually works">' +
      '<span class="hint">The one line under the store name on the storefront. Leave blank and the default copy shows instead.</span></div>' +
      '<div class="panel" id="st-social-sharing-panel"><div class="panel-head"><h3>Social sharing &amp; SEO</h3><p class="hint">Control how this storefront appears when its link is shared.</p></div>' +
      '<div class="field"><label for="st-social-title">Sharing title</label><input id="st-social-title" maxlength="120" value="' + esc(socialMetaDraft.social_title || "") + '" placeholder="Blank uses the store name and tagline"></div>' +
      '<div class="field"><label for="st-social-description">Sharing description</label><textarea id="st-social-description" rows="2" maxlength="300" placeholder="Blank uses the automatically generated store description">' + esc(socialMetaDraft.social_description || "") + '</textarea></div>' +
      '<div class="field"><label for="st-social-image-file">Social sharing thumbnail</label><input type="file" id="st-social-image-file" accept="image/jpeg,image/png,image/webp,image/avif" style="margin-top:8px"><input type="hidden" id="st-social-image-url" value="' + esc(socialMetaDraft.social_image_url || "") + '"><div class="img-preview wide" id="st-social-image-preview" hidden><img alt="Store social thumbnail preview" style="aspect-ratio:1200/630;height:auto;object-fit:cover"><div class="img-preview-body"><span class="bar" aria-hidden="true"></span><span class="hint"></span></div></div><button type="button" class="btn btn-outline btn-sm" id="st-social-image-clear" style="margin-top:8px">Remove thumbnail</button><span class="hint">Recommended 1200 × 630 px. JPG, PNG, WebP or AVIF, up to 5 MB. If left empty, the storefront uses its existing hero image or logo as the fallback.</span></div></div>' +

      '<div class="field"><label for="st-pickup-line">Pickup line</label><input id="st-pickup-line" value="' + esc(s.pickup_line || "") + '" placeholder="Pickup: 12 Aba Road, Port Harcourt">' +
      '<span class="hint">Shown in the storefront pickup band. Blank uses the default line.</span></div>' +
      '<div class="field"><label for="st-pickup-note">Pickup note</label><textarea id="st-pickup-note" rows="2" placeholder="Weekdays 10am to 6pm. Call before you come.">' + esc(s.pickup_note || "") + '</textarea>' +
      '<span class="hint">Optional second line: opening hours, delivery, how to collect.</span></div>' +

      '<div class="field"><label>Social links</label>' +
      '<div class="two-col">' +
      '<div class="field"><label for="st-ig">Instagram</label><input id="st-ig" inputmode="url" spellcheck="false" placeholder="https://instagram.com/yourshop" value="' + esc(s.instagram_url || "") + '"></div>' +
      '<div class="field"><label for="st-tt">TikTok</label><input id="st-tt" inputmode="url" spellcheck="false" placeholder="https://tiktok.com/@yourshop" value="' + esc(s.tiktok_url || "") + '"></div></div>' +
      '<div class="two-col">' +
      '<div class="field"><label for="st-fb">Facebook</label><input id="st-fb" inputmode="url" spellcheck="false" placeholder="https://facebook.com/yourshop" value="' + esc(s.facebook_url || "") + '"></div>' +
      '<div class="field"><label for="st-x">X</label><input id="st-x" inputmode="url" spellcheck="false" placeholder="https://x.com/yourshop" value="' + esc(s.x_url || "") + '"></div></div>' +
      '<div id="st-social-check" class="alert" style="display:none"></div>' +
      '<span class="hint">Rendered as icons only in the storefront footer, and only for the ones you fill in. https is required and the link has to be on that network.</span></div>' +
      '<div class="field"><label for="st-logo">Logo (upload or paste a URL)</label><input id="st-logo" value="' + esc(s.logo_url || "") + '" placeholder="https://…"><input type="file" id="st-logo-file" accept="image/*" style="margin-top:8px">' +
      '<div class="img-preview" id="st-logo-preview" hidden><img alt="Logo preview"><div class="img-preview-body"><span class="bar" aria-hidden="true"></span><span class="hint"></span></div></div>' +
      '<span class="hint">Shown as a circle in the storefront header. Leave it blank and no logo is displayed.</span></div>' +
      '<div class="panel" id="st-hero-images-panel"><div class="panel-head"><h3>Responsive hero images</h3><p class="hint">Set separate images for phones and desktop screens. These controls work across all supported wig and skincare templates.</p></div>' +
      '<div class="field" id="st-hero-mobile-wrap"><label for="st-hero-mobile">Mobile hero image (optional)</label>' +
      '<input id="st-hero-mobile" value="' + esc(heroMobileFromTheme(s.theme)) + '" placeholder="https://… (blank = use main hero)">' +
      '<input type="file" id="st-hero-mobile-file" accept="image/jpeg,image/png,image/webp,image/avif" style="margin-top:8px">' +
      '<button type="button" class="btn btn-outline btn-sm" id="st-hero-mobile-clear" style="margin-top:8px">Clear mobile image</button>' +
      '<div class="img-preview wide" id="st-hero-mobile-preview" hidden><img alt="Mobile hero preview" style="aspect-ratio:4/5;height:auto;object-fit:contain;background:#f4f1eb"><div class="img-preview-body"><span class="bar" aria-hidden="true"></span><span class="hint"></span></div></div>' +
      '<span class="hint">Used on phone and narrow screens. Portrait images work best (4:5 recommended). JPG, PNG, WebP or AVIF, up to 12 MB. Blank uses the main hero image.</span></div>' +
      '<div class="field" id="st-hero-desktop-wrap"><label for="st-hero-desktop">Desktop hero image — 16:9 (optional)</label>' +
      '<input id="st-hero-desktop" value="' + esc(heroDesktopFromTheme(s.theme)) + '" placeholder="https://… (blank = use main hero)">' +
      '<input type="file" id="st-hero-desktop-file" accept="image/jpeg,image/png,image/webp,image/avif" style="margin-top:8px">' +
      '<button type="button" class="btn btn-outline btn-sm" id="st-hero-desktop-clear" style="margin-top:8px">Clear desktop hero image</button>' +
      '<div class="img-preview wide" id="st-hero-desktop-preview" hidden><img alt="Desktop hero preview" style="aspect-ratio:16/9;height:auto;object-fit:contain;background:#f4f1eb"><div class="img-preview-body"><span class="bar" aria-hidden="true"></span><span class="hint"></span></div></div>' +
      '<span class="hint">Used on wide screens (900px and wider). Upload exactly 16:9 — recommended 1920×1080 or 2560×1440. JPG, PNG, WebP or AVIF, up to 12 MB. Blank uses the main hero image. Clearing this field never removes the mobile or main image.</span></div>' +
      '</div>' +
      '<div class="field"><label for="st-hero">Main hero / fallback image (optional)</label>' +
      '<input id="st-hero" value="' + esc(heroFromTheme(s.theme)) + '" placeholder="https://… (blank = automatic)">' +
      '<input type="file" id="st-hero-file" accept="image/jpeg,image/png,image/webp,image/avif" style="margin-top:8px">' +
      '<div class="img-preview wide" id="st-hero-preview" hidden><img alt="Hero image preview"><div class="img-preview-body"><span class="bar" aria-hidden="true"></span><span class="hint"></span></div></div>' +
      '<span class="hint">Used as the fallback when a separate mobile or desktop image is not set. Blank keeps the template’s automatic image.</span></div>' +
      '<div class="field" id="st-hero-position-wrap"><label for="st-hero-position">Hero image focus</label><select id="st-hero-position">' + HERO_POSITIONS.map(function (p) { return '<option value="' + p[0] + '"' + (heroPositionFromTheme(s.theme) === p[0] ? " selected" : "") + '>' + esc(p[1]) + '</option>'; }).join("") + '</select><span class="hint">Adjusts the crop for Wig Growth. Centre is the default.</span></div>' +
      '<div class="field" id="st-hero-desktop-position-wrap"><label for="st-hero-desktop-position">Desktop hero image focus</label><select id="st-hero-desktop-position">' + HERO_POSITIONS.map(function (p) { return '<option value="' + p[0] + '"' + (heroDesktopPositionFromTheme(s.theme) === p[0] ? " selected" : "") + '>' + esc(p[1]) + '</option>'; }).join("") + '</select><span class="hint">Used only if a pasted banner needs cropping to 16:9. Exact 16:9 uploads show in full; Centre is recommended.</span></div>' +
      '<div class="two-col">' +
      '<div class="field"><label for="st-currency">Currency</label>' + presetSelect("st-currency", STORE_CURRENCIES, s.currency, "—") + "</div>" +
      '<div class="field"><label for="st-wa">WhatsApp number for orders</label><input id="st-wa" value="' + esc(s.whatsapp_number || "") + '" inputmode="tel" placeholder="Store WhatsApp number" aria-describedby="st-wa-error">' +
      '<span class="hint" id="st-wa-error" role="status" aria-live="polite"></span>' +
      '<span class="hint">This store’s own ordering number — the number the storefront’s WhatsApp buttons open. It is not the number on the marketing website (that one lives in Site settings).</span></div></div>' +
      '<div class="two-col">' +
      '<div class="field"><label for="st-tier">Tier</label>' + presetSelect("st-tier", STORE_TIERS, s.tier, "—") + "</div>" +
      '<div class="field"><label for="st-theme">Storefront design</label>' + themeSelect("st-theme", s.theme) + "</div></div>" +
      '<div class="field"><label for="st-template">Storefront template</label>' + templateSelect("st-template", currentTemplateId(s.theme)) +
      '<span class="hint" id="st-template-note">' + esc(templateNote(currentTemplateId(s.theme))) + "</span></div>" +
      paletteBlock("st", s.theme) +
      '<div class="panel"><div class="panel-head"><h3>Brand assets &amp; header</h3></div>' +
      '<div class="field"><label for="st-wordmark-file">Uploaded wordmark (SVG or transparent PNG)</label><input type="file" id="st-wordmark-file" accept=".svg,.png,image/svg+xml,image/png" style="margin-top:8px">' +
        '<div class="img-preview" id="st-wordmark-preview" hidden><img alt="Wordmark preview" style="object-fit:contain;background:#f4f1eb;padding:12px"></div>' +
        '<span class="hint">SVG is preferred for crisp scaling. Transparent PNG is also supported. The image replaces the text wordmark in the storefront header. Leave no new file selected to keep the current one.</span>' +
        '<label><input type="checkbox" id="st-wordmark-remove"> Remove the uploaded wordmark and show the text name</label></div>' +
      '<div class="field"><label for="st-wordmark-font">Text wordmark font pairing</label><select id="st-wordmark-font">' +
        WORDMARK_FONT_PRESETS.map(function (p) { return '<option value="' + p[0] + '"' + (wordmarkFontFromTheme(s.theme) === p[0] ? " selected" : "") + '>' + esc(p[1]) + '</option>'; }).join("") +
        '</select><span class="hint">Applies only to text wordmarks. Each pairing loads its chosen fonts so the appearance stays consistent across phones and desktop; uploaded image wordmarks are unchanged.</span></div>' +
      '<div class="two-col" id="st-wordmark-size-wrap">' +
        '<div class="field"><label for="st-wordmark-mobile-size">Mobile wordmark width (px)</label><input id="st-wordmark-mobile-size" type="number" min="100" max="360" step="1" value="' + wordmarkSizeFromTheme(s.theme, "mobile") + '"></div>' +
        '<div class="field"><label for="st-wordmark-desktop-size">Desktop wordmark width (px)</label><input id="st-wordmark-desktop-size" type="number" min="120" max="480" step="1" value="' + wordmarkSizeFromTheme(s.theme, "desktop") + '"></div>' +
      '</div><span class="hint">Controls the complete uploaded wordmark width independently on phones and desktop. Height follows automatically to preserve the original proportions. Defaults: 180 px mobile and 260 px desktop.</span>' +
      '<div class="field"><label for="st-favicon">Browser tab icon (favicon)</label>' +
        '<input id="st-favicon" value="' + esc(faviconFromTheme(s.theme)) + '" placeholder="https://… (blank = template default)">' +
        '<input type="file" id="st-favicon-file" accept=".svg,.png,.ico,image/svg+xml,image/png,image/x-icon,image/vnd.microsoft.icon" style="margin-top:8px">' +
        '<button type="button" class="btn btn-outline btn-sm" id="st-favicon-clear" style="margin-top:8px">Clear favicon</button>' +
        '<div class="img-preview" id="st-favicon-preview" hidden><img alt="Favicon preview" style="object-fit:contain;background:#f4f1eb;padding:12px;max-width:96px"></div>' +
        '<span class="hint">Square SVG, PNG or ICO up to 2 MB (512×512 PNG or larger is ideal). Blank keeps the template icon. Saving replaces the tab icon on the live storefront; the old icon is not cached by browsers.</span></div></div>' +
      '<div class="panel" id="st-card-wrap"' + (HERO_CARD_TEMPLATES.indexOf(currentTemplateId(s.theme)) === -1 ? " hidden" : "") + '><div class="panel-head"><h3>Hero overlay card</h3><p class="hint">Content, button and visibility for the card laid over the hero image. Leave text blank to keep the template default.</p></div>' +
        '<div class="field"><label for="st-card-label">Small label</label><input id="st-card-label" value="' + esc(heroCardCopyFromTheme(s.theme).label) + '" placeholder="The ' + esc(s.name || "Store") + ' Ritual"></div>' +
        '<div class="field"><label for="st-card-title">Heading</label><input id="st-card-title" value="' + esc(heroCardCopyFromTheme(s.theme).title) + '" placeholder="Blank = template default"></div>' +
        '<div class="field"><label for="st-card-text">Supporting text</label><textarea id="st-card-text" rows="2" placeholder="Blank = template default">' + esc(heroCardCopyFromTheme(s.theme).text) + '</textarea></div>' +
        '<label><input type="checkbox" id="st-card-hidden"' + (heroCardFromTheme(s.theme).hidden ? " checked" : "") + '> Hide the whole card</label><br>' +
        '<label><input type="checkbox" id="st-card-hide-label"' + (heroCardFromTheme(s.theme).hide_label ? " checked" : "") + '> Hide the small label</label><br>' +
        '<label><input type="checkbox" id="st-card-hide-title"' + (heroCardFromTheme(s.theme).hide_title ? " checked" : "") + '> Hide the heading</label><br>' +
        '<label><input type="checkbox" id="st-card-hide-text"' + (heroCardFromTheme(s.theme).hide_text ? " checked" : "") + '> Hide the supporting text</label><br>' +
        '<div class="field"><label for="st-card-button">Button text</label><input id="st-card-button" maxlength="40" value="' + esc(heroCardFromTheme(s.theme).button_text || "") + '" placeholder="Blank = no button"></div>' +
        '<div class="field"><label for="st-card-url">Button destination</label><input id="st-card-url" value="' + esc(heroCardFromTheme(s.theme).button_url || "") + '" placeholder="/shop, https://… or whatsapp"></div></div>' +
      '<details class="panel" id="st-decorative-wrap"' + (!(DECORATIVE_IMAGE_SLOTS[currentTemplateId(s.theme)] || []).length ? " hidden" : "") + '><summary style="cursor:pointer;font-weight:600;padding:4px 0">Decorative &amp; campaign images</summary><p class="hint" style="margin-top:8px">Optional campaign and section images. Product images are managed separately. Leave a URL blank or remove an uploaded image to keep that section image-free.</p>' +
        '<div id="st-decorative-controls">' + decorativeImagesBlock(currentTemplateId(s.theme), s.theme) + '</div></details>' +
      '<div class="panel" id="st-wig-trust-panel"' + (currentTemplateId(s.theme) !== "wig" ? " hidden" : "") + '><div class="panel-head"><h3>Design &amp; Copy</h3><p class="hint">Wig Growth trust-strip wording and visibility.</p></div><div id="st-wig-trust-controls">' + wigTrustCopyBlock(s.theme) + '</div></div>' +
      '<div class="panel"><div class="panel-head"><h3>All other storefront wording</h3><p class="hint">Each box shows the current text. Change it to replace it; clear it to restore the default. This store only.</p></div>' +
        '<div class="field"><input id="st-text-search" type="search" placeholder="Search wording…" aria-label="Search wording"></div>' +
        '<div id="st-text-controls">' + storefrontTextBlock(currentTemplateId(s.theme), s.theme, textOverridesFromTheme(s.theme)) + "</div></div>" +
      '<div class="field"><label for="st-slug">URL slug (public address)</label>' +
      '<div class="store-link-controls"><input id="st-slug" value="' + esc(s.slug) + '" readonly spellcheck="false" aria-label="URL slug"><button type="button" class="btn btn-outline btn-sm" id="st-slug-change">Change slug</button></div>' +
      '<div id="st-slug-check" class="alert" style="display:none"></div>' +
      '<span class="hint" id="st-slug-hint">Public address: <code>/s/' + esc(s.slug) + '</code>. Changing the slug changes this address, so every link already shared breaks — that is why it is a separate, confirmed action.</span>' +
      liveLinkPanelHtml(s) + "</div>" +
      '<div class="modal-actions"><button type="button" class="btn btn-ghost" id="st-cancel">Cancel</button><button class="btn btn-primary">Save settings</button></div></form>');

    $("#st-cancel").addEventListener("click", closeModal);
    wireWhatsAppInput("#st-wa", "#st-wa-error");
    /* Previews open with whatever the store already has saved, so an existing
       logo or hero is visible before anything is touched. */
    wirePreview("#st-logo", "#st-logo-file", "#st-logo-preview");
    wirePreview("#st-hero", "#st-hero-file", "#st-hero-preview");
    wireDesktopBannerPreview("#st-hero-desktop", "#st-hero-desktop-file", "#st-hero-desktop-preview");
    wirePreview("#st-hero-mobile", "#st-hero-mobile-file", "#st-hero-mobile-preview");
    wirePreview("#st-favicon", "#st-favicon-file", "#st-favicon-preview");
    var socialImageCleared = false;
    var socialImageInput = $("#st-social-image-file");
    if (socialImageInput) socialImageInput.addEventListener("change", function () {
      var file = this.files && this.files[0]; if (!file) return;
      if (["image/jpeg", "image/png", "image/webp", "image/avif"].indexOf(file.type) === -1 || file.size > 5 * 1024 * 1024) {
        toast("Choose a JPG, PNG, WebP or AVIF thumbnail no larger than 5 MB."); this.value = ""; return;
      }
      socialImageCleared = false;
      setPreview("#st-social-image-preview", URL.createObjectURL(file), "Preview only — Save settings to upload.");
    });
    setPreview("#st-social-image-preview", socialMetaDraft.social_image_url || "", socialMetaDraft.social_image_url ? "Currently saved thumbnail." : "");
    var socialImageClear = $("#st-social-image-clear");
    if (socialImageClear) socialImageClear.addEventListener("click", function () {
      socialImageCleared = true;
      $("#st-social-image-url").value = "";
      if (socialImageInput) socialImageInput.value = "";
      setPreview("#st-social-image-preview", "", "Thumbnail will be removed when saved.", "done");
    });
    setPreview("#st-favicon-preview", /^(https:\/\/|\/(?!\/)|data:image\/)/i.test(faviconFromTheme(s.theme)) ? faviconFromTheme(s.theme) : "", faviconFromTheme(s.theme) ? "Currently saved favicon." : "");
    var savedMobileHero = heroMobileFromTheme(s.theme);
    var mobileHeroCleared = false;
    var faviconCleared = false;
    $("#st-favicon").addEventListener("input", function () { faviconCleared = false; });
    var faviconClearBtn = $("#st-favicon-clear");
    if (faviconClearBtn) faviconClearBtn.addEventListener("click", function () {
      faviconCleared = true;
      $("#st-favicon").value = "";
      if ($("#st-favicon-file")) $("#st-favicon-file").value = "";
      setPreview("#st-favicon-preview", "", "Cleared — save to use the template icon.", "done");
    });
    setPreview("#st-hero-mobile-preview", /^(https:\/\/|\/(?!\/))/i.test(savedMobileHero) ? savedMobileHero : "", savedMobileHero ? "Currently saved mobile hero." : "");
    $("#st-hero-mobile").addEventListener("input", function () { mobileHeroCleared = false; });
    $("#st-hero-mobile-clear").addEventListener("click", function () {
      mobileHeroCleared = true;
      $("#st-hero-mobile").value = "";
      $("#st-hero-mobile-file").value = "";
      setPreview("#st-hero-mobile-preview", "", "");
      $("#st-hero-mobile").focus();
    });
    var savedDesktopHero = heroDesktopFromTheme(s.theme);
    var desktopHeroCleared = false;
    setPreview("#st-hero-desktop-preview", /^(https:\/\/|\/(?!\/))/i.test(savedDesktopHero) ? savedDesktopHero : "", savedDesktopHero ? "Currently saved desktop banner." : "");
    $("#st-hero-desktop").addEventListener("input", function () { desktopHeroCleared = false; });
    $("#st-hero-desktop-clear").addEventListener("click", function () {
      desktopHeroCleared = true;
      $("#st-hero-desktop").value = "";
      $("#st-hero-desktop-file").value = "";
      setPreview("#st-hero-desktop-preview", "", "");
      $("#st-hero-desktop").focus();
    });
    var wordmarkFileInput = $("#st-wordmark-file");
    if (wordmarkFileInput) {
      var savedWordmark = wordmarkImageFromTheme(s.theme);
      setPreview("#st-wordmark-preview", savedWordmark, "Currently saved wordmark.");
      wordmarkFileInput.addEventListener("change", function () {
        var file = wordmarkFileInput.files && wordmarkFileInput.files[0];
        if (!file) return;
        if (["image/svg+xml", "image/png"].indexOf(file.type) === -1 || file.size > 5 * 1024 * 1024) {
          toast("Choose an SVG or PNG wordmark no larger than 5 MB.");
          wordmarkFileInput.value = "";
          return;
        }
        setPreview("#st-wordmark-preview", URL.createObjectURL(file), "Preview only — Save settings to upload.");
      });
    }
    setPreview("#st-logo-preview", /^https?:\/\//i.test(s.logo_url || "") ? s.logo_url : "", "");
    /* Template and tier move together in settings too. syncTierLock() is called
       once here so a store that already carries the wig marker opens with the
       tier locked, not just after the admin touches the select. */
    syncTierLock("st-template", "st-tier");
    function syncHeroPosition() {
      var isWigGrowth = $("#st-template").value === "wig";
      /* Main hero crop is still specific to Wig Growth. The separate mobile
         and desktop image controls are shared runtime features and must remain
         available when a vendor changes to any supported template. */
      var mainFocus = $("#st-hero-position-wrap");
      if (mainFocus) mainFocus.style.display = isWigGrowth ? "" : "none";
      ["#st-hero-mobile-wrap", "#st-hero-desktop-wrap", "#st-hero-desktop-position-wrap"].forEach(function (id) {
        var wrap = $(id);
        if (wrap) wrap.style.display = "";
      });
    }
    syncHeroPosition();
    var decorativeDraft = decorativeImagesFromTheme(s.theme);
    var decorativeCleared = {};
    function wireDecorativeControls(tplId) {
      var slots = DECORATIVE_IMAGE_SLOTS[tplId] || [];
      slots.forEach(function (slot) {
        var id = "#st-dec-" + slot.key;
        var input = $(id);
        var fileEl = $(id + "-file");
        var clearBtn = $(id + "-clear");
        if (!input) return;
        wirePreview(id, id + "-file", id + "-preview");
        var saved = typeof decorativeDraft[slot.key] === "string" ? decorativeDraft[slot.key] : "";
        setPreview(id + "-preview", /^(https:\/\/|\/(?!\/))/i.test(saved) ? saved : "", saved ? "Currently saved custom image." : "");
        input.addEventListener("input", function () {
          decorativeCleared[slot.key] = false;
          decorativeDraft[slot.key] = input.value.trim();
        });
        if (clearBtn) clearBtn.addEventListener("click", function () {
          decorativeCleared[slot.key] = true;
          delete decorativeDraft[slot.key];
          input.value = "";
          if (fileEl) fileEl.value = "";
          setPreview(id + "-preview", "", "Image will be removed on save.", "done");
        });
      });
    }
    wireDecorativeControls(currentTemplateId(s.theme));
    $("#st-template").addEventListener("change", function () {
      syncHeroPosition();
      syncTierLock("st-template", "st-tier");
      $("#st-card-wrap").hidden = HERO_CARD_TEMPLATES.indexOf(this.value) === -1;
      var decSlots = DECORATIVE_IMAGE_SLOTS[this.value] || [];
      var decWrap = $("#st-decorative-wrap");
      if (decWrap) decWrap.hidden = !decSlots.length;
      var decControls = $("#st-decorative-controls");
      if (decControls) {
        decControls.innerHTML = decorativeImagesBlock(this.value, { decorative_images: decorativeDraft });
        wireDecorativeControls(this.value);
      }
      var wigTrustPanel = $("#st-wig-trust-panel");
      if (wigTrustPanel) {
        wigTrustPanel.hidden = this.value !== "wig";
        $("#st-wig-trust-controls").innerHTML = this.value === "wig" ? wigTrustCopyBlock(s.theme) : "";
      }
      $("#st-text-controls").innerHTML = storefrontTextBlock(this.value, s.theme, textDraft);
      $("#st-text-search").value = "";
      var note = $("#st-template-note");
      if (note) note.textContent = templateNote(this.value);
    });

    $("#st-text-controls").addEventListener("input", function (e) {
      var key = e.target.getAttribute && e.target.getAttribute("data-text-key");
      if (key) setTextOverride(textDraft, key, e.target.value);
    });
    $("#st-text-search").addEventListener("input", function () {
      var q = this.value.trim().toLowerCase();
      $("#st-text-controls").querySelectorAll("details").forEach(function (group) {
        var hits = 0;
        group.querySelectorAll("[data-text-field]").forEach(function (field) {
          var area = field.querySelector("textarea");
          var match = !q || (area.getAttribute("data-text-key") + " " + area.value).toLowerCase().indexOf(q) !== -1;
          field.hidden = !match;
          if (match) hits++;
        });
        group.hidden = !hits;
        group.open = !!q && hits > 0;
      });
    });

    /* The slug only becomes editable through its own clearly marked action,
       and only after a confirmation, because changing it breaks the public
       URL that has already been shared. */
    var slugInput = $("#st-slug"), slugBtn = $("#st-slug-change"), slugHint = $("#st-slug-hint");
    slugBtn.addEventListener("click", function () {
      var ok = window.confirm(
        "Change the URL slug of this store?\n\n" +
        "The public address /s/" + s.slug + " will change. Every link already shared — " +
        "WhatsApp messages, bookmarks, the QR code — will stop working.\n\n" +
        "Continue?");
      if (!ok) return;
      slugInput.readOnly = false;
      slugBtn.style.display = "none";
      slugHint.innerHTML = "Editing the slug — the new address takes effect when you save, and the old link breaks the moment you do.";
      slugInput.focus();
      try { slugInput.select(); } catch (err) {}
    });
    wireSlugCheck("#st-slug", "st-slug-check", s.id);
    $("#st-theme").addEventListener("change", function () { syncDesignBlock("st"); });
    syncDesignBlock("st");
    /* Keep the address line honest while the slug is being retyped. */
    slugInput.addEventListener("input", function () {
      var v = slugInput.value.trim();
      if ($("#st-live-url")) {
        $("#st-live-url").innerHTML = v
          ? 'Live store: <code>' + esc(runtimeLiveUrl(v)) + "</code>. Saving rewrites the address to follow this slug."
          : "";
      }
    });

    $("#store-form").addEventListener("submit", async function (e) {
      e.preventDefault();
      var btn = $("#store-form").querySelector(".btn-primary");
      clearAlert("store-alert");
      btn.disabled = true; btn.textContent = "Saving…";
      try {
        var name = $("#st-name").value.trim();
        if (!name) throw new Error("A store name is required.");
        var whatsapp = storeWhatsAppValue("#st-wa", "#st-wa-error");
        var logo = $("#st-logo").value.trim();
        var f = $("#st-logo-file").files[0];
        if (f) {
          setPreview("#st-logo-preview", URL.createObjectURL(f), "Uploading…", "busy");
          try { logo = await uploadImage(f, "stores/" + s.slug); setPreview("#st-logo-preview", logo, "Uploaded.", "done"); }
          catch (eUp) { setPreview("#st-logo-preview", URL.createObjectURL(f), (eUp.message || "Upload failed") + " — the file was not uploaded.", "err"); throw eUp; }
        }
        /* Keep the original single-image upload path and storage location. */
        var hero = $("#st-hero") ? $("#st-hero").value.trim() : "";
        var heroFile = $("#st-hero-file") ? $("#st-hero-file").files[0] : null;
        if (heroFile) {
          var heroIssue = heroFileIssue(heroFile);
          if (heroIssue) throw new Error(heroIssue);
          setPreview("#st-hero-preview", URL.createObjectURL(heroFile), "Uploading…", "busy");
          try {
            hero = await uploadImage(heroFile, "stores/" + s.slug + "/hero");
            setPreview("#st-hero-preview", hero, "Uploaded.", "done");
          } catch (heroError) {
            setPreview("#st-hero-preview", URL.createObjectURL(heroFile), (heroError.message || "Upload failed") + " — file not uploaded.", "err");
            throw heroError;
          }
        }
        var mobileHero = $("#st-hero-mobile") ? $("#st-hero-mobile").value.trim() : "";
        /* Match desktop behaviour: blank only means clear after the explicit action. */
        if (!mobileHero && !mobileHeroCleared) mobileHero = heroMobileFromTheme(s.theme);
        var mobileFile = $("#st-hero-mobile-file") ? $("#st-hero-mobile-file").files[0] : null;
        if (mobileFile) {
          var mobileIssue = heroFileIssue(mobileFile);
          if (mobileIssue) throw new Error(mobileIssue);
          setPreview("#st-hero-mobile-preview", URL.createObjectURL(mobileFile), "Uploading…", "busy");
          try {
            mobileHero = await uploadImage(mobileFile, "stores/" + s.slug + "/hero");
            $("#st-hero-mobile").value = mobileHero;
            setPreview("#st-hero-mobile-preview", mobileHero, "Uploaded.", "done");
          } catch (mobileError) {
            setPreview("#st-hero-mobile-preview", URL.createObjectURL(mobileFile), (mobileError.message || "Upload failed") + " — file not uploaded.", "err");
            throw mobileError;
          }
        }
        var desktopHero = $("#st-hero-desktop") ? $("#st-hero-desktop").value.trim() : "";
        /* A theme/palette change must not clear an existing banner just because
           the URL input was blanked by a stale or partially rebuilt editor.
           Only the explicit Clear desktop banner action may remove it. */
        if (!desktopHero && !desktopHeroCleared) desktopHero = heroDesktopFromTheme(s.theme);
        var desktopFile = $("#st-hero-desktop-file") ? $("#st-hero-desktop-file").files[0] : null;
        if (desktopFile) {
          var desktopIssue = heroDesktopFileIssue(desktopFile);
          if (desktopIssue) throw new Error(desktopIssue);
          var desktopDimensions = await storeImageDimensions(desktopFile);
          desktopIssue = heroDesktopFileIssue(desktopFile, desktopDimensions.width, desktopDimensions.height);
          if (desktopIssue) throw new Error(desktopIssue);
          setPreview("#st-hero-desktop-preview", URL.createObjectURL(desktopFile), "Uploading…", "busy");
          try {
            /* No resizing or re-encoding: 1920×1080 and 2560×1440 stay exact. */
            desktopHero = await uploadImage(desktopFile, "stores/" + s.slug + "/hero", true);
            $("#st-hero-desktop").value = desktopHero;
            setPreview("#st-hero-desktop-preview", desktopHero, "Uploaded.", "done");
          } catch (desktopError) {
            setPreview("#st-hero-desktop-preview", URL.createObjectURL(desktopFile), (desktopError.message || "Upload failed") + " — file not uploaded.", "err");
            throw desktopError;
          }
        }
        var wordmarkImage = wordmarkImageFromTheme(s.theme);
        var wordmarkFile = $("#st-wordmark-file") && $("#st-wordmark-file").files[0];
        if (wordmarkFile) {
          if (["image/svg+xml", "image/png"].indexOf(wordmarkFile.type) === -1 || wordmarkFile.size > 5 * 1024 * 1024) throw new Error("Choose an SVG or PNG wordmark no larger than 5 MB.");
          var ext = wordmarkFile.type === "image/svg+xml" ? "svg" : "png";
          var wordmarkUpload = new File([wordmarkFile], "wordmark-" + Date.now() + "." + ext, { type: wordmarkFile.type, lastModified: Date.now() });
          setPreview("#st-wordmark-preview", URL.createObjectURL(wordmarkFile), "Uploading…", "busy");
          try {
            wordmarkImage = await uploadOriginalStoreImage(wordmarkUpload, "stores/" + s.slug + "/brand");
            setPreview("#st-wordmark-preview", wordmarkImage, "Uploaded.", "done");
          } catch (wordmarkError) {
            setPreview("#st-wordmark-preview", URL.createObjectURL(wordmarkFile), (wordmarkError.message || "Upload failed") + " — file not saved.", "err");
            throw wordmarkError;
          }
        }
        var storeFavicon = faviconFromTheme(s.theme);
        var faviconFile = $("#st-favicon-file") && $("#st-favicon-file").files[0];
        if (faviconFile) {
          var favTypeOk = ["image/svg+xml", "image/png", "image/x-icon", "image/vnd.microsoft.icon"].indexOf(faviconFile.type) !== -1 ||
            /\.(svg|png|ico)$/i.test(faviconFile.name);
          if (!favTypeOk || faviconFile.size > 2 * 1024 * 1024) throw new Error("Choose an SVG, PNG or ICO favicon no larger than 2 MB.");
          var favExt = /\.ico$/i.test(faviconFile.name) ? "ico" : (faviconFile.type === "image/svg+xml" ? "svg" : "png");
          var favMime = favExt === "ico" ? "image/x-icon" : favExt === "svg" ? "image/svg+xml" : "image/png";
          var favUpload = new File([faviconFile], "favicon-" + Date.now() + "." + favExt, { type: favMime, lastModified: Date.now() });
          setPreview("#st-favicon-preview", URL.createObjectURL(faviconFile), "Uploading…", "busy");
          try {
            storeFavicon = await uploadOriginalStoreImage(favUpload, "stores/" + s.slug + "/brand", "favicon");
            $("#st-favicon").value = storeFavicon;
            setPreview("#st-favicon-preview", storeFavicon, "Uploaded.", "done");
          } catch (faviconError) {
            setPreview("#st-favicon-preview", URL.createObjectURL(faviconFile), (faviconError.message || "Upload failed") + " — file not saved.", "err");
            throw faviconError;
          }
        }
        if (!faviconFile) storeFavicon = faviconCleared ? "" : $("#st-favicon").value.trim();
        var activeTemplate = $("#st-template").value;
        var decorativeSlots = DECORATIVE_IMAGE_SLOTS[activeTemplate] || [];
        var decorativeUpdates = {};
        for (var di = 0; di < decorativeSlots.length; di++) {
          var decSlot = decorativeSlots[di];
          var decInput = $("#st-dec-" + decSlot.key);
          var decFileEl = $("#st-dec-" + decSlot.key + "-file");
          var decFile = decFileEl && decFileEl.files[0];
          var decUrl = decInput ? decInput.value.trim() : "";
          if (decFile) {
            if (["image/jpeg", "image/png", "image/webp", "image/avif"].indexOf(decFile.type) === -1 || decFile.size > 5 * 1024 * 1024) {
              throw new Error("Choose a JPG, PNG, WebP or AVIF image no larger than 5 MB for " + decSlot.label + ".");
            }
            setPreview("#st-dec-" + decSlot.key + "-preview", URL.createObjectURL(decFile), "Uploading…", "busy");
            try {
              decUrl = await uploadImage(decFile, "stores/" + s.slug + "/decorative");
              if (decInput) decInput.value = decUrl;
              setPreview("#st-dec-" + decSlot.key + "-preview", decUrl, "Uploaded.", "done");
            } catch (decError) {
              setPreview("#st-dec-" + decSlot.key + "-preview", URL.createObjectURL(decFile), (decError.message || "Upload failed") + " — not saved.", "err");
              throw decError;
            }
          } else if (!decUrl && !decorativeCleared[decSlot.key] && typeof decorativeDraft[decSlot.key] === "string") {
            decUrl = decorativeDraft[decSlot.key];
          }
          decorativeUpdates[decSlot.key] = decUrl;
        }
        var socialImageUrl = $("#st-social-image-url") ? $("#st-social-image-url").value.trim() : "";
        var socialImageFile = $("#st-social-image-file") && $("#st-social-image-file").files[0];
        if (socialImageFile) {
          setPreview("#st-social-image-preview", URL.createObjectURL(socialImageFile), "Uploading…", "busy");
          try {
            socialImageUrl = await uploadImage(socialImageFile, "stores/" + s.slug + "/social");
            $("#st-social-image-url").value = socialImageUrl;
            setPreview("#st-social-image-preview", socialImageUrl, "Uploaded.", "done");
          } catch (socialError) {
            setPreview("#st-social-image-preview", socialMetaDraft.social_image_url || "", "Upload failed: " + (socialError.message || "unknown error"), "err");
            throw socialError;
          }
        } else if (!socialImageCleared && !socialImageUrl) {
          socialImageUrl = socialMetaDraft.social_image_url || "";
        }
        var nextTheme = withTemplate(themeValue("st"), activeTemplate);
        nextTheme = themeObject(nextTheme) || {};
        var displayName = $("#st-display-name") ? $("#st-display-name").value.trim().slice(0, 60) : "";
        if (displayName) nextTheme.display_name = displayName; else delete nextTheme.display_name;
        nextTheme = withHeroImage(nextTheme, hero);
        nextTheme = withHeroPosition(nextTheme, $("#st-hero-position").value);
        nextTheme = withHeroMobileImage(nextTheme, mobileHero);
        nextTheme = withHeroDesktopImage(nextTheme, desktopHero);
        nextTheme = withHeroDesktopPosition(nextTheme, $("#st-hero-desktop-position").value);
        if ($("#st-wordmark-remove").checked && !wordmarkFile) wordmarkImage = "";
        nextTheme = withWordmarkImage(nextTheme, wordmarkImage);
        if (HERO_CARD_TEMPLATES.indexOf(activeTemplate) !== -1) {
          nextTheme = withHeroCardCopy(nextTheme, {
            label: $("#st-card-label") ? $("#st-card-label").value : "",
            title: $("#st-card-title") ? $("#st-card-title").value : "",
            text: $("#st-card-text") ? $("#st-card-text").value : ""
          });
          nextTheme = withHeroCard(nextTheme, {
            hidden: $("#st-card-hidden").checked, hide_label: $("#st-card-hide-label").checked,
            hide_title: $("#st-card-hide-title").checked, hide_text: $("#st-card-hide-text").checked,
            button_text: $("#st-card-button").value, button_url: $("#st-card-url").value
          });
        }
        if (decorativeSlots.length) {
          nextTheme = withDecorativeImages(nextTheme, decorativeUpdates);
        }
        if (activeTemplate === "wig") nextTheme = withWigTrustCopy(nextTheme, readWigTrustCopy());
        nextTheme = withTextOverrides(nextTheme, textDraft);
        nextTheme = withWordmarkFont(nextTheme, $("#st-wordmark-font").value);
        nextTheme = withWordmarkSize(nextTheme, $("#st-wordmark-mobile-size").value, $("#st-wordmark-desktop-size").value);
        nextTheme = withStoreFavicon(nextTheme, storeFavicon);
        nextTheme.social_image_url = socialImageUrl || "";
        nextTheme.social_title = $("#st-social-title") ? $("#st-social-title").value.trim().slice(0, 120) : "";
        nextTheme.social_description = $("#st-social-description") ? $("#st-social-description").value.trim().slice(0, 300) : "";
        var row = {
          name: name,
          tagline: $("#st-tagline").value.trim() || null,
          logo_url: logo || null,
          currency: $("#st-currency").value || null,
          whatsapp_number: whatsapp,
          tier: templateTierFor(templateSpec($("#st-template").value), $("#st-tier").value) || null,
          /* The template marker, copy and independent hero images are merged
             before themeColumn() serialises the text column as JSON. */
          theme: themeColumn(nextTheme),
          pickup_line: textOrNull("st-pickup-line"),
          pickup_note: textOrNull("st-pickup-note")
        };
        /* Social links are validated before the row is sent: https only, and
           the host has to belong to the network the column is for. A bad one
           throws here, so a typo never reaches the database. */
        var socials = readSocialFields();
        SOCIAL_FIELDS.forEach(function (f) { row[f.key] = socials[f.key]; });
        /* The slug only moves through its own confirmed, validated path. */
        if (!slugInput.readOnly) {
          var raw = slugInput.value.trim();
          var issue = slugIssue(raw);
          if (issue) throw new Error(issue);
          if (raw !== s.slug) {
            setSlugCheck("st-slug-check", "busy", "Checking that slug…");
            var taken = await slugTaken(raw, s.id);
            if (taken) {
              setSlugCheck("st-slug-check", "err", "That slug is already taken.");
              throw new Error("That slug is already taken. Pick a different one.");
            }
            row.slug = raw;
            /* The address follows the slug, unconditionally. A legacy external
               link is replaced here, and the panel above says so before it happens. */
            row.live_url = runtimeLiveUrl(raw);
          }
        }
        /* No-op guard: a save that changes nothing must report failure,
           never a success toast the reload will contradict. */
        var changed = Object.keys(row).some(function (k) {
          if (k === "theme") return !sameTheme(row[k], s[k]);
          return !sameVal(row[k], s[k]);
        });
        if (!changed) {
          stuckAlert("store-alert", "Nothing changed — nothing was saved. Edit a field first, or close this dialog.", false);
          btn.disabled = false; btn.textContent = "Save settings";
          return;
        }
        row.id = s.id;
        /* saveRow uses .select(): an update that matches zero rows comes back
           empty with no error and is thrown as a failure, not a success. */
        var saved = await saveRow("stores", row);
        var drift = Object.keys(row).filter(function (k) {
          if (k === "id") return false;
          if (k === "theme") return !sameTheme(saved[k], row[k]);
          return !sameVal(saved[k], row[k]);
        });
        if (drift.length) {
          stuckAlert("store-alert", "Saved, but the database still shows old values for: " + drift.join(", ") + ". Reload the page and check again.", false);
          btn.disabled = false; btn.textContent = "Save settings";
          await loadStores(); renderStores();
          return;
        }
        closeModal();
        await loadStores();
        renderStores();
        if (currentView === "store-detail" && storesState.activeId === s.id) await renderStoreDetail();
        toast("Store settings saved.");
      } catch (err) {
        if (err.code === "INVALID_WHATSAPP") {
          btn.disabled = false; btn.textContent = "Save settings";
          return;
        }
        var msg = err.message || "unknown error";
        if (isDuplicateSlug(err)) {
          setSlugCheck("st-slug-check", "err", "That slug is already taken.");
          msg = "That slug is already taken. Pick a different one.";
        }
        stuckAlert("store-alert", /^that slug/i.test(msg) ? msg : "Could not save the store: " + msg, false);
        btn.disabled = false; btn.textContent = "Save settings";
      }
    });
  }

  /* ---------- product gallery (up to 5 images) ----------
     The gallery is the source of truth for a product's pictures. images[0] is
     the primary image and is mirrored into image_url so every consumer that
     still reads only image_url (older storefront builds, exports) keeps working. */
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
      '<label id="' + prefix + '-label">Product images <span class="hint">Up to 5. The first one is primary and is the one shown on cards and in search results.</span></label>' +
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
    '</div>';
  }

  /* wireGallery returns { get() } — the current image list, primary first. */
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
    var isNew = !p;
    var store = cache.stores.filter(function (x) { return x.id === storesState.activeId; })[0];
    if (!store) { switchView("stores"); return; }
    p = p || { name: "", description: "", price: "", price_was: "", currency: store.currency || "NGN", category: "", image_url: "", stock_status: "in_stock", is_visible: true, is_featured: false, is_new: false, sort_order: (cache.storeProducts.length + 1) * 10 };
    var nextSort = p.sort_order || (cache.storeProducts.length + 1) * 10;
    var storeEditor = window.AnaxxStoreEditorRegistry ? window.AnaxxStoreEditorRegistry.resolve(store) : null;
    var gadgetStore = !!(storeEditor && storeEditor.id === "gadget-growth");
    openModal(isNew ? "Add product" : "Edit product",
      '<form id="product-form"><div id="product-alert" class="alert" style="display:none"></div>' +
      (window.AnaxxStoreEditorRegistry ? window.AnaxxStoreEditorRegistry.contextMarkup(store) : "") +
      '<div class="field"><label>Product name</label><input id="pr-name" value="' + esc(p.name) + '" required placeholder="Shea body butter"></div>' +
      '<div class="field"><label>Description</label><textarea id="pr-desc" rows="4" placeholder="What it is, size, why they should buy">' + esc(p.description || "") + "</textarea></div>" +
      '<div class="two-col"><div class="field"><label>Price (' + esc(store.currency || "NGN") + ")</label><input id=\"pr-price\" type=\"number\" step=\"0.01\" min=\"0\" value=\"" + esc(p.price == null ? "" : p.price) + '" placeholder="4500"></div>' +
      '<div class="field"><label>Was price (optional, shows struck through)</label><input id="pr-was" type="number" step="0.01" min="0" value="' + esc(p.price_was == null ? "" : p.price_was) + '" placeholder="6000"></div></div>' +
      '<div class="two-col"><div class="field"><label for="pr-cat">Category</label>' + categoryFieldHtml("pr-cat", p.category) + "</div>" +
      '<div class="field"><label for="pr-sort">Sort order</label><input id="pr-sort" type="number" step="1" value="' + esc(nextSort) + '"></div></div>' +
      galleryFieldHtml("prg") +
      '<div id="pr-variants-editor"></div>' +
      (gadgetStore ? '<div id="pr-gadget-editor"></div>' : '') +
      '<div class="two-col"><div class="field"><label>Stock</label><select id="pr-stock">' + STOCK_STATES.map(function (t) { return '<option value="' + t + '"' + (t === p.stock_status ? " selected" : "") + ">" + t.replace(/_/g, " ") + "</option>"; }).join("") + "</select></div>" +
      '<div class="field"><label><input type="checkbox" id="pr-visible"' + (p.is_visible ? " checked" : "") + "> Visible on the storefront</label></div></div>" +
      '<div class="two-col"><div class="field"><label><input type="checkbox" id="pr-featured"' + (p.is_featured ? " checked" : "") + '> Show in Bestsellers</label></div>' +
      '</div>' +
      '<p class="hint">Bestsellers displays up to 8 products. New Arrivals is automatic: newest uploads first, with a NEW badge for 72 hours.</p>' +
      '<div class="modal-actions"><button type="button" class="btn btn-ghost" id="pr-cancel">Cancel</button><button class="btn btn-primary">Save product</button></div></form>');

    $("#pr-cancel").addEventListener("click", closeModal);
    function selectedProductCategory() {
      var control = $("#pr-cat");
      var newCategory = $("#pr-cat-new");
      if (!control) return "";
      if (control.tagName === "SELECT" && control.value === "__new") return newCategory ? newCategory.value : "";
      return control.value || "";
    }
    function mountProductVariants(initial) {
      var presets = window.AnaxxStoreEditorRegistry
        ? window.AnaxxStoreEditorRegistry.variationPresets(store, selectedProductCategory())
        : undefined;
      var config = presets === undefined ? undefined : { presets: presets };
      return window.AnaxxProductVariants.mount("pr-variants-editor", initial || [], config);
    }
    var variantsEditor = mountProductVariants(p.variants || []);
    var gadgetEditor = gadgetStore && window.AnaxxStoreEditorRegistry
      ? window.AnaxxStoreEditorRegistry.mountProductEditor(store, "pr-gadget-editor", p)
      : null;
    var gallery = wireGallery("prg", productImages(p), function (file) {
      return uploadImage(file, "stores/" + (store.slug || "store"));
    });
    wireCategorySelect("pr-cat");
    if (gadgetStore) {
      function refreshGadgetVariantSuggestions() {
        var current = [];
        try { current = variantsEditor ? (variantsEditor.get() || []) : []; }
        catch (err) { toast("Resolve duplicate variation names before changing the product category."); return; }
        variantsEditor = mountProductVariants(current);
      }
      var categoryControl = $("#pr-cat");
      var newCategoryControl = $("#pr-cat-new");
      if (categoryControl) {
        categoryControl.addEventListener(categoryControl.tagName === "SELECT" ? "change" : "input", refreshGadgetVariantSuggestions);
      }
      if (newCategoryControl) newCategoryControl.addEventListener("input", refreshGadgetVariantSuggestions);
    }
    $("#product-form").addEventListener("submit", async function (e) {
      e.preventDefault();
      var btn = $("#product-form").querySelector(".btn-primary");
      btn.disabled = true; btn.textContent = "Saving…";
      try {
        var galleryImages = gallery.get();
        var priceRaw = $("#pr-price").value.trim();
        var wasRaw = $("#pr-was").value.trim();
        var row = {
          store_id: store.id,
          name: $("#pr-name").value.trim(),
          description: $("#pr-desc").value.trim() || null,
          price: priceRaw === "" ? null : Number(priceRaw),
          price_was: wasRaw === "" ? null : Number(wasRaw),
          currency: store.currency || "NGN",
          category: (await readCategoryChoice(store.id, "pr-cat")) || null,
          image_url: galleryImages.length ? galleryImages[0] : null,
          images: galleryImages.length ? galleryImages : null,
          variants: (variantsEditor ? variantsEditor.get() : null) || [],
          stock_status: $("#pr-stock").value,
          is_visible: $("#pr-visible").checked,
          is_featured: $("#pr-featured").checked,
          sort_order: Number($("#pr-sort").value) || 0
        };
        if (!row.name) throw new Error("A product name is required.");
        if (row.price != null && (!Number.isFinite(row.price) || row.price < 0)) throw new Error("Price must be a valid non-negative number.");
        if (row.price_was != null && (!Number.isFinite(row.price_was) || row.price_was < 0)) throw new Error("Was price must be a valid non-negative number.");
        if (row.price != null && row.price_was != null && row.price_was <= row.price) throw new Error("The was price must be higher than the current price.");
        if (!Number.isFinite(row.sort_order)) throw new Error("Sort order must be a valid number.");
        var gadgetMigrationWarning = "";
        if (gadgetEditor) {
          var gadget = gadgetEditor.get();
          window.AnaxxStoreEditorRegistry.productFields(store).forEach(function (field) { row[field] = gadget[field]; });
        }
        if (p.id) row.id = p.id;
        try {
          await saveRow("store_products", row);
        } catch (saveErr) {
          var saveMsg = String((saveErr && saveErr.message) || saveErr || "");
          var missingGadgetColumn = /(?:could not find|column|schema cache).{0,120}\b(?:brand|model|sku|condition|warranty_text|authenticity_note|specs|compatible_models)\b|(?:brand|model|sku|condition|warranty_text|authenticity_note|specs|compatible_models).{0,120}\b(?:column|schema cache|does not exist|not exist)\b/i.test(saveMsg);
          if (!gadgetEditor || !missingGadgetColumn) throw saveErr;
          var retryRow = Object.assign({}, row);
          window.AnaxxStoreEditorRegistry.productFields(store).forEach(function (field) { delete retryRow[field]; });
          await saveRow("store_products", retryRow);
          gadgetMigrationWarning = " Gadget attributes were not saved because their database columns are missing. Apply supabase/migrations/20270102180000_gadget_product_attributes.sql, then reopen this product to save them.";
        }
        closeModal();
        await loadStores(); await renderStoreDetail();
        toast((p.id ? "Product saved." : "Product added.") + gadgetMigrationWarning);
      } catch (err) {
        stuckAlert("product-alert", "Could not save the product: " + (err.message || "unknown error"), false);
        btn.disabled = false; btn.textContent = "Save product";
      }
    });
  }

  /* ---------- Wire up ---------- */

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

  document.addEventListener("DOMContentLoaded", function () {
    $$(".nav-btn[data-view]").forEach(function (b) { b.addEventListener("click", function () { switchView(b.getAttribute("data-view")); }); });
    $("#mobile-toggle").addEventListener("click", function () { $("#sidebar").classList.toggle("open"); });
    $("#modal-close").addEventListener("click", closeModal);
    $("#modal").addEventListener("click", function (e) { if (e.target === this) closeModal(); });
    $("#add-section-btn").addEventListener("click", function () { sectionForm(null); });
    $("#add-service-btn").addEventListener("click", function () { serviceForm(null); });
    $("#add-portfolio-btn").addEventListener("click", function () { portfolioForm(null); });
    var addClientProjectBtn = $("#add-client-project-btn");
    if (addClientProjectBtn) addClientProjectBtn.addEventListener("click", function () { clientPortfolioForm(null); });
    $("#add-pricing-btn").addEventListener("click", function () { pricingForm(null); });
    $("#add-faq-btn").addEventListener("click", function () { faqForm(null); });
    $("#add-testimonial-btn").addEventListener("click", function () { testimonialForm(null); });
    $("#add-nav-btn").addEventListener("click", function () { navForm(null); });
    $("#add-social-btn").addEventListener("click", function () { socialForm(null); });
    var offerDefaultsBtn = $("#offers-load-defaults");
    if (offerDefaultsBtn) offerDefaultsBtn.addEventListener("click", function () {
      fillOfferFields(offerDefaults());
      renderOfferStatus(offerDefaults());
      toast("Built-in schedule loaded into the fields. Press Save & publish settings to use it.");
    });
    var offerStatusBtn = $("#offers-refresh-status");
    if (offerStatusBtn) offerStatusBtn.addEventListener("click", function () {
      var built = buildOfferSchedule().schedule;
      renderOfferStatus(built);
    });

    /* Dashboard quick actions */
    var dashNewStore = $("#dashboard-new-store-btn");
    if (dashNewStore) dashNewStore.addEventListener("click", function () {
      switchView("stores");
      createStoreForm();
    });
    var dashApplications = $("#dashboard-applications-btn");
    if (dashApplications) dashApplications.addEventListener("click", function () {
      switchView("applications");
    });
    /* Stores */
    var addStoreBtn = $("#add-store-btn");
    if (addStoreBtn) addStoreBtn.addEventListener("click", function () { createStoreForm(); });
    var storeBackBtn = $("#store-back-btn");
    if (storeBackBtn) storeBackBtn.addEventListener("click", function () { switchView("stores"); });
    var storeEditBtn = $("#store-edit-btn");
    if (storeEditBtn) storeEditBtn.addEventListener("click", function () {
      var s = cache.stores.filter(function (x) { return x.id === storesState.activeId; })[0];
      if (s) storeForm(s);
    });
    var storeReviewForm = $("#store-review-form");
    if (storeReviewForm) storeReviewForm.addEventListener("submit", saveStoreReview);
    var storeReviewCancel = $("#store-review-cancel");
    if (storeReviewCancel) storeReviewCancel.addEventListener("click", resetStoreReviewForm);
    var addProductBtn = $("#add-product-btn");
    if (addProductBtn) addProductBtn.addEventListener("click", function () { productForm(null); });
    var pwForm = $("#pw-form");
    if (pwForm) pwForm.addEventListener("submit", function (e) { e.preventDefault(); changePassword(); });
    $("#enquiry-filter").addEventListener("change", renderEnquiries);
    var onboardingReload = $("#onboarding-reload");
    if (onboardingReload) onboardingReload.addEventListener("click", function () { loadIntakes().then(renderOnboarding); });
    var intakeFilter = $("#intake-filter");
    if (intakeFilter) intakeFilter.addEventListener("change", renderIntakes);
    var appFilter = $("#application-filter");
    if (appFilter) appFilter.addEventListener("change", renderApplications);
    var appCopy = $("#application-copy-link");
    if (appCopy) appCopy.addEventListener("click", function () {
      var url = applyShareLink();
      if (navigator.clipboard) navigator.clipboard.writeText(url).then(function () { toast("Apply link copied."); }, function () { window.prompt("Copy this link:", url); });
      else window.prompt("Copy this link:", url);
    });
    var internalReload = $("#internal-reload");
    if (internalReload) internalReload.addEventListener("click", function () {
      $("#internal-list").innerHTML = '<div class="empty">Loading…</div>';
      loadInternalDocs().then(renderInternalDocs);
    });
    var intakeCopy = $("#intake-copy-link");
    if (intakeCopy) intakeCopy.addEventListener("click", function () {
      var url = intakeShareLink();
      if (navigator.clipboard) navigator.clipboard.writeText(url).then(function () { toast("Intake link copied. Paste it in the chat."); }, function () { window.prompt("Copy this link:", url); });
      else window.prompt("Copy this link:", url);
    });
    $("#logo-upload").addEventListener("change", async function () {
      var f = this.files[0]; if (!f) return;
      try { var url = await uploadImage(f, "brand"); $("#set-logo").value = url; toast("Logo uploaded — click Save settings to publish."); }
      catch (err) { toast("Error: " + err.message); }
    });
    var ogUpload = $("#og-image-upload");
    if (ogUpload) ogUpload.addEventListener("change", async function () {
      var f = this.files[0]; if (!f) return;
      if (["image/jpeg", "image/png", "image/webp", "image/avif"].indexOf(f.type) === -1 || f.size > 5 * 1024 * 1024) {
        toast("Choose a JPG, PNG, WebP or AVIF thumbnail no larger than 5 MB."); this.value = ""; return;
      }
      try {
        setPreview("#set-og-preview", URL.createObjectURL(f), "Uploading…", "busy");
        var url = await uploadImage(f, "brand/social");
        $("#set-og").value = url;
        setPreview("#set-og-preview", url, "Uploaded. Click Save & publish settings.", "done");
        toast("Social-sharing thumbnail uploaded — save settings to publish.");
      } catch (err) {
        setPreview("#set-og-preview", $("#set-og").value, "Upload failed: " + err.message, "err");
        toast("Thumbnail upload failed: " + err.message);
      }
      this.value = "";
    });
    var ogClear = $("#og-image-clear");
    if (ogClear) ogClear.addEventListener("click", function () {
      $("#set-og").value = "";
      if (ogUpload) ogUpload.value = "";
      setPreview("#set-og-preview", "", "Thumbnail cleared — save settings to publish.", "done");
    });
    $("#favicon-upload").addEventListener("change", async function () {
      var f = this.files[0]; if (!f) return;
      try { var url = await uploadImage(f, "brand"); $("#set-favicon").value = url; toast("Favicon uploaded — click Save settings."); }
      catch (err) { toast("Error: " + err.message); }
    });
    var heroUp = $("#hero-img-upload");
    if (heroUp) heroUp.addEventListener("change", async function () {
      var f = this.files[0]; if (!f) return;
      try { var url = await uploadImage(f, "library"); $("#set-hero-img").value = url; toast("Hero image uploaded — click Save settings to publish."); }
      catch (err) { toast("Error: " + err.message); }
      this.value = "";
    });
    /* Founder photo: upload fills the URL field and the preview; the value is
       written to site_settings by Save settings like every other field, so it
       survives a reload and shows on the live site. */
    var founderUp = $("#founder-img-upload");
    if (founderUp) founderUp.addEventListener("change", async function () {
      var f = this.files[0]; if (!f) return;
      var note = $("#founder-preview-note");
      try {
        if (note) note.textContent = "Uploading…";
        var url = await uploadImage(f, "founder");
        $("#set-founder-img").value = url;
        renderFounderPreview(url);
        if (!$("#set-founder-alt").value.trim()) $("#set-founder-alt").value = "The founder of " + ((cache.settings && cache.settings.business_name) || "Anaxx Commerce");
        toast("Founder photo uploaded — click Save & publish settings.");
      } catch (err) {
        renderFounderPreview($("#set-founder-img").value.trim());
        toast("Upload failed: " + err.message);
      }
      this.value = "";
    });
    var founderRemove = $("#founder-img-remove");
    if (founderRemove) founderRemove.addEventListener("click", function () {
      $("#set-founder-img").value = "";
      renderFounderPreview("");
      toast("Founder photo cleared in this form — click Save & publish settings to put the bundled headshot back.");
    });
    /* Media library upload */
    var mediaUp = $("#media-upload");
    if (mediaUp) mediaUp.addEventListener("change", async function () {
      var f = this.files[0]; if (!f) return;
      try {
        var url = await uploadImage(f, "library");
        toast("Uploaded: " + url); renderMedia();
      } catch (err) { toast("Error: " + err.message); }
      this.value = "";
    });
    /* Design presets + restore. Presets update the existing palette fields;
       the public theme manager's two new themes remain independently selectable. */
    Array.prototype.forEach.call($$(".preset-btn[data-preset]"), function (b) {
      b.addEventListener("click", function () {
        var p = DESIGN_PRESETS[b.getAttribute("data-preset")]; if (!p) return;
        ["primary","secondary","accent","bg","surface"].forEach(function (key) {
          var value = p["brand_" + key];
          $("#set-brand-" + key).value = value; $("#set-brand-" + key + "-hex").value = value;
        });
        $("#set-button-style").value = p.button_style; $("#set-heading-font").value = p.heading_font;
        $("#set-body-font").value = p.body_font; $("#set-border-radius").value = p.border_radius;
        pendingLegacyPreset = true;
        toast("Preset applied — click Save & publish settings.");
      });
    });
    var restoreBtn = $("#restore-defaults");
    if (restoreBtn) restoreBtn.addEventListener("click", function () {
      var p = DESIGN_PRESETS.classic;
      ["primary","secondary","accent","bg","surface"].forEach(function (key) {
        var value = p["brand_" + key];
        $("#set-brand-" + key).value = value; $("#set-brand-" + key + "-hex").value = value;
      });
      $("#set-button-style").value = p.button_style; $("#set-heading-font").value = p.heading_font;
      $("#set-body-font").value = p.body_font; $("#set-border-radius").value = p.border_radius;
      pendingLegacyPreset = true;
      toast("Defaults restored — click Save & publish settings.");
    });
    syncColorPair("#set-brand-primary", "#set-brand-primary-hex");
    syncColorPair("#set-brand-secondary", "#set-brand-secondary-hex");
    syncColorPair("#set-brand-accent", "#set-brand-accent-hex");
    syncColorPair("#set-brand-bg", "#set-brand-bg-hex");
    syncColorPair("#set-brand-surface", "#set-brand-surface-hex");
    ["primary","secondary","accent","bg","surface"].forEach(function (key) {
      ["#set-brand-" + key, "#set-brand-" + key + "-hex"].forEach(function (selector) {
        var input = $(selector);
        if (input) input.addEventListener("input", function () { pendingLegacyPreset = true; });
      });
    });
    /* Dark/light toggle (shared localStorage key with public site) */
    var themeBtn = $("#theme-toggle");
    if (themeBtn) {
      function syncTheme() {
        var dark = document.documentElement.getAttribute("data-theme") === "dark";
        var icon = themeBtn.querySelector(".theme-icon");
        if (icon) icon.innerHTML = dark ? '<svg class="theme-glyph theme-glyph-sun" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="3.8"/><path d="M12 2.5v2M12 19.5v2M4.2 4.2l1.4 1.4M18.4 18.4l1.4 1.4M2.5 12h2M19.5 12h2M4.2 19.8l1.4-1.4M18.4 5.6l1.4-1.4"/></svg>' : '<svg class="theme-glyph theme-glyph-moon" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19.2 15.1A7.8 7.8 0 0 1 8.9 4.8 8.2 8.2 0 1 0 19.2 15.1Z"/><path d="M16.8 4.2v3.2M15.2 5.8h3.2"/></svg>';
        themeBtn.setAttribute("aria-pressed", String(dark));
        themeBtn.setAttribute("aria-label", dark ? "Switch to light mode" : "Switch to dark mode");
      }
      syncTheme();
      themeBtn.addEventListener("click", function () {
        var next = document.documentElement.getAttribute("data-theme") === "dark" ? "light" : "dark";
        document.documentElement.setAttribute("data-theme", next);
        try { localStorage.setItem("anaxx-theme", next); } catch (e) {}
        syncTheme();
      });
    }
    var attentionList = $("#admin-attention-list");
    if (attentionList) attentionList.addEventListener("click", function (event) {
      var button = event.target.closest("[data-attention-view]");
      if (button) switchView(button.getAttribute("data-attention-view"));
    });
    initAuth();
  });
})();
