/* Date-scoped offers for the Anaxx Commerce marketing site.
 *
 * One job: given a schedule (stored as JSON in site_settings.offer_schedule)
 * and one instant, decide which offer period is live in West Africa Time and
 * hand back everything the page needs to render it. The page never hardcodes
 * the offer again, so nothing has to be changed at midnight by a human.
 *
 * Timezone: West Africa Time is Africa/Lagos, UTC+1, no daylight saving, ever.
 * Every boundary is therefore an absolute instant, not a wall clock that
 * depends on the visitor's machine or the server's locale. A stored timestamp
 * with an explicit offset ("2026-12-31T23:59:59+01:00") is honoured; a stored
 * timestamp with no offset is read AS WAT, never as the browser's local zone.
 * Date labels are formatted with fixed UTC+1 arithmetic instead of the host
 * locale, so the same string comes out in every browser and in Node.
 *
 * Pure part (safe to require in Node, no DOM): toInstant, pickPeriod, resolve,
 * formatWatDate, formatWatLongDate, formatWatTime12, markupToHtml.
 * DOM part: applyToDom(offer, doc) only runs when a document is passed in.
 */
(function (root, factory) {
  var api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  if (root) root.AnaxxOffers = api;
})(typeof window !== "undefined" ? window : null, function () {
  "use strict";

  /* WAT is a fixed +01:00 offset: no DST in Africa/Lagos. */
  var WAT_OFFSET_MINUTES = 60;
  var WAT_OFFSET_MS = WAT_OFFSET_MINUTES * 60000;

  var MONTHS_SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  var MONTHS_LONG = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

  /* Does this string carry its own offset? */
  var HAS_OFFSET = /(Z|[+-]\d{2}:?\d{2})$/i;

  /* Turn a stored timestamp into an absolute instant (ms).
     - "2026-12-31T23:59:59+01:00" -> that exact instant
     - "2026-12-31T23:59:59Z"      -> that exact instant
     - "2026-12-31T23:59:59"       -> read as WAT (+01:00), never as local time
     - anything unreadable         -> NaN (caller treats the field as unset) */
  function toInstant(value) {
    if (value == null) return NaN;
    var s = String(value).trim();
    if (!s) return NaN;
    /* A bare date ("2026-12-31") already means midnight in the ISO spec; give
       it the WAT offset too so it cannot drift to the previous day. */
    var iso = s;
    if (/^\d{4}-\d{2}-\d{2}$/.test(iso)) iso = iso + "T00:00:00";
    if (!HAS_OFFSET.test(iso)) iso = iso + "+01:00";
    var t = Date.parse(iso);
    return isNaN(t) ? NaN : t;
  }

  /* WAT calendar parts for an instant, computed from UTC + 1h so the answer
     never depends on the runtime's own timezone or ICU data. */
  function watParts(ms) {
    var d = new Date(ms + WAT_OFFSET_MS);
    return {
      year: d.getUTCFullYear(),
      month: d.getUTCMonth(),
      day: d.getUTCDate(),
      hours: d.getUTCHours(),
      minutes: d.getUTCMinutes(),
      seconds: d.getUTCSeconds(),
      weekday: d.getUTCDay()
    };
  }

  function pad2(n) { return n < 10 ? "0" + n : String(n); }

  /* "31 Dec 2026" */
  function formatWatDate(ms) {
    if (isNaN(ms)) return "";
    var p = watParts(ms);
    return p.day + " " + MONTHS_SHORT[p.month] + " " + p.year;
  }

  /* "31 December 2026" */
  function formatWatLongDate(ms) {
    if (isNaN(ms)) return "";
    var p = watParts(ms);
    return p.day + " " + MONTHS_LONG[p.month] + " " + p.year;
  }

  /* "11:59pm" (WAT). Midnight and noon are "12:00am" / "12:00pm". */
  function formatWatTime12(ms) {
    if (isNaN(ms)) return "";
    var p = watParts(ms);
    var h = p.hours % 12; if (h === 0) h = 12;
    return h + ":" + pad2(p.minutes) + (p.hours < 12 ? "am" : "pm");
  }

  /* The full instant, for logs and for the console ("2026-12-31T23:59:59+01:00"). */
  function formatWatIso(ms) {
    if (isNaN(ms)) return "";
    var p = watParts(ms);
    return p.year + "-" + pad2(p.month + 1) + "-" + pad2(p.day) + "T" +
      pad2(p.hours) + ":" + pad2(p.minutes) + ":" + pad2(p.seconds) + "+01:00";
  }

  /* Minimal inline markup for admin-authored copy: **bold** only. Everything
     else is escaped, so a stray "<" in the copy can never become a tag. */
  function markupToHtml(value) {
    var s = String(value == null ? "" : value);
    s = s.replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
    return s.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
  }

  function escapeHtml(value) {
    return String(value == null ? "" : value).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  function isStandard(period) {
    return String((period && period.kind) || "offer").toLowerCase() === "standard";
  }

  /* Which period covers this instant?
     - disabled rows are skipped
     - a row with an unreadable start is skipped (it can never be proven live)
     - an unreadable/empty end means "open ended"
     - both ends inclusive, so 23:59:59 is still inside that day and the next
       second belongs to the next period
     - if periods overlap, the one that started last wins */
  function pickPeriod(schedule, nowMs) {
    var periods = (schedule && schedule.periods) || [];
    if (!periods.length) return null;
    if (typeof nowMs !== "number" || isNaN(nowMs)) return null;
    var best = null, bestStart = -Infinity;
    for (var i = 0; i < periods.length; i++) {
      var p = periods[i];
      if (!p || p.enabled === false) continue;
      var start = toInstant(p.starts_at);
      if (isNaN(start)) continue;
      var end = toInstant(p.ends_at);
      if (nowMs < start) continue;
      if (!isNaN(end) && nowMs > end) continue;
      if (start >= bestStart) { bestStart = start; best = p; }
    }
    return best;
  }

  /* Fill in the tokens an owner should never have to retype by hand, so the
     end date can never say one thing in the strip and another in the countdown.
       {ends}          "31 Dec 2026"
       {ends_long}     "31 December 2026"
       {ends_time}     "11:59pm"
       {ends_full}     "31 December 2026 at 11:59pm West Africa Time" */
  function fillTokens(text, ctx) {
    if (text == null) return "";
    return String(text)
      .replace(/\{ends_full\}/g, ctx.endsFull)
      .replace(/\{ends_long\}/g, ctx.endsLong)
      .replace(/\{ends_time\}/g, ctx.endsTime)
      .replace(/\{ends\}/g, ctx.endsShort);
  }

  function priceFor(prices, key) {
    var list = prices || [];
    var want = String(key || "").toLowerCase();
    for (var i = 0; i < list.length; i++) {
      var row = list[i] || {};
      var m = String(row.match || "").toLowerCase().trim();
      if (m && want.indexOf(m) > -1) return String(row.price || "");
    }
    return "";
  }

  /* Build the view model the page renders. Returns null when nothing in the
     schedule applies, which tells the caller to leave the static markup alone
     (today's behaviour: the Christmas strip and its countdown). */
  function resolve(schedule, nowMs) {
    var period = pickPeriod(schedule, nowMs);
    if (!period) return null;

    var start = toInstant(period.starts_at);
    var end = toInstant(period.ends_at);
    var hasEnd = !isNaN(end);
    var ctx = {
      endsShort: hasEnd ? formatWatDate(end) : "",
      endsLong: hasEnd ? formatWatLongDate(end) : "",
      endsTime: hasEnd ? formatWatTime12(end) : "",
      endsFull: hasEnd ? formatWatLongDate(end) + " at " + formatWatTime12(end) + " West Africa Time" : ""
    };

    var standard = isStandard(period);
    var stripSrc = period.strip || {};
    var pricingSrc = period.pricing || {};

    /* A standard period deliberately has no offer strip: even if some copy is
       left in the row, kind:"standard" wins and the strip stays off. */
    var showStrip = standard ? false : stripSrc.show !== false;

    var terms = [];
    if (Array.isArray(stripSrc.terms)) {
      terms = stripSrc.terms.filter(function (t) { return String(t || "").trim() !== ""; });
    } else if (typeof stripSrc.terms === "string") {
      terms = stripSrc.terms.split(/\r?\n/).filter(function (t) { return t.trim() !== ""; });
    }

    var endsLabel = stripSrc.ends_label != null && String(stripSrc.ends_label).trim() !== ""
      ? fillTokens(stripSrc.ends_label, ctx)
      : (hasEnd ? "Ends **" + ctx.endsShort + "**" : "");

    return {
      id: period.id || "",
      label: period.label || "",
      kind: standard ? "standard" : "offer",
      startsAtMs: start,
      endsAtMs: hasEnd ? end : null,
      startsAtIso: formatWatIso(start),
      endsAtIso: hasEnd ? formatWatIso(end) : "",
      endsShort: ctx.endsShort,
      endsLong: ctx.endsLong,
      endsFull: ctx.endsFull,
      strip: {
        show: showStrip,
        kicker: fillTokens(stripSrc.kicker, ctx),
        terms: terms.map(function (t) { return fillTokens(t, ctx); }),
        endsLabel: showStrip ? endsLabel : "",
        note: fillTokens(stripSrc.note, ctx),
        ctaLabel: fillTokens(stripSrc.cta_label, ctx),
        ctaMessage: fillTokens(stripSrc.cta_message, ctx),
        countdown: showStrip && hasEnd && stripSrc.countdown !== false,
        aria: showStrip ? fillTokens(stripSrc.aria, ctx) : ""
      },
      pricing: {
        show: standard ? false : pricingSrc.show !== false,
        kicker: fillTokens(pricingSrc.kicker, ctx),
        line: fillTokens(pricingSrc.line, ctx),
        sub: fillTokens(pricingSrc.sub, ctx),
        note: fillTokens(pricingSrc.note, ctx)
      },
      prices: {
        starter: String((period.prices && period.prices.starter) || ""),
        growth: String((period.prices && period.prices.growth) || "")
      }
    };
  }

  /* ---- DOM application ------------------------------------------------- */

  function setText(doc, id, value) {
    if (!value) return false;
    var el = doc.getElementById(id);
    if (!el) return false;
    el.textContent = value;
    return true;
  }

  function applyToDom(offer, doc) {
    doc = doc || (typeof document !== "undefined" ? document : null);
    if (!doc || !offer) return false;

    var strip = doc.getElementById("holiday-offer");
    var countdown = doc.getElementById("offer-countdown");

    if (strip) {
      if (!offer.strip.show) {
        strip.hidden = true;
        strip.style.display = "none";
        strip.setAttribute("aria-hidden", "true");
      } else {
        strip.hidden = false;
        strip.style.display = "";
        strip.removeAttribute("aria-hidden");

        setText(doc, "hs-kicker-text", offer.strip.kicker);
        setText(doc, "hs-note", offer.strip.note);

        var offerLine = doc.getElementById("hs-offer");
        if (offerLine && (offer.strip.terms.length || offer.strip.endsLabel)) {
          var parts = offer.strip.terms.map(function (t) {
            return '<span class="hs-term">' + markupToHtml(t) + "</span>";
          });
          if (offer.strip.endsLabel) {
            parts.push('<span class="hs-term">' + markupToHtml(offer.strip.endsLabel) + "</span>");
          }
          offerLine.innerHTML = parts.join('<span class="hs-dot" aria-hidden="true">•</span>');
        }

        var cta = doc.getElementById("holiday-cta");
        if (cta) {
          /* Keep the arrow glyph the markup ships with: the label is text,
             the trailing span is decoration and stays as-is. */
          if (offer.strip.ctaLabel) {
            cta.innerHTML = escapeHtml(offer.strip.ctaLabel) + ' <span class="hs-arrow" aria-hidden="true">→</span>';
          }
          if (offer.strip.ctaMessage) {
            cta.setAttribute("data-wa-text", offer.strip.ctaMessage);
            var href = cta.getAttribute("href") || "";
            var base = href.split("?")[0];
            if (/wa\.me\/\d+/.test(base)) {
              cta.setAttribute("href", base + "?text=" + encodeURIComponent(offer.strip.ctaMessage));
            }
          }
        }

        if (countdown) {
          if (offer.strip.countdown && offer.endsAtIso) {
            countdown.hidden = false;
            countdown.style.display = "";
            countdown.setAttribute("data-deadline", offer.endsAtIso);
            countdown.classList.remove("is-ended");
          } else {
            countdown.hidden = true;
            countdown.style.display = "none";
          }
        }
        var sr = doc.getElementById("hc-sr");
        if (sr && offer.endsFull) {
          sr.textContent = "Offer ends " + offer.endsFull + ".";
        }
        if (offer.strip.aria) strip.setAttribute("aria-label", offer.strip.aria);
      }
    }

    var block = doc.getElementById("pricing-offer-block");
    if (block) {
      if (!offer.pricing.show) {
        block.hidden = true;
        block.style.display = "none";
      } else {
        block.hidden = false;
        block.style.display = "";
        setText(doc, "po-kicker-text", offer.pricing.kicker);
        var lineEl = doc.getElementById("po-line-text");
        if (lineEl && offer.pricing.line) lineEl.innerHTML = markupToHtml(offer.pricing.line);
        setText(doc, "po-sub-text", offer.pricing.sub);
      }
    }
    setText(doc, "pricing-footnote", offer.pricing.note);

    applyPrices(offer, doc);

    /* The countdown module listens for this so it re-reads data-deadline and
       restarts on the new target instead of counting to the old one. */
    try {
      doc.dispatchEvent(new CustomEvent("anaxx:offerchange", { detail: offer }));
    } catch (e) { /* older browsers: the countdown still reruns on next load */ }

    return true;
  }

  /* Price ranges on the two cards. Matched on the card's heading text
     ("Starter Store" / "Growth Store"); unmatched cards keep their stored
     price, so a third package added later is never relabelled by guesswork. */
  function applyPrices(offer, doc) {
    if (!offer || !offer.prices) return;
    var cards = doc.querySelectorAll("#pricing-grid .price-card");
    Array.prototype.forEach.call(cards, function (card) {
      var h3 = card.querySelector("h3");
      var target = h3 ? String(h3.textContent).toLowerCase() : "";
      var priceEl = card.querySelector(".price");
      if (!priceEl) return;
      var next = "";
      if (target.indexOf("growth") > -1) next = offer.prices.growth;
      else if (target.indexOf("starter") > -1) next = offer.prices.starter;
      if (next) priceEl.textContent = next;
    });
  }

  /* ---- The schedule shipped in the console ---------------------------- */
  /* Used by the Offers screen's "Load the built-in schedule" button and by the
     site when site_settings.offer_schedule is missing or unreadable. */
  var DEFAULT_SCHEDULE = {
    version: 1,
    timezone: "Africa/Lagos",
    periods: [
      {
        id: "christmas-2026",
        label: "Christmas offer (40% / 25%)",
        kind: "offer",
        enabled: true,
        starts_at: "2026-12-01T00:00:00+01:00",
        ends_at: "2026-12-31T23:59:59+01:00",
        strip: {
          show: true,
          kicker: "Christmas season offer",
          terms: ["**40%** off **Starter** packs", "**25%** off **Growth** packs"],
          ends_label: "",
          note: "Both storefront packages, this season. You still get a clear quotation first, and the discount comes off that agreed price.",
          cta_label: "Claim the offer on WhatsApp",
          cta_message: "Hello Anaxx Commerce, I saw the Christmas offer (40% off Starter packs, 25% off Growth packs) and I'd like to know more.",
          countdown: true,
          aria: "Current offer: 40% off Starter packs and 25% off Growth packs for the Christmas season."
        },
        pricing: {
          show: true,
          kicker: "Christmas season offer",
          line: "**40% off Starter packs** and **25% off Growth packs**. Offer ends {ends_long}, new year deals follow.",
          sub: "The ranges on the two store cards below already include this discount. Mention the offer when you enquire and it stays on your quote.",
          note: "The ranges above are what each tier costs at its season discount. Where you land inside the range depends on your catalogue size and what you actually need. You get one clear figure before we start, no hidden add-ons."
        },
        prices: { starter: "₦48,000 - ₦72,000", growth: "₦112,500 - ₦172,500" }
      },
      {
        id: "new-year-2027",
        label: "New year offer (50% off both)",
        kind: "offer",
        enabled: true,
        starts_at: "2027-01-01T00:00:00+01:00",
        ends_at: "2027-01-15T23:59:59+01:00",
        strip: {
          show: true,
          kicker: "New year offer",
          terms: ["**50%** off **both** packages"],
          ends_label: "",
          note: "Starter and Growth, both at half price, until 15 January. You still get a clear quotation first, and the discount comes off that agreed price.",
          cta_label: "Claim the new year offer on WhatsApp",
          cta_message: "Hello Anaxx Commerce, I saw the new year offer (50% off both packages) and I'd like to know more.",
          countdown: true,
          aria: "Current offer: 50% off both packages for the new year."
        },
        pricing: {
          show: true,
          kicker: "New year offer",
          line: "**50% off both packages.** Offer ends {ends_long}, standard pricing follows.",
          sub: "The ranges on the two store cards below already include the discount. Mention the offer when you enquire and it stays on your quote.",
          note: "The ranges above are what each tier costs at the new year discount. Where you land inside the range depends on your catalogue size and what you actually need. You get one clear figure before we start, no hidden add-ons."
        },
        prices: { starter: "₦40,000 - ₦60,000", growth: "₦75,000 - ₦115,000" }
      },
      {
        id: "standard-2027",
        label: "Standard pricing (no offer)",
        kind: "standard",
        enabled: true,
        starts_at: "2027-01-16T00:00:00+01:00",
        ends_at: "",
        strip: { show: false, kicker: "", terms: [], ends_label: "", note: "", cta_label: "", cta_message: "", countdown: false, aria: "" },
        pricing: {
          show: false,
          kicker: "",
          line: "",
          sub: "",
          note: "The ranges above are the full price for each tier. Where you land inside the range depends on your catalogue size and what you actually need. You get one clear figure before we start, no hidden add-ons."
        },
        prices: { starter: "₦80,000 - ₦120,000", growth: "₦150,000 - ₦230,000" }
      }
    ]
  };

  return {
    WAT_OFFSET_MINUTES: WAT_OFFSET_MINUTES,
    DEFAULT_SCHEDULE: DEFAULT_SCHEDULE,
    toInstant: toInstant,
    watParts: watParts,
    pickPeriod: pickPeriod,
    resolve: resolve,
    applyToDom: applyToDom,
    applyPrices: applyPrices,
    markupToHtml: markupToHtml,
    priceFor: priceFor,
    formatWatDate: formatWatDate,
    formatWatLongDate: formatWatLongDate,
    formatWatTime12: formatWatTime12,
    formatWatIso: formatWatIso
  };
});
