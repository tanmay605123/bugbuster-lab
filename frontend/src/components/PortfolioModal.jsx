import { useEffect, useState } from 'react';
import { apiRequest } from '../utils/api.js';
import { copyTextNative, hapticTap } from '../utils/native.js';

export default function PortfolioModal({
  repo,
  username,
  onClose,
  onAddToReadmeViaPr,
}) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [copiedKey, setCopiedKey] = useState('');

  useEffect(() => {
    if (!repo) return undefined;
    let cancelled = false;
    setLoading(true);
    apiRequest('/api/github/portfolio-convert', {
      method: 'POST',
      body: { username, repo },
    })
      .then((res) => {
        if (!cancelled) setData(res);
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [repo, username]);

  const copyBlock = async (key, text) => {
    hapticTap('light');
    await copyTextNative(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(''), 1800);
  };

  const downloadMarkdown = () => {
    if (!data) return;
    const md = `# ${data.repoName} — Portfolio Case Study\n\n${data.portfolioTwoLiner}\n\n## Resume Bullets\n${(data.resumeBullets || [])
      .map((b) => `- ${b}`)
      .join('\n')}\n\n## Case Study\n- **Problem:** ${data.caseStudy.problem}\n- **Approach:** ${data.caseStudy.approach}\n- **Architecture:** ${data.caseStudy.architecture}\n- **Challenges:** ${data.caseStudy.challenges}\n- **Results:** ${data.caseStudy.results}\n- **What I Learned:** ${data.caseStudy.whatILearned}\n\n${data.readmeShowcase}\n\n## LinkedIn Draft\n${data.linkedinDraft}\n`;
    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${repo.name}-portfolio-case-study.md`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Turn ${repo.name} into portfolio piece`}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 60,
        background: 'rgba(15, 23, 42, 0.7)',
        display: 'grid',
        placeItems: 'center',
        padding: 16,
        overflowY: 'auto',
      }}
    >
      <div className="card" style={{ width: '100%', maxWidth: 820, maxHeight: '90vh', overflowY: 'auto', padding: 24, display: 'grid', gap: 16 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
          <div>
            <span className="status-badge status-sample" style={{ marginBottom: 4 }}>Project-to-Portfolio Converter</span>
            <h2 style={{ margin: 0, fontSize: '1.3rem' }}>{repo.name}</h2>
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {data && (
              <button type="button" className="btn btn-secondary" style={{ minHeight: 44 }} onClick={downloadMarkdown}>
                Download Markdown
              </button>
            )}
            <button type="button" className="btn btn-primary" style={{ minHeight: 44 }} onClick={onClose}>
              Close
            </button>
          </div>
        </div>

        {loading ? (
          <div className="skeleton-card" style={{ padding: 20 }}>
            <div className="skeleton-line skeleton-line--lg" />
            <div className="skeleton-line skeleton-line--sm" />
          </div>
        ) : data ? (
          <>
            <div style={{ padding: 12, borderRadius: 10, background: 'var(--status-warning-bg)', color: 'var(--status-warning)', fontSize: '0.84rem', fontWeight: 600 }}>
              Grounded strictly in fetched repository signals. Fill in any <code>[ADD DETAIL HERE]</code> placeholders with your real metrics before publishing.
            </div>

            {data.missingAssets?.length > 0 && (
              <div style={{ padding: 14, borderRadius: 12, background: 'var(--bg-subtle)' }}>
                <strong>Missing assets to make this impressive:</strong>
                <ul style={{ margin: '6px 0 0', paddingLeft: 20, fontSize: '0.86rem' }}>
                  {data.missingAssets.map((m) => (
                    <li key={m}>{m}</li>
                  ))}
                </ul>
              </div>
            )}

            <section style={{ padding: 14, borderRadius: 12, background: 'var(--bg-subtle)', display: 'grid', gap: 8 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <strong>2-Line Portfolio Card Description</strong>
                <button type="button" className="btn btn-secondary" style={{ minHeight: 40 }} onClick={() => copyBlock('two', data.portfolioTwoLiner)}>
                  {copiedKey === 'two' ? 'Copied!' : 'Copy'}
                </button>
              </div>
              <pre style={{ margin: 0, whiteSpace: 'pre-wrap', fontFamily: 'inherit', fontSize: '0.9rem' }}>{data.portfolioTwoLiner}</pre>
            </section>

            <section style={{ padding: 14, borderRadius: 12, background: 'var(--bg-subtle)', display: 'grid', gap: 8 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <strong>3 Action + Metric Resume Bullets</strong>
                <button
                  type="button"
                  className="btn btn-secondary"
                  style={{ minHeight: 40 }}
                  onClick={() => copyBlock('bullets', (data.resumeBullets || []).map((b) => `• ${b}`).join('\n'))}
                >
                  {copiedKey === 'bullets' ? 'Copied!' : 'Copy bullets'}
                </button>
              </div>
              <ul style={{ margin: 0, paddingLeft: 20, display: 'grid', gap: 6, fontSize: '0.88rem' }}>
                {(data.resumeBullets || []).map((b, i) => (
                  <li key={i}>{b}</li>
                ))}
              </ul>
            </section>

            <section style={{ padding: 14, borderRadius: 12, background: 'var(--bg-subtle)', display: 'grid', gap: 8 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <strong>Structured Case Study</strong>
                <button
                  type="button"
                  className="btn btn-secondary"
                  style={{ minHeight: 40 }}
                  onClick={() =>
                    copyBlock(
                      'case',
                      Object.entries(data.caseStudy || {})
                        .map(([k, v]) => `${k.toUpperCase()}: ${Array.isArray(v) ? v.join(', ') : v}`)
                        .join('\n\n')
                    )
                  }
                >
                  {copiedKey === 'case' ? 'Copied!' : 'Copy case study'}
                </button>
              </div>
              <div style={{ display: 'grid', gap: 6, fontSize: '0.86rem' }}>
                <div><strong>Problem:</strong> {data.caseStudy?.problem}</div>
                <div><strong>Approach:</strong> {data.caseStudy?.approach}</div>
                <div><strong>Architecture:</strong> {data.caseStudy?.architecture}</div>
                <div><strong>Challenges:</strong> {data.caseStudy?.challenges}</div>
                <div><strong>Results:</strong> {data.caseStudy?.results}</div>
                <div><strong>What I learned:</strong> {data.caseStudy?.whatILearned}</div>
              </div>
            </section>

            <section style={{ padding: 14, borderRadius: 12, background: 'var(--bg-subtle)', display: 'grid', gap: 8 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                <strong>README Showcase Section</strong>
                <div style={{ display: 'flex', gap: 8 }}>
                  <button type="button" className="btn btn-secondary" style={{ minHeight: 40 }} onClick={() => copyBlock('readme', data.readmeShowcase)}>
                    {copiedKey === 'readme' ? 'Copied!' : 'Copy'}
                  </button>
                  {onAddToReadmeViaPr && (
                    <button type="button" className="btn btn-primary" style={{ minHeight: 40 }} onClick={() => onAddToReadmeViaPr(repo, data.readmeShowcase)}>
                      Add to README via PR
                    </button>
                  )}
                </div>
              </div>
              <pre className="code-block" style={{ maxHeight: 170, overflowY: 'auto' }}>{data.readmeShowcase}</pre>
            </section>

            <section style={{ padding: 14, borderRadius: 12, background: 'var(--bg-subtle)', display: 'grid', gap: 8 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <strong>LinkedIn Post Draft</strong>
                <button type="button" className="btn btn-secondary" style={{ minHeight: 40 }} onClick={() => copyBlock('li', data.linkedinDraft)}>
                  {copiedKey === 'li' ? 'Copied!' : 'Copy post'}
                </button>
              </div>
              <pre style={{ margin: 0, whiteSpace: 'pre-wrap', fontFamily: 'inherit', fontSize: '0.88rem' }}>{data.linkedinDraft}</pre>
            </section>
          </>
        ) : null}
      </div>
    </div>
  );
}
