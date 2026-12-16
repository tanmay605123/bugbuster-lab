import { useState } from 'react';
import { copyTextNative, hapticTap } from '../utils/native.js';

function formatBytes(bytes) {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function downloadText(filename, content) {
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

export default function WebsiteEnhancementsPanel({ report, activeTab = 'overview' }) {
  const [selectedPackFile, setSelectedPackFile] = useState('vercel.json');
  const [previewPlatform, setPreviewPlatform] = useState('LinkedIn');
  const [copiedKey, setCopiedKey] = useState('');

  if (!report) return null;
  const perf = report.metrics?.performance || {};
  const seo = report.metrics?.seo || {};
  const sec = report.metrics?.security || {};
  const fe = report.metrics?.frontend || {};
  const traffic = report.metrics?.traffic || {};
  const fixPack = report.fixPack || null;
  const packKeys = fixPack ? Object.keys(fixPack) : [];

  const copyWithFeedback = async (key, text) => {
    hapticTap('light');
    await copyTextNative(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(''), 1800);
  };

  const badgeMarkdown = `[![BugBuster Score](${window.location.origin}/api/badge/website/${encodeURIComponent(report.domain)}.svg)](${window.location.origin}/report/${report.shareToken})`;

  return (
    <div style={{ display: 'grid', gap: 16, marginBottom: 18 }}>
      {/* Plain-language summary + Top 5 priority fixes */}
      {activeTab === 'overview' && (report.plainSummary || report.top5Fixes?.length > 0) && (
        <section className="card" style={{ padding: 20, background: 'var(--accent-soft)' }}>
          {report.plainSummary && (
            <div style={{ marginBottom: report.top5Fixes?.length ? 14 : 0 }}>
              <div style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--accent)', textTransform: 'uppercase' }}>
                Plain-Language Summary
              </div>
              <p style={{ margin: '4px 0 0', fontWeight: 700, fontSize: '1.05rem' }}>{report.plainSummary}</p>
            </div>
          )}

          {report.top5Fixes?.length > 0 && (
            <div>
              <h2 style={{ margin: '0 0 10px', fontSize: '1.05rem' }}>Top 5 Priority Fixes (Impact vs Effort)</h2>
              <div style={{ display: 'grid', gap: 8 }}>
                {report.top5Fixes.map((fix, idx) => (
                  <div
                    key={fix.id}
                    style={{
                      display: 'flex',
                      flexWrap: 'wrap',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 8,
                      padding: '10px 12px',
                      borderRadius: 10,
                      background: 'var(--bg-card)',
                      border: '1px solid var(--border)',
                    }}
                  >
                    <div>
                      <strong>{idx + 1}. {fix.title}</strong>
                      <div style={{ fontSize: '0.82rem', color: 'var(--text-slate)' }}>{fix.howToFix}</div>
                    </div>
                    <span className="status-badge status-pass">+{fix.estimatedPoints} pts · {fix.effort} effort</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>
      )}

      {/* Core Web Vitals & Page Weight Breakdown */}
      {(activeTab === 'overview' || activeTab === 'performance') && (perf.weightBreakdown || perf.coreWebVitals?.mobile || perf.coreWebVitals?.desktop) && (
        <section className="card" style={{ padding: 20 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8, marginBottom: 12 }}>
            <h2 style={{ margin: 0, fontSize: '1.1rem' }}>Core Web Vitals &amp; Page Weight Breakdown</h2>
            <span className="pill-tag">
              {perf.http3Advertised ? 'HTTP/3 Ready' : 'HTTP/1.1–2'} · {perf.thirdPartyScripts ?? 0} third-party scripts
            </span>
          </div>

          {perf.weightBreakdown && (
            <div className="grid-4-stack" style={{ marginBottom: 14 }}>
              <div style={{ padding: 10, borderRadius: 10, background: 'var(--bg-subtle)' }}>
                <div style={{ fontSize: '0.78rem', color: 'var(--text-slate)' }}>HTML Weight</div>
                <strong>{formatBytes(perf.weightBreakdown.htmlBytes)}</strong>
              </div>
              <div style={{ padding: 10, borderRadius: 10, background: 'var(--bg-subtle)' }}>
                <div style={{ fontSize: '0.78rem', color: 'var(--text-slate)' }}>Probed JS Weight</div>
                <strong>{formatBytes(perf.weightBreakdown.jsBytes)}</strong>
              </div>
              <div style={{ padding: 10, borderRadius: 10, background: 'var(--bg-subtle)' }}>
                <div style={{ fontSize: '0.78rem', color: 'var(--text-slate)' }}>Probed CSS + Fonts</div>
                <strong>{formatBytes((perf.weightBreakdown.cssBytes || 0) + (perf.weightBreakdown.fontBytes || 0))}</strong>
              </div>
              <div style={{ padding: 10, borderRadius: 10, background: 'var(--bg-subtle)' }}>
                <div style={{ fontSize: '0.78rem', color: 'var(--text-slate)' }}>Probed Image Weight</div>
                <strong>{formatBytes(perf.weightBreakdown.imageBytes)}</strong>
              </div>
            </div>
          )}

          {(perf.coreWebVitals?.mobile || perf.coreWebVitals?.desktop) && (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(250px, 1fr))', gap: 12 }}>
              {['mobile', 'desktop'].map((strat) => {
                const cwv = perf.coreWebVitals?.[strat];
                if (!cwv) return null;
                return (
                  <div key={strat} style={{ padding: 12, borderRadius: 12, background: 'var(--bg-subtle)' }}>
                    <div style={{ fontWeight: 700, textTransform: 'capitalize', marginBottom: 6 }}>
                      PageSpeed Insights ({strat}): {cwv.score ?? 'N/A'}/100
                    </div>
                    <div style={{ fontSize: '0.84rem', color: 'var(--text-slate)', display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 6 }}>
                      <span>LCP: <strong>{cwv.lcp || '—'}</strong></span>
                      <span>INP: <strong>{cwv.inp || '—'}</strong></span>
                      <span>CLS: <strong>{cwv.cls || '—'}</strong></span>
                      <span>FCP: <strong>{cwv.fcp || '—'}</strong></span>
                      <span>TBT: <strong>{cwv.tbt || '—'}</strong></span>
                      <span>SI: <strong>{cwv.speedIndex || '—'}</strong></span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* Security Headers & DNS Matrix */}
      {activeTab === 'security' && sec.headers && (
        <section className="card" style={{ padding: 20 }}>
          <h2 style={{ margin: '0 0 12px', fontSize: '1.1rem' }}>Security Headers, TLS &amp; DNS Matrix</h2>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 12 }}>
            {[
              ['HSTS', sec.headers.hsts],
              ['HSTS Preload', sec.headers.hstsPreload],
              ['CSP', sec.headers.csp],
              ['X-Frame-Options', sec.headers.xFrameOptions],
              ['X-Content-Type-Options', sec.headers.xContentTypeOptions],
              ['Referrer-Policy', sec.headers.referrerPolicy],
              ['Permissions-Policy', sec.headers.permissionsPolicy],
              ['COOP', sec.headers.coop],
              ['COEP', sec.headers.coep],
              ['CORP', sec.headers.corp],
              ['SPF', sec.hasSpf],
              ['DMARC', sec.hasDmarc],
              ['DKIM Hint', sec.hasDkimHint],
              ['CAA', sec.hasCaa],
              ['DNSSEC', sec.dnssecEnabled],
              ['security.txt', sec.hasSecurityTxt],
            ].map(([label, ok]) => (
              <span key={label} className={`status-badge ${ok ? 'status-pass' : 'status-warning'}`}>
                <span className="status-dot" aria-hidden="true" />
                {label}: {ok ? 'Yes' : 'Missing'}
              </span>
            ))}
          </div>
          <div style={{ fontSize: '0.86rem', color: 'var(--text-slate)' }}>
            TLS: <strong>{sec.tlsProtocol}</strong> · Cipher: <strong>{sec.tlsCipher || 'N/A'}</strong> · ALPN: <strong>{sec.alpnProtocol || 'http/1.1'}</strong>
          </div>
        </section>
      )}

      {/* SEO Deep Signals */}
      {activeTab === 'seo' && (seo.topKeywords?.length > 0 || seo.headingMap?.length > 0) && (
        <section className="card" style={{ padding: 20 }}>
          <h2 style={{ margin: '0 0 12px', fontSize: '1.1rem' }}>SEO Content, Crawl &amp; Heading Map</h2>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 14 }}>
            <span className="pill-tag">Readability (Flesch): {seo.readabilityScore ?? 'N/A'}/100</span>
            <span className="pill-tag">Words: {seo.wordCount ?? 0}</span>
            <span className="pill-tag">Alt coverage: {seo.imageAltCoveragePct ?? 100}%</span>
            <span className="pill-tag">Internal links: {seo.internalLinksCount ?? 0} · External: {seo.externalLinksCount ?? 0}</span>
            <span className="pill-tag">Same-domain pages crawled: {seo.crawledPagesCount ?? 1}</span>
            <span className="pill-tag">Manifest: {seo.manifestPresent ? 'Present' : 'Missing'}</span>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(250px, 1fr))', gap: 14 }}>
            {seo.topKeywords?.length > 0 && (
              <div style={{ padding: 12, borderRadius: 12, background: 'var(--bg-subtle)' }}>
                <strong style={{ display: 'block', marginBottom: 8 }}>Top 10 Keywords</strong>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                  {seo.topKeywords.map((kw) => (
                    <span key={kw.word} className="pill-tag">
                      {kw.word} ({kw.densityPct}%)
                    </span>
                  ))}
                </div>
              </div>
            )}

            {seo.headingMap?.length > 0 && (
              <div style={{ padding: 12, borderRadius: 12, background: 'var(--bg-subtle)', maxHeight: 200, overflowY: 'auto' }}>
                <strong style={{ display: 'block', marginBottom: 8 }}>Heading Hierarchy Map</strong>
                {seo.headingMap.map((h, i) => (
                  <div key={i} style={{ fontSize: '0.82rem', paddingLeft: (Number(h.level.slice(1)) - 1) * 10, marginBottom: 3 }}>
                    <code style={{ color: 'var(--accent)' }}>{h.level.toUpperCase()}</code> {h.text}
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
      )}

      {/* Detected Stack & Social Share Simulator */}
      {(activeTab === 'overview' || activeTab === 'frontend' || activeTab === 'traffic') && (fe.techStack || traffic.socialPreview) && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(270px, 1fr))', gap: 16 }}>
          {fe.techStack && (
            <section className="card" style={{ padding: 20 }}>
              <h2 style={{ margin: '0 0 10px', fontSize: '1.1rem' }}>Detected Tech Stack</h2>
              <div style={{ display: 'grid', gap: 6, fontSize: '0.88rem' }}>
                <div>Framework: <strong>{fe.techStack.framework}</strong></div>
                <div>CMS / Storefront: <strong>{fe.techStack.cms || 'None detected'}</strong></div>
                <div>CDN / Hosting: <strong>{fe.techStack.cdnHosting?.join(', ') || fe.techStack.serverHeader}</strong></div>
                <div>UI Libraries: <strong>{fe.techStack.uiLibs?.join(', ') || 'Custom CSS'}</strong></div>
                {traffic.domainAge && (
                  <div>Domain Age: <strong>{traffic.domainAge.ageYears} yrs</strong> (registered {traffic.domainAge.registeredAt})</div>
                )}
              </div>
            </section>
          )}

          {traffic.socialPreview && (
            <section className="card" style={{ padding: 20 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 10, flexWrap: 'wrap' }}>
                <h2 style={{ margin: 0, fontSize: '1.1rem' }}>Social Share Preview</h2>
                <div style={{ display: 'flex', gap: 4 }}>
                  {['LinkedIn', 'WhatsApp', 'X', 'Slack'].map((p) => (
                    <button
                      key={p}
                      type="button"
                      className={`btn ${previewPlatform === p ? 'btn-primary' : 'btn-secondary'}`}
                      style={{ minHeight: 28, padding: '2px 8px', fontSize: '0.75rem' }}
                      onClick={() => setPreviewPlatform(p)}
                    >
                      {p}
                    </button>
                  ))}
                </div>
              </div>
              <div style={{ padding: 12, borderRadius: 12, border: '1px solid var(--border)', background: 'var(--bg-subtle)' }}>
                <div style={{ fontSize: '0.75rem', color: 'var(--accent)', fontWeight: 700, marginBottom: 4 }}>
                  {previewPlatform} Card Preview · {traffic.socialPreview.domain}
                </div>
                <div style={{ fontWeight: 700, marginBottom: 4 }}>{traffic.socialPreview.title}</div>
                <div style={{ fontSize: '0.84rem', color: 'var(--text-slate)' }}>{traffic.socialPreview.description}</div>
              </div>
            </section>
          )}
        </div>
      )}

      {/* Fix Pack Downloader & Embeddable Score Badge */}
      {activeTab === 'overview' && fixPack && packKeys.length > 0 && (
        <section className="card" style={{ padding: 20 }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 10, marginBottom: 12 }}>
            <div>
              <h2 style={{ margin: 0, fontSize: '1.12rem' }}>Fix Pack Generator (Ready-to-Deploy Files)</h2>
              <p style={{ margin: '2px 0 0', fontSize: '0.85rem', color: 'var(--text-slate)' }}>
                Auto-generated security headers, robots.txt, sitemap.xml, Open Graph tags, JSON-LD, and security.txt for {report.domain}.
              </p>
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => copyWithFeedback('pack', fixPack[selectedPackFile])}
              >
                {copiedKey === 'pack' ? 'Copied!' : `Copy ${selectedPackFile}`}
              </button>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => downloadText(selectedPackFile, fixPack[selectedPackFile])}
              >
                Download {selectedPackFile}
              </button>
            </div>
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 10 }}>
            {packKeys.map((k) => (
              <button
                key={k}
                type="button"
                className={`btn ${selectedPackFile === k ? 'btn-primary' : 'btn-secondary'}`}
                style={{ minHeight: 34, padding: '4px 10px', fontSize: '0.8rem' }}
                onClick={() => setSelectedPackFile(k)}
              >
                {k}
              </button>
            ))}
          </div>

          <pre className="code-block" style={{ marginBottom: 14 }}>{fixPack[selectedPackFile]}</pre>

          <div style={{ paddingTop: 12, borderTop: '1px solid var(--border)', display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
            <span style={{ fontSize: '0.84rem', color: 'var(--text-slate)' }}>
              Public Score Badge: <code>/api/badge/website/{report.domain}.svg</code>
            </span>
            <button
              type="button"
              className="btn btn-secondary"
              style={{ minHeight: 34, padding: '4px 10px', fontSize: '0.8rem' }}
              onClick={() => copyWithFeedback('badge', badgeMarkdown)}
            >
              {copiedKey === 'badge' ? 'Badge Copied!' : 'Copy Score Badge Markdown'}
            </button>
          </div>
        </section>
      )}
    </div>
  );
}
