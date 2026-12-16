import express from 'express';
import db from '../db.js';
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

function renderBadgeSvg(label, value, color) {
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

function scoreColor(score) {
  if (score >= 85) return '#16A34A';
  if (score >= 65) return '#4F46E5';
  if (score >= 45) return '#D97706';
  return '#DC2626';
}

router.get('/github/:username', (req, res) => {
  const raw = req.params.username.replace(/\.svg$/i, '');
  const check = parseAndValidateGitHubUsername(raw);
  res.setHeader('Content-Type', 'image/svg+xml; charset=utf-8');
  res.setHeader('Cache-Control', 'public, max-age=300');
  res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');

  if (!check.valid) {
    return res.send(renderBadgeSvg('GitHub Score', 'invalid', '#64748B'));
  }

  const row = db
    .prepare(
      'SELECT overall_score, grade FROM github_reports WHERE username = ? AND is_public = 1 ORDER BY created_at DESC LIMIT 1'
    )
    .get(check.username);

  if (!row) {
    return res.send(renderBadgeSvg('GitHub Score', 'not scanned', '#4F46E5'));
  }

  return res.send(
    renderBadgeSvg('GitHub Score', `${row.overall_score}/100 (${row.grade})`, scoreColor(row.overall_score))
  );
});

router.get('/website/:domain', (req, res) => {
  const raw = req.params.domain.replace(/\.svg$/i, '');
  const check = normalizeAndValidateDomain(raw);
  res.setHeader('Content-Type', 'image/svg+xml; charset=utf-8');
  res.setHeader('Cache-Control', 'public, max-age=300');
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
