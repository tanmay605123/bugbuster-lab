import { useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import ScoreGauge from '../components/ScoreGauge.jsx';
import CategoryCard from '../components/CategoryCard.jsx';
import Tabs from '../components/Tabs.jsx';
import IssueRow from '../components/IssueRow.jsx';
import FrontendCodePanel from '../components/FrontendCodePanel.jsx';
import WebsiteEnhancementsPanel from '../components/WebsiteEnhancementsPanel.jsx';
import PageHead from '../components/PageHead.jsx';
import ExperienceModeToggle from '../components/ExperienceModeToggle.jsx';
import { apiRequest } from '../utils/api.js';
import { exportReportPdf } from '../utils/pdfExport.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useScanExperience } from '../context/ScanExperienceContext.jsx';
import { hapticTap, shareContentNative } from '../utils/native.js';
import { getCachedReportByToken, saveScanToHistory } from '../utils/secureStorage.js';

function buildPlainWordsSummary(report) {
  const scores = report.categoryScores || {};
  const toFix = (report.issues || []).filter((i) => i.status === 'fail' || i.status === 'warning');
  const strongest = Object.entries({
    Performance: scores.performance ?? 0,
    SEO: scores.seo ?? 0,
    Security: scores.security ?? 0,
    Accessibility: scores.accessibility ?? 0,
  }).sort((a, b) => b[1] - a[1])[0];

  const weakest = Object.entries({
    Performance: scores.performance ?? 0,
    SEO: scores.seo ?? 0,
    Security: scores.security ?? 0,
    Accessibility: scores.accessibility ?? 0,
  }).sort((a, b) => a[1] - b[1])[0];

  const verdict =
    report.overallScore >= 80
      ? `${report.domain} is in strong shape overall (${report.overallScore}/100), with ${toFix.length} real-time item${toFix.length === 1 ? '' : 's'} you can still improve.`
      : `${report.domain} scored ${report.overallScore}/100 in this live scan, with ${toFix.length} detected issue${toFix.length === 1 ? '' : 's'} to resolve.`;

  const topTwoTitles = toFix
    .slice(0, 2)
    .map((i) => i.title)
    .join(' and ');

  const paragraph = `Based on the live checks run just now, ${strongest[0]} is your strongest category at ${strongest[1]}/100, while ${weakest[0]} scored lowest at ${weakest[1]}/100. Fixing ${topTwoTitles || 'the flagged items below'} first will deliver the highest immediate improvement.`;

  return { verdict, paragraph };
}

function getCategoryNote(report, key, fallback) {
  if (report?.categories?.[key]?.note) return report.categories[key].note;
  const firstIssue = (report?.issues || []).find(
    (i) => i.category === key && (i.status === 'fail' || i.status === 'warning')
  );
  return firstIssue ? firstIssue.title : fallback;
}

/**
 * Page 4: Full Report Page.
 * Features "Tested today", Share link, Export PDF, Test again,
 * "In plain words" summary written from real-time scan results,
 * 4 category cards (Performance, SEO, Security, Accessibility) with dynamic notes,
 * "Fix these first" 3 numbered priority cards, and All / To fix / Passed filter tabs.
 */
export default function ReportPage() {
  const { token } = useParams();
  const location = useLocation();
  const { isOnline } = useAuth();
  const { setActiveReportContext } = useScanExperience();

  const [report, setReport] = useState(() => {
    if (location.state?.report) return location.state.report;
    const offlineMatch = getCachedReportByToken(token);
    if (offlineMatch) return offlineMatch;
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
    if (report) {
      saveScanToHistory(report);
      setActiveReportContext(report);
      return () => setActiveReportContext(null);
    }
    if (!isOnline) {
      setLoading(false);
      setError('You are offline and this report is not cached on this device.');
      return;
    }
    setLoading(true);
    apiRequest(`/api/reports/${encodeURIComponent(token)}`)
      .then((data) => {
        setReport(data);
        saveScanToHistory(data);
      })
      .catch((err) => setError(err.message || 'Report not found.'))
      .finally(() => setLoading(false));
  }, [token, report, isOnline]);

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
    hapticTap('light');
    const shareUrl = `https://bugbuster-lab.vercel.app/report/${report.shareToken}`;
    const res = await shareContentNative({
      title: `BugBuster Lab report for ${report.domain}`,
      text: `${report.domain} scored ${report.overallScore}/100 on BugBuster Lab.`,
      url: shareUrl,
    });
    if (res.copied || res.shared) {
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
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
      <PageHead
        title={`Full Report: ${report.domain} — BugBuster Lab`}
        description={`Detailed plain-language website audit report and fixes for ${report.domain}.`}
        path={`/report/${token}`}
        noindex
      />
      {/* Report header */}
      <section className="card report-header-card">
        <div className="report-header-left">
          <ScoreGauge score={report.overallScore} size={120} label="Overall report score" />
          <div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 6 }}>
              <span className="pill-tag">Tested today</span>
              <span className="status-badge status-pass">
                <span className="status-dot" aria-hidden="true" />
                Live data
              </span>
            </div>
            <h1 style={{ margin: 0, fontSize: 'clamp(1.35rem, 3.5vw, 1.9rem)', wordBreak: 'break-word' }}>
              {report.domain}
            </h1>
            <p style={{ margin: '4px 0 0', color: 'var(--text-slate)', fontSize: '0.92rem' }}>
              Real-time health report across Performance, SEO, Security &amp; Accessibility.
            </p>
          </div>
        </div>

        <div className="header-actions no-print">
          <ExperienceModeToggle />
          <button type="button" className="btn btn-secondary" onClick={handleShare}>
            {copied ? 'Link copied!' : 'Share link'}
          </button>
          <button type="button" className="btn btn-secondary" onClick={() => exportReportPdf(report)}>
            Export PDF
          </button>
          <Link to={`/scan/website/${encodeURIComponent(report.domain)}`} className="btn btn-primary">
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
          note={getCategoryNote(report, 'performance', 'Fast server response and lean assets.')}
        />
        <CategoryCard
          title="SEO"
          score={scores.seo}
          note={getCategoryNote(report, 'seo', 'Core SEO tags and crawl signals verified.')}
        />
        <CategoryCard
          title="Security"
          score={scores.security}
          note={getCategoryNote(report, 'security', 'SSL and security headers verified.')}
        />
        <CategoryCard
          title="Accessibility"
          score={scores.accessibility}
          note={getCategoryNote(report, 'accessibility', 'DOM accessibility checks passed.')}
        />
      </div>

      {/* Frontend Health Check & Google Gemini Code Assistant */}
      <WebsiteEnhancementsPanel report={report} activeTab="overview" />
      <FrontendCodePanel report={report} />

      {/* "Fix these first" — 3 numbered priority cards */}
      {topThreeFixes.length > 0 && (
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
      )}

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
