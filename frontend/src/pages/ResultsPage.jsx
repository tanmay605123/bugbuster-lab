import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import ScoreGauge from '../components/ScoreGauge.jsx';
import CategoryCard from '../components/CategoryCard.jsx';
import Tabs from '../components/Tabs.jsx';
import IssueRow from '../components/IssueRow.jsx';
import { apiRequest } from '../utils/api.js';
import { exportReportPdf } from '../utils/pdfExport.js';
import { useAuth } from '../context/AuthContext.jsx';

const DASHBOARD_TABS = [
  { id: 'overview', label: 'Overview' },
  { id: 'performance', label: 'Performance' },
  { id: 'seo', label: 'SEO' },
  { id: 'security', label: 'Security' },
  { id: 'traffic', label: 'Traffic' },
];

/**
 * Page 3: Results Dashboard.
 * Shows overall score gauge, 4 clickable category cards (Performance, SEO, Security, Traffic),
 * accessible tabs, sample metric summaries, and expandable "How to fix" issues.
 */
export default function ResultsPage() {
  const { token } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const { user } = useAuth();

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
  const [activeTab, setActiveTab] = useState('overview');
  const [saveMessage, setSaveMessage] = useState('');
  const [savingSite, setSavingSite] = useState(false);

  useEffect(() => {
    if (report) return;
    setLoading(true);
    apiRequest(`/api/reports/${encodeURIComponent(token)}`)
      .then((data) => {
        setReport(data);
        try {
          sessionStorage.setItem(`bugbuster_report_${token}`, JSON.stringify(data));
        } catch {
          // Ignore storage error
        }
      })
      .catch((err) => setError(err.message || 'Report not found.'))
      .finally(() => setLoading(false));
  }, [token, report]);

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
        body: { domain: report.domain },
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
          Loading scan results…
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
      {/* Header card */}
      <section className="card report-header-card">
        <div className="report-header-left">
          <ScoreGauge score={report.overallScore} size={120} label="Overall score" />
          <div>
            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8, marginBottom: 6 }}>
              <span className="status-badge status-sample">
                <span className="status-dot" aria-hidden="true" />
                Sample data
              </span>
              <span className="pill-tag">Accessibility: {scores.accessibility}/100</span>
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
          <Link to="/" className="btn btn-secondary">
            Test another site
          </Link>
          <Link to={`/report/${report.shareToken}`} state={{ report }} className="btn btn-secondary">
            Full report
          </Link>
          <button type="button" className="btn btn-secondary" onClick={handleSaveSite} disabled={savingSite}>
            {savingSite ? 'Saving…' : user ? 'Save site' : 'Sign in to save'}
          </button>
          <button type="button" className="btn btn-primary" onClick={() => exportReportPdf(report)}>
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

      {/* Four category cards sitting in a single row even on mobile */}
      <div className="score-cards-row" aria-label="Category scores">
        <CategoryCard
          title="Performance"
          score={scores.performance}
          selected={activeTab === 'performance'}
          onClick={() => setActiveTab('performance')}
        />
        <CategoryCard
          title="SEO"
          score={scores.seo}
          selected={activeTab === 'seo'}
          onClick={() => setActiveTab('seo')}
        />
        <CategoryCard
          title="Security"
          score={scores.security}
          selected={activeTab === 'security'}
          onClick={() => setActiveTab('security')}
        />
        <CategoryCard
          title="Traffic"
          score={scores.traffic}
          isEstimate
          selected={activeTab === 'traffic'}
          onClick={() => setActiveTab('traffic')}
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
        {/* Performance CWV snapshot */}
        {(activeTab === 'overview' || activeTab === 'performance') && perfMetrics && (
          <div className="card" style={{ padding: 20, marginBottom: 16 }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 14 }}>
              <h2 style={{ margin: 0, fontSize: '1.1rem' }}>Core Web Vitals &amp; Load Metrics</h2>
              <span className="status-badge status-sample">
                <span className="status-dot" aria-hidden="true" />
                Sample data
              </span>
            </div>
            <div className="grid-4-stack">
              <div style={{ padding: 12, borderRadius: 12, background: 'var(--bg-subtle)' }}>
                <div style={{ fontSize: '0.8rem', color: 'var(--text-slate)' }}>Mobile LCP / INP / CLS</div>
                <div style={{ fontWeight: 700, marginTop: 4 }}>
                  {perfMetrics.mobile.lcp} · {perfMetrics.mobile.inp} · {perfMetrics.mobile.cls}
                </div>
              </div>
              <div style={{ padding: 12, borderRadius: 12, background: 'var(--bg-subtle)' }}>
                <div style={{ fontSize: '0.8rem', color: 'var(--text-slate)' }}>Desktop LCP / INP / CLS</div>
                <div style={{ fontWeight: 700, marginTop: 4 }}>
                  {perfMetrics.desktop.lcp} · {perfMetrics.desktop.inp} · {perfMetrics.desktop.cls}
                </div>
              </div>
              <div style={{ padding: 12, borderRadius: 12, background: 'var(--bg-subtle)' }}>
                <div style={{ fontSize: '0.8rem', color: 'var(--text-slate)' }}>Page size &amp; requests</div>
                <div style={{ fontWeight: 700, marginTop: 4 }}>
                  {perfMetrics.pageSize} · {perfMetrics.requests} requests
                </div>
              </div>
              <div style={{ padding: 12, borderRadius: 12, background: 'var(--bg-subtle)' }}>
                <div style={{ fontSize: '0.8rem', color: 'var(--text-slate)' }}>Images / Scripts / TTFB</div>
                <div style={{ fontWeight: 700, marginTop: 4 }}>
                  {perfMetrics.imageWeight} / {perfMetrics.scriptWeight} / {perfMetrics.ttfb}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Traffic estimates snapshot */}
        {(activeTab === 'overview' || activeTab === 'traffic') && trafficMetrics && (
          <div className="card" style={{ padding: 20, marginBottom: 16 }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 14 }}>
              <div>
                <h2 style={{ margin: 0, fontSize: '1.1rem' }}>
                  Traffic Estimates (~{trafficMetrics.monthlyVisits} monthly visits)
                </h2>
                <p style={{ margin: '2px 0 0', fontSize: '0.85rem', color: 'var(--text-slate)' }}>
                  Traffic figures are sample estimates until connected to a live traffic provider.
                </p>
              </div>
              <span className="status-badge status-sample">
                <span className="status-dot" aria-hidden="true" />
                Sample data · Estimate
              </span>
            </div>

            <div className="grid-3-stack">
              <div style={{ padding: 12, borderRadius: 12, background: 'var(--bg-subtle)' }}>
                <div style={{ fontWeight: 700, fontSize: '0.88rem', marginBottom: 6 }}>Traffic sources</div>
                {trafficMetrics.sources.map((s) => (
                  <div key={s.label} style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.86rem', marginBottom: 3 }}>
                    <span>{s.label}</span>
                    <strong>{s.percent}%</strong>
                  </div>
                ))}
              </div>
              <div style={{ padding: 12, borderRadius: 12, background: 'var(--bg-subtle)' }}>
                <div style={{ fontWeight: 700, fontSize: '0.88rem', marginBottom: 6 }}>Top pages</div>
                {trafficMetrics.topPages.map((p) => (
                  <div key={p.path} style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.86rem', marginBottom: 3 }}>
                    <span>{p.path}</span>
                    <strong>{p.share}</strong>
                  </div>
                ))}
              </div>
              <div style={{ padding: 12, borderRadius: 12, background: 'var(--bg-subtle)' }}>
                <div style={{ fontWeight: 700, fontSize: '0.88rem', marginBottom: 6 }}>Top countries</div>
                {trafficMetrics.topCountries.map((c) => (
                  <div key={c.country} style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.86rem', marginBottom: 3 }}>
                    <span>{c.country}</span>
                    <strong>{c.share}</strong>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Issues list */}
        <div className="issues-list">
          {visibleIssues.map((issue) => (
            <IssueRow key={issue.id} issue={issue} />
          ))}
        </div>
      </div>
    </div>
  );
}
