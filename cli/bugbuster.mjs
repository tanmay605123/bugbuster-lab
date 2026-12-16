#!/usr/bin/env node
/**
 * BugBuster Lab CLI
 * Usage:
 *   npx bugbuster scan https://example.com --threshold 80
 *   npx bugbuster github torvalds --threshold 75
 */
const args = process.argv.slice(2);
const command = args[0];
const target = args[1];

const getFlag = (name, fallback) => {
  const idx = args.indexOf(name);
  return idx !== -1 && args[idx + 1] ? args[idx + 1] : fallback;
};

if (!command || !target || !['scan', 'github'].includes(command)) {
  console.log('Usage:\n  bugbuster scan <url> [--threshold 80] [--api https://bugbuster-lab.vercel.app]\n  bugbuster github <username> [--threshold 75]');
  process.exit(1);
}

const apiBase = (getFlag('--api', process.env.BUGBUSTER_API_URL || 'https://bugbuster-lab.vercel.app')).replace(/\/$/, '');
const threshold = Number(getFlag('--threshold', '70'));
const apiKey = process.env.BUGBUSTER_API_KEY || '';

const endpoint = command === 'github' ? `${apiBase}/api/v1/scan/github` : `${apiBase}/api/v1/scan/website`;
const body = command === 'github' ? { username: target } : { url: target };

try {
  const res = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(apiKey ? { 'X-API-Key': apiKey } : {}),
    },
    body: JSON.stringify(body),
  });
  const data = await res.json();
  if (!res.ok) {
    console.error(`BugBuster error (${res.status}):`, data.error || 'Scan failed');
    process.exit(1);
  }
  console.log(`Target: ${data.domain || data.username}`);
  console.log(`Overall Score: ${data.overallScore}/100 (threshold: ${threshold})`);
  if (data.plainSummary) console.log(data.plainSummary);
  if (data.overallScore < threshold) {
    console.error(`FAIL: Score ${data.overallScore} is below threshold ${threshold}.`);
    process.exit(1);
  }
  console.log('PASS: Threshold satisfied.');
} catch (err) {
  console.error('CLI request failed:', err.message);
  process.exit(1);
}
