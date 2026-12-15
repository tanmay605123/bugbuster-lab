import { createClient } from '@supabase/supabase-js';
import { apiRequest } from './api.js';

let configPromise = null;
let supabaseInstance = null;

export async function getAuthConfig({ forceRefresh = false } = {}) {
  if (!configPromise || forceRefresh) {
    configPromise = apiRequest('/api/auth/config').catch(() => ({
      supabaseEnabled: false,
      googleEnabled: false,
    }));
  }
  return configPromise;
}

export async function getBrowserSupabase() {
  const cfg = await getAuthConfig();
  if (!cfg?.supabaseEnabled || !cfg.url || !cfg.publishableKey) {
    return null;
  }
  if (!supabaseInstance) {
    supabaseInstance = createClient(cfg.url, cfg.publishableKey, {
      auth: {
        flowType: 'pkce',
        detectSessionInUrl: true,
        persistSession: true,
      },
    });
  }
  return supabaseInstance;
}
