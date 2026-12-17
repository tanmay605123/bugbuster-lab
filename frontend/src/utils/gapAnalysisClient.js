import roleProfiles from '../../../data/role-profiles/roles.json' with { type: 'json' };
import { normalizeRoleLabel, normalizeRolesList } from './targetRoles.js';

const PROJECT_IDEAS_BY_ROLE = {
  Frontend: [
    {
      title: 'Accessible Design System & Component Kit',
      why: 'Proves WCAG 2.2 AA rigor, keyboard navigation, and reusable component architecture.',
      stack: ['TypeScript', 'React', 'CSS Modules', 'Vitest'],
      scope1Week: 'Build 6 accessible primitives (Button, Dialog, Tabs, Toast) with focus rings.',
      scope4Weeks: 'Add interactive playground, dark/light tokens, CI checks, and npm package release.',
      readmeOutline: ['# Component Kit', '## Accessibility Guarantees', '## Live Demo', '## Usage', '## Tests'],
    },
    {
      title: 'Core Web Vitals Telemetry Dashboard',
      why: 'Demonstrates LCP/INP/CLS measurement and performance bottleneck diagnosis.',
      stack: ['React', 'Vite', 'Chart.js', 'Web Vitals API'],
      scope1Week: 'Capture browser LCP, INP, and CLS metrics with waterfall charts.',
      scope4Weeks: 'Add route comparisons and Markdown export summaries.',
      readmeOutline: ['# CWV Telemetry', '## Live Demo', '## Metrics Tracked', '## Setup'],
    },
    {
      title: 'Offline-Ready Collaborative Board',
      why: 'Shows resilient client storage, responsive mobile UI, and clean state architecture.',
      stack: ['React', 'IndexedDB', 'Playwright'],
      scope1Week: 'Build responsive kanban board persisted in IndexedDB.',
      scope4Weeks: 'Add keyboard reordering, JSON export, and E2E tests.',
      readmeOutline: ['# Offline Board', '## Architecture', '## Screenshots', '## Testing'],
    },
  ],
  Backend: [
    {
      title: 'Sliding-Window API Rate Limiter Proxy',
      why: 'Shows concurrency control, HTTP header design, and load-test benchmarks.',
      stack: ['Node.js', 'Express', 'SQLite / Redis', 'Docker'],
      scope1Week: 'Implement per-IP & per-API-key token bucket middleware.',
      scope4Weeks: 'Add Docker Compose setup, benchmark script, and CI test workflow.',
      readmeOutline: ['# Rate Limiter Proxy', '## API Design', '## Benchmarks', '## Docker Setup'],
    },
    {
      title: 'Signed Webhook Delivery & Retry Worker',
      why: 'Demonstrates idempotency keys, exponential backoff, HMAC verification, and clean SQLite persistence.',
      stack: ['Python / FastAPI or Node', 'SQLite/PostgreSQL', 'HMAC-SHA256'],
      scope1Week: 'Queue webhook events, sign payloads, and retry failed deliveries.',
      scope4Weeks: 'Add dead-letter inspection endpoints and integration test suite.',
      readmeOutline: ['# Webhook Engine', '## Architecture', '## Retry Semantics', '## Test Suite'],
    },
    {
      title: 'Production Health & Audit API Starter',
      why: 'Proves REST contracts, Zod input validation, parameterized SQL, and security headers.',
      stack: ['TypeScript', 'Express', 'Zod', 'SQLite'],
      scope1Week: 'Scaffold Zod-validated endpoints and parameterized SQLite queries.',
      scope4Weeks: 'Add OpenAPI docs, GitHub Actions CI, and SemVer release tag.',
      readmeOutline: ['# API Starter', '## Endpoints', '## Security Posture', '## CI Setup'],
    },
  ],
};

export function computeGapAnalysisClient(report = {}, rolesInput, seniorityInput, savedTasksMap = {}) {
  const roles = normalizeRolesList(rolesInput || report.targetRoles, report.targetRole);
  const primaryRole = normalizeRoleLabel(roles[0] || 'Full-stack');
  const seniority = ['Student', 'Junior', 'Mid'].includes(seniorityInput)
    ? seniorityInput
    : report.seniority || 'Junior';

  const roleDef = roleProfiles[primaryRole] || roleProfiles['Full-stack'] || {
    expectedLanguages: [],
    expectedTopics: [],
    expectedSignals: [],
  };

  const repos = Array.isArray(report.repos) ? report.repos : [];
  const bioLower = String(report.profile?.bio || '').toLowerCase();
  const langsProven = Array.from(new Set((report.languageBreakdown || []).map((l) => l.language).filter(Boolean)));
  const langsProvenLower = langsProven.map((l) => l.toLowerCase());
  const repoTopicsLower = new Set(repos.flatMap((r) => (r.topics || []).map((t) => String(t).toLowerCase())));

  const claimedInBio = [...(roleDef.expectedLanguages || []), ...(roleDef.expectedTopics || [])].filter((kw) =>
    bioLower.includes(kw.toLowerCase())
  );

  const provenSkills = [];
  const claimedNotProven = [];
  for (const lang of roleDef.expectedLanguages || []) {
    const low = lang.toLowerCase();
    if (langsProvenLower.includes(low) || repoTopicsLower.has(low)) provenSkills.push(lang);
    else if (claimedInBio.some((c) => c.toLowerCase() === low)) claimedNotProven.push(`${lang} (in bio, missing repo evidence)`);
  }
  for (const topic of (roleDef.expectedTopics || []).slice(0, 6)) {
    const low = topic.toLowerCase();
    if (repoTopicsLower.has(low)) provenSkills.push(`#${topic}`);
    else if (claimedInBio.some((c) => c.toLowerCase() === low)) claimedNotProven.push(`${topic} (in bio, missing repo evidence)`);
  }

  const hasTests = repos.some((r) => r.hasTests);
  const hasCi = repos.some((r) => r.hasCi);
  const hasDemo = repos.some((r) => r.homepage || r.hasPages);
  const avgReadme = repos.length ? Math.round(repos.reduce((s, r) => s + (r.readmeScore || 0), 0) / repos.length) : 0;
  const hasSecurityDocs = repos.some((r) => r.hasSecurityMd || r.hasDependabot);
  const hasLicenses = repos.some((r) => Boolean(r.license));
  const hasGitignoreAll = repos.length > 0 && repos.every((r) => r.hasGitignore);
  const hasReleases = repos.some((r) => (r.releasesCount || 0) > 0);
  const hasTopics = repos.some((r) => (r.topics || []).length >= 2);

  const signalStatusMap = {
    liveDemo: hasDemo,
    screenshots: avgReadme >= 72,
    tests: hasTests,
    ci: hasCi,
    readme: avgReadme >= 68,
    securityDocs: hasSecurityDocs,
    license: hasLicenses,
    gitignore: hasGitignoreAll,
    releases: hasReleases,
    topics: hasTopics,
  };

  let earnedWeight = 0;
  let totalWeight = 0;
  const gaps = [];
  for (const sig of roleDef.expectedSignals || []) {
    const weight = Number(sig.weight || 10);
    totalWeight += weight;
    if (signalStatusMap[sig.key]) {
      earnedWeight += weight;
    } else {
      gaps.push({
        key: sig.key,
        label: sig.label,
        impact: weight >= 18 ? 'High' : weight >= 12 ? 'Medium' : 'Low',
        pointsImpact: weight,
      });
    }
  }
  gaps.sort((a, b) => b.pointsImpact - a.pointsImpact);

  const langBonus = provenSkills.length > 0 ? 12 : 0;
  const roleFitScore = Math.max(
    10,
    Math.min(100, (totalWeight > 0 ? Math.round((earnedWeight / totalWeight) * 88) : 50) + langBonus)
  );

  const noCriticalSecrets =
    (report.secretFindings || []).filter((f) => f.status !== 'false_positive' && f.status !== 'resolved').length === 0;
  const profileReadmeDone = Boolean(report.profileReadmeAnalysis?.exists);
  const describedCount = repos.filter((r) => r.description && r.description.trim().length >= 8).length;

  const roadmapTasks = [
    { taskKey: 'w1-secrets', week: 1, duration: '30 min', title: 'Resolve any leaked secrets or exposed .env files cleanly', autoVerified: noCriticalSecrets },
    { taskKey: 'w1-profile-readme', week: 1, duration: '45 min', title: `Create a tailored ${primaryRole} Profile README`, autoVerified: profileReadmeDone },
    { taskKey: 'w2-descriptions-topics', week: 2, duration: '35 min', title: 'Add descriptions, topics & MIT/Apache LICENSE to top repos', autoVerified: repos.length > 0 && describedCount >= Math.min(3, repos.length) && hasLicenses },
    { taskKey: 'w2-readme-visuals', week: 2, duration: '50 min', title: 'Upgrade top 2 repo READMEs with Install steps & Screenshots', autoVerified: avgReadme >= 70 },
    { taskKey: 'w3-tests-ci', week: 3, duration: '60 min', title: `Add automated tests + CI workflow for ${primaryRole}`, autoVerified: hasTests && hasCi },
    { taskKey: 'w3-security-hygiene', week: 3, duration: '30 min', title: 'Add .gitignore, SECURITY.md & Dependabot config', autoVerified: hasGitignoreAll && hasSecurityDocs },
    { taskKey: 'w4-live-demo', week: 4, duration: '45 min', title: 'Deploy a live demo URL or tagged release on your flagship project', autoVerified: hasDemo || hasReleases },
    { taskKey: 'w4-portfolio-case-study', week: 4, duration: '40 min', title: 'Turn top repo into a portfolio case study + pin top 6 repos', autoVerified: Boolean(savedTasksMap['w4-portfolio-case-study']) },
  ].map((t) => ({
    ...t,
    completed: Boolean(t.autoVerified || savedTasksMap[t.taskKey]),
  }));

  return {
    roles,
    seniority,
    roleFitScore,
    roleSummary: roleDef.summary || '',
    provenSkills: Array.from(new Set(provenSkills)),
    claimedNotProven,
    gaps,
    projectIdeas: PROJECT_IDEAS_BY_ROLE[primaryRole] || PROJECT_IDEAS_BY_ROLE.Backend,
    roadmapTasks,
  };
}
