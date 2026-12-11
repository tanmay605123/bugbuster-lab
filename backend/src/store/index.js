import { isSupabaseConfigured, getSupabaseAdminClient } from '../supabase.js';
import { sqliteStore } from './sqliteStore.js';
import { supabaseStore } from './supabaseStore.js';

let schemaVerified = false;
let lastSchemaCheckMs = 0;

/**
 * Checks whether Supabase credentials are configured AND the Postgres tables exist.
 * Caches `true` permanently once verified; if tables aren't created yet, re-checks
 * every 10 seconds while keeping SQLite active so the live site never returns 500s.
 */
export async function isSupabaseReady() {
  if (!isSupabaseConfigured()) return false;
  if (schemaVerified) return true;

  const now = Date.now();
  if (now - lastSchemaCheckMs < 10_000) {
    return false;
  }
  lastSchemaCheckMs = now;

  try {
    const admin = getSupabaseAdminClient();
    const { error } = await admin.from('reports').select('id').limit(1);
    if (!error) {
      schemaVerified = true;
      return true;
    }
  } catch {
    // Fall back to SQLite until tables are created
  }
  return false;
}

export async function getStore() {
  return (await isSupabaseReady()) ? supabaseStore : sqliteStore;
}
