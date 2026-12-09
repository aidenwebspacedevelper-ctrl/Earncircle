/*
 * EarnCircle runtime configuration.
 *
 * Leave both values empty to run in DEMO MODE (local browser data, no real accounts).
 * To use the real backend, paste your Supabase project values below.
 *
 * SAFE to put here:   Project URL, and the "anon" / "publishable" key.
 * NEVER put here:     the "service_role" key or any "secret" key.
 *                     The app refuses to start if it detects one.
 * Row Level Security in the database, not this file, is what protects your data.
 */
window.EC_CONFIG = {
  SUPABASE_URL: 'https://lgfuaiouilbnixcfrfev.supabase.co',       // e.g. 'https://abcdefghijkl.supabase.co'
  SUPABASE_ANON_KEY: 'sb_publishable_pyg11ndtE2tgGWLpnIs0iA_tOASvpuW'   // the anon (public) key, or a key starting with 'sb_publishable_'
};
