import db from '../db.js';
import { computeGitHubScores } from './scoring.js';
import { computeRecruiterView } from './recruiterView.js';

export function buildSampleGitHubReport() {
  const checks = [
    {
      id: 'gh-profile-avatar',
      category: 'profile',
      title: 'Custom profile photo is set',
      status: 'PASS',
      severity: 'Medium',
      effort: 'Low',
      estimatedPoints: 4,
      explanation: 'Profile avatar is a clear, recognizable portrait.',
      howToFix: 'Keep your profile avatar consistent across GitHub, LinkedIn, and portfolio.',
    },
    {
      id: 'gh-profile-readme',
      category: 'profile',
      title: 'Missing Profile README (octocat-demo/octocat-demo)',
      status: 'ERROR',
      severity: 'High',
      effort: 'Low',
      estimatedPoints: 9,
      explanation: 'Adding a profile README showcases your bio, stack badges, and flagship projects at the top of your GitHub profile.',
      howToFix: 'Create repository octocat-demo/octocat-demo with a tailored README.md from the AI Enhancer tab.',
      fixAction: { type: 'create_profile_readme', repo: 'octocat-demo/octocat-demo' },
    },
    {
      id: 'gh-repo-readmes',
      category: 'documentation',
      title: '2 repo(s) have weak or missing READMEs (avg 58/100)',
      status: 'WARNING',
      severity: 'High',
      effort: 'Medium',
      estimatedPoints: 10,
      explanation: 'Several projects lack installation steps, usage examples, and demo screenshots.',
      howToFix: 'Generate complete README.md files in the Enhancer studio and open a Pull Request.',
      repo: 'bugbuster-cli',
    },
    {
      id: 'gh-sec-leaked-secrets',
      category: 'security',
      title: 'No leaked API keys or committed .env files found in scanned repos',
      status: 'PASS',
      severity: 'Critical',
      effort: 'Low',
      explanation: 'Scanned file trees and recent commits with zero masked secret hits.',
      howToFix: 'Keep GitHub push protection enabled.',
    },
    {
      id: 'gh-sec-policies-dependabot',
      category: 'security',
      title: 'Missing SECURITY.md and/or Dependabot (.github/dependabot.yml)',
      status: 'WARNING',
      severity: 'Medium',
      effort: 'Low',
      estimatedPoints: 6,
      explanation: 'Dependabot automatically opens security PRs when npm or pip dependencies have CVEs.',
      howToFix: 'Add .github/dependabot.yml and SECURITY.md to active repositories.',
      repo: 'bugbuster-cli',
    },
    {
      id: 'gh-activity-90d',
      category: 'activity',
      title: 'Steady 90-day activity (44 contributions · 22 active days)',
      status: 'PASS',
      severity: 'Medium',
      effort: 'Low',
      explanation: 'Healthy weekly cadence without burnout gaps.',
      howToFix: 'Continue shipping small incremental PRs and docs updates.',
    },
    {
      id: 'gh-brand-commits',
      category: 'brand',
      title: 'Commit messages need polish (25% conventional · 3 vague commits)',
      status: 'WARNING',
      severity: 'Medium',
      effort: 'Low',
      estimatedPoints: 5,
      explanation: 'Some commits say "update" or "fix" without context.',
      howToFix: 'Use Conventional Commits like `feat: add OAuth PKCE` or `fix: mask secret preview`.',
    },
  ];

  const scoring = computeGitHubScores(checks);
  const now = Date.now();
  const cells = Array.from({ length: 91 }, (_, i) => {
    const d = new Date(now - (90 - i) * 86400_000).toISOString().slice(0, 10);
    const count = i % 4 === 0 ? 3 : i % 7 === 0 ? 5 : i % 3 === 0 ? 1 : 0;
    return { date: d, count, level: count === 0 ? 0 : count <= 1 ? 1 : count <= 3 ? 2 : 3 };
  });

  const samplePayload = {
    mode: 'github',
    isSample: true,
    shareToken: 'sample-github-octocat',
    username: 'octocat-demo',
    scanLevel: 'quick',
    targetRole: 'Full-stack',
    targetRoles: ['Full-stack', 'Backend'],
    seniority: 'Junior',
    testedAt: new Date().toISOString(),
    tokenActive: false,
    profile: {
      login: 'octocat-demo',
      name: 'Octocat Developer (Sample)',
      avatarUrl: 'https://avatars.githubusercontent.com/u/583231?v=4',
      htmlUrl: 'https://github.com/octocat',
      bio: 'Full-stack TypeScript & Python builder shipping open-source developer tools.',
      company: 'BugBuster Demo Lab',
      location: 'Bengaluru, IN',
      blog: 'https://bugbuster-lab.vercel.app',
      twitterUsername: '',
      hireable: true,
      publicRepos: 14,
      publicGists: 2,
      followers: 86,
      following: 24,
      createdAt: '2021-04-12T10:00:00Z',
      type: 'User',
    },
    profileReadmeAnalysis: { exists: false },
    overallScore: scoring.overallScore,
    grade: scoring.grade,
    developerLevel: scoring.developerLevel,
    subScores: scoring.subScores,
    topQuickWins: scoring.topQuickWins,
    plainSummary:
      'Sample GitHub Doctor report for @octocat-demo. Run any live GitHub username from the home screen to audit real repositories.',
    languageBreakdown: [
      { language: 'TypeScript', count: 6 },
      { language: 'Python', count: 4 },
      { language: 'JavaScript', count: 3 },
      { language: 'Dockerfile', count: 1 },
    ],
    heatmap: {
      source: 'sample',
      totalLast90Days: 44,
      activeDaysLast90: 22,
      longestStreakDays: 5,
      cells,
    },
    repos: [
      {
        name: 'bugbuster-cli',
        fullName: 'octocat-demo/bugbuster-cli',
        htmlUrl: 'https://github.com/octocat',
        private: false,
        description: 'CLI scanner for website headers and GitHub repo hygiene',
        language: 'TypeScript',
        stars: 42,
        forks: 7,
        topics: ['cli', 'security', 'audit'],
        homepage: 'https://bugbuster-lab.vercel.app',
        hasPages: false,
        defaultBranch: 'main',
        pushedAt: new Date().toISOString(),
        license: 'MIT',
        readmeScore: 62,
        readmeMissing: ['Screenshots or demo GIF', 'Status/tech badges'],
        hasGitignore: true,
        hasContributing: false,
        hasCodeOfConduct: false,
        hasSecurityMd: false,
        hasDependabot: false,
        hasCi: true,
        hasCodeQl: false,
        hasTemplates: false,
        hasTests: true,
        releasesCount: 2,
        extraBranchesCount: 1,
        openIssuesCount: 1,
        score: 79,
        issuesSummary: ['Weak README (62/100)'],
      },
      {
        name: 'realtime-analytics-api',
        fullName: 'octocat-demo/realtime-analytics-api',
        htmlUrl: 'https://github.com/octocat',
        private: false,
        description: 'FastAPI ingestion service with SQLite & Redis cache',
        language: 'Python',
        stars: 19,
        forks: 3,
        topics: ['fastapi', 'python'],
        homepage: '',
        hasPages: false,
        defaultBranch: 'main',
        pushedAt: new Date(now - 20 * 86400_000).toISOString(),
        license: null,
        readmeScore: 44,
        readmeMissing: ['Install steps', 'Usage examples', 'License section'],
        hasGitignore: true,
        hasContributing: false,
        hasCodeOfConduct: false,
        hasSecurityMd: false,
        hasDependabot: false,
        hasCi: false,
        hasCodeQl: false,
        hasTemplates: false,
        hasTests: false,
        releasesCount: 0,
        extraBranchesCount: 0,
        openIssuesCount: 0,
        score: 58,
        issuesSummary: ['Missing LICENSE', 'Weak README (44/100)', 'No tests/CI workflow'],
      },
    ],
    recommendedPins: [
      {
        name: 'bugbuster-cli',
        fullName: 'octocat-demo/bugbuster-cli',
        htmlUrl: 'https://github.com/octocat',
        description: 'CLI scanner for website headers and GitHub repo hygiene',
        stars: 42,
        language: 'TypeScript',
        score: 92,
        reason: '42 stars · clear description · live demo link · TypeScript',
      },
      {
        name: 'realtime-analytics-api',
        fullName: 'octocat-demo/realtime-analytics-api',
        htmlUrl: 'https://github.com/octocat',
        description: 'FastAPI ingestion service with SQLite & Redis cache',
        stars: 19,
        language: 'Python',
        score: 76,
        reason: '19 stars · clear description · Python',
      },
    ],
    cleanupCandidates: [
      { name: 'demo1', reason: 'Placeholder/test name ("test", "demo", etc.)', action: 'Rename descriptively or archive' },
    ],
    depVulnerabilities: [],
    leakedSecretsSummary: [],
    secretFindings: [
      {
        id: 'sec-openai-sample-1',
        repo: 'realtime-analytics-api',
        filePath: 'src/config/llm.py',
        provider: 'OpenAI',
        type: 'Possible OpenAI API Key',
        severity: 'Critical',
        confidence: 'High',
        ruleName: 'openai-project-secret-pattern',
        maskedPreview: 'sk-ab****9xz1',
        lineNumber: 14,
        daysPublic: 42,
        commitCount: 3,
        repoStars: 19,
        status: 'open',
        steps: [
          { stepNumber: 1, title: 'Rotate or revoke the key now', done: false },
          { stepNumber: 2, title: 'Check usage logs', done: false },
          { stepNumber: 3, title: 'Remove the secret from the code', done: false },
          { stepNumber: 4, title: 'Clean the git history', done: false },
          { stepNumber: 5, title: 'Prevent it from happening again', done: false },
          { stepNumber: 6, title: 'Verify with a fresh scan', done: false },
        ],
      },
    ],
    deepMetrics: null,
    stats: {
      totalRepos: 14,
      originalRepos: 12,
      totalStars: 61,
      orgsCount: 1,
      masterBranchCount: 0,
      totalOpenIssues: 1,
    },
    checks,
  };
  samplePayload.recruiterView = computeRecruiterView(samplePayload, samplePayload.targetRoles, samplePayload.seniority);
  return samplePayload;
}

export function ensureSeedData() {
  try {
    const existingGh = db
      .prepare('SELECT id FROM github_reports WHERE share_token = ?')
      .get('sample-github-octocat');
    if (!existingGh) {
      const sample = buildSampleGitHubReport();
      db.prepare(
        `INSERT INTO github_reports (user_id, share_token, username, scan_level, is_public, overall_score, grade, developer_level, sub_scores, report_json, is_sample)
         VALUES (NULL, ?, ?, 'quick', 1, ?, ?, ?, ?, ?, 1)`
      ).run(
        sample.shareToken,
        sample.username,
        sample.overallScore,
        sample.grade,
        sample.developerLevel,
        JSON.stringify(sample.subScores),
        JSON.stringify(sample)
      );
    }

    const existingWeb = db
      .prepare('SELECT id FROM reports WHERE share_token = ?')
      .get('sample-website-demo');
    if (!existingWeb) {
      db.prepare(
        `INSERT INTO reports (user_id, share_token, domain, overall_score, category_scores, issues, metrics, is_sample, is_public)
         VALUES (NULL, ?, ?, ?, ?, ?, ?, 1, 1)`
      ).run(
        'sample-website-demo',
        'example.com',
        86,
        JSON.stringify({
          performance: 91,
          seo: 84,
          security: 80,
          frontend: 88,
          accessibility: 89,
          traffic: 76,
        }),
        JSON.stringify([
          {
            id: 'sample-sec-csp',
            category: 'security',
            title: 'Content-Security-Policy header not detected',
            status: 'warning',
            explanation: 'Adding a strict CSP prevents cross-site scripting (XSS) attacks.',
            howToFix: "Add Content-Security-Policy: default-src 'self' in vercel.json or server headers.",
            impact: 'High',
            effort: 'Medium',
          },
          {
            id: 'sample-perf-ttfb',
            category: 'performance',
            title: 'Fast server response time (TTFB: 142 ms)',
            status: 'pass',
            explanation: 'Edge CDN responds in under 200 ms.',
            howToFix: 'Keep CDN caching enabled.',
            impact: 'Medium',
            effort: 'Low',
          },
        ]),
        JSON.stringify({
          performance: { ttfbMs: 142, totalLoadMs: 310, htmlSize: '18.4 KB', compression: 'br' },
        })
      );
    }
  } catch (err) {
    console.warn('Seed data check skipped:', err?.message);
  }
}
