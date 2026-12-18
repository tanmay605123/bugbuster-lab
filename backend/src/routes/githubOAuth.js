import crypto from 'node:crypto';
import express from 'express';
import db from '../db.js';
import { optionalAuth, requireAuth, signToken } from '../middleware/auth.js';
import { decryptSecret, encryptSecret } from '../utils/tokenCrypto.js';

const router = express.Router();
const OAUTH_COOKIE_NAME = 'bb_gh_oauth';

function parseCookies(cookieHeader = '') {
  const out = {};
  for (const part of String(cookieHeader || '').split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const k = part.slice(0, idx).trim();
    const v = part.slice(idx + 1).trim();
    if (k) out[k] = decodeURIComponent(v);
  }
  return out;
}

function getOAuthCredentials() {
  const clientId = (process.env.GITHUB_OAUTH_CLIENT_ID || '').trim();
  const clientSecret = (process.env.GITHUB_OAUTH_CLIENT_SECRET || '').trim();
  if (
    !clientId ||
    !clientSecret ||
    clientId.includes('replace_with') ||
    clientSecret.includes('replace_with')
  ) {
    return null;
  }
  return { clientId, clientSecret };
}

function getAppBaseUrl(req) {
  if (process.env.APP_BASE_URL) {
    return process.env.APP_BASE_URL.replace(/\/$/, '');
  }
  if (process.env.VERCEL_ENV === 'production' && process.env.VERCEL_PROJECT_PRODUCTION_URL) {
    return `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL.replace(/\/$/, '')}`;
  }
  const proto = req.headers['x-forwarded-proto'] || req.protocol || 'https';
  const host = req.headers['x-forwarded-host'] || req.get('host') || 'localhost:5173';
  return `${proto}://${host}`;
}

function base64UrlSha256(verifier) {
  return crypto.createHash('sha256').update(verifier).digest('base64url');
}

function logAudit(userId, action, target, details = '') {
  try {
    db.prepare('INSERT INTO audit_logs (user_id, action, target, details) VALUES (?, ?, ?, ?)').run(
      userId || null,
      action,
      target,
      details
    );
  } catch {
    // Non-fatal audit log write
  }
}

/**
 * GET /api/auth/github/status
 * Reports whether GitHub OAuth is configured on the server and connected for the current user.
 */
router.get('/status', optionalAuth, (req, res) => {
  const creds = getOAuthCredentials();
  let connected = false;
  let githubLogin = null;
  let scopes = '';

  const numericUserId = req.user?.id && /^\d+$/.test(String(req.user.id)) ? Number(req.user.id) : null;
  if (numericUserId) {
    const row = db
      .prepare('SELECT github_login, scopes FROM github_oauth_tokens WHERE user_id = ?')
      .get(numericUserId);
    if (row) {
      connected = true;
      githubLogin = row.github_login;
      scopes = row.scopes;
    }
  }

  return res.json({
    oauthConfigured: Boolean(creds),
    connected,
    githubLogin,
    scopes,
  });
});

/**
 * GET /api/auth/github/start
 * Starts GitHub OAuth 2.0 flow with state + PKCE (S256) and minimal scopes.
 */
router.get('/start', optionalAuth, (req, res) => {
  const creds = getOAuthCredentials();
  if (!creds) {
    return res.status(501).json({
      error:
        'GitHub OAuth is not configured yet. Add GITHUB_OAUTH_CLIENT_ID and GITHUB_OAUTH_CLIENT_SECRET in backend/.env or Vercel environment variables.',
    });
  }

  const purpose = req.query.purpose === 'login' ? 'login' : 'deep';
  const defaultNext = purpose === 'login' ? '/my-sites' : '/github/connect';
  const nextPath =
    typeof req.query.next === 'string' && req.query.next.startsWith('/')
      ? req.query.next
      : defaultNext;

  const state = crypto.randomBytes(24).toString('hex');
  const codeVerifier = crypto.randomBytes(32).toString('base64url');
  const codeChallenge = base64UrlSha256(codeVerifier);
  const numericUserId = req.user?.id && /^\d+$/.test(String(req.user.id)) ? Number(req.user.id) : null;

  const expiresAt = Date.now() + 10 * 60 * 1000;
  db.prepare(
    'INSERT INTO oauth_states (state, code_verifier, user_id, redirect_path, expires_at) VALUES (?, ?, ?, ?, ?)'
  ).run(state, codeVerifier, numericUserId, `${purpose}|${nextPath}`, expiresAt);

  // Encrypted httpOnly cookie fallback so PKCE state survives Vercel serverless cold-starts/hops
  const encryptedStateCookie = encryptSecret(
    JSON.stringify({
      state,
      codeVerifier,
      userId: numericUserId,
      redirectPath: `${purpose}|${nextPath}`,
      expiresAt,
    })
  );
  res.cookie(OAUTH_COOKIE_NAME, encryptedStateCookie, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production' || Boolean(process.env.VERCEL),
    path: '/api/auth/github',
    maxAge: 10 * 60 * 1000,
  });

  const scope = purpose === 'login' ? 'read:user user:email' : 'read:user user:email repo';
  const baseUrl = getAppBaseUrl(req);
  const callbackUrl = `${baseUrl}/api/auth/github/callback`;

  const authUrl = new URL('https://github.com/login/oauth/authorize');
  authUrl.searchParams.set('client_id', creds.clientId);
  authUrl.searchParams.set('redirect_uri', callbackUrl);
  authUrl.searchParams.set('scope', scope);
  authUrl.searchParams.set('state', state);
  authUrl.searchParams.set('code_challenge', codeChallenge);
  authUrl.searchParams.set('code_challenge_method', 'S256');

  if (req.query.format === 'json') {
    return res.json({ url: authUrl.toString() });
  }
  return res.redirect(authUrl.toString());
});

/**
 * GET /api/auth/github/callback
 * Verifies state, exchanges code + PKCE verifier, stores encrypted OAuth token, and signs user in.
 */
router.get('/callback', async (req, res) => {
  const creds = getOAuthCredentials();
  if (!creds) {
    return res.redirect('/login?error=github_not_configured');
  }

  const { code, state } = req.query;
  if (!code || !state || typeof code !== 'string' || typeof state !== 'string') {
    return res.redirect('/login?error=github_oauth_cancelled');
  }

  let stateRow = db.prepare('SELECT * FROM oauth_states WHERE state = ?').get(state);
  if (stateRow) {
    db.prepare('DELETE FROM oauth_states WHERE state = ?').run(state);
  } else {
    const cookies = parseCookies(req.headers.cookie);
    const rawCookie = cookies[OAUTH_COOKIE_NAME];
    if (rawCookie) {
      try {
        const parsedCookie = JSON.parse(decryptSecret(rawCookie) || '{}');
        if (parsedCookie.state && parsedCookie.state === state && parsedCookie.codeVerifier) {
          stateRow = {
            state: parsedCookie.state,
            code_verifier: parsedCookie.codeVerifier,
            user_id: parsedCookie.userId || null,
            redirect_path: parsedCookie.redirectPath || 'login|/my-sites',
            expires_at: parsedCookie.expiresAt || 0,
          };
        }
      } catch {
        // Ignore tampered cookie
      }
    }
  }
  res.clearCookie(OAUTH_COOKIE_NAME, { path: '/api/auth/github' });
  if (!stateRow || stateRow.expires_at < Date.now()) {
    return res.redirect('/login?error=github_state_expired');
  }

  try {
    const baseUrl = getAppBaseUrl(req);
    const callbackUrl = `${baseUrl}/api/auth/github/callback`;
    const tokenRes = await fetch('https://github.com/login/oauth/access_token', {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        client_id: creds.clientId,
        client_secret: creds.clientSecret,
        code,
        redirect_uri: callbackUrl,
        code_verifier: stateRow.code_verifier,
      }),
    });
    const tokenData = await tokenRes.json();
    const accessToken = tokenData.access_token;
    if (!accessToken) {
      return res.redirect('/login?error=github_token_failed');
    }

    const ghHeaders = {
      Authorization: `Bearer ${accessToken}`,
      Accept: 'application/vnd.github+json',
      'User-Agent': 'BugBusterLab-OAuth/1.0',
    };
    const [ghUserRes, ghEmailsRes] = await Promise.all([
      fetch('https://api.github.com/user', { headers: ghHeaders }),
      fetch('https://api.github.com/user/emails', { headers: ghHeaders }).catch(() => null),
    ]);

    if (!ghUserRes.ok) {
      return res.redirect('/login?error=github_profile_failed');
    }
    const ghUser = await ghUserRes.json();
    let email = ghUser.email;
    if (!email && ghEmailsRes?.ok) {
      const emails = await ghEmailsRes.json();
      const primary = Array.isArray(emails) ? emails.find((e) => e.primary && e.verified) || emails[0] : null;
      email = primary?.email || null;
    }
    if (!email) {
      email = `${ghUser.login}@users.noreply.github.com`;
    }

    let userId = stateRow.user_id;
    let userObj = null;

    if (userId) {
      userObj = db.prepare('SELECT id, name, email, provider FROM users WHERE id = ?').get(userId);
    }

    if (!userObj) {
      const existingByEmail = db
        .prepare('SELECT id, name, email, provider FROM users WHERE email = ?')
        .get(email.toLowerCase());
      if (existingByEmail) {
        userObj = existingByEmail;
        db.prepare('UPDATE users SET github_login = ?, email_verified = 1 WHERE id = ?').run(
          ghUser.login,
          userObj.id
        );
      } else {
        const ins = db
          .prepare(
            `INSERT INTO users (name, email, password_hash, provider, email_verified, github_login)
             VALUES (?, ?, NULL, 'github', 1, ?)`
          )
          .run(ghUser.name || ghUser.login, email.toLowerCase(), ghUser.login);
        userObj = {
          id: ins.lastInsertRowid,
          name: ghUser.name || ghUser.login,
          email: email.toLowerCase(),
          provider: 'github',
        };
      }
      userId = userObj.id;
    } else {
      db.prepare('UPDATE users SET github_login = ? WHERE id = ?').run(ghUser.login, userId);
    }

    const encrypted = encryptSecret(accessToken);
    db.prepare(
      `INSERT INTO github_oauth_tokens (user_id, github_user_id, github_login, encrypted_token, scopes, updated_at)
       VALUES (?, ?, ?, ?, ?, datetime('now'))
       ON CONFLICT(user_id) DO UPDATE SET
         github_user_id = excluded.github_user_id,
         github_login = excluded.github_login,
         encrypted_token = excluded.encrypted_token,
         scopes = excluded.scopes,
         updated_at = datetime('now')`
    ).run(userId, String(ghUser.id), ghUser.login, encrypted, tokenData.scope || '');

    logAudit(userId, 'GITHUB_OAUTH_CONNECTED', ghUser.login, `Scopes: ${tokenData.scope || 'default'}`);

    userObj = { ...userObj, provider: 'github', githubLogin: ghUser.login };
    const sessionToken = signToken(userObj);
    const rawTarget = stateRow.redirect_path || 'deep|/github/connect';
    const [purpose, parsedNext] = rawTarget.includes('|')
      ? rawTarget.split('|', 2)
      : ['deep', rawTarget];
    const redirectTarget = parsedNext && parsedNext.startsWith('/') ? parsedNext : '/my-sites';

    if (purpose === 'login') {
      return res.redirect(
        `/auth/callback?provider=github&next=${encodeURIComponent(redirectTarget)}#token=${encodeURIComponent(sessionToken)}`
      );
    }
    return res.redirect(
      `/github/connect?connected=1&next=${encodeURIComponent(redirectTarget)}#token=${encodeURIComponent(sessionToken)}`
    );
  } catch (err) {
    console.error('GitHub OAuth callback error:', err?.message);
    return res.redirect('/login?error=github_callback_error');
  }
});

/**
 * POST /api/auth/github/revoke
 * Revokes stored GitHub OAuth token and deletes user's GitHub scan data if requested.
 */
router.post('/revoke', requireAuth, async (req, res) => {
  const numericUserId = req.user?.id && /^\d+$/.test(String(req.user.id)) ? Number(req.user.id) : null;
  if (!numericUserId) {
    return res.status(400).json({ error: 'Local user record not found.' });
  }

  const row = db
    .prepare('SELECT github_login FROM github_oauth_tokens WHERE user_id = ?')
    .get(numericUserId);

  db.prepare('DELETE FROM github_oauth_tokens WHERE user_id = ?').run(numericUserId);
  db.prepare('UPDATE users SET github_login = NULL WHERE id = ?').run(numericUserId);

  if (req.body?.deleteData) {
    db.prepare('DELETE FROM github_reports WHERE user_id = ?').run(numericUserId);
    db.prepare('DELETE FROM saved_github_profiles WHERE user_id = ?').run(numericUserId);
  }

  logAudit(
    numericUserId,
    'GITHUB_OAUTH_REVOKED',
    row?.github_login || 'account',
    req.body?.deleteData ? 'Token revoked and GitHub reports deleted' : 'Token revoked'
  );

  return res.json({
    revoked: true,
    deletedData: Boolean(req.body?.deleteData),
  });
});

export default router;
