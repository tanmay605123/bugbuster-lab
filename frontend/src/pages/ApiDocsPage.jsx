import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import PageHead from '../components/PageHead.jsx';
import { apiRequest } from '../utils/api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { copyTextNative } from '../utils/native.js';

const GITHUB_ACTION_YAML = `name: BugBuster Audit Gate
on:
  push:
    branches: [ main ]
  pull_request:

jobs:
  audit:
    runs-on: ubuntu-latest
    steps:
      - name: Run BugBuster CLI scan
        env:
          BUGBUSTER_API_KEY: \${{ secrets.BUGBUSTER_API_KEY }}
        run: npx bugbuster scan https://your-production-url.com --threshold 80`;

export default function ApiDocsPage() {
  const { user } = useAuth();
  const [keys, setKeys] = useState([]);
  const [keyName, setKeyName] = useState('CI Pipeline');
  const [newRawKey, setNewRawKey] = useState('');
  const [error, setError] = useState('');
  const [copied, setCopied] = useState('');

  const loadKeys = async () => {
    if (!user) return;
    try {
      const data = await apiRequest('/api/keys');
      setKeys(data.keys || []);
    } catch {
      // Ignore
    }
  };

  useEffect(() => {
    loadKeys();
  }, [user]);

  const handleCreateKey = async (e) => {
    e.preventDefault();
    setError('');
    try {
      const res = await apiRequest('/api/keys', {
        method: 'POST',
        body: { name: keyName },
      });
      setNewRawKey(res.apiKey);
      await loadKeys();
    } catch (err) {
      setError(err.message || 'Could not create API key.');
    }
  };

  const handleRevoke = async (id) => {
    try {
      await apiRequest(`/api/keys/${id}`, { method: 'DELETE' });
      setKeys((prev) => prev.filter((k) => k.id !== id));
    } catch (err) {
      setError(err.message || 'Could not revoke API key.');
    }
  };

  const copyText = async (tag, text) => {
    await copyTextNative(text);
    setCopied(tag);
    setTimeout(() => setCopied(''), 1800);
  };

  const origin = typeof window !== 'undefined' ? window.location.origin : 'https://bugbuster-lab.vercel.app';

  return (
    <div className="container section" style={{ maxWidth: 920 }}>
      <PageHead
        title="Developer API, CLI & Rate Limits — BugBuster Lab"
        description="Free public API documentation, rate limits, CLI, and GitHub Actions CI gate for BugBuster Lab."
        path="/docs"
      />

      <div style={{ marginBottom: 24 }}>
        <span className="status-badge status-sample" style={{ marginBottom: 10 }}>Developer API v1 &amp; CI Gate</span>
        <h1 style={{ margin: '0 0 6px', fontSize: 'clamp(1.6rem, 4vw, 2.2rem)' }}>
          BugBuster API, CLI &amp; GitHub Action
        </h1>
        <p style={{ margin: 0, color: 'var(--text-slate)' }}>
          Integrate automated website and GitHub Doctor checks into your CI/CD pipelines.
        </p>
      </div>

      {/* API Keys Management */}
      <section className="card" style={{ padding: 22, marginBottom: 20 }}>
        <h2 style={{ margin: '0 0 8px', fontSize: '1.2rem' }}>API Keys</h2>
        {!user ? (
          <p className="muted" style={{ margin: 0 }}>
            <Link to="/login" style={{ color: 'var(--accent)', fontWeight: 600, textDecoration: 'underline' }}>Sign in</Link> to generate personal API keys for CI/CD.
          </p>
        ) : (
          <>
            <form onSubmit={handleCreateKey} className="scan-input-row" style={{ marginBottom: 14 }}>
              <input
                type="text"
                className="input-field"
                value={keyName}
                onChange={(e) => setKeyName(e.target.value)}
                placeholder="Key name (e.g. GitHub Actions)"
                aria-label="API Key name"
              />
              <button type="submit" className="btn btn-primary">Generate API Key</button>
            </form>
            {error && <p className="field-error-text">{error}</p>}
            {newRawKey && (
              <div style={{ padding: 12, borderRadius: 12, background: 'var(--status-pass-bg)', marginBottom: 14 }}>
                <div style={{ fontWeight: 700, marginBottom: 4 }}>Copy your new API key now (shown once):</div>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                  <code>{newRawKey}</code>
                  <button type="button" className="btn btn-secondary" onClick={() => copyText('key', newRawKey)}>
                    {copied === 'key' ? 'Copied!' : 'Copy'}
                  </button>
                </div>
              </div>
            )}

            <div style={{ display: 'grid', gap: 8 }}>
              {keys.map((k) => (
                <div key={k.id} style={{ padding: 10, borderRadius: 10, background: 'var(--bg-subtle)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                  <div>
                    <strong>{k.name}</strong> · <code>{k.key_prefix}…</code>
                    <div className="muted" style={{ fontSize: '0.8rem' }}>
                      Created {new Date(k.created_at).toLocaleDateString()}
                    </div>
                  </div>
                  <button type="button" className="btn btn-ghost" onClick={() => handleRevoke(k.id)}>Revoke</button>
                </div>
              ))}
            </div>
          </>
        )}
      </section>

      {/* REST API Docs */}
      <section className="card" style={{ padding: 22, marginBottom: 20 }}>
        <h2 style={{ margin: '0 0 12px', fontSize: '1.2rem' }}>Public API Rate Limits</h2>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: 10, marginBottom: 18 }}>
          <div style={{ padding: 12, borderRadius: 10, background: 'var(--bg-subtle)' }}>
            <div style={{ fontWeight: 700 }}>Website &amp; GitHub Scans</div>
            <div className="muted" style={{ fontSize: '0.84rem' }}>45 requests / 15 min / IP</div>
          </div>
          <div style={{ padding: 12, borderRadius: 10, background: 'var(--bg-subtle)' }}>
            <div style={{ fontWeight: 700 }}>BugBuster AI Chat (<code>/api/chat</code>)</div>
            <div className="muted" style={{ fontSize: '0.84rem' }}>20 requests / 1 min / IP</div>
          </div>
          <div style={{ padding: 12, borderRadius: 10, background: 'var(--bg-subtle)' }}>
            <div style={{ fontWeight: 700 }}>General REST API (<code>/api/v1/*</code>)</div>
            <div className="muted" style={{ fontSize: '0.84rem' }}>120 requests / 15 min / IP</div>
          </div>
        </div>
        <h2 style={{ margin: '0 0 12px', fontSize: '1.2rem' }}>REST Endpoints</h2>
        <div style={{ display: 'grid', gap: 14 }}>
          <div>
            <div style={{ fontWeight: 700, marginBottom: 4 }}>1. Website Audit — <code>POST /api/v1/scan/website</code></div>
            <pre className="code-block">{`curl -X POST "${origin}/api/v1/scan/website" \\
  -H "Content-Type: application/json" \\
  -H "X-API-Key: bb_live_your_key" \\
  -d '{"url":"https://example.com"}'`}</pre>
          </div>
          <div>
            <div style={{ fontWeight: 700, marginBottom: 4 }}>2. GitHub Doctor Audit — <code>POST /api/v1/scan/github</code></div>
            <pre className="code-block">{`curl -X POST "${origin}/api/v1/scan/github" \\
  -H "Content-Type: application/json" \\
  -H "X-API-Key: bb_live_your_key" \\
  -d '{"username":"torvalds"}'`}</pre>
          </div>
        </div>
      </section>

      {/* CLI & GitHub Action */}
      <section className="card" style={{ padding: 22 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 10 }}>
          <h2 style={{ margin: 0, fontSize: '1.2rem' }}>CLI &amp; GitHub Action CI Gate</h2>
          <button type="button" className="btn btn-secondary" onClick={() => copyText('gha', GITHUB_ACTION_YAML)}>
            {copied === 'gha' ? 'Copied!' : 'Copy Workflow YAML'}
          </button>
        </div>
        <p className="muted" style={{ marginTop: 0 }}>
          Fails your CI build with exit code 1 if the overall score falls below <code>--threshold</code>:
        </p>
        <pre className="code-block" style={{ marginBottom: 12 }}>npx bugbuster scan https://example.com --threshold 80</pre>
        <pre className="code-block">{GITHUB_ACTION_YAML}</pre>
      </section>
    </div>
  );
}
