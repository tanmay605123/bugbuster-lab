import crypto from 'node:crypto';
import express from 'express';
import { z } from 'zod';
import db from '../db.js';
import { optionalAuth, requireAuth } from '../middleware/auth.js';
import { parseAndValidateGitHubUsername } from '../utils/githubUsername.js';
import { consumeCheckQuota, getQuotaStatus } from '../utils/quota.js';
import { lookupGitHubProfile, runGitHubScan } from '../github/checks.js';
import { GitHubApiError } from '../github/client.js';
import { buildSampleGitHubReport } from '../github/seedData.js';
import { generateGitHubEnhancement } from '../github/enhancer.js';
import { applyGitHubFixesViaPRs, buildFixPreviewList } from '../github/prFixer.js';
import { decryptSecret } from '../utils/tokenCrypto.js';

const router = express.Router();

const githubScanSchema = z.object({
  username: z.string().trim().min(1).max(120),
  scanLevel: z.enum(['quick', 'deep']).optional().default('quick'),
  targetRole: z
    .enum(['Frontend', 'Backend', 'Full-stack', 'AI-ML', 'Embedded-Robotics', 'Student', 'Freelancer'])
    .optional()
    .default('Full-stack'),
});

const githubCompareSchema = z.object({
  usernames: z
    .array(z.string().trim().min(1).max(120))
    .length(2, 'Please provide exactly 2 GitHub usernames to compare.'),
});

function getUserGitHubOAuthToken(userId) {
  if (!userId || !Number.isInteger(Number(userId))) return null;
  try {
    const row = db
      .prepare('SELECT github_login, encrypted_token, scopes FROM github_oauth_tokens WHERE user_id = ?')
      .get(Number(userId));
    if (!row?.encrypted_token) return null;
    const token = decryptSecret(row.encrypted_token);
    return token ? { token, login: row.github_login, scopes: row.scopes } : null;
  } catch {
    return null;
  }
}

/**
 * GET /api/github/sample
 * Returns a seeded sample GitHub Doctor report so the UI works even before API keys are added.
 */
router.get('/sample', (_req, res) => {
  return res.json(buildSampleGitHubReport());
});

/**
 * GET /api/github/lookup/:username
 * Looks up a GitHub profile for the "Is this you?" preview card using backend ETag cache.
 */
router.get('/lookup/:username', optionalAuth, async (req, res) => {
  const parsed = parseAndValidateGitHubUsername(req.params.username);
  if (!parsed.valid) {
    return res.status(400).json({ error: parsed.error });
  }

  const oauth = getUserGitHubOAuthToken(req.user?.id);
  try {
    const result = await lookupGitHubProfile(parsed.username, oauth?.token || '');
    return res.json({
      ...result,
      oauthConnected: Boolean(oauth),
      oauthLogin: oauth?.login || null,
    });
  } catch (err) {
    if (err instanceof GitHubApiError) {
      return res.status(err.status).json({
        error: err.message,
        code: err.code,
        retryAfterSeconds: err.retryAfterSeconds,
        suggestions: err.suggestions,
      });
    }
    return res.status(500).json({ error: 'Could not look up GitHub profile.' });
  }
});

/**
 * POST /api/github/scan
 * Runs a live Quick Scan or Deep Scan for a GitHub profile, persists to github_reports,
 * updates saved_github_profiles if logged in, and returns the complete report.
 */
router.post('/scan', optionalAuth, async (req, res) => {
  const parsed = githubScanSchema.safeParse(req.body || {});
  if (!parsed.success) {
    return res.status(400).json({ error: 'Please enter a valid GitHub username.' });
  }

  const usernameCheck = parseAndValidateGitHubUsername(parsed.data.username);
  if (!usernameCheck.valid) {
    return res.status(400).json({ error: usernameCheck.error });
  }

  const currentQuota = await getQuotaStatus(req);
  if (currentQuota.remainingToday <= 0) {
    return res.status(429).json({
      error: `You have used all ${currentQuota.dailyLimit} free checks for today. Upgrade to Pro for 100 checks/day, or come back tomorrow.`,
      code: 'QUOTA_EXCEEDED',
      quota: currentQuota,
    });
  }

  const oauth = getUserGitHubOAuthToken(req.user?.id);
  const requestedDeep = parsed.data.scanLevel === 'deep';
  if (requestedDeep && !oauth?.token) {
    return res.status(401).json({
      error: 'Deep Scan requires connecting your GitHub account via OAuth first.',
      code: 'GITHUB_OAUTH_REQUIRED',
    });
  }

  let report;
  try {
    report = await runGitHubScan(usernameCheck.username, {
      scanLevel: requestedDeep ? 'deep' : 'quick',
      tokenOverride: oauth?.token || '',
      targetRole: parsed.data.targetRole,
    });
  } catch (err) {
    if (err instanceof GitHubApiError) {
      return res.status(err.status).json({
        error: err.message,
        code: err.code,
        retryAfterSeconds: err.retryAfterSeconds,
        suggestions: err.suggestions,
      });
    }
    console.error('GitHub scan error:', err);
    return res.status(500).json({ error: 'Failed to complete GitHub scan.' });
  }

  const shareToken = crypto.randomBytes(8).toString('hex');
  const numericUserId = req.user?.id && /^\d+$/.test(String(req.user.id)) ? Number(req.user.id) : null;

  // Find previous report for before/after comparison
  let previousScore = null;
  try {
    const prev = db
      .prepare(
        'SELECT overall_score, sub_scores, created_at FROM github_reports WHERE username = ? ORDER BY created_at DESC LIMIT 1'
      )
      .get(report.username);
    if (prev) {
      previousScore = {
        overallScore: prev.overall_score,
        subScores: JSON.parse(prev.sub_scores || '{}'),
        testedAt: prev.created_at,
      };
    }
  } catch {
    // Ignore previous lookup failure
  }

  report.shareToken = shareToken;
  report.isPublic = true;
  report.previousComparison = previousScore
    ? {
        previousScore: previousScore.overallScore,
        delta: report.overallScore - previousScore.overallScore,
        previousSubScores: previousScore.subScores,
        previousTestedAt: previousScore.testedAt,
      }
    : null;

  try {
    const ins = db
      .prepare(
        `INSERT INTO github_reports (user_id, share_token, username, scan_level, is_public, overall_score, grade, developer_level, sub_scores, report_json, is_sample)
         VALUES (?, ?, ?, ?, 1, ?, ?, ?, ?, ?, 0)`
      )
      .run(
        numericUserId,
        shareToken,
        report.username,
        report.scanLevel,
        report.overallScore,
        report.grade,
        report.developerLevel,
        JSON.stringify(report.subScores),
        JSON.stringify(report)
      );
    report.reportId = ins.lastInsertRowid;

    if (numericUserId) {
      const existingProfile = db
        .prepare('SELECT id, score_history FROM saved_github_profiles WHERE user_id = ? AND username = ?')
        .get(numericUserId, report.username);
      if (existingProfile) {
        const hist = JSON.parse(existingProfile.score_history || '[]');
        const nextHist = [...hist, report.overallScore].slice(-10);
        db.prepare(
          `UPDATE saved_github_profiles SET latest_score = ?, score_history = ?, last_scanned_at = datetime('now') WHERE id = ?`
        ).run(report.overallScore, JSON.stringify(nextHist), existingProfile.id);
      } else {
        db.prepare(
          `INSERT INTO saved_github_profiles (user_id, username, latest_score, score_history) VALUES (?, ?, ?, ?)`
        ).run(numericUserId, report.username, report.overallScore, JSON.stringify([report.overallScore]));
      }
    }
  } catch (dbErr) {
    console.error('GitHub report save warning:', dbErr?.message);
  }

  const quota = await consumeCheckQuota(req);
  return res.json({
    ...report,
    quota,
  });
});

/**
 * GET /api/github/dashboard
 * Returns saved GitHub profiles + GitHub report history for the logged-in user.
 */
router.get('/dashboard', requireAuth, (req, res) => {
  const numericUserId = req.user?.id && /^\d+$/.test(String(req.user.id)) ? Number(req.user.id) : null;
  if (!numericUserId) {
    return res.json({ profiles: [], reports: [] });
  }
  const profiles = db
    .prepare(
      'SELECT id, username, latest_score, score_history, last_scanned_at FROM saved_github_profiles WHERE user_id = ? ORDER BY last_scanned_at DESC'
    )
    .all(numericUserId)
    .map((r) => ({
      id: r.id,
      username: r.username,
      latestScore: r.latest_score,
      scoreHistory: JSON.parse(r.score_history || '[]'),
      lastScannedAt: r.last_scanned_at,
    }));

  const reports = db
    .prepare(
      'SELECT id, share_token, username, scan_level, is_public, overall_score, grade, developer_level, sub_scores, is_sample, created_at FROM github_reports WHERE user_id = ? ORDER BY created_at DESC LIMIT 25'
    )
    .all(numericUserId)
    .map((r) => ({
      reportId: r.id,
      shareToken: r.share_token,
      username: r.username,
      scanLevel: r.scan_level,
      isPublic: Boolean(r.is_public),
      overallScore: r.overall_score,
      grade: r.grade,
      developerLevel: r.developer_level,
      subScores: JSON.parse(r.sub_scores || '{}'),
      isSample: Boolean(r.is_sample),
      createdAt: r.created_at,
    }));

  const oauth = getUserGitHubOAuthToken(numericUserId);
  return res.json({
    profiles,
    reports,
    oauthConnected: Boolean(oauth),
    oauthLogin: oauth?.login || null,
  });
});

/**
 * GET /api/github/reports/:idOrToken
 * Retrieves a saved GitHub Doctor report, respecting private visibility when not owned by requester.
 */
router.get('/reports/:idOrToken', optionalAuth, (req, res) => {
  const idOrToken = req.params.idOrToken;
  const isNumeric = /^\d+$/.test(idOrToken);
  const row = isNumeric
    ? db.prepare('SELECT * FROM github_reports WHERE id = ?').get(Number(idOrToken))
    : db.prepare('SELECT * FROM github_reports WHERE share_token = ?').get(idOrToken);

  if (!row) {
    return res.status(404).json({ error: 'GitHub report not found.' });
  }

  const isOwner = row.user_id && req.user?.id && Number(req.user.id) === Number(row.user_id);
  if (!row.is_public && !isOwner) {
    return res.status(403).json({ error: 'This GitHub report is set to private by its owner.' });
  }

  const parsed = JSON.parse(row.report_json);
  return res.json({
    ...parsed,
    reportId: row.id,
    shareToken: row.share_token,
    isPublic: Boolean(row.is_public),
    isOwner: Boolean(isOwner),
  });
});

/**
 * PATCH /api/github/reports/:token/visibility
 * Toggles public/private share status for a GitHub report.
 */
router.patch('/reports/:token/visibility', requireAuth, (req, res) => {
  const isPublic = Boolean(req.body?.isPublic);
  const row = db
    .prepare('SELECT id, user_id FROM github_reports WHERE share_token = ?')
    .get(req.params.token);
  if (!row) {
    return res.status(404).json({ error: 'Report not found.' });
  }
  if (row.user_id && Number(row.user_id) !== Number(req.user.id)) {
    return res.status(403).json({ error: 'You do not have permission to change visibility.' });
  }
  db.prepare('UPDATE github_reports SET is_public = ? WHERE id = ?').run(isPublic ? 1 : 0, row.id);
  return res.json({ shareToken: req.params.token, isPublic });
});

/**
 * POST /api/github/compare
 * Side-by-side comparison of 2 GitHub usernames.
 */
router.post('/compare', optionalAuth, async (req, res) => {
  const parsed = githubCompareSchema.safeParse(req.body || {});
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Provide 2 GitHub usernames.' });
  }

  const validated = [];
  for (let i = 0; i < parsed.data.usernames.length; i += 1) {
    const check = parseAndValidateGitHubUsername(parsed.data.usernames[i]);
    if (!check.valid) {
      return res.status(400).json({ error: `User ${i + 1}: ${check.error}`, index: i });
    }
    validated.push(check.username);
  }

  const currentQuota = await getQuotaStatus(req);
  if (currentQuota.remainingToday <= 0) {
    return res.status(429).json({
      error: `Daily free limit reached (${currentQuota.dailyLimit}/${currentQuota.dailyLimit}).`,
      code: 'QUOTA_EXCEEDED',
      quota: currentQuota,
    });
  }

  const oauth = getUserGitHubOAuthToken(req.user?.id);
  const settled = await Promise.allSettled(
    validated.map((u) => runGitHubScan(u, { scanLevel: 'quick', tokenOverride: oauth?.token || '' }))
  );
  const failedIdx = settled.findIndex((r) => r.status === 'rejected');
  if (failedIdx !== -1) {
    return res.status(422).json({
      error: `User ${failedIdx + 1} (@${validated[failedIdx]}): ${settled[failedIdx].reason?.message || 'Scan failed.'}`,
      index: failedIdx,
    });
  }

  const quota = await consumeCheckQuota(req);
  return res.json({
    mode: 'github',
    quota,
    results: settled.map((r) => r.value),
  });
});

const enhanceSchema = z.object({
  username: z.string().trim().min(1).max(120),
  targetRole: z
    .enum(['Frontend', 'Backend', 'Full-stack', 'AI-ML', 'Embedded-Robotics', 'Student', 'Freelancer'])
    .optional()
    .default('Full-stack'),
  repoName: z.string().trim().max(100).optional().default(''),
  report: z.any().optional(),
});

/**
 * POST /api/github/enhance
 * Generates AI-assisted bio variants, Profile README, per-repo files, 30-day roadmap,
 * project ideas, resume summary, and LinkedIn About text.
 */
router.post('/enhance', optionalAuth, async (req, res) => {
  const parsed = enhanceSchema.safeParse(req.body || {});
  if (!parsed.success) {
    return res.status(400).json({ error: 'Invalid enhancer parameters.' });
  }

  const check = parseAndValidateGitHubUsername(parsed.data.username);
  if (!check.valid) {
    return res.status(400).json({ error: check.error });
  }

  let report = parsed.data.report;
  if (!report || !report.username) {
    const row = db
      .prepare('SELECT report_json FROM github_reports WHERE username = ? ORDER BY created_at DESC LIMIT 1')
      .get(check.username);
    if (row?.report_json) {
      report = JSON.parse(row.report_json);
    } else {
      report = buildSampleGitHubReport();
      report.username = check.username;
    }
  }

  try {
    const enhancement = await generateGitHubEnhancement(report, {
      targetRole: parsed.data.targetRole,
      repoName: parsed.data.repoName,
    });
    return res.json(enhancement);
  } catch (err) {
    console.error('Enhancer error:', err);
    return res.status(500).json({ error: 'Could not generate GitHub enhancements.' });
  }
});

/**
 * POST /api/github/preview-fixes
 * Builds diff-style previews of safe fixes that can be applied via Pull Requests.
 */
router.post('/preview-fixes', optionalAuth, (req, res) => {
  const report = req.body?.report;
  if (!report || !report.username) {
    return res.status(400).json({ error: 'GitHub report payload is required.' });
  }
  const fixes = buildFixPreviewList(report);
  const oauth = getUserGitHubOAuthToken(req.user?.id);
  return res.json({
    oauthConnected: Boolean(oauth),
    oauthLogin: oauth?.login || null,
    fixes,
  });
});

const applyFixesSchema = z.object({
  username: z.string().trim().min(1).max(120),
  approved: z.literal(true, { errorMap: () => ({ message: 'Explicit user approval is required.' }) }),
  fixes: z
    .array(
      z.object({
        id: z.string().min(1),
        repo: z.string().min(1).max(100),
        filePath: z.string().min(1).max(200),
        title: z.string().min(1).max(200),
        content: z.string().min(1).max(100_000),
        createRepoIfMissing: z.boolean().optional(),
      })
    )
    .min(1, 'Select at least one fix to apply.')
    .max(25),
});

/**
 * POST /api/github/apply-fixes
 * Applies user-approved fixes strictly via new branches and Pull Requests (never pushes to default branch).
 */
router.post('/apply-fixes', requireAuth, async (req, res) => {
  const parsed = applyFixesSchema.safeParse(req.body || {});
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid fix payload.' });
  }

  const oauth = getUserGitHubOAuthToken(req.user?.id);
  if (!oauth?.token) {
    return res.status(401).json({
      error: 'Connect your GitHub account via OAuth before creating Pull Requests.',
      code: 'GITHUB_OAUTH_REQUIRED',
    });
  }

  const results = await applyGitHubFixesViaPRs({
    token: oauth.token,
    owner: oauth.login,
    fixes: parsed.data.fixes,
  });

  try {
    db.prepare('INSERT INTO audit_logs (user_id, action, target, details) VALUES (?, ?, ?, ?)').run(
      Number(req.user.id),
      'APPLY_PR_FIXES',
      oauth.login,
      JSON.stringify(results.map((r) => ({ repo: r.repo, status: r.status, prUrl: r.prUrl || null })))
    );
  } catch {
    // Ignore audit log failure
  }

  return res.json({
    owner: oauth.login,
    results,
  });
});

/**
 * GET /api/github/audit-log
 * Returns the logged-in user's OAuth & PR action audit log.
 */
router.get('/audit-log', requireAuth, (req, res) => {
  const numericUserId = req.user?.id && /^\d+$/.test(String(req.user.id)) ? Number(req.user.id) : null;
  if (!numericUserId) return res.json({ logs: [] });
  const logs = db
    .prepare('SELECT id, action, target, details, created_at FROM audit_logs WHERE user_id = ? ORDER BY created_at DESC LIMIT 30')
    .all(numericUserId);
  return res.json({ logs });
});

export default router;
