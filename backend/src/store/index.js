import { isSupabaseConfigured } from '../supabase.js';
import { sqliteStore } from './sqliteStore.js';
import { supabaseStore } from './supabaseStore.js';

export function getStore() {
  return isSupabaseConfigured() ? supabaseStore : sqliteStore;
}
