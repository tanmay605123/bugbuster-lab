import crypto from 'node:crypto';
import express from 'express';
import db from '../db.js';
import { requireAuth } from '../middleware/auth.js';
import { normalizeAndValidateDomain } from '../utils/domain.js';
import { runWebsiteScan } from '../checks/index.js';

const router = express.Router();

/**
 * GET /api/sites
 * Returns the logged-in user's saved sites and recent saved reports.
 */
router.get('/', requireAuth, (req, res) => {
  const sitesRows = db
    .prepare(
      'SELECT id, domain, latest_score, uptime_status, score_history, last_tested_at FROM saved_sites WHERE user_id = ? ORDER BY last_tested_at DESC'
    )
    .all(req.user.id);

  const reportsRows = db
    .prepare(
      'SELECT id, share_token, domain, overall_score, category_scores, is_sample, created_at FROM reports WHERE user_id = ? ORDER BY created_at DESC LIMIT 20'
    )
    .all(req.user.id);

  const sites = sitesRows.map((row) => ({
    id: row.id,
    domain: row.domain,
    latestScore: row.latest_score,
    uptimeStatus: row.uptime_status,
    scoreHistory: JSON.parse(row.score_history || '[]'),
    lastTestedAt: row.last_tested_at,
  }));

  const reports = reportsRows.map((row) => ({
    reportId: row.id,
    shareToken: row.share_token,
    domain: row.domain,
    overallScore: row.overall_score,
    categoryScores: JSON.parse(row.category_scores),
    isSample: Boolean(row.is_sample),
    createdAt: row.created_at,
  }));

  return res.json({ sites, reports });
});

/**
 * POST /api/sites
 * Saves a domain to the logged-in user's monitored sites list using a live scan.
 */
router.post('/', requireAuth, async (req, res) => {
  const check = normalizeAndValidateDomain(req.body?.domain);
  if (!check.valid) {
    return res.status(400).json({ error: check.error });
  }

  let scanResult;
  try {
    scanResult = await runWebsiteScan(check.domain);
  } catch (scanErr) {
    return res.status(422).json({
      error: scanErr?.message || `Could not reach ${check.domain}.`,
    });
  }

  const uptimeStatus = scanResult.httpStatus >= 500 ? 'down' : 'up';
  const shareToken = crypto.randomBytes(8).toString('hex');

  db.prepare(
    `INSERT INTO reports (user_id, share_token, domain, overall_score, category_scores, issues, metrics, is_sample)
     VALUES (?, ?, ?, ?, ?, ?, ?, 0)`
  ).run(
    req.user.id,
    shareToken,
    scanResult.domain,
    scanResult.overallScore,
    JSON.stringify(scanResult.categoryScores),
    JSON.stringify(scanResult.issues),
    JSON.stringify(scanResult.metrics)
  );

  const existing = db
    .prepare('SELECT id, score_history FROM saved_sites WHERE user_id = ? AND domain = ?')
    .get(req.user.id, check.domain);

  if (existing) {
    const history = JSON.parse(existing.score_history || '[]');
    const updatedHistory = [...history, scanResult.overallScore].slice(-8);
    db.prepare(
      `UPDATE saved_sites SET latest_score = ?, uptime_status = ?, score_history = ?, last_tested_at = datetime('now') WHERE id = ?`
    ).run(scanResult.overallScore, uptimeStatus, JSON.stringify(updatedHistory), existing.id);

    return res.json({
      id: existing.id,
      domain: check.domain,
      latestScore: scanResult.overallScore,
      uptimeStatus,
      scoreHistory: updatedHistory,
    });
  }

  const history = [scanResult.overallScore];
  const insert = db
    .prepare(
      `INSERT INTO saved_sites (user_id, domain, latest_score, uptime_status, score_history)
       VALUES (?, ?, ?, ?, ?)`
    )
    .run(req.user.id, check.domain, scanResult.overallScore, uptimeStatus, JSON.stringify(history));

  return res.status(201).json({
    id: insert.lastInsertRowid,
    domain: check.domain,
    latestScore: scanResult.overallScore,
    uptimeStatus,
    scoreHistory: history,
  });
});

/**
 * POST /api/sites/:id/retest
 * Runs a fresh live scan for a saved site, stores a new report, and updates site score history.
 */
router.post('/:id/retest', requireAuth, async (req, res) => {
  const site = db
    .prepare('SELECT * FROM saved_sites WHERE id = ? AND user_id = ?')
    .get(Number(req.params.id), req.user.id);

  if (!site) {
    return res.status(404).json({ error: 'Saved site not found.' });
  }

  let scanResult;
  try {
    scanResult = await runWebsiteScan(site.domain);
  } catch (scanErr) {
    return res.status(422).json({
      error: scanErr?.message || `Could not reach ${site.domain}.`,
    });
  }

  const uptimeStatus = scanResult.httpStatus >= 500 ? 'down' : 'up';
  const shareToken = crypto.randomBytes(8).toString('hex');

  const reportInsert = db
    .prepare(
      `INSERT INTO reports (user_id, share_token, domain, overall_score, category_scores, issues, metrics, is_sample)
       VALUES (?, ?, ?, ?, ?, ?, ?, 0)`
    )
    .run(
      req.user.id,
      shareToken,
      scanResult.domain,
      scanResult.overallScore,
      JSON.stringify(scanResult.categoryScores),
      JSON.stringify(scanResult.issues),
      JSON.stringify(scanResult.metrics)
    );

  const history = [...JSON.parse(site.score_history || '[]'), scanResult.overallScore].slice(-8);
  db.prepare(
    `UPDATE saved_sites SET latest_score = ?, uptime_status = ?, score_history = ?, last_tested_at = datetime('now') WHERE id = ?`
  ).run(scanResult.overallScore, uptimeStatus, JSON.stringify(history), site.id);

  return res.json({
    site: {
      id: site.id,
      domain: site.domain,
      latestScore: scanResult.overallScore,
      uptimeStatus,
      scoreHistory: history,
    },
    report: {
      reportId: reportInsert.lastInsertRowid,
      shareToken,
      ...scanResult,
    },
  });
});

/**
 * DELETE /api/sites/:id
 * Removes a saved site from the user's account.
 */
router.delete('/:id', requireAuth, (req, res) => {
  const result = db
    .prepare('DELETE FROM saved_sites WHERE id = ? AND user_id = ?')
    .run(Number(req.params.id), req.user.id);

  if (result.changes === 0) {
    return res.status(404).json({ error: 'Saved site not found.' });
  }

  return res.json({ deleted: true });
});

export default router;
