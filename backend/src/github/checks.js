import {
  githubFetchFileText,
  githubFetchGraphQL,
  githubFetchJson,
  GitHubApiError,
  hasGitHubTokenConfigured,
} from './client.js';
import { inspectRepoTreeRisks, scanTextForSecrets } from './secretScanner.js';
import { computeGitHubScores, scoreReadmeText } from './scoring.js';
import { assertSafePublicUrl } from '../utils/ssrf.js';

const JUNK_REPO_NAMES = /^(test|demo\d*|untitled|new[-_ ]?folder|practice|temp|tmp|hello[-_ ]?world|my[-_ ]?app\d*|project\d*)$/i;
const CONVENTIONAL_RE = /^(feat|fix|docs|style|refactor|perf|test|build|ci|chore|revert)(?:\([^)]+\))?!?:\s+.+/i;
const LOW_EFFORT_COMMIT_RE = /^(update|fix|asdf|wip|test|changes?|commit|initial|first|misc|stuff|\.+|ok)$/i;

const PROFILE_GRAPHQL_QUERY = `
  query($login: String!) {
    user(login: $login) {
      login
      name
      status { message emoji }
      socialAccounts(first: 6) { nodes { provider url displayName } }
      pinnedItems(first: 6, types: REPOSITORY) {
        nodes {
          ... on Repository {
            name
            description
            stargazerCount
            url
            primaryLanguage { name }
          }
        }
      }
      contributionsCollection {
        totalCommitContributions
        totalPullRequestContributions
        totalIssueContributions
        contributionCalendar {
          totalContributions
          weeks {
            contributionDays {
              date
              contributionCount
            }
          }
        }
      }
      sponsorsListing { id }
    }
  }
`;

/**
 * Fetches GitHub account preview metadata with friendly 404 suggestions & rate-limit info.
 */
export async function lookupGitHubProfile(username, tokenOverride = '') {
  try {
    const { data: user, fromCache } = await githubFetchJson(
      `/users/${encodeURIComponent(username)}`,
      { tokenOverride }
    );
    return {
      found: true,
      fromCache,
      profile: {
        login: user.login,
        name: user.name || '',
        avatarUrl: user.avatar_url,
        htmlUrl: user.html_url,
        bio: user.bio || '',
        company: user.company || '',
        location: user.location || '',
        blog: user.blog || '',
        twitterUsername: user.twitter_username || '',
        hireable: Boolean(user.hireable),
        publicRepos: user.public_repos ?? 0,
        publicGists: user.public_gists ?? 0,
        followers: user.followers ?? 0,
        following: user.following ?? 0,
        createdAt: user.created_at,
        type: user.type || 'User',
      },
    };
  } catch (err) {
    if (err instanceof GitHubApiError && err.code === 'NOT_FOUND') {
      const clean = username.replace(/[^a-z0-9-]/gi, '');
      const suggestions = [
        clean.includes('-') ? clean.replace(/-/g, '') : `${clean}-dev`,
        `${clean}1`,
        'torvalds',
        'gaearon',
      ].filter((s, idx, arr) => s && s !== username && arr.indexOf(s) === idx);

      throw new GitHubApiError(
        `GitHub account "@${username}" was not found. Double-check the spelling or try one of the suggestions below.`,
        { status: 404, code: 'NOT_FOUND', suggestions: suggestions.slice(0, 3) }
      );
    }
    throw err;
  }
}

async function checkExternalUrlsHealth(urls = []) {
  const broken = [];
  for (const rawUrl of urls.slice(0, 5)) {
    try {
      await assertSafePublicUrl(rawUrl);
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 2500);
      let res = await fetch(rawUrl, { method: 'HEAD', redirect: 'follow', signal: controller.signal });
      if (res.status === 405 || res.status === 501) {
        res = await fetch(rawUrl, { method: 'GET', redirect: 'follow', signal: controller.signal });
      }
      clearTimeout(timer);
      if (res.status === 404 || res.status === 410 || res.status >= 500) {
        broken.push({ url: rawUrl, status: res.status });
      }
    } catch {
      // Ignore transient/blocked external image hosts
    }
  }
  return broken;
}

async function queryOsvVulnerabilities(packages = []) {
  if (!packages.length) return [];
  try {
    const queries = packages.slice(0, 25).map((p) => ({
      package: { name: p.name, ecosystem: p.ecosystem },
      ...(p.version ? { version: p.version } : {}),
    }));
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4000);
    const res = await fetch('https://api.osv.dev/v1/querybatch', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ queries }),
      signal: controller.signal,
    });
    clearTimeout(timer);
    if (!res.ok) return [];
    const data = await res.json();
    const vulns = [];
    (data.results || []).forEach((item, idx) => {
      if (Array.isArray(item.vulns) && item.vulns.length > 0) {
        const pkg = packages[idx];
        const firstFixed =
          item.vulns
            .flatMap((v) => v.affected || [])
            .flatMap((a) => a.ranges || [])
            .flatMap((r) => r.events || [])
            .find((e) => e.fixed)?.fixed || 'latest patched release';
        vulns.push({
          package: pkg.name,
          version: pkg.version || 'unspecified',
          fixedVersion: firstFixed,
          ecosystem: pkg.ecosystem,
          repo: pkg.repo,
          count: item.vulns.length,
          ids: item.vulns.slice(0, 3).map((v) => v.id),
        });
      }
    });
    return vulns;
  } catch {
    return [];
  }
}

function extractDepsFromPackageJson(text, repoName) {
  try {
    const pkg = JSON.parse(text);
    const deps = { ...(pkg.dependencies || {}), ...(pkg.devDependencies || {}) };
    return Object.entries(deps)
      .slice(0, 12)
      .map(([name, ver]) => ({
        name,
        version: String(ver || '').replace(/^[~^>=<v\s]+/, '').split(' ')[0],
        ecosystem: 'npm',
        repo: repoName,
      }))
      .filter((d) => /^\d+\.\d+\.\d+/.test(d.version));
  } catch {
    return [];
  }
}

function extractDepsFromRequirements(text, repoName) {
  const out = [];
  for (const line of String(text || '').split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const match = trimmed.match(/^([a-zA-Z0-9_.-]+)==([0-9][0-9a-zA-Z.-]*)/);
    if (match) {
      out.push({ name: match[1], version: match[2], ecosystem: 'PyPI', repo: repoName });
    }
    if (out.length >= 10) break;
  }
  return out;
}

function extractDepsFromPomXml(text, repoName) {
  const out = [];
  const regex = /<dependency>[\s\S]*?<groupId>([^<]+)<\/groupId>[\s\S]*?<artifactId>([^<]+)<\/artifactId>[\s\S]*?<version>([^<$][^<]*)<\/version>[\s\S]*?<\/dependency>/gi;
  let match;
  while ((match = regex.exec(String(text || ''))) !== null) {
    out.push({
      name: `${match[1].trim()}:${match[2].trim()}`,
      version: match[3].trim(),
      ecosystem: 'Maven',
      repo: repoName,
    });
    if (out.length >= 8) break;
  }
  return out;
}

function extractDepsFromCargoToml(text, repoName) {
  const out = [];
  let inDeps = false;
  for (const line of String(text || '').split(/\r?\n/)) {
    const trimmed = line.trim();
    if (trimmed.startsWith('[')) {
      inDeps = /^\[dependencies\]/i.test(trimmed);
      continue;
    }
    if (!inDeps || !trimmed || trimmed.startsWith('#')) continue;
    const m = trimmed.match(/^([a-zA-Z0-9_-]+)\s*=\s*"([~^=]*\d[^"]*)"/);
    if (m) {
      out.push({
        name: m[1],
        version: m[2].replace(/^[~^=]+/, ''),
        ecosystem: 'crates.io',
        repo: repoName,
      });
      if (out.length >= 8) break;
    }
  }
  return out;
}

function buildContributionHeatmap(events = [], graphqlCalendar = null) {
  if (graphqlCalendar?.weeks?.length) {
    const recentWeeks = graphqlCalendar.weeks.slice(-13);
    const days = recentWeeks.flatMap((w) => w.contributionDays || []);
    const activeDays = days.filter((d) => d.contributionCount > 0).length;
    const total90 = days.reduce((sum, d) => sum + (d.contributionCount || 0), 0);
    let currentStreak = 0;
    let maxStreak = 0;
    for (const d of days) {
      if (d.contributionCount > 0) {
        currentStreak += 1;
        maxStreak = Math.max(maxStreak, currentStreak);
      } else {
        currentStreak = 0;
      }
    }
    return {
      source: 'graphql',
      totalLast90Days: total90,
      activeDaysLast90: activeDays,
      longestStreakDays: maxStreak,
      cells: days.slice(-91).map((d) => ({
        date: d.date,
        count: d.contributionCount,
        level:
          d.contributionCount === 0
            ? 0
            : d.contributionCount <= 2
              ? 1
              : d.contributionCount <= 5
                ? 2
                : d.contributionCount <= 9
                  ? 3
                  : 4,
      })),
    };
  }

  // Fallback: build 91-day heatmap from public REST events
  const now = Date.now();
  const countsByDate = new Map();
  for (const ev of events) {
    const dt = new Date(ev.created_at || 0);
    if (Number.isNaN(dt.getTime())) continue;
    if (now - dt.getTime() > 91 * 86400_000) continue;
    const key = dt.toISOString().slice(0, 10);
    const weight =
      ev.type === 'PushEvent' ? Math.max(1, ev.payload?.size || 1) : 1;
    countsByDate.set(key, (countsByDate.get(key) || 0) + weight);
  }

  const cells = [];
  let total90 = 0;
  let activeDays = 0;
  let streak = 0;
  let maxStreak = 0;

  for (let i = 90; i >= 0; i -= 1) {
    const d = new Date(now - i * 86400_000).toISOString().slice(0, 10);
    const count = countsByDate.get(d) || 0;
    total90 += count;
    if (count > 0) {
      activeDays += 1;
      streak += 1;
      maxStreak = Math.max(maxStreak, streak);
    } else {
      streak = 0;
    }
    cells.push({
      date: d,
      count,
      level: count === 0 ? 0 : count <= 2 ? 1 : count <= 5 ? 2 : count <= 9 ? 3 : 4,
    });
  }

  return {
    source: 'public-events',
    totalLast90Days: total90,
    activeDaysLast90: activeDays,
    longestStreakDays: maxStreak,
    cells,
  };
}

function pickRecommendedPins(repos = []) {
  return [...repos]
    .filter((r) => !r.fork && !r.archived && r.size > 0 && !JUNK_REPO_NAMES.test(r.name))
    .map((r) => {
      const score =
        (r.stargazers_count || 0) * 4 +
        (r.forks_count || 0) * 2 +
        (r.description ? 12 : 0) +
        (r.homepage ? 10 : 0) +
        ((r.topics || []).length > 0 ? 8 : 0) +
        Math.max(0, 15 - Math.floor((Date.now() - new Date(r.pushed_at).getTime()) / (30 * 86400_000)));
      const reasons = [];
      if (r.stargazers_count > 0) reasons.push(`${r.stargazers_count} stars`);
      if (r.description) reasons.push('clear description');
      if (r.homepage) reasons.push('live demo link');
      if (r.language) reasons.push(r.language);
      return {
        name: r.name,
        fullName: r.full_name,
        htmlUrl: r.html_url,
        description: r.description || '',
        stars: r.stargazers_count || 0,
        language: r.language || 'Multiple',
        score,
        reason: reasons.length ? reasons.join(' · ') : 'Active original repository',
      };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, 6);
}

/**
 * Runs a full live GitHub Doctor audit (Quick Scan [public] or Deep Scan [OAuth]).
 */
export async function runGitHubScan(username, { scanLevel = 'quick', tokenOverride = '', targetRole = 'Full-stack' } = {}) {
  const isDeep = scanLevel === 'deep' && Boolean(tokenOverride);

  // 1. Profile + Repos + Orgs + Events + GraphQL in parallel
  const reposEndpoint = isDeep
    ? '/user/repos?per_page=60&sort=updated&affiliation=owner'
    : `/users/${encodeURIComponent(username)}/repos?per_page=60&sort=updated&type=owner`;

  const [lookupRes, reposRes, orgsRes, eventsRes, gqlRes] = await Promise.all([
    lookupGitHubProfile(username, tokenOverride),
    githubFetchJson(reposEndpoint, { tokenOverride }),
    githubFetchJson(`/users/${encodeURIComponent(username)}/orgs?per_page=30`, { tokenOverride }).catch(() => ({ data: [] })),
    githubFetchJson(`/users/${encodeURIComponent(username)}/events/public?per_page=100`, { tokenOverride }).catch(() => ({ data: [] })),
    githubFetchGraphQL(PROFILE_GRAPHQL_QUERY, { login: username }, { tokenOverride }),
  ]);

  const profile = lookupRes.profile;
  const allRepos = Array.isArray(reposRes.data) ? reposRes.data : [];
  const orgs = Array.isArray(orgsRes.data) ? orgsRes.data : [];
  const events = Array.isArray(eventsRes.data) ? eventsRes.data : [];
  const gqlUser = gqlRes?.user || null;

  const checks = [];
  const languageCounts = {};
  let totalStars = 0;

  for (const r of allRepos) {
    totalStars += r.stargazers_count || 0;
    if (r.language) {
      languageCounts[r.language] = (languageCounts[r.language] || 0) + 1;
    }
  }

  const languageBreakdown = Object.entries(languageCounts)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 8)
    .map(([language, count]) => ({ language, count }));

  // =========================================================================
  // A3.1 PROFILE QUALITY [public]
  // =========================================================================
  const hasCustomAvatar = Boolean(profile.avatarUrl) && !/identicon|gravatar\.com\/avatar\/\?d=identicon/i.test(profile.avatarUrl);
  checks.push({
    id: 'gh-profile-avatar',
    category: 'profile',
    title: hasCustomAvatar ? 'Custom profile photo is set' : 'Using default/identicon profile photo',
    status: hasCustomAvatar ? 'PASS' : 'WARNING',
    severity: 'Medium',
    effort: 'Low',
    estimatedPoints: 4,
    explanation: hasCustomAvatar
      ? 'A real profile photo or custom brand avatar increases recruiter and maintainer trust.'
      : 'Profiles without a custom photo look unfinished or inactive to hiring managers.',
    howToFix: 'Upload a clear headshot or recognizable developer logo in GitHub Settings → Profile.',
    manualLink: 'https://github.com/settings/profile',
  });

  const hasName = Boolean(profile.name && profile.name.trim().length >= 2);
  const bioLen = (profile.bio || '').trim().length;
  const bioHealthy = bioLen >= 10 && bioLen <= 160;
  checks.push({
    id: 'gh-profile-identity',
    category: 'profile',
    title:
      hasName && bioHealthy
        ? 'Name and bio are clear and well-sized'
        : !hasName && !bioHealthy
          ? 'Missing display name and developer bio'
          : !hasName
            ? 'Display name is not set'
            : `Bio length is ${bioLen} chars (aim for 10–160 with role/stack keywords)`,
    status: hasName && bioHealthy ? 'PASS' : 'WARNING',
    severity: 'Medium',
    effort: 'Low',
    estimatedPoints: 5,
    explanation: `Name: "${profile.name || 'missing'}", Bio: ${bioLen} characters. Strong bios include your role, primary stack, and current focus.`,
    howToFix: 'Set your full name and write a 1–2 sentence bio in GitHub Settings → Profile (use the Enhancer tab to generate 3 variants).',
    manualLink: 'https://github.com/settings/profile',
  });

  const hasBlog = Boolean(profile.blog && profile.blog.trim());
  const socialNodes = gqlUser?.socialAccounts?.nodes || [];
  const hasSocials = Boolean(profile.twitterUsername || socialNodes.length > 0);
  const hasLocationOrCompany = Boolean(profile.location || profile.company || gqlUser?.status?.message);
  checks.push({
    id: 'gh-profile-links',
    category: 'profile',
    title:
      hasBlog && (hasSocials || hasLocationOrCompany)
        ? 'Portfolio link and profile metadata configured'
        : 'Missing website/portfolio link or social metadata',
    status: hasBlog ? (hasSocials || hasLocationOrCompany ? 'PASS' : 'WARNING') : 'WARNING',
    severity: 'Low',
    effort: 'Low',
    estimatedPoints: 3,
    explanation: `Website: ${profile.blog || 'Not set'} · Location: ${profile.location || 'Not set'} · Company: ${profile.company || 'Not set'} · Social links: ${socialNodes.length + (profile.twitterUsername ? 1 : 0)}.`,
    howToFix: 'Add your portfolio/LinkedIn URL, location, and social links in GitHub Profile settings so visitors can reach you.',
    manualLink: 'https://github.com/settings/profile',
  });

  // Profile README (<username>/<username>)
  const profileReadmeRepo = allRepos.find(
    (r) => r.name.toLowerCase() === profile.login.toLowerCase()
  );
  let profileReadmeText = '';
  let profileReadmeAnalysis = null;
  if (profileReadmeRepo) {
    const file = await githubFetchFileText(profile.login, profileReadmeRepo.name, 'README.md', { tokenOverride });
    profileReadmeText = file?.text || '';
    const urls = [...profileReadmeText.matchAll(/https?:\/\/[^\s)"'>]+/g)].map((m) => m[0]);
    const brokenProfileLinks = await checkExternalUrlsHealth(urls);
    const hasBadges = /img\.shields\.io|badgen\.net/i.test(profileReadmeText);
    const hasStats = /github-readme-stats|streak-stats|top-langs/i.test(profileReadmeText);
    const hasContact = /linkedin|mailto:|twitter|x\.com|portfolio|contact/i.test(profileReadmeText);
    const isTemplateDump = /Hi there!.*I'm currently working on/i.test(profileReadmeText) && profileReadmeText.length < 320;
    profileReadmeAnalysis = {
      exists: true,
      length: profileReadmeText.length,
      hasBadges,
      hasStats,
      hasContact,
      isTemplateDump,
      brokenLinksCount: brokenProfileLinks.length,
    };

    if (!profileReadmeText || isTemplateDump || brokenProfileLinks.length > 0) {
      checks.push({
        id: 'gh-profile-readme',
        category: 'profile',
        title: !profileReadmeText
          ? 'Profile README repo exists but README.md is empty'
          : brokenProfileLinks.length > 0
            ? `Profile README has ${brokenProfileLinks.length} broken image/link URL(s)`
            : 'Profile README looks like an uncustomized starter template',
        status: 'WARNING',
        severity: 'High',
        effort: 'Low',
        estimatedPoints: 8,
        explanation: 'Your special username/username README is your GitHub homepage banner.',
        howToFix: 'Use the AI Enhancer tab to generate a custom Profile README with tech badges, featured projects, and working links.',
        fixAction: { type: 'profile_readme', repo: `${profile.login}/${profile.login}` },
      });
    } else {
      checks.push({
        id: 'gh-profile-readme',
        category: 'profile',
        title: 'Custom Profile README is live and structured',
        status: 'PASS',
        severity: 'Medium',
        effort: 'Low',
        explanation: `Found ${profile.login}/${profile.login} README.md (${profileReadmeText.length} chars) with no broken probed links.`,
        howToFix: 'Refresh your featured projects quarterly so your top work stays front and center.',
      });
    }
  } else {
    profileReadmeAnalysis = { exists: false };
    checks.push({
      id: 'gh-profile-readme',
      category: 'profile',
      title: `Missing Profile README (${profile.login}/${profile.login})`,
      status: 'ERROR',
      severity: 'High',
      effort: 'Low',
      estimatedPoints: 9,
      explanation: `Creating a public repo named "${profile.login}" with a README.md displays a rich portfolio header right at the top of your GitHub profile.`,
      howToFix: `Create a repository named ${profile.login} and add a README.md (or generate and apply it in one click from the Enhancer / Deep Scan panel).`,
      fixAction: { type: 'create_profile_readme', repo: `${profile.login}/${profile.login}` },
    });
  }

  // Pinned repositories
  const pinnedNodes = gqlUser?.pinnedItems?.nodes || null;
  const recommendedPins = pickRecommendedPins(allRepos);
  if (pinnedNodes) {
    const pinnedCount = pinnedNodes.length;
    const pinnedMissingDesc = pinnedNodes.filter((p) => !p.description).length;
    if (pinnedCount < 6 || pinnedMissingDesc > 0) {
      checks.push({
        id: 'gh-pinned-repos',
        category: 'profile',
        title:
          pinnedCount < 6
            ? `Only ${pinnedCount} of 6 repositories pinned`
            : `${pinnedMissingDesc} pinned repo(s) missing descriptions`,
        status: 'WARNING',
        severity: 'Medium',
        effort: 'Low',
        estimatedPoints: 6,
        explanation: `You currently have ${pinnedCount}/6 pinned repositories. Pinning 6 diverse, well-described projects showcases your strongest skills immediately.`,
        howToFix: `Pin these recommended repos on your profile: ${recommendedPins.map((r) => r.name).join(', ')}.`,
        manualLink: `https://github.com/${profile.login}`,
      });
    } else {
      checks.push({
        id: 'gh-pinned-repos',
        category: 'profile',
        title: 'All 6 pinned repositories configured with descriptions',
        status: 'PASS',
        severity: 'Medium',
        effort: 'Low',
        explanation: `Verified 6 pinned repos: ${pinnedNodes.map((p) => p.name).join(', ')}.`,
        howToFix: 'Keep your pinned repos updated with your latest flagship work.',
      });
    }
  } else {
    checks.push({
      id: 'gh-pinned-repos',
      category: 'profile',
      title: 'Verify your 6 pinned repositories (GraphQL token not active)',
      status: 'WARNING',
      severity: 'Low',
      effort: 'Low',
      estimatedPoints: 4,
      explanation: 'Public REST API does not expose pinned order without a GitHub token, so verify you have 6 flagship repos pinned with clear descriptions.',
      howToFix: `Recommended 6 repos to pin: ${recommendedPins.map((r) => r.name).join(', ') || 'your top original projects'}.`,
      manualLink: `https://github.com/${profile.login}`,
    });
  }

  // Contribution activity (90 days)
  const heatmap = buildContributionHeatmap(events, gqlUser?.contributionsCollection?.contributionCalendar);
  if (heatmap.totalLast90Days < 10) {
    checks.push({
      id: 'gh-activity-90d',
      category: 'activity',
      title: `Low recent activity (${heatmap.totalLast90Days} tracked contributions in 90 days)`,
      status: 'WARNING',
      severity: 'Medium',
      effort: 'Medium',
      estimatedPoints: 7,
      explanation: `Detected ${heatmap.totalLast90Days} contributions across ${heatmap.activeDaysLast90} active days in the last 90 days (longest streak: ${heatmap.longestStreakDays}d). Consistent small commits beat sporadic marathon sessions — without burning out.`,
      howToFix: 'Aim for 2–3 focused sessions per week (docs polish, small tests, or incremental features) rather than forcing daily streaks.',
    });
  } else {
    checks.push({
      id: 'gh-activity-90d',
      category: 'activity',
      title: `Steady 90-day activity (${heatmap.totalLast90Days} contributions · ${heatmap.activeDaysLast90} active days)`,
      status: 'PASS',
      severity: 'Medium',
      effort: 'Low',
      explanation: `Longest recent streak: ${heatmap.longestStreakDays} day(s) across ${heatmap.activeDaysLast90} active days in the last 90 days.`,
      howToFix: 'Keep a sustainable weekly cadence and pair code pushes with meaningful PRs/issues.',
    });
  }

  // Community signals (followers, stars, orgs, sponsors)
  const followerRatio = profile.following > 0 ? Number((profile.followers / profile.following).toFixed(2)) : profile.followers;
  checks.push({
    id: 'gh-community-signals',
    category: 'brand',
    title: `${totalStars.toLocaleString()} total stars · ${profile.followers.toLocaleString()} followers · ${orgs.length} org(s)`,
    status: totalStars > 0 || profile.followers >= 5 ? 'PASS' : 'WARNING',
    severity: 'Low',
    effort: 'Medium',
    estimatedPoints: 3,
    explanation: `Followers/Following ratio: ${followerRatio}. Organizations: ${orgs.map((o) => o.login).join(', ') || 'None public'}. Sponsors: ${gqlUser?.sponsorsListing ? 'Enabled' : 'Not enabled'}.`,
    howToFix: 'Contribute small PRs or documentation improvements to active open-source repos and share project write-ups to grow organic stars and followers.',
  });

  // =========================================================================
  // A3.2 REPOSITORY HEALTH, SECURITY & BRAND [public]
  // =========================================================================
  const originalRepos = allRepos.filter((r) => !r.fork && !r.archived);
  const targetRepos = originalRepos
    .filter((r) => r.name.toLowerCase() !== profile.login.toLowerCase())
    .slice(0, 10);

  const nowMs = Date.now();
  const staleRepos = allRepos.filter(
    (r) => !r.archived && nowMs - new Date(r.pushed_at).getTime() > 365 * 86400_000
  );
  const emptyRepos = allRepos.filter((r) => r.size === 0);
  const unchangedForks = allRepos.filter(
    (r) => r.fork && new Date(r.pushed_at).getTime() <= new Date(r.created_at).getTime() + 60_000
  );
  const junkNamedRepos = allRepos.filter((r) => JUNK_REPO_NAMES.test(r.name));
  const kebabConsistentCount = originalRepos.filter((r) => /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(r.name)).length;

  const repoReports = [];
  const allLeakedSecrets = [];
  const allDepPackages = [];
  const allExposedEmails = new Set();
  const allCommitMessages = [];
  let masterBranchCount = 0;
  let reposWithTestsOrCi = 0;
  let reposWithDemoOrPages = 0;
  let totalOpenIssues = 0;

  // Inspect top repositories in parallel batches of 3 to stay fast & polite
  for (let i = 0; i < targetRepos.length; i += 3) {
    const batch = targetRepos.slice(i, i + 3);
    const results = await Promise.all(
      batch.map(async (repo) => {
        const defaultBranch = repo.default_branch || 'main';
        if (defaultBranch === 'master') masterBranchCount += 1;
        totalOpenIssues += repo.open_issues_count || 0;

        const [readmeRes, treeRes, commitsRes, branchesRes, releasesRes] = await Promise.all([
          githubFetchFileText(profile.login, repo.name, 'README.md', { tokenOverride }),
          githubFetchJson(
            `/repos/${encodeURIComponent(profile.login)}/${encodeURIComponent(repo.name)}/git/trees/${encodeURIComponent(defaultBranch)}?recursive=1`,
            { tokenOverride }
          ).catch(() => ({ data: { tree: [] } })),
          githubFetchJson(
            `/repos/${encodeURIComponent(profile.login)}/${encodeURIComponent(repo.name)}/commits?per_page=10`,
            { tokenOverride }
          ).catch(() => ({ data: [] })),
          githubFetchJson(
            `/repos/${encodeURIComponent(profile.login)}/${encodeURIComponent(repo.name)}/branches?per_page=15`,
            { tokenOverride }
          ).catch(() => ({ data: [] })),
          githubFetchJson(
            `/repos/${encodeURIComponent(profile.login)}/${encodeURIComponent(repo.name)}/releases?per_page=5`,
            { tokenOverride }
          ).catch(() => ({ data: [] })),
        ]);

        const tree = Array.isArray(treeRes.data?.tree) ? treeRes.data.tree : [];
        const paths = tree.map((t) => String(t.path || ''));
        const lowerPaths = new Set(paths.map((p) => p.toLowerCase()));

        const hasGitignore = lowerPaths.has('.gitignore');
        const hasContributing = lowerPaths.has('contributing.md') || lowerPaths.has('.github/contributing.md');
        const hasCodeOfConduct = lowerPaths.has('code_of_conduct.md') || lowerPaths.has('.github/code_of_conduct.md');
        const hasSecurityMd = lowerPaths.has('security.md') || lowerPaths.has('.github/security.md');
        const hasDependabot = lowerPaths.has('.github/dependabot.yml') || lowerPaths.has('.github/dependabot.yaml');
        const hasCi = paths.some((p) => /^\.github\/workflows\/.+\.ya?ml$/i.test(p));
        const hasCodeQl = paths.some((p) => /^\.github\/workflows\/.*codeql.*\.ya?ml$/i.test(p));
        const hasTemplates = paths.some((p) => /^\.github\/(ISSUE_TEMPLATE|PULL_REQUEST_TEMPLATE)/i.test(p));
        const hasTests = paths.some((p) => /(?:^|\/)(?:tests?|__tests__|spec)\b|\.(?:test|spec)\.[jt]sx?$/i.test(p));
        if (hasCi || hasTests) reposWithTestsOrCi += 1;
        if (repo.homepage || repo.has_pages) reposWithDemoOrPages += 1;

        const readmeEval = scoreReadmeText(readmeRes?.text || '', repo.name);
        const treeRisks = inspectRepoTreeRisks(tree);

        // Scan README & package.json/env-like files if small
        if (readmeRes?.text) {
          allLeakedSecrets.push(
            ...scanTextForSecrets(readmeRes.text, `${repo.name}/README.md`, {
              repo: repo.name,
              filePath: 'README.md',
              commitDate: repo.pushed_at,
              repoStars: repo.stargazers_count || 0,
            })
          );
        }

        // Scan exposed .env or credential config files in tree (up to 2 files per repo)
        for (const risky of (treeRisks.secretFiles || []).slice(0, 2)) {
          try {
            const rf = await githubFetchFileText(profile.login, repo.name, risky.path, { tokenOverride });
            if (rf?.text) {
              const foundInFile = scanTextForSecrets(rf.text.slice(0, 12000), `${repo.name}/${risky.path}`, {
                repo: repo.name,
                filePath: risky.path,
                commitDate: repo.pushed_at,
                repoStars: repo.stargazers_count || 0,
              });
              if (foundInFile.length) {
                allLeakedSecrets.push(...foundInFile);
              } else {
                allLeakedSecrets.push({
                  id: `sec-file-${repo.name}-${risky.path.replace(/[^a-z0-9]/gi, '-')}`.slice(0, 32),
                  type: risky.reason,
                  provider: 'Generic',
                  ruleName: 'exposed-sensitive-file',
                  severity: 'High',
                  confidence: 'Medium',
                  maskedPreview: `${risky.path.slice(0, 4)}****file`,
                  location: `${repo.name}/${risky.path}`,
                  repo: repo.name,
                  filePath: risky.path,
                  lineNumber: 1,
                  daysPublic: repo.pushed_at
                    ? Math.max(0, Math.floor((Date.now() - new Date(repo.pushed_at).getTime()) / 86400_000))
                    : 1,
                  commitCount: 1,
                  repoStars: repo.stargazers_count || 0,
                  status: 'open',
                  steps: [
                    { stepNumber: 1, title: 'Rotate or revoke the key now', done: false },
                    { stepNumber: 2, title: 'Check usage logs', done: false },
                    { stepNumber: 3, title: 'Remove the secret from the code', done: false },
                    { stepNumber: 4, title: 'Clean the git history', done: false },
                    { stepNumber: 5, title: 'Prevent it from happening again', done: false },
                    { stepNumber: 6, title: 'Verify with a fresh scan', done: false },
                  ],
                });
              }
            }
          } catch {
            // Skip unreadable file
          }
        }

        // Parse dependencies for OSV.dev CVE lookup (top 4 repos)
        if (lowerPaths.has('package.json')) {
          const pkgFile = await githubFetchFileText(profile.login, repo.name, 'package.json', { tokenOverride });
          if (pkgFile?.text) {
            allDepPackages.push(...extractDepsFromPackageJson(pkgFile.text, repo.name));
            allLeakedSecrets.push(
              ...scanTextForSecrets(pkgFile.text, `${repo.name}/package.json`, {
                repo: repo.name,
                filePath: 'package.json',
                commitDate: repo.pushed_at,
                repoStars: repo.stargazers_count || 0,
              })
            );
          }
        } else if (lowerPaths.has('requirements.txt')) {
          const reqFile = await githubFetchFileText(profile.login, repo.name, 'requirements.txt', { tokenOverride });
          if (reqFile?.text) {
            allDepPackages.push(...extractDepsFromRequirements(reqFile.text, repo.name));
          }
        } else if (lowerPaths.has('pom.xml')) {
          const pomFile = await githubFetchFileText(profile.login, repo.name, 'pom.xml', { tokenOverride });
          if (pomFile?.text) {
            allDepPackages.push(...extractDepsFromPomXml(pomFile.text, repo.name));
          }
        } else if (lowerPaths.has('cargo.toml')) {
          const cargoFile = await githubFetchFileText(profile.login, repo.name, 'Cargo.toml', { tokenOverride });
          if (cargoFile?.text) {
            allDepPackages.push(...extractDepsFromCargoToml(cargoFile.text, repo.name));
          }
        }

        // Inspect recent commits for email exposure & commit message quality + latest 2 commit diffs for secrets
        const commits = Array.isArray(commitsRes.data) ? commitsRes.data : [];
        let verifiedCommits = 0;
        for (const c of commits) {
          const msg = (c.commit?.message || '').split('\n')[0].trim();
          if (msg) allCommitMessages.push(msg);
          const authorEmail = (c.commit?.author?.email || '').trim();
          if (authorEmail && !authorEmail.endsWith('@users.noreply.github.com')) {
            allExposedEmails.add(authorEmail.replace(/^(.)[^@]+(@.*)$/, '$1***$2'));
          }
          if (c.commit?.verification?.verified) verifiedCommits += 1;
        }

        // Scan recent commit diffs for leaked secrets (first 4 repos, up to 2 commits each)
        if (commits.length && repoReports.length < 4) {
          for (const commitItem of commits.slice(0, 2)) {
            if (!commitItem?.sha) continue;
            try {
              const commitDetail = await githubFetchJson(
                `/repos/${encodeURIComponent(profile.login)}/${encodeURIComponent(repo.name)}/commits/${commitItem.sha}`,
                { tokenOverride }
              );
              const commitDate = commitItem.commit?.author?.date || repo.pushed_at;
              for (const f of commitDetail.data?.files || []) {
                if (f.patch) {
                  allLeakedSecrets.push(
                    ...scanTextForSecrets(
                      f.patch.slice(0, 8000),
                      `${repo.name}:${f.filename}@${commitItem.sha.slice(0, 7)}`,
                      {
                        repo: repo.name,
                        filePath: f.filename,
                        commitDate,
                        commitCount: 1,
                        repoStars: repo.stargazers_count || 0,
                      }
                    )
                  );
                }
              }
            } catch {
              // Skip commit patch scan if unavailable
            }
          }
        }

        // Deep Scan checks per repo (branch protection, alerts)
        let branchProtected = null;
        let dependabotAlertsCount = null;
        let secretAlertsCount = null;
        if (isDeep) {
          const [bpRes, depAlertRes, secAlertRes] = await Promise.allSettled([
            githubFetchJson(
              `/repos/${encodeURIComponent(profile.login)}/${encodeURIComponent(repo.name)}/branches/${encodeURIComponent(defaultBranch)}/protection`,
              { tokenOverride, skipCache: true }
            ),
            githubFetchJson(
              `/repos/${encodeURIComponent(profile.login)}/${encodeURIComponent(repo.name)}/dependabot/alerts?state=open&per_page=10`,
              { tokenOverride, skipCache: true }
            ),
            githubFetchJson(
              `/repos/${encodeURIComponent(profile.login)}/${encodeURIComponent(repo.name)}/secret-scanning/alerts?state=open&per_page=10`,
              { tokenOverride, skipCache: true }
            ),
          ]);
          branchProtected = bpRes.status === 'fulfilled';
          dependabotAlertsCount =
            depAlertRes.status === 'fulfilled' && Array.isArray(depAlertRes.value.data)
              ? depAlertRes.value.data.length
              : null;
          secretAlertsCount =
            secAlertRes.status === 'fulfilled' && Array.isArray(secAlertRes.value.data)
              ? secAlertRes.value.data.length
              : null;
        }

        const branches = Array.isArray(branchesRes.data) ? branchesRes.data : [];
        const releases = Array.isArray(releasesRes.data) ? releasesRes.data : [];
        const unmergedExtraBranches = Math.max(0, branches.length - 1);

        // Compute per-repo score /100
        let repoScore = 100;
        const repoIssues = [];
        if (!repo.description || repo.description.trim().length < 10) {
          repoScore -= 8;
          repoIssues.push('Missing/short description');
        }
        if ((repo.topics || []).length === 0) {
          repoScore -= 6;
          repoIssues.push('No topics');
        }
        if (!repo.license?.spdx_id) {
          repoScore -= 10;
          repoIssues.push('Missing LICENSE');
        }
        if (readmeEval.score < 60) {
          repoScore -= 18;
          repoIssues.push(`Weak README (${readmeEval.score}/100)`);
        }
        if (!hasGitignore) {
          repoScore -= 7;
          repoIssues.push('Missing .gitignore');
        }
        if (!hasCi && !hasTests) {
          repoScore -= 8;
          repoIssues.push('No tests/CI workflow');
        }
        if (treeRisks.secretFiles.length > 0) {
          repoScore -= 25;
          repoIssues.push(`Committed risky files (${treeRisks.secretFiles.length})`);
        }
        if (treeRisks.committedNodeModules.length > 0 || treeRisks.committedBuildOutputs.length > 0) {
          repoScore -= 10;
          repoIssues.push('Committed node_modules/build output');
        }
        if (isDeep && branchProtected === false) {
          repoScore -= 6;
          repoIssues.push('Unprotected default branch');
        }

        return {
          name: repo.name,
          fullName: repo.full_name,
          htmlUrl: repo.html_url,
          private: Boolean(repo.private),
          description: repo.description || '',
          language: repo.language || 'Unknown',
          stars: repo.stargazers_count || 0,
          forks: repo.forks_count || 0,
          topics: repo.topics || [],
          homepage: repo.homepage || '',
          hasPages: Boolean(repo.has_pages),
          defaultBranch,
          pushedAt: repo.pushed_at,
          license: repo.license?.spdx_id || null,
          readmeScore: readmeEval.score,
          readmeMissing: readmeEval.missing,
          hasGitignore,
          hasContributing,
          hasCodeOfConduct,
          hasSecurityMd,
          hasDependabot,
          hasCi,
          hasCodeQl,
          hasTemplates,
          hasTests,
          releasesCount: releases.length,
          extraBranchesCount: unmergedExtraBranches,
          openIssuesCount: repo.open_issues_count || 0,
          verifiedCommitsCount: verifiedCommits,
          inspectedCommitsCount: commits.length,
          treeRisks,
          branchProtected,
          dependabotAlertsCount,
          secretAlertsCount,
          score: Math.max(15, Math.min(100, repoScore)),
          issuesSummary: repoIssues,
        };
      })
    );
    repoReports.push(...results);
  }

  // OSV.dev live dependency CVE check
  const depVulns = await queryOsvVulnerabilities(allDepPackages);

  // Aggregate repository health checks
  const missingDescRepos = repoReports.filter((r) => !r.description || r.description.length < 10);
  checks.push({
    id: 'gh-repo-descriptions',
    category: 'repositories',
    title:
      missingDescRepos.length === 0
        ? 'All inspected repositories have descriptions'
        : `${missingDescRepos.length} of ${repoReports.length} repos missing clear descriptions`,
    status: missingDescRepos.length === 0 ? 'PASS' : 'WARNING',
    severity: 'Medium',
    effort: 'Low',
    estimatedPoints: 5,
    explanation:
      missingDescRepos.length === 0
        ? 'Every audited repository communicates what it does in one glance.'
        : `Repos lacking descriptions: ${missingDescRepos.map((r) => r.name).join(', ')}.`,
    howToFix: 'Add a concise 1-line summary + relevant GitHub topics (3–6 tags) and homepage URL in each repository’s About panel.',
  });

  const avgReadmeScore = repoReports.length
    ? Math.round(repoReports.reduce((s, r) => s + r.readmeScore, 0) / repoReports.length)
    : 0;
  const weakReadmeRepos = repoReports.filter((r) => r.readmeScore < 65);
  checks.push({
    id: 'gh-repo-readmes',
    category: 'documentation',
    title:
      weakReadmeRepos.length === 0
        ? `Strong repository READMEs (avg ${avgReadmeScore}/100)`
        : `${weakReadmeRepos.length} repo(s) have weak or missing READMEs (avg ${avgReadmeScore}/100)`,
    status: weakReadmeRepos.length === 0 ? 'PASS' : avgReadmeScore < 45 ? 'ERROR' : 'WARNING',
    severity: 'High',
    effort: 'Medium',
    estimatedPoints: 10,
    explanation: `Average README quality across inspected repos is ${avgReadmeScore}/100. Missing elements commonly include install steps, usage examples, screenshots, and license badges.`,
    howToFix: 'Use the AI Enhancer tab to generate tailored README.md files with install/usage sections and apply via Pull Request.',
    repo: weakReadmeRepos[0]?.name || null,
    fixAction: weakReadmeRepos[0] ? { type: 'repo_readme', repo: weakReadmeRepos[0].fullName } : null,
  });

  const missingLicenseRepos = repoReports.filter((r) => !r.license);
  checks.push({
    id: 'gh-repo-licenses',
    category: 'documentation',
    title:
      missingLicenseRepos.length === 0
        ? 'Open-source licenses present on inspected repos'
        : `${missingLicenseRepos.length} repo(s) missing a LICENSE file`,
    status: missingLicenseRepos.length === 0 ? 'PASS' : 'WARNING',
    severity: 'Medium',
    effort: 'Low',
    estimatedPoints: 6,
    explanation:
      missingLicenseRepos.length === 0
        ? 'All inspected repositories specify a standard open-source license.'
        : `Without a LICENSE, others cannot legally reuse or contribute to: ${missingLicenseRepos.map((r) => r.name).join(', ')}. Quick guide: MIT (permissive, most popular), Apache-2.0 (permissive + patent grant), GPL-3.0 (copyleft).`,
    howToFix: 'Add an MIT or Apache-2.0 LICENSE file to the root of each public project.',
    repo: missingLicenseRepos[0]?.name || null,
    fixAction: missingLicenseRepos[0] ? { type: 'license', repo: missingLicenseRepos[0].fullName } : null,
  });

  const missingGitignoreRepos = repoReports.filter((r) => !r.hasGitignore);
  const missingCommunityDocs = repoReports.filter((r) => !r.hasContributing || !r.hasCodeOfConduct || !r.hasTemplates);
  checks.push({
    id: 'gh-repo-hygiene-docs',
    category: 'repositories',
    title:
      missingGitignoreRepos.length === 0 && missingCommunityDocs.length <= 2
        ? 'Good repository hygiene (.gitignore & templates)'
        : `${missingGitignoreRepos.length} missing .gitignore · ${missingCommunityDocs.length} missing CONTRIBUTING/templates`,
    status: missingGitignoreRepos.length > 0 ? 'WARNING' : 'PASS',
    severity: 'Medium',
    effort: 'Low',
    estimatedPoints: 5,
    explanation: 'Missing .gitignore risks committing secrets, OS junk, or build folders. Issue/PR templates and CONTRIBUTING.md signal production discipline.',
    howToFix: 'Add language-appropriate .gitignore files and .github/ISSUE_TEMPLATE + PULL_REQUEST_TEMPLATE.md.',
    repo: missingGitignoreRepos[0]?.name || null,
    fixAction: missingGitignoreRepos[0] ? { type: 'gitignore', repo: missingGitignoreRepos[0].fullName } : null,
  });

  // Stale / Empty / Unchanged Forks / Junk Names
  const cleanupCandidates = [
    ...emptyRepos.map((r) => ({ name: r.name, reason: 'Empty repository (0 KB)', action: 'Delete or push initial code' })),
    ...junkNamedRepos.map((r) => ({ name: r.name, reason: 'Placeholder/test name ("test", "demo", etc.)', action: 'Rename descriptively or archive' })),
    ...unchangedForks.slice(0, 6).map((r) => ({ name: r.name, reason: 'Fork with no commits after creation', action: 'Archive or remove unused fork' })),
    ...staleRepos.slice(0, 6).map((r) => ({ name: r.name, reason: 'No commits in 12+ months', action: 'Archive if obsolete, or update dependencies' })),
  ].slice(0, 12);

  if (emptyRepos.length > 0 || junkNamedRepos.length > 0 || unchangedForks.length > 3) {
    checks.push({
      id: 'gh-repo-clutter',
      category: 'repositories',
      title: `Portfolio clutter: ${emptyRepos.length} empty · ${junkNamedRepos.length} test/demo-named · ${unchangedForks.length} untouched forks · ${staleRepos.length} stale`,
      status: emptyRepos.length > 0 || junkNamedRepos.length > 0 ? 'WARNING' : 'PASS',
      severity: 'Medium',
      effort: 'Low',
      estimatedPoints: 6,
      explanation: 'Empty repos, "test"/"demo1" names, and untouched forks dilute your portfolio when visitors browse your Repositories tab.',
      howToFix: 'Archive or delete empty/test repos and rename worthwhile projects using clear kebab-case names.',
    });
  } else {
    checks.push({
      id: 'gh-repo-clutter',
      category: 'repositories',
      title: 'Clean repository list with minimal clutter',
      status: 'PASS',
      severity: 'Low',
      effort: 'Low',
      explanation: `Checked ${allRepos.length} repos: ${emptyRepos.length} empty, ${junkNamedRepos.length} placeholder-named, ${staleRepos.length} stale (12+ mo).`,
      howToFix: 'Keep archiving retired experiments so your profile stays focused.',
    });
  }

  // Committed node_modules / build output / huge files / master branch
  const committedArtifacts = repoReports.filter(
    (r) => r.treeRisks.committedNodeModules.length > 0 || r.treeRisks.committedBuildOutputs.length > 0 || r.treeRisks.hugeFiles.length > 0
  );
  if (committedArtifacts.length > 0) {
    checks.push({
      id: 'gh-repo-artifacts',
      category: 'repositories',
      title: `${committedArtifacts.length} repo(s) have committed node_modules, build outputs, or >5MB files`,
      status: 'ERROR',
      severity: 'High',
      effort: 'Medium',
      estimatedPoints: 8,
      explanation: `Detected tracked build/dependency directories or huge files in: ${committedArtifacts.map((r) => r.name).join(', ')}.`,
      howToFix: 'Add node_modules/, dist/, and build/ to .gitignore and run `git rm -r --cached node_modules dist` before committing.',
    });
  }

  // CI & Tests
  checks.push({
    id: 'gh-repo-ci-tests',
    category: 'repositories',
    title:
      reposWithTestsOrCi >= Math.ceil(repoReports.length / 2)
        ? `Tests or GitHub Actions CI found in ${reposWithTestsOrCi}/${repoReports.length} repos`
        : `Only ${reposWithTestsOrCi}/${repoReports.length} repos have tests or CI workflows`,
    status: reposWithTestsOrCi > 0 ? (reposWithTestsOrCi >= Math.ceil(repoReports.length / 2) ? 'PASS' : 'WARNING') : 'ERROR',
    severity: 'High',
    effort: 'Medium',
    estimatedPoints: 8,
    explanation: 'Automated tests and .github/workflows CI pipelines prove your code builds and passes checks reliably.',
    howToFix: 'Add a starter GitHub Actions CI workflow (.github/workflows/ci.yml) and unit tests to your top pinned repositories.',
    repo: repoReports.find((r) => !r.hasCi)?.name || null,
    fixAction: repoReports.find((r) => !r.hasCi)
      ? { type: 'ci_workflow', repo: repoReports.find((r) => !r.hasCi).fullName }
      : null,
  });

  // =========================================================================
  // A3.3 SECURITY [public + deep]
  // =========================================================================
  const riskyFilesList = repoReports.flatMap((r) =>
    r.treeRisks.secretFiles.map((sf) => `${r.name}/${sf.path} (${sf.reason})`)
  );
  if (allLeakedSecrets.length > 0 || riskyFilesList.length > 0) {
    const sampleFragments = allLeakedSecrets
      .slice(0, 4)
      .map((s) => `${s.type} at ${s.location}: ${s.maskedPreview}`)
      .join('; ');
    checks.push({
      id: 'gh-sec-leaked-secrets',
      category: 'security',
      title: `URGENT: ${allLeakedSecrets.length} potential secret(s) & ${riskyFilesList.length} sensitive file(s) detected`,
      status: 'ERROR',
      severity: 'Critical',
      effort: 'High',
      estimatedPoints: 18,
      explanation: `${sampleFragments || riskyFilesList.slice(0, 3).join('; ')}. Secrets are masked here for safety — anyone who clones or reads commit history can exploit exposed keys.`,
      howToFix:
        '1) ROTATE/REVOKE the exposed key immediately in the provider dashboard. 2) Remove it from git history using `git filter-repo --invert-paths --path .env` (or BFG Repo-Cleaner) and force-push. 3) Add .env to .gitignore and store secrets in environment variables.',
    });
  } else {
    checks.push({
      id: 'gh-sec-leaked-secrets',
      category: 'security',
      title: 'No leaked API keys or committed .env files found in scanned repos',
      status: 'PASS',
      severity: 'Critical',
      effort: 'Low',
      explanation: 'Scanned repository file trees, READMEs, manifests, and latest commit patches with zero masked secret matches.',
      howToFix: 'Enable GitHub Push Protection and Secret Scanning in repository security settings.',
    });
  }

  const reposWithSecurityMd = repoReports.filter((r) => r.hasSecurityMd).length;
  const reposWithDependabot = repoReports.filter((r) => r.hasDependabot).length;
  checks.push({
    id: 'gh-sec-policies-dependabot',
    category: 'security',
    title:
      reposWithSecurityMd > 0 && reposWithDependabot > 0
        ? `SECURITY.md (${reposWithSecurityMd}) & Dependabot (${reposWithDependabot}) configured`
        : 'Missing SECURITY.md and/or Dependabot (.github/dependabot.yml)',
    status: reposWithSecurityMd > 0 && reposWithDependabot > 0 ? 'PASS' : 'WARNING',
    severity: 'Medium',
    effort: 'Low',
    estimatedPoints: 6,
    explanation: `Inspected ${repoReports.length} repos: ${reposWithSecurityMd} have SECURITY.md, ${reposWithDependabot} have Dependabot automated PRs configured.`,
    howToFix: 'Add SECURITY.md with vulnerability disclosure instructions and .github/dependabot.yml for automated dependency updates.',
    repo: repoReports.find((r) => !r.hasDependabot)?.name || null,
    fixAction: repoReports.find((r) => !r.hasDependabot)
      ? { type: 'dependabot', repo: repoReports.find((r) => !r.hasDependabot).fullName }
      : null,
  });

  if (depVulns.length > 0) {
    checks.push({
      id: 'gh-sec-osv-cves',
      category: 'security',
      title: `${depVulns.length} dependency package(s) have known CVEs in OSV.dev`,
      status: 'ERROR',
      severity: 'High',
      effort: 'Low',
      estimatedPoints: 10,
      explanation: `Vulnerable dependencies detected: ${depVulns.slice(0, 5).map((v) => `${v.repo}: ${v.package}@${v.version} (${v.ids.join(', ')})`).join('; ')}.`,
      howToFix: 'Run `npm audit fix` (or update pinned packages in requirements.txt) and enable Dependabot security updates.',
    });
  } else {
    checks.push({
      id: 'gh-sec-osv-cves',
      category: 'security',
      title: 'No known CVEs found in checked package manifests (OSV.dev)',
      status: 'PASS',
      severity: 'High',
      effort: 'Low',
      explanation: `Checked ${allDepPackages.length} pinned dependencies against the live OSV.dev vulnerability database.`,
      howToFix: 'Keep lockfiles committed and Dependabot enabled to catch newly disclosed advisories.',
    });
  }

  if (allExposedEmails.size > 0) {
    checks.push({
      id: 'gh-sec-commit-email',
      category: 'security',
      title: `Personal email exposed in public commit metadata (${allExposedEmails.size} address${allExposedEmails.size > 1 ? 'es' : ''})`,
      status: 'WARNING',
      severity: 'Low',
      effort: 'Low',
      estimatedPoints: 3,
      explanation: `Observed non-noreply author email(s) (${Array.from(allExposedEmails).slice(0, 2).join(', ')}) in public commit metadata.`,
      howToFix: 'Enable "Keep my email addresses private" in GitHub Email Settings and set `git config --global user.email "<id>+<user>@users.noreply.github.com"`.',
      manualLink: 'https://github.com/settings/emails',
    });
  }

  // Deep Scan extras (when OAuth token active)
  let deepMetrics = null;
  if (isDeep) {
    let twoFactorEnabled = null;
    try {
      const authUserRes = await githubFetchJson('/user', { tokenOverride, skipCache: true });
      if (typeof authUserRes.data?.two_factor_authentication === 'boolean') {
        twoFactorEnabled = authUserRes.data.two_factor_authentication;
      }
    } catch {
      // Ignore
    }

    const totalVerified = repoReports.reduce((s, r) => s + r.verifiedCommitsCount, 0);
    const totalInspectedCommits = repoReports.reduce((s, r) => s + r.inspectedCommitsCount, 0);
    const verifiedRatio = totalInspectedCommits > 0 ? Math.round((totalVerified / totalInspectedCommits) * 100) : 0;
    const unprotectedRepos = repoReports.filter((r) => r.branchProtected === false).map((r) => r.name);
    const openDepAlerts = repoReports.reduce((s, r) => s + (r.dependabotAlertsCount || 0), 0);
    const openSecretAlerts = repoReports.reduce((s, r) => s + (r.secretAlertsCount || 0), 0);

    deepMetrics = {
      twoFactorEnabled,
      verifiedCommitsRatio: verifiedRatio,
      unprotectedRepos,
      openDependabotAlerts: openDepAlerts,
      openSecretScanningAlerts: openSecretAlerts,
    };

    if (twoFactorEnabled === false) {
      checks.push({
        id: 'gh-deep-2fa',
        category: 'security',
        title: 'Two-factor authentication (2FA) is NOT enabled on your GitHub account',
        status: 'ERROR',
        severity: 'Critical',
        effort: 'Low',
        estimatedPoints: 14,
        explanation: 'GitHub requires 2FA for active contributors; without it, password leaks compromise all repositories and tokens.',
        howToFix: 'Enable passkeys or an authenticator app immediately in GitHub Password & Authentication settings.',
        manualLink: 'https://github.com/settings/security',
      });
    } else if (twoFactorEnabled === true) {
      checks.push({
        id: 'gh-deep-2fa',
        category: 'security',
        title: 'Two-factor authentication (2FA) verified enabled',
        status: 'PASS',
        severity: 'Critical',
        effort: 'Low',
        explanation: 'Your GitHub account is protected by 2FA.',
        howToFix: 'Keep backup recovery codes stored safely offline.',
      });
    }

    checks.push({
      id: 'gh-deep-branch-protection',
      category: 'security',
      title:
        unprotectedRepos.length === 0
          ? 'Default branch protection active on inspected repos'
          : `${unprotectedRepos.length} repo(s) lack default branch protection`,
      status: unprotectedRepos.length === 0 ? 'PASS' : 'WARNING',
      severity: 'Medium',
      effort: 'Low',
      estimatedPoints: 5,
      explanation: unprotectedRepos.length
        ? `No branch protection rules found on: ${unprotectedRepos.slice(0, 5).join(', ')}.`
        : 'Default branches enforce PR/status checks.',
      howToFix: 'Enable branch protection or rulesets on main to prevent accidental force-pushes.',
    });

    checks.push({
      id: 'gh-deep-verified-commits',
      category: 'security',
      title: `Signed/Verified commits ratio: ${verifiedRatio}%`,
      status: verifiedRatio >= 50 ? 'PASS' : 'WARNING',
      severity: 'Low',
      effort: 'Medium',
      estimatedPoints: 3,
      explanation: `${totalVerified} of ${totalInspectedCommits} recent commits carry verified GPG/SSH signatures.`,
      howToFix: 'Configure Git SSH commit signing (`git config --global gpg.format ssh`) so commits show the green "Verified" badge.',
    });
  }

  // =========================================================================
  // A3.4 DEVELOPER BRAND QUALITY [public]
  // =========================================================================
  const conventionalCount = allCommitMessages.filter((m) => CONVENTIONAL_RE.test(m)).length;
  const lowEffortMessages = allCommitMessages.filter((m) => LOW_EFFORT_COMMIT_RE.test(m));
  const lowEffortCount = lowEffortMessages.length;
  const conventionalRatio = allCommitMessages.length
    ? Math.round((conventionalCount / allCommitMessages.length) * 100)
    : 0;

  const commitCoachExamples = lowEffortMessages.slice(0, 5).map((msg, idx) => {
    const clean = msg.toLowerCase();
    const suggested =
      clean.includes('fix')
        ? 'fix(api): handle validation edge case & update error response'
        : clean.includes('wip')
          ? 'feat: scaffold core module with initial unit tests'
          : clean.includes('update') || clean.includes('changes')
            ? 'refactor: clean up handler logic and improve readability'
            : `feat: implement milestone update #${idx + 1} with docs`;
    return { original: msg, suggested };
  });

  checks.push({
    id: 'gh-brand-commits',
    category: 'brand',
    title:
      lowEffortCount > 2 || conventionalRatio < 20
        ? `Commit messages need polish (${conventionalRatio}% conventional · ${lowEffortCount} vague commits)`
        : `Clean commit history (${conventionalRatio}% conventional commits)`,
    status: lowEffortCount > 3 ? 'WARNING' : conventionalRatio >= 30 ? 'PASS' : 'WARNING',
    severity: 'Medium',
    effort: 'Low',
    estimatedPoints: 5,
    explanation: `Analyzed ${allCommitMessages.length} recent commit messages. Vague messages like "update" or "fix" make engineering history hard to review.`,
    howToFix: 'Adopt Conventional Commits (e.g. `feat: add rate limiter`, `fix: sanitize markdown links`) for readable changelogs.',
  });

  const kebabRatio = originalRepos.length ? Math.round((kebabConsistentCount / originalRepos.length) * 100) : 100;
  checks.push({
    id: 'gh-brand-portfolio',
    category: 'brand',
    title: `${reposWithDemoOrPages}/${repoReports.length} projects have live demos · ${kebabRatio}% kebab-case naming`,
    status: reposWithDemoOrPages >= 2 && kebabRatio >= 70 ? 'PASS' : 'WARNING',
    severity: 'Medium',
    effort: 'Medium',
    estimatedPoints: 6,
    explanation: `Top projects with homepage/GitHub Pages demos: ${reposWithDemoOrPages}. Consistent kebab-case naming (${kebabRatio}%) and live demo links dramatically improve recruiter conversion for ${targetRole} roles.`,
    howToFix: 'Deploy your top 3 projects (Vercel/GitHub Pages/Netlify) and add the live URL + screenshots to each repo.',
  });

  const scoring = computeGitHubScores(checks);

  const errorCount = checks.filter((c) => c.status === 'ERROR').length;
  const warningCount = checks.filter((c) => c.status === 'WARNING').length;
  const plainSummary =
    scoring.overallScore >= 82
      ? `@${profile.login} is in ${scoring.developerLevel} shape (${scoring.overallScore}/100, Grade ${scoring.grade}) with ${errorCount} critical/error item(s) and ${warningCount} polish suggestion(s).`
      : `@${profile.login} scored ${scoring.overallScore}/100 (Grade ${scoring.grade} · ${scoring.developerLevel}). Resolving the top ${scoring.topQuickWins.length} quick wins below will quickly elevate your profile.`;

  return {
    mode: 'github',
    isSample: false,
    username: profile.login,
    scanLevel: isDeep ? 'deep' : 'quick',
    targetRole,
    testedAt: new Date().toISOString(),
    tokenActive: hasGitHubTokenConfigured(tokenOverride),
    profile,
    profileReadmeAnalysis,
    overallScore: scoring.overallScore,
    grade: scoring.grade,
    developerLevel: scoring.developerLevel,
    subScores: scoring.subScores,
    topQuickWins: scoring.topQuickWins,
    plainSummary,
    languageBreakdown,
    heatmap,
    repos: repoReports,
    recommendedPins,
    cleanupCandidates,
    depVulnerabilities: depVulns,
    leakedSecretsSummary: allLeakedSecrets.slice(0, 12),
    secretFindings: allLeakedSecrets.slice(0, 20),
    commitCoach: {
      totalAnalyzed: allCommitMessages.length,
      conventionalRatio,
      weakCount: lowEffortCount,
      examples: commitCoachExamples,
    },
    deepMetrics,
    stats: {
      totalRepos: allRepos.length,
      originalRepos: originalRepos.length,
      totalStars,
      orgsCount: orgs.length,
      masterBranchCount,
      totalOpenIssues,
    },
    checks,
  };
}
