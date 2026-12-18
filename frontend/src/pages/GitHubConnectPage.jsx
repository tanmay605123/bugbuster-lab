import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import PageHead from '../components/PageHead.jsx';
import { apiRequest, buildApiUrl, setStoredToken } from '../utils/api.js';
import { useAuth } from '../context/AuthContext.jsx';

export default function GitHubConnectPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const { user, refreshQuota } = useAuth();
  const [status, setStatus] = useState({ oauthConfigured: false, connected: false, githubLogin: null, scopes: '' });
  const [auditLogs, setAuditLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState('');
  const [deleteDataToo, setDeleteDataToo] = useState(false);

  const searchParams = new URLSearchParams(location.search);
  const nextPath = searchParams.get('next') || '/my-sites';

  const loadStatus = async () => {
    setLoading(true);
    try {
      const s = await apiRequest('/api/auth/github/status');
      setStatus(s);
      if (user || s.connected) {
        const logRes = await apiRequest('/api/github/audit-log').catch(() => ({ logs: [] }));
        setAuditLogs(logRes.logs || []);
      }
    } catch {
      // Ignore
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const hash = window.location.hash || '';
    if (hash.includes('token=')) {
      const tok = decodeURIComponent(hash.split('token=')[1].split('&')[0] || '');
      if (tok) {
        setStoredToken(tok, true).then(() => {
          window.history.replaceState(null, '', window.location.pathname + window.location.search);
          refreshQuota(tok);
          window.location.reload();
        });
        return;
      }
    }
    loadStatus();
  }, [user]);

  const handleConnect = () => {
    const url = buildApiUrl(
      `/api/auth/github/start?purpose=deep&next=${encodeURIComponent(nextPath)}`
    );
    window.location.href = url;
  };

  const handleRevoke = async () => {
    try {
      await apiRequest('/api/auth/github/revoke', {
        method: 'POST',
        body: { deleteData: deleteDataToo },
      });
      setMessage(
        deleteDataToo
          ? 'GitHub OAuth token revoked and all your GitHub Doctor reports were deleted.'
          : 'GitHub OAuth token revoked cleanly.'
      );
      await loadStatus();
    } catch (err) {
      setMessage(err.message || 'Could not revoke GitHub access.');
    }
  };

  return (
    <div className="container section" style={{ maxWidth: 780 }}>
      <PageHead
        title="Connect GitHub for Deep Scan — BugBuster Lab"
        description="Review exact OAuth permissions and consent before connecting GitHub for Deep Scan and PR fixes."
        path="/github/connect"
        noindex
      />

      <div className="glass-card" style={{ padding: 28, marginBottom: 20 }}>
        <span className="status-badge status-sample" style={{ marginBottom: 10 }}>
          <span className="status-dot" aria-hidden="true" />
          Explicit OAuth Consent &amp; Security Notice
        </span>
        <h1 style={{ margin: '0 0 8px', fontSize: '1.65rem' }}>
          GitHub Deep Scan &amp; Pull Request Permissions
        </h1>
        <p style={{ margin: '0 0 18px', color: 'var(--text-slate)' }}>
          Connecting GitHub OAuth unlocks private repository checks, Dependabot &amp; secret-scanning alerts, branch protection, 2FA status, and one-click Pull Request fixes.
        </p>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 14, marginBottom: 20 }}>
          <div style={{ padding: 14, borderRadius: 12, background: 'var(--bg-subtle)' }}>
            <div style={{ fontWeight: 700, marginBottom: 6, color: 'var(--accent)' }}>What BugBuster reads</div>
            <ul style={{ margin: 0, paddingLeft: 18, fontSize: '0.88rem', color: 'var(--text-slate)' }}>
              <li>Public &amp; private repository metadata, trees, and security alerts</li>
              <li>Branch protection rules, signed commit ratio, and 2FA status</li>
              <li>Primary verified email for your BugBuster account</li>
            </ul>
          </div>
          <div style={{ padding: 14, borderRadius: 12, background: 'var(--bg-subtle)' }}>
            <div style={{ fontWeight: 700, marginBottom: 6, color: 'var(--status-pass)' }}>Strict safety guarantees</div>
            <ul style={{ margin: 0, paddingLeft: 18, fontSize: '0.88rem', color: 'var(--text-slate)' }}>
              <li>Changes are ONLY opened as Pull Requests on new branches</li>
              <li>Never pushes directly to main/master and never deletes repos/history</li>
              <li>Tokens stored AES-256-GCM encrypted, PKCE + state protected, never logged</li>
            </ul>
          </div>
        </div>

        {message && (
          <p role="status" style={{ padding: '10px 14px', borderRadius: 10, background: 'var(--status-pass-bg)', color: 'var(--status-pass)', fontWeight: 600 }}>
            {message}
          </p>
        )}

        {loading ? (
          <p className="muted">Checking GitHub OAuth status…</p>
        ) : status.connected ? (
          <div style={{ padding: 16, borderRadius: 12, border: '1px solid var(--border)', background: 'var(--bg-card)' }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginBottom: 12 }}>
              <div>
                <span className="status-badge status-pass">Connected as @{status.githubLogin}</span>
                <div style={{ fontSize: '0.82rem', color: 'var(--text-slate)', marginTop: 4 }}>
                  Scopes: {status.scopes || 'read:user, user:email, repo'}
                </div>
              </div>
              <button type="button" className="btn btn-primary" onClick={() => navigate(nextPath)}>
                Continue to scan
              </button>
            </div>

            <div style={{ paddingTop: 12, borderTop: '1px solid var(--border)' }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: '0.88rem', marginBottom: 10 }}>
                <input
                  type="checkbox"
                  checked={deleteDataToo}
                  onChange={(e) => setDeleteDataToo(e.target.checked)}
                />
                <span>Also permanently delete all my saved GitHub Doctor reports</span>
              </label>
              <button type="button" className="btn btn-secondary" onClick={handleRevoke}>
                Revoke access and delete my data
              </button>
            </div>
          </div>
        ) : (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center' }}>
            {status.oauthConfigured ? (
              <button type="button" className="btn btn-primary" onClick={handleConnect}>
                Authorize GitHub (PKCE + Minimal Scopes)
              </button>
            ) : (
              <div style={{ padding: 14, borderRadius: 12, background: 'var(--status-warning-bg)', color: 'var(--status-warning)', fontSize: '0.9rem', width: '100%', display: 'grid', gap: 10 }}>
                <div>
                  <strong>GitHub OAuth App not configured yet:</strong> Add <code>GITHUB_OAUTH_CLIENT_ID</code> and <code>GITHUB_OAUTH_CLIENT_SECRET</code> in <code>backend/.env</code> (or Vercel Environment Variables) to enable GitHub Login, Deep Scan &amp; one-click PRs. Quick Scan works immediately without OAuth!
                </div>
                <div>
                  <a
                    href="https://github.com/settings/applications/new?name=BugBuster+Lab&url=https%3A%2F%2Fbugbuster-lab.vercel.app&callback_url=https%3A%2F%2Fbugbuster-lab.vercel.app%2Fapi%2Fauth%2Fgithub%2Fcallback"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn btn-primary"
                    style={{ minHeight: 40, fontSize: '0.84rem' }}
                  >
                    Create Pre-Filled GitHub OAuth App ↗
                  </a>
                </div>
              </div>
            )}
            <Link to="/" className="btn btn-secondary">
              Back to Quick Scan
            </Link>
          </div>
        )}
      </div>

      {auditLogs.length > 0 && (
        <section className="card" style={{ padding: 22 }}>
          <h2 style={{ margin: '0 0 12px', fontSize: '1.15rem' }}>GitHub Action Audit Log</h2>
          <div style={{ display: 'grid', gap: 8 }}>
            {auditLogs.map((log) => (
              <div key={log.id} style={{ padding: 10, borderRadius: 10, background: 'var(--bg-subtle)', fontSize: '0.86rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                  <strong>{log.action}</strong>
                  <span className="muted">{new Date(log.created_at).toLocaleString()}</span>
                </div>
                <div className="muted">Target: {log.target} · {log.details}</div>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
