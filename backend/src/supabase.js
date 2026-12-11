import { fromSupabaseUrl } from '@supabase/server';
import {
  createAdminClient,
  createContextClient,
  resolveEnv,
  verifyCredentials,
} from '@supabase/server/core';

/**
 * Returns true when SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, and an unmasked
 * SUPABASE_SECRET_KEY are present in the runtime environment.
 */
export function isSupabaseConfigured() {
  const url = (process.env.SUPABASE_URL || '').trim();
  const pubKey = (
    process.env.SUPABASE_PUBLISHABLE_KEY ||
    process.env.SUPABASE_PUBLISHABLE_KEYS ||
    ''
  ).trim();
  const secretKey = (
    process.env.SUPABASE_SECRET_KEY ||
    process.env.SUPABASE_SECRET_KEYS ||
    ''
  ).trim();

  if (!url || !pubKey || !secretKey) return false;
  // Guard against masked keys copied from dashboard placeholders
  if (secretKey.includes('•') || secretKey.includes('replace_with')) return false;
  return true;
}

export function getSupabaseEnvConfig() {
  const { data, error } = resolveEnv();
  if (error) {
    throw error;
  }
  return data;
}

/**
 * Verifies a Supabase Auth JWT using @supabase/server/core against SUPABASE_JWKS_URL
 * (or derived JWKS endpoint) and pins the issuer to this Supabase project.
 */
export async function verifySupabaseBearer(token) {
  const url = process.env.SUPABASE_URL;
  return verifyCredentials(
    { token, apikey: null },
    {
      auth: 'user',
      issuer: fromSupabaseUrl(url),
    }
  );
}

/**
 * Creates an RLS-scoped Supabase client using the caller's verified JWT.
 */
export function getSupabaseUserClient(authResult) {
  return createContextClient({
    auth: {
      token: authResult.token,
      keyName: authResult.keyName,
    },
  });
}

/**
 * Creates an anonymous Supabase client (anon role, RLS applies).
 */
export function getSupabaseAnonClient() {
  return createContextClient();
}

/**
 * Creates an admin Supabase client (bypasses RLS via SUPABASE_SECRET_KEY).
 */
export function getSupabaseAdminClient() {
  return createAdminClient();
}
