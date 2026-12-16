/* ============================================================
   ANAXX COMMERCE — Supabase Configuration
   ------------------------------------------------------------
   Static Cloudflare Pages does not automatically expose dashboard
   environment variables to browser JavaScript. This site therefore
   uses its public Supabase project URL and publishable key below.
   Those values are expected to be visible in the browser; RLS and
   database grants must protect the data. Never place a service-role
   or secret key here. window.__ENV__ is only an optional override if
   a trusted build/Pages Function explicitly injects public values.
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
