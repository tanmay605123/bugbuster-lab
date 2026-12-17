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
import { normalizeSeniority, normalizeTargetRoles } from '../github/roles.js';
import { computeRecruiterView } from '../github/recruiterView.js';
import { redactSecretFindingsForPublicScan } from '../github/secretScanner.js';
import { computeGapAnalysisAndRoadmap } from '../github/gapAnalysis.js';
import { convertRepoToPortfolioPiece } from '../github/portfolioConverter.js';

const router = express.Router();

const githubScanSchema = z.object({
  username: z.string().trim().min(1).max(120),
  scanLevel: z.enum(['quick', 'deep']).optional().default('quick'),
  targetRole: z.string().trim().max(40).optional().default('Full-stack'),
  targetRoles: z.array(z.string().trim().max(40)).max(2).optional(),
  seniority: z.enum(['Student', 'Junior', 'Mid']).optional().default('Junior'),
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

  const targetRoles = normalizeTargetRoles(parsed.data.targetRoles, parsed.data.targetRole);
  const seniority = normalizeSeniority(parsed.data.seniority);

  let report;
  try {
    report = await runGitHubScan(usernameCheck.username, {
      scanLevel: requestedDeep ? 'deep' : 'quick',
      tokenOverride: oauth?.token || '',
      targetRole: targetRoles[0],
    });
    report.targetRoles = targetRoles;
    report.targetRole = targetRoles[0];
    report.seniority = seniority;
    report.recruiterView = computeRecruiterView(report, targetRoles, seniority);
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
        `INSERT INTO github_reports (user_id, share_token, username, scan_level, is_public, overall_score, grade, developer_level, sub_scores, target_roles, seniority, recruiter_view_json, report_json, is_sample)
         VALUES (?, ?, ?, ?, 1, ?, ?, ?, ?, ?, ?, ?, ?, 0)`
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
        JSON.stringify(report.targetRoles || ['Full-stack']),
        report.seniority || 'Junior',
        JSON.stringify(report.recruiterView || {}),
        JSON.stringify(report)
      );
    report.reportId = ins.lastInsertRowid;

    // Persist masked secret findings (NEVER full values) for rescue stepper progress tracking
    for (const sf of report.secretFindings || []) {
      db.prepare(
        `INSERT INTO secret_findings (
          id, report_token, username, repo, file_path, provider, secret_type, severity,
          confidence, rule_name, masked_preview, line_number, days_public, commit_count, repo_stars, status, steps_done
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'open', ?)
        ON CONFLICT(id) DO UPDATE SET
          report_token = excluded.report_token,
          days_public = excluded.days_public,
          commit_count = excluded.commit_count,
          repo_stars = excluded.repo_stars,
          updated_at = datetime('now')`
      ).run(
        sf.id,
        shareToken,
        report.username,
        sf.repo || 'repository',
        sf.filePath || 'unknown',
        sf.provider || 'Generic',
        sf.type || 'Secret',
        sf.severity || 'High',
        sf.confidence || 'High',
        sf.ruleName || 'pattern-match',
        sf.maskedPreview || '****',
        sf.lineNumber || 1,
        sf.daysPublic || 1,
        sf.commitCount || 1,
        sf.repoStars || 0,
        JSON.stringify(sf.steps || [])
      );
    }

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

  const isGitHubAccountOwner = Boolean(
    oauth?.login && oauth.login.toLowerCase() === String(report.username || '').toLowerCase()
  );
  report.isAccountOwner = isGitHubAccountOwner;
  report.secretFindings = redactSecretFindingsForPublicScan(report.secretFindings || [], isGitHubAccountOwner);
  if (!isGitHubAccountOwner) {
    report.leakedSecretsSummary = (report.leakedSecretsSummary || []).map((s) => ({
      id: s.id,
      repo: s.repo,
      severity: s.severity,
      redactedPublicNotice: true,
    }));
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
  const targetRoles = normalizeTargetRoles(
    (() => {
      try {
        return JSON.parse(row.target_roles || '[]');
      } catch {
        return [];
      }
    })(),
    parsed.targetRole
  );
  const oauth = getUserGitHubOAuthToken(req.user?.id);
  const isGitHubAccountOwner = Boolean(
    row.is_sample ||
      isOwner ||
      (oauth?.login && oauth.login.toLowerCase() === String(row.username || '').toLowerCase())
  );

  // Merge latest persisted rescue state onto masked secretFindings
  let mergedSecrets = Array.isArray(parsed.secretFindings) ? parsed.secretFindings : [];
  if (mergedSecrets.length) {
    try {
      const dbFindings = db
        .prepare('SELECT id, status, false_positive_reason, steps_done FROM secret_findings WHERE report_token = ?')
        .all(row.share_token);
      const mapById = new Map(dbFindings.map((d) => [d.id, d]));
      mergedSecrets = mergedSecrets.map((sf) => {
        const stored = mapById.get(sf.id);
        if (!stored) return sf;
        let parsedSteps = sf.steps;
        try {
          const s = JSON.parse(stored.steps_done || '[]');
          if (Array.isArray(s) && s.length) parsedSteps = s;
        } catch {
          // keep default
        }
        return {
          ...sf,
          status: stored.status || sf.status,
          falsePositiveReason: stored.false_positive_reason || '',
          steps: parsedSteps,
        };
      });
    } catch {
      // Ignore DB lookup issue
    }
  }

  const secretFindings = redactSecretFindingsForPublicScan(mergedSecrets, isGitHubAccountOwner);

  const seniority = normalizeSeniority(row.seniority || parsed.seniority);
  return res.json({
    ...parsed,
    targetRoles,
    targetRole: targetRoles[0],
    seniority,
    secretFindings,
    leakedSecretsSummary: isGitHubAccountOwner
      ? parsed.leakedSecretsSummary || []
      : (parsed.leakedSecretsSummary || []).map((s) => ({
          id: s.id,
          repo: s.repo,
          severity: s.severity,
          redactedPublicNotice: true,
        })),
    recruiterView: parsed.recruiterView || computeRecruiterView(parsed, targetRoles, seniority),
    reportId: row.id,
    shareToken: row.share_token,
    isPublic: Boolean(row.is_public),
    isOwner: Boolean(isOwner),
    isAccountOwner: isGitHubAccountOwner,
  });
});

/**
 * GET /api/github/secrets/:findingId
 * Fetches a single masked secret finding for the Secret Rescue Plan full-screen flow.
 */
router.get('/secrets/:findingId', optionalAuth, (req, res) => {
  const row = db.prepare('SELECT * FROM secret_findings WHERE id = ?').get(req.params.findingId);
  if (!row) {
    return res.status(404).json({ error: 'Secret finding not found.' });
  }
  const oauth = getUserGitHubOAuthToken(req.user?.id);
  const reportRow = db
    .prepare('SELECT user_id, is_sample, username FROM github_reports WHERE share_token = ?')
    .get(row.report_token);
  const isOwner = Boolean(
    reportRow?.is_sample ||
      (reportRow?.user_id && req.user?.id && Number(reportRow.user_id) === Number(req.user.id)) ||
      (oauth?.login && oauth.login.toLowerCase() === String(row.username || '').toLowerCase())
  );

  const finding = {
    id: row.id,
    reportToken: row.report_token,
    username: row.username,
    repo: row.repo,
    filePath: row.file_path,
    provider: row.provider,
    type: row.secret_type,
    severity: row.severity,
    confidence: row.confidence,
    ruleName: row.rule_name,
    maskedPreview: row.masked_preview,
    lineNumber: row.line_number,
    daysPublic: row.days_public,
    commitCount: row.commit_count,
    repoStars: row.repo_stars,
    status: row.status,
    falsePositiveReason: row.false_positive_reason || '',
    steps: JSON.parse(row.steps_done || '[]'),
  };

  if (!isOwner) {
    return res.json({
      finding: redactSecretFindingsForPublicScan([finding], false)[0],
      queue: [],
      isAccountOwner: false,
    });
  }

  const siblings = db
    .prepare('SELECT id, repo, provider, secret_type, severity, status, steps_done FROM secret_findings WHERE report_token = ?')
    .all(row.report_token)
    .map((s) => ({
      id: s.id,
      repo: s.repo,
      provider: s.provider,
      type: s.secret_type,
      severity: s.severity,
      status: s.status,
      steps: JSON.parse(s.steps_done || '[]'),
    }));

  return res.json({
    finding,
    queue: siblings,
    isAccountOwner: true,
  });
});

/**
 * PATCH /api/github/secrets/:findingId
 * Persists rescue step progress, resolved status, or false positive dismissal.
 */
router.patch('/secrets/:findingId', optionalAuth, (req, res) => {
  const row = db.prepare('SELECT * FROM secret_findings WHERE id = ?').get(req.params.findingId);
  if (!row) {
    return res.status(404).json({ error: 'Secret finding not found.' });
  }
  const oauth = getUserGitHubOAuthToken(req.user?.id);
  const reportRow = db
    .prepare('SELECT user_id, is_sample FROM github_reports WHERE share_token = ?')
    .get(row.report_token);
  const isOwner = Boolean(
    reportRow?.is_sample ||
      (reportRow?.user_id && req.user?.id && Number(reportRow.user_id) === Number(req.user.id)) ||
      (oauth?.login && oauth.login.toLowerCase() === String(row.username || '').toLowerCase())
  );
  if (!isOwner) {
    return res.status(403).json({ error: 'Sign in as the repository owner to update rescue progress.' });
  }

  const nextStatus = ['open', 'resolved', 'false_positive'].includes(req.body?.status)
    ? req.body.status
    : row.status;
  const falsePositiveReason =
    typeof req.body?.falsePositiveReason === 'string'
      ? req.body.falsePositiveReason.slice(0, 240)
      : row.false_positive_reason;
  const nextSteps = Array.isArray(req.body?.steps)
    ? JSON.stringify(
        req.body.steps.slice(0, 6).map((s, idx) => ({
          stepNumber: Number(s?.stepNumber || idx + 1),
          title: String(s?.title || ''),
          done: Boolean(s?.done),
        }))
      )
    : row.steps_done;

  db.prepare(
    `UPDATE secret_findings SET status = ?, false_positive_reason = ?, steps_done = ?, updated_at = datetime('now') WHERE id = ?`
  ).run(nextStatus, falsePositiveReason || null, nextSteps, row.id);

  return res.json({
    id: row.id,
    status: nextStatus,
    falsePositiveReason: falsePositiveReason || '',
    steps: JSON.parse(nextSteps || '[]'),
  });
});

/**
 * PATCH /api/github/reports/:token/role
 * Updates the target roles (max 2) and seniority on an existing report without re-fetching GitHub.
 */
router.patch('/reports/:token/role', optionalAuth, (req, res) => {
  const row = db
    .prepare('SELECT id, user_id, report_json FROM github_reports WHERE share_token = ?')
    .get(req.params.token);
  if (!row) {
    return res.status(404).json({ error: 'Report not found.' });
  }
  const targetRoles = normalizeTargetRoles(req.body?.targetRoles, req.body?.targetRole);
  const seniority = normalizeSeniority(req.body?.seniority);
  let recruiterView = null;
  try {
    const parsed = JSON.parse(row.report_json);
    parsed.targetRoles = targetRoles;
    parsed.targetRole = targetRoles[0];
    parsed.seniority = seniority;
    recruiterView = computeRecruiterView(parsed, targetRoles, seniority);
    parsed.recruiterView = recruiterView;
    db.prepare('UPDATE github_reports SET target_roles = ?, seniority = ?, recruiter_view_json = ?, report_json = ? WHERE id = ?').run(
      JSON.stringify(targetRoles),
      seniority,
      JSON.stringify(recruiterView),
      JSON.stringify(parsed),
      row.id
    );
  } catch {
    db.prepare('UPDATE github_reports SET target_roles = ?, seniority = ? WHERE id = ?').run(
      JSON.stringify(targetRoles),
      seniority,
      row.id
    );
  }
  return res.json({ shareToken: req.params.token, targetRoles, targetRole: targetRoles[0], seniority, recruiterView });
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

const fixRateBuckets = new Map();
function checkPrFixRateLimit(userKey) {
  const now = Date.now();
  const windowMs = 15 * 60_000;
  const entry = fixRateBuckets.get(userKey) || { count: 0, resetAt: now + windowMs };
  if (now > entry.resetAt) {
    entry.count = 0;
    entry.resetAt = now + windowMs;
  }
  if (entry.count >= 8) {
    return { allowed: false, retryAfterSeconds: Math.max(1, Math.ceil((entry.resetAt - now) / 1000)) };
  }
  entry.count += 1;
  fixRateBuckets.set(userKey, entry);
  return { allowed: true };
}

/**
 * POST /api/github/preview-fixes
 * Builds diff-style previews of safe fixes that can be applied via Pull Requests.
 */
router.post('/preview-fixes', optionalAuth, (req, res) => {
  const report = req.body?.report;
  if (!report || !report.username) {
    return res.status(400).json({ error: 'GitHub report payload is required.' });
  }
  const licenseType = req.body?.licenseType || 'MIT';
  const fixes = buildFixPreviewList(report, { licenseType });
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
        fixType: z.enum(['file', 'metadata']).optional(),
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

  const rate = checkPrFixRateLimit(`user:${req.user.id}`);
  if (!rate.allowed) {
    return res.status(429).json({
      error: `Too many fix batches right now. Try again in ${Math.ceil(rate.retryAfterSeconds / 60)} minute(s).`,
      retryAfterSeconds: rate.retryAfterSeconds,
    });
  }

  const oauth = getUserGitHubOAuthToken(req.user?.id);
  if (!oauth?.token) {
    return res.status(401).json({
      error: 'Connect your GitHub account via OAuth before creating Pull Requests.',
      code: 'GITHUB_OAUTH_REQUIRED',
    });
  }

  if (parsed.data.username.toLowerCase() !== String(oauth.login || '').toLowerCase()) {
    return res.status(403).json({
      error: `You can only open Pull Requests on your own connected GitHub account (@${oauth.login}).`,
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
      JSON.stringify(
        results.map((r) => ({
          repo: r.repo,
          status: r.status,
          branch: r.branch || null,
          prUrl: r.prUrl || null,
          filesApplied: r.filesApplied || [],
        }))
      )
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

/**
 * POST /api/github/portfolio-convert
 * Converts a single repository into a grounded portfolio case study & README section (2.F6).
 */
router.post('/portfolio-convert', optionalAuth, async (req, res) => {
  const { username, repo } = req.body || {};
  if (!username || !repo?.name) {
    return res.status(400).json({ error: 'Username and repository object are required.' });
  }
  const result = await convertRepoToPortfolioPiece({ username, repo });
  return res.json(result);
});

/**
 * POST /api/github/starter-repo
 * Creates a starter repository (README + MIT LICENSE + CI) for a gap-closing project idea (Deep Scan only).
 */
router.post('/starter-repo', requireAuth, async (req, res) => {
  const { repoName, description, readmeOutline = [] } = req.body || {};
  const cleanRepo = String(repoName || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 80);

  if (!cleanRepo) {
    return res.status(400).json({ error: 'Valid repository name is required.' });
  }

  const oauth = getUserGitHubOAuthToken(req.user?.id);
  if (!oauth?.token) {
    return res.status(401).json({
      error: 'Connect your GitHub account via OAuth before creating a starter repository.',
      code: 'GITHUB_OAUTH_REQUIRED',
    });
  }

  const ghPost = async (urlPath, method, body) => {
    const r = await fetch(`https://api.github.com${urlPath}`, {
      method,
      headers: {
        Authorization: `Bearer ${oauth.token}`,
        Accept: 'application/vnd.github+json',
        'X-GitHub-Api-Version': '2022-11-28',
        'User-Agent': 'BugBusterLab-StarterRepo/1.0',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    });
    const payload = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(payload.message || `GitHub error (${r.status})`);
    return payload;
  };

  try {
    const created = await ghPost('/user/repos', 'POST', {
      name: cleanRepo,
      description: String(description || 'Starter portfolio project scaffolded by BugBuster Lab').slice(0, 180),
      private: false,
      auto_init: true,
    });

    const outlineText = Array.isArray(readmeOutline) && readmeOutline.length
      ? readmeOutline.join('\n\n[ADD DETAIL HERE]\n\n')
      : `# ${cleanRepo}\n\n${description || ''}\n\n## Getting Started\n\n## Architecture\n\n## License\nMIT\n`;

    const ciText = `name: CI\non: [push, pull_request]\njobs:\n  build:\n    runs-on: ubuntu-latest\n    steps:\n      - uses: actions/checkout@v4\n      - run: echo "Add project test & build steps here"\n`;

    const defaultBranch = created.default_branch || 'main';
    // Fetch default README sha so we can update cleanly
    let existingReadmeSha;
    try {
      const existing = await fetch(
        `https://api.github.com/repos/${encodeURIComponent(oauth.login)}/${encodeURIComponent(cleanRepo)}/contents/README.md`,
        { headers: { Authorization: `Bearer ${oauth.token}`, Accept: 'application/vnd.github+json' } }
      ).then((r) => (r.ok ? r.json() : null));
      existingReadmeSha = existing?.sha;
    } catch {
      existingReadmeSha = undefined;
    }

    await ghPost(`/repos/${encodeURIComponent(oauth.login)}/${encodeURIComponent(cleanRepo)}/contents/README.md`, 'PUT', {
      message: 'docs: initialize structured portfolio README outline',
      content: Buffer.from(outlineText, 'utf8').toString('base64'),
      branch: defaultBranch,
      ...(existingReadmeSha ? { sha: existingReadmeSha } : {}),
    });

    await ghPost(
      `/repos/${encodeURIComponent(oauth.login)}/${encodeURIComponent(cleanRepo)}/contents/.github/workflows/ci.yml`,
      'PUT',
      {
        message: 'ci: add starter GitHub Actions workflow',
        content: Buffer.from(ciText, 'utf8').toString('base64'),
        branch: defaultBranch,
      }
    );

    db.prepare('INSERT INTO audit_logs (user_id, action, target, details) VALUES (?, ?, ?, ?)').run(
      Number(req.user.id),
      'CREATE_STARTER_REPO',
      `${oauth.login}/${cleanRepo}`,
      JSON.stringify({ url: created.html_url })
    );

    return res.status(201).json({
      repoUrl: created.html_url,
      fullName: created.full_name,
    });
  } catch (err) {
    return res.status(400).json({ error: err.message || 'Could not create starter repository.' });
  }
});

/**
 * GET /api/github/roadmap/:username
 * Fetches persisted 30-day roadmap completion states for a GitHub profile.
 */
router.get('/roadmap/:username', optionalAuth, (req, res) => {
  const rows = db
    .prepare('SELECT task_key, week, title, completed, auto_verified, updated_at FROM roadmap_tasks WHERE username = ?')
    .all(req.params.username);
  return res.json({
    tasks: rows.map((r) => ({
      taskKey: r.task_key,
      week: r.week,
      title: r.title,
      completed: Boolean(r.completed),
      autoVerified: Boolean(r.auto_verified),
      updatedAt: r.updated_at,
    })),
  });
});

/**
 * PATCH /api/github/roadmap/:username
 * Toggles completion state of a 30-day roadmap task and computes optional gap summary.
 */
router.patch('/roadmap/:username', optionalAuth, (req, res) => {
  const { taskKey, week = 1, title = '', completed = false, report } = req.body || {};
  if (!taskKey) {
    return res.status(400).json({ error: 'taskKey is required.' });
  }
  const numericUserId = req.user?.id && /^\d+$/.test(String(req.user.id)) ? Number(req.user.id) : null;
  db.prepare(
    `INSERT INTO roadmap_tasks (user_id, username, task_key, week, title, completed, auto_verified, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, 0, datetime('now'))
     ON CONFLICT(username, task_key) DO UPDATE SET
       completed = excluded.completed,
       updated_at = datetime('now')`
  ).run(numericUserId, req.params.username, String(taskKey).slice(0, 80), Number(week) || 1, String(title).slice(0, 200), completed ? 1 : 0);

  const savedRows = db
    .prepare('SELECT task_key, completed FROM roadmap_tasks WHERE username = ?')
    .all(req.params.username);
  const savedMap = Object.fromEntries(savedRows.map((r) => [r.task_key, Boolean(r.completed)]));

  return res.json({
    taskKey,
    completed: Boolean(completed),
    gapAnalysis: report ? computeGapAnalysisAndRoadmap(report, report.targetRoles, report.seniority, savedMap) : null,
  });
});

/**
 * POST /api/github/digest-preference
 * Opts the user in or out of weekly GitHub Doctor progress digests (2.F8).
 */
router.post('/digest-preference', requireAuth, (req, res) => {
  const optIn = Boolean(req.body?.optIn);
  const numericUserId = Number(req.user.id);
  const unsubToken = crypto.randomBytes(16).toString('hex');
  db.prepare('UPDATE users SET digest_opt_in = ?, digest_unsub_token = COALESCE(digest_unsub_token, ?) WHERE id = ?').run(
    optIn ? 1 : 0,
    unsubToken,
    numericUserId
  );
  const userRow = db.prepare('SELECT digest_unsub_token FROM users WHERE id = ?').get(numericUserId);
  return res.json({
    optIn,
    unsubscribeUrl: userRow?.digest_unsub_token
      ? `/api/github/digest-unsubscribe/${userRow.digest_unsub_token}`
      : null,
  });
});

/**
 * GET /api/github/digest-unsubscribe/:token
 * One-click unsubscribe endpoint for weekly digest emails.
 */
router.get('/digest-unsubscribe/:token', (req, res) => {
  const token = String(req.params.token || '');
  const updated = db.prepare('UPDATE users SET digest_opt_in = 0 WHERE digest_unsub_token = ?').run(token);
  if (!updated.changes) {
    return res.status(404).send('Invalid or expired unsubscribe link.');
  }
  return res.send('You have been unsubscribed from BugBuster Lab weekly progress digests.');
});

export default router;
