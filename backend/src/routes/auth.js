import express from 'express';
import { z } from 'zod';
import { requireAuth } from '../middleware/auth.js';
import { getStore, isSupabaseReady } from '../store/index.js';
import { getQuotaStatusForSubject } from '../utils/quota.js';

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

async function fetchSupabaseGoogleStatus(url, publishableKey) {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3000);
    const res = await fetch(`${url}/auth/v1/settings`, {
      headers: { apikey: publishableKey },
      signal: controller.signal,
    });
    clearTimeout(timer);
    if (!res.ok) return false;
    const data = await res.json();
    return Boolean(data?.external?.google);
  } catch {
    return false;
  }
}

/**
 * GET /api/auth/config
 * Returns public Supabase OAuth client config (URL, publishable key, and whether Google
 * provider is enabled in Supabase Auth settings). Never exposes secret keys.
 */
router.get('/config', async (_req, res) => {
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
      });
    }

    const googleEnabled = await fetchSupabaseGoogleStatus(url, publishableKey);
    return res.json({
      supabaseEnabled: true,
      url,
      publishableKey,
      googleEnabled,
    });
  } catch (err) {
    console.error('Auth config error:', err);
    return res.json({ supabaseEnabled: false, googleEnabled: false });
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
    const { token, user } = await store.signupUser(parsed.data);

    const quota = await getQuotaStatusForSubject(`user:${user.id}`);
    return res.status(201).json({ token, user, quota });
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
  const googleEnabled =
    url && publishableKey ? await fetchSupabaseGoogleStatus(url, publishableKey) : false;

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

export default router;
