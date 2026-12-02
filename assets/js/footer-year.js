/* Anaxx Commerce — tiny footer bootstrap.
   Extracted from an inline <script> so the Content-Security-Policy in
   _headers can keep script-src 'self' without 'unsafe-inline'.
   Sets the copyright year and copies the footer brand name across. */
(function () {
  var year = document.getElementById("year");
  if (year) year.textContent = new Date().getFullYear();
  var dest = document.getElementById("footer-brand-2");
  var src = document.getElementById("footer-brand");
  if (dest && src) dest.textContent = src.textContent;
})();
