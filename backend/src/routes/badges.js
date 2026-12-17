import express from 'express';
import db from '../db.js';
import { optionalAuth, requireAuth } from '../middleware/auth.js';
import { parseAndValidateGitHubUsername } from '../utils/githubUsername.js';
import { normalizeAndValidateDomain } from '../utils/domain.js';

const router = express.Router();

function escXml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function renderBadgeSvg(label, value, color) {
  const safeLabel = escXml(label);
  const safeValue = escXml(value);
  const leftW = Math.max(76, safeLabel.length * 7.2 + 18);
  const rightW = Math.max(58, safeValue.length * 7.4 + 18);
  const totalW = Math.round(leftW + rightW);

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${totalW}" height="24" role="img" aria-label="${safeLabel}: ${safeValue}">
  <linearGradient id="bb-g" x2="0" y2="100%">
    <stop offset="0" stop-color="#fff" stop-opacity=".12"/>
    <stop offset="1" stop-opacity=".12"/>
  </linearGradient>
  <clipPath id="bb-c">
    <rect width="${totalW}" height="24" rx="6" fill="#fff"/>
  </clipPath>
  <g clip-path="url(#bb-c)">
    <rect width="${leftW}" height="24" fill="#0F172A"/>
    <rect x="${leftW}" width="${rightW}" height="24" fill="${color}"/>
    <rect width="${totalW}" height="24" fill="url(#bb-g)"/>
  </g>
  <g fill="#fff" text-anchor="middle" font-family="Inter,Verdana,Geneva,sans-serif" font-size="11.5" font-weight="600">
    <text x="${leftW / 2}" y="16">${safeLabel}</text>
    <text x="${leftW + rightW / 2}" y="16" font-weight="700">${safeValue}</text>
  </g>
</svg>`;
}

export function renderShareCardSvg({
  username = 'developer',
  score = 0,
  level = 'Growing',
  strengths = [],
} = {}) {
  const safeUser = escXml(username);
  const safeLevel = escXml(level);
  const clamped = Math.max(0, Math.min(100, Number(score) || 0));
  const r = 74;
  const circ = 2 * Math.PI * r;
  const offset = circ - (clamped / 100) * circ;
  const safeStrengths = (strengths.length ? strengths : ['Verified public repositories', 'Consistent engineering signal', 'BugBuster Lab audited'])
    .slice(0, 3)
    .map((s) => escXml(String(s).slice(0, 62)));

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630" role="img" aria-label="BugBuster Lab GitHub Score card for ${safeUser}">
  <defs>
    <linearGradient id="bgGrad" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#0F172A"/>
      <stop offset="55%" stop-color="#1E1B4B"/>
      <stop offset="100%" stop-color="#312E81"/>
    </linearGradient>
  </defs>
  <rect width="1200" height="630" fill="url(#bgGrad)"/>
  <circle cx="950" cy="315" r="140" fill="none" stroke="rgba(255,255,255,0.12)" stroke-width="22"/>
  <circle cx="950" cy="315" r="${r * 1.85}" fill="none" stroke="#818CF8" stroke-width="18" stroke-linecap="round"
    stroke-dasharray="${circ * 1.85}" stroke-dashoffset="${offset * 1.85}" transform="rotate(-90 950 315)"/>
  <text x="950" y="328" text-anchor="middle" fill="#FFFFFF" font-family="Inter,Arial,sans-serif" font-size="76" font-weight="800">${clamped}</text>
  <text x="950" y="370" text-anchor="middle" fill="#C7D2FE" font-family="Inter,Arial,sans-serif" font-size="22" font-weight="600">/ 100</text>
  <text x="88" y="110" fill="#818CF8" font-family="Inter,Arial,sans-serif" font-size="24" font-weight="700">BUGBUSTER LAB · GITHUB DOCTOR</text>
  <text x="88" y="182" fill="#FFFFFF" font-family="Inter,Arial,sans-serif" font-size="54" font-weight="800">@${safeUser}</text>
  <rect x="88" y="214" width="260" height="44" rx="22" fill="rgba(99,102,241,0.35)"/>
  <text x="218" y="244" text-anchor="middle" fill="#E0E7FF" font-family="Inter,Arial,sans-serif" font-size="22" font-weight="700">${safeLevel}</text>
  <text x="88" y="330" fill="#CBD5E1" font-family="Inter,Arial,sans-serif" font-size="22" font-weight="700">Top Profile Highlights</text>
  <text x="88" y="382" fill="#F8FAFC" font-family="Inter,Arial,sans-serif" font-size="24">✓ ${safeStrengths[0] || ''}</text>
  <text x="88" y="428" fill="#F8FAFC" font-family="Inter,Arial,sans-serif" font-size="24">✓ ${safeStrengths[1] || ''}</text>
  <text x="88" y="474" fill="#F8FAFC" font-family="Inter,Arial,sans-serif" font-size="24">✓ ${safeStrengths[2] || ''}</text>
  <text x="88" y="560" fill="#94A3B8" font-family="Inter,Arial,sans-serif" font-size="20">bugbuster-lab.vercel.app · Public GitHub signal estimate</text>
</svg>`;
}

function scoreColor(score) {
  if (score >= 85) return '#16A34A';
  if (score >= 65) return '#4F46E5';
  if (score >= 45) return '#D97706';
  return '#DC2626';
}

router.get('/github/:username/card.svg', (req, res) => {
  const check = parseAndValidateGitHubUsername(req.params.username);
  res.setHeader('Content-Type', 'image/svg+xml; charset=utf-8');
  res.setHeader('Cache-Control', 'public, max-age=86400');
  res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
  if (!check.valid) {
    return res.send(renderShareCardSvg({ username: 'invalid', score: 0, level: 'Getting started' }));
  }
  const row = db
    .prepare(
      'SELECT username, overall_score, developer_level, recruiter_view_json, report_json FROM github_reports WHERE username = ? AND is_public = 1 ORDER BY created_at DESC LIMIT 1'
    )
    .get(check.username);
  if (!row) {
    return res.send(renderShareCardSvg({ username: check.username, score: 0, level: 'Getting started' }));
  }
  let strengths = [];
  try {
    const rv = row.recruiter_view_json ? JSON.parse(row.recruiter_view_json) : JSON.parse(row.report_json || '{}').recruiterView;
    strengths = (rv?.strengths || []).map((s) => s.title);
  } catch {
    strengths = [];
  }
  return res.send(
    renderShareCardSvg({
      username: row.username,
      score: row.overall_score,
      level: row.developer_level,
      strengths,
    })
  );
});

router.get('/github/:username/status', optionalAuth, (req, res) => {
  const raw = req.params.username.replace(/\.svg$/i, '');
  const check = parseAndValidateGitHubUsername(raw);
  if (!check.valid) return res.status(400).json({ error: check.error });
  const pref = db.prepare('SELECT opt_in FROM badge_opt_ins WHERE username = ?').get(check.username);
  return res.json({ username: check.username, optIn: Boolean(pref?.opt_in) });
});

router.post('/github/:username/opt-in', requireAuth, (req, res) => {
  const raw = req.params.username.replace(/\.svg$/i, '');
  const check = parseAndValidateGitHubUsername(raw);
  if (!check.valid) return res.status(400).json({ error: check.error });
  const optIn = Boolean(req.body?.optIn);

  const oauthRow = db.prepare('SELECT github_login FROM github_oauth_tokens WHERE user_id = ?').get(Number(req.user.id));
  const ownerMatches =
    oauthRow?.github_login && oauthRow.github_login.toLowerCase() === check.username.toLowerCase();
  const hasOwnedReport = db
    .prepare('SELECT id FROM github_reports WHERE username = ? AND user_id = ? LIMIT 1')
    .get(check.username, Number(req.user.id));

  if (!ownerMatches && !hasOwnedReport) {
    return res.status(403).json({
      error: 'You can only enable or disable embeddable score badges for your own GitHub account.',
    });
  }

  db.prepare(
    `INSERT INTO badge_opt_ins (username, user_id, opt_in, updated_at)
     VALUES (?, ?, ?, datetime('now'))
     ON CONFLICT(username) DO UPDATE SET opt_in = excluded.opt_in, updated_at = datetime('now')`
  ).run(check.username, Number(req.user.id), optIn ? 1 : 0);

  return res.json({ username: check.username, optIn });
});

router.get('/github/:username', (req, res) => {
  const raw = req.params.username.replace(/\.svg$/i, '');
  const check = parseAndValidateGitHubUsername(raw);
  res.setHeader('Content-Type', 'image/svg+xml; charset=utf-8');
  res.setHeader('Cache-Control', 'public, max-age=86400');
  res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');

  if (!check.valid) {
    return res.send(renderBadgeSvg('GitHub Score', 'invalid', '#64748B'));
  }

  const pref = db.prepare('SELECT opt_in FROM badge_opt_ins WHERE username = ?').get(check.username);
  const isSampleUser = check.username === 'octocat-demo';
  if (!isSampleUser && !pref?.opt_in) {
    return res.send(renderBadgeSvg('GitHub Score', 'opt-in disabled', '#64748B'));
  }

  const row = db
    .prepare(
      'SELECT overall_score FROM github_reports WHERE username = ? AND is_public = 1 ORDER BY created_at DESC LIMIT 1'
    )
    .get(check.username);

  if (!row) {
    return res.send(renderBadgeSvg('GitHub Score', 'not scanned', '#4F46E5'));
  }

  return res.send(renderBadgeSvg('GitHub Score', `${row.overall_score}/100`, scoreColor(row.overall_score)));
});

router.get('/website/:domain', (req, res) => {
  const raw = req.params.domain.replace(/\.svg$/i, '');
  const check = normalizeAndValidateDomain(raw);
  res.setHeader('Content-Type', 'image/svg+xml; charset=utf-8');
  res.setHeader('Cache-Control', 'public, max-age=86400');
  res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');

  if (!check.valid) {
    return res.send(renderBadgeSvg('BugBuster Score', 'invalid', '#64748B'));
  }

  const row = db
    .prepare(
      'SELECT overall_score FROM reports WHERE domain = ? AND is_public = 1 ORDER BY created_at DESC LIMIT 1'
    )
    .get(check.domain);

  if (!row) {
    return res.send(renderBadgeSvg('BugBuster Score', 'not scanned', '#4F46E5'));
  }

  return res.send(renderBadgeSvg('BugBuster Score', `${row.overall_score}/100`, scoreColor(row.overall_score)));
});

export default router;
