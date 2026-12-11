import express from 'express';
import cors from 'cors';
import authRoutes from './routes/auth.js';
import scanRoutes from './routes/scan.js';
import sitesRoutes from './routes/sites.js';
import { isSupabaseConfigured } from './supabase.js';

const app = express();

app.use(
  cors({
    origin: process.env.CORS_ORIGIN || true,
    credentials: true,
  })
);
app.use(express.json({ limit: '1mb' }));

app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    service: 'bugbuster-lab-api',
    version: '1.0.0',
    database: isSupabaseConfigured() ? 'supabase' : 'sqlite',
  });
});

app.use('/api/auth', authRoutes);
app.use('/api', scanRoutes);
app.use('/api/sites', sitesRoutes);

app.use((_req, res) => {
  res.status(404).json({ error: 'Endpoint not found.' });
});

app.use((err, _req, res, _next) => {
  console.error('Unhandled error:', err);
  res.status(500).json({ error: 'Internal server error.' });
});

export default app;
