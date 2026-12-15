import ComparePanel from '../components/ComparePanel.jsx';
import PageHead from '../components/PageHead.jsx';

/**
 * Page 7: Compare Websites Page (linked from the top bar).
 */
export default function ComparePage() {
  return (
    <div className="container section" style={{ paddingTop: 28 }}>
      <PageHead
        title="Compare Websites Head to Head — BugBuster Lab"
        description="Benchmark 2 to 5 websites side by side in real time across Speed, SEO, SSL Security, Frontend Health, Accessibility, and Traffic rank."
        path="/compare"
      />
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
