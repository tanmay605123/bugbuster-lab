import { useEffect, useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import {
  CategoryScale,
  Chart as ChartJS,
  Legend,
  LinearScale,
  LineElement,
  PointElement,
  Tooltip,
} from 'chart.js';
import { Line } from 'react-chartjs-2';
import { useAuth } from '../context/AuthContext.jsx';
import Sparkline from '../components/Sparkline.jsx';
import Tabs from '../components/Tabs.jsx';
import PageHead from '../components/PageHead.jsx';
import { apiRequest } from '../utils/api.js';
import { validateDomainInput } from '../utils/domain.js';
import { validateGitHubInput } from '../utils/githubUsername.js';
import { exportReportPdf } from '../utils/pdfExport.js';

ChartJS.register(CategoryScale, LinearScale, PointElement, LineElement, Tooltip, Legend);

/**
 * Unified Dashboard (logged-in users):
 * Tab 1: My Website Reports (saved sites, trend charts, history, re-test)
 * Tab 2: My GitHub Reports (saved profiles, trend charts, history, re-scan)
 */
export default function MySitesPage() {
  const { user, quota, setQuota, loading: authLoading } = useAuth();
  const navigate = useNavigate();
  const [dashTab, setDashTab] = useState('website');

  const [sites, setSites] = useState([]);
  const [reports, setReports] = useState([]);
  const [ghProfiles, setGhProfiles] = useState([]);
  const [ghReports, setGhReports] = useState([]);
  const [oauthConnected, setOauthConnected] = useState(false);
  const [oauthLogin, setOauthLogin] = useState(null);

  const [loading, setLoading] = useState(true);
  const [newDomain, setNewDomain] = useState('');
  const [newGhUser, setNewGhUser] = useState('');
  const [addError, setAddError] = useState('');
  const [adding, setAdding] = useState(false);
  const [retestingId, setRetestingId] = useState(null);
  const [statusMsg, setStatusMsg] = useState('');

  const loadData = async () => {
    setLoading(true);
    try {
      const [siteData, ghData] = await Promise.all([
        apiRequest('/api/sites'),
        apiRequest('/api/github/dashboard').catch(() => ({ profiles: [], reports: [] })),
      ]);
      setSites(siteData.sites || []);
      setReports(siteData.reports || []);
      if (siteData.quota) setQuota(siteData.quota);

      setGhProfiles(ghData.profiles || []);
      setGhReports(ghData.reports || []);
      setOauthConnected(Boolean(ghData.oauthConnected));
      setOauthLogin(ghData.oauthLogin || null);
    } catch (err) {
      setStatusMsg(err.message || 'Could not load dashboard data.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (user) {
      loadData();
    }
  }, [user]);

  if (authLoading) {
    return (
      <div className="container section">
        <div className="card" style={{ padding: 28, textAlign: 'center' }}>
          Checking session…
        </div>
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  const handleAddSite = async (e) => {
    e.preventDefault();
    const check = validateDomainInput(newDomain);
    if (!check.valid) {
      setAddError(check.error);
      return;
    }
    setAddError('');
    setAdding(true);
    try {
      const created = await apiRequest('/api/sites', { method: 'POST', body: { domain: check.domain } });
      if (created.quota) setQuota(created.quota);
      setNewDomain('');
      setStatusMsg(`Added ${check.domain} to your saved sites.`);
      await loadData();
    } catch (err) {
      if (err.quota) setQuota(err.quota);
      setAddError(err.message || 'Could not save site.');
    } finally {
      setAdding(false);
    }
  };

  const handleScanGithub = (e) => {
    e.preventDefault();
    const check = validateGitHubInput(newGhUser);
    if (!check.valid) {
      setAddError(check.error);
      return;
    }
    setAddError('');
    navigate(`/scan/github/${encodeURIComponent(check.username)}`);
  };

  const handleRetest = async (siteId) => {
    setRetestingId(siteId);
    setStatusMsg('');
    try {
      const data = await apiRequest(`/api/sites/${siteId}/retest`, { method: 'POST' });
      if (data.quota) setQuota(data.quota);
      setStatusMsg(`Re-tested ${data.site.domain} (${data.site.latestScore}/100 · Live scan).`);
      await loadData();
    } catch (err) {
      if (err.quota) setQuota(err.quota);
      setStatusMsg(err.message || 'Re-test failed.');
    } finally {
      setRetestingId(null);
    }
  };

  const handleDeleteSite = async (siteId, domain) => {
    try {
      await apiRequest(`/api/sites/${siteId}`, { method: 'DELETE' });
      setStatusMsg(`Removed ${domain}.`);
      setSites((prev) => prev.filter((s) => s.id !== siteId));
    } catch (err) {
      setStatusMsg(err.message || 'Could not remove site.');
    }
  };

  const handleDownloadPdf = async (shareToken) => {
    try {
      const fullReport = await apiRequest(`/api/reports/${encodeURIComponent(shareToken)}`);
      exportReportPdf(fullReport);
    } catch (err) {
      setStatusMsg(err.message || 'Could not export PDF.');
    }
  };

  const handleShareLink = async (shareToken, isGithub = false) => {
    const url = `${window.location.origin}${isGithub ? '/report/github/' : '/report/'}${shareToken}`;
    try {
      await navigator.clipboard.writeText(url);
      setStatusMsg(`Copied share link: ${url}`);
    } catch {
      setStatusMsg(`Share link: ${url}`);
    }
  };

  // Build score trend chart datasets for active tab
  const activeTrendItems = dashTab === 'website'
    ? reports.slice(0, 10).reverse()
    : ghReports.slice(0, 10).reverse();

  const trendChartData = activeTrendItems.length > 1
    ? {
        labels: activeTrendItems.map((r) => new Date(r.createdAt).toLocaleDateString()),
        datasets: [
          {
            label: dashTab === 'website' ? 'Website Score' : 'GitHub Score',
            data: activeTrendItems.map((r) => r.overallScore),
            borderColor: '#4F46E5',
            backgroundColor: 'rgba(79, 70, 229, 0.16)',
            tension: 0.3,
          },
        ],
      }
    : null;

  return (
    <div className="container section" style={{ paddingTop: 28 }}>
      <PageHead
        title="Dashboard & Reports — BugBuster Lab"
        description="Manage saved websites, GitHub profiles, score trends, and audit reports."
        path="/my-sites"
        noindex
      />
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginBottom: 20 }}>
        <div>
          <h1 style={{ margin: '0 0 4px', fontSize: 'clamp(1.5rem, 4vw, 2rem)' }}>
            Dashboard &amp; reports
          </h1>
          <p style={{ margin: 0, color: 'var(--text-slate)' }}>
            Signed in as <strong>{user.name}</strong> ({user.email}) · {quota?.plan === 'pro' ? 'Pro' : 'Free'} plan:{' '}
            <strong>
              {quota?.remainingToday ?? 3} of {quota?.dailyLimit ?? 3}
            </strong>{' '}
            checks left today
          </p>
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <Link to="/github/connect" className="btn btn-secondary">
            {oauthConnected ? `GitHub Connected (@${oauthLogin})` : 'Connect GitHub OAuth'}
          </Link>
          <Link to="/" className="btn btn-primary">
            New quick scan
          </Link>
        </div>
      </div>

      <Tabs
        tabs={[
          { id: 'website', label: 'My Website Reports', count: reports.length },
          { id: 'github', label: 'My GitHub Reports', count: ghReports.length },
        ]}
        activeTab={dashTab}
        onChange={(id) => {
          setAddError('');
          setDashTab(id);
        }}
        ariaLabel="Dashboard report modes"
      />

      {statusMsg && (
        <p
          role="status"
          style={{
            marginBottom: 18,
            padding: '10px 14px',
            borderRadius: 12,
            background: 'var(--accent-soft)',
            fontWeight: 600,
            fontSize: '0.92rem',
          }}
        >
          {statusMsg}
        </p>
      )}

      {trendChartData && (
        <section className="card" style={{ padding: 20, marginBottom: 22 }}>
          <h2 style={{ margin: '0 0 10px', fontSize: '1.08rem' }}>
            {dashTab === 'website' ? 'Website Score Trend' : 'GitHub Score Trend'}
          </h2>
          <div style={{ maxHeight: 220 }}>
            <Line
              data={trendChartData}
              options={{
                responsive: true,
                maintainAspectRatio: false,
                scales: { y: { min: 0, max: 100 } },
              }}
            />
          </div>
        </section>
      )}

      {dashTab === 'website' ? (
        <>
          <form onSubmit={handleAddSite} className="card" style={{ padding: 20, marginBottom: 22 }} noValidate>
            <label htmlFor="add-site-input" className="field-label">
              Save a website to monitor
            </label>
            <div className="scan-input-row">
              <input
                id="add-site-input"
                type="text"
                value={newDomain}
                onChange={(e) => {
                  setNewDomain(e.target.value);
                  if (addError) setAddError('');
                }}
                placeholder="example.com"
                className={`input-field ${addError ? 'input-error' : ''}`}
              />
              <button type="submit" className="btn btn-primary" disabled={adding}>
                {adding ? 'Adding…' : 'Add site'}
              </button>
            </div>
            {addError && <p className="field-error-text">{addError}</p>}
          </form>

          <section style={{ marginBottom: 32 }} aria-labelledby="saved-sites-heading">
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 12 }}>
              <h2 id="saved-sites-heading" style={{ margin: 0, fontSize: '1.3rem' }}>
                My sites
              </h2>
              <span className="pill-tag">Live checks</span>
            </div>

            {loading ? (
              <div className="card" style={{ padding: 20 }}>Loading saved sites…</div>
            ) : sites.length === 0 ? (
              <div className="card" style={{ padding: 24, color: 'var(--text-slate)' }}>
                No saved sites yet. Add a domain above to track its score over time.
              </div>
            ) : (
              <div className="issues-list">
                {sites.map((site) => (
                  <article
                    key={site.id}
                    className="card card-interactive"
                    style={{
                      padding: 18,
                      display: 'flex',
                      flexWrap: 'wrap',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 16,
                    }}
                  >
                    <div style={{ minWidth: 180 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
                        <h3 style={{ margin: 0, fontSize: '1.1rem' }}>{site.domain}</h3>
                        <span className={`status-badge ${site.uptimeStatus === 'up' ? 'status-pass' : 'status-fail'}`}>
                          <span className="status-dot" aria-hidden="true" />
                          {site.uptimeStatus === 'up' ? 'Online' : 'Offline'}
                        </span>
                      </div>
                      <div style={{ fontSize: '0.85rem', color: 'var(--text-slate)' }}>
                        Latest score: <strong>{site.latestScore}/100</strong>
                      </div>
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                      <Sparkline points={site.scoreHistory} />
                    </div>

                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                      <button
                        type="button"
                        className="btn btn-secondary"
                        onClick={() => handleRetest(site.id)}
                        disabled={retestingId === site.id}
                      >
                        {retestingId === site.id ? 'Testing…' : 'Re-test'}
                      </button>
                      <button
                        type="button"
                        className="btn btn-ghost"
                        onClick={() => handleDeleteSite(site.id, site.domain)}
                        aria-label={`Remove ${site.domain}`}
                      >
                        Remove
                      </button>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>

          <section aria-labelledby="reports-history-heading">
            <h2 id="reports-history-heading" style={{ margin: '0 0 12px', fontSize: '1.3rem' }}>
              Website reports
            </h2>
            {reports.length === 0 ? (
              <div className="card" style={{ padding: 24, color: 'var(--text-slate)' }}>
                No saved website reports yet. Run a website scan while signed in to build your history.
              </div>
            ) : (
              <div className="issues-list">
                {reports.map((rep) => (
                  <article
                    key={rep.reportId}
                    className="card card-interactive"
                    style={{
                      padding: 18,
                      display: 'flex',
                      flexWrap: 'wrap',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 14,
                    }}
                  >
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
                        <Link to={`/report/${rep.shareToken}`} style={{ fontWeight: 700, fontSize: '1.05rem', color: 'var(--accent)' }}>
                          {rep.domain}
                        </Link>
                        <span className="status-badge status-pass">
                          <span className="status-dot" aria-hidden="true" />
                          Live scan
                        </span>
                      </div>
                      <div style={{ fontSize: '0.85rem', color: 'var(--text-slate)' }}>
                        Score: <strong>{rep.overallScore}/100</strong> · {new Date(rep.createdAt).toLocaleString()}
                      </div>
                    </div>

                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                      <Link to={`/report/${rep.shareToken}`} className="btn btn-secondary">
                        Open report
                      </Link>
                      <button type="button" className="btn btn-secondary" onClick={() => handleDownloadPdf(rep.shareToken)}>
                        Download PDF
                      </button>
                      <button type="button" className="btn btn-primary" onClick={() => handleShareLink(rep.shareToken, false)}>
                        Share link
                      </button>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>
        </>
      ) : (
        <>
          <form onSubmit={handleScanGithub} className="card" style={{ padding: 20, marginBottom: 22 }} noValidate>
            <label htmlFor="add-gh-input" className="field-label">
              Scan a GitHub profile
            </label>
            <div className="scan-input-row">
              <input
                id="add-gh-input"
                type="text"
                value={newGhUser}
                onChange={(e) => {
                  setNewGhUser(e.target.value);
                  if (addError) setAddError('');
                }}
                placeholder="torvalds or github.com/torvalds"
                className={`input-field ${addError ? 'input-error' : ''}`}
              />
              <button type="submit" className="btn btn-primary">
                Diagnose GitHub
              </button>
            </div>
            {addError && <p className="field-error-text">{addError}</p>}
          </form>

          <section style={{ marginBottom: 32 }}>
            <h2 style={{ margin: '0 0 12px', fontSize: '1.3rem' }}>Tracked GitHub profiles</h2>
            {ghProfiles.length === 0 ? (
              <div className="card" style={{ padding: 24, color: 'var(--text-slate)' }}>
                No GitHub profiles scanned while signed in yet. Run a GitHub Doctor scan above to track score progress.
              </div>
            ) : (
              <div className="issues-list">
                {ghProfiles.map((p) => (
                  <article
                    key={p.id}
                    className="card card-interactive"
                    style={{
                      padding: 18,
                      display: 'flex',
                      flexWrap: 'wrap',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 16,
                    }}
                  >
                    <div>
                      <h3 style={{ margin: '0 0 4px', fontSize: '1.1rem' }}>@{p.username}</h3>
                      <div style={{ fontSize: '0.85rem', color: 'var(--text-slate)' }}>
                        Latest score: <strong>{p.latestScore}/100</strong>
                      </div>
                    </div>
                    <Sparkline points={p.scoreHistory} />
                    <Link to={`/scan/github/${encodeURIComponent(p.username)}`} className="btn btn-secondary">
                      Re-scan
                    </Link>
                  </article>
                ))}
              </div>
            )}
          </section>

          <section>
            <h2 style={{ margin: '0 0 12px', fontSize: '1.3rem' }}>GitHub reports</h2>
            {ghReports.length === 0 ? (
              <div className="card" style={{ padding: 24, color: 'var(--text-slate)' }}>
                No saved GitHub reports yet.{' '}
                <Link to="/results/github/sample-github-octocat" style={{ color: 'var(--accent)', textDecoration: 'underline' }}>
                  View sample GitHub report
                </Link>
              </div>
            ) : (
              <div className="issues-list">
                {ghReports.map((rep) => (
                  <article
                    key={rep.reportId}
                    className="card card-interactive"
                    style={{
                      padding: 18,
                      display: 'flex',
                      flexWrap: 'wrap',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 14,
                    }}
                  >
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
                        <Link to={`/report/github/${rep.shareToken}`} style={{ fontWeight: 700, fontSize: '1.05rem', color: 'var(--accent)' }}>
                          @{rep.username}
                        </Link>
                        <span className="pill-tag">Grade {rep.grade} · {rep.developerLevel}</span>
                      </div>
                      <div style={{ fontSize: '0.85rem', color: 'var(--text-slate)' }}>
                        Score: <strong>{rep.overallScore}/100</strong> · {new Date(rep.createdAt).toLocaleString()}
                      </div>
                    </div>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                      <Link to={`/report/github/${rep.shareToken}`} className="btn btn-secondary">
                        Open report
                      </Link>
                      <Link to={`/scan/github/${encodeURIComponent(rep.username)}`} className="btn btn-secondary">
                        Re-scan
                      </Link>
                      <button type="button" className="btn btn-primary" onClick={() => handleShareLink(rep.shareToken, true)}>
                        Share link
                      </button>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}
