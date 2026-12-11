const SCAN_STEPS = [
  'Speed and Core Web Vitals',
  'SEO tags and links',
  'SSL and security headers',
  'Traffic sources',
  'Building the report',
];

/**
 * Animated scanning progress card surrounded by pulsing rings.
 * Steps tick over sequentially while the backend scan finishes.
 */
export default function ScanProgress({ domain, currentStep, progress }) {
  return (
    <div className="scan-stage">
      <div className="pulse-rings" aria-hidden="true">
        <div className="pulse-ring" />
        <div className="pulse-ring" />
        <div className="pulse-ring" />
      </div>

      <section className="card scan-card" aria-live="polite" aria-label={`Scanning ${domain}`}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
          <span className="status-badge status-sample">
            <span className="status-dot" aria-hidden="true" />
            Live scan · Real-time checks
          </span>
          <span style={{ fontWeight: 700, fontSize: '0.95rem', color: 'var(--accent)' }}>{progress}%</span>
        </div>

        <h1 style={{ margin: '14px 0 6px', fontSize: '1.5rem', fontWeight: 700, wordBreak: 'break-word' }}>
          Testing {domain}
        </h1>
        <p style={{ margin: 0, color: 'var(--text-slate)', fontSize: '0.94rem' }}>
          Checking live TTFB, HTML/SEO, SSL certificate, security headers, accessibility, and traffic rank…
        </p>

        <div
          className="category-bar-track"
          style={{ marginTop: 18, height: 10 }}
          role="progressbar"
          aria-valuenow={progress}
          aria-valuemin={0}
          aria-valuemax={100}
        >
          <div
            style={{
              width: `${progress}%`,
              height: '100%',
              background: 'var(--accent)',
              borderRadius: 9999,
              transition: 'width 0.35s ease',
            }}
          />
        </div>

        <ol className="scan-step-list">
          {SCAN_STEPS.map((label, idx) => {
            const isDone = idx < currentStep;
            const isActive = idx === currentStep;
            return (
              <li
                key={label}
                className={`scan-step-item ${isDone ? 'done' : ''} ${isActive ? 'active' : ''}`}
              >
                <span
                  aria-hidden="true"
                  style={{
                    width: 24,
                    height: 24,
                    borderRadius: 9999,
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: '0.78rem',
                    fontWeight: 700,
                    flexShrink: 0,
                    background: isDone
                      ? 'var(--status-pass-bg)'
                      : isActive
                        ? 'var(--accent)'
                        : 'var(--bg-card)',
                    color: isDone
                      ? 'var(--status-pass)'
                      : isActive
                        ? '#FFFFFF'
                        : 'var(--text-slate)',
                    border: isDone || isActive ? 'none' : '1px solid var(--border)',
                  }}
                >
                  {isDone ? '✓' : idx + 1}
                </span>
                <span>{label}</span>
                {isActive && (
                  <span style={{ marginLeft: 'auto', fontSize: '0.78rem', color: 'var(--accent)' }}>
                    Checking…
                  </span>
                )}
              </li>
            );
          })}
        </ol>
      </section>
    </div>
  );
}
