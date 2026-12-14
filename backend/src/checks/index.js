import { fetchPageSnapshot, resolveDomainDns } from '../utils/fetcher.js';
import { runSpeedCheck } from './speed.js';
import { runSeoCheck } from './seo.js';
import { runSecurityCheck } from './security.js';
import { runAccessibilityCheck } from './accessibility.js';
import { runFrontendCheck } from './frontend.js';
import { runTrafficCheck } from './traffic.js';

/**
 * Runs a 100% real-time live scan against the target domain:
 *   1. Parallel DNS resolution (A, AAAA, MX, TXT/SPF, DMARC) + live HTTP/HTML/Asset snapshot
 *   2. Speed, SEO, Security (live TLS + headers + DNS), Frontend Health, and Accessibility checks in parallel
 *   3. Traffic & popularity lookup (live Tranco global rank + HTML analytics detection)
 */
export async function runWebsiteScan(domain) {
  const [dnsResult, snapshot] = await Promise.all([
    resolveDomainDns(domain),
    fetchPageSnapshot(domain),
  ]);

  const [speed, seo, security, frontend, accessibility] = await Promise.all([
    runSpeedCheck(snapshot),
    runSeoCheck(snapshot),
    runSecurityCheck(snapshot, dnsResult),
    runFrontendCheck(snapshot),
    runAccessibilityCheck(snapshot),
  ]);

  const traffic = await runTrafficCheck(snapshot, seo);

  const categoryScores = {
    performance: speed.score,
    seo: seo.score,
    security: security.score,
    frontend: frontend.score,
    accessibility: accessibility.score,
    traffic: traffic.score,
  };

  // Weighted overall score across the core technical & frontend audit categories
  const overallScore = Math.round(
    speed.score * 0.25 +
      seo.score * 0.25 +
      security.score * 0.2 +
      frontend.score * 0.15 +
      accessibility.score * 0.15
  );

  const issues = [
    ...speed.issues,
    ...seo.issues,
    ...security.issues,
    ...frontend.issues,
    ...accessibility.issues,
    ...traffic.issues,
  ];

  const categories = {
    performance: { label: speed.label, score: speed.score, note: speed.note },
    seo: { label: seo.label, score: seo.score, note: seo.note },
    security: { label: security.label, score: security.score, note: security.note },
    frontend: { label: frontend.label, score: frontend.score, note: frontend.note },
    accessibility: {
      label: accessibility.label,
      score: accessibility.score,
      note: accessibility.note,
    },
    traffic: { label: traffic.label, score: traffic.score, note: traffic.note },
  };

  const metrics = {
    performance: speed.metrics,
    seo: seo.metrics,
    security: security.metrics,
    frontend: frontend.metrics,
    accessibility: accessibility.metrics,
    traffic: traffic.metrics,
  };

  return {
    domain,
    finalUrl: snapshot.finalUrl,
    httpStatus: snapshot.statusCode,
    isSample: false,
    testedAt: new Date().toISOString(),
    overallScore,
    categoryScores,
    categories,
    metrics,
    issues,
  };
}
