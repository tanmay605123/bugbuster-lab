import express from 'express';
import { z } from 'zod';
import db from '../db.js';
import { requireAuth } from '../middleware/auth.js';
import { normalizeAndValidateDomain } from '../utils/domain.js';
import { parseAndValidateGitHubUsername } from '../utils/githubUsername.js';
import { runWebsiteScan } from '../checks/index.js';
import { runGitHubScan } from '../github/checks.js';

const router = express.Router();

const monitorSchema = z.object({
  mode: z.enum(['website', 'github']).default('website'),
  target: z.string().trim().min(1).max(255),
  frequency: z.enum(['daily', 'weekly']).default('weekly'),
  alertThreshold: z.number().int().min(10).max(100).default(75),
  emailAlerts: z.boolean().default(true),
});

router.get('/notifications', requireAuth, (req, res) => {
  const numericId = Number(req.user.id);
  if (!Number.isInteger(numericId)) return res.json({ notifications: [], unreadCount: 0 });
  const notifications = db
    .prepare('SELECT id, title, message, type, is_read, link, created_at FROM notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT 25')
    .all(numericId);
  const unreadCount = notifications.filter((n) => !n.is_read).length;
  return res.json({ notifications, unreadCount });
});

router.post('/notifications/read-all', requireAuth, (req, res) => {
  const numericId = Number(req.user.id);
  if (Number.isInteger(numericId)) {
    db.prepare('UPDATE notifications SET is_read = 1 WHERE user_id = ?').run(numericId);
  }
  return res.json({ ok: true });
});

router.get('/monitors', requireAuth, (req, res) => {
  const numericId = Number(req.user.id);
  if (!Number.isInteger(numericId)) return res.json({ monitors: [] });
  const monitors = db
    .prepare('SELECT * FROM monitors WHERE user_id = ? ORDER BY created_at DESC')
    .all(numericId);
  return res.json({ monitors });
});

router.post('/monitors', requireAuth, (req, res) => {
  const parsed = monitorSchema.safeParse(req.body || {});
  if (!parsed.success) {
    return res.status(400).json({ error: 'Invalid monitor settings.' });
  }
  const numericId = Number(req.user.id);
  if (!Number.isInteger(numericId)) {
    return res.status(400).json({ error: 'Monitors require a registered account.' });
  }

  let normalizedTarget;
  if (parsed.data.mode === 'github') {
    const check = parseAndValidateGitHubUsername(parsed.data.target);
    if (!check.valid) return res.status(400).json({ error: check.error });
    normalizedTarget = check.username;
  } else {
    const check = normalizeAndValidateDomain(parsed.data.target);
    if (!check.valid) return res.status(400).json({ error: check.error });
    normalizedTarget = check.domain;
  }

  db.prepare(
    `INSERT INTO monitors (user_id, mode, target, frequency, alert_threshold, email_alerts)
     VALUES (?, ?, ?, ?, ?, ?)
     ON CONFLICT(user_id, mode, target) DO UPDATE SET
       frequency = excluded.frequency,
       alert_threshold = excluded.alert_threshold,
       email_alerts = excluded.email_alerts`
  ).run(
    numericId,
    parsed.data.mode,
    normalizedTarget,
    parsed.data.frequency,
    parsed.data.alertThreshold,
    parsed.data.emailAlerts ? 1 : 0
  );

  const row = db
    .prepare('SELECT * FROM monitors WHERE user_id = ? AND mode = ? AND target = ?')
    .get(numericId, parsed.data.mode, normalizedTarget);

  return res.status(201).json({ monitor: row });
});

router.post('/monitors/:id/run', requireAuth, async (req, res) => {
  const numericId = Number(req.user.id);
  const monitor = db
    .prepare('SELECT * FROM monitors WHERE id = ? AND user_id = ?')
    .get(Number(req.params.id), numericId);
  if (!monitor) return res.status(404).json({ error: 'Monitor not found.' });

  try {
    const result =
      monitor.mode === 'github'
        ? await runGitHubScan(monitor.target, { scanLevel: 'quick' })
        : await runWebsiteScan(monitor.target);

    const newScore = result.overallScore;
    const prevScore = monitor.last_score;
    const dropped =
      newScore < monitor.alert_threshold || (typeof prevScore === 'number' && prevScore - newScore >= 5);

    db.prepare(
      `UPDATE monitors SET last_score = ?, last_status = ?, last_checked_at = datetime('now') WHERE id = ?`
    ).run(newScore, dropped ? 'alert' : 'up', monitor.id);

    if (dropped) {
      db.prepare(
        'INSERT INTO notifications (user_id, title, message, type, link) VALUES (?, ?, ?, ?, ?)'
      ).run(
        numericId,
        `Score Regression Alert: ${monitor.target}`,
        `${monitor.mode === 'github' ? '@' : ''}${monitor.target} scored ${newScore}/100 (below threshold ${monitor.alert_threshold}${typeof prevScore === 'number' ? `, was ${prevScore}` : ''}).`,
        'warning',
        monitor.mode === 'github'
          ? `/scan/github/${encodeURIComponent(monitor.target)}`
          : `/scan/website/${encodeURIComponent(monitor.target)}`
      );
    }

    return res.json({ score: newScore, alertTriggered: dropped });
  } catch (err) {
    db.prepare(
      `UPDATE monitors SET last_status = 'down', last_checked_at = datetime('now') WHERE id = ?`
    ).run(monitor.id);
    return res.status(422).json({ error: err?.message || 'Monitor check failed.' });
  }
});

router.delete('/monitors/:id', requireAuth, (req, res) => {
  const numericId = Number(req.user.id);
  const result = db
    .prepare('DELETE FROM monitors WHERE id = ? AND user_id = ?')
    .run(Number(req.params.id), numericId);
  if (!result.changes) return res.status(404).json({ error: 'Monitor not found.' });
  return res.json({ deleted: true });
});

export default router;
