import { useState } from 'react';
import ComparePanel from '../components/ComparePanel.jsx';
import GitHubComparePanel from '../components/GitHubComparePanel.jsx';
import BulkScanPanel from '../components/BulkScanPanel.jsx';
import PageHead from '../components/PageHead.jsx';

/**
 * Page 7: Compare Websites, GitHub Profiles, or Bulk CSV Scan.
 */
export default function ComparePage() {
  const [compareMode, setCompareMode] = useState('website');

  return (
    <div className="container section" style={{ paddingTop: 28 }}>
      <PageHead
        title="Compare & Bulk Audit — BugBuster Lab"
        description="Benchmark websites or GitHub developer profiles side by side, or bulk-scan a CSV list of URLs."
        path="/compare"
      />
      <div style={{ marginBottom: 22 }}>
        <span className="status-badge status-pass" style={{ marginBottom: 10 }}>
          <span className="status-dot" aria-hidden="true" />
          Side-by-side comparison &amp; bulk scan · Live data
        </span>
        <h1 style={{ margin: '0 0 6px', fontSize: 'clamp(1.5rem, 4vw, 2.2rem)' }}>
          {compareMode === 'github'
            ? 'Compare GitHub profiles head to head'
            : compareMode === 'bulk'
              ? 'Bulk scan a list of websites'
              : 'Compare websites head to head'}
        </h1>
        <p style={{ margin: '0 0 16px', color: 'var(--text-slate)', maxWidth: 620 }}>
          {compareMode === 'github'
            ? 'Benchmark two GitHub accounts across Profile, Repositories, Documentation, Security, Activity, and Brand.'
            : compareMode === 'bulk'
              ? 'Upload a CSV or paste up to 10 domains to run parallel health scores.'
              : 'Benchmark up to 5 domains side by side in real time across Performance, SEO, Security, Accessibility, and Traffic rank.'}
        </p>

        <div className="mode-switch" role="tablist" aria-label="Comparison mode">
          <button
            type="button"
            role="tab"
            aria-selected={compareMode === 'website'}
            className={`mode-switch__btn${compareMode === 'website' ? ' is-active' : ''}`}
            onClick={() => setCompareMode('website')}
          >
            Websites
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={compareMode === 'github'}
            className={`mode-switch__btn${compareMode === 'github' ? ' is-active' : ''}`}
            onClick={() => setCompareMode('github')}
          >
            GitHub Profiles
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={compareMode === 'bulk'}
            className={`mode-switch__btn${compareMode === 'bulk' ? ' is-active' : ''}`}
            onClick={() => setCompareMode('bulk')}
          >
            Bulk CSV Scan
          </button>
        </div>
      </div>

      {compareMode === 'github' ? (
        <GitHubComparePanel />
      ) : compareMode === 'bulk' ? (
        <BulkScanPanel />
      ) : (
        <ComparePanel />
      )}
    </div>
  );
}
