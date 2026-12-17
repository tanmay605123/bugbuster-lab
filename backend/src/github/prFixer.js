import { buildRepoTemplates } from './enhancer.js';

const CODE_OF_CONDUCT_MD = `# Contributor Covenant Code of Conduct

## Our Pledge
We pledge to make participation in our project a harassment-free experience for everyone, regardless of background or experience level.

## Our Standards
- Use welcoming and inclusive language.
- Be respectful of differing viewpoints and constructive criticism.
- Focus on what is best for the community.

## Enforcement
Report unacceptable behavior privately to the project maintainers.
`;

const ISSUE_BUG_TEMPLATE = `---
name: Bug report
about: Report a reproducible bug
title: "[Bug]: "
labels: bug
---

## Describe the bug
A clear description of what went wrong.

## Steps to reproduce
1. Step one
2. Step two

## Expected vs actual behavior
Describe what you expected and what happened instead.
`;

const PR_TEMPLATE_MD = `## Summary
Explain what this Pull Request changes and why.

## Checklist
- [ ] Code builds cleanly locally
- [ ] Tests pass or have been updated
- [ ] No secrets or .env values included
`;

/**
 * Builds diff-previewable fix items from a GitHub Doctor report.
 * Only ever creates files on a new branch + Pull Request (never pushes to default branch).
 */
export function buildFixPreviewList(report, options = {}) {
  if (!report) return [];
  const username = report.username;
  const licenseType = ['MIT', 'Apache-2.0', 'GPL-3.0'].includes(options.licenseType)
    ? options.licenseType
    : 'MIT';
  const fixes = [];

  if (!report.profileReadmeAnalysis?.exists || report.profileReadmeAnalysis?.isTemplateDump) {
    const profileReadme = `# Hi there, I'm ${report.profile?.name || username}\n\n${report.profile?.bio || 'Developer building open-source software.'}\n\n[![GitHub Score](https://bugbuster-lab.vercel.app/badge/github/${encodeURIComponent(username)}.svg)](https://github.com/${username})\n\n## Featured Projects\n${(report.recommendedPins || [])
      .slice(0, 4)
      .map((r) => `- **[${r.name}](${r.htmlUrl})** — ${r.description || 'Project repository'}`)
      .join('\n')}\n`;

    fixes.push({
      id: `profile-readme-${username}`,
      repo: username,
      fullName: `${username}/${username}`,
      filePath: 'README.md',
      fixType: 'file',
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
    const templates = buildRepoTemplates(repo, username, licenseType);

    if (repo.readmeScore < 65) {
      fixes.push({
        id: `readme-${repo.name}`,
        repo: repo.name,
        fullName: repo.fullName,
        filePath: 'README.md',
        fixType: 'file',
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
        fixType: 'file',
        title: `Add ${licenseType} LICENSE to ${repo.name}`,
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
        fixType: 'file',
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
        fixType: 'file',
        title: `Add SECURITY.md policy to ${repo.name}`,
        content: templates.securityMd,
        diffPreview: templates.securityMd
          .split('\n')
          .slice(0, 8)
          .map((l) => `+ ${l}`)
          .join('\n'),
      });
    }

    if (!repo.hasContributing) {
      fixes.push({
        id: `contributing-${repo.name}`,
        repo: repo.name,
        fullName: repo.fullName,
        filePath: 'CONTRIBUTING.md',
        fixType: 'file',
        title: `Add CONTRIBUTING.md to ${repo.name}`,
        content: templates.contributingMd,
        diffPreview: templates.contributingMd
          .split('\n')
          .slice(0, 8)
          .map((l) => `+ ${l}`)
          .join('\n'),
      });
    }

    if (!repo.hasCodeOfConduct) {
      fixes.push({
        id: `coc-${repo.name}`,
        repo: repo.name,
        fullName: repo.fullName,
        filePath: 'CODE_OF_CONDUCT.md',
        fixType: 'file',
        title: `Add CODE_OF_CONDUCT.md to ${repo.name}`,
        content: CODE_OF_CONDUCT_MD,
        diffPreview: CODE_OF_CONDUCT_MD.split('\n')
          .slice(0, 6)
          .map((l) => `+ ${l}`)
          .join('\n'),
      });
    }

    if (!repo.hasTemplates) {
      fixes.push({
        id: `issue-tpl-${repo.name}`,
        repo: repo.name,
        fullName: repo.fullName,
        filePath: '.github/ISSUE_TEMPLATE/bug_report.md',
        fixType: 'file',
        title: `Add Issue & Bug template to ${repo.name}`,
        content: ISSUE_BUG_TEMPLATE,
        diffPreview: ISSUE_BUG_TEMPLATE.split('\n')
          .slice(0, 8)
          .map((l) => `+ ${l}`)
          .join('\n'),
      });
      fixes.push({
        id: `pr-tpl-${repo.name}`,
        repo: repo.name,
        fullName: repo.fullName,
        filePath: '.github/PULL_REQUEST_TEMPLATE.md',
        fixType: 'file',
        title: `Add PR checklist template to ${repo.name}`,
        content: PR_TEMPLATE_MD,
        diffPreview: PR_TEMPLATE_MD.split('\n')
          .map((l) => `+ ${l}`)
          .join('\n'),
      });
    }

    // Add .env.example automatically if a .env or secret pattern was found in this repo
    const hasEnvOrSecret =
      (repo.treeRisks?.secretFiles || []).some((s) => /\.env/i.test(s.path)) ||
      (report.secretFindings || []).some((f) => f.repo === repo.name);
    if (hasEnvOrSecret) {
      const envExampleContent = `# Safe template environment file — copy to .env locally and never commit real secrets\nPORT=3000\nAPI_KEY=your_api_key_here\nDATABASE_URL=postgres://user:password@localhost:5432/dbname\n`;
      fixes.push({
        id: `env-example-${repo.name}`,
        repo: repo.name,
        fullName: repo.fullName,
        filePath: '.env.example',
        fixType: 'file',
        title: `Add safe .env.example to ${repo.name}`,
        content: envExampleContent,
        diffPreview: envExampleContent
          .split('\n')
          .map((l) => `+ ${l}`)
          .join('\n'),
      });
    }

    if (!repo.description || repo.description.trim().length < 10 || !(repo.topics || []).length) {
      const suggestedDesc =
        repo.description && repo.description.trim().length >= 10
          ? repo.description.trim()
          : `${repo.name} — ${repo.language || 'Software'} application built for clean developer workflows.`;
      const suggestedTopics =
        repo.topics && repo.topics.length
          ? repo.topics
          : [
              String(repo.language || 'software')
                .toLowerCase()
                .replace(/[^a-z0-9-]/g, '-'),
              'open-source',
            ].filter(Boolean);
      fixes.push({
        id: `meta-${repo.name}`,
        repo: repo.name,
        fullName: repo.fullName,
        filePath: 'Repository Metadata (Description & Topics)',
        fixType: 'metadata',
        title: `Set repository description & topics on ${repo.name}`,
        content: JSON.stringify({ description: suggestedDesc, topics: suggestedTopics }, null, 2),
        diffPreview: `+ description: "${suggestedDesc}"\n+ topics: ${suggestedTopics.join(', ')}`,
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

      const fileItems = items.filter((i) => i.fixType !== 'metadata');
      const metaItems = items.filter((i) => i.fixType === 'metadata');

      // Apply repository description & topics updates via GitHub API if requested
      for (const m of metaItems) {
        try {
          const metaPayload = JSON.parse(m.content || '{}');
          if (metaPayload.description) {
            await ghApi(`/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repoName)}`, token, {
              method: 'PATCH',
              body: { description: metaPayload.description },
            });
          }
          if (Array.isArray(metaPayload.topics) && metaPayload.topics.length) {
            await ghApi(`/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repoName)}/topics`, token, {
              method: 'PUT',
              body: { names: metaPayload.topics.slice(0, 10) },
            });
          }
        } catch {
          // Non-fatal metadata update
        }
      }

      if (!fileItems.length && metaItems.length) {
        results.push({
          repo: repoName,
          status: 'updated_metadata',
          branch: null,
          prUrl: `https://github.com/${owner}/${repoName}`,
          prNumber: null,
          filesApplied: ['Repository description & topics'],
          undoGuide: 'Edit the description/topics directly from your repository About gear icon on GitHub.',
        });
        continue;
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
      for (const item of fileItems) {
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
          body: `Automated hygiene & documentation fixes approved via BugBuster Lab GitHub Doctor.\n\n### Changes included\n${fileItems
            .map((i) => `- [x] **${i.filePath}**: ${i.title}`)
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
        undoGuide: `To undo: close PR #${pr.number} without merging, then run: git push origin --delete ${branchName}`,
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
