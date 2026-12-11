import express from 'express';
import { requireAuth } from '../middleware/auth.js';
import { getStore } from '../store/index.js';
import { getQuotaStatusForSubject } from '../utils/quota.js';

const router = express.Router();
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * POST /api/auth/signup
 * Creates a new user account (in Supabase Auth + profiles when configured, or SQLite)
 * and returns a session JWT + initial 3-checks/day quota.
 */
router.post('/signup', async (req, res) => {
  try {
    const { name, email, password } = req.body || {};
    const cleanName = typeof name === 'string' ? name.trim() : '';
    const cleanEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';

    if (cleanName.length < 2) {
      return res.status(400).json({ error: 'Full name must be at least 2 characters.', field: 'name' });
    }
    if (!EMAIL_REGEX.test(cleanEmail)) {
      return res.status(400).json({ error: 'Please enter a valid email address.', field: 'email' });
    }
    if (typeof password !== 'string' || password.length < 8) {
      return res.status(400).json({ error: 'Password must be at least 8 characters.', field: 'password' });
    }

    const store = await getStore();
    const { token, user } = await store.signupUser({
      name: cleanName,
      email: cleanEmail,
      password,
    });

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
    const { email, password } = req.body || {};
    const cleanEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';

    if (!EMAIL_REGEX.test(cleanEmail)) {
      return res.status(400).json({ error: 'Please enter a valid email address.', field: 'email' });
    }
    if (typeof password !== 'string' || !password) {
      return res.status(400).json({ error: 'Please enter your password.', field: 'password' });
    }

    const store = await getStore();
    const { token, user } = await store.loginUser({ email: cleanEmail, password });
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
 * POST /api/auth/google
 * Placeholder endpoint for Google Sign-In.
 */
router.post('/google', (_req, res) => {
  return res.status(501).json({
    placeholder: true,
    message:
      'Google Sign-In is wired as a placeholder in Version 1. Enable Google OAuth provider in Supabase Auth or sign in with email and password.',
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
      provider: req.supabaseAuth ? 'supabase' : 'local',
    };

    const quota = await getQuotaStatusForSubject(`user:${user.id}`);
    return res.json({ user, quota });
  } catch (err) {
    console.error('Me error:', err);
    return res.status(500).json({ error: 'Could not load user profile.' });
  }
});

export default router;
