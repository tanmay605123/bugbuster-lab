import { useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import {
  ArcElement,
  Chart as ChartJS,
  Filler,
  Legend,
  LineElement,
  PointElement,
  RadialLinearScale,
  Tooltip,
} from 'chart.js';
import { Doughnut, Radar } from 'react-chartjs-2';
import ScoreGauge from '../components/ScoreGauge.jsx';
import Tabs from '../components/Tabs.jsx';
import PageHead from '../components/PageHead.jsx';
import GitHubEnhancerPanel from '../components/GitHubEnhancerPanel.jsx';
import GitHubDeepFixPanel from '../components/GitHubDeepFixPanel.jsx';
import RoadmapTab from '../components/RoadmapTab.jsx';
import PortfolioModal from '../components/PortfolioModal.jsx';
import ExperienceModeToggle from '../components/ExperienceModeToggle.jsx';
import RecruitersEyeTab from '../components/recruiter/RecruitersEyeTab.jsx';
import SecurityTab from '../components/security/SecurityTab.jsx';
import { apiRequest } from '../utils/api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useScanExperience } from '../context/ScanExperienceContext.jsx';
import { copyTextNative, hapticTap, shareContentNative } from '../utils/native.js';
import { getCachedReportByToken, saveScanToHistory } from '../utils/secureStorage.js';
import {
  exportGitHubReportJson,
  exportGitHubReportMarkdown,
  exportGitHubReportPdf,
} from '../utils/githubExport.js';

ChartJS.register(RadialLinearScale, PointElement, LineElement, Filler, ArcElement, Tooltip, Legend);

const REPORT_TABS = [
  { id: 'overview', label: 'Overview' },
  { id: 'recruiter', label: "Recruiter's Eye" },
  { id: 'repos', label: 'Repositories' },
  { id: 'security', label: 'Security' },
  { id: 'roadmap', label: 'Roadmap' },
  { id: 'fixes', label: 'Fixes' },
];

const SEVERITY_ORDER = { Critical: 0, High: 1, Medium: 2, Low: 3 };
const LANG_COLORS = ['#4F46E5', '#14B8A6', '#F59E0B', '#EC4899', '#8B5CF6', '#06B6D4', '#84CC16', '#64748B'];

function buildAiPromptForCheck(check, username) {
  return `You are a senior developer mentor helping @${username} fix a GitHub Doctor audit finding.\n\nFinding: ${check.title}\nSeverity: ${check.severity} (${check.status})\nCategory: ${check.category}\nDetails: ${check.explanation}\nRecommended fix: ${check.howToFix}\n\nProvide the exact files, commands, or markdown content needed to resolve this cleanly.`;
}

function GitHubCheckCard({ check, username, onGoToTab }) {
  const [expanded, setExpanded] = useState(check.status === 'ERROR' && check.severity === 'Critical');
  const [copiedKey, setCopiedKey] = useState('');

  const statusClass =
    check.status === 'PASS'
      ? 'status-pass'
      : check.status === 'ERROR'
        ? 'status-fail'
        : 'status-warning';

  const copyWithState = async (key, text) => {
    hapticTap('light');
    await copyTextNative(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(''), 1800);
  };

  return (
    <article className="card card-interactive issue-card">
      <div className="issue-header">
        <div style={{ flex: 1 }}>
          <div className="issue-meta-row">
            <span className={`status-badge ${statusClass}`}>
              <span className="status-dot" aria-hidden="true" />
              {check.status}
            </span>
            <span className="pill-tag">Severity: {check.severity}</span>
            <span className="pill-tag" style={{ textTransform: 'capitalize' }}>
              {check.category}
            </span>
            {check.repo && <span className="pill-tag">Repo: {check.repo}</span>}
          </div>
          <h3 style={{ margin: '4px 0 6px', fontSize: '1.04rem', fontWeight: 700 }}>{check.title}</h3>
          <p style={{ margin: 0, color: 'var(--text-slate)', fontSize: '0.93rem' }}>{check.explanation}</p>
        </div>

        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', flexShrink: 0 }}>
          {check.fixAction && (
            <button
              type="button"
              className="btn btn-primary"
              style={{ minHeight: 40, padding: '6px 14px', fontSize: '0.85rem' }}
              onClick={() => onGoToTab('fixes')}
            >
              Fix now
            </button>
          )}
          <button
            type="button"
            className="btn btn-secondary"
            style={{ minHeight: 40, padding: '6px 14px', fontSize: '0.85rem' }}
            aria-expanded={expanded}
            onClick={() => setExpanded((p) => !p)}
          >
            {expanded ? 'Hide fix' : 'How to fix'}
          </button>
        </div>
      </div>

      {expanded && (
        <div className="issue-fix-box">
          <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 8 }}>
            <strong style={{ color: 'var(--accent)' }}>How to fix</strong>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              <button
                type="button"
                className="btn btn-secondary"
                style={{ minHeight: 34, padding: '4px 10px', fontSize: '0.8rem' }}
                onClick={() => copyWithState('fix', check.howToFix)}
              >
                {copiedKey === 'fix' ? 'Copied!' : 'Copy fix'}
              </button>
              <button
                type="button"
                className="btn btn-secondary"
                style={{ minHeight: 34, padding: '4px 10px', fontSize: '0.8rem' }}
                onClick={() => copyWithState('ai', buildAiPromptForCheck(check, username))}
              >
                {copiedKey === 'ai' ? 'AI Prompt Copied!' : 'Copy as AI prompt'}
              </button>
              {check.manualLink && (
                <a
                  href={check.manualLink}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn btn-secondary"
                  style={{ minHeight: 34, padding: '4px 10px', fontSize: '0.8rem' }}
                >
                  Open GitHub Settings ↗
                </a>
              )}
            </div>
          </div>
          <div style={{ whiteSpace: 'pre-wrap' }}>{check.howToFix}</div>
        </div>
      )}
    </article>
  );
}

export default function GitHubReportPage() {
  const { token = '' } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const { user, isOnline } = useAuth();
  const { experienceMode, setExperienceMode, setActiveReportContext } = useScanExperience();

  const [report, setReport] = useState(() => {
    if (location.state?.report) return location.state.report;
    try {
      const cached = sessionStorage.getItem(`bugbuster_gh_report_${token}`);
      if (cached) return JSON.parse(cached);
    } catch {
      // Ignore
    }
    return null;
  });

  const [loading, setLoading] = useState(!report);
  const [error, setError] = useState('');
  const [activeTab, setActiveTab] = useState('overview');
  const [statusMsg, setStatusMsg] = useState('');
  const [severityFilter, setSeverityFilter] = useState('All');
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [repoFilter, setRepoFilter] = useState('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [repoSort, setRepoSort] = useState({ key: 'score', dir: 'desc' });
  const [whiteLabelBrand, setWhiteLabelBrand] = useState('');
  const [portfolioRepo, setPortfolioRepo] = useState(null);
  const [badgeOptIn, setBadgeOptIn] = useState(false);

  useEffect(() => {
    if (!report?.username || report.isSample) return;
    apiRequest(`/api/badge/github/${encodeURIComponent(report.username)}/status`)
      .then((d) => setBadgeOptIn(Boolean(d.optIn)))
      .catch(() => {});
  }, [report?.username, report?.isSample]);

  useEffect(() => {
    if (report) {
      saveScanToHistory(report);
      setActiveReportContext(report);
      return;
    }
    let cancelled = false;
    (async () => {
      const localMatch = await getCachedReportByToken(token);
      if (localMatch && !cancelled) {
        setReport(localMatch);
        setLoading(false);
        return;
      }
      if (!isOnline) {
        if (!cancelled) {
          setError('You are offline and this report is not cached on this device.');
          setLoading(false);
        }
        return;
      }
      setLoading(true);
      const endpoint =
        token === 'sample' || token === 'sample-github-octocat'
          ? '/api/github/sample'
          : `/api/github/reports/${encodeURIComponent(token)}`;
      try {
        const data = await apiRequest(endpoint);
        if (!cancelled) {
          setReport(data);
          saveScanToHistory(data);
        }
      } catch (err) {
        if (!cancelled) setError(err.message || 'Could not load GitHub report.');
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [token, report, isOnline]);

  const filteredChecks = useMemo(() => {
    const list = report?.checks || [];
    const q = searchQuery.trim().toLowerCase();
    return [...list]
      .filter((c) => {
        if (severityFilter !== 'All' && c.severity !== severityFilter) return false;
        if (categoryFilter !== 'All' && c.category !== categoryFilter) return false;
        if (repoFilter !== 'All' && (c.repo || '') !== repoFilter) return false;
        if (q) {
          const hay = `${c.title} ${c.explanation} ${c.howToFix} ${c.repo || ''}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        const statusRank = { ERROR: 0, WARNING: 1, PASS: 2 };
        const sDiff = (statusRank[a.status] ?? 2) - (statusRank[b.status] ?? 2);
        if (sDiff !== 0) return sDiff;
        return (SEVERITY_ORDER[a.severity] ?? 3) - (SEVERITY_ORDER[b.severity] ?? 3);
      });
  }, [report, severityFilter, categoryFilter, repoFilter, searchQuery]);

  const sortedRepos = useMemo(() => {
    const list = [...(report?.repos || [])];
    const { key, dir } = repoSort;
    const mult = dir === 'asc' ? 1 : -1;
    return list.sort((a, b) => {
      if (key === 'pushedAt') {
        return (new Date(a.pushedAt).getTime() - new Date(b.pushedAt).getTime()) * mult;
      }
      return ((a[key] || 0) - (b[key] || 0)) * mult;
    });
  }, [report, repoSort]);

  const handleRoleUpdate = (nextRoles, nextSeniority) => {
    const cleanRoles = Array.isArray(nextRoles) && nextRoles.length ? nextRoles.slice(0, 2) : ['Full-stack'];
    const cleanSen = nextSeniority || report?.seniority || 'Junior';
    setReport((prev) => ({
      ...prev,
      targetRoles: cleanRoles,
      targetRole: cleanRoles[0],
      seniority: cleanSen,
    }));
    if (report?.shareToken && !report.isSample) {
      apiRequest(`/api/github/reports/${encodeURIComponent(report.shareToken)}/role`, {
        method: 'PATCH',
        body: { targetRoles: cleanRoles, seniority: cleanSen },
      }).catch(() => {});
    }
  };

  const handleToggleVisibility = async () => {
    if (!report?.shareToken) return;
    try {
      const res = await apiRequest(`/api/github/reports/${encodeURIComponent(report.shareToken)}/visibility`, {
        method: 'PATCH',
        body: { isPublic: !report.isPublic },
      });
      setReport((prev) => ({ ...prev, isPublic: res.isPublic }));
      setStatusMsg(`Report visibility set to ${res.isPublic ? 'Public' : 'Private'}.`);
    } catch (err) {
      setStatusMsg(err.message || 'Sign in as the report owner to change visibility.');
    }
  };

  const handleShare = async () => {
    hapticTap('light');
    const url = `${window.location.origin}/report/github/${report.shareToken}`;
    const res = await shareContentNative({
      title: `GitHub Doctor Report for @${report.username}`,
      text: `@${report.username} scored ${report.overallScore}/100 (Grade ${report.grade}) on BugBuster Lab.`,
      url,
    });
    if (res.copied || res.shared) {
      setStatusMsg('Share link copied to clipboard.');
    }
  };

  if (loading) {
    return (
      <div className="container section">
        <div className="card skeleton-card" style={{ padding: 28 }}>
          <div className="skeleton-line skeleton-line--lg" />
          <div className="skeleton-line skeleton-line--sm" />
        </div>
      </div>
    );
  }

  if (error || !report) {
    return (
      <div className="container section" style={{ maxWidth: 580, textAlign: 'center' }}>
        <div className="card" style={{ padding: 28 }}>
          <h1 style={{ margin: '0 0 8px' }}>GitHub report unavailable</h1>
          <p style={{ color: 'var(--text-slate)' }}>{error || 'Start a GitHub diagnosis to generate a report.'}</p>
          <div style={{ display: 'flex', justifyContent: 'center', gap: 10, flexWrap: 'wrap' }}>
            <Link to="/" className="btn btn-primary">
              Run GitHub Doctor
            </Link>
            <Link to="/results/github/sample-github-octocat" className="btn btn-secondary">
              View sample report
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const sub = report.subScores || {};
  const badgeUrl = `${window.location.origin}/badge/github/${encodeURIComponent(report.username)}.svg`;
  const badgeMarkdown = `[![Scored ${report.overallScore} on BugBuster Lab](${badgeUrl})](https://bugbuster-lab.vercel.app/report/github/${report.shareToken})`;
  const shareCardUrl = `${window.location.origin}/api/badge/github/${encodeURIComponent(report.username)}/card.svg`;

  const toggleBadgeOptIn = async () => {
    const next = !badgeOptIn;
    try {
      const res = await apiRequest(`/api/badge/github/${encodeURIComponent(report.username)}/opt-in`, {
        method: 'POST',
        body: { optIn: next },
      });
      setBadgeOptIn(Boolean(res.optIn));
      setStatusMsg(`Embeddable badge ${res.optIn ? 'enabled' : 'disabled'} for @${report.username}.`);
    } catch (err) {
      setStatusMsg(err.message || 'Sign in as this GitHub owner to toggle badge opt-in.');
    }
  };

  const radarData = {
    labels: ['Profile', 'Repositories', 'Documentation', 'Security', 'Activity', 'Brand'],
    datasets: [
      {
        label: `@${report.username}`,
        data: [
          sub.profile ?? 0,
          sub.repositories ?? 0,
          sub.documentation ?? 0,
          sub.security ?? 0,
          sub.activity ?? 0,
          sub.brand ?? 0,
        ],
        backgroundColor: 'rgba(79, 70, 229, 0.22)',
        borderColor: '#4F46E5',
        borderWidth: 2,
        pointBackgroundColor: '#4F46E5',
      },
    ],
  };

  const langLabels = (report.languageBreakdown || []).map((l) => l.language);
  const langCounts = (report.languageBreakdown || []).map((l) => l.count);
  const doughnutData = {
    labels: langLabels.length ? langLabels : ['No languages detected'],
    datasets: [
      {
        data: langCounts.length ? langCounts : [1],
        backgroundColor: LANG_COLORS,
        borderWidth: 0,
      },
    ],
  };

  const repoNamesForFilter = Array.from(
    new Set((report.checks || []).map((c) => c.repo).filter(Boolean))
  );

  const toggleRepoSort = (key) => {
    setRepoSort((prev) => ({
      key,
      dir: prev.key === key && prev.dir === 'desc' ? 'asc' : 'desc',
    }));
  };

  return (
    <div className="container section" style={{ paddingTop: 28 }}>
      <PageHead
        title={`@${report.username} (${report.overallScore}/100) — GitHub Doctor`}
        description={`GitHub Doctor report for @${report.username}: Grade ${report.grade}, ${report.developerLevel}.`}
        path={`/report/github/${report.shareToken}`}
        image={shareCardUrl}
        noindex
      />

      {/* Header Card */}
      <section className="glass-card report-header-card" style={{ padding: 24, marginBottom: 20 }}>
        <div className="report-header-left">
          <ScoreGauge score={report.overallScore} size={120} label="GitHub Score" />
          <img
            src={report.profile?.avatarUrl}
            alt={`${report.username} avatar`}
            width={64}
            height={64}
            style={{ borderRadius: 9999, border: '2px solid var(--border)' }}
          />
          <div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 6 }}>
              <span className="status-badge status-sample">
                <span className="status-dot" aria-hidden="true" />
                Grade {report.grade} · {report.developerLevel}
              </span>
              <span className="pill-tag">
                {report.scanLevel === 'deep' ? 'Deep Scan (OAuth)' : 'Quick Scan (Public)'}
              </span>
              {report.isSample && <span className="pill-tag">Sample Report</span>}
              {report.previousComparison && (
                <span
                  className={`status-badge ${
                    report.previousComparison.delta >= 0 ? 'status-pass' : 'status-warning'
                  }`}
                >
                  {report.previousComparison.delta >= 0 ? '+' : ''}
                  {report.previousComparison.delta} vs last scan
                </span>
              )}
            </div>
            <h1 style={{ margin: 0, fontSize: 'clamp(1.35rem, 3.5vw, 1.9rem)' }}>
              @{report.username}
            </h1>
            <p style={{ margin: '4px 0 0', color: 'var(--text-slate)', fontSize: '0.92rem' }}>
              {report.stats?.totalRepos ?? 0} repos · {report.stats?.totalStars ?? 0} stars ·{' '}
              {report.profile?.followers ?? 0} followers
            </p>
          </div>
        </div>

        <div className="header-actions no-print">
          <ExperienceModeToggle />
          <Link to={`/scan/github/${encodeURIComponent(report.username)}`} className="btn btn-secondary">
            Re-scan
          </Link>
          <button type="button" className="btn btn-secondary" onClick={handleShare}>
            Share
          </button>
          {user && !report.isSample && (
            <button type="button" className="btn btn-secondary" onClick={handleToggleVisibility}>
              {report.isPublic === false ? 'Make Public' : 'Make Private'}
            </button>
          )}
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => exportGitHubReportMarkdown(report)}
          >
            Markdown
          </button>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => exportGitHubReportJson(report)}
          >
            JSON
          </button>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => exportGitHubReportPdf(report, { whiteLabelBrand })}
          >
            Export PDF
          </button>
        </div>
      </section>

      {statusMsg && (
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
          {statusMsg}
        </p>
      )}

      {/* Plain-language Summary + Sub-score Cards */}
      <section className="card" style={{ padding: 20, marginBottom: 20, background: 'var(--accent-soft)' }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: 12, alignItems: 'center' }}>
          <div>
            <h2 style={{ margin: '0 0 6px', fontSize: '1.12rem', color: 'var(--accent)' }}>Diagnosis Summary</h2>
            <p style={{ margin: 0, fontWeight: 600 }}>{report.plainSummary}</p>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <input
              type="text"
              value={whiteLabelBrand}
              onChange={(e) => setWhiteLabelBrand(e.target.value)}
              placeholder="White-label PDF brand (optional)"
              aria-label="White-label PDF brand name"
              className="input-field"
              style={{ minHeight: 38, padding: '6px 10px', fontSize: '0.84rem', width: 220 }}
            />
          </div>
        </div>
      </section>

      <Tabs tabs={REPORT_TABS} activeTab={activeTab} onChange={setActiveTab} ariaLabel="GitHub report sections" />

      {activeTab === 'overview' && (
        <div style={{ display: 'grid', gap: 20 }}>
          {(report.secretFindings || []).some(
            (f) => f.status !== 'resolved' && f.status !== 'false_positive' && (f.severity === 'Critical' || f.severity === 'High')
          ) && (
            <section
              className="card"
              role="alert"
              style={{
                padding: 18,
                borderColor: 'rgba(185, 28, 28, 0.35)',
                background: 'var(--status-fail-bg)',
                display: 'flex',
                flexWrap: 'wrap',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: 12,
              }}
            >
              <div>
                <div style={{ fontWeight: 800, color: 'var(--status-fail)' }}>
                  We found{' '}
                  {
                    (report.secretFindings || []).filter(
                      (f) => f.status !== 'resolved' && f.status !== 'false_positive' && (f.severity === 'Critical' || f.severity === 'High')
                    ).length
                  }{' '}
                  possible exposed credential(s). Fix these first.
                </div>
                <div style={{ fontSize: '0.86rem', color: 'var(--text-primary)' }}>
                  Open the Security Rescue workflow to rotate affected keys safely.
                </div>
              </div>
              <button type="button" className="btn btn-primary" style={{ minHeight: 44 }} onClick={() => setActiveTab('security')}>
                Start rescue
              </button>
            </section>
          )}

          {/* Sub-scores + Radar Chart */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(290px, 1fr))', gap: 18 }}>
            <div className="card" style={{ padding: 20 }}>
              <h2 style={{ margin: '0 0 12px', fontSize: '1.12rem' }}>6-Pillar Radar</h2>
              <div style={{ maxWidth: 340, margin: '0 auto' }}>
                <Radar
                  data={radarData}
                  options={{
                    scales: { r: { min: 0, max: 100, ticks: { stepSize: 25, display: false } } },
                    plugins: { legend: { display: false } },
                  }}
                />
              </div>
            </div>

            <div className="card" style={{ padding: 20 }}>
              <h2 style={{ margin: '0 0 12px', fontSize: '1.12rem' }}>Sub-Score Breakdown</h2>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 10 }}>
                {[
                  ['Profile', sub.profile],
                  ['Repositories', sub.repositories],
                  ['Documentation', sub.documentation],
                  ['Security', sub.security],
                  ['Activity', sub.activity],
                  ['Brand', sub.brand],
                ].map(([label, val]) => (
                  <div key={label} style={{ padding: 12, borderRadius: 12, background: 'var(--bg-subtle)' }}>
                    <div style={{ fontSize: '0.82rem', color: 'var(--text-slate)' }}>{label}</div>
                    <div style={{ fontSize: '1.3rem', fontWeight: 700, color: 'var(--accent)' }}>{val ?? 0}/100</div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Top 5 Quick Wins */}
          {report.topQuickWins?.length > 0 && (
            <section className="card" style={{ padding: 20 }}>
              <h2 style={{ margin: '0 0 12px', fontSize: '1.15rem' }}>Top 5 Quick Wins (Highest Point Gain)</h2>
              <div className="issues-list">
                {report.topQuickWins.map((win, idx) => (
                  <div
                    key={win.id}
                    style={{
                      display: 'flex',
                      flexWrap: 'wrap',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 10,
                      padding: 12,
                      borderRadius: 12,
                      background: 'var(--bg-subtle)',
                    }}
                  >
                    <div style={{ flex: 1, minWidth: 220 }}>
                      <strong>
                        {idx + 1}. {win.title}
                      </strong>
                      <div style={{ fontSize: '0.86rem', color: 'var(--text-slate)', marginTop: 2 }}>
                        {win.howToFix}
                      </div>
                    </div>
                    <span className="status-badge status-pass">+{win.estimatedPoints} pts · {win.effort} effort</span>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Contribution Heatmap + Language Donut */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(290px, 1fr))', gap: 18 }}>
            <section className="card" style={{ padding: 20 }}>
              <h2 style={{ margin: '0 0 6px', fontSize: '1.12rem' }}>90-Day Contribution Heatmap</h2>
              <p style={{ margin: '0 0 14px', fontSize: '0.85rem', color: 'var(--text-slate)' }}>
                {report.heatmap?.totalLast90Days ?? 0} contributions across {report.heatmap?.activeDaysLast90 ?? 0} active days · Longest streak: {report.heatmap?.longestStreakDays ?? 0}d
              </p>
              <div className="heatmap-grid" role="img" aria-label="90-day contribution heatmap">
                {(report.heatmap?.cells || []).map((cell) => (
                  <div
                    key={cell.date}
                    className="heatmap-cell"
                    data-level={cell.level}
                    title={`${cell.date}: ${cell.count} contribution(s)`}
                  />
                ))}
              </div>
            </section>

            <section className="card" style={{ padding: 20 }}>
              <h2 style={{ margin: '0 0 12px', fontSize: '1.12rem' }}>Language Mix</h2>
              <div style={{ maxWidth: 250, margin: '0 auto' }}>
                <Doughnut
                  data={doughnutData}
                  options={{ plugins: { legend: { position: 'bottom' } } }}
                />
              </div>
            </section>
          </div>

          {/* Pin Recommendations + Cleanup Candidates + Embeddable Badge */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(290px, 1fr))', gap: 18 }}>
            <section className="card" style={{ padding: 20 }}>
              <h2 style={{ margin: '0 0 10px', fontSize: '1.12rem' }}>Pin These 6 Repositories</h2>
              {(report.recommendedPins || []).length === 0 ? (
                <p className="muted">No public original repositories found to recommend.</p>
              ) : (
                <div style={{ display: 'grid', gap: 8 }}>
                  {report.recommendedPins.map((p) => (
                    <div key={p.name} style={{ padding: 10, borderRadius: 10, background: 'var(--bg-subtle)' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                        <a href={p.htmlUrl} target="_blank" rel="noopener noreferrer" style={{ fontWeight: 700, color: 'var(--accent)' }}>
                          {p.name}
                        </a>
                        <span className="pill-tag">{p.language} · ★ {p.stars}</span>
                      </div>
                      <div style={{ fontSize: '0.82rem', color: 'var(--text-slate)', marginTop: 2 }}>{p.reason}</div>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section className="card" style={{ padding: 20 }}>
              <h2 style={{ margin: '0 0 10px', fontSize: '1.12rem' }}>Embeddable README Score Badge</h2>
              <p style={{ fontSize: '0.86rem', color: 'var(--text-slate)', marginTop: 0 }}>
                Opt in to publish your live 24-hour cached SVG score badge (<code>/badge/github/{report.username}.svg</code>):
              </p>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 10 }}>
                {!report.isSample && (
                  <button type="button" className={badgeOptIn ? 'btn btn-primary' : 'btn btn-secondary'} style={{ minHeight: 44 }} onClick={toggleBadgeOptIn}>
                    {badgeOptIn ? 'Public Badge Enabled ✓' : 'Enable Public Badge'}
                  </button>
                )}
                <Link to="/leaderboard" className="btn btn-secondary" style={{ minHeight: 44 }}>
                  Opt-in Leaderboards →
                </Link>
              </div>
              <pre className="code-block" style={{ marginBottom: 10 }}>{badgeMarkdown}</pre>
              <button
                type="button"
                className="btn btn-secondary"
                style={{ minHeight: 44 }}
                onClick={async () => {
                  await copyTextNative(badgeMarkdown);
                  setStatusMsg('README badge markdown copied.');
                }}
              >
                Copy badge markdown
              </button>

              {report.cleanupCandidates?.length > 0 && (
                <div style={{ marginTop: 18, paddingTop: 14, borderTop: '1px solid var(--border)' }}>
                  <h3 style={{ margin: '0 0 8px', fontSize: '1rem' }}>Repos to Archive / Rename</h3>
                  {report.cleanupCandidates.slice(0, 5).map((c) => (
                    <div key={c.name} style={{ fontSize: '0.85rem', marginBottom: 6 }}>
                      <strong>{c.name}</strong> — {c.reason} ({c.action})
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>

          {/* Full Audit Checklist in Overview */}
          <section className="card" style={{ padding: 20 }}>
            <h2 style={{ margin: '0 0 12px', fontSize: '1.15rem' }}>All Audit Findings</h2>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: 10, marginBottom: 14 }}>
              <input
                type="search"
                className="input-field"
                placeholder="Search checks or fixes…"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                aria-label="Search audit checks"
              />
              <select
                className="input-field"
                value={severityFilter}
                onChange={(e) => setSeverityFilter(e.target.value)}
                aria-label="Filter by severity"
              >
                <option value="All">All severities</option>
                <option value="Critical">Critical</option>
                <option value="High">High</option>
                <option value="Medium">Medium</option>
                <option value="Low">Low</option>
              </select>
              <select
                className="input-field"
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                aria-label="Filter by category"
              >
                <option value="All">All categories</option>
                <option value="profile">Profile</option>
                <option value="repositories">Repositories</option>
                <option value="documentation">Documentation</option>
                <option value="security">Security</option>
                <option value="activity">Activity</option>
                <option value="brand">Professional Brand</option>
              </select>
              <select
                className="input-field"
                value={repoFilter}
                onChange={(e) => setRepoFilter(e.target.value)}
                aria-label="Filter by repository"
              >
                <option value="All">All repositories</option>
                {repoNamesForFilter.map((rn) => (
                  <option key={rn} value={rn}>
                    {rn}
                  </option>
                ))}
              </select>
            </div>

            <div className="issues-list">
              {filteredChecks.length === 0 ? (
                <div style={{ padding: 18, color: 'var(--text-slate)' }}>
                  No findings match your active filters.
                </div>
              ) : (
                filteredChecks.map((check) => (
                  <GitHubCheckCard
                    key={`${check.id}-${check.repo || 'all'}`}
                    check={check}
                    username={report.username}
                    onGoToTab={setActiveTab}
                  />
                ))
              )}
            </div>
          </section>
        </div>
      )}

      {activeTab === 'recruiter' && (
        <RecruitersEyeTab
          report={report}
          onRoleUpdate={handleRoleUpdate}
          onRescan={() => navigate(`/scan/github/${encodeURIComponent(report.username)}`)}
          onOpenFixes={() => setActiveTab('fixes')}
          onOpenSecurity={() => setActiveTab('security')}
        />
      )}

      {activeTab === 'repos' && (
        <section className="card" style={{ padding: 20, overflowX: 'auto' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14, flexWrap: 'wrap', gap: 8 }}>
            <h2 style={{ margin: 0, fontSize: '1.15rem' }}>Audited Repositories ({sortedRepos.length})</h2>
            <span className="pill-tag">Click headers to sort</span>
          </div>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.9rem' }}>
            <thead>
              <tr style={{ borderBottom: '2px solid var(--border)', textAlign: 'left' }}>
                <th style={{ padding: '10px 8px' }}>Repository</th>
                <th style={{ padding: '10px 8px' }}>
                  <button type="button" className="btn-ghost" onClick={() => toggleRepoSort('score')} style={{ fontWeight: 700, border: 0, cursor: 'pointer' }}>
                    Score {repoSort.key === 'score' ? (repoSort.dir === 'desc' ? '↓' : '↑') : ''}
                  </button>
                </th>
                <th style={{ padding: '10px 8px' }}>
                  <button type="button" className="btn-ghost" onClick={() => toggleRepoSort('readmeScore')} style={{ fontWeight: 700, border: 0, cursor: 'pointer' }}>
                    README {repoSort.key === 'readmeScore' ? (repoSort.dir === 'desc' ? '↓' : '↑') : ''}
                  </button>
                </th>
                <th style={{ padding: '10px 8px' }}>
                  <button type="button" className="btn-ghost" onClick={() => toggleRepoSort('stars')} style={{ fontWeight: 700, border: 0, cursor: 'pointer' }}>
                    Stars {repoSort.key === 'stars' ? (repoSort.dir === 'desc' ? '↓' : '↑') : ''}
                  </button>
                </th>
                <th style={{ padding: '10px 8px' }}>License</th>
                <th style={{ padding: '10px 8px' }}>
                  <button type="button" className="btn-ghost" onClick={() => toggleRepoSort('pushedAt')} style={{ fontWeight: 700, border: 0, cursor: 'pointer' }}>
                    Last Commit {repoSort.key === 'pushedAt' ? (repoSort.dir === 'desc' ? '↓' : '↑') : ''}
                  </button>
                </th>
                <th style={{ padding: '10px 8px' }}>Flags</th>
                <th style={{ padding: '10px 8px' }}>Portfolio</th>
              </tr>
            </thead>
            <tbody>
              {sortedRepos.map((repo) => (
                <tr key={repo.name} style={{ borderBottom: '1px solid var(--border)' }}>
                  <td style={{ padding: '10px 8px' }}>
                    <a href={repo.htmlUrl} target="_blank" rel="noopener noreferrer" style={{ fontWeight: 700, color: 'var(--accent)' }}>
                      {repo.name}
                    </a>
                    <div style={{ fontSize: '0.78rem', color: 'var(--text-slate)' }}>
                      {repo.language} {repo.private ? '· Private' : ''}
                    </div>
                  </td>
                  <td style={{ padding: '10px 8px', fontWeight: 700 }}>{repo.score}/100</td>
                  <td style={{ padding: '10px 8px' }}>{repo.readmeScore}/100</td>
                  <td style={{ padding: '10px 8px' }}>★ {repo.stars}</td>
                  <td style={{ padding: '10px 8px' }}>{repo.license || 'Missing'}</td>
                  <td style={{ padding: '10px 8px', fontSize: '0.82rem' }}>
                    {repo.pushedAt ? new Date(repo.pushedAt).toLocaleDateString() : 'N/A'}
                  </td>
                  <td style={{ padding: '10px 8px', fontSize: '0.82rem', color: 'var(--text-slate)' }}>
                    {repo.issuesSummary?.length ? repo.issuesSummary.join(' · ') : 'Healthy'}
                  </td>
                  <td style={{ padding: '10px 8px' }}>
                    <button
                      type="button"
                      className="btn btn-secondary"
                      style={{ minHeight: 40, padding: '6px 10px', fontSize: '0.8rem', whiteSpace: 'nowrap' }}
                      onClick={() => setPortfolioRepo(repo)}
                    >
                      Turn into portfolio piece
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}

      {activeTab === 'security' && (
        <SecurityTab
          report={report}
          CheckCardComponent={GitHubCheckCard}
          onGoToTab={setActiveTab}
        />
      )}

      {activeTab === 'roadmap' && <RoadmapTab report={report} onRoleUpdate={handleRoleUpdate} />}

      {activeTab === 'fixes' && <GitHubDeepFixPanel report={report} onRoleUpdate={handleRoleUpdate} />}

      {portfolioRepo && (
        <PortfolioModal
          repo={portfolioRepo}
          username={report.username}
          onClose={() => setPortfolioRepo(null)}
          onAddToReadmeViaPr={() => {
            setPortfolioRepo(null);
            setActiveTab('fixes');
          }}
        />
      )}
    </div>
  );
}
