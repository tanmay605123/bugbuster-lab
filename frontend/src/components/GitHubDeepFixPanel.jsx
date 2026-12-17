import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { apiRequest } from '../utils/api.js';

const MANUAL_CHECKLIST = [
  {
    title: 'Upload a custom profile photo & headline bio',
    desc: 'GitHub does not expose an API to change your avatar or pinned repos.',
    href: 'https://github.com/settings/profile',
    cta: 'Edit Profile Settings ↗',
  },
  {
    title: 'Pin your top 6 flagship repositories',
    desc: 'Click "Customize your pins" on your GitHub profile page.',
    href: 'https://github.com',
    cta: 'Open GitHub Profile ↗',
  },
  {
    title: 'Enable Two-Factor Authentication (2FA)',
    desc: 'Protect your account with passkeys or an authenticator app.',
    href: 'https://github.com/settings/security',
    cta: 'Security Settings ↗',
  },
  {
    title: 'Keep personal email private in git commits',
    desc: 'Enable "Keep my email addresses private" and use @users.noreply.github.com.',
    href: 'https://github.com/settings/emails',
    cta: 'Email Privacy Settings ↗',
  },
];

const PR_PROGRESS_STEPS = [
  'Validating explicit consent & branch names',
  'Creating bugbuster/* branches from default branch',
  'Committing approved files via GitHub API',
  'Opening Pull Requests & recording audit log',
];

export default function GitHubDeepFixPanel({ report }) {
  const [fixes, setFixes] = useState([]);
  const [editedContents, setEditedContents] = useState({});
  const [editingId, setEditingId] = useState(null);
  const [licenseType, setLicenseType] = useState('MIT');
  const [selectedIds, setSelectedIds] = useState(new Set());
  const [oauthConnected, setOauthConnected] = useState(false);
  const [oauthLogin, setOauthLogin] = useState(null);
  const [approved, setApproved] = useState(false);
  const [applying, setApplying] = useState(false);
  const [progressStep, setProgressStep] = useState(0);
  const [applyResults, setApplyResults] = useState(null);
  const [auditLogs, setAuditLogs] = useState([]);
  const [error, setError] = useState('');

  const isPublicOtherAccount =
    !report?.isOwner &&
    !report?.isSample &&
    !(oauthConnected && oauthLogin?.toLowerCase() === String(report?.username || '').toLowerCase());

  useEffect(() => {
    if (!report) return;
    apiRequest('/api/github/preview-fixes', {
      method: 'POST',
      body: { report, licenseType },
    })
      .then((res) => {
        const list = res.fixes || [];
        setFixes(list);
        setSelectedIds(new Set(list.map((f) => f.id)));
        setOauthConnected(Boolean(res.oauthConnected));
        setOauthLogin(res.oauthLogin || null);
      })
      .catch(() => {});
  }, [report, licenseType]);

  const loadAuditLogs = () => {
    apiRequest('/api/github/audit-log')
      .then((res) => setAuditLogs(res.logs || []))
      .catch(() => {});
  };

  useEffect(() => {
    if (oauthConnected) loadAuditLogs();
  }, [oauthConnected]);

  const toggleFix = (id) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const runBatchFixes = async (targetFixes) => {
    setError('');
    if (!targetFixes.length) {
      setError('Select at least one fix to apply.');
      return;
    }
    if (!approved) {
      setError('Please tick the confirmation checkbox before creating Pull Requests.');
      return;
    }

    setApplying(true);
    setProgressStep(0);
    const stepTimer = setInterval(() => {
      setProgressStep((s) => (s < PR_PROGRESS_STEPS.length - 1 ? s + 1 : s));
    }, 550);

    try {
      const prepared = targetFixes.map((f) => ({
        ...f,
        content: editedContents[f.id] ?? f.content,
      }));
      const res = await apiRequest('/api/github/apply-fixes', {
        method: 'POST',
        timeoutMs: 35000,
        body: {
          username: report.username,
          approved: true,
          fixes: prepared,
        },
      });
      setApplyResults(res.results || []);
      // Require fresh confirmation for any subsequent batch (2.F3)
      setApproved(false);
      loadAuditLogs();
    } catch (err) {
      setError(err.message || 'Could not create Pull Requests.');
    } finally {
      clearInterval(stepTimer);
      setApplying(false);
    }
  };

  const handleApplySelected = () => {
    const chosen = fixes.filter((f) => selectedIds.has(f.id));
    runBatchFixes(chosen);
  };

  const handleFixEverything = () => {
    setSelectedIds(new Set(fixes.map((f) => f.id)));
    runBatchFixes(fixes);
  };

  return (
    <div style={{ display: 'grid', gap: 20 }}>
      <section className="glass-card" style={{ padding: 20 }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
          <div>
            <h2 style={{ margin: '0 0 4px', fontSize: '1.2rem' }}>Fix-by-Pull-Request Studio</h2>
            <p style={{ margin: 0, fontSize: '0.88rem', color: 'var(--text-slate)' }}>
              Every fix creates a separate branch (<code>bugbuster/fix-...</code>) and opens one Pull Request per repo. Never pushes directly to main or deletes history.
            </p>
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
            <select
              aria-label="Choose default license for missing repositories"
              className="input-field"
              style={{ minHeight: 44, width: 'auto' }}
              value={licenseType}
              onChange={(e) => setLicenseType(e.target.value)}
            >
              <option value="MIT">License: MIT</option>
              <option value="Apache-2.0">License: Apache-2.0</option>
              <option value="GPL-3.0">License: GPL-3.0</option>
            </select>
            <Link
              to={`/github/connect?next=${encodeURIComponent(`/report/github/${report.shareToken}`)}`}
              className="btn btn-secondary"
              style={{ minHeight: 44 }}
            >
              {oauthConnected ? `Connected as @${oauthLogin}` : 'Connect GitHub OAuth'}
            </Link>
          </div>
        </div>

        {isPublicOtherAccount && (
          <div
            role="status"
            style={{
              marginTop: 12,
              padding: '10px 14px',
              borderRadius: 12,
              background: 'var(--status-warning-bg)',
              color: 'var(--status-warning)',
              fontWeight: 600,
              fontSize: '0.88rem',
            }}
          >
            Public scan mode: write actions are disabled for accounts other than your own connected GitHub user.
          </div>
        )}
      </section>

      {fixes.length === 0 ? (
        <div className="card" style={{ padding: 24, color: 'var(--text-slate)' }}>
          All inspected repositories already have Profile README, README.md, LICENSE, .gitignore, SECURITY.md, CODE_OF_CONDUCT.md, templates, Dependabot, and CI configured!
        </div>
      ) : (
        <section className="card" style={{ padding: 20 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginBottom: 14 }}>
            <strong>{selectedIds.size} of {fixes.length} fixes selected</strong>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button
                type="button"
                className="btn btn-secondary"
                style={{ minHeight: 44 }}
                onClick={() => setSelectedIds(new Set(fixes.map((f) => f.id)))}
              >
                Select all
              </button>
              <button
                type="button"
                className="btn btn-secondary"
                style={{ minHeight: 44 }}
                onClick={() => setSelectedIds(new Set())}
              >
                Clear
              </button>
              {!isPublicOtherAccount && (
                <button
                  type="button"
                  className="btn btn-primary"
                  style={{ minHeight: 44 }}
                  disabled={applying || !oauthConnected || !approved}
                  onClick={handleFixEverything}
                >
                  Fix everything ({fixes.length})
                </button>
              )}
            </div>
          </div>

          <div style={{ display: 'grid', gap: 12, marginBottom: 18 }}>
            {fixes.map((fix) => {
              const checked = selectedIds.has(fix.id);
              const isEditing = editingId === fix.id;
              const currentText = editedContents[fix.id] ?? fix.content;

              return (
                <div key={fix.id} style={{ padding: 14, borderRadius: 12, border: '1px solid var(--border)', background: 'var(--bg-subtle)' }}>
                  <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 10, marginBottom: 8 }}>
                    <label style={{ display: 'flex', alignItems: 'center', gap: 10, cursor: 'pointer', fontWeight: 700, minHeight: 44 }}>
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleFix(fix.id)}
                      />
                      <span>{fix.title}</span>
                    </label>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
                      <span className="pill-tag">{fix.repo}/{fix.filePath}</span>
                      <button
                        type="button"
                        className="btn btn-secondary"
                        style={{ minHeight: 38, padding: '4px 10px', fontSize: '0.8rem' }}
                        onClick={() => setEditingId(isEditing ? null : fix.id)}
                      >
                        {isEditing ? 'Preview diff' : 'Edit file'}
                      </button>
                      {!isPublicOtherAccount && (
                        <button
                          type="button"
                          className="btn btn-secondary"
                          style={{ minHeight: 38, padding: '4px 10px', fontSize: '0.8rem' }}
                          disabled={applying || !oauthConnected || !approved}
                          onClick={() => runBatchFixes([fix])}
                        >
                          Fix this PR
                        </button>
                      )}
                    </div>
                  </div>

                  {isEditing ? (
                    <textarea
                      className="input-field"
                      rows={8}
                      aria-label={`Edit content for ${fix.repo}/${fix.filePath}`}
                      value={currentText}
                      onChange={(e) =>
                        setEditedContents((prev) => ({
                          ...prev,
                          [fix.id]: e.target.value,
                        }))
                      }
                      style={{ fontFamily: 'monospace', fontSize: '0.82rem' }}
                    />
                  ) : (
                    <pre className="code-block" style={{ maxHeight: 160, overflowY: 'auto' }}>
                      {fix.diffPreview}
                    </pre>
                  )}
                </div>
              );
            })}
          </div>

          {!isPublicOtherAccount && (
            <>
              <label style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 14, fontSize: '0.9rem', minHeight: 44 }}>
                <input type="checkbox" checked={approved} onChange={(e) => setApproved(e.target.checked)} />
                <span>
                  I approve creating new branches (<code>bugbuster/fix-*</code>) and opening one Pull Request per repo for this batch.
                </span>
              </label>

              {error && <p role="alert" className="field-error-text" style={{ marginBottom: 12 }}>{error}</p>}

              {applying && (
                <div className="card" aria-live="polite" style={{ padding: 14, marginBottom: 14, background: 'var(--accent-soft)' }}>
                  <div style={{ fontWeight: 700, color: 'var(--accent)', marginBottom: 6 }}>
                    Step {progressStep + 1} of {PR_PROGRESS_STEPS.length}: {PR_PROGRESS_STEPS[progressStep]}…
                  </div>
                  <div className="category-bar-track" style={{ height: 8 }}>
                    <div
                      className="category-bar-fill"
                      style={{
                        width: `${Math.round(((progressStep + 1) / PR_PROGRESS_STEPS.length) * 100)}%`,
                        background: 'var(--accent)',
                      }}
                    />
                  </div>
                </div>
              )}

              <button
                type="button"
                className="btn btn-primary"
                style={{ minHeight: 44 }}
                disabled={applying || !oauthConnected || selectedIds.size === 0}
                onClick={handleApplySelected}
              >
                {applying ? 'Creating Pull Requests…' : `Fix selected (${selectedIds.size}) via Pull Requests`}
              </button>
            </>
          )}

          {applyResults && (
            <div style={{ marginTop: 18, display: 'grid', gap: 10 }}>
              <h3 style={{ margin: 0, fontSize: '1.05rem' }}>Pull Request Results</h3>
              {applyResults.map((r) => (
                <div
                  key={r.repo}
                  style={{
                    padding: 14,
                    borderRadius: 12,
                    background: r.status === 'failed' ? 'var(--status-fail-bg)' : 'var(--status-pass-bg)',
                  }}
                >
                  <div>
                    <strong>{r.repo}</strong>:{' '}
                    {r.status === 'created' ? (
                      <>
                        PR #{r.prNumber} opened ({r.filesApplied.join(', ')}) —{' '}
                        <a href={r.prUrl} target="_blank" rel="noopener noreferrer" style={{ textDecoration: 'underline', fontWeight: 700 }}>
                          Open Pull Request ↗
                        </a>
                      </>
                    ) : r.status === 'updated_metadata' ? (
                      <>
                        Metadata updated ({r.filesApplied.join(', ')}) —{' '}
                        <a href={r.prUrl} target="_blank" rel="noopener noreferrer" style={{ textDecoration: 'underline', fontWeight: 700 }}>
                          View Repository ↗
                        </a>
                      </>
                    ) : (
                      <span>Failed: {r.error}</span>
                    )}
                  </div>
                  {r.undoGuide && (
                    <div style={{ marginTop: 6, fontSize: '0.82rem', color: 'var(--text-slate)' }}>
                      Undo guide: <code>{r.undoGuide}</code>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Audit Log visible to user (2.F3) */}
      {auditLogs.length > 0 && (
        <section className="card" style={{ padding: 20 }}>
          <h3 style={{ margin: '0 0 10px', fontSize: '1.05rem' }}>PR &amp; OAuth Audit Log</h3>
          <div style={{ display: 'grid', gap: 8 }}>
            {auditLogs.slice(0, 8).map((log) => (
              <div key={log.id} style={{ padding: 10, borderRadius: 10, background: 'var(--bg-subtle)', fontSize: '0.84rem' }}>
                <strong>{log.action}</strong> on <code>@{log.target}</code> · {new Date(log.created_at).toLocaleString()}
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Guided manual checklist for items without API access */}
      <section className="card" style={{ padding: 20 }}>
        <h3 style={{ margin: '0 0 10px', fontSize: '1.1rem' }}>Do This Manually (No GitHub API Available)</h3>
        <div className="grid-2-stack" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 12 }}>
          {MANUAL_CHECKLIST.map((item) => (
            <div key={item.title} style={{ padding: 14, borderRadius: 12, background: 'var(--bg-subtle)' }}>
              <div style={{ fontWeight: 700, marginBottom: 4 }}>{item.title}</div>
              <p style={{ fontSize: '0.84rem', color: 'var(--text-slate)', margin: '0 0 10px' }}>{item.desc}</p>
              <a href={item.href} target="_blank" rel="noopener noreferrer" className="btn btn-secondary" style={{ minHeight: 44, padding: '6px 12px', fontSize: '0.82rem' }}>
                {item.cta}
              </a>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
