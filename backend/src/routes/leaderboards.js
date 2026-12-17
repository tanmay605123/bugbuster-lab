import express from 'express';
import { z } from 'zod';
import db from '../db.js';
import { optionalAuth, requireAuth } from '../middleware/auth.js';
import { normalizeSeniority, normalizeTargetRole } from '../github/roles.js';

const router = express.Router();

const optInSchema = z.object({
  displayName: z.string().trim().min(2).max(50),
  college: z.string().trim().max(80).optional().default(''),
  city: z.string().trim().max(60).optional().default(''),
  role: z.string().trim().max(40).optional().default('Full-stack'),
  seniority: z.enum(['Student', 'Junior', 'Mid']).optional().default('Junior'),
  confirmOwner: z.literal(true, { errorMap: () => ({ message: 'Confirm your GitHub account ownership to join.' }) }),
});

/**
 * GET /api/leaderboards
 * Returns strictly opt-in leaderboard entries filterable by college, city, role, and month,
 * sorted by score or monthly improvement.
 */
router.get('/', optionalAuth, (req, res) => {
  const { role = '', city = '', college = '', month = '', sort = 'score' } = req.query;

  const where = [];
  const params = [];
  if (role && role !== 'All') {
    where.push('role = ?');
    params.push(normalizeTargetRole(String(role)));
  }
  if (city) {
    where.push('LOWER(city) LIKE ?');
    params.push(`%${String(city).trim().toLowerCase()}%`);
  }
  if (college) {
    where.push('LOWER(college) LIKE ?');
    params.push(`%${String(college).trim().toLowerCase()}%`);
  }
  if (month) {
    where.push('month_key = ?');
    params.push(String(month).trim().slice(0, 7));
  }

  const orderClause = sort === 'improved' ? 'monthly_delta DESC, latest_score DESC' : 'latest_score DESC, monthly_delta DESC';
  const sql = `SELECT id, username, display_name, college, city, role, seniority, latest_score, monthly_delta, month_key, updated_at
               FROM leaderboards ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
               ORDER BY ${orderClause} LIMIT 50`;

  const entries = db.prepare(sql).all(...params);
  let myEntry = null;
  if (req.user?.id && /^\d+$/.test(String(req.user.id))) {
    myEntry = db
      .prepare('SELECT id, username, display_name, college, city, role, seniority, latest_score, monthly_delta FROM leaderboards WHERE user_id = ?')
      .get(Number(req.user.id)) || null;
  }

  return res.json({
    entries: entries.map((e, idx) => ({
      rank: idx + 1,
      username: e.username,
      displayName: e.display_name,
      college: e.college,
      city: e.city,
      role: e.role,
      seniority: e.seniority,
      latestScore: e.latest_score,
      monthlyDelta: e.monthly_delta,
      monthKey: e.month_key,
    })),
    myEntry,
  });
});

/**
 * POST /api/leaderboards/opt-in
 * Strictly requires GitHub OAuth ownership verification — never allows joining for someone else.
 */
router.post('/opt-in', requireAuth, (req, res) => {
  const parsed = optInSchema.safeParse(req.body || {});
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid leaderboard submission.' });
  }

  const numericUserId = Number(req.user.id);
  const oauthRow = db.prepare('SELECT github_login FROM github_oauth_tokens WHERE user_id = ?').get(numericUserId);
  if (!oauthRow?.github_login) {
    return res.status(401).json({
      error: 'Connect your GitHub account via OAuth first to verify username ownership.',
      code: 'GITHUB_OAUTH_REQUIRED',
    });
  }

  const username = oauthRow.github_login;
  const reports = db
    .prepare('SELECT overall_score FROM github_reports WHERE username = ? ORDER BY created_at ASC LIMIT 20')
    .all(username);
  const latestScore = reports.length ? reports[reports.length - 1].overall_score : 50;
  const initialScore = reports.length ? reports[0].overall_score : latestScore;
  const monthlyDelta = Math.max(0, latestScore - initialScore);
  const monthKey = new Date().toISOString().slice(0, 7);

  const role = normalizeTargetRole(parsed.data.role);
  const seniority = normalizeSeniority(parsed.data.seniority);

  db.prepare(
    `INSERT INTO leaderboards (user_id, username, display_name, college, city, role, seniority, latest_score, initial_score, monthly_delta, month_key, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
     ON CONFLICT(user_id) DO UPDATE SET
       display_name = excluded.display_name,
       college = excluded.college,
       city = excluded.city,
       role = excluded.role,
       seniority = excluded.seniority,
       latest_score = excluded.latest_score,
       monthly_delta = excluded.monthly_delta,
       month_key = excluded.month_key,
       updated_at = datetime('now')`
  ).run(
    numericUserId,
    username,
    parsed.data.displayName,
    parsed.data.college,
    parsed.data.city,
    role,
    seniority,
    latestScore,
    initialScore,
    monthlyDelta,
    monthKey
  );

  return res.status(201).json({
    ok: true,
    username,
    displayName: parsed.data.displayName,
    latestScore,
    monthlyDelta,
  });
});

/**
 * DELETE /api/leaderboards/me
 * Immediately removes the user's entry from all leaderboards (2.F7).
 */
router.delete('/me', requireAuth, (req, res) => {
  db.prepare('DELETE FROM leaderboards WHERE user_id = ?').run(Number(req.user.id));
  return res.json({ ok: true, removed: true });
});

export default router;
