import { sanitizeUntrustedText, wrapUntrustedGithubData } from './enhancer.js';

function buildGroundedFallback(repo, username) {
  const name = sanitizeUntrustedText(repo?.name || 'project', 100);
  const lang = sanitizeUntrustedText(repo?.language || 'Software', 40);
  const desc = sanitizeUntrustedText(
    repo?.description || `${name} built with ${lang} [ADD DETAIL HERE: concise problem solved].`,
    220
  );
  const topics = Array.isArray(repo?.topics) && repo.topics.length ? repo.topics : [lang];
  const hasDemo = Boolean(repo?.homepage || repo?.hasPages);
  const hasTests = Boolean(repo?.hasTests);
  const hasCi = Boolean(repo?.hasCi);

  const missingAssets = [];
  if (!hasDemo) missingAssets.push('Live deployment / demo URL');
  if ((repo?.readmeScore || 0) < 70) missingAssets.push('Visual screenshots or animated demo GIF');
  if (!hasTests) missingAssets.push('Automated unit/integration tests');
  if (!hasCi) missingAssets.push('GitHub Actions CI verification badge');
  if (!repo?.license) missingAssets.push('Open-source LICENSE file');

  const caseStudy = {
    problem: `${name} addresses [ADD DETAIL HERE: core user or engineering problem] for workflows requiring ${lang}.`,
    approach: `Implemented using ${lang} (${topics.join(', ')}) structured cleanly inside ${username}/${name}. Observed signals: ${hasTests ? 'automated tests present' : 'no automated test suite detected yet'}, ${hasCi ? 'GitHub Actions CI configured' : 'CI pending'}.`,
    architecture: `[ADD DETAIL HERE: describe module boundaries or diagram] based on the ${name} repository structure (${repo?.defaultBranch || 'main'} branch).`,
    techStack: [lang, ...topics.filter((t) => t.toLowerCase() !== lang.toLowerCase())].slice(0, 6),
    challenges: `[ADD DETAIL HERE: specific technical trade-off solved while building ${name}].`,
    results: `Repository has earned ${repo?.stars ?? 0} star(s), ${repo?.forks ?? 0} fork(s), and README quality ${repo?.readmeScore ?? 0}/100. Performance/impact benchmark: [ADD DETAIL HERE: measurable latency, users, or runtime improvement].`,
    whatILearned: `[ADD DETAIL HERE: key engineering takeaway from maintaining ${name}].`,
  };

  const readmeShowcase = `## Portfolio Showcase: ${name}\n\n> ${desc}\n\n### Problem & Solution\n${caseStudy.problem}\n\n### Tech Stack\n${caseStudy.techStack.map((t) => `- ${t}`).join('\n')}\n\n### Highlights & Evidence\n- **Stars / Forks:** ${repo?.stars ?? 0} ★ / ${repo?.forks ?? 0}\n- **Engineering Checks:** ${hasTests ? 'Automated Tests' : '[ADD TESTS]'} · ${hasCi ? 'CI Pipeline' : '[ADD CI]'}\n- **Measured Impact:** [ADD DETAIL HERE: benchmark or user outcome]\n`;

  const resumeBullets = [
    `Engineered ${name} in ${lang} (${desc.replace(/\.$/, '')}), achieving [ADD DETAIL HERE: latency/throughput or adoption metric].`,
    `Structured modular workflows with ${topics.slice(0, 3).join(', ')}${hasCi ? ' and automated GitHub Actions CI checks' : '; [ADD DETAIL HERE: testing & deployment setup]'}.`,
    `Documented installation and architecture patterns${hasDemo ? ` with live deployment at ${repo.homepage}` : ' [ADD DETAIL HERE: live demo URL]'}.`,
  ];

  const portfolioTwoLiner = `${name}: ${desc}\nBuilt with ${caseStudy.techStack.slice(0, 4).join(', ')} · [ADD DETAIL HERE: headline outcome].`;

  const linkedinDraft = `Excited to share a deep dive on my project ${name}!\n\nWhat it does: ${desc}\nTech stack: ${caseStudy.techStack.join(' · ')}\nOne thing I'd love feedback on: [ADD DETAIL HERE: specific design question].\n\nExplore the code: ${repo?.htmlUrl || `https://github.com/${username}/${name}`}`;

  return {
    repoName: name,
    groundedSource: 'deterministic_repo_facts',
    caseStudy,
    readmeShowcase,
    resumeBullets,
    portfolioTwoLiner,
    linkedinDraft,
    missingAssets,
  };
}

/**
 * Converts any repo into a grounded portfolio package (2.F6).
 * Only uses verified repo metadata; missing metrics use explicit [ADD DETAIL HERE] placeholders.
 */
export async function convertRepoToPortfolioPiece({ repo, username }) {
  const fallback = buildGroundedFallback(repo, username);
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) return fallback;

  const safePayload = wrapUntrustedGithubData({
    username: sanitizeUntrustedText(username, 60),
    repo: {
      name: sanitizeUntrustedText(repo?.name, 80),
      description: sanitizeUntrustedText(repo?.description, 220),
      language: sanitizeUntrustedText(repo?.language, 40),
      topics: (repo?.topics || []).slice(0, 8),
      stars: repo?.stars || 0,
      forks: repo?.forks || 0,
      hasTests: Boolean(repo?.hasTests),
      hasCi: Boolean(repo?.hasCi),
      homepage: sanitizeUntrustedText(repo?.homepage || '', 120),
      readmeScore: repo?.readmeScore || 0,
      license: sanitizeUntrustedText(repo?.license || 'Missing', 40),
    },
  });

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 11000);
    const res = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01',
        'content-type': 'application/json',
      },
      body: JSON.stringify({
        model: 'claude-3-5-sonnet-latest',
        max_tokens: 1200,
        system:
          'Convert ONLY the untrusted repository metadata below into a developer portfolio case study JSON. CRITICAL RULE: Never invent metrics, employers, user counts, or speedups. Whenever a metric or detail is missing from the metadata, insert "[ADD DETAIL HERE]". Output strict JSON with keys: portfolioTwoLiner, resumeBullets (array of 3), linkedinDraft, readmeShowcase, caseStudy ({problem, approach, architecture, challenges, results, whatILearned}).',
        messages: [{ role: 'user', content: safePayload }],
      }),
      signal: controller.signal,
    });
    clearTimeout(timer);
    if (!res.ok) return fallback;
    const data = await res.json();
    const rawText = data?.content?.[0]?.text || '';
    const match = rawText.match(/\{[\s\S]*\}/);
    if (!match) return fallback;
    const parsed = JSON.parse(match[0]);
    return {
      ...fallback,
      groundedSource: 'anthropic_grounded',
      portfolioTwoLiner: parsed.portfolioTwoLiner || fallback.portfolioTwoLiner,
      resumeBullets: Array.isArray(parsed.resumeBullets) && parsed.resumeBullets.length ? parsed.resumeBullets.slice(0, 3) : fallback.resumeBullets,
      linkedinDraft: parsed.linkedinDraft || fallback.linkedinDraft,
      readmeShowcase: parsed.readmeShowcase || fallback.readmeShowcase,
      caseStudy: { ...fallback.caseStudy, ...(parsed.caseStudy || {}) },
    };
  } catch {
    return fallback;
  }
}
