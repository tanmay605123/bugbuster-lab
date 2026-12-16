/**
 * Scores a repository README.md out of 100 based on structural & portfolio criteria.
 */
export function scoreReadmeText(readmeText = '', repoName = '') {
  if (!readmeText || typeof readmeText !== 'string' || !readmeText.trim()) {
    return {
      score: 0,
      hasInstall: false,
      hasUsage: false,
      hasScreenshots: false,
      hasLicense: false,
      hasBadges: false,
      hasTechStack: false,
      wordCount: 0,
      missing: ['README.md file', 'Install steps', 'Usage examples', 'Screenshots/demo', 'License section'],
    };
  }

  const text = readmeText.trim();
  const lower = text.toLowerCase();
  const words = text.split(/\s+/).filter(Boolean).length;

  const hasTitle = /^#\s+.+/m.test(text);
  const hasInstall = /##?\s*(install|installation|getting started|setup|quick start)|npm install|pip install|yarn add|pnpm add|cargo add|docker compose/i.test(text);
  const hasUsage = /##?\s*(usage|examples?|how to use|api|commands?)|```[a-z]*\n[\s\S]{10,}```/i.test(text);
  const hasScreenshots = /!\[[^\]]*\]\([^)]+\)|<img\s+[^>]*src=|\.gif\b|\.png\b|\.webp\b|demo|screenshot/i.test(text);
  const hasLicense = /##?\s*license|\bmit license\b|\bapache[- ]2\.0\b|\bgpl\b/i.test(lower);
  const hasBadges = /img\.shields\.io|badgen\.net|github\.com\/[^/]+\/[^/]+\/actions\/workflows/i.test(lower);
  const hasTechStack = /##?\s*(tech stack|built with|stack|architecture|features)|react|node|python|typescript|docker|postgres/i.test(lower);

  let score = 12; // Base for existing
  if (hasTitle) score += 10;
  if (words >= 80) score += 12;
  else if (words >= 30) score += 6;
  if (hasInstall) score += 18;
  if (hasUsage) score += 18;
  if (hasScreenshots) score += 12;
  if (hasLicense) score += 8;
  if (hasBadges) score += 5;
  if (hasTechStack) score += 5;

  // Detect default template dump (e.g. unmodified Create React App / Vite / GitHub init)
  if (
    /this project was bootstrapped with create react app/i.test(text) ||
    (text.length < 60 && repoName && lower === `# ${repoName.toLowerCase()}`)
  ) {
    score = Math.min(score, 22);
  }

  const missing = [];
  if (!hasInstall) missing.push('Install steps');
  if (!hasUsage) missing.push('Usage examples');
  if (!hasScreenshots) missing.push('Screenshots or demo GIF');
  if (!hasLicense) missing.push('License section');
  if (!hasBadges) missing.push('Status/tech badges');

  return {
    score: Math.min(100, Math.max(0, Math.round(score))),
    hasInstall,
    hasUsage,
    hasScreenshots,
    hasLicense,
    hasBadges,
    hasTechStack,
    wordCount: words,
    missing,
  };
}

export function scoreToGrade(score) {
  if (score >= 95) return 'A+';
  if (score >= 90) return 'A';
  if (score >= 85) return 'A-';
  if (score >= 80) return 'B+';
  if (score >= 73) return 'B';
  if (score >= 65) return 'C+';
  if (score >= 55) return 'C';
  if (score >= 40) return 'D';
  return 'F';
}

export function scoreToDeveloperLevel(score) {
  if (score >= 85) return 'Open-Source Ready';
  if (score >= 68) return 'Professional';
  if (score >= 48) return 'Growing';
  return 'Beginner';
}

const SEVERITY_BASE_POINTS = {
  Critical: 12,
  High: 8,
  Medium: 5,
  Low: 3,
};

const EFFORT_WEIGHT = {
  Low: 1,
  Medium: 2,
  High: 3,
};

/**
 * Computes overall GitHub Doctor score /100, 6 sub-scores, grade, developer level,
 * and Top 5 Quick Wins sorted by point gain vs effort.
 */
export function computeGitHubScores(checks = [], subScoresOverride = null) {
  const buckets = {
    profile: [],
    repositories: [],
    documentation: [],
    security: [],
    activity: [],
    brand: [],
  };

  for (const check of checks) {
    const cat = buckets[check.category] ? check.category : 'repositories';
    buckets[cat].push(check);
  }

  const calcBucket = (list, fallback = 75) => {
    if (!list.length) return fallback;
    let pts = 100;
    for (const item of list) {
      if (item.status === 'ERROR') {
        pts -= item.severity === 'Critical' ? 24 : item.severity === 'High' ? 16 : 10;
      } else if (item.status === 'WARNING') {
        pts -= item.severity === 'High' ? 9 : item.severity === 'Medium' ? 6 : 3;
      }
    }
    return Math.max(12, Math.min(100, Math.round(pts)));
  };

  const subScores = subScoresOverride || {
    profile: calcBucket(buckets.profile, 70),
    repositories: calcBucket(buckets.repositories, 70),
    documentation: calcBucket(buckets.documentation, 65),
    security: calcBucket(buckets.security, 80),
    activity: calcBucket(buckets.activity, 65),
    brand: calcBucket(buckets.brand, 65),
  };

  const overallScore = Math.round(
    subScores.profile * 0.18 +
      subScores.repositories * 0.2 +
      subScores.documentation * 0.17 +
      subScores.security * 0.2 +
      subScores.activity * 0.13 +
      subScores.brand * 0.12
  );

  const grade = scoreToGrade(overallScore);
  const developerLevel = scoreToDeveloperLevel(overallScore);

  const actionable = checks.filter((c) => c.status === 'ERROR' || c.status === 'WARNING');
  const topQuickWins = [...actionable]
    .map((c) => {
      const estimatedPoints =
        c.estimatedPoints ||
        Math.max(2, Math.round((SEVERITY_BASE_POINTS[c.severity] || 5) * (c.status === 'ERROR' ? 1.25 : 0.8)));
      const effortVal = EFFORT_WEIGHT[c.effort || 'Low'] || 2;
      return {
        id: c.id,
        title: c.title,
        category: c.category,
        severity: c.severity,
        status: c.status,
        effort: c.effort || 'Low',
        estimatedPoints,
        ratio: estimatedPoints / effortVal,
        howToFix: c.howToFix,
        repo: c.repo || null,
      };
    })
    .sort((a, b) => b.ratio - a.ratio || b.estimatedPoints - a.estimatedPoints)
    .slice(0, 5);

  return {
    overallScore,
    grade,
    developerLevel,
    subScores,
    topQuickWins,
  };
}
