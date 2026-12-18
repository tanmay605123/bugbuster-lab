import crypto from 'node:crypto';
import express from 'express';
import { z } from 'zod';
import db from '../db.js';
import { requireAuth } from '../middleware/auth.js';
import { getStore, isSupabaseReady } from '../store/index.js';
import { getQuotaStatusForSubject } from '../utils/quota.js';
import { hashPasswordArgon2 } from '../utils/tokenCrypto.js';

const router = express.Router();

const signupSchema = z.object({
  name: z
    .string({ required_error: 'Full name is required.' })
    .trim()
    .min(2, 'Full name must be at least 2 characters.')
    .max(100, 'Full name is too long.'),
  email: z
    .string({ required_error: 'Email address is required.' })
    .trim()
    .toLowerCase()
    .email('Please enter a valid email address.')
    .max(254),
  password: z
    .string({ required_error: 'Password is required.' })
    .min(8, 'Password must be at least 8 characters.')
    .max(128),
});

const loginSchema = z.object({
  email: z
    .string({ required_error: 'Email address is required.' })
    .trim()
    .toLowerCase()
    .email('Please enter a valid email address.')
    .max(254),
  password: z
    .string({ required_error: 'Please enter your password.' })
    .min(1, 'Please enter your password.')
    .max(128),
});

async function fetchSupabaseOAuthStatus(url, publishableKey) {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3000);
    const res = await fetch(`${url}/auth/v1/settings`, {
      headers: { apikey: publishableKey },
      signal: controller.signal,
    });
    clearTimeout(timer);
    if (!res.ok) return { google: false, github: false };
    const data = await res.json();
    return {
      google: Boolean(data?.external?.google),
      github: Boolean(data?.external?.github),
    };
  } catch {
    return { google: false, github: false };
  }
}

/**
 * GET /api/auth/config
 * Returns public OAuth client config (Google & GitHub availability). Never exposes secret keys.
 */
router.get('/config', async (_req, res) => {
  const githubDirectEnabled = Boolean(
    (process.env.GITHUB_OAUTH_CLIENT_ID || '').trim() &&
      (process.env.GITHUB_OAUTH_CLIENT_SECRET || '').trim() &&
      !process.env.GITHUB_OAUTH_CLIENT_ID.includes('replace_with')
  );
  try {
    const ready = await isSupabaseReady();
    const url = (process.env.SUPABASE_URL || '').trim();
    const publishableKey = (
      process.env.SUPABASE_PUBLISHABLE_KEY ||
      process.env.SUPABASE_PUBLISHABLE_KEYS ||
      ''
    ).trim();

    if (!ready || !url || !publishableKey) {
      return res.json({
        supabaseEnabled: false,
        googleEnabled: false,
        githubSupabaseEnabled: false,
        githubDirectEnabled,
      });
    }

    const providers = await fetchSupabaseOAuthStatus(url, publishableKey);
    return res.json({
      supabaseEnabled: true,
      url,
      publishableKey,
      googleEnabled: providers.google,
      githubSupabaseEnabled: providers.github,
      githubDirectEnabled,
    });
  } catch (err) {
    console.error('Auth config error:', err);
    return res.json({
      supabaseEnabled: false,
      googleEnabled: false,
      githubSupabaseEnabled: false,
      githubDirectEnabled,
    });
  }
});

/**
 * POST /api/auth/signup
 * Creates a new user account (in Supabase Auth + profiles when configured, or SQLite)
 * and returns a session JWT + initial 3-checks/day quota.
 */
router.post('/signup', async (req, res) => {
  try {
    const parsed = signupSchema.safeParse(req.body || {});
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      return res.status(400).json({
        error: issue?.message || 'Invalid signup input.',
        field: typeof issue?.path?.[0] === 'string' ? issue.path[0] : undefined,
      });
    }

    const store = await getStore();
    const { token, user, verifyToken } = await store.signupUser(parsed.data);

    const quota = await getQuotaStatusForSubject(`user:${user.id}`);
    return res.status(201).json({
      token,
      user,
      quota,
      ...(verifyToken && !process.env.SMTP_HOST ? { devVerifyPath: `/verify-email?token=${verifyToken}` } : {}),
    });
  } catch (err) {
    if (err.status) {
      return res.status(err.status).json({ error: err.message, field: err.field });
    }
    console.error('Signup error:', err);
    return res.status(500).json({ error: 'Could not create account. Please try again.' });
  }
});

/**
 * POST /api/auth/login
 * Authenticates an email + password user and returns a session JWT + live quota.
 */
router.post('/login', async (req, res) => {
  try {
    const parsed = loginSchema.safeParse(req.body || {});
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      return res.status(400).json({
        error: issue?.message || 'Invalid login input.',
        field: typeof issue?.path?.[0] === 'string' ? issue.path[0] : undefined,
      });
    }

    const store = await getStore();
    const { token, user } = await store.loginUser(parsed.data);
    const quota = await getQuotaStatusForSubject(`user:${user.id}`);
    return res.json({ token, user, quota });
  } catch (err) {
    if (err.status) {
      return res.status(err.status).json({ error: err.message, field: err.field });
    }
    console.error('Login error:', err);
    return res.status(500).json({ error: 'Could not log in. Please try again.' });
  }
});

/**
 * POST /api/auth/google/sync
 * Called right after Google OAuth sign-in completes with a verified Supabase JWT.
 * Ensures the user's Google name & email exist in public.profiles and returns user + quota.
 */
router.post('/google/sync', requireAuth, async (req, res) => {
  try {
    const store = await getStore();
    if (typeof store.syncOAuthProfile === 'function') {
      await store.syncOAuthProfile({
        id: req.user.id,
        name: req.user.name,
        email: req.user.email,
      });
    }
    const quota = await getQuotaStatusForSubject(`user:${req.user.id}`);
    return res.json({
      user: {
        id: req.user.id,
        name: req.user.name,
        email: req.user.email,
        provider: req.user.provider || 'google',
      },
      quota,
    });
  } catch (err) {
    console.error('Google sync error:', err);
    return res.status(500).json({ error: 'Could not complete Google Sign-In profile sync.' });
  }
});

/**
 * POST /api/auth/google
 * Checks live whether Google OAuth is enabled in Supabase Auth.
 */
router.post('/google', async (_req, res) => {
  const url = (process.env.SUPABASE_URL || '').trim();
  const publishableKey = (process.env.SUPABASE_PUBLISHABLE_KEY || '').trim();
  const providers =
    url && publishableKey ? await fetchSupabaseOAuthStatus(url, publishableKey) : { google: false };
  const googleEnabled = providers.google;

  if (googleEnabled) {
    return res.json({
      googleEnabled: true,
      message: 'Google OAuth is enabled. Use Supabase OAuth redirect from the client.',
    });
  }

  return res.status(501).json({
    googleEnabled: false,
    message:
      'Google Sign-In is wired, but the Google provider is currently turned OFF in your Supabase project. Enable Google in Supabase Dashboard → Authentication → Providers → Google (with your Google Cloud OAuth Client ID & Secret).',
  });
});

/**
 * GET /api/auth/me
 * Returns the currently authenticated user and remaining daily quota.
 */
router.get('/me', requireAuth, async (req, res) => {
  try {
    const store = await getStore();
    const row = await store.getUserProfile(req.user.id, req.supabaseAuth);
    const user = row || {
      id: req.user.id,
      name: req.user.name,
      email: req.user.email,
      provider: req.user.provider || (req.supabaseAuth ? 'supabase' : 'local'),
    };

    const quota = await getQuotaStatusForSubject(`user:${user.id}`);
    return res.json({ user, quota });
  } catch (err) {
    console.error('Me error:', err);
    return res.status(500).json({ error: 'Could not load user profile.' });
  }
});

/**
 * POST /api/auth/verify-email
 */
router.post('/verify-email', (req, res) => {
  const token = String(req.body?.token || '').trim();
  if (!token) return res.status(400).json({ error: 'Verification token is required.' });
  const hash = crypto.createHash('sha256').update(token).digest('hex');
  const row = db.prepare('SELECT id FROM users WHERE verify_token_hash = ?').get(hash);
  if (!row) {
    return res.status(400).json({ error: 'Invalid or expired verification token.' });
  }
  db.prepare('UPDATE users SET email_verified = 1, verify_token_hash = NULL WHERE id = ?').run(row.id);
  return res.json({ verified: true });
});

/**
 * POST /api/auth/forgot-password
 */
router.post('/forgot-password', (req, res) => {
  const email = String(req.body?.email || '').trim().toLowerCase();
  if (!email) return res.status(400).json({ error: 'Email address is required.' });
  const row = db.prepare('SELECT id FROM users WHERE email = ?').get(email);
  let devResetPath = null;
  if (row) {
    const raw = crypto.randomBytes(24).toString('hex');
    const hash = crypto.createHash('sha256').update(raw).digest('hex');
    const expires = new Date(Date.now() + 30 * 60 * 1000).toISOString();
    db.prepare('UPDATE users SET reset_token_hash = ?, reset_expires_at = ? WHERE id = ?').run(hash, expires, row.id);
    if (!process.env.SMTP_HOST) {
      devResetPath = `/reset-password?token=${raw}`;
    }
  }
  return res.json({
    ok: true,
    message: 'If an account matches that email, a password reset link has been issued.',
    ...(devResetPath ? { devResetPath } : {}),
  });
});

/**
 * POST /api/auth/reset-password
 */
router.post('/reset-password', async (req, res) => {
  const token = String(req.body?.token || '').trim();
  const password = String(req.body?.password || '');
  if (!token || password.length < 8) {
    return res.status(400).json({ error: 'Valid reset token and a new password (8+ chars) are required.' });
  }
  const hash = crypto.createHash('sha256').update(token).digest('hex');
  const row = db.prepare('SELECT id, reset_expires_at FROM users WHERE reset_token_hash = ?').get(hash);
  if (!row || (row.reset_expires_at && new Date(row.reset_expires_at).getTime() < Date.now())) {
    return res.status(400).json({ error: 'Reset link is invalid or expired.' });
  }
  const newHash = await hashPasswordArgon2(password);
  db.prepare('UPDATE users SET password_hash = ?, reset_token_hash = NULL, reset_expires_at = NULL WHERE id = ?').run(newHash, row.id);
  return res.json({ reset: true });
});

/**
 * DELETE /api/auth/account
 * Permanently deletes the logged-in user's account and all associated data.
 */
router.delete('/account', requireAuth, (req, res) => {
  const numericId = Number(req.user.id);
  if (!Number.isInteger(numericId)) {
    return res.status(400).json({ error: 'Account deletion is only supported for local SQLite accounts.' });
  }
  db.prepare('DELETE FROM reports WHERE user_id = ?').run(numericId);
  db.prepare('DELETE FROM github_reports WHERE user_id = ?').run(numericId);
  db.prepare('DELETE FROM audit_logs WHERE user_id = ?').run(numericId);
  db.prepare('DELETE FROM users WHERE id = ?').run(numericId);
  return res.json({ deleted: true });
});

export default router;
