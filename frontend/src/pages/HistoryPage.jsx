import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import PageHead from '../components/PageHead.jsx';
import PullToRefresh from '../components/PullToRefresh.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { apiRequest } from '../utils/api.js';
import { hapticTap, shareContentNative } from '../utils/native.js';
import { clearCachedHistory, getCachedHistory } from '../utils/secureStorage.js';

function scoreBadgeClass(score) {
  if (score >= 85) return 'status-pass';
  if (score >= 60) return 'status-warning';
  return 'status-fail';
}

function formatTime(iso) {
  if (!iso) return 'Recently';
  try {
    return new Date(iso).toLocaleString(undefined, {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return 'Recently';
  }
}

/**
 * Mobile-first Scan History screen with offline local cache and pull-to-refresh.
 */
export default function HistoryPage() {
  const { user, isOnline } = useAuth();
  const navigate = useNavigate();
  const [localReports, setLocalReports] = useState(() => getCachedHistory());
  const [serverReports, setServerReports] = useState([]);
  const [refreshing, setRefreshing] = useState(false);
  const [loading, setLoading] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');

  const loadHistory = useCallback(async () => {
    setLocalReports(getCachedHistory());
    if (!user || !isOnline) {
      setServerReports([]);
      return;
    }
    setLoading(true);
    try {
      const data = await apiRequest('/api/sites');
      setServerReports(Array.isArray(data.reports) ? data.reports : []);
      setStatusMsg('');
    } catch (err) {
      setStatusMsg(err.message || 'Could not sync cloud reports.');
    } finally {
      setLoading(false);
    }
  }, [user, isOnline]);

  useEffect(() => {
    loadHistory();
  }, [loadHistory]);

  async function handleRefresh() {
    setRefreshing(true);
    await loadHistory();
    setRefreshing(false);
  }

  async function handleClearCache() {
    hapticTap('medium');
    await clearCachedHistory();
    setLocalReports([]);
    setStatusMsg('Cleared locally cached scan reports.');
  }

  async function handleShare(report) {
    hapticTap('light');
    const url = `https://bugbuster-lab.vercel.app/report/${report.token || report.shareToken}`;
    const res = await shareContentNative({
      title: `BugBuster Lab report for ${report.domain}`,
      text: `${report.domain} scored ${report.overallScore}/100 on BugBuster Lab.`,
      url,
    });
    if (res.copied) {
      setStatusMsg('Share link copied to clipboard.');
    }
  }

  // Merge local full-cached reports with any cloud-only reports by token
  const seenTokens = new Set();
  const merged = [];

  for (const item of localReports) {
    if (item?.token && !seenTokens.has(item.token)) {
      seenTokens.add(item.token);
      merged.push({ ...item, offlineReady: true });
    }
  }
  for (const item of serverReports) {
    const t = item.shareToken || item.token;
    if (t && !seenTokens.has(t)) {
      seenTokens.add(t);
      merged.push({
        token: t,
        domain: item.domain,
        overallScore: item.overallScore,
        scannedAt: item.createdAt || item.scannedAt,
        categories: item.categories || {},
        offlineReady: false,
      });
    }
  }

  return (
    <>
      <PageHead
        title="Scan History — BugBuster Lab"
        description="View your recent website scans and open cached BugBuster Lab reports offline."
        path="/history"
        noindex
      />

      <PullToRefresh onRefresh={handleRefresh} refreshing={refreshing}>
        <div className="container section mobile-page-pad">
          <div className="dash-header" style={{ marginBottom: 18 }}>
            <div>
              <span className="badge-soft" style={{ marginBottom: 8 }}>
                {isOnline ? 'Local + Cloud Sync' : 'Offline Cache Active'}
              </span>
              <h1 style={{ fontSize: 'clamp(1.5rem, 3.6vw, 2.1rem)', marginBottom: 4 }}>
                Scan History
              </h1>
              <p className="muted" style={{ fontSize: '0.94rem' }}>
                Past scans are saved securely on this device so you can read full reports anytime, even offline.
              </p>
            </div>

            <div className="dash-actions">
              {localReports.length > 0 && (
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={handleClearCache}
                >
                  Clear Cache
                </button>
              )}
              <Link
                to="/"
                className="btn btn-primary"
                onClick={() => hapticTap('light')}
              >
                New Scan
              </Link>
            </div>
          </div>

          {statusMsg && (
            <div className="badge-soft" role="status" aria-live="polite" style={{ marginBottom: 16 }}>
              {statusMsg}
            </div>
          )}

          {loading && merged.length === 0 ? (
            <div className="history-list" aria-busy="true">
              {[1, 2, 3].map((i) => (
                <div key={i} className="card skeleton-card">
                  <div className="skeleton-line skeleton-line--lg" />
                  <div className="skeleton-line skeleton-line--sm" />
                </div>
              ))}
            </div>
          ) : merged.length === 0 ? (
            <div className="card empty-state-card">
              <div className="empty-state-icon" aria-hidden="true">
                <svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                  <circle cx="11" cy="11" r="7" />
                  <path d="m21 21-4.35-4.35" />
                </svg>
              </div>
              <h2>No scans cached yet</h2>
              <p className="muted">
                Run your first website audit and BugBuster Lab will save the report here for instant offline viewing.
              </p>
              <Link
                to="/"
                className="btn btn-primary"
                onClick={() => hapticTap('light')}
              >
                Test a Website
              </Link>
            </div>
          ) : (
            <div className="history-list">
              {merged.map((item) => (
                <article key={item.token} className="card history-item">
                  <div className="history-item__top">
                    <div>
                      <div className="history-item__domain">{item.domain}</div>
                      <div className="history-item__meta">
                        <span>{formatTime(item.scannedAt)}</span>
                        <span>•</span>
                        <span>{item.offlineReady ? 'Saved offline' : 'Cloud report'}</span>
                      </div>
                    </div>
                    <span className={`status-badge ${scoreBadgeClass(item.overallScore)}`}>
                      <span className="status-dot" aria-hidden="true" />
                      Score {item.overallScore}
                    </span>
                  </div>

                  <div className="history-item__actions">
                    <button
                      type="button"
                      className="btn btn-primary"
                      onClick={() => {
                        hapticTap('light');
                        navigate(`/results/${encodeURIComponent(item.token)}`);
                      }}
                    >
                      Open Results
                    </button>
                    <button
                      type="button"
                      className="btn btn-secondary"
                      onClick={() => {
                        hapticTap('light');
                        navigate(`/report/${encodeURIComponent(item.token)}`);
                      }}
                    >
                      Full Report
                    </button>
                    {isOnline && (
                      <button
                        type="button"
                        className="btn btn-secondary"
                        onClick={() => handleShare(item)}
                      >
                        Share
                      </button>
                    )}
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      </PullToRefresh>
    </>
  );
}
