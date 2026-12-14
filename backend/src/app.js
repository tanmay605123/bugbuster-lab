import express from 'express';
import cors from 'cors';
import authRoutes from './routes/auth.js';
import scanRoutes from './routes/scan.js';
import sitesRoutes from './routes/sites.js';
import geminiRoutes from './routes/gemini.js';
import { isSupabaseConfigured } from './supabase.js';
import { isSupabaseReady } from './store/index.js';

const app = express();

app.use(
  cors({
    origin: process.env.CORS_ORIGIN || true,
    credentials: true,
  })
);
app.use(express.json({ limit: '1mb' }));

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

app.use('/api/auth', authRoutes);
app.use('/api', scanRoutes);
app.use('/api/sites', sitesRoutes);
app.use('/api/frontend-code', geminiRoutes);

app.use((_req, res) => {
  res.status(404).json({ error: 'Endpoint not found.' });
});

app.use((err, _req, res, _next) => {
  console.error('Unhandled error:', err);
  res.status(500).json({ error: 'Internal server error.' });
});

export default app;
