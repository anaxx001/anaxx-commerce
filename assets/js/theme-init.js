/* Anaxx Commerce — theme bootstrap.
   Extracted from an inline <script> so the Content-Security-Policy in
   _headers can keep script-src 'self' without 'unsafe-inline'.
   Runs before the stylesheet paints, so there is no dark-mode flash.
   Used by index.html and admin/index.html. */
document.documentElement.classList.add("js");
try {
  var t = localStorage.getItem("anaxx-theme");
  if (t) {
    document.documentElement.setAttribute("data-theme", t);
  } else if (window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches) {
    document.documentElement.setAttribute("data-theme", "dark");
  }
} catch (e) {}
