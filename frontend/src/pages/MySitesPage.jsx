import { useEffect, useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import Sparkline from '../components/Sparkline.jsx';
import PageHead from '../components/PageHead.jsx';
import { apiRequest } from '../utils/api.js';
import { validateDomainInput } from '../utils/domain.js';
import { exportReportPdf } from '../utils/pdfExport.js';

/**
 * Page 9: My Sites and Reports (logged-in users only).
 * Lists saved sites with latest score, trend sparkline, and uptime status badge,
 * plus a report history table with Download PDF and Share link buttons.
 */
export default function MySitesPage() {
  const { user, quota, setQuota, loading: authLoading } = useAuth();
  const [sites, setSites] = useState([]);
  const [reports, setReports] = useState([]);
  const [loading, setLoading] = useState(true);
  const [newDomain, setNewDomain] = useState('');
  const [addError, setAddError] = useState('');
  const [adding, setAdding] = useState(false);
  const [retestingId, setRetestingId] = useState(null);
  const [statusMsg, setStatusMsg] = useState('');

  const loadData = async () => {
    setLoading(true);
    try {
      const data = await apiRequest('/api/sites');
      setSites(data.sites || []);
      setReports(data.reports || []);
      if (data.quota) {
        setQuota(data.quota);
      }
    } catch (err) {
      setStatusMsg(err.message || 'Could not load saved sites.');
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
      if (created.quota) {
        setQuota(created.quota);
      }
      setNewDomain('');
      setStatusMsg(`Added ${check.domain} to your saved sites.`);
      await loadData();
    } catch (err) {
      if (err.quota) {
        setQuota(err.quota);
      }
      setAddError(err.message || 'Could not save site.');
    } finally {
      setAdding(false);
    }
  };

  const handleRetest = async (siteId) => {
    setRetestingId(siteId);
    setStatusMsg('');
    try {
      const data = await apiRequest(`/api/sites/${siteId}/retest`, { method: 'POST' });
      if (data.quota) {
        setQuota(data.quota);
      }
      setStatusMsg(`Re-tested ${data.site.domain} (${data.site.latestScore}/100 · Live scan).`);
      await loadData();
    } catch (err) {
      if (err.quota) {
        setQuota(err.quota);
      }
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

  const handleShareLink = async (shareToken) => {
    const url = `${window.location.origin}/report/${shareToken}`;
    try {
      await navigator.clipboard.writeText(url);
      setStatusMsg(`Copied share link: ${url}`);
    } catch {
      setStatusMsg(`Share link: ${url}`);
    }
  };

  return (
    <div className="container section" style={{ paddingTop: 28 }}>
      <PageHead
        title="My Sites & Reports — BugBuster Lab"
        description="Manage saved websites, score trends, and audit reports."
        path="/my-sites"
        noindex
      />
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginBottom: 22 }}>
        <div>
          <h1 style={{ margin: '0 0 4px', fontSize: 'clamp(1.5rem, 4vw, 2rem)' }}>
            My sites &amp; reports
          </h1>
          <p style={{ margin: 0, color: 'var(--text-slate)' }}>
            Signed in as <strong>{user.name}</strong> ({user.email}) · Free plan:{' '}
            <strong>
              {quota?.remainingToday ?? 3} of {quota?.dailyLimit ?? 3}
            </strong>{' '}
            checks left today
          </p>
        </div>
        <Link to="/" className="btn btn-primary">
          New quick scan
        </Link>
      </div>

      {/* Add site bar */}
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

      {/* My sites list */}
      <section style={{ marginBottom: 32 }} aria-labelledby="saved-sites-heading">
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 12 }}>
          <h2 id="saved-sites-heading" style={{ margin: 0, fontSize: '1.3rem' }}>
            My sites
          </h2>
          <span className="pill-tag">Live checks</span>
        </div>

        {loading ? (
          <div className="card" style={{ padding: 20 }}>
            Loading saved sites…
          </div>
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

      {/* Reports history */}
      <section aria-labelledby="reports-history-heading">
        <h2 id="reports-history-heading" style={{ margin: '0 0 12px', fontSize: '1.3rem' }}>
          Reports
        </h2>

        {reports.length === 0 ? (
          <div className="card" style={{ padding: 24, color: 'var(--text-slate)' }}>
            No saved reports yet. Click <strong>Re-test</strong> on any saved site or run a scan while signed in to build your report history.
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
                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={() => handleDownloadPdf(rep.shareToken)}
                  >
                    Download PDF
                  </button>
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={() => handleShareLink(rep.shareToken)}
                  >
                    Share link
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
