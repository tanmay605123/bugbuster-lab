import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { rateLimit } from 'express-rate-limit';
import authRoutes from './routes/auth.js';
import githubOAuthRoutes from './routes/githubOAuth.js';
import developerApiRoutes from './routes/developerApi.js';
import monitorsRoutes from './routes/monitors.js';
import appVersionRoutes from './routes/appVersion.js';
import scanRoutes from './routes/scan.js';
import sitesRoutes from './routes/sites.js';
import geminiRoutes from './routes/gemini.js';
import chatRoutes from './routes/chat.js';
import githubRoutes from './routes/github.js';
import badgeRoutes from './routes/badges.js';
import leaderboardsRoutes from './routes/leaderboards.js';
import { ensureSeedData } from './github/seedData.js';
import { isSupabaseConfigured } from './supabase.js';
import { isSupabaseReady } from './store/index.js';

ensureSeedData();

const app = express();
app.set('trust proxy', 1);
app.disable('x-powered-by');

const ALLOWED_ORIGINS = new Set([
  'https://bugbuster-lab.vercel.app',
  'http://localhost:5173',
  'http://127.0.0.1:5173',
  'capacitor://localhost',
  'ionic://localhost',
  'http://localhost',
  'https://localhost',
  ...(process.env.CORS_ORIGIN
    ? process.env.CORS_ORIGIN.split(',').map((s) => s.trim()).filter(Boolean)
    : []),
]);

const VERCEL_PREVIEW_RE = /^https:\/\/bugbuster-[a-z0-9-]+-tanmaychawda40-9912\.vercel\.app$/;

app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'"],
        objectSrc: ["'none'"],
        frameAncestors: ["'none'"],
      },
    },
    hsts: { maxAge: 63072000, includeSubDomains: true, preload: true },
    frameguard: { action: 'deny' },
    referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
    crossOriginResourcePolicy: { policy: 'same-origin' },
  })
);

app.use(
  cors({
    origin(origin, callback) {
      if (!origin || ALLOWED_ORIGINS.has(origin) || VERCEL_PREVIEW_RE.test(origin)) {
        return callback(null, true);
      }
      return callback(new Error('Origin not allowed by CORS policy.'));
    },
    credentials: true,
    methods: ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Client-Id', 'X-CSRF-Token', 'X-API-Key', 'X-App-Version'],
  })
);

app.use(express.json({ limit: '256kb' }));

// Minimal safe access logging (never logs bodies, headers, tokens, or secrets)
app.use((req, res, next) => {
  const start = Date.now();
  res.on('finish', () => {
    if (process.env.NODE_ENV !== 'test') {
      console.log(`${req.method} ${req.path} ${res.statusCode} ${Date.now() - start}ms`);
    }
  });
  next();
});

const generalLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 150,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many requests. Please slow down and try again shortly.' },
});

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 25,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many authentication attempts. Please wait a few minutes and try again.' },
});

const scanLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 45,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many scan requests from this IP. Please try again in a few minutes.' },
});

// CSRF defense-in-depth: reject cross-site state-changing browser requests from untrusted origins
app.use('/api', (req, res, next) => {
  if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) {
    const origin = req.headers.origin;
    if (origin && !ALLOWED_ORIGINS.has(origin) && !VERCEL_PREVIEW_RE.test(origin)) {
      return res.status(403).json({ error: 'Cross-site state-changing request blocked.' });
    }
  }
  return next();
});

app.use('/api', generalLimiter);

app.get('/api/health', async (_req, res) => {
  const supabaseReady = await isSupabaseReady();
  res.json({
    ok: true,
    service: 'bugbuster-lab-api',
    version: '1.0.0',
    database: supabaseReady
      ? 'supabase'
      : isSupabaseConfigured()
        ? 'sqlite (awaiting supabase tables)'
        : 'sqlite',
  });
});

app.use('/api/auth/login', authLimiter);
app.use('/api/auth/signup', authLimiter);
app.use('/api/auth/github', githubOAuthRoutes);
app.use('/api/auth', authRoutes);

app.use('/api/scan', scanLimiter);
app.use('/api/compare', scanLimiter);
app.use('/api', scanRoutes);

app.use('/api/github/scan', scanLimiter);
app.use('/api/github/compare', scanLimiter);
app.use('/api/github', githubRoutes);
app.use('/api/badge', badgeRoutes);
app.use('/badge', badgeRoutes);
app.use('/api/leaderboards', leaderboardsRoutes);

app.use('/api/v1', scanLimiter);
app.use('/api/scan/bulk', scanLimiter);
app.use('/api', developerApiRoutes);
app.use('/api', monitorsRoutes);
app.use('/api/app', appVersionRoutes);

app.use('/api/sites', sitesRoutes);
app.use('/api/frontend-code', scanLimiter, geminiRoutes);
app.use('/api/chat', chatRoutes);

app.use((_req, res) => {
  res.status(404).json({ error: 'Endpoint not found.' });
});

app.use((err, _req, res, _next) => {
  if (err?.type === 'entity.too.large') {
    return res.status(413).json({ error: 'Request payload is too large.' });
  }
  if (err?.message === 'Origin not allowed by CORS policy.') {
    return res.status(403).json({ error: 'Cross-origin request blocked.' });
  }
  console.error('Unhandled error:', err?.message || 'Unknown error');
  return res.status(500).json({ error: 'Internal server error.' });
});

export default app;
