/* ============================================================
   ANAXX COMMERCE — Supabase Configuration
   ------------------------------------------------------------
   OPTION A (local / simple): paste your values below.
   OPTION B (Cloudflare Pages env vars): values are injected at
   deploy time via window.__ENV__ — no code change needed if you
   add a small script in index.html before config.js, OR simply
   use Option A. Both work. The anon key is safe to expose;
   security is enforced by Row Level Security, not by hiding it.
   ============================================================ */
window.__ENV__ = window.__ENV__ || {};

window.ANAXX_CONFIG = {
  SUPABASE_URL: window.__ENV__.SUPABASE_URL || "https://rartqeehwlaonuwibrzf.supabase.co",
  SUPABASE_ANON_KEY: window.__ENV__.SUPABASE_ANON_KEY || "sb_publishable_F5knW-qKqBUis1Rr1sh-Fw_ZMGiF0YS",
  STORAGE_BUCKET: "media",
  SITE_URL: window.__ENV__.SITE_URL || ""
};

window.ANAXX_CONFIG.isConfigured = function () {
  return (
    this.SUPABASE_URL &&
    this.SUPABASE_URL.indexOf("YOUR_PROJECT_REF") === -1 &&
    this.SUPABASE_ANON_KEY &&
    this.SUPABASE_ANON_KEY !== "your-anon-public-key-here"
  );
};
