import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

import {
  redactSecretFindingsForPublicScan,
  scanTextForSecrets,
  stripSecretsFromText,
} from '../backend/src/github/secretScanner.js';
import { computeRecruiterView } from '../backend/src/github/recruiterView.js';
import { computeGapAnalysisAndRoadmap } from '../backend/src/github/gapAnalysis.js';
import { computeRecruiterViewClient } from '../frontend/src/utils/recruiterScoring.js';
import { renderBadgeSvg, renderShareCardSvg } from '../backend/src/routes/badges.js';
import { buildSampleGitHubReport } from '../backend/src/github/seedData.js';
import db from '../backend/src/db.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const frontendPkg = path.join(rootDir, 'frontend', 'package.json');
const requireFromFrontend = createRequire(frontendPkg);
const esbuild = requireFromFrontend('esbuild');
const React = requireFromFrontend('react');
const { renderToStaticMarkup } = requireFromFrontend('react-dom/server');
const { MemoryRouter } = requireFromFrontend('react-router-dom');

function loadJsxComponent(relPath) {
  const absPath = path.join(rootDir, relPath);
  const res = esbuild.buildSync({
    entryPoints: [absPath],
    write: false,
    bundle: true,
    platform: 'node',
    format: 'cjs',
    jsx: 'automatic',
    nodePaths: [path.join(rootDir, 'frontend', 'node_modules')],
    external: ['react', 'react-dom', 'react/jsx-runtime', 'react-router-dom'],
  });
  const mod = { exports: {} };
  const fn = new Function('require', 'module', 'exports', res.outputFiles[0].text);
  fn(requireFromFrontend, mod, mod.exports);
  return mod.exports.default || mod.exports;
}

test('secretScanner classifies placeholders as Medium, live keys as Critical, and strips secrets before AI', () => {
  const liveKey = 'sk-proj-' + 'Kx8mP9qR7wT2vY4zN6bC3fH5jL9dS1aQz';
  const placeholderKey = 'sk-proj-' + 'your_example_placeholder_key_abcdef';

  const liveFindings = scanTextForSecrets(`OPENAI_API_KEY=${liveKey}`, 'app/config.py');
  assert.equal(liveFindings.length, 1);
  assert.equal(liveFindings[0].provider, 'OpenAI');
  assert.equal(liveFindings[0].severity, 'Critical');
  assert.equal(liveFindings[0].maskedPreview, 'sk-p****1aQz');
  assert.equal(JSON.stringify(liveFindings).includes(liveKey), false);

  const placeholderFindings = scanTextForSecrets(`OPENAI_API_KEY=${placeholderKey}`, '.env.dev');
  assert.equal(placeholderFindings.length, 1);
  assert.equal(placeholderFindings[0].severity, 'Medium');

  const sanitizedPrompt = stripSecretsFromText(`Connect with key ${liveKey} now`);
  assert.equal(sanitizedPrompt.includes(liveKey), false);
  assert.ok(sanitizedPrompt.includes('****'));
});

test('public-scan guardrails hide filePath & maskedPreview for another account', () => {
  const rawFindings = [
    {
      id: 'f-1',
      repo: 'payments-api',
      filePath: 'src/secrets.ts',
      maskedPreview: 'sk_l****99zz',
      lineNumber: 18,
      severity: 'Critical',
      status: 'open',
    },
  ];

  const redacted = redactSecretFindingsForPublicScan(rawFindings, false);
  assert.equal(redacted.length, 1);
  assert.equal(redacted[0].redactedPublicNotice, true);
  assert.equal(redacted[0].filePath, undefined);
  assert.equal(redacted[0].maskedPreview, undefined);
  assert.equal(redacted[0].summaryText, 'A possible exposed credential was detected in payments-api.');

  const ownerView = redactSecretFindingsForPublicScan(rawFindings, true);
  assert.equal(ownerView[0].maskedPreview, 'sk_l****99zz');
  assert.equal(ownerView[0].filePath, 'src/secrets.ts');
});

test('role selector & seniority recompute Hireability and Role Fit deterministically without GitHub API fetch', () => {
  const sample = buildSampleGitHubReport();
  const backendJunior = computeRecruiterView(sample, ['Backend'], 'Junior');
  const embeddedMid = computeRecruiterView(sample, ['Embedded/Robotics'], 'Mid');
  const clientBackend = computeRecruiterViewClient(sample, ['Backend'], 'Junior');

  assert.equal(backendJunior.role, 'Backend');
  assert.equal(embeddedMid.role, 'Embedded/Robotics');
  assert.equal(backendJunior.hireability, clientBackend.hireability);
  assert.notEqual(backendJunior.subScores.skillEvidence, embeddedMid.subScores.skillEvidence);

  const gapBackend = computeGapAnalysisAndRoadmap(sample, ['Backend'], 'Junior', { 'w1-profile-readme': true });
  const gapEmbedded = computeGapAnalysisAndRoadmap(sample, ['Embedded/Robotics'], 'Student', {});
  assert.ok(gapBackend.roleFitScore >= 10 && gapBackend.roleFitScore <= 100);
  assert.equal(gapBackend.projectIdeas.length, 3);
  assert.ok(gapBackend.roadmapTasks.find((t) => t.taskKey === 'w1-profile-readme')?.completed);
  assert.notEqual(gapBackend.gaps[0]?.label, gapEmbedded.gaps[0]?.label);
});

test('SVG badge & 1200x630 share card generator escape XML and produce valid markup', () => {
  const badge = renderBadgeSvg('GitHub Score', '92/100', '#16A34A');
  assert.ok(badge.includes('<svg'));
  assert.ok(badge.includes('92/100'));

  const card = renderShareCardSvg({
    username: 'octo<script>',
    score: 88,
    level: 'Standout',
    strengths: ['Clean backend CI', 'Strong docs', 'Active cadence'],
  });
  assert.ok(card.includes('width="1200" height="630"'));
  assert.equal(card.includes('<script>'), false);
  assert.ok(card.includes('&lt;script&gt;'));
});

test('SQLite schema contains Part 2 signature tables and persists stepper progress', () => {
  const tables = db
    .prepare("SELECT name FROM sqlite_master WHERE type='table'")
    .all()
    .map((r) => r.name);
  for (const required of ['secret_findings', 'roadmap_tasks', 'badge_opt_ins', 'leaderboards']) {
    assert.ok(tables.includes(required), `Missing table: ${required}`);
  }

  db.prepare(
    `INSERT OR REPLACE INTO secret_findings (
      id, report_token, username, repo, file_path, provider, secret_type, severity, masked_preview, steps_done
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    'test-finding-persist',
    'tok-1',
    'testuser',
    'demo-repo',
    '.env',
    'OpenAI',
    'OpenAI API Key',
    'Critical',
    'sk-a****z991',
    JSON.stringify([{ stepNumber: 1, title: 'Rotate', done: true }])
  );
  const loaded = db.prepare('SELECT masked_preview, steps_done FROM secret_findings WHERE id = ?').get('test-finding-persist');
  assert.equal(loaded.masked_preview, 'sk-a****z991');
  assert.equal(JSON.parse(loaded.steps_done)[0].done, true);
  db.prepare('DELETE FROM secret_findings WHERE id = ?').run('test-finding-persist');
});

test('Component DOM test: MaskedSecretBox renders masked preview only and RescueStepper reflects persisted progress', () => {
  const MaskedSecretBox = loadJsxComponent('frontend/src/components/security/MaskedSecretBox.jsx');
  const rawSecretThatMustNotExist = 'sk-proj-NEVER_RENDER_THIS_IN_DOM_999999';
  const html = renderToStaticMarkup(
    React.createElement(MaskedSecretBox, {
      maskedPreview: 'sk-p****9999',
      filePath: 'src/config.js',
      lineNumber: 12,
    })
  );
  assert.ok(html.includes('sk-p****9999'));
  assert.ok(html.includes('src/config.js:12'));
  assert.equal(html.includes(rawSecretThatMustNotExist), false);

  const RescueStepper = loadJsxComponent('frontend/src/components/security/RescueStepper.jsx');
  const stepperHtml = renderToStaticMarkup(
    React.createElement(RescueStepper, {
      finding: {
        id: 'sec-1',
        username: 'octo',
        repo: 'api',
        filePath: '.env',
        provider: 'Stripe',
        lineNumber: 2,
        steps: [
          { stepNumber: 1, title: 'Rotate or revoke the key now', done: true },
          { stepNumber: 2, title: 'Check usage logs', done: false },
          { stepNumber: 3, title: 'Remove the secret from the code', done: false },
          { stepNumber: 4, title: 'Clean the git history', done: false },
          { stepNumber: 5, title: 'Prevent it from happening again', done: false },
          { stepNumber: 6, title: 'Verify with a fresh scan', done: false },
        ],
      },
    })
  );
  assert.ok(stepperHtml.includes('1 of 6 done'));
  assert.ok(stepperHtml.includes('Check usage logs'));
});

test('Component DOM test: SecurityTab hides Start rescue on public scans of another user', () => {
  const SecurityTab = loadJsxComponent('frontend/src/components/security/SecurityTab.jsx');
  const publicReport = {
    username: 'someone-else',
    isOwner: false,
    isAccountOwner: false,
    isSample: false,
    checks: [],
    secretFindings: [
      {
        id: 'sec-pub-1',
        repo: 'public-demo',
        severity: 'Critical',
        status: 'open',
        redactedPublicNotice: true,
        summaryText: 'A possible exposed credential was detected in public-demo.',
      },
    ],
  };

  const html = renderToStaticMarkup(
    React.createElement(
      MemoryRouter,
      null,
      React.createElement(SecurityTab, {
        report: publicReport,
        CheckCardComponent: () => null,
        onGoToTab: () => {},
      })
    )
  );

  assert.ok(html.includes('Notify owner privately'));
  assert.ok(html.includes('Redacted (public scan)'));
  assert.equal(html.includes('Start rescue'), false);
});

test('Website Tester modules runSeoCheck and runAccessibilityCheck run without ReferenceErrors', async () => {
  const requireFromBackend = createRequire(path.join(rootDir, 'backend', 'package.json'));
  const cheerio = requireFromBackend('cheerio');
  const { runSeoCheck } = await import('../backend/src/checks/seo.js');
  const { runAccessibilityCheck } = await import('../backend/src/checks/accessibility.js');

  const sampleHtml = `<!doctype html><html lang="en"><head><title>Example App — Fast Auditing</title><meta name="description" content="Sample auditing website description text for testing." /></head><body><a href="#main-content" class="skip-link">Skip</a><main id="main-content"><h1>Example App</h1><p>Word count test sentence here. Another sentence for readability.</p></main></body></html>`;
  const $ = cheerio.load(sampleHtml);
  const snapshot = {
    domain: 'example.com',
    finalUrl: 'https://example.com/',
    html: sampleHtml,
    statusCode: 200,
    headers: {},
    redirectChain: [],
    $,
  };

  const [seo, a11y] = await Promise.all([runSeoCheck(snapshot), runAccessibilityCheck(snapshot)]);
  assert.equal(seo.category, 'seo');
  assert.ok(seo.score >= 15 && seo.score <= 100);
  assert.equal(a11y.category, 'accessibility');
  assert.ok(a11y.score >= 15 && a11y.score <= 100);
});
