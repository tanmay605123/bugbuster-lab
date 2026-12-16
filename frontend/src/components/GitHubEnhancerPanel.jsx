import { useEffect, useState } from 'react';
import SafeMarkdown from './SafeMarkdown.jsx';
import { apiRequest } from '../utils/api.js';
import { copyTextNative, hapticTap } from '../utils/native.js';

const ROLES = [
  'Full-stack',
  'Frontend',
  'Backend',
  'AI-ML',
  'Embedded-Robotics',
  'Student',
  'Freelancer',
];

function downloadTextFile(filename, content) {
  const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export default function GitHubEnhancerPanel({ report }) {
  const [targetRole, setTargetRole] = useState(report?.targetRole || 'Full-stack');
  const [selectedRepo, setSelectedRepo] = useState(report?.repos?.[0]?.name || '');
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [readmeView, setReadmeView] = useState('preview'); // preview | raw
  const [repoFileTab, setRepoFileTab] = useState('readmeMd');
  const [copiedKey, setCopiedKey] = useState('');

  const runEnhance = async (roleVal = targetRole, repoVal = selectedRepo) => {
    setLoading(true);
    setError('');
    try {
      const res = await apiRequest('/api/github/enhance', {
        method: 'POST',
        timeoutMs: 25000,
        body: {
          username: report.username,
          targetRole: roleVal,
          repoName: repoVal,
          report,
        },
      });
      setData(res);
    } catch (err) {
      setError(err.message || 'Could not generate enhancements.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (report?.username) {
      runEnhance(targetRole, selectedRepo);
    }
  }, [report?.username]);

  const copyItem = async (key, text) => {
    hapticTap('light');
    await copyTextNative(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(''), 1800);
  };

  const repoFiles = data?.repoTemplates
    ? [
        { id: 'readmeMd', label: 'README.md', filename: 'README.md', content: data.repoTemplates.readmeMd },
        { id: 'gitignore', label: '.gitignore', filename: '.gitignore', content: data.repoTemplates.gitignore },
        { id: 'licenseText', label: 'LICENSE (MIT)', filename: 'LICENSE', content: data.repoTemplates.licenseText },
        { id: 'contributingMd', label: 'CONTRIBUTING.md', filename: 'CONTRIBUTING.md', content: data.repoTemplates.contributingMd },
        { id: 'securityMd', label: 'SECURITY.md', filename: 'SECURITY.md', content: data.repoTemplates.securityMd },
        { id: 'dependabotYml', label: 'dependabot.yml', filename: 'dependabot.yml', content: data.repoTemplates.dependabotYml },
        { id: 'ciWorkflow', label: 'ci.yml', filename: 'ci.yml', content: data.repoTemplates.ciWorkflow },
        { id: 'issueTemplate', label: 'bug_report.md', filename: 'bug_report.md', content: data.repoTemplates.issueTemplate },
        { id: 'prTemplate', label: 'PULL_REQUEST_TEMPLATE.md', filename: 'PULL_REQUEST_TEMPLATE.md', content: data.repoTemplates.prTemplate },
      ]
    : [];

  const activeRepoFile = repoFiles.find((f) => f.id === repoFileTab) || repoFiles[0];

  return (
    <div style={{ display: 'grid', gap: 20 }}>
      {/* Controls */}
      <section className="glass-card" style={{ padding: 20 }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'flex-end', justifyContent: 'space-between', gap: 12 }}>
          <div>
            <span className="status-badge status-sample" style={{ marginBottom: 8 }}>
              <span className="status-dot" aria-hidden="true" />
              {data?.source === 'anthropic' ? 'Powered by Claude (Anthropic)' : 'Smart Role-Tailored Generator'}
            </span>
            <h2 style={{ margin: 0, fontSize: '1.25rem' }}>AI Profile &amp; Repository Enhancer</h2>
            <p style={{ margin: '4px 0 0', fontSize: '0.88rem', color: 'var(--text-slate)' }}>
              All untrusted GitHub text is isolated as data only. Ready-to-copy bios, Profile README, per-repo configs, and career roadmap.
            </p>
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'flex-end' }}>
            <div>
              <label htmlFor="enhancer-role" className="field-label">Target Role</label>
              <select
                id="enhancer-role"
                className="input-field"
                value={targetRole}
                onChange={(e) => setTargetRole(e.target.value)}
              >
                {ROLES.map((r) => (
                  <option key={r} value={r}>{r}</option>
                ))}
              </select>
            </div>
            {(report.repos || []).length > 0 && (
              <div>
                <label htmlFor="enhancer-repo" className="field-label">Target Repo</label>
                <select
                  id="enhancer-repo"
                  className="input-field"
                  value={selectedRepo}
                  onChange={(e) => setSelectedRepo(e.target.value)}
                >
                  {report.repos.map((r) => (
                    <option key={r.name} value={r.name}>{r.name}</option>
                  ))}
                </select>
              </div>
            )}
            <button
              type="button"
              className="btn btn-primary"
              disabled={loading}
              onClick={() => runEnhance(targetRole, selectedRepo)}
            >
              {loading ? 'Generating…' : 'Regenerate Kit'}
            </button>
          </div>
        </div>
        {error && <p className="field-error-text" style={{ marginTop: 10 }}>{error}</p>}
      </section>

      {loading && !data && (
        <div className="card skeleton-card" style={{ padding: 28 }}>
          <div className="skeleton-line skeleton-line--lg" />
          <div className="skeleton-line skeleton-line--sm" />
        </div>
      )}

      {data && (
        <>
          {/* Headline & 3 Bio Variants */}
          <section className="card" style={{ padding: 20 }}>
            <h3 style={{ margin: '0 0 10px', fontSize: '1.12rem' }}>Professional Headline &amp; Bio Variants</h3>
            <div style={{ padding: 12, borderRadius: 12, background: 'var(--accent-soft)', marginBottom: 14, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
              <div>
                <div style={{ fontSize: '0.78rem', color: 'var(--accent)', fontWeight: 700 }}>HEADLINE</div>
                <strong>{data.headline}</strong>
              </div>
              <button type="button" className="btn btn-secondary" onClick={() => copyItem('headline', data.headline)}>
                {copiedKey === 'headline' ? 'Copied!' : 'Copy'}
              </button>
            </div>

            <div className="grid-3-stack">
              {[
                ['formal', 'Formal Bio'],
                ['friendly', 'Friendly Bio'],
                ['short', 'Short Bio'],
              ].map(([key, label]) => (
                <div key={key} style={{ padding: 14, borderRadius: 12, background: 'var(--bg-subtle)', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 10 }}>
                  <div>
                    <div style={{ fontWeight: 700, fontSize: '0.86rem', marginBottom: 6 }}>{label}</div>
                    <p style={{ margin: 0, fontSize: '0.9rem', color: 'var(--text-slate)' }}>{data.bios?.[key]}</p>
                  </div>
                  <button type="button" className="btn btn-secondary" onClick={() => copyItem(`bio-${key}`, data.bios?.[key] || '')}>
                    {copiedKey === `bio-${key}` ? 'Copied!' : `Copy ${label}`}
                  </button>
                </div>
              ))}
            </div>
          </section>

          {/* Profile README Studio */}
          <section className="card" style={{ padding: 20 }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 10, marginBottom: 14 }}>
              <div>
                <h3 style={{ margin: 0, fontSize: '1.15rem' }}>Profile README Studio ({report.username}/{report.username})</h3>
                <p style={{ margin: '2px 0 0', fontSize: '0.85rem', color: 'var(--text-slate)' }}>
                  Rendered with XSS-safe Markdown sanitizer.
                </p>
              </div>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className={`btn ${readmeView === 'preview' ? 'btn-primary' : 'btn-secondary'}`}
                  onClick={() => setReadmeView('preview')}
                >
                  Live Preview
                </button>
                <button
                  type="button"
                  className={`btn ${readmeView === 'raw' ? 'btn-primary' : 'btn-secondary'}`}
                  onClick={() => setReadmeView('raw')}
                >
                  Raw Markdown
                </button>
                <button type="button" className="btn btn-secondary" onClick={() => copyItem('profile-readme', data.profileReadmeMd)}>
                  {copiedKey === 'profile-readme' ? 'Copied!' : 'Copy'}
                </button>
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => downloadTextFile('README.md', data.profileReadmeMd)}
                >
                  Download README.md
                </button>
              </div>
            </div>

            {readmeView === 'preview' ? (
              <SafeMarkdown content={data.profileReadmeMd} />
            ) : (
              <pre className="code-block">{data.profileReadmeMd}</pre>
            )}
          </section>

          {/* Per-Repo Fix Kit */}
          {data.repoTemplates && (
            <section className="card" style={{ padding: 20 }}>
              <h3 style={{ margin: '0 0 8px', fontSize: '1.15rem' }}>
                Per-Repo Upgrade Kit: {data.repoTemplates.repoName}
              </h3>
              <div style={{ padding: 12, borderRadius: 12, background: 'var(--bg-subtle)', marginBottom: 14 }}>
                <div style={{ fontSize: '0.82rem', color: 'var(--text-slate)', marginBottom: 4 }}>
                  <strong>Suggested Description:</strong> {data.repoTemplates.rewrittenDescription}
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 6 }}>
                  {(data.repoTemplates.suggestedTopics || []).map((t) => (
                    <span key={t} className="pill-tag">#{t}</span>
                  ))}
                </div>
              </div>

              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 12 }}>
                {repoFiles.map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    className={`btn ${repoFileTab === f.id ? 'btn-primary' : 'btn-secondary'}`}
                    style={{ minHeight: 36, padding: '6px 12px', fontSize: '0.82rem' }}
                    onClick={() => setRepoFileTab(f.id)}
                  >
                    {f.label}
                  </button>
                ))}
              </div>

              {activeRepoFile && (
                <div>
                  <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginBottom: 8 }}>
                    <button
                      type="button"
                      className="btn btn-secondary"
                      onClick={() => copyItem(`rf-${activeRepoFile.id}`, activeRepoFile.content)}
                    >
                      {copiedKey === `rf-${activeRepoFile.id}` ? 'Copied!' : `Copy ${activeRepoFile.label}`}
                    </button>
                    <button
                      type="button"
                      className="btn btn-secondary"
                      onClick={() => downloadTextFile(activeRepoFile.filename, activeRepoFile.content)}
                    >
                      Download {activeRepoFile.filename}
                    </button>
                  </div>
                  <pre className="code-block">{activeRepoFile.content}</pre>
                </div>
              )}
            </section>
          )}

          {/* 30-Day Roadmap & Project Ideas */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(290px, 1fr))', gap: 18 }}>
            <section className="card" style={{ padding: 20 }}>
              <h3 style={{ margin: '0 0 12px', fontSize: '1.12rem' }}>30-Day Improvement Roadmap</h3>
              <div style={{ display: 'grid', gap: 10 }}>
                {(data.roadmap30Days || []).map((w) => (
                  <div key={w.week} style={{ padding: 12, borderRadius: 12, background: 'var(--bg-subtle)' }}>
                    <div style={{ fontWeight: 700, marginBottom: 4, color: 'var(--accent)' }}>{w.week}</div>
                    <ul style={{ margin: 0, paddingLeft: 18, fontSize: '0.88rem', color: 'var(--text-slate)' }}>
                      {w.tasks.map((t) => (
                        <li key={t}>{t}</li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            </section>

            <section className="card" style={{ padding: 20 }}>
              <h3 style={{ margin: '0 0 12px', fontSize: '1.12rem' }}>Project Ideas for {data.targetRole}</h3>
              <div style={{ display: 'grid', gap: 10, marginBottom: 18 }}>
                {(data.projectIdeas || []).map((idea) => (
                  <div key={idea.title} style={{ padding: 12, borderRadius: 12, background: 'var(--bg-subtle)' }}>
                    <div style={{ fontWeight: 700 }}>{idea.title}</div>
                    <div style={{ fontSize: '0.86rem', color: 'var(--text-slate)', marginTop: 2 }}>{idea.why}</div>
                  </div>
                ))}
              </div>

              <h3 style={{ margin: '0 0 8px', fontSize: '1.08rem' }}>Resume Summary</h3>
              <p style={{ fontSize: '0.88rem', color: 'var(--text-slate)', margin: '0 0 8px' }}>{data.resumeSummary}</p>
              <button type="button" className="btn btn-secondary" onClick={() => copyItem('resume', data.resumeSummary)}>
                {copiedKey === 'resume' ? 'Copied!' : 'Copy Resume Summary'}
              </button>

              <h3 style={{ margin: '16px 0 8px', fontSize: '1.08rem' }}>LinkedIn &ldquo;About&rdquo;</h3>
              <p style={{ fontSize: '0.88rem', color: 'var(--text-slate)', whiteSpace: 'pre-line', margin: '0 0 8px' }}>{data.linkedinAbout}</p>
              <button type="button" className="btn btn-secondary" onClick={() => copyItem('linkedin', data.linkedinAbout)}>
                {copiedKey === 'linkedin' ? 'Copied!' : 'Copy LinkedIn About'}
              </button>
            </section>
          </div>
        </>
      )}
    </div>
  );
}
