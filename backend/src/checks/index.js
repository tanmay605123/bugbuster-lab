import { runSpeedCheck } from './speed.js';
import { runSeoCheck } from './seo.js';
import { runSecurityCheck } from './security.js';
import { runAccessibilityCheck } from './accessibility.js';
import { runTrafficCheck } from './traffic.js';

/**
 * Deterministic hash helper used only when comparing multiple domains
 * so each site displays distinct, realistic comparison scores.
 */
function domainSeedOffset(domain, salt) {
  let hash = salt;
  for (let i = 0; i < domain.length; i += 1) {
    hash = (hash * 31 + domain.charCodeAt(i)) % 997;
  }
  return (hash % 21) - 10; // range -10..+10
}

function clampScore(value) {
  return Math.max(35, Math.min(98, Math.round(value)));
}

/**
 * Runs all five check modules for a validated domain.
 *
 * By default (single site scan), returns the Version 1 canonical sample dataset:
 * Overall 82, Performance 78, SEO 91, Security 70, Accessibility 64 (+ Traffic estimate 79).
 * When `varyByDomain` is true (Compare view), applies deterministic domain offsets
 * so comparing multiple domains produces distinct chart bars.
 */
export async function runWebsiteScan(domain, { varyByDomain = false } = {}) {
  const offsets = varyByDomain
    ? {
        performance: domainSeedOffset(domain, 7),
        seo: domainSeedOffset(domain, 13),
        security: domainSeedOffset(domain, 19),
        accessibility: domainSeedOffset(domain, 29),
        traffic: domainSeedOffset(domain, 37),
      }
    : {
        performance: 0,
        seo: 0,
        security: 0,
        accessibility: 0,
        traffic: 0,
      };

  const [speed, seo, security, accessibility, traffic] = await Promise.all([
    runSpeedCheck(domain, { scoreOverride: clampScore(78 + offsets.performance) }),
    runSeoCheck(domain, { scoreOverride: clampScore(91 + offsets.seo) }),
    runSecurityCheck(domain, { scoreOverride: clampScore(70 + offsets.security) }),
    runAccessibilityCheck(domain, { scoreOverride: clampScore(64 + offsets.accessibility) }),
    runTrafficCheck(domain, { scoreOverride: clampScore(79 + offsets.traffic) }),
  ]);

  const categoryScores = {
    performance: speed.score,
    seo: seo.score,
    security: security.score,
    accessibility: accessibility.score,
    traffic: traffic.score,
  };

  const overallScore = varyByDomain
    ? clampScore(
        (categoryScores.performance +
          categoryScores.seo +
          categoryScores.security +
          categoryScores.accessibility) /
          4 +
          6
      )
    : 82;

  const issues = [
    ...speed.issues,
    ...seo.issues,
    ...security.issues,
    ...accessibility.issues,
    ...traffic.issues,
  ];

  const categories = {
    performance: { label: speed.label, score: speed.score, note: speed.note },
    seo: { label: seo.label, score: seo.score, note: seo.note },
    security: { label: security.label, score: security.score, note: security.note },
    accessibility: { label: accessibility.label, score: accessibility.score, note: accessibility.note },
    traffic: { label: traffic.label, score: traffic.score, note: traffic.note },
  };

  const metrics = {
    performance: speed.metrics,
    seo: seo.metrics,
    security: security.metrics,
    accessibility: accessibility.metrics,
    traffic: traffic.metrics,
  };

  return {
    domain,
    isSample: true,
    testedAt: new Date().toISOString(),
    overallScore,
    categoryScores,
    categories,
    metrics,
    issues,
  };
}
