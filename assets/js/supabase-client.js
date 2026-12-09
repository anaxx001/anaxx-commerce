// ANAXX COMMERCE - Supabase client singleton
//
// getStatus() explains what is actually wrong, so the UI never guesses:
//   'config' = the URL/key in config.js are missing or still placeholders
//   'sdk'    = config is fine but the supabase-js library did not load
//              (it is self-hosted at assets/js/vendor/, so this should be rare)
//   'ok'     = ready
(function () {
  function getStatus() {
    var cfg = window.ANAXX_CONFIG || {};
    if (!cfg.isConfigured || !cfg.isConfigured()) return 'config';
    if (!window.supabase || !window.supabase.createClient) return 'sdk';
    return 'ok';
  }

  function getClient() {
    if (window.__anaxxSupabase) return window.__anaxxSupabase;
    if (getStatus() !== 'ok') return null;
    var cfg = window.ANAXX_CONFIG || {};
    window.__anaxxSupabase = window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY, {
      auth: { persistSession: true, autoRefreshToken: true }
    });
    return window.__anaxxSupabase;
  }

  window.AnaxxDB = { getClient: getClient, getStatus: getStatus };
})();
