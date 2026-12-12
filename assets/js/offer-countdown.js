/* December offer deadline countdown.
 *
 * One job: show the real time left until 23:59 on 31 December 2026 in
 * Africa/Lagos (WAT, UTC+1, no daylight saving), then stop and say so.
 *
 * The deadline lives on the element as data-deadline="2026-12-31T23:59:00+01:00",
 * so it is read from the markup, not re-typed here, and Date.parse resolves that
 * offset to one exact instant for every visitor regardless of their own zone.
 *
 * No timer leak:
 *   - exactly one interval exists at a time, held in `timer`;
 *   - it is cleared the moment the deadline passes, so nothing keeps ticking
 *     behind an "Offer ended" label;
 *   - it is cleared on pagehide (bfcache / tab close) and while the tab is
 *     hidden, then restarted on return so the display is never stale;
 *   - a second call can never stack a second interval (guarded by `timer`).
 *
 * Honest end state: once the remaining time is zero or negative, the digits are
 * hidden and "Offer ended" is shown. It never renders 00:00:00 looping, never a
 * negative number, and if the clock is unreadable it also ends rather than
 * showing a fake zero. If the script never runs at all, the markup keeps its
 * "--" placeholders instead of inventing values.
 */
(function () {
  "use strict";

  var root = document.getElementById("offer-countdown");
  if (!root) return;

  var clock = document.getElementById("hc-clock");
  var lead = document.getElementById("hc-lead");
  var endedEl = document.getElementById("hc-ended");
  var end = Date.parse(root.getAttribute("data-deadline") || "");
  if (!clock || isNaN(end)) return;

  var d = document.getElementById("hc-d");
  var h = document.getElementById("hc-h");
  var m = document.getElementById("hc-m");
  var s = document.getElementById("hc-s");
  if (!d || !h || !m || !s) return;

  var timer = null;

  function pad2(n) { return n < 10 ? "0" + n : String(n); }

  function stop() {
    if (timer !== null) { clearInterval(timer); timer = null; }
  }

  function finish() {
    stop();
    root.classList.add("is-ended");
    clock.hidden = true;
    if (lead) lead.hidden = true;
    if (endedEl) endedEl.hidden = false;
    root.setAttribute("aria-label", "The December offer has ended.");
  }

  function tick() {
    var left = end - Date.now();
    /* NaN or <= 0 both land here: nothing left to count, so end cleanly. */
    if (!(left > 0)) { finish(); return; }

    var total = Math.floor(left / 1000);
    d.textContent = pad2(Math.floor(total / 86400));
    h.textContent = pad2(Math.floor((total % 86400) / 3600));
    m.textContent = pad2(Math.floor((total % 3600) / 60));
    s.textContent = pad2(total % 60);
  }

  function start() {
    if (timer !== null || root.classList.contains("is-ended")) return;
    tick();
    if (!root.classList.contains("is-ended")) timer = setInterval(tick, 1000);
  }

  start();

  window.addEventListener("pagehide", stop);
  document.addEventListener("visibilitychange", function () {
    if (document.hidden) stop();
    else start();
  });
})();
