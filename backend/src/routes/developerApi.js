import crypto from 'node:crypto';
import express from 'express';
import { z } from 'zod';
import db from '../db.js';
import { optionalAuth, requireAuth } from '../middleware/auth.js';
import { normalizeAndValidateDomain } from '../utils/domain.js';
import { parseAndValidateGitHubUsername } from '../utils/githubUsername.js';
import { runWebsiteScan } from '../checks/index.js';
import { runGitHubScan } from '../github/checks.js';
import { consumeCheckQuota, getQuotaStatus } from '../utils/quota.js';

const router = express.Router();

function hashApiKey(rawKey) {
  return crypto.createHash('sha256').update(String(rawKey)).digest('hex');
}

async function resolveApiKeyOrAuth(req, res, next) {
  const apiKey = (req.headers['x-api-key'] || '').trim();
  if (apiKey) {
    const hash = hashApiKey(apiKey);
    const row = db
      .prepare('SELECT id, user_id FROM api_keys WHERE key_hash = ?')
      .get(hash);
    if (!row) {
      return res.status(401).json({ error: 'Invalid or revoked API key.' });
    }
    db.prepare("UPDATE api_keys SET last_used_at = datetime('now') WHERE id = ?").run(row.id);
    req.user = { id: row.user_id, apiKeyId: row.id };
    return next();
  }
  return optionalAuth(req, res, next);
}

/**
 * GET /api/keys
 */
router.get('/keys', requireAuth, (req, res) => {
  const numericId = Number(req.user.id);
  if (!Number.isInteger(numericId)) return res.json({ keys: [] });
  const keys = db
    .prepare('SELECT id, name, key_prefix, last_used_at, created_at FROM api_keys WHERE user_id = ? ORDER BY created_at DESC')
    .all(numericId);
  return res.json({ keys });
});

/**
 * POST /api/keys
 */
router.post('/keys', requireAuth, (req, res) => {
  const name = String(req.body?.name || 'CI / CLI Key').trim().slice(0, 60) || 'CI / CLI Key';
  const numericId = Number(req.user.id);
  if (!Number.isInteger(numericId)) {
    return res.status(400).json({ error: 'Local user account required for API keys.' });
  }
  const rawKey = `bb_live_${crypto.randomBytes(20).toString('hex')}`;
  const keyHash = hashApiKey(rawKey);
  const keyPrefix = rawKey.slice(0, 14);

  const ins = db
    .prepare('INSERT INTO api_keys (user_id, name, key_hash, key_prefix) VALUES (?, ?, ?, ?)')
    .run(numericId, name, keyHash, keyPrefix);

  return res.status(201).json({
    id: ins.lastInsertRowid,
    name,
    keyPrefix,
    apiKey: rawKey,
    note: 'Store this key securely — it is only shown once.',
  });
});

/**
 * DELETE /api/keys/:id
 */
router.delete('/keys/:id', requireAuth, (req, res) => {
  const numericId = Number(req.user.id);
  const result = db
    .prepare('DELETE FROM api_keys WHERE id = ? AND user_id = ?')
    .run(Number(req.params.id), numericId);
  if (!result.changes) {
    return res.status(404).json({ error: 'API key not found.' });
  }
  return res.json({ deleted: true });
});

/**
 * POST /api/v1/scan/website
 * Developer REST API endpoint for CI/CD and CLI (`npx bugbuster scan https://...`).
 */
router.post('/v1/scan/website', resolveApiKeyOrAuth, async (req, res) => {
  const parsed = z.object({ url: z.string().optional(), domain: z.string().optional() }).safeParse(req.body || {});
  const target = parsed.success ? parsed.data.url || parsed.data.domain || '' : '';
  const check = normalizeAndValidateDomain(target);
  if (!check.valid) {
    return res.status(400).json({ error: check.error });
  }

  const quota = await getQuotaStatus(req);
  if (quota.remainingToday <= 0) {
    return res.status(429).json({ error: 'Daily check quota exceeded.', quota });
  }

  try {
    const result = await runWebsiteScan(check.domain);
    const updatedQuota = await consumeCheckQuota(req);
    return res.json({ ...result, quota: updatedQuota });
  } catch (err) {
    return res.status(422).json({ error: err?.message || 'Website scan failed.' });
  }
});

/**
 * POST /api/v1/scan/github
 * Developer REST API endpoint for GitHub Doctor audits.
 */
router.post('/v1/scan/github', resolveApiKeyOrAuth, async (req, res) => {
  const usernameRaw = String(req.body?.username || '').trim();
  const check = parseAndValidateGitHubUsername(usernameRaw);
  if (!check.valid) {
    return res.status(400).json({ error: check.error });
  }

  const quota = await getQuotaStatus(req);
  if (quota.remainingToday <= 0) {
    return res.status(429).json({ error: 'Daily check quota exceeded.', quota });
  }

  try {
    const result = await runGitHubScan(check.username, { scanLevel: 'quick' });
    const updatedQuota = await consumeCheckQuota(req);
    return res.json({ ...result, quota: updatedQuota });
  } catch (err) {
    return res.status(err?.status || 422).json({ error: err?.message || 'GitHub scan failed.' });
  }
});

/**
 * POST /api/scan/bulk
 * Scans up to 10 websites from CSV or URL list.
 */
router.post('/scan/bulk', optionalAuth, async (req, res) => {
  const schema = z.object({
    domains: z.array(z.string().trim().min(1).max(255)).min(1).max(10),
  });
  const parsed = schema.safeParse(req.body || {});
  if (!parsed.success) {
    return res.status(400).json({ error: 'Provide between 1 and 10 domains or URLs to bulk scan.' });
  }

  const validDomains = [];
  const invalidEntries = [];
  for (const raw of parsed.data.domains) {
    const c = normalizeAndValidateDomain(raw);
    if (c.valid && !validDomains.includes(c.domain)) validDomains.push(c.domain);
    else if (!c.valid) invalidEntries.push({ input: raw, error: c.error });
  }

  if (!validDomains.length) {
    return res.status(400).json({ error: 'No valid public domains found in list.', invalidEntries });
  }

  const quota = await getQuotaStatus(req);
  if (quota.remainingToday <= 0) {
    return res.status(429).json({ error: 'Daily check quota exceeded.', code: 'QUOTA_EXCEEDED', quota });
  }

  const settled = await Promise.allSettled(validDomains.map((d) => runWebsiteScan(d)));
  const results = settled.map((item, idx) =>
    item.status === 'fulfilled'
      ? {
          domain: item.value.domain,
          status: 'ok',
          overallScore: item.value.overallScore,
          categoryScores: item.value.categoryScores,
          issuesCount: item.value.issues.filter((i) => i.status !== 'pass').length,
          plainSummary: item.value.plainSummary,
        }
      : {
          domain: validDomains[idx],
          status: 'error',
          error: item.reason?.message || 'Failed to scan',
        }
  );

  const updatedQuota = await consumeCheckQuota(req);
  return res.json({ results, invalidEntries, quota: updatedQuota });
});

export default router;
