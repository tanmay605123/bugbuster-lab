import jwt from 'jsonwebtoken';
import { verifySupabaseBearer } from '../supabase.js';
import { isSupabaseReady } from '../store/index.js';

const JWT_SECRET = process.env.JWT_SECRET || 'bugbuster-lab-dev-secret-change-in-prod';

/**
 * Signs a local JWT session token when running in local SQLite mode.
 */
export function signToken(user) {
  return jwt.sign(
    {
      sub: user.id,
      email: user.email,
      name: user.name,
      provider: user.provider || 'local',
      ...(user.githubLogin ? { githubLogin: user.githubLogin } : {}),
    },
    JWT_SECRET,
    { expiresIn: '2h' }
  );
}

async function resolveBearerUser(token) {
  if (await isSupabaseReady()) {
    try {
      const { data: authResult, error } = await verifySupabaseBearer(token);
      if (!error && authResult?.userClaims?.id) {
        const claims = authResult.userClaims;
        const rawMeta = authResult.jwtClaims?.user_metadata || {};
        const appMeta = authResult.jwtClaims?.app_metadata || {};
        return {
          user: {
            id: claims.id,
            email: claims.email || '',
            name:
              rawMeta.full_name ||
              rawMeta.name ||
              (claims.email ? claims.email.split('@')[0] : 'User'),
            provider: appMeta.provider || 'supabase',
          },
          authCtx: authResult,
        };
      }
    } catch {
      // Fall through to verify locally-issued JWT (e.g., direct GitHub OAuth session token)
    }
  }

  const payload = jwt.verify(token, JWT_SECRET);
  return {
    user: {
      id: payload.sub,
      email: payload.email,
      name: payload.name,
      provider: payload.provider || 'local',
      githubLogin: payload.githubLogin || null,
    },
    authCtx: null,
  };
}

/**
 * Express middleware that requires a valid Bearer JWT (verified via @supabase/server
 * JWKS when Supabase is configured, or local JWT otherwise).
 */
export async function requireAuth(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7).trim() : null;

  if (!token) {
    return res.status(401).json({ error: 'Authentication required. Please sign in.' });
  }

  try {
    const resolved = await resolveBearerUser(token);
    if (!resolved) {
      return res.status(401).json({ error: 'Your session has expired. Please sign in again.' });
    }
    req.user = resolved.user;
    req.supabaseAuth = resolved.authCtx;
    return next();
  } catch {
    return res.status(401).json({ error: 'Your session has expired. Please sign in again.' });
  }
}

/**
 * Express middleware that attaches `req.user` (and `req.supabaseAuth`) if a valid
 * Bearer JWT is present, without blocking anonymous requests.
 */
export async function optionalAuth(req, _res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7).trim() : null;

  if (token) {
    try {
      const resolved = await resolveBearerUser(token);
      if (resolved) {
        req.user = resolved.user;
        req.supabaseAuth = resolved.authCtx;
      }
    } catch {
      // Ignore invalid optional token and proceed as anonymous
    }
  }
  return next();
}
