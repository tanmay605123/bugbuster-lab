import { useEffect, useMemo, useState } from 'react';
import { computeGapAnalysisClient } from '../utils/gapAnalysisClient.js';
import { SENIORITY_LEVELS, TARGET_ROLES } from '../utils/targetRoles.js';
import { apiRequest } from '../utils/api.js';
import { copyTextNative, hapticTap } from '../utils/native.js';
import GitHubEnhancerPanel from './GitHubEnhancerPanel.jsx';
import CodeBlockWithCopy from './security/CodeBlockWithCopy.jsx';

const BUGBUSTER_GH_ACTION = `name: BugBuster GitHub Doctor
on:
  push:
    branches: [main, master]
  pull_request:
    branches: [main, master]

jobs:
  audit:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 22
      - name: Run BugBuster Scan CLI
        run: npx bugbuster scan https://bugbuster-lab.vercel.app --threshold 75`;

export default function RoadmapTab({
  report,
  onRoleUpdate,
}) {
  const initialRoles = report.targetRoles?.length ? report.targetRoles : [report.targetRole || 'Full-stack'];
  const [selectedRole, setSelectedRole] = useState(initialRoles[0] || 'Full-stack');
  const [seniority, setSeniority] = useState(report.seniority || 'Junior');
  const [savedTasks, setSavedTasks] = useState({});
  const [creatingRepo, setCreatingRepo] = useState('');
  const [repoMessage, setRepoMessage] = useState('');
  const [digestOptIn, setDigestOptIn] = useState(false);
  const [digestMsg, setDigestMsg] = useState('');

  useEffect(() => {
    if (!report?.username) return;
    apiRequest(`/api/github/roadmap/${encodeURIComponent(report.username)}`)
      .then((res) => {
        const map = {};
        for (const t of res.tasks || []) {
          map[t.taskKey] = Boolean(t.completed);
        }
        setSavedTasks(map);
      })
      .catch(() => {});
  }, [report?.username]);

  const gapData = useMemo(
    () => computeGapAnalysisClient(report, [selectedRole], seniority, savedTasks),
    [report, selectedRole, seniority, savedTasks]
  );

  const resumeSummary = useMemo(() => {
    const langs = (report.languageBreakdown || []).slice(0, 4).map((l) => l.language).filter(Boolean);
    const langText = langs.length ? langs.join(', ') : 'modern software stacks';
    const topRepos = (report.repos || [])
      .filter((r) => !r.fork)
      .slice(0, 3)
      .map((r) => `${r.name}${r.description ? ` (${r.description})` : ''}`);
    const totalRepos = report.stats?.totalRepos ?? (report.repos?.length || 0);
    const totalStars = report.stats?.totalStars ?? 0;
    const linkedinAbout = `${seniority} ${selectedRole} developer building open-source tools in ${langText}. Maintained ${totalRepos} public repositories with ${totalStars} community stars (BugBuster GitHub Score: ${report.overallScore}/100). Key projects: ${topRepos.join('; ') || `@${report.username} repositories`}.`;
    const bullets = [
      `• Built and maintained ${totalRepos} public repositories across ${langText}, earning ${totalStars} GitHub stars and achieving a verified ${report.overallScore}/100 GitHub Doctor score.`,
      topRepos[0]
        ? `• Engineered ${topRepos[0]} with documented setup and versioned source control; improved reliability/adoption by [ADD METRIC % OR USERS].`
        : `• Delivered end-to-end ${selectedRole} applications with structured documentation and automated checks; impacted [ADD METRIC].`,
      `• Applied automated dependency auditing, secret hygiene, and repository documentation best practices for ${selectedRole} engineering readiness.`,
    ].join('\n');
    return { linkedinAbout, bullets };
  }, [report, selectedRole, seniority]);

  const toggleTask = async (task) => {
    hapticTap('light');
    const nextVal = !task.completed;
    setSavedTasks((prev) => ({ ...prev, [task.taskKey]: nextVal }));
    try {
      await apiRequest(`/api/github/roadmap/${encodeURIComponent(report.username)}`, {
        method: 'PATCH',
        body: {
          taskKey: task.taskKey,
          week: task.week,
          title: task.title,
          completed: nextVal,
        },
      });
    } catch {
      // keep optimistic UI update
    }
  };

  const handleCreateStarterRepo = async (idea) => {
    hapticTap('medium');
    setCreatingRepo(idea.title);
    setRepoMessage('');
    const slug = idea.title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 48);

    try {
      const res = await apiRequest('/api/github/starter-repo', {
        method: 'POST',
        body: {
          repoName: slug,
          description: idea.why,
          readmeOutline: idea.readmeOutline,
        },
      });
      setRepoMessage(`Created starter repository: ${res.fullName} (${res.repoUrl})`);
    } catch (err) {
      setRepoMessage(err.message || 'Connect GitHub OAuth (Deep Scan) first to scaffold a repo.');
    } finally {
      setCreatingRepo('');
    }
  };

  const toggleDigest = async () => {
    const next = !digestOptIn;
    setDigestOptIn(next);
    try {
      const res = await apiRequest('/api/github/digest-preference', {
        method: 'POST',
        body: { optIn: next },
      });
      setDigestMsg(
        next
          ? `Weekly digest enabled. Unsubscribe link: ${res.unsubscribeUrl || 'active in settings'}`
          : 'Weekly digest turned off.'
      );
    } catch {
      setDigestMsg('Sign in to save weekly email digest preferences.');
    }
  };

  const isPublicOtherAccount = !report.isOwner && !report.isSample && report.scanLevel !== 'deep';
  const commitCoach = report.commitCoach || { totalAnalyzed: 0, conventionalRatio: 0, weakCount: 0, examples: [] };

  return (
    <div style={{ display: 'grid', gap: 20 }}>
      {/* Role Fit Summary & Instant Switch */}
      <section className="glass-card" style={{ padding: 20 }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 14 }}>
          <div>
            <span className="status-badge status-sample" style={{ marginBottom: 8 }}>
              Role Fit &amp; Gap Analysis
            </span>
            <h2 style={{ margin: '0 0 4px', fontSize: '1.25rem' }}>
              Role Fit Score: <span style={{ color: 'var(--accent)' }}>{gapData.roleFitScore}/100</span> for {selectedRole} ({seniority})
            </h2>
            <p style={{ margin: 0, fontSize: '0.88rem', color: 'var(--text-slate)' }}>{gapData.roleSummary}</p>
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <select
              aria-label="Target role for gap analysis"
              className="input-field"
              style={{ minHeight: 44, width: 'auto' }}
              value={selectedRole}
              onChange={(e) => {
                setSelectedRole(e.target.value);
                onRoleUpdate?.([e.target.value], seniority);
              }}
            >
              {TARGET_ROLES.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
            <select
              aria-label="Seniority tier for gap analysis"
              className="input-field"
              style={{ minHeight: 44, width: 'auto' }}
              value={seniority}
              onChange={(e) => {
                setSeniority(e.target.value);
                onRoleUpdate?.([selectedRole], e.target.value);
              }}
            >
              {SENIORITY_LEVELS.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>
        </div>
      </section>

      {/* Skill Evidence Map + Prioritized Gaps */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(290px, 1fr))', gap: 18 }}>
        <section className="card" style={{ padding: 20 }}>
          <h3 style={{ margin: '0 0 10px', fontSize: '1.08rem' }}>Skill Evidence Map</h3>
          <div style={{ marginBottom: 14 }}>
            <div style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--status-pass)', marginBottom: 6 }}>
              ✓ Proven in repository code ({gapData.provenSkills.length})
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
              {gapData.provenSkills.length ? (
                gapData.provenSkills.map((s) => (
                  <span key={s} className="status-badge status-pass">
                    {s}
                  </span>
                ))
              ) : (
                <span className="muted" style={{ fontSize: '0.85rem' }}>
                  No role-matched languages/topics tagged yet.
                </span>
              )}
            </div>
          </div>

          <div>
            <div style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--status-warning)', marginBottom: 6 }}>
              ! Claimed in bio without repo proof ({gapData.claimedNotProven.length})
            </div>
            {gapData.claimedNotProven.length ? (
              <ul style={{ margin: 0, paddingLeft: 18, fontSize: '0.86rem' }}>
                {gapData.claimedNotProven.map((c) => (
                  <li key={c}>{c}</li>
                ))}
              </ul>
            ) : (
              <div style={{ fontSize: '0.85rem', color: 'var(--text-slate)' }}>
                Great — every keyword in your bio is backed by visible repositories.
              </div>
            )}
          </div>
        </section>

        <section className="card" style={{ padding: 20 }}>
          <h3 style={{ margin: '0 0 10px', fontSize: '1.08rem' }}>Prioritized Skill &amp; Engineering Gaps</h3>
          {gapData.gaps.length === 0 ? (
            <div style={{ padding: 12, borderRadius: 10, background: 'var(--status-pass-bg)', color: 'var(--status-pass)', fontWeight: 600 }}>
              ✓ You cover every core signal expected for {selectedRole}!
            </div>
          ) : (
            <div style={{ display: 'grid', gap: 8 }}>
              {gapData.gaps.map((g) => (
                <div
                  key={g.key}
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: 8,
                    padding: 10,
                    borderRadius: 10,
                    background: 'var(--bg-subtle)',
                  }}
                >
                  <span style={{ fontSize: '0.88rem', fontWeight: 600 }}>{g.label}</span>
                  <span className={`status-badge ${g.impact === 'High' ? 'status-fail' : 'status-warning'}`}>
                    {g.impact} (+{g.pointsImpact})
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* 3 Project Ideas Closing the Biggest Gaps */}
      <section className="card" style={{ padding: 20 }}>
        <h3 style={{ margin: '0 0 4px', fontSize: '1.12rem' }}>3 Tailored Project Ideas to Close Your Gaps</h3>
        <p style={{ margin: '0 0 14px', fontSize: '0.86rem', color: 'var(--text-slate)' }}>
          Pick one to close your top {selectedRole} skill gaps with a 1-week MVP or 4-week flagship build.
        </p>

        {repoMessage && (
          <div role="status" style={{ marginBottom: 12, padding: 12, borderRadius: 10, background: 'var(--accent-soft)', fontWeight: 600, fontSize: '0.88rem' }}>
            {repoMessage}
          </div>
        )}

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 14 }}>
          {gapData.projectIdeas.map((idea) => (
            <article key={idea.title} style={{ padding: 16, borderRadius: 14, background: 'var(--bg-subtle)', border: '1px solid var(--border)', display: 'grid', gap: 10, alignContent: 'space-between' }}>
              <div style={{ display: 'grid', gap: 8 }}>
                <h4 style={{ margin: 0, fontSize: '1rem' }}>{idea.title}</h4>
                <p style={{ margin: 0, fontSize: '0.84rem', color: 'var(--text-slate)' }}>{idea.why}</p>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
                  {(idea.stack || []).map((t) => (
                    <span key={t} className="pill-tag">{t}</span>
                  ))}
                </div>
                <div style={{ fontSize: '0.82rem' }}>
                  <strong>1-week scope:</strong> {idea.scope1Week}
                </div>
                <div style={{ fontSize: '0.82rem' }}>
                  <strong>4-week scope:</strong> {idea.scope4Weeks}
                </div>
              </div>

              {!isPublicOtherAccount && (
                <button
                  type="button"
                  className="btn btn-primary"
                  style={{ minHeight: 44, width: '100%', fontSize: '0.85rem' }}
                  disabled={creatingRepo === idea.title}
                  onClick={() => handleCreateStarterRepo(idea)}
                >
                  {creatingRepo === idea.title ? 'Creating starter repo…' : 'Create starter repo'}
                </button>
              )}
            </article>
          ))}
        </div>
      </section>

      {/* Resume & LinkedIn Summary (CV Ready) */}
      <section className="card" style={{ padding: 20 }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 10, marginBottom: 12 }}>
          <div>
            <h3 style={{ margin: '0 0 2px', fontSize: '1.12rem' }}>Resume &amp; LinkedIn Summary (Verified Data Only)</h3>
            <p style={{ margin: 0, fontSize: '0.85rem', color: 'var(--text-slate)' }}>
              Grounded strictly in your inspected GitHub profile and repositories. Replace <code>[ADD METRIC]</code> with real numbers before sending.
            </p>
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            <button
              type="button"
              className="btn btn-secondary"
              style={{ minHeight: 40 }}
              onClick={async () => {
                hapticTap('light');
                await copyTextNative(resumeSummary.linkedinAbout);
                setDigestMsg('LinkedIn About summary copied to clipboard.');
              }}
            >
              Copy LinkedIn About
            </button>
            <button
              type="button"
              className="btn btn-primary"
              style={{ minHeight: 40 }}
              onClick={async () => {
                hapticTap('light');
                await copyTextNative(resumeSummary.bullets);
                setDigestMsg('CV resume bullets copied to clipboard.');
              }}
            >
              Copy CV Bullets
            </button>
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: 14 }}>
          <div style={{ padding: 14, borderRadius: 12, background: 'var(--bg-subtle)' }}>
            <div style={{ fontWeight: 700, fontSize: '0.88rem', marginBottom: 6 }}>LinkedIn &ldquo;About&rdquo; Draft</div>
            <p style={{ margin: 0, fontSize: '0.88rem', lineHeight: 1.55 }}>{resumeSummary.linkedinAbout}</p>
          </div>
          <div style={{ padding: 14, borderRadius: 12, background: 'var(--bg-subtle)' }}>
            <div style={{ fontWeight: 700, fontSize: '0.88rem', marginBottom: 6 }}>CV / Resume Project Bullets</div>
            <pre style={{ margin: 0, fontSize: '0.82rem', whiteSpace: 'pre-wrap', fontFamily: 'inherit', lineHeight: 1.55 }}>
              {resumeSummary.bullets}
            </pre>
          </div>
        </div>
      </section>

      {/* Interactive 30-Day Checklist */}
      <section className="card" style={{ padding: 20 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: 12 }}>
          <div>
            <h3 style={{ margin: '0 0 2px', fontSize: '1.12rem' }}>Interactive 30-Day Improvement Checklist</h3>
            <p style={{ margin: 0, fontSize: '0.85rem', color: 'var(--text-slate)' }}>
              30–60 minute tasks that automatically tick themselves when a re-scan detects them on GitHub.
            </p>
          </div>
          <span className="pill-tag" style={{ fontWeight: 700 }}>
            {gapData.roadmapTasks.filter((t) => t.completed).length} / {gapData.roadmapTasks.length} completed
          </span>
        </div>

        <div style={{ display: 'grid', gap: 8 }}>
          {gapData.roadmapTasks.map((task) => (
            <label
              key={task.taskKey}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 10,
                padding: '10px 14px',
                borderRadius: 12,
                background: task.completed ? 'var(--status-pass-bg)' : 'var(--bg-subtle)',
                cursor: 'pointer',
                minHeight: 44,
              }}
            >
              <input
                type="checkbox"
                checked={Boolean(task.completed)}
                onChange={() => toggleTask(task)}
              />
              <span className="pill-tag">Week {task.week} · {task.duration}</span>
              <span style={{ flex: 1, fontWeight: 600, fontSize: '0.9rem' }}>{task.title}</span>
              {task.autoVerified && <span className="status-badge status-pass">Auto-verified ✓</span>}
            </label>
          ))}
        </div>
      </section>

      {/* Commit-Message Coach + CI Action Template + Weekly Digest (2.F8) */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(290px, 1fr))', gap: 18 }}>
        <section className="card" style={{ padding: 20 }}>
          <h3 style={{ margin: '0 0 6px', fontSize: '1.08rem' }}>Commit-Message Coach</h3>
          <p style={{ margin: '0 0 12px', fontSize: '0.85rem', color: 'var(--text-slate)' }}>
            {commitCoach.conventionalRatio}% Conventional Commits across {commitCoach.totalAnalyzed} inspected commits.
          </p>
          {commitCoach.examples?.length ? (
            <div style={{ display: 'grid', gap: 10 }}>
              {commitCoach.examples.map((ex, i) => (
                <div key={i} style={{ padding: 10, borderRadius: 10, background: 'var(--bg-subtle)', fontSize: '0.84rem' }}>
                  <div style={{ color: 'var(--status-warning)' }}>Original: <code>{ex.original}</code></div>
                  <div style={{ color: 'var(--status-pass)', marginTop: 4 }}>Try: <code>{ex.suggested}</code></div>
                </div>
              ))}
            </div>
          ) : (
            <div style={{ fontSize: '0.86rem', color: 'var(--text-slate)' }}>
              Your recent commits are clear and descriptive! Keep using prefixes like <code>feat:</code> and <code>fix:</code>.
            </div>
          )}

          <div style={{ marginTop: 16, paddingTop: 14, borderTop: '1px solid var(--border)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
              <div>
                <div style={{ fontWeight: 700, fontSize: '0.92rem' }}>Weekly Progress Digest</div>
                <div style={{ fontSize: '0.8rem', color: 'var(--text-slate)' }}>Score changes + next 3 quick wins (with 1-click unsubscribe).</div>
              </div>
              <button type="button" className={digestOptIn ? 'btn btn-primary' : 'btn btn-secondary'} style={{ minHeight: 44 }} onClick={toggleDigest}>
                {digestOptIn ? 'Subscribed ✓' : 'Enable digest'}
              </button>
            </div>
            {digestMsg && <p style={{ fontSize: '0.82rem', color: 'var(--accent)', margin: '8px 0 0' }}>{digestMsg}</p>}
          </div>
        </section>

        <section className="card" style={{ padding: 20 }}>
          <h3 style={{ margin: '0 0 6px', fontSize: '1.08rem' }}>CI GitHub Action: bugbuster-scan.yml</h3>
          <p style={{ margin: '0 0 10px', fontSize: '0.85rem', color: 'var(--text-slate)' }}>
            Automatically re-scan on every push or PR and catch regressions early.
          </p>
          <CodeBlockWithCopy
            code={BUGBUSTER_GH_ACTION}
            label="Copy bugbuster-scan.yml"
            ariaLabel="Copy bugbuster-scan.yml GitHub Action workflow"
          />
        </section>
      </div>

      {/* Existing AI Enhancer Studio */}
      <GitHubEnhancerPanel report={report} />
    </div>
  );
}
