/* ANAXX COMMERCE — private outbound prospect pipeline.
   Uses the admin-only public.prospects table. Does not touch enquiries,
   client intakes, vendor applications or either referral programme. */
(function () {
  "use strict";

  var db = null;
  var rows = [];
  var wired = false;
  var STATUSES = [
    ["researching", "Researching"],
    ["ready_to_contact", "Ready to contact"],
    ["contacted", "Contacted"],
    ["replied", "Replied"],
    ["interested", "Interested"],
    ["follow_up", "Follow-up"],
    ["quoted", "Quoted"],
    ["won", "Won"],
    ["lost", "Lost"]
  ];

  function $(id) { return document.getElementById(id); }
  function esc(value) {
    return String(value == null ? "" : value).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function safeUrl(value) {
    var s = String(value || "").trim();
    return /^https?:\/\//i.test(s) ? s : "";
  }
  function statusLabel(value) {
    var found = STATUSES.filter(function (s) { return s[0] === value; })[0];
    return found ? found[1] : String(value || "Researching");
  }
  function dateLabel(value) {
    if (!value) return "—";
    var d = new Date(String(value).slice(0, 10) + "T12:00:00");
    if (isNaN(d.getTime())) return "—";
    return d.toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
  }
  function dateTimeInput(value) {
    if (!value) return "";
    var d = new Date(value);
    if (isNaN(d.getTime())) return "";
    var local = new Date(d.getTime() - d.getTimezoneOffset() * 60000);
    return local.toISOString().slice(0, 16);
  }
  function dueClass(value) {
    if (!value) return "";
    var due = new Date(String(value).slice(0, 10) + "T00:00:00");
    var today = new Date();
    today.setHours(0, 0, 0, 0);
    if (due < today) return "prospect-due-over";
    if (due.getTime() === today.getTime()) return "prospect-due-today";
    return "";
  }
  function message(text, isError) {
    var el = $("prospect-form-message");
    if (!el) return;
    el.textContent = text || "";
    el.className = isError ? "alert alert-error" : "hint";
  }
  function formVisible(show) {
    var panel = $("prospect-editor");
    if (panel) panel.hidden = !show;
  }
  function resetForm() {
    var form = $("prospect-form");
    if (form) form.reset();
    $("prospect-id").value = "";
    $("prospect-source").value = "manual";
    $("prospect-status").value = "researching";
    $("prospect-editor-title").textContent = "Add prospect";
    $("prospect-save").textContent = "Save prospect";
    message("");
  }
  function setValue(id, value) {
    var el = $(id);
    if (el) el.value = value == null ? "" : String(value);
  }
  function editForm(row) {
    resetForm();
    if (row) {
      setValue("prospect-id", row.id);
      setValue("prospect-business", row.business_name);
      setValue("prospect-contact", row.contact_name);
      setValue("prospect-category", row.category);
      setValue("prospect-country", row.country);
      setValue("prospect-city", row.city_state);
      setValue("prospect-whatsapp", row.whatsapp);
      setValue("prospect-email", row.email);
      setValue("prospect-website", row.website_url);
      setValue("prospect-profile", row.public_profile_url);
      setValue("prospect-source", row.source);
      setValue("prospect-status", row.status);
      setValue("prospect-last-contacted", dateTimeInput(row.last_contacted_at));
      setValue("prospect-follow-up", row.next_follow_up_at);
      setValue("prospect-response", row.response_summary);
      setValue("prospect-next-action", row.next_action);
      setValue("prospect-notes", row.notes);
      $("prospect-editor-title").textContent = "Edit prospect";
      $("prospect-save").textContent = "Save changes";
    }
    formVisible(true);
    $("prospect-business").focus();
    $("prospect-editor").scrollIntoView({ behavior: "smooth", block: "start" });
  }
  function render() {
    var el = $("prospects-list");
    if (!el) return;
    var filter = $("prospect-filter") ? $("prospect-filter").value : "all";
    var term = $("prospect-search") ? $("prospect-search").value.trim().toLowerCase() : "";
    var visible = rows.filter(function (r) {
      if (filter !== "all" && r.status !== filter) return false;
      if (!term) return true;
      return [r.business_name, r.contact_name, r.category, r.country, r.city_state, r.email, r.whatsapp]
        .join(" ").toLowerCase().indexOf(term) !== -1;
    });
    if (!visible.length) {
      el.innerHTML = '<tr><td colspan="5"><div class="empty">' +
        (rows.length ? "No prospects match this filter." : "No prospects yet. Add a business you want to track.") +
        "</div></td></tr>";
      return;
    }
    el.innerHTML = visible.map(function (r) {
      var follow = r.next_follow_up_at
        ? '<span class="' + dueClass(r.next_follow_up_at) + '">' + esc(dateLabel(r.next_follow_up_at)) + "</span>"
        : "—";
      var details = [r.category, r.country || r.city_state].filter(Boolean).join(" · ");
      var contact = [r.contact_name, r.whatsapp, r.email].filter(Boolean).join(" · ");
      return "<tr>" +
        "<td><strong>" + esc(r.business_name) + "</strong>" +
          (details ? '<br><span class="hint">' + esc(details) + "</span>" : "") +
          (safeUrl(r.website_url) ? '<br><a href="' + esc(safeUrl(r.website_url)) + '" target="_blank" rel="noopener">Website ↗</a>' : "") +
          (safeUrl(r.public_profile_url) ? '<br><a href="' + esc(safeUrl(r.public_profile_url)) + '" target="_blank" rel="noopener">Public profile ↗</a>' : "") +
        "</td>" +
        "<td>" + (contact ? esc(contact) : "—") + "</td>" +
        "<td>" + esc(statusLabel(r.status)) + "</td>" +
        "<td>" + follow + (r.next_action ? '<br><span class="hint">' + esc(r.next_action) + "</span>" : "") + "</td>" +
        '<td><div class="row-actions"><button type="button" class="btn btn-outline btn-sm" data-prospect-edit="' + esc(r.id) + '">Edit</button><button type="button" class="btn btn-ghost btn-sm" data-prospect-delete="' + esc(r.id) + '">Delete</button></div></td>' +
      "</tr>";
    }).join("");

    Array.prototype.forEach.call(el.querySelectorAll("[data-prospect-edit]"), function (btn) {
      btn.addEventListener("click", function () {
        var row = rows.filter(function (r) { return r.id === btn.getAttribute("data-prospect-edit"); })[0];
        if (row) editForm(row);
      });
    });
    Array.prototype.forEach.call(el.querySelectorAll("[data-prospect-delete]"), function (btn) {
      btn.addEventListener("click", async function () {
        var row = rows.filter(function (r) { return r.id === btn.getAttribute("data-prospect-delete"); })[0];
        if (!row || !window.confirm("Delete " + row.business_name + " from the prospect pipeline?")) return;
        btn.disabled = true;
        var res = await db.from("prospects").delete().eq("id", row.id).select("id");
        if (res.error || !res.data || !res.data.length) {
          window.alert("Could not delete this prospect: " + (res.error && res.error.message ? res.error.message : "no row was removed"));
          btn.disabled = false;
          return;
        }
        await load();
      });
    });
  }
  async function load() {
    if (!db) db = window.AnaxxDB && window.AnaxxDB.getClient();
    if (!db) {
      var target = $("prospects-list");
      if (target) target.innerHTML = '<tr><td colspan="5"><div class="empty">The database connection is not available.</div></td></tr>';
      return;
    }
    wire();
    var res = await db.from("prospects").select("*")
      .order("next_follow_up_at", { ascending: true, nullsFirst: false })
      .order("created_at", { ascending: false })
      .limit(500);
    if (res.error) {
      var target = $("prospects-list");
      if (target) target.innerHTML = '<tr><td colspan="5"><div class="empty">Could not load prospects: ' + esc(res.error.message) + "</div></td></tr>";
      return;
    }
    rows = res.data || [];
    render();
  }
  function wire() {
    if (wired) return;
    wired = true;
    $("prospect-add").addEventListener("click", function () { editForm(null); });
    $("prospect-cancel").addEventListener("click", function () { formVisible(false); resetForm(); });
    $("prospect-cancel-bottom").addEventListener("click", function () { formVisible(false); resetForm(); });
    $("prospect-filter").addEventListener("change", render);
    $("prospect-search").addEventListener("input", render);
    $("prospect-form").addEventListener("submit", async function (event) {
      event.preventDefault();
      var business = $("prospect-business").value.trim();
      if (business.length < 2) { message("Enter a business name with at least two characters.", true); return; }
      var last = $("prospect-last-contacted").value;
      var id = $("prospect-id").value;
      var payload = {
        business_name: business,
        contact_name: $("prospect-contact").value.trim() || null,
        category: $("prospect-category").value.trim() || null,
        country: $("prospect-country").value.trim() || null,
        city_state: $("prospect-city").value.trim() || null,
        whatsapp: $("prospect-whatsapp").value.trim() || null,
        email: $("prospect-email").value.trim() || null,
        website_url: $("prospect-website").value.trim() || null,
        public_profile_url: $("prospect-profile").value.trim() || null,
        source: $("prospect-source").value,
        status: $("prospect-status").value,
        last_contacted_at: last ? new Date(last).toISOString() : null,
        next_follow_up_at: $("prospect-follow-up").value || null,
        response_summary: $("prospect-response").value.trim() || null,
        next_action: $("prospect-next-action").value.trim() || null,
        notes: $("prospect-notes").value.trim() || null,
        updated_at: new Date().toISOString()
      };
      var save = $("prospect-save");
      save.disabled = true;
      message("Saving…");
      try {
        var res = id
          ? await db.from("prospects").update(payload).eq("id", id).select("id")
          : await db.from("prospects").insert(payload).select("id");
        if (res.error) throw res.error;
        if (!res.data || !res.data.length) throw new Error("No prospect was saved. Check your admin access and try again.");
        formVisible(false);
        resetForm();
        await load();
      } catch (err) {
        message("Could not save this prospect: " + (err.message || err), true);
      } finally {
        save.disabled = false;
      }
    });
  }

  window.AnaxxProspectsAdmin = { load: load };
})();