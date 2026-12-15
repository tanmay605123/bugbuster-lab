import { useState } from 'react';
import { apiRequest } from '../utils/api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { copyTextNative, hapticError, hapticSuccess, hapticTap } from '../utils/native.js';

const QUICK_PROMPTS = [
  'Fix all detected frontend bugs and make UI 100% responsive & interactive',
  'Fix broken assets, dead links, and form/button accessibility',
  'Generate modern responsive HTML + CSS + JS starter for this page',
];

/**
 * Interactive Frontend Health & Google Gemini Code Generator panel.
 * Tells the developer whether the scanned website's frontend is working properly,
 * lists exact changes needed, and generates copy-ready frontend code via Gemini.
 */
export default function FrontendCodePanel({ report }) {
  const fe = report?.metrics?.frontend;
  const { isOnline } = useAuth();
  const feIssues = (report?.issues || []).filter(
    (i) => i.category === 'frontend' && (i.status === 'fail' || i.status === 'warning')
  );

  const [focusPrompt, setFocusPrompt] = useState(QUICK_PROMPTS[0]);
  const [loading, setLoading] = useState(false);
  const [geminiResult, setGeminiResult] = useState(null);
  const [error, setError] = useState('');
  const [copiedIdx, setCopiedIdx] = useState(null);

  if (!fe) return null;

  const workingProperly = Boolean(fe.workingProperly);

  const handleGenerate = async (e) => {
    e.preventDefault();
    if (!isOnline) {
      setError('Code generation requires an internet connection.');
      return;
    }
    hapticTap('medium');
    setLoading(true);
    setError('');
    try {
      const data = await apiRequest('/api/frontend-code', {
        method: 'POST',
        body: {
          domain: report.domain,
          shareToken: report.shareToken,
          focusPrompt,
          report,
        },
      });
      hapticSuccess();
      setGeminiResult(data);
    } catch (err) {
      hapticError();
      setError(err.message || 'Could not generate frontend code right now.');
    } finally {
      setLoading(false);
    }
  };

  const handleCopy = async (code, idx) => {
    hapticTap('light');
    await copyTextNative(code);
    setCopiedIdx(idx);
    setTimeout(() => setCopiedIdx(null), 2200);
  };

  return (
    <section className="card" style={{ padding: 22, marginBottom: 18 }} aria-labelledby="frontend-check-heading">
      {/* Developer Verdict Header */}
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          justifyContent: 'space-between',
          alignItems: 'flex-start',
          gap: 12,
          marginBottom: 16,
        }}
      >
        <div>
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8, marginBottom: 6 }}>
            <span className={`status-badge ${workingProperly ? 'status-pass' : 'status-warning'}`}>
              <span className="status-dot" aria-hidden="true" />
              {fe.verdictLabel || (workingProperly ? 'Frontend Working Properly' : 'Developer Changes Needed')}
            </span>
            <span className="pill-tag">{fe.frameworkDetected || 'Web Frontend'}</span>
            <span className="pill-tag">Frontend Score: {report?.categoryScores?.frontend ?? '—'}/100</span>
          </div>
          <h2 id="frontend-check-heading" style={{ margin: 0, fontSize: '1.18rem' }}>
            Frontend Health Check &amp; Developer Fix Assistant
          </h2>
          <p style={{ margin: '4px 0 0', fontSize: '0.92rem', color: 'var(--text-slate)' }}>
            {workingProperly
              ? `${report.domain}’s frontend is working properly (${fe.frameworkDetected}), with clean assets and responsive viewport setup.`
              : `${report.domain} has ${fe.changesRequiredCount} frontend item(s) a developer should fix so every control, asset, and mobile view works reliably.`}
          </p>
        </div>
      </div>

      {/* Real-time Frontend Telemetry Grid */}
      <div className="grid-4-stack" style={{ marginBottom: 16 }}>
        <div style={{ padding: 12, borderRadius: 12, background: 'var(--bg-subtle)' }}>
          <div style={{ fontSize: '0.8rem', color: 'var(--text-slate)' }}>Stack &amp; HTTP Status</div>
          <div style={{ fontWeight: 700, marginTop: 4 }}>
            {fe.frameworkDetected} · HTTP {fe.httpStatus}
          </div>
        </div>
        <div style={{ padding: 12, borderRadius: 12, background: 'var(--bg-subtle)' }}>
          <div style={{ fontSize: '0.8rem', color: 'var(--text-slate)' }}>Broken JS / CSS / Images</div>
          <div
            style={{
              fontWeight: 700,
              marginTop: 4,
              color: fe.brokenAssetsCount > 0 ? 'var(--status-fail)' : 'var(--status-pass)',
            }}
          >
            {fe.brokenAssetsCount} broken asset{fe.brokenAssetsCount === 1 ? '' : 's'}
          </div>
        </div>
        <div style={{ padding: 12, borderRadius: 12, background: 'var(--bg-subtle)' }}>
          <div style={{ fontSize: '0.8rem', color: 'var(--text-slate)' }}>Mobile Viewport &amp; Layout</div>
          <div style={{ fontWeight: 700, marginTop: 4 }}>
            {fe.hasViewport ? 'Responsive viewport OK' : 'Missing viewport'} ·{' '}
            {fe.hasSemanticLayout ? 'Semantic layout' : 'Needs landmarks'}
          </div>
        </div>
        <div style={{ padding: 12, borderRadius: 12, background: 'var(--bg-subtle)' }}>
          <div style={{ fontSize: '0.8rem', color: 'var(--text-slate)' }}>Interactive Controls</div>
          <div style={{ fontWeight: 700, marginTop: 4 }}>
            {fe.deadAnchorLinks} stub links · {fe.buttonsMissingType} untyped btns · {fe.unsafeBlankLinks} unsafe tabs
          </div>
        </div>
      </div>

      {/* Exact Developer Changes Checklist */}
      {feIssues.length > 0 && (
        <div
          style={{
            padding: 14,
            borderRadius: 12,
            background: 'var(--bg-subtle)',
            marginBottom: 18,
          }}
        >
          <div style={{ fontWeight: 700, fontSize: '0.92rem', marginBottom: 8 }}>
            Changes the developer needs to make ({feIssues.length}):
          </div>
          <ul style={{ margin: 0, paddingLeft: 18, display: 'flex', flexDirection: 'column', gap: 6, fontSize: '0.9rem' }}>
            {feIssues.map((item) => (
              <li key={item.id}>
                <strong>{item.title}:</strong> {item.howToFix}
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Google Gemini Code Generator Form */}
      <div
        style={{
          padding: 18,
          borderRadius: 14,
          background: 'var(--accent-soft)',
          border: '1px solid rgba(79, 70, 229, 0.2)',
        }}
      >
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginBottom: 10 }}>
          <div>
            <h3 style={{ margin: 0, fontSize: '1.05rem', color: 'var(--accent)' }}>
              Get Frontend Fix Code with Google Gemini
            </h3>
            <p style={{ margin: '2px 0 0', fontSize: '0.86rem', color: 'var(--text-slate)' }}>
              Generates tailored, interactive, accessible frontend code using Google Gemini from the live bugs found above.
            </p>
          </div>
          <span className="pill-tag">Powered by Google Gemini</span>
        </div>

        <form onSubmit={handleGenerate}>
          <label htmlFor="gemini-focus-input" className="field-label">
            What should Gemini fix or build for this frontend?
          </label>
          <div className="scan-input-row">
            <input
              id="gemini-focus-input"
              type="text"
              value={focusPrompt}
              onChange={(e) => setFocusPrompt(e.target.value)}
              placeholder="Describe the frontend fixes or interactive UI you want..."
              className="input-field"
            />
            <button type="submit" className="btn btn-primary" disabled={loading}>
              {loading ? 'Generating with Gemini…' : 'Generate Frontend Code'}
            </button>
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 10 }}>
            {QUICK_PROMPTS.map((qp) => (
              <button
                key={qp}
                type="button"
                className="try-chip"
                style={{ minHeight: 38, fontSize: '0.8rem', padding: '4px 10px' }}
                onClick={() => setFocusPrompt(qp)}
              >
                {qp}
              </button>
            ))}
          </div>
        </form>

        {error && (
          <div
            role="alert"
            style={{
              marginTop: 14,
              padding: '12px 14px',
              borderRadius: 12,
              background: 'var(--status-warning-bg)',
              color: 'var(--status-warning)',
              fontWeight: 600,
              fontSize: '0.9rem',
            }}
          >
            {error}
          </div>
        )}

        {geminiResult && (
          <div style={{ marginTop: 18 }}>
            <div
              className="card"
              style={{ padding: 16, marginBottom: 14, background: 'var(--bg-card)' }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
                <span className={`status-badge ${geminiResult.workingProperly ? 'status-pass' : 'status-warning'}`}>
                  <span className="status-dot" aria-hidden="true" />
                  {geminiResult.workingProperly ? 'Frontend Healthy' : 'Fixes Generated'}
                </span>
                <span className="pill-tag">{geminiResult.model}</span>
              </div>
              <p style={{ margin: 0, fontWeight: 600 }}>{geminiResult.developerVerdict}</p>

              {geminiResult.requiredChanges?.length > 0 && (
                <ul style={{ margin: '10px 0 0', paddingLeft: 18, fontSize: '0.88rem', color: 'var(--text-slate)' }}>
                  {geminiResult.requiredChanges.map((chg, i) => (
                    <li key={i}>
                      <strong>[{chg.priority}] {chg.title}:</strong> {chg.why}
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              {(geminiResult.codeFiles || []).map((file, idx) => (
                <div key={idx} className="card" style={{ overflow: 'hidden', background: 'var(--bg-card)' }}>
                  <div
                    style={{
                      display: 'flex',
                      flexWrap: 'wrap',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 10,
                      padding: '12px 16px',
                      borderBottom: '1px solid var(--border)',
                      background: 'var(--bg-subtle)',
                    }}
                  >
                    <div>
                      <strong style={{ fontSize: '0.95rem' }}>{file.filename}</strong>
                      {file.description && (
                        <div style={{ fontSize: '0.82rem', color: 'var(--text-slate)' }}>{file.description}</div>
                      )}
                    </div>
                    <button
                      type="button"
                      className="btn btn-secondary"
                      style={{ minHeight: 38, padding: '6px 12px', fontSize: '0.85rem' }}
                      onClick={() => handleCopy(file.code, idx)}
                    >
                      {copiedIdx === idx ? 'Copied!' : 'Copy code'}
                    </button>
                  </div>
                  <pre
                    style={{
                      margin: 0,
                      padding: 16,
                      overflowX: 'auto',
                      fontSize: '0.84rem',
                      lineHeight: 1.5,
                      background: '#0F172A',
                      color: '#E2E8F0',
                    }}
                  >
                    <code>{file.code}</code>
                  </pre>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
