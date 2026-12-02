/* ANAXX COMMERCE — Supabase client singleton */
(function () {
  function getClient() {
    if (window.__anaxxSupabase) return window.__anaxxSupabase;
    var cfg = window.ANAXX_CONFIG || {};
    if (!cfg.isConfigured || !cfg.isConfigured()) return null;
    if (!window.supabase || !window.supabase.createClient) return null;
    window.__anaxxSupabase = window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY, {
      auth: { persistSession: true, autoRefreshToken: true }
    });
    return window.__anaxxSupabase;
  }
  window.AnaxxDB = { getClient: getClient };
})();
