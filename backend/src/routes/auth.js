import express from 'express';
import bcrypt from 'bcrypt';
import db from '../db.js';
import { requireAuth, signToken } from '../middleware/auth.js';

const router = express.Router();
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * POST /api/auth/signup
 * Creates a new local user account with bcrypt-hashed password and returns a JWT session.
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

    const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(cleanEmail);
    if (existing) {
      return res.status(409).json({ error: 'An account with this email already exists.', field: 'email' });
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const result = db
      .prepare('INSERT INTO users (name, email, password_hash, provider) VALUES (?, ?, ?, ?)')
      .run(cleanName, cleanEmail, passwordHash, 'local');

    const user = {
      id: result.lastInsertRowid,
      name: cleanName,
      email: cleanEmail,
      provider: 'local',
    };

    // Seed two helpful sample saved sites for newly created accounts so My Sites feels alive immediately
    const insertSite = db.prepare(
      'INSERT OR IGNORE INTO saved_sites (user_id, domain, latest_score, uptime_status, score_history) VALUES (?, ?, ?, ?, ?)'
    );
    insertSite.run(user.id, 'wikipedia.org', 82, 'up', JSON.stringify([76, 79, 80, 82]));
    insertSite.run(user.id, 'github.com', 88, 'up', JSON.stringify([84, 85, 87, 88]));

    const token = signToken(user);
    return res.status(201).json({ token, user });
  } catch (err) {
    console.error('Signup error:', err);
    return res.status(500).json({ error: 'Could not create account. Please try again.' });
  }
});

/**
 * POST /api/auth/login
 * Authenticates an email + password user and returns a JWT session.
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

    const row = db
      .prepare('SELECT id, name, email, password_hash, provider FROM users WHERE email = ?')
      .get(cleanEmail);

    if (!row || !row.password_hash) {
      return res.status(401).json({ error: 'Incorrect email or password.' });
    }

    const valid = await bcrypt.compare(password, row.password_hash);
    if (!valid) {
      return res.status(401).json({ error: 'Incorrect email or password.' });
    }

    const user = {
      id: row.id,
      name: row.name,
      email: row.email,
      provider: row.provider,
    };

    const token = signToken(user);
    return res.json({ token, user });
  } catch (err) {
    console.error('Login error:', err);
    return res.status(500).json({ error: 'Could not log in. Please try again.' });
  }
});

/**
 * POST /api/auth/google
 * Placeholder endpoint for Google Sign-In (OAuth 2.0 to be configured with Google Client ID).
 */
router.post('/google', (_req, res) => {
  return res.status(501).json({
    placeholder: true,
    message:
      'Google Sign-In is wired as a placeholder in Version 1. Add GOOGLE_CLIENT_ID and OAuth callback verification to enable it, or sign in with email and password.',
  });
});

/**
 * GET /api/auth/me
 * Returns the currently authenticated user.
 */
router.get('/me', requireAuth, (req, res) => {
  const row = db
    .prepare('SELECT id, name, email, provider, created_at FROM users WHERE id = ?')
    .get(req.user.id);

  if (!row) {
    return res.status(404).json({ error: 'User not found.' });
  }

  return res.json({ user: row });
});

export default router;
