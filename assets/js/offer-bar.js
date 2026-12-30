/* Sticky offer bar behaviour.
 *
 * Three jobs, nothing else:
 *   1. Keep --header-h current so the bar sticks directly beneath the header at
 *      every width (the header changes height at the 860px breakpoint).
 *   2. Keep scroll-padding in step with header + bar so in-page anchors still
 *      land on the section instead of underneath the pinned bar.
 *   3. Session dismissal: the X hides the bar for this browsing session only.
 *      sessionStorage is read on load (so a reload in the same session keeps it
 *      hidden) and cleared when the tab/session ends, so a new session brings it
 *      back.
 *
 * The bar's words, colour treatment and countdown target are owned by
 * offer-schedule.js / offer-countdown.js. This file never touches them.
 */
(function () {
  'use strict';

  var KEY = 'anaxx.offerbar.dismissed';
  var bar = document.getElementById('holiday-offer');
  if (!bar) return;

  var header = document.querySelector('.site-header');
  var closeBtn = document.getElementById('offer-bar-close');
  var root = document.documentElement;

  function store() {
    try { return window.sessionStorage; } catch (e) { return null; }
  }

  function isDismissed() {
    var s = store();
    try { return !!(s && s.getItem(KEY) === '1'); } catch (e) { return false; }
  }

  function barVisible() {
    if (bar.hasAttribute('data-dismissed') || bar.hidden) return false;
    var cs = window.getComputedStyle(bar);
    return cs.display !== 'none' && cs.visibility !== 'hidden';
  }

  /* Keep the sticky offset and anchor offset honest. Called on load, on resize,
     and after the schedule repaints the bar (anaxx:offerchange). */
  function sync() {
    var headerH = header ? Math.round(header.getBoundingClientRect().height) : 0;
    root.style.setProperty('--header-h', headerH + 'px');

    var barH = barVisible() ? Math.round(bar.getBoundingClientRect().height) : 0;
    root.style.setProperty('--offer-bar-h', barH + 'px');

    /* In-page anchors must clear header + bar, not land under them. */
    root.style.setProperty('--anchor-offset', (headerH + barH + 10) + 'px');
  }

  function setDismissed(on) {
    if (on) {
      bar.setAttribute('data-dismissed', '1');
      var s = store();
      try { if (s) s.setItem(KEY, '1'); } catch (e) {}
    } else {
      bar.removeAttribute('data-dismissed');
      var t = store();
      try { if (t) t.removeItem(KEY); } catch (e) {}
    }
    sync();
  }


  /* The schedule renders the deadline twice: once as a "Ends 31 Dec 2026" term
     and again as the live countdown (which also carries the exact local date in
     its title and screen-reader text). On a slim bar that repetition costs the
     room the actual discount needs, so the term is tagged and the CSS drops it.
     Only a term that literally starts with "Ends" is touched. */
  function tagEndsTerm() {
    var terms = bar.querySelectorAll('.hs-term');
    for (var i = 0; i < terms.length; i++) {
      var t = terms[i];
      if (/^\s*ends\b/i.test(t.textContent || '')) {
        t.className += ' is-ends';
        var prev = t.previousElementSibling;
        if (prev && prev.className.indexOf('hs-dot') > -1) prev.className += ' is-ends';
      }
    }
    var count = document.getElementById('offer-countdown');
    if (count && !count.getAttribute('title')) {
      var sr = document.getElementById('hc-sr');
      if (sr && sr.textContent) count.setAttribute('title', sr.textContent.trim());
    }
  }
  tagEndsTerm();
  document.addEventListener('anaxx:offerchange', function () { setTimeout(tagEndsTerm, 60); });
  if (window.MutationObserver) {
    var mo = new MutationObserver(function () { tagEndsTerm(); });
    mo.observe(bar, { childList: true, subtree: true, characterData: true });
  }

  /* A page loaded with the bar already dismissed should never paint it first. */
  if (isDismissed()) setDismissed(true);

  if (closeBtn) {
    closeBtn.addEventListener('click', function () {
      setDismissed(true);
      /* Put focus somewhere sane: the header brand link, not the void. */
      var brand = document.querySelector('.site-header a');
      if (brand && typeof brand.focus === 'function') brand.focus({ preventScroll: true });
    });
  }

  sync();
  window.addEventListener('load', sync);
  window.addEventListener('resize', sync, { passive: true });
  window.addEventListener('orientationchange', sync);
  document.addEventListener('anaxx:offerchange', function () { sync(); });

  /* Web fonts land after first paint and can change the header height. */
  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(sync).catch(function () {});
  }
})();
