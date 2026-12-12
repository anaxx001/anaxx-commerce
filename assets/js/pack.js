/* ============================================================
   ANAXX COMMERCE — Client pack renderer
   Reads content/pack/*.json and renders real, labelled form
   controls. No framework, no build step.

   Public pages: index, one page per public form, the message
   library, and the public reference blocks.
   Internal page (pack/internal): renders only after the same
   admin check /admin uses (Supabase session + admin_users row).
   ============================================================ */
(function () {
  "use strict";

  var body = document.body;
  var ROOT = body.getAttribute("data-root") || "../";
  var MODE = body.getAttribute("data-pack-mode") || "";   /* index | form | messages | internal */
  var FILE = body.getAttribute("data-file") || "";
  var SLUG = body.getAttribute("data-slug") || "";
  var out = document.getElementById("pack-doc");

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function $(s, r) { return (r || document).querySelector(s); }

  function toast(msg) {
    var t = document.getElementById("pack-toast");
    if (!t) { t = document.createElement("div"); t.id = "pack-toast"; t.className = "pack-toast"; t.setAttribute("role", "status"); t.setAttribute("aria-live", "polite"); document.body.appendChild(t); }
    t.textContent = msg;
    t.classList.add("show");
    clearTimeout(t._timer);
    t._timer = setTimeout(function () { t.classList.remove("show"); }, 2600);
  }

  function copyText(text, btn) {
    function done() {
      toast("Copied. Paste it into WhatsApp, a Google Form or a document.");
      if (btn) {
        var old = btn.getAttribute("data-label") || btn.textContent;
        btn.setAttribute("data-label", old);
        btn.textContent = "Copied";
        btn.classList.add("is-copied");
        setTimeout(function () { btn.textContent = old; btn.classList.remove("is-copied"); }, 2000);
      }
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done, function () { fallback(text, done); });
    } else { fallback(text, done); }
  }
  function fallback(text, done) {
    var ta = document.createElement("textarea");
    ta.value = text; ta.setAttribute("readonly", "");
    ta.style.cssText = "position:fixed;top:0;left:-9999px;opacity:0";
    document.body.appendChild(ta); ta.select();
    try { document.execCommand("copy"); done(); }
    catch (e) { window.prompt("Copy this text:", text); }
    document.body.removeChild(ta);
  }

  function getJSON(path) {
    return fetch(path, { cache: "no-cache" }).then(function (r) {
      if (!r.ok) throw new Error("HTTP " + r.status + " for " + path);
      return r.json();
    });
  }

  /* ---------------- text version (the Copy as text payload) ------------- */
  var BLANK = "____________________________";

  function fieldText(f) {
    var t = f.type;
    if (t === "multi") {
      var lines = (f.options || []).map(function (o) { return "[ ] " + o; });
      if (f.other) lines.push("[ ] " + f.other + ": __________");
      return lines;
    }
    if (t === "choice") return [(f.options || []).map(function (o) { return "[ ] " + o; }).join("   ")];
    if (t === "lines") return [(f.lines || []).map(function (l) { return l + ": " + BLANK; }).join("\n")];
    if (t === "fixed") return [f.value || ""];
    if (t === "textarea" || t === "multiline") return [BLANK, BLANK];
    return [BLANK];
  }

  function formToText(entry, includeHeader) {
    var out = [];
    if (includeHeader) {
      out.push(entry.doc_title || (entry.title + (entry.form_no ? " (Form " + entry.form_no + ")" : "")));
      if (entry.purpose) out.push("Purpose: " + entry.purpose);
      out.push("");
    }
    (entry.sections || []).forEach(function (s) {
      var head = (s.letter ? s.letter + ". " : "") + (s.legend || "");
      if (s.hint) head += " (" + s.hint + ")";
      out.push(head);
      if (s.type === "checklist") (s.items || []).forEach(function (i) { out.push("[ ] " + i); });
      else if (s.type === "choice") (s.options || []).forEach(function (o) { out.push("[ ] " + o); });
      else if (s.type === "rows") {
        out.push((s.columns || []).join(" | "));
        for (var r = 0; r < (s.rows || 1); r++) out.push((s.columns || []).map(function () { return "__________"; }).join(" | "));
      } else if (s.type === "note") out.push(s.text || "");
      else (s.fields || []).forEach(function (f) {
        var label = (f.no ? f.no + ". " : "") + f.label;
        if (f.hint) label += " (" + f.hint + ")";
        var val = fieldText(f);
        if (f.type === "multi" || f.type === "choice") { out.push(label); val.forEach(function (v) { out.push("  " + v); }); }
        else { out.push(label + ": " + (val[0] || "")); if (val.length > 1) val.slice(1).forEach(function (v) { out.push("   " + v); }); }
        (f.after || []).forEach(function (a) { out.push(a.label + ": " + BLANK); });
      });
      if (s.note) { out.push(""); out.push(s.note); }
      out.push("");
    });
    if (entry.repeat) out.push(entry.repeat);
    var c = entry.closing;
    if (c) {
      out.push(c.title || "");
      (c.body || []).forEach(function (p) { out.push(p); });
      (c.lines || []).forEach(function (l) { out.push(l + ": " + BLANK); });
    }
    return out.join("\n").replace(/\n{3,}/g, "\n\n").trim() + "\n";
  }

  function messageToText(m) {
    var out = [];
    if (m.subject) out.push("Subject: " + m.subject);
    (m.body || []).forEach(function (l) { out.push(l); });
    return out.join("\n").trim() + "\n";
  }

  function referenceToText(r) {
    var out = [r.title, ""];
    (r.intro || []).forEach(function (p) { out.push(p); out.push(""); });
    (r.items || []).forEach(function (it, i) { out.push((r.numbered ? (i + 1) + ". " : "• ") + it); });
    return out.join("\n").trim() + "\n";
  }

  /* ---------------- form rendering ---------------- */
  var uid = 0;
  function nid(prefix) { uid += 1; return prefix + "-" + uid; }

  function fieldHTML(f) {
    var id = nid("f");
    var labelId = id + "-lbl";
    var no = f.no ? '<span class="pack-no">' + esc(f.no) + ".</span> " : "";
    var hint = f.hint ? '<span class="pack-hint" id="' + id + '-hint">' + esc(f.hint) + "</span>" : "";
    var described = f.hint ? ' aria-describedby="' + id + '-hint"' : "";
    var t = f.type;

    if (t === "multi") {
      var boxes = (f.options || []).map(function (o, i) {
        var cid = id + "-c" + i;
        return '<label class="pack-choice" for="' + cid + '"><input type="checkbox" id="' + cid + '" name="' + id + '" value="' + esc(o) + '"><span>' + esc(o) + "</span></label>";
      });
      if (f.other) {
        var oid = id + "-other";
        boxes.push('<label class="pack-choice pack-choice--other" for="' + oid + '"><input type="checkbox" id="' + oid + '" name="' + id + '" value="Other"><span>Other</span><input class="pack-other-input" type="text" id="' + oid + '-text" aria-label="Other (please specify)"></label>');
      }
      return '<fieldset class="pack-field">' +
        '<legend class="pack-label">' + no + esc(f.label) + "</legend>" + hint +
        '<div class="pack-choices">' + boxes.join("") + "</div></fieldset>";
    }

    if (t === "choice") {
      var radios = (f.options || []).map(function (o, i) {
        var cid = id + "-r" + i;
        return '<label class="pack-choice" for="' + cid + '"><input type="radio" id="' + cid + '" name="' + id + '" value="' + esc(o) + '"><span>' + esc(o) + "</span></label>";
      });
      return '<fieldset class="pack-field">' +
        '<legend class="pack-label">' + no + esc(f.label) + "</legend>" + hint +
        '<div class="pack-choices' + ((f.options || []).length > 4 ? " pack-choices--single" : "") + '">' + radios.join("") + "</div></fieldset>";
    }

    if (t === "lines") {
      var rows = (f.lines || []).map(function (l, i) {
        var cid = id + "-s" + i;
        return '<div class="pack-line-row"><label class="pack-label" for="' + cid + '">' + esc(l) + '</label><input class="pack-input" type="text" id="' + cid + '" name="' + cid + '" autocomplete="off"></div>';
      });
      return '<fieldset class="pack-field"><legend class="pack-label">' + no + esc(f.label) + "</legend>" + hint +
        '<div class="pack-lines">' + rows.join("") + "</div></fieldset>";
    }

    if (t === "fixed") {
      return '<div class="pack-field"><span class="pack-label" id="' + labelId + '">' + no + esc(f.label) + "</span>" +
        '<p style="margin:0;font-size:.94rem">' + esc(f.value || "") + "</p></div>";
    }

    if (t === "textarea" || t === "multiline") {
      var lines = t === "multiline" ? (f.lines || 2) : 3;
      return '<div class="pack-field"><label class="pack-label" for="' + id + '">' + no + esc(f.label) + "</label>" + hint +
        '<textarea class="pack-textarea" id="' + id + '" name="' + id + '" rows="' + (lines * 2) + '"' + described + "></textarea></div>";
    }

    return '<div class="pack-field"><label class="pack-label" for="' + id + '">' + no + esc(f.label) + "</label>" + hint +
      '<input class="pack-input" type="text" id="' + id + '" name="' + id + '" autocomplete="off"' + described + "></div>" +
      (f.after || []).map(function (a, i) {
        var aid = id + "-after" + i;
        return '<div class="pack-field" style="margin-top:8px"><label class="pack-label" for="' + aid + '">' + esc(a.label) + '</label><input class="pack-input" type="text" id="' + aid + '" name="' + aid + '"></div>';
      }).join("");
  }

  function sectionHTML(s) {
    var head = (s.letter ? esc(s.letter) + ". " : "") + esc(s.legend || "");
    if (s.type === "checklist") {
      var items = (s.items || []).map(function (it, i) {
        var cid = nid("c");
        return '<label class="pack-choice" for="' + cid + '"><input type="checkbox" id="' + cid + '" name="' + cid + '" value="' + esc(it) + '"><span>' + esc(it) + "</span></label>";
      }).join("");
      return '<fieldset><legend>' + head + "</legend>" +
        '<div class="pack-choices pack-choices--single">' + items + "</div>" +
        (s.note ? '<div class="pack-note"><p>' + esc(s.note) + "</p></div>" : "") + "</fieldset>";
    }
    if (s.type === "choice") {
      var rs = (s.options || []).map(function (o, i) {
        var cid = nid("r");
        return '<label class="pack-choice" for="' + cid + '"><input type="radio" id="' + cid + '" name="' + cid + '" value="' + esc(o) + '"><span>' + esc(o) + "</span></label>";
      }).join("");
      return '<fieldset><legend>' + head + '</legend><div class="pack-choices pack-choices--single">' + rs + "</div></fieldset>";
    }
    if (s.type === "note") {
      return '<fieldset><legend>' + head + '</legend><div class="pack-note"><p>' + esc(s.text || "") + "</p></div></fieldset>";
    }
    if (s.type === "rows") {
      var cols = s.columns || [];
      var th = cols.map(function (c) { return '<th scope="col">' + esc(c) + "</th>"; }).join("");
      var rows = "";
      for (var r = 0; r < (s.rows || 1); r++) {
        rows += "<tr>" + cols.map(function (c, ci) {
          var cid = nid("cell");
          return '<td><label for="' + cid + '" style="position:absolute;left:-9999px">' + esc(c) + " row " + (r + 1) + '</label><input type="text" id="' + cid + '" name="' + cid + '"></td>';
        }).join("") + "</tr>";
      }
      return '<fieldset><legend>' + head + '</legend><div class="pack-rows"><table><thead><tr>' + th + "</tr></thead><tbody>" + rows + "</tbody></table></div></fieldset>";
    }
    var bodyHTML = (s.fields || []).map(fieldHTML).join("");
    return '<fieldset><legend>' + head + "</legend>" +
      (s.hint ? '<p class="pack-hint" style="margin:2px 0 8px">' + esc(s.hint) + "</p>" : "") +
      bodyHTML + (s.note ? '<div class="pack-note"><p>' + esc(s.note) + "</p></div>" : "") + "</fieldset>";
  }

  function closingHTML(c) {
    if (!c) return "";
    return '<div class="pack-declaration">' +
      "<h3>" + esc(c.title || "Confirmation") + "</h3>" +
      (c.body || []).map(function (p) { return "<p>" + esc(p) + "</p>"; }).join("") +
      (c.lines || []).map(function (l) {
        var cid = nid("sig");
        return '<div class="pack-field" style="margin-top:10px"><label class="pack-label" for="' + cid + '">' + esc(l) + '</label><input class="pack-input" type="text" id="' + cid + '" name="' + cid + '"></div>';
      }).join("") +
      "</div>";
  }

  function formHTML(entry) {
    var head = "";
    if (entry.doc_title) head = '<p class="pack-doc-title">' + esc(entry.doc_title) + "</p>";
    else if (entry.form_no) head = '<p class="pack-doc-title">Anaxx Commerce · Form ' + esc(entry.form_no) + "</p>";
    return head +
      (entry.sections || []).map(sectionHTML).join("") +
      (entry.repeat ? '<p class="pack-repeat">' + esc(entry.repeat) + "</p>" : "") +
      closingHTML(entry.closing);
  }

  /* ---------------- buttons ---------------- */
  function actionBar(getText, printLabel) {
    var bar = document.createElement("div");
    bar.className = "pack-actions no-print";
    var b1 = document.createElement("button");
    b1.type = "button"; b1.className = "pack-btn"; b1.textContent = "Copy as text";
    b1.addEventListener("click", function () { copyText(getText(), b1); });
    var b2 = document.createElement("button");
    b2.type = "button"; b2.className = "pack-btn pack-btn--ghost"; b2.textContent = printLabel || "Print / save as PDF";
    b2.addEventListener("click", function () { window.print(); });
    bar.appendChild(b1); bar.appendChild(b2);
    return bar;
  }

  /* ---------------- pages ---------------- */
  function renderFormPage() {
    getJSON(ROOT + "content/pack/" + FILE).then(function (entry) {
      var h1 = document.querySelector("[data-pack-title]");
      var purpose = document.querySelector("[data-pack-purpose]");
      if (h1 && !h1.textContent.trim()) h1.textContent = entry.title;
      if (purpose && !purpose.textContent.trim()) purpose.textContent = entry.purpose || "";
      if (out) {
        out.innerHTML = formHTML(entry);
        out.setAttribute("data-loaded", "true");
        out.insertBefore(actionBar(function () { return formToText(entry, true); }), out.firstChild);
      }
      document.title = entry.title + " · Anaxx Commerce client pack";
    }).catch(function (err) {
      if (out) out.innerHTML = '<div class="pack-error">This form could not load (' + esc(err.message) + "). Open /pack and try again.</div>";
    });
  }

  function renderMessagesPage() {
    getJSON(ROOT + "content/pack/index.json").then(function (index) {
      var entries = (index.entries || []).filter(function (e) { return e.kind === "message" && e.audience === "public"; });
      return Promise.all(entries.map(function (e) { return getJSON(ROOT + "content/pack/" + e.file); }));
    }).then(function (msgs) {
      if (!out) return;
      out.innerHTML = msgs.map(function (m) {
        var id = "msg-" + m.slug;
        return '<article class="pack-msg" id="' + esc(id) + '">' +
          '<div class="pack-msg-head"><h3>' + esc(m.letter ? m.letter + ". " : "") + esc(m.title) + "</h3>" +
          '<button type="button" class="pack-copy no-print" data-copy="' + esc(m.slug) + '">Copy message</button></div>' +
          (m.summary ? '<p class="pack-purpose">' + esc(m.summary) + "</p>" : "") +
          (m.subject ? '<p class="pack-msg-subject">Subject: ' + esc(m.subject) + "</p>" : "") +
          '<p class="pack-msg-body">' + esc((m.body || []).join("\n")) + "</p></article>";
      }).join("");
      out.addEventListener("click", function (ev) {
        var btn = ev.target.closest("[data-copy]");
        if (!btn) return;
        var m = msgs.filter(function (x) { return x.slug === btn.getAttribute("data-copy"); })[0];
        if (m) copyText(messageToText(m), btn);
      });
      var bar = actionBar(function () {
        return msgs.map(function (m) { return messageToText(m); }).join("\n--------------------\n");
      }, "Print all");
      out.insertBefore(bar, out.firstChild);
    }).catch(function (err) {
      if (out) out.innerHTML = '<div class="pack-error">The message library could not load (' + esc(err.message) + ").</div>";
    });
  }

  function renderReferencePage() {
    getJSON(ROOT + "content/pack/" + FILE).then(function (r) {
      if (r.audience !== "public") throw new Error("not public");
      var h1 = document.querySelector("[data-pack-title]");
      var purpose = document.querySelector("[data-pack-purpose]");
      if (h1) h1.textContent = r.title;
      if (purpose) purpose.textContent = r.purpose || "";
      document.title = r.title + " · Anaxx Commerce client pack";
      var list = r.numbered
        ? '<ol class="pack-numlist">' + (r.items || []).map(function (i) { return "<li>" + esc(i) + "</li>"; }).join("") + "</ol>"
        : '<ul class="pack-bullets">' + (r.items || []).map(function (i) { return "<li>" + esc(i) + "</li>"; }).join("") + "</ul>";
      out.innerHTML = '<div class="pack-form">' +
        (r.intro || []).map(function (p) { return '<p class="pack-lede">' + esc(p) + "</p>"; }).join("") +
        list + "</div>";
      out.insertBefore(actionBar(function () { return referenceToText(r); }), out.firstChild);
    }).catch(function () {
      out.innerHTML = '<div class="pack-error">This page could not load. Open /pack instead.</div>';
    });
  }

  function renderIndex() {
    getJSON(ROOT + "content/pack/index.json").then(function (index) {
      var pub = (index.entries || []).filter(function (e) { return e.audience === "public"; });
      var forms = pub.filter(function (e) { return e.kind === "form"; });
      var refs = pub.filter(function (e) { return e.kind === "reference"; });
      var msgs = index.entries.filter(function (e) { return e.kind === "message"; });
      var lib = document.getElementById("pack-index-forms");
      if (lib) {
        lib.innerHTML = forms.map(function (e) {
          return '<li class="pack-item"><div class="pack-item-top"><span class="pack-tag">' + esc(e.label || ("Form " + e.form_no)) + "</span>" +
            "<h3>" + esc(e.title) + "</h3></div>" +
            "<p>" + esc(e.summary || e.purpose || "") + "</p>" +
            '<a class="pack-item-link" href="' + esc(e.url) + '">Open form</a></li>';
        }).join("");
      }
      var msgList = document.getElementById("pack-index-messages");
      if (msgList) {
        msgList.innerHTML = msgs.map(function (m) {
          return '<li class="pack-item"><div class="pack-item-top"><span class="pack-tag">' + esc(m.letter || "Message") + "</span><h3>" + esc(m.title) + "</h3></div>" +
            "<p>" + esc(m.summary || "") + "</p>" +
            '<a class="pack-item-link" href="' + esc(m.url || ("messages/#msg-" + m.slug)) + '">Read and copy</a></li>';
        }).join("");
      }
      var refList = document.getElementById("pack-index-reference");
      if (refList) {
        refList.innerHTML = refs.map(function (r) {
          return '<li class="pack-item"><div class="pack-item-top"><h3>' + esc(r.title) + "</h3></div>" +
            "<p>" + esc(r.summary || r.purpose || "") + "</p>" +
            '<a class="pack-item-link" href="' + esc(r.url) + '">Open</a></li>';
        }).join("");
      }
    }).catch(function () {
      var lib = document.getElementById("pack-index-forms");
      if (lib) lib.innerHTML = '<li class="pack-error">The form list could not load. The content files are under content/pack.</li>';
    });
  }

  /* ---------------- internal gate ----------------
     Same two checks /admin runs: a Supabase session, then an
     admin_users row for that user id (RLS scoped). Nothing from
     content/pack/internal is requested until both pass. */
  function renderInternal() {
    var gate = document.getElementById("pack-gate");
    var content = document.getElementById("pack-internal-content");
    var status = document.getElementById("pack-gate-status");

    function showGate(msg) {
      if (content) { content.innerHTML = ""; content.hidden = true; }
      if (gate) gate.hidden = false;
      if (status && msg) status.textContent = msg;
    }
    if (out) out.hidden = true;

    var db = window.AnaxxDB && window.AnaxxDB.getClient ? window.AnaxxDB.getClient() : null;
    if (!db) {
      var reason = (window.AnaxxDB && window.AnaxxDB.getStatus) ? window.AnaxxDB.getStatus() : "config";
      showGate(reason === "config"
        ? "Sign-in is not available on this deployment yet (Supabase is not configured), so the internal pages stay locked. Sign in at /admin."
        : "Sign-in could not start in this browser. Sign in at /admin and try again.");
      return;
    }

    db.auth.getSession().then(function (res) {
      var sess = res && res.data ? res.data.session : null;
      if (!sess || !sess.user) { showGate("No admin session found."); return; }
      return db.from("admin_users").select("user_id").eq("user_id", sess.user.id).maybeSingle().then(function (r) {
        if (!r.data || !r.data.user_id) { showGate("That account is signed in but is not an administrator."); return; }
        loadInternal(content, gate);
      });
    }).catch(function () {
      showGate("The admin check could not run. Sign in at /admin and reload.");
    });
  }

  function loadInternal(content, gate) {
    getJSON(ROOT + "content/pack/index.json").then(function (index) {
      var internal = (index.entries || []).filter(function (e) { return e.audience === "internal"; });
      return Promise.all(internal.map(function (e) { return getJSON(ROOT + "content/pack/" + e.file); }));
    }).then(function (entries) {
      if (!content) return;
      if (gate) gate.hidden = true;
      content.hidden = false;
      content.innerHTML = entries.map(function (e) {
        var inner = e.kind === "reference"
          ? ((e.intro || []).map(function (p) { return '<p class="pack-lede">' + esc(p) + "</p>"; }).join("") +
             (e.numbered ? '<ol class="pack-numlist">' : '<ul class="pack-bullets">') +
             (e.items || []).map(function (i) { return "<li>" + esc(i) + "</li>"; }).join("") +
             (e.numbered ? "</ol>" : "</ul>"))
          : formHTML(e);
        return '<section class="pack-form" id="' + esc(e.slug) + '" data-audience="internal">' +
          '<p class="pack-doc-title">' + (e.form_no ? "Internal · Form " + esc(e.form_no) : "Internal working document") + "</p>" +
          '<h2 class="pack-form-title">' + esc(e.title) + "</h2>" +
          '<p class="pack-purpose">' + esc(e.purpose || "") + "</p>" +
          inner + "</section>";
      }).join("");
      var bar = actionBar(function () {
        return entries.map(function (e) {
          return e.kind === "reference" ? referenceToText(e) : formToText(e, true);
        }).join("\n====================\n");
      }, "Print all");
      content.insertBefore(bar, content.firstChild);
      if (out) out.hidden = true;
    }).catch(function () {
      if (content) content.innerHTML = '<div class="pack-error">The internal documents could not load.</div>';
    });
  }

  function init() {
    if (MODE === "index") renderIndex();
    else if (MODE === "form") renderFormPage();
    else if (MODE === "messages") renderMessagesPage();
    else if (MODE === "reference") renderReferencePage();
    else if (MODE === "internal") renderInternal();
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
