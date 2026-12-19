import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import * as cheerio from 'cheerio';
import chatRouter, { buildSafeReportContext, isGeminiKeyConfigured } from '../backend/src/routes/chat.js';
import { runSpeedCheck } from '../backend/src/checks/speed.js';
import { runFrontendCheck } from '../backend/src/checks/frontend.js';

function dispatchRouter(router, { method = 'GET', url = '/', body = {}, ip = '127.0.0.1' } = {}) {
  return new Promise((resolve) => {
    const req = {
      method,
      url,
      originalUrl: `/api/chat${url}`,
      path: url,
      headers: { 'content-type': 'application/json' },
      body,
      ip,
      socket: { remoteAddress: ip },
      app: { get: () => false },
    };
    const headers = {};
    const res = {
      statusCode: 200,
      setHeader(k, v) {
        headers[k.toLowerCase()] = v;
      },
      getHeader(k) {
        return headers[k.toLowerCase()];
      },
      status(code) {
        this.statusCode = code;
        return this;
      },
      json(payload) {
        resolve({ status: this.statusCode, json: payload, headers });
        return this;
      },
      send(payload) {
        resolve({ status: this.statusCode, text: payload, headers });
        return this;
      },
    };
    router.handle(req, res, (err) => {
      resolve({ status: 500, error: err?.message || 'Unhandled route error' });
    });
  });
}

test('isGeminiKeyConfigured rejects empty and placeholder keys', () => {
  const prev = process.env.GEMINI_API_KEY;
  try {
    delete process.env.GEMINI_API_KEY;
    assert.equal(isGeminiKeyConfigured(), false);
    process.env.GEMINI_API_KEY = 'your_key_here';
    assert.equal(isGeminiKeyConfigured(), false);
    process.env.GEMINI_API_KEY = 'AIzaSyTestFakeKey1234567890';
    assert.equal(isGeminiKeyConfigured(), true);
  } finally {
    if (prev === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = prev;
  }
});

test('buildSafeReportContext strips leaked secrets from website and github report payloads', () => {
  const ghSafe = buildSafeReportContext({
    mode: 'github',
    username: 'octocat',
    overallScore: 84,
    checks: [
      {
        status: 'ERROR',
        severity: 'Critical',
        category: 'security',
        title: 'Key sk-proj-1234567890abcdefghijklmnopqrstuvwxyz found in .env',
        howToFix: 'Rotate sk-proj-1234567890abcdefghijklmnopqrstuvwxyz first.',
      },
    ],
  });
  assert.equal(ghSafe.auditMode, 'github');
  assert.equal(ghSafe.issues[0].title.includes('1234567890abcdefghijklmnopqrstuvwxyz'), false);
  assert.equal(ghSafe.issues[0].howToFix.includes('1234567890abcdefghijklmnopqrstuvwxyz'), false);

  const webSafe = buildSafeReportContext({
    domain: 'example.com',
    overallScore: 91,
    issues: [{ id: 'csp', status: 'fail', impact: 'High', category: 'security', title: 'Missing CSP', howToFix: 'Add CSP' }],
  });
  assert.equal(webSafe.auditMode, 'website');
  assert.equal(webSafe.domain, 'example.com');
  assert.equal(webSafe.issues.length, 1);
});

test('/api/chat router validates message length and returns friendly 503 when key missing', async () => {
  const prev = process.env.GEMINI_API_KEY;
  delete process.env.GEMINI_API_KEY;
  try {
    const statusRes = await dispatchRouter(chatRouter, { method: 'GET', url: '/status' });
    assert.equal(statusRes.status, 200);
    assert.equal(statusRes.json.configured, false);

    const emptyRes = await dispatchRouter(chatRouter, {
      method: 'POST',
      url: '/',
      body: { message: '   ' },
    });
    assert.equal(emptyRes.status, 400);

    const tooLongRes = await dispatchRouter(chatRouter, {
      method: 'POST',
      url: '/',
      body: { message: 'x'.repeat(2005) },
    });
    assert.equal(tooLongRes.status, 400);

    const unconfiguredRes = await dispatchRouter(chatRouter, {
      method: 'POST',
      url: '/',
      body: { message: 'Explain my score', mode: 'beginner', language: 'en' },
    });
    assert.equal(unconfiguredRes.status, 503);
    assert.match(unconfiguredRes.json.error, /GEMINI_API_KEY/);
  } finally {
    if (prev !== undefined) process.env.GEMINI_API_KEY = prev;
  }
});

test('runSpeedCheck calculates digital carbon footprint and runFrontendCheck audits responsive viewports', async () => {
  const sampleHtml = `<!doctype html>
    <html lang="en">
      <head>
        <meta name="viewport" content="width=device-width, initial-scale=1.0" />
        <script src="/assets/app.js"></script>
        <link rel="stylesheet" href="/assets/app.css" />
      </head>
      <body>
        <header><nav><a href="/">Home</a></nav></header>
        <main>
          <h1>Hello BugBuster</h1>
          <p>Auditing performance, carbon emissions, accessibility, and security cleanly.</p>
          <img src="/logo.png" width="120" height="40" alt="Logo" />
        </main>
        <footer>BugBuster Lab</footer>
      </body>
    </html>`;

  const $ = cheerio.load(sampleHtml);
  const speed = await runSpeedCheck({
    domain: 'bugbuster-lab.vercel.app',
    finalUrl: 'https://bugbuster-lab.vercel.app/',
    ttfbMs: 140,
    totalMs: 420,
    htmlBytes: Buffer.byteLength(sampleHtml),
    headers: { 'content-encoding': 'br', 'cache-control': 'public, max-age=3600', 'alt-svc': 'h3=":443"' },
    $,
    assetAudit: { failedAssets: [], checkedCount: 0, totalImageBytes: 24000, brokenImages: [] },
  });
  assert.ok(speed.metrics.carbonFootprint);
  assert.equal(typeof speed.metrics.carbonFootprint.gramsCo2PerView, 'number');
  assert.ok(['A+', 'A', 'B', 'C', 'D'].includes(speed.metrics.carbonFootprint.carbonGrade));

  const frontend = await runFrontendCheck({
    domain: 'bugbuster-lab.vercel.app',
    finalUrl: 'https://bugbuster-lab.vercel.app/',
    statusCode: 200,
    html: sampleHtml,
    $,
    headers: { server: 'Vercel' },
    assetAudit: { failedAssets: [], checkedCount: 0, brokenImages: [] },
  });
  assert.ok(frontend.metrics.responsiveAudit);
  assert.equal(frontend.metrics.responsiveAudit.viewports.length, 3);
  assert.equal(frontend.metrics.responsiveAudit.viewports[0].widthPx, 375);
});

test('prerendered SEO build outputs crawlable HTML without JS-required blocker if dist exists', () => {
  const distDir = path.resolve(process.cwd(), 'frontend', 'dist');
  const speedPage = path.join(distDir, 'website-speed-test', 'index.html');
  const homePage = path.join(distDir, 'index.html');
  if (!fs.existsSync(homePage) || !fs.existsSync(speedPage)) return;

  const homeHtml = fs.readFileSync(homePage, 'utf8');
  assert.equal(homeHtml.includes('JavaScript is required'), false);
  assert.match(homeHtml, /<h1>/i);

  const speedHtml = fs.readFileSync(speedPage, 'utf8');
  assert.match(speedHtml, /FAQPage/);
  assert.match(speedHtml, /SoftwareApplication/);
  assert.ok(speedHtml.split(/\s+/).length >= 300);
});
