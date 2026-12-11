import jwt from 'jsonwebtoken';

const JWT_SECRET = process.env.JWT_SECRET || 'bugbuster-lab-dev-secret-change-in-prod';

/**
 * Signs a JWT session token for the given user record.
 */
export function signToken(user) {
  return jwt.sign(
    {
      sub: user.id,
      email: user.email,
      name: user.name,
    },
    JWT_SECRET,
    { expiresIn: '7d' }
  );
}

/**
 * Express middleware that requires a valid Bearer JWT in the Authorization header.
 */
export function requireAuth(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7).trim() : null;

  if (!token) {
    return res.status(401).json({ error: 'Authentication required. Please sign in.' });
  }

  try {
    const payload = jwt.verify(token, JWT_SECRET);
    req.user = {
      id: payload.sub,
      email: payload.email,
      name: payload.name,
    };
    return next();
  } catch {
    return res.status(401).json({ error: 'Your session has expired. Please sign in again.' });
  }
}

/**
 * Express middleware that attaches `req.user` if a valid Bearer JWT is present,
 * without blocking anonymous requests.
 */
export function optionalAuth(req, _res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7).trim() : null;

  if (token) {
    try {
      const payload = jwt.verify(token, JWT_SECRET);
      req.user = {
        id: payload.sub,
        email: payload.email,
        name: payload.name,
      };
    } catch {
      // Ignore invalid optional token and proceed as anonymous
    }
  }
  return next();
}
