import { loadRoleProfiles } from './recruiterView.js';
import { normalizeSeniority, normalizeTargetRoles } from './roles.js';

const ROLE_GAP_PROJECTS = {
  Frontend: [
    {
      title: 'Accessible Design System & Component Kit',
      why: 'Proves WCAG 2.2 AA rigor, keyboard navigation, and reusable component architecture.',
      stack: ['TypeScript', 'React', 'CSS Modules', 'Vitest'],
      scope1Week: 'Build 6 accessible core primitives (Button, Dialog, Tabs, Toast) with focus rings and keyboard tests.',
      scope4Weeks: 'Add interactive docs playground, dark/light tokens, CI visual checks, and npm package release.',
      readmeOutline: ['# Component Kit', '## Accessibility Guarantees', '## Live Storybook', '## Usage Examples', '## Tests'],
    },
    {
      title: 'Core Web Vitals Real-User Monitor',
      why: 'Demonstrates LCP/INP/CLS measurement and chart-driven performance diagnostics.',
      stack: ['React', 'Vite', 'Chart.js', 'Web Vitals API'],
      scope1Week: 'Capture browser LCP, INP, and CLS metrics and visualize page-load breakdown charts.',
      scope4Weeks: 'Add route comparisons, waterfall inspection tips, and exportable Markdown audit summaries.',
      readmeOutline: ['# CWV Telemetry', '## Live Demo', '## Performance Metrics Tracked', '## Setup'],
    },
    {
      title: 'Offline-Ready Collaborative Board',
      why: 'Shows resilient client storage, responsive touch layouts, and crisp state handling.',
      stack: ['React', 'IndexedDB', 'Service Workers', 'Playwright'],
      scope1Week: 'Build responsive kanban board persisted locally with offline detection banner.',
      scope4Weeks: 'Add drag-and-drop, keyboard reordering, export/import JSON, and E2E Playwright specs.',
      readmeOutline: ['# Offline Board', '## Architecture', '## Screenshots', '## E2E Testing'],
    },
  ],
  Backend: [
    {
      title: 'Sliding-Window API Rate Limiter Proxy',
      why: 'Shows concurrency control, HTTP header design, and load-test evidence hiring managers value.',
      stack: ['Node.js / Express', 'SQLite / Redis', 'Docker', 'Vitest'],
      scope1Week: 'Implement per-IP & per-API-key token bucket middleware with X-RateLimit-* headers.',
      scope4Weeks: 'Containerize with Docker Compose, add benchmark scripts, and ship automated GitHub Actions tests.',
      readmeOutline: ['# Rate Limiter Proxy', '## API Design', '## Benchmarks', '## Running with Docker', '## Security'],
    },
    {
      title: 'Signed Webhook Delivery & Retry Worker',
      why: 'Demonstrates idempotency keys, exponential backoff, HMAC verification, and clean SQLite persistence.',
      stack: ['Python / FastAPI or Node', 'PostgreSQL/SQLite', 'HMAC-SHA256'],
      scope1Week: 'Queue webhook events, sign payloads with HMAC headers, and retry failed deliveries.',
      scope4Weeks: 'Add dead-letter inspection endpoints, delivery logs, OpenAPI docs, and integration test suite.',
      readmeOutline: ['# Webhook Engine', '## Architecture Diagram', '## Retry Semantics', '## Test Suite'],
    },
    {
      title: 'Production Health & Audit API Starter',
      why: 'Proves clean REST contracts, input validation, parameterized SQL, and security headers.',
      stack: ['TypeScript', 'Express', 'Zod', 'SQLite'],
      scope1Week: 'Scaffold Zod-validated endpoints, health checks, and parameterized queries.',
      scope4Weeks: 'Add OpenAPI specification, GitHub Actions CI, SECURITY.md, and tagged SemVer release.',
      readmeOutline: ['# API Starter', '## Endpoints', '## Security Posture', '## CI Setup'],
    },
  ],
  'Embedded/Robotics': [
    {
      title: 'ROS2 / Telemetry Path Visualizer & Logger',
      why: 'Bridges firmware sensor streams with reproducible replay logs and visual inspection.',
      stack: ['C++', 'Python', 'CMake', 'Docker'],
      scope1Week: 'Publish simulated IMU/odometry messages and log timestamped CSV telemetry.',
      scope4Weeks: 'Add PID step-response plots, wiring diagram docs, simulation launch file, and build CI.',
      readmeOutline: ['# Telemetry Visualizer', '## Wiring & Hardware BOM', '## Simulation Demo', '## Build Steps'],
    },
    {
      title: 'MicroPython Sensor Node with Offline Buffer',
      why: 'Shows constrained-memory reliability, hardware documentation, and clean pinout tables.',
      stack: ['MicroPython', 'C', 'MQTT'],
      scope1Week: 'Read I2C sensor frames with circular ring-buffer fallback during Wi-Fi drops.',
      scope4Weeks: 'Document pinout schematic diagram, add hardware demo GIF, and unit test parser logic.',
      readmeOutline: ['# Sensor Node', '## Pinout Table', '## Schematic & Photos', '## Flashing Guide'],
    },
    {
      title: 'Real-Time Motor Control & Safety Watchdog',
      why: 'Demonstrates hardware fault handling, determinism, and tagged firmware builds.',
      stack: ['C++', 'RTOS / PlatformIO', 'GitHub Actions'],
      scope1Week: 'Implement deterministic control loop + emergency watchdog timeout handler.',
      scope4Weeks: 'Add host-side unit tests, automated PlatformIO CI build, and tagged v1.0 firmware release.',
      readmeOutline: ['# Watchdog Controller', '## Safety States', '## Build & Flash', '## Test Results'],
    },
  ],
};

function pickProjectIdeas(primaryRole) {
  if (ROLE_GAP_PROJECTS[primaryRole]) return ROLE_GAP_PROJECTS[primaryRole];
  if (primaryRole === 'AI/ML' || primaryRole === 'Data') {
    return [
      {
        title: 'Reproducible Model & Pipeline Evaluator',
        why: 'Shows clean data hygiene, reproducible benchmarks, and evaluation charts recruiters trust.',
        stack: ['Python', 'Pytest', 'GitHub Actions', 'Markdown Reports'],
        scope1Week: 'Create dataset loader, baseline evaluator script, and clear reproduction README.',
        scope4Weeks: 'Add metric plots, small sample fixture dataset, pytest CI checks, and CLI entrypoint.',
        readmeOutline: ['# Model Evaluator', '## Dataset & Metrics', '## Benchmark Results', '## Reproduction'],
      },
      ...ROLE_GAP_PROJECTS.Backend.slice(0, 2),
    ];
  }
  return ROLE_GAP_PROJECTS.Backend;
}

/**
 * Computes deterministic Role-Based Gap Analysis, Skill Evidence Map, Role Fit score,
 * 3 tailored project ideas, and an auto-verified 30-day roadmap (2.F5).
 */
export function computeGapAnalysisAndRoadmap(report = {}, rolesInput, seniorityInput, savedTasksMap = {}) {
  const roles = normalizeTargetRoles(rolesInput || report.targetRoles, report.targetRole);
  const primaryRole = roles[0] || 'Full-stack';
  const seniority = normalizeSeniority(seniorityInput || report.seniority);

  const roleProfiles = loadRoleProfiles();
  const roleDef = roleProfiles[primaryRole] || roleProfiles['Full-stack'] || {
    expectedLanguages: [],
    expectedTopics: [],
    expectedSignals: [],
  };

  const repos = Array.isArray(report.repos) ? report.repos : [];
  const bioLower = String(report.profile?.bio || '').toLowerCase();
  const langsProven = Array.from(
    new Set((report.languageBreakdown || []).map((l) => l.language).filter(Boolean))
  );
  const langsProvenLower = langsProven.map((l) => l.toLowerCase());
  const repoTopicsLower = new Set(repos.flatMap((r) => (r.topics || []).map((t) => String(t).toLowerCase())));

  // Claimed vs proven skills map
  const claimedInBio = [...(roleDef.expectedLanguages || []), ...(roleDef.expectedTopics || [])].filter((kw) =>
    bioLower.includes(kw.toLowerCase())
  );

  const provenSkills = [];
  const claimedNotProven = [];

  for (const lang of roleDef.expectedLanguages || []) {
    const low = lang.toLowerCase();
    if (langsProvenLower.includes(low) || repoTopicsLower.has(low)) {
      provenSkills.push(lang);
    } else if (claimedInBio.some((c) => c.toLowerCase() === low)) {
      claimedNotProven.push(`${lang} (mentioned in bio, not yet shown in top repo languages)`);
    }
  }
  for (const topic of (roleDef.expectedTopics || []).slice(0, 6)) {
    const low = topic.toLowerCase();
    if (repoTopicsLower.has(low)) {
      provenSkills.push(`#${topic}`);
    } else if (claimedInBio.some((c) => c.toLowerCase() === low)) {
      claimedNotProven.push(`${topic} (claimed in bio, missing repo evidence)`);
    }
  }

  // Evaluate each expected signal from /data/role-profiles/roles.json
  const hasTests = repos.some((r) => r.hasTests);
  const hasCi = repos.some((r) => r.hasCi);
  const hasDemo = repos.some((r) => r.homepage || r.hasPages);
  const hasScreenshots = (report.checks || []).some(
    (c) => c.id === 'gh-brand-portfolio' && c.status === 'PASS'
  );
  const hasSecurityDocs = repos.some((r) => r.hasSecurityMd || r.hasDependabot);
  const avgReadme = repos.length
    ? Math.round(repos.reduce((s, r) => s + (r.readmeScore || 0), 0) / repos.length)
    : 0;
  const hasLicenses = repos.some((r) => Boolean(r.license));
  const hasGitignoreAll = repos.length > 0 && repos.every((r) => r.hasGitignore);
  const hasReleases = repos.some((r) => (r.releasesCount || 0) > 0);
  const hasTopics = repos.some((r) => (r.topics || []).length >= 2);

  const signalStatusMap = {
    liveDemo: hasDemo,
    screenshots: hasScreenshots || avgReadme >= 72,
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
    const met = Boolean(signalStatusMap[sig.key]);
    if (met) {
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

  const langBonus = provenSkills.length > 0 ? 12 : 0;
  const rawRoleFit = totalWeight > 0 ? Math.round((earnedWeight / totalWeight) * 88) + langBonus : 50;
  const roleFitScore = Math.max(10, Math.min(100, rawRoleFit));

  gaps.sort((a, b) => b.pointsImpact - a.pointsImpact);

  // Auto-detectable 30-day roadmap tasks (30-60 min daily bite-sized milestones)
  const noCriticalSecrets = (report.secretFindings || []).filter((f) => f.status !== 'false_positive' && f.status !== 'resolved').length === 0;
  const profileReadmeDone = Boolean(report.profileReadmeAnalysis?.exists);
  const describedCount = repos.filter((r) => r.description && r.description.trim().length >= 8).length;

  const rawTasks = [
    {
      taskKey: 'w1-secrets',
      week: 1,
      duration: '30 min',
      title: 'Resolve any leaked secrets or exposed .env files cleanly',
      autoVerified: noCriticalSecrets,
    },
    {
      taskKey: 'w1-profile-readme',
      week: 1,
      duration: '45 min',
      title: `Create a tailored ${primaryRole} Profile README with badges & project links`,
      autoVerified: profileReadmeDone,
    },
    {
      taskKey: 'w2-descriptions-topics',
      week: 2,
      duration: '35 min',
      title: 'Add concise 1-line descriptions, topics, and MIT/Apache LICENSE to top repos',
      autoVerified: repos.length > 0 && describedCount >= Math.min(3, repos.length) && hasLicenses,
    },
    {
      taskKey: 'w2-readme-visuals',
      week: 2,
      duration: '50 min',
      title: 'Upgrade top 2 repo READMEs with Install steps, Usage, and Screenshots/GIFs',
      autoVerified: avgReadme >= 70,
    },
    {
      taskKey: 'w3-tests-ci',
      week: 3,
      duration: '60 min',
      title: `Add automated tests + starter GitHub Actions CI for ${primaryRole} workflow`,
      autoVerified: hasTests && hasCi,
    },
    {
      taskKey: 'w3-security-hygiene',
      week: 3,
      duration: '30 min',
      title: 'Enable .gitignore, SECURITY.md & Dependabot version updates',
      autoVerified: hasGitignoreAll && hasSecurityDocs,
    },
    {
      taskKey: 'w4-live-demo',
      week: 4,
      duration: '45 min',
      title: 'Deploy a live demo link or tagged release on your flagship project',
      autoVerified: hasDemo || hasReleases,
    },
    {
      taskKey: 'w4-portfolio-case-study',
      week: 4,
      duration: '40 min',
      title: 'Convert your best repository into a portfolio case study + pin top 6 repos',
      autoVerified: Boolean(savedTasksMap['w4-portfolio-case-study']),
    },
  ];

  const roadmapTasks = rawTasks.map((t) => ({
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
    projectIdeas: pickProjectIdeas(primaryRole),
    roadmapTasks,
  };
}
