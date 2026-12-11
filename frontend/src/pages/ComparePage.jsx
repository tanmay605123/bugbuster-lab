import ComparePanel from '../components/ComparePanel.jsx';

/**
 * Page 7: Compare Websites Page (linked from the top bar).
 */
export default function ComparePage() {
  return (
    <div className="container section" style={{ paddingTop: 28 }}>
      <div style={{ marginBottom: 22 }}>
        <span className="status-badge status-pass" style={{ marginBottom: 10 }}>
          <span className="status-dot" aria-hidden="true" />
          Side-by-side comparison · Live data
        </span>
        <h1 style={{ margin: '0 0 6px', fontSize: 'clamp(1.5rem, 4vw, 2.2rem)' }}>
          Compare websites head to head
        </h1>
        <p style={{ margin: 0, color: 'var(--text-slate)', maxWidth: 620 }}>
          Benchmark up to 5 domains side by side in real time across Performance, SEO, Security, Accessibility, and Traffic rank.
        </p>
      </div>

      <ComparePanel />
    </div>
  );
}
