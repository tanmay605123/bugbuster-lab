import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { normalizeSeniority, normalizeTargetRoles } from './roles.js';
import { scoreToDeveloperLevel } from './scoring.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROLE_PROFILES_PATH = path.resolve(__dirname, '../../../data/role-profiles/roles.json');

let cachedRoleProfiles = null;
export function loadRoleProfiles() {
  if (cachedRoleProfiles) return cachedRoleProfiles;
  try {
    cachedRoleProfiles = JSON.parse(fs.readFileSync(ROLE_PROFILES_PATH, 'utf8'));
  } catch {
    cachedRoleProfiles = {};
  }
  return cachedRoleProfiles;
}

const SENIORITY_COMMIT_TARGET = {
  Student: 15,
  Junior: 30,
  Mid: 55,
};

/**
 * Deterministic Recruiter's-Eye evaluation for up to 2 target roles and a seniority tier.
 * Never invents hiring guarantees or percentiles.
 */
export function computeRecruiterView(report = {}, rolesInput, seniorityInput) {
  const roles = normalizeTargetRoles(rolesInput || report.targetRoles, report.targetRole);
  const primaryRole = roles[0] || 'Full-stack';
  const seniority = normalizeSeniority(seniorityInput || report.seniority);
  const roleProfiles = loadRoleProfiles();
  const mergedProfile = roleProfiles[primaryRole] || roleProfiles['Full-stack'] || {
    expectedLanguages: ['TypeScript', 'JavaScript', 'Python'],
    expectedTopics: ['api', 'react', 'git'],
    expectedSignals: [],
  };

  const secondaryProfile = roles[1] ? roleProfiles[roles[1]] : null;
  const expectedLangs = Array.from(
    new Set([...(mergedProfile.expectedLanguages || []), ...(secondaryProfile?.expectedLanguages || [])])
  ).map((l) => l.toLowerCase());

  const expectedTopics = Array.from(
    new Set([...(mergedProfile.expectedTopics || []), ...(secondaryProfile?.expectedTopics || [])])
  ).map((t) => t.toLowerCase());

  const profile = report.profile || {};
  const repos = Array.isArray(report.repos) ? report.repos : [];
  const checks = Array.isArray(report.checks) ? report.checks : [];
  const heatmap = report.heatmap || {};
  const langBreakdown = Array.isArray(report.languageBreakdown) ? report.languageBreakdown : [];
  const profileReadmeExists = Boolean(report.profileReadmeAnalysis?.exists);

  const isLowSignal = repos.length === 0 && (heatmap.totalLast90Days || 0) === 0;

  // 1. Profile Clarity (0-100)
  const hasPhoto = Boolean(profile.avatarUrl);
  const hasName = Boolean(profile.name && profile.name.trim().length > 1);
  const bioLen = (profile.bio || '').trim().length;
  const hasGoodBio = bioLen >= 10 && bioLen <= 160;
  const hasBlogOrSocial = Boolean(profile.blog || profile.twitterUsername || profile.location);
  const profileReadmeScore = profileReadmeExists ? Math.max(50, report.profileReadmeAnalysis?.score || 70) : 0;

  const profileClarity = Math.min(
    100,
    Math.round(
      (hasPhoto ? 18 : 0) +
        (hasName ? 15 : 0) +
        (hasGoodBio ? 25 : bioLen > 0 ? 12 : 0) +
        (hasBlogOrSocial ? 14 : 0) +
        Math.round((profileReadmeScore / 100) * 28)
    )
  );

  // 2. Project Quality (0-100)
  const topRepos = [...repos].sort((a, b) => (b.stars || 0) + (b.score || 0) - ((a.stars || 0) + (a.score || 0))).slice(0, 6);
  const describedCount = topRepos.filter((r) => r.description && r.description.trim().length >= 8).length;
  const avgReadmeScore = topRepos.length
    ? topRepos.reduce((sum, r) => sum + (r.readmeScore || 0), 0) / topRepos.length
    : 0;
  const demoCount = topRepos.filter((r) => Boolean(r.homepage || r.hasPages)).length;
  const repoCountScore = Math.min(20, topRepos.length * 4);
  const describedScore = topRepos.length ? Math.round((describedCount / topRepos.length) * 26) : 0;
  const readmePts = Math.round((avgReadmeScore / 100) * 34);
  const demoPts = Math.min(20, demoCount * 10);
  const projectQuality = Math.min(100, Math.max(isLowSignal ? 15 : 22, repoCountScore + describedScore + readmePts + demoPts));

  // 3. Skill Evidence (0-100) matching selected role(s)
  const userLangs = langBreakdown.map((l) => String(l.language || '').toLowerCase());
  const userTopics = repos.flatMap((r) => (r.topics || []).map((t) => String(t).toLowerCase()));
  const langHits = expectedLangs.filter((l) => userLangs.includes(l)).length;
  const topicHits = expectedTopics.filter((t) => userTopics.includes(t)).length;
  const reposWithTests = repos.filter((r) => r.hasTests).length;
  const reposWithCi = repos.filter((r) => r.hasCi).length;

  const langMatchPts = expectedLangs.length ? Math.min(35, Math.round((langHits / Math.min(3, expectedLangs.length)) * 35)) : 18;
  const topicMatchPts = Math.min(25, topicHits * 8);
  const engineeringPts =
    (reposWithTests > 0 ? 20 : 0) +
    (reposWithCi > 0 ? 20 : 0);
  const skillEvidence = Math.min(100, Math.max(12, langMatchPts + topicMatchPts + engineeringPts));

  // 4. Consistency (0-100) adjusted gently for seniority
  const commits90 = Number(heatmap.totalLast90Days || 0);
  const activeDays = Number(heatmap.activeDaysLast90 || 0);
  const streak = Number(heatmap.longestStreakDays || 0);
  const commitTarget = SENIORITY_COMMIT_TARGET[seniority] || 30;
  const staleCount = repos.filter((r) => {
    if (!r.pushedAt) return false;
    return Date.now() - new Date(r.pushedAt).getTime() > 365 * 86400_000;
  }).length;
  const commitPts = Math.min(48, Math.round((commits90 / commitTarget) * 48));
  const activePts = Math.min(28, Math.round((activeDays / 25) * 28));
  const streakPts = Math.min(24, streak * 3);
  const stalePenalty = repos.length ? Math.round((staleCount / repos.length) * 14) : 0;
  const consistency = Math.max(15, Math.min(100, commitPts + activePts + streakPts - stalePenalty));

  // 5. Collaboration (0-100)
  const licensedRepos = repos.filter((r) => Boolean(r.license)).length;
  const contribRepos = repos.filter((r) => Boolean(r.hasContributing || r.hasTemplates)).length;
  const orgsCount = Number(report.stats?.orgsCount || 0);
  const totalStars = Number(report.stats?.totalStars || 0);
  const collaboration = Math.min(
    100,
    Math.max(
      20,
      (repos.length ? Math.round((licensedRepos / repos.length) * 40) : 0) +
        (contribRepos > 0 ? 24 : 8) +
        (orgsCount > 0 ? 18 : 6) +
        Math.min(18, totalStars >= 10 ? 18 : totalStars * 2)
    )
  );

  // 6. Polish (0-100)
  const leakedSecretsCount = Number(report.leakedSecretsSummary?.length || 0);
  const kebabCount = repos.filter((r) => /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(r.name || '')).length;
  const gitignoreCount = repos.filter((r) => r.hasGitignore).length;
  const baseSecurity = Number(report.subScores?.security ?? 75);
  const polish = Math.max(
    10,
    Math.min(
      100,
      Math.round(
        (repos.length ? (kebabCount / repos.length) * 25 : 15) +
          (repos.length ? (gitignoreCount / repos.length) * 25 : 15) +
          (baseSecurity * 0.5) -
          leakedSecretsCount * 20
      )
    )
  );

  const subScores = {
    profileClarity,
    projectQuality,
    skillEvidence,
    consistency,
    collaboration,
    polish,
  };

  const hireability = Math.round(
    profileClarity * 0.16 +
      projectQuality * 0.22 +
      skillEvidence * 0.22 +
      consistency * 0.14 +
      collaboration * 0.14 +
      polish * 0.12
  );

  const level = scoreToDeveloperLevel(hireability);

  // Evidence table rows (hotspot mapped 1..5)
  const evidence = [
    {
      id: 'ev-photo',
      signal: 'Custom profile photo & display name',
      status: hasPhoto && hasName ? 'PASS' : 'WARNING',
      valueFound: hasPhoto && hasName ? 'Photo + name present' : hasPhoto ? 'Missing display name' : 'Missing photo/name',
      pointsEarned: (hasPhoto ? 5 : 0) + (hasName ? 5 : 0),
      maxPoints: 10,
      category: 'Profile clarity',
      hotspotId: 1,
    },
    {
      id: 'ev-bio',
      signal: 'Role-aligned bio (10–160 chars)',
      status: hasGoodBio ? 'PASS' : 'WARNING',
      valueFound: bioLen > 0 ? `${bioLen} chars` : 'Missing bio',
      pointsEarned: hasGoodBio ? 10 : bioLen > 0 ? 5 : 0,
      maxPoints: 10,
      category: 'Profile clarity',
      hotspotId: 2,
    },
    {
      id: 'ev-profile-readme',
      signal: 'Profile README overview',
      status: profileReadmeExists ? 'PASS' : 'ERROR',
      valueFound: profileReadmeExists ? `Present (${profileReadmeScore}/100)` : 'Missing',
      pointsEarned: profileReadmeExists ? 14 : 0,
      maxPoints: 14,
      category: 'Profile clarity',
      hotspotId: 4,
    },
    {
      id: 'ev-pinned',
      signal: 'Top repositories described clearly',
      status: topRepos.length >= 4 && describedCount === topRepos.length ? 'PASS' : topRepos.length > 0 ? 'WARNING' : 'ERROR',
      valueFound: `${describedCount} of ${topRepos.length} described`,
      pointsEarned: topRepos.length ? Math.round((describedCount / topRepos.length) * 14) : 0,
      maxPoints: 14,
      category: 'Project quality',
      hotspotId: 3,
    },
    {
      id: 'ev-readme-quality',
      signal: 'Average top-repo README score',
      status: avgReadmeScore >= 70 ? 'PASS' : avgReadmeScore >= 40 ? 'WARNING' : 'ERROR',
      valueFound: `${Math.round(avgReadmeScore)}/100 avg`,
      pointsEarned: Math.round((avgReadmeScore / 100) * 14),
      maxPoints: 14,
      category: 'Project quality',
      hotspotId: 3,
    },
    {
      id: 'ev-role-stack',
      signal: `${roles.join(' + ')} stack proof`,
      status: langHits >= 1 && topicHits >= 1 ? 'PASS' : langHits >= 1 ? 'WARNING' : 'ERROR',
      valueFound: `${langHits} core language(s), ${topicHits} role topic(s)`,
      pointsEarned: Math.min(12, langHits * 4 + topicHits * 2),
      maxPoints: 12,
      category: 'Skill evidence',
      hotspotId: 3,
    },
    {
      id: 'ev-tests-ci',
      signal: 'Automated tests & GitHub Actions CI',
      status: reposWithTests > 0 && reposWithCi > 0 ? 'PASS' : reposWithTests > 0 || reposWithCi > 0 ? 'WARNING' : 'ERROR',
      valueFound: `${reposWithTests} w/ tests · ${reposWithCi} w/ CI`,
      pointsEarned: (reposWithTests > 0 ? 7 : 0) + (reposWithCi > 0 ? 7 : 0),
      maxPoints: 14,
      category: 'Skill evidence',
      hotspotId: 3,
    },
    {
      id: 'ev-activity',
      signal: 'Commits in last 90 days',
      status: commits90 >= commitTarget ? 'PASS' : commits90 >= 8 ? 'WARNING' : 'ERROR',
      valueFound: `${commits90} commits · ${streak}d streak`,
      pointsEarned: Math.min(12, Math.round((commits90 / commitTarget) * 12)),
      maxPoints: 12,
      category: 'Consistency',
      hotspotId: 5,
    },
  ];

  // Build 3 honest Strengths & 3 honest Concerns
  const strengths = [];
  const concerns = [];

  if (langHits > 0) {
    strengths.push({
      id: 'str-stack',
      title: `Relevant ${primaryRole} stack signals`,
      explanation: `Public repositories show real code in languages aligned with ${roles.join(' / ')} expectations.`,
      evidence: `${langHits} expected language match(es) across ${repos.length} audited repo(s)`,
      hotspotId: 3,
    });
  }
  if (hasPhoto && hasGoodBio) {
    strengths.push({
      id: 'str-intro',
      title: 'Clear identity & crisp bio',
      explanation: 'Your avatar, display name, and concise bio immediately tell a reviewer who you are.',
      evidence: `Bio length is ${bioLen} chars with custom avatar`,
      hotspotId: 2,
    });
  }
  if (commits90 >= 12) {
    strengths.push({
      id: 'str-activity',
      title: 'Steady recent engineering momentum',
      explanation: 'Consistent commits in the past 90 days confirm active hands-on development.',
      evidence: `${commits90} contributions across ${activeDays} active days`,
      hotspotId: 5,
    });
  }
  if (reposWithCi > 0 || reposWithTests > 0) {
    strengths.push({
      id: 'str-ci',
      title: 'Testing & CI discipline present',
      explanation: 'Automated tests or GitHub Actions workflows signal production-minded habits.',
      evidence: `${reposWithTests} repo(s) with tests · ${reposWithCi} repo(s) with CI`,
      hotspotId: 3,
    });
  }
  if (leakedSecretsCount === 0 && checks.every((c) => c.severity !== 'Critical')) {
    strengths.push({
      id: 'str-sec',
      title: 'No critical secret leaks spotted',
      explanation: 'Public trees scanned cleanly with no exposed live credential patterns detected.',
      evidence: '0 leaked credential patterns flagged',
      hotspotId: 1,
    });
  }
  while (strengths.length < 3) {
    strengths.push({
      id: `str-fallback-${strengths.length}`,
      title: strengths.length === 1 ? 'Clean starter slate ready to polish' : 'Discoverable public account',
      explanation: 'Your public profile URL is active and ready to showcase high-signal pinned projects.',
      evidence: `${repos.length} public repo(s) inspected`,
      hotspotId: 1,
    });
  }

  if (leakedSecretsCount > 0) {
    concerns.push({
      id: 'con-secret',
      title: 'Possible exposed credential detected',
      explanation: 'Security findings are the first red flag reviewers notice and should be rotated immediately.',
      evidence: `${leakedSecretsCount} secret pattern finding(s) flagged`,
      fixAction: 'security_rescue',
      hotspotId: 3,
    });
  }
  if (!profileReadmeExists) {
    concerns.push({
      id: 'con-readme',
      title: 'Profile README is missing',
      explanation: 'Adding a README at username/username acts as your visual portfolio landing page.',
      evidence: `No ${profile.login || 'username'}/${profile.login || 'username'} Profile README detected`,
      fixAction: 'profile_readme',
      hotspotId: 4,
    });
  }
  if (reposWithTests === 0 || reposWithCi === 0) {
    concerns.push({
      id: 'con-tests',
      title: reposWithTests === 0 ? 'Automated tests missing on top repos' : 'CI workflows missing on top repos',
      explanation: `Hiring managers for ${primaryRole} (${seniority}) look closely for tests and GitHub Actions.`,
      evidence: `${reposWithTests}/${repos.length || 1} repos have tests · ${reposWithCi}/${repos.length || 1} have CI`,
      fixAction: 'ci_workflow',
      hotspotId: 3,
    });
  }
  if (demoCount === 0) {
    concerns.push({
      id: 'con-demos',
      title: 'Top projects lack live demo links',
      explanation: 'Adding a live Vercel/GitHub Pages URL lets a busy reviewer test your work in one click.',
      evidence: '0 of top 6 repos have a homepage or GitHub Pages URL',
      fixAction: 'readme_upgrade',
      hotspotId: 3,
    });
  }
  if (licensedRepos < repos.length) {
    concerns.push({
      id: 'con-license',
      title: 'Missing open-source LICENSE files',
      explanation: 'Unlicensed repositories can make teams hesitant to reuse or evaluate your code.',
      evidence: `${repos.length - licensedRepos} audited repo(s) missing a LICENSE`,
      fixAction: 'license',
      hotspotId: 3,
    });
  }
  while (concerns.length < 3) {
    concerns.push({
      id: `con-polish-${concerns.length}`,
      title: 'Enhance top repo README visuals',
      explanation: 'Adding architecture notes and screenshots makes projects memorable in under 30 seconds.',
      evidence: `Average README score: ${Math.round(avgReadmeScore)}/100`,
      fixAction: 'readme_upgrade',
      hotspotId: 3,
    });
  }

  // Top 5 Quick Wins
  const quickWinPool = [
    !profileReadmeExists && {
      id: 'qw-profile-readme',
      title: 'Create a custom Profile README showcase',
      timeMinutes: 5,
      pointsGain: 7,
      canFixViaPr: true,
      fixAction: 'profile_readme',
      hotspotId: 4,
    },
    !hasGoodBio && {
      id: 'qw-bio',
      title: `Tighten bio with ${primaryRole} role keywords & link`,
      timeMinutes: 3,
      pointsGain: 5,
      canFixViaPr: false,
      fixAction: 'manual_bio',
      hotspotId: 2,
    },
    reposWithCi < repos.length && {
      id: 'qw-ci',
      title: 'Add a starter GitHub Actions CI workflow via PR',
      timeMinutes: 6,
      pointsGain: 6,
      canFixViaPr: true,
      fixAction: 'ci_workflow',
      hotspotId: 3,
    },
    licensedRepos < repos.length && {
      id: 'qw-license',
      title: 'Add MIT/Apache LICENSE files to public repos',
      timeMinutes: 2,
      pointsGain: 4,
      canFixViaPr: true,
      fixAction: 'license',
      hotspotId: 3,
    },
    avgReadmeScore < 75 && {
      id: 'qw-readme',
      title: 'Upgrade top repo README with install, usage & screenshots',
      timeMinutes: 8,
      pointsGain: 6,
      canFixViaPr: true,
      fixAction: 'readme_upgrade',
      hotspotId: 3,
    },
    topRepos.length > 0 && {
      id: 'qw-pins',
      title: 'Pin your 6 strongest role-relevant repositories',
      timeMinutes: 4,
      pointsGain: 5,
      canFixViaPr: false,
      fixAction: 'manual_pins',
      hotspotId: 3,
    },
    {
      id: 'qw-security',
      title: 'Add SECURITY.md & Dependabot alerts config via PR',
      timeMinutes: 4,
      pointsGain: 4,
      canFixViaPr: true,
      fixAction: 'security_md',
      hotspotId: 3,
    },
  ].filter(Boolean);

  const quickWins = quickWinPool.slice(0, 5);

  const verdict = isLowSignal
    ? `This profile has very limited public GitHub activity right now, so a ${primaryRole} reviewer does not yet have enough code signals to evaluate. Publishing 2–3 well-documented repositories and adding a short bio and Profile README will create an immediate strong first impression.`
    : `For a ${seniority} ${roles.join(' / ')} screen, this profile lands in the ${level} tier (${hireability}/100). ${strengths[0].title} gives an encouraging first signal; addressing "${concerns[0].title.toLowerCase()}" and polishing top READMEs can make the first 30 seconds noticeably stronger.`;

  // 5 hotspots for simulated 30s recruiter scan
  const scanSteps = [
    {
      hotspotId: 1,
      second: 4,
      label: 'Photo & Identity',
      thought:
        hasPhoto && hasName
          ? `Clear photo and display name (${profile.name || profile.login}) establish immediate trust.`
          : 'Missing custom photo or display name — looks like an unfinished starter account.',
    },
    {
      hotspotId: 2,
      second: 10,
      label: 'Headline & Bio',
      thought: hasGoodBio
        ? `Quick bio read ("${(profile.bio || '').slice(0, 68)}") clearly frames their direction.`
        : 'No descriptive bio — unclear what role or tech stack this developer focuses on.',
    },
    {
      hotspotId: 3,
      second: 18,
      label: 'Pinned Repositories',
      thought:
        describedCount >= 3
          ? `${describedCount} pinned/top repos have readable summaries; checking READMEs & live demos.`
          : `${topRepos.length - describedCount} top repo(s) lack clear descriptions — easy quick win.`,
    },
    {
      hotspotId: 4,
      second: 24,
      label: 'Profile README',
      thought: profileReadmeExists
        ? `Profile README renders cleanly (${profileReadmeScore}/100) highlighting featured projects.`
        : 'No Profile README found — missed chance to guide a busy recruiter to top work.',
    },
    {
      hotspotId: 5,
      second: 30,
      label: 'Activity Graph',
      thought:
        commits90 >= 15
          ? `${commits90} commits in 90 days confirms steady recent shipping cadence.`
          : `${commits90} recent commits — a light cadence; featured projects matter even more here.`,
    },
  ];

  return {
    role: primaryRole,
    roles,
    seniority,
    hireability,
    level,
    isLowSignal,
    subScores,
    verdict,
    strengths: strengths.slice(0, 3),
    concerns: concerns.slice(0, 3),
    quickWins,
    evidence,
    scanSteps,
  };
}
