import { buildRepoTemplates } from './enhancer.js';

/**
 * Builds diff-previewable fix items from a GitHub Doctor report.
 * Only ever creates files on a new branch + Pull Request (never pushes to default branch).
 */
export function buildFixPreviewList(report) {
  if (!report) return [];
  const username = report.username;
  const fixes = [];

  if (!report.profileReadmeAnalysis?.exists || report.profileReadmeAnalysis?.isTemplateDump) {
    const profileReadme = `# Hi there, I'm ${report.profile?.name || username}\n\n${report.profile?.bio || 'Developer building open-source software.'}\n\n[![GitHub Score](https://bugbuster-lab.vercel.app/api/badge/github/${encodeURIComponent(username)}.svg)](https://github.com/${username})\n\n## Featured Projects\n${(report.recommendedPins || [])
      .slice(0, 4)
      .map((r) => `- **[${r.name}](${r.htmlUrl})** — ${r.description || 'Project repository'}`)
      .join('\n')}\n`;

    fixes.push({
      id: `profile-readme-${username}`,
      repo: username,
      fullName: `${username}/${username}`,
      filePath: 'README.md',
      title: `Create/Update Profile README (${username}/${username})`,
      createRepoIfMissing: !report.profileReadmeAnalysis?.exists,
      content: profileReadme,
      diffPreview: profileReadme
        .split('\n')
        .slice(0, 14)
        .map((l) => `+ ${l}`)
        .join('\n'),
    });
  }

  for (const repo of (report.repos || []).slice(0, 6)) {
    const templates = buildRepoTemplates(repo, username, 'MIT');

    if (repo.readmeScore < 65) {
      fixes.push({
        id: `readme-${repo.name}`,
        repo: repo.name,
        fullName: repo.fullName,
        filePath: 'README.md',
        title: `Upgrade README.md in ${repo.name} (was ${repo.readmeScore}/100)`,
        content: templates.readmeMd,
        diffPreview: templates.readmeMd
          .split('\n')
          .slice(0, 12)
          .map((l) => `+ ${l}`)
          .join('\n'),
      });
    }

    if (!repo.license) {
      fixes.push({
        id: `license-${repo.name}`,
        repo: repo.name,
        fullName: repo.fullName,
        filePath: 'LICENSE',
        title: `Add MIT LICENSE to ${repo.name}`,
        content: templates.licenseText,
        diffPreview: templates.licenseText
          .split('\n')
          .slice(0, 6)
          .map((l) => `+ ${l}`)
          .join('\n'),
      });
    }

    if (!repo.hasGitignore) {
      fixes.push({
        id: `gitignore-${repo.name}`,
        repo: repo.name,
        fullName: repo.fullName,
        filePath: '.gitignore',
        title: `Add .gitignore to ${repo.name}`,
        content: templates.gitignore,
        diffPreview: templates.gitignore
          .split('\n')
          .slice(0, 8)
          .map((l) => `+ ${l}`)
          .join('\n'),
      });
    }

    if (!repo.hasSecurityMd) {
      fixes.push({
        id: `security-${repo.name}`,
        repo: repo.name,
        fullName: repo.fullName,
        filePath: 'SECURITY.md',
        title: `Add SECURITY.md policy to ${repo.name}`,
        content: templates.securityMd,
        diffPreview: templates.securityMd
          .split('\n')
          .slice(0, 8)
          .map((l) => `+ ${l}`)
          .join('\n'),
      });
    }

    if (!repo.hasDependabot) {
      fixes.push({
        id: `dependabot-${repo.name}`,
        repo: repo.name,
        fullName: repo.fullName,
        filePath: '.github/dependabot.yml',
        title: `Add Dependabot config to ${repo.name}`,
        content: templates.dependabotYml,
        diffPreview: templates.dependabotYml
          .split('\n')
          .map((l) => `+ ${l}`)
          .join('\n'),
      });
    }

    if (!repo.hasCi) {
      fixes.push({
        id: `ci-${repo.name}`,
        repo: repo.name,
        fullName: repo.fullName,
        filePath: '.github/workflows/ci.yml',
        title: `Add starter CI workflow to ${repo.name}`,
        content: templates.ciWorkflow,
        diffPreview: templates.ciWorkflow
          .split('\n')
          .slice(0, 10)
          .map((l) => `+ ${l}`)
          .join('\n'),
      });
    }
  }

  return fixes;
}

async function ghApi(path, token, { method = 'GET', body } = {}) {
  const res = await fetch(`https://api.github.com${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
      'User-Agent': 'BugBusterLab-PRFixer/1.0',
      ...(body ? { 'Content-Type': 'application/json' } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.message || `GitHub API error (${res.status})`);
  }
  return data;
}

/**
 * Applies selected fixes ONLY by creating a new branch and opening a Pull Request per repository.
 */
export async function applyGitHubFixesViaPRs({ token, owner, fixes = [] }) {
  // Group fixes by repository so each repo gets one clean PR
  const byRepo = new Map();
  for (const fix of fixes) {
    const repoName = fix.repo;
    if (!repoName) continue;
    if (!byRepo.has(repoName)) byRepo.set(repoName, []);
    byRepo.get(repoName).push(fix);
  }

  const results = [];
  const stamp = Date.now().toString(36);

  for (const [repoName, items] of byRepo.entries()) {
    try {
      let repoMeta;
      try {
        repoMeta = await ghApi(`/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repoName)}`, token);
      } catch (err) {
        if (items.some((i) => i.createRepoIfMissing) && repoName.toLowerCase() === owner.toLowerCase()) {
          repoMeta = await ghApi('/user/repos', token, {
            method: 'POST',
            body: {
              name: repoName,
              description: `${owner}'s GitHub Profile README`,
              private: false,
              auto_init: true,
            },
          });
        } else {
          throw err;
        }
      }

      const defaultBranch = repoMeta.default_branch || 'main';
      const refData = await ghApi(
        `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repoName)}/git/ref/heads/${encodeURIComponent(defaultBranch)}`,
        token
      );
      const baseSha = refData.object?.sha;
      if (!baseSha) throw new Error('Could not resolve default branch HEAD SHA.');

      const branchName = `bugbuster/fix-${stamp}`;
      await ghApi(`/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repoName)}/git/refs`, token, {
        method: 'POST',
        body: { ref: `refs/heads/${branchName}`, sha: baseSha },
      });

      const appliedFiles = [];
      for (const item of items) {
        const encodedPath = item.filePath.split('/').map(encodeURIComponent).join('/');
        let existingSha;
        try {
          const existing = await ghApi(
            `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repoName)}/contents/${encodedPath}?ref=${encodeURIComponent(branchName)}`,
            token
          );
          existingSha = existing.sha;
        } catch {
          existingSha = undefined;
        }

        await ghApi(
          `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repoName)}/contents/${encodedPath}`,
          token,
          {
            method: 'PUT',
            body: {
              message: `chore(bugbuster): ${item.title}`,
              content: Buffer.from(item.content, 'utf8').toString('base64'),
              branch: branchName,
              ...(existingSha ? { sha: existingSha } : {}),
            },
          }
        );
        appliedFiles.push(item.filePath);
      }

      const pr = await ghApi(`/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repoName)}/pulls`, token, {
        method: 'POST',
        body: {
          title: `BugBuster GitHub Doctor: ${appliedFiles.join(', ')}`,
          head: branchName,
          base: defaultBranch,
          body: `Automated hygiene & documentation fixes approved via BugBuster Lab GitHub Doctor.\n\n### Changes included\n${items
            .map((i) => `- **${i.filePath}**: ${i.title}`)
            .join('\n')}\n\n> Created safely on branch \`${branchName}\` — review before merging.`,
        },
      });

      results.push({
        repo: repoName,
        status: 'created',
        branch: branchName,
        prUrl: pr.html_url,
        prNumber: pr.number,
        filesApplied: appliedFiles,
      });
    } catch (err) {
      results.push({
        repo: repoName,
        status: 'failed',
        error: err?.message || 'Failed to create Pull Request',
        filesApplied: [],
      });
    }
  }

  return results;
}
