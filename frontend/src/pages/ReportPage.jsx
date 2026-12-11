import { useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import ScoreGauge from '../components/ScoreGauge.jsx';
import CategoryCard from '../components/CategoryCard.jsx';
import Tabs from '../components/Tabs.jsx';
import IssueRow from '../components/IssueRow.jsx';
import { apiRequest } from '../utils/api.js';
import { exportReportPdf } from '../utils/pdfExport.js';

function buildPlainWordsSummary(report) {
  const scores = report.categoryScores || {};
  const toFix = (report.issues || []).filter((i) => i.status === 'fail' || i.status === 'warning');
  const strongest = Object.entries({
    Performance: scores.performance,
    SEO: scores.seo,
    Security: scores.security,
    Accessibility: scores.accessibility,
  }).sort((a, b) => b[1] - a[1])[0];

  const weakest = Object.entries({
    Performance: scores.performance,
    SEO: scores.seo,
    Security: scores.security,
    Accessibility: scores.accessibility,
  }).sort((a, b) => a[1] - b[1])[0];

  const verdict =
    report.overallScore >= 80
      ? `${report.domain} is in good shape overall (${report.overallScore}/100), with ${toFix.length} clear opportunities to make it even faster and safer.`
      : `${report.domain} needs focused fixes (${report.overallScore}/100) across ${toFix.length} detected issues.`;

  const topTwoTitles = toFix
    .slice(0, 2)
    .map((i) => i.title.toLowerCase())
    .join(' and ');

  const paragraph = `Based on these sample check results, ${strongest[0]} is your strongest area at ${strongest[1]}/100, while ${weakest[0]} scored lowest at ${weakest[1]}/100. Prioritizing ${topTwoTitles || 'the flagged warnings'} will deliver the quickest score boost for visitors and search crawlers without requiring a full rebuild.`;

  return { verdict, paragraph };
}

/**
 * Page 4: Full Report Page.
 * Features "Tested today", Share link, Export PDF, Test again,
 * "In plain words" summary written from real results,
 * 4 category cards (Performance, SEO, Security, Accessibility) with one-line notes,
 * "Fix these first" 3 numbered priority cards, and All / To fix / Passed filter tabs.
 */
export default function ReportPage() {
  const { token } = useParams();
  const location = useLocation();

  const [report, setReport] = useState(() => {
    if (location.state?.report) return location.state.report;
    try {
      const cached = sessionStorage.getItem(`bugbuster_report_${token}`);
      return cached ? JSON.parse(cached) : null;
    } catch {
      return null;
    }
  });
  const [loading, setLoading] = useState(!report);
  const [error, setError] = useState('');
  const [filterTab, setFilterTab] = useState('all');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (report) return;
    setLoading(true);
    apiRequest(`/api/reports/${encodeURIComponent(token)}`)
      .then((data) => setReport(data))
      .catch((err) => setError(err.message || 'Report not found.'))
      .finally(() => setLoading(false));
  }, [token, report]);

  const { allIssues, toFixIssues, passedIssues, topThreeFixes } = useMemo(() => {
    const list = report?.issues || [];
    const toFix = list.filter((i) => i.status === 'fail' || i.status === 'warning');
    const passed = list.filter((i) => i.status === 'pass');

    const rankWeight = { fail: 0, warning: 1 };
    const impactWeight = { High: 0, Medium: 1, Low: 2 };
    const sorted = [...toFix].sort((a, b) => {
      const rDiff = (rankWeight[a.status] ?? 2) - (rankWeight[b.status] ?? 2);
      if (rDiff !== 0) return rDiff;
      return (impactWeight[a.impact] ?? 2) - (impactWeight[b.impact] ?? 2);
    });

    return {
      allIssues: list,
      toFixIssues: toFix,
      passedIssues: passed,
      topThreeFixes: sorted.slice(0, 3),
    };
  }, [report]);

  const handleShare = async () => {
    const shareUrl = `${window.location.origin}/report/${report.shareToken}`;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      setCopied(true);
    }
  };

  if (loading) {
    return (
      <div className="container section">
        <div className="card" style={{ padding: 28, textAlign: 'center' }}>
          Loading full report…
        </div>
      </div>
    );
  }

  if (error || !report) {
    return (
      <div className="container section" style={{ maxWidth: 560, textAlign: 'center' }}>
        <div className="card" style={{ padding: 28 }}>
          <h1 style={{ margin: '0 0 8px' }}>Report not found</h1>
          <p style={{ color: 'var(--text-slate)' }}>{error || 'Start a new scan to generate a report.'}</p>
          <Link to="/" className="btn btn-primary">
            Back to home
          </Link>
        </div>
      </div>
    );
  }

  const scores = report.categoryScores || {};
  const summary = buildPlainWordsSummary(report);

  const filterTabs = [
    { id: 'all', label: 'All', count: allIssues.length },
    { id: 'to-fix', label: 'To fix', count: toFixIssues.length },
    { id: 'passed', label: 'Passed', count: passedIssues.length },
  ];

  const displayedIssues =
    filterTab === 'to-fix' ? toFixIssues : filterTab === 'passed' ? passedIssues : allIssues;

  return (
    <div className="container section" style={{ paddingTop: 28 }}>
      {/* Report header */}
      <section className="card report-header-card">
        <div className="report-header-left">
          <ScoreGauge score={report.overallScore} size={120} label="Overall report score" />
          <div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 6 }}>
              <span className="pill-tag">Tested today</span>
              <span className="status-badge status-sample">
                <span className="status-dot" aria-hidden="true" />
                Sample data
              </span>
            </div>
            <h1 style={{ margin: 0, fontSize: 'clamp(1.35rem, 3.5vw, 1.9rem)', wordBreak: 'break-word' }}>
              {report.domain}
            </h1>
            <p style={{ margin: '4px 0 0', color: 'var(--text-slate)', fontSize: '0.92rem' }}>
              Complete health report across Performance, SEO, Security &amp; Accessibility.
            </p>
          </div>
        </div>

        <div className="header-actions no-print">
          <button type="button" className="btn btn-secondary" onClick={handleShare}>
            {copied ? 'Link copied!' : 'Share link'}
          </button>
          <button type="button" className="btn btn-secondary" onClick={() => exportReportPdf(report)}>
            Export PDF
          </button>
          <Link to={`/scan/${encodeURIComponent(report.domain)}`} className="btn btn-primary">
            Test again
          </Link>
        </div>
      </section>

      {/* "In plain words" summary box */}
      <section className="card" style={{ padding: 24, marginBottom: 20, background: 'var(--accent-soft)' }}>
        <h2 style={{ margin: '0 0 8px', fontSize: '1.2rem', color: 'var(--accent)' }}>In plain words</h2>
        <p style={{ margin: '0 0 8px', fontWeight: 700, fontSize: '1.05rem' }}>{summary.verdict}</p>
        <p style={{ margin: 0, color: 'var(--text-slate)' }}>{summary.paragraph}</p>
      </section>

      {/* Four category cards: Performance, SEO, Security, Accessibility */}
      <div className="score-cards-row" style={{ marginBottom: 28 }}>
        <CategoryCard
          title="Performance"
          score={scores.performance}
          note="Mobile hero image and blocking scripts slow first paint."
        />
        <CategoryCard
          title="SEO"
          score={scores.seo}
          note="Sitemap and meta tags pass; two broken links remain."
        />
        <CategoryCard
          title="Security"
          score={scores.security}
          note="SSL is valid; add HSTS and CSP headers."
        />
        <CategoryCard
          title="Accessibility"
          score={scores.accessibility}
          note="Add missing image alt text and form labels."
        />
      </div>

      {/* "Fix these first" — 3 numbered priority cards */}
      <section style={{ marginBottom: 28 }} aria-labelledby="fix-first-heading">
        <h2 id="fix-first-heading" style={{ margin: '0 0 12px', fontSize: '1.3rem' }}>
          Fix these first
        </h2>
        <div className="grid-3-stack">
          {topThreeFixes.map((issue, idx) => (
            <article key={issue.id} className="card card-interactive" style={{ padding: 20 }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 }}>
                <span
                  style={{
                    width: 30,
                    height: 30,
                    borderRadius: 9999,
                    background: 'var(--accent)',
                    color: '#FFFFFF',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontWeight: 700,
                    fontSize: '0.9rem',
                  }}
                >
                  {idx + 1}
                </span>
                <div style={{ display: 'flex', gap: 6 }}>
                  <span className="pill-tag">Impact: {issue.impact}</span>
                  <span className="pill-tag">Effort: {issue.effort}</span>
                </div>
              </div>
              <h3 style={{ margin: '0 0 8px', fontSize: '1.05rem' }}>{issue.title}</h3>
              <p style={{ margin: 0, fontSize: '0.9rem', color: 'var(--text-slate)' }}>{issue.howToFix}</p>
            </article>
          ))}
        </div>
      </section>

      {/* Filter tabs: All, To fix, Passed (with counts) */}
      <section aria-labelledby="all-checks-heading">
        <h2 id="all-checks-heading" style={{ margin: '0 0 4px', fontSize: '1.3rem' }}>
          All checks &amp; instructions
        </h2>
        <Tabs
          tabs={filterTabs}
          activeTab={filterTab}
          onChange={setFilterTab}
          ariaLabel="Filter report issues"
        />

        <div id={`tabpanel-${filterTab}`} role="tabpanel" aria-labelledby={`tab-${filterTab}`} className="issues-list">
          {displayedIssues.map((issue) => (
            <IssueRow key={issue.id} issue={issue} />
          ))}
        </div>
      </section>
    </div>
  );
}
