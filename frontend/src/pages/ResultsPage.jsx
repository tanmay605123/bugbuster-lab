import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import ScoreGauge from '../components/ScoreGauge.jsx';
import CategoryCard from '../components/CategoryCard.jsx';
import Tabs from '../components/Tabs.jsx';
import IssueRow from '../components/IssueRow.jsx';
import FrontendCodePanel from '../components/FrontendCodePanel.jsx';
import WebsiteEnhancementsPanel from '../components/WebsiteEnhancementsPanel.jsx';
import PageHead from '../components/PageHead.jsx';
import BottomSheet from '../components/BottomSheet.jsx';
import ExperienceModeToggle from '../components/ExperienceModeToggle.jsx';
import { apiRequest } from '../utils/api.js';
import { exportReportPdf } from '../utils/pdfExport.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useScanExperience } from '../context/ScanExperienceContext.jsx';
import { copyTextNative, hapticTap, shareContentNative } from '../utils/native.js';
import { getCachedReportByToken, saveScanToHistory } from '../utils/secureStorage.js';

const DASHBOARD_TABS = [
  { id: 'overview', label: 'Overview' },
  { id: 'performance', label: 'Performance' },
  { id: 'seo', label: 'SEO' },
  { id: 'security', label: 'Security' },
  { id: 'accessibility', label: 'Accessibility' },
  { id: 'frontend', label: 'Frontend' },
  { id: 'traffic', label: 'Traffic' },
];

/**
 * Page 3: Results Dashboard.
 * Shows overall score gauge, 4 clickable category cards (Performance, SEO, Security, Traffic),
 * accessible tabs, real-time server/asset/rank metric snapshots, and expandable "How to fix" issues.
 */
export default function ResultsPage() {
  const { token } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const { user, quota, isOnline } = useAuth();
  const { experienceMode, setExperienceMode, setActiveReportContext } = useScanExperience();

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
  const [activeTab, setActiveTab] = useState('overview');
  const [saveMessage, setSaveMessage] = useState('');
  const [savingSite, setSavingSite] = useState(false);
  const [selectedIssue, setSelectedIssue] = useState(null);
  const [sheetCopied, setSheetCopied] = useState(false);

  useEffect(() => {
    if (report) {
      saveScanToHistory(report);
      setActiveReportContext(report);
      return;
    }
    if (!isOnline) {
      setLoading(false);
      setError('You are offline and this report is not saved in your local cache yet.');
      return;
    }
    setLoading(true);
    apiRequest(`/api/reports/${encodeURIComponent(token)}`)
      .then((data) => {
        setReport(data);
        saveScanToHistory(data);
        try {
          sessionStorage.setItem(`bugbuster_report_${token}`, JSON.stringify(data));
        } catch {
          // Ignore storage error
        }
      })
      .catch((err) => setError(err.message || 'Report not found.'))
      .finally(() => setLoading(false));
  }, [token, report, isOnline]);

  const handleShare = async () => {
    hapticTap('light');
    const url = `https://bugbuster-lab.vercel.app/report/${report.shareToken}`;
    const res = await shareContentNative({
      title: `BugBuster Lab report for ${report.domain}`,
      text: `${report.domain} scored ${report.overallScore}/100 on BugBuster Lab.`,
      url,
    });
    if (res.copied) {
      setSaveMessage('Report share link copied to clipboard.');
    }
  };

  const handleSaveSite = async () => {
    if (!user) {
      navigate('/login');
      return;
    }
    setSavingSite(true);
    setSaveMessage('');
    try {
      await apiRequest('/api/sites', {
        method: 'POST',
        body: { domain: report.domain, reportToken: report.shareToken },
      });
      setSaveMessage(`Saved ${report.domain} to My sites.`);
    } catch (err) {
      setSaveMessage(err.message || 'Could not save site.');
    } finally {
      setSavingSite(false);
    }
  };

  if (loading) {
    return (
      <div className="container section">
        <div className="card" style={{ padding: 28, textAlign: 'center' }}>
          Loading live scan results…
        </div>
      </div>
    );
  }

  if (error || !report) {
    return (
      <div className="container section" style={{ maxWidth: 560, textAlign: 'center' }}>
        <div className="card" style={{ padding: 28 }}>
          <h1 style={{ margin: '0 0 8px' }}>Report unavailable</h1>
          <p style={{ color: 'var(--text-slate)' }}>{error || 'Run a new scan to view results.'}</p>
          <Link to="/" className="btn btn-primary">
            Test a website
          </Link>
        </div>
      </div>
    );
  }

  const scores = report.categoryScores || {};
  const perfMetrics = report.metrics?.performance;
  const trafficMetrics = report.metrics?.traffic;

  const visibleIssues =
    activeTab === 'overview'
      ? report.issues
      : report.issues.filter((issue) => issue.category === activeTab);

  return (
    <div className="container section" style={{ paddingTop: 28 }}>
      <PageHead
        title={`Audit Results for ${report.domain} — BugBuster Lab`}
        description={`Overall score ${report.overallScore}/100 for ${report.domain} across Speed, SEO, Security, Frontend Health, Accessibility, and Traffic.`}
        path={`/results/${token}`}
        noindex
      />
      <div className="sr-only" role="status" aria-live="polite">
        Scan complete for {report.domain}. Overall score {report.overallScore} out of 100.
      </div>
      {/* Header card */}
      <section className="card report-header-card">
        <div className="report-header-left">
          <ScoreGauge score={report.overallScore} size={120} label="Overall score" />
          <div>
            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8, marginBottom: 6 }}>
              <span className="status-badge status-pass">
                <span className="status-dot" aria-hidden="true" />
                Live scan
              </span>
              <span className="pill-tag">Accessibility: {scores.accessibility}/100</span>
              <span className="pill-tag">
                {quota?.remainingToday ?? 3}/{quota?.dailyLimit ?? 3} checks left today
              </span>
            </div>
            <h1 style={{ margin: 0, fontSize: 'clamp(1.35rem, 3.5vw, 1.9rem)', wordBreak: 'break-word' }}>
              {report.domain}
            </h1>
            <p style={{ margin: '4px 0 0', color: 'var(--text-slate)', fontSize: '0.92rem' }}>
              {report.issues.filter((i) => i.status === 'fail' || i.status === 'warning').length} items to improve · Click any category card to filter
            </p>
          </div>
        </div>

        <div className="header-actions no-print">
          <ExperienceModeToggle />
          <Link to="/" className="btn btn-secondary" onClick={() => hapticTap('light')}>
            Test another site
          </Link>
          <Link to={`/report/${report.shareToken}`} state={{ report }} className="btn btn-secondary" onClick={() => hapticTap('light')}>
            Full report
          </Link>
          <button type="button" className="btn btn-secondary" onClick={handleShare}>
            Share
          </button>
          <button type="button" className="btn btn-secondary" onClick={handleSaveSite} disabled={savingSite || !isOnline}>
            {savingSite ? 'Saving…' : user ? 'Save site' : 'Sign in to save'}
          </button>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => {
              hapticTap('light');
              exportReportPdf(report);
            }}
          >
            Export PDF
          </button>
        </div>
      </section>

      {saveMessage && (
        <p
          role="status"
          style={{
            marginBottom: 16,
            padding: '10px 14px',
            borderRadius: 12,
            background: 'var(--status-pass-bg)',
            color: 'var(--status-pass)',
            fontWeight: 600,
          }}
        >
          {saveMessage}
        </p>
      )}

      {/* Six category cards sitting cleanly in a 2-column grid on mobile */}
      <div className="score-cards-row-5 score-cards-row-6" aria-label="Category scores">
        <CategoryCard
          title="Performance"
          score={scores.performance}
          selected={activeTab === 'performance'}
          onClick={() => {
            hapticTap('light');
            setActiveTab('performance');
          }}
        />
        <CategoryCard
          title="SEO"
          score={scores.seo}
          selected={activeTab === 'seo'}
          onClick={() => {
            hapticTap('light');
            setActiveTab('seo');
          }}
        />
        <CategoryCard
          title="Security"
          score={scores.security}
          selected={activeTab === 'security'}
          onClick={() => {
            hapticTap('light');
            setActiveTab('security');
          }}
        />
        <CategoryCard
          title="Accessibility"
          score={scores.accessibility}
          selected={activeTab === 'accessibility'}
          onClick={() => {
            hapticTap('light');
            setActiveTab('accessibility');
          }}
        />
        <CategoryCard
          title="Frontend"
          score={scores.frontend ?? scores.accessibility}
          selected={activeTab === 'frontend'}
          onClick={() => {
            hapticTap('light');
            setActiveTab('frontend');
          }}
        />
        <CategoryCard
          title="Traffic"
          score={scores.traffic}
          selected={activeTab === 'traffic'}
          onClick={() => {
            hapticTap('light');
            setActiveTab('traffic');
          }}
        />
      </div>

      {/* Tabs */}
      <Tabs
        tabs={DASHBOARD_TABS}
        activeTab={activeTab}
        onChange={setActiveTab}
        ariaLabel="Result category tabs"
      />

      <div id={`tabpanel-${activeTab}`} role="tabpanel" aria-labelledby={`tab-${activeTab}`}>
        <WebsiteEnhancementsPanel report={report} activeTab={activeTab} />

        {/* Real-time Performance telemetry */}
        {(activeTab === 'overview' || activeTab === 'performance') && perfMetrics && (
          <div className="card" style={{ padding: 20, marginBottom: 16 }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 14 }}>
              <h2 style={{ margin: 0, fontSize: '1.1rem' }}>Live Server &amp; Asset Metrics</h2>
              <span className="status-badge status-pass">
                <span className="status-dot" aria-hidden="true" />
                Live measurement
              </span>
            </div>
            <div className="grid-4-stack">
              <div style={{ padding: 12, borderRadius: 12, background: 'var(--bg-subtle)' }}>
                <div style={{ fontSize: '0.8rem', color: 'var(--text-slate)' }}>Server TTFB / Total Load</div>
                <div style={{ fontWeight: 700, marginTop: 4 }}>
                  {perfMetrics.ttfbMs} ms · {perfMetrics.totalLoadMs} ms
                </div>
              </div>
              <div style={{ padding: 12, borderRadius: 12, background: 'var(--bg-subtle)' }}>
                <div style={{ fontSize: '0.8rem', color: 'var(--text-slate)' }}>HTML Size &amp; Compression</div>
                <div style={{ fontWeight: 700, marginTop: 4 }}>
                  {perfMetrics.htmlSize} · {perfMetrics.compression}
                </div>
              </div>
              <div style={{ padding: 12, borderRadius: 12, background: 'var(--bg-subtle)' }}>
                <div style={{ fontSize: '0.8rem', color: 'var(--text-slate)' }}>Assets &amp; Blocking Scripts</div>
                <div style={{ fontWeight: 700, marginTop: 4 }}>
                  {perfMetrics.totalAssetsInHtml} assets · {perfMetrics.blockingHeadScripts} blocking
                </div>
              </div>
              <div style={{ padding: 12, borderRadius: 12, background: 'var(--bg-subtle)' }}>
                <div style={{ fontSize: '0.8rem', color: 'var(--text-slate)' }}>Images &amp; Largest Probed</div>
                <div style={{ fontWeight: 700, marginTop: 4 }}>
                  {perfMetrics.imageCount} imgs · {perfMetrics.largestProbedImage}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Frontend Health Check & Google Gemini Code Generator */}
        {(activeTab === 'overview' || activeTab === 'frontend') && (
          <FrontendCodePanel report={report} />
        )}

        {/* Real-time Traffic & Popularity signals */}
        {(activeTab === 'overview' || activeTab === 'traffic') && trafficMetrics && (
          <div className="card" style={{ padding: 20, marginBottom: 16 }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 14 }}>
              <div>
                <h2 style={{ margin: 0, fontSize: '1.1rem' }}>
                  Live Traffic Rank &amp; Analytics Signals
                </h2>
                <p style={{ margin: '2px 0 0', fontSize: '0.85rem', color: 'var(--text-slate)' }}>
                  Queried from Tranco Top-1M global rank and live HTML tracker detection.
                </p>
              </div>
              <span className="status-badge status-pass">
                <span className="status-dot" aria-hidden="true" />
                Real-time lookup
              </span>
            </div>

            <div className="grid-3-stack">
              <div style={{ padding: 12, borderRadius: 12, background: 'var(--bg-subtle)' }}>
                <div style={{ fontWeight: 700, fontSize: '0.88rem', marginBottom: 4 }}>Tranco Global Rank</div>
                <div style={{ fontSize: '1.2rem', fontWeight: 700, color: 'var(--accent)' }}>
                  {trafficMetrics.globalRank || 'Not in Top 1M'}
                </div>
                {trafficMetrics.globalRankDate && (
                  <div style={{ fontSize: '0.8rem', color: 'var(--text-slate)', marginTop: 2 }}>
                    Updated {trafficMetrics.globalRankDate}
                  </div>
                )}
              </div>
              <div style={{ padding: 12, borderRadius: 12, background: 'var(--bg-subtle)' }}>
                <div style={{ fontWeight: 700, fontSize: '0.88rem', marginBottom: 4 }}>Detected Analytics</div>
                <div style={{ fontSize: '0.9rem', fontWeight: 600 }}>
                  {trafficMetrics.detectedTrackers?.length > 0
                    ? trafficMetrics.detectedTrackers.join(', ')
                    : 'None detected in initial HTML'}
                </div>
              </div>
              <div style={{ padding: 12, borderRadius: 12, background: 'var(--bg-subtle)' }}>
                <div style={{ fontWeight: 700, fontSize: '0.88rem', marginBottom: 4 }}>Acquisition Readiness</div>
                <div style={{ fontSize: '0.86rem' }}>
                  Indexable: <strong>{trafficMetrics.indexable ? 'Yes' : 'Blocked'}</strong> · Sitemap:{' '}
                  <strong>{trafficMetrics.sitemapFound ? 'Found' : 'Missing'}</strong> · Social cards:{' '}
                  <strong>{trafficMetrics.socialCardsReady ? 'Ready' : 'Partial'}</strong>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Issues list */}
        <div className="issues-list">
          {visibleIssues.map((issue) => (
            <IssueRow
              key={issue.id}
              issue={issue}
              onOpenSheet={(item) => {
                setSheetCopied(false);
                setSelectedIssue(item);
              }}
            />
          ))}
        </div>
      </div>

      <BottomSheet
        isOpen={Boolean(selectedIssue)}
        onClose={() => setSelectedIssue(null)}
        title={selectedIssue?.title || 'Issue details'}
      >
        {selectedIssue && (
          <div>
            <div className="issue-meta-row" style={{ marginBottom: 12 }}>
              <span className={`status-badge status-${selectedIssue.status || 'warning'}`}>
                <span className="status-dot" aria-hidden="true" />
                {selectedIssue.status}
              </span>
              <span className="pill-tag">Impact: {selectedIssue.impact}</span>
              <span className="pill-tag">Effort: {selectedIssue.effort}</span>
            </div>
            <p style={{ margin: '0 0 14px', color: 'var(--text-slate)' }}>{selectedIssue.explanation}</p>
            <div className="issue-fix-box" style={{ marginBottom: 16 }}>
              <div style={{ fontWeight: 700, marginBottom: 6, color: 'var(--accent)' }}>How to fix</div>
              <div>{selectedIssue.howToFix}</div>
            </div>
            <button
              type="button"
              className="btn btn-primary"
              style={{ width: '100%' }}
              onClick={async () => {
                hapticTap('light');
                await copyTextNative(`${selectedIssue.title}\n\nHow to fix:\n${selectedIssue.howToFix}`);
                setSheetCopied(true);
              }}
            >
              {sheetCopied ? 'Fix instructions copied!' : 'Copy fix instructions'}
            </button>
          </div>
        )}
      </BottomSheet>
    </div>
  );
}
