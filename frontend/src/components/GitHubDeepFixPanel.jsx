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

export default function GitHubDeepFixPanel({ report }) {
  const [fixes, setFixes] = useState([]);
  const [selectedIds, setSelectedIds] = useState(new Set());
  const [oauthConnected, setOauthConnected] = useState(false);
  const [oauthLogin, setOauthLogin] = useState(null);
  const [approved, setApproved] = useState(false);
  const [applying, setApplying] = useState(false);
  const [applyResults, setApplyResults] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!report) return;
    apiRequest('/api/github/preview-fixes', {
      method: 'POST',
      body: { report },
    })
      .then((res) => {
        setFixes(res.fixes || []);
        setSelectedIds(new Set((res.fixes || []).map((f) => f.id)));
        setOauthConnected(Boolean(res.oauthConnected));
        setOauthLogin(res.oauthLogin || null);
      })
      .catch(() => {});
  }, [report]);

  const toggleFix = (id) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleApply = async () => {
    setError('');
    const chosen = fixes.filter((f) => selectedIds.has(f.id));
    if (!chosen.length) {
      setError('Select at least one fix to apply.');
      return;
    }
    if (!approved) {
      setError('Please tick the confirmation checkbox to approve creating Pull Requests.');
      return;
    }

    setApplying(true);
    try {
      const res = await apiRequest('/api/github/apply-fixes', {
        method: 'POST',
        timeoutMs: 35000,
        body: {
          username: report.username,
          approved: true,
          fixes: chosen,
        },
      });
      setApplyResults(res.results || []);
    } catch (err) {
      setError(err.message || 'Could not create Pull Requests.');
    } finally {
      setApplying(false);
    }
  };

  return (
    <div style={{ display: 'grid', gap: 20 }}>
      <section className="glass-card" style={{ padding: 20 }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
          <div>
            <h2 style={{ margin: '0 0 4px', fontSize: '1.2rem' }}>One-Click Safe PR Fixes</h2>
            <p style={{ margin: 0, fontSize: '0.88rem', color: 'var(--text-slate)' }}>
              Every fix creates a separate branch (<code>bugbuster/fix-...</code>) and opens a Pull Request for your review. Never pushes to main.
            </p>
          </div>
          <Link
            to={`/github/connect?next=${encodeURIComponent(`/report/github/${report.shareToken}`)}`}
            className="btn btn-secondary"
          >
            {oauthConnected ? `Connected as @${oauthLogin}` : 'Connect GitHub OAuth'}
          </Link>
        </div>
      </section>

      {fixes.length === 0 ? (
        <div className="card" style={{ padding: 24, color: 'var(--text-slate)' }}>
          All inspected repositories already have Profile README, README.md, LICENSE, .gitignore, SECURITY.md, Dependabot, and CI configured!
        </div>
      ) : (
        <section className="card" style={{ padding: 20 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginBottom: 14 }}>
            <strong>{selectedIds.size} of {fixes.length} fixes selected</strong>
            <div style={{ display: 'flex', gap: 8 }}>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setSelectedIds(new Set(fixes.map((f) => f.id)))}
              >
                Select all
              </button>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setSelectedIds(new Set())}
              >
                Clear
              </button>
            </div>
          </div>

          <div style={{ display: 'grid', gap: 12, marginBottom: 18 }}>
            {fixes.map((fix) => {
              const checked = selectedIds.has(fix.id);
              return (
                <div key={fix.id} style={{ padding: 14, borderRadius: 12, border: '1px solid var(--border)', background: 'var(--bg-subtle)' }}>
                  <label style={{ display: 'flex', alignItems: 'center', gap: 10, cursor: 'pointer', fontWeight: 700, marginBottom: 8 }}>
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleFix(fix.id)}
                    />
                    <span>{fix.title}</span>
                    <span className="pill-tag" style={{ marginLeft: 'auto' }}>{fix.repo}/{fix.filePath}</span>
                  </label>
                  <pre className="code-block" style={{ maxHeight: 170, overflowY: 'auto' }}>
                    {fix.diffPreview}
                  </pre>
                </div>
              );
            })}
          </div>

          <label style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 14, fontSize: '0.9rem' }}>
            <input type="checkbox" checked={approved} onChange={(e) => setApproved(e.target.checked)} />
            <span>
              I approve creating a new branch and opening a Pull Request per repository for the ticked files above.
            </span>
          </label>

          {error && <p role="alert" className="field-error-text" style={{ marginBottom: 12 }}>{error}</p>}

          <button
            type="button"
            className="btn btn-primary"
            disabled={applying || !oauthConnected || selectedIds.size === 0}
            onClick={handleApply}
          >
            {applying ? 'Creating Pull Requests…' : `Fix selected (${selectedIds.size}) via Pull Requests`}
          </button>

          {applyResults && (
            <div style={{ marginTop: 18, display: 'grid', gap: 8 }}>
              <h3 style={{ margin: 0, fontSize: '1.05rem' }}>Pull Request Results</h3>
              {applyResults.map((r) => (
                <div key={r.repo} style={{ padding: 12, borderRadius: 10, background: r.status === 'created' ? 'var(--status-pass-bg)' : 'var(--status-fail-bg)' }}>
                  <strong>{r.repo}</strong>:{' '}
                  {r.status === 'created' ? (
                    <>
                      PR #{r.prNumber} created ({r.filesApplied.join(', ')}) —{' '}
                      <a href={r.prUrl} target="_blank" rel="noopener noreferrer" style={{ textDecoration: 'underline', fontWeight: 700 }}>
                        Open Pull Request ↗
                      </a>
                    </>
                  ) : (
                    <span>Failed: {r.error}</span>
                  )}
                </div>
              ))}
            </div>
          )}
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
              <a href={item.href} target="_blank" rel="noopener noreferrer" className="btn btn-secondary" style={{ minHeight: 36, padding: '6px 12px', fontSize: '0.82rem' }}>
                {item.cta}
              </a>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
