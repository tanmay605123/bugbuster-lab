import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import PageHead from '../components/PageHead.jsx';
import { apiRequest } from '../utils/api.js';
import { validateGitHubInput } from '../utils/githubUsername.js';
import { useAuth } from '../context/AuthContext.jsx';
import { hapticError, hapticSuccess, hapticTap } from '../utils/native.js';
import { saveScanToHistory } from '../utils/secureStorage.js';
import { SENIORITY_LEVELS, TARGET_ROLES } from '../utils/targetRoles.js';

const GITHUB_SCAN_STEPS = [
  'Fetching profile',
  'Reading repositories',
  'Checking READMEs',
  'Scanning for secrets',
  'Reviewing activity',
  'Calculating score',
];

export default function GitHubScanPage() {
  const { username: rawUsername = '' } = useParams();
  const decodedUsername = decodeURIComponent(rawUsername);
  const navigate = useNavigate();
  const { setQuota, isOnline } = useAuth();

  const [phase, setPhase] = useState('lookup'); // lookup | preview | scanning | error
  const [profile, setProfile] = useState(null);
  const [oauthConnected, setOauthConnected] = useState(false);
  const [oauthLogin, setOauthLogin] = useState(null);
  const [scanLevel, setScanLevel] = useState('quick');
  const [targetRoles, setTargetRoles] = useState(['Full-stack']);
  const [seniority, setSeniority] = useState('Junior');

  const toggleRoleChip = (role) => {
    hapticTap('light');
    setTargetRoles((prev) => {
      if (prev.includes(role)) {
        return prev.length > 1 ? prev.filter((r) => r !== role) : prev;
      }
      if (prev.length >= 2) {
        return [prev[1], role];
      }
      return [...prev, role];
    });
  };

  const [error, setError] = useState('');
  const [errorMeta, setErrorMeta] = useState({ code: '', suggestions: [], retryAfterSeconds: null });
  const [currentStep, setCurrentStep] = useState(0);
  const [progress, setProgress] = useState(10);

  useEffect(() => {
    if (!isOnline) {
      setPhase('error');
      setError('You are offline. Connect to the internet to run a live GitHub Doctor audit.');
      return undefined;
    }

    const check = validateGitHubInput(decodedUsername);
    if (!check.valid) {
      setPhase('error');
      setError(check.error);
      return undefined;
    }

    let cancelled = false;
    setPhase('lookup');
    setError('');
    setErrorMeta({ code: '', suggestions: [], retryAfterSeconds: null });

    apiRequest(`/api/github/lookup/${encodeURIComponent(check.username)}`)
      .then((res) => {
        if (cancelled) return;
        setProfile(res.profile);
        setOauthConnected(Boolean(res.oauthConnected));
        setOauthLogin(res.oauthLogin || null);
        setPhase('preview');
      })
      .catch((err) => {
        if (cancelled) return;
        setPhase('error');
        setError(err.message || 'Could not look up GitHub profile.');
        setErrorMeta({
          code: err.code || err.payload?.code || '',
          suggestions: err.payload?.suggestions || [],
          retryAfterSeconds: err.payload?.retryAfterSeconds || null,
        });
      });

    return () => {
      cancelled = true;
    };
  }, [decodedUsername, isOnline]);

  const startDiagnosis = async () => {
    if (!profile) return;
    hapticTap('medium');
    setPhase('scanning');
    setCurrentStep(0);
    setProgress(12);

    const stepTargets = [
      { step: 0, progress: 18, delay: 0 },
      { step: 1, progress: 36, delay: 320 },
      { step: 2, progress: 54, delay: 680 },
      { step: 3, progress: 72, delay: 1050 },
      { step: 4, progress: 88, delay: 1450 },
      { step: 5, progress: 96, delay: 1850 },
    ];

    const timers = stepTargets.map((t) =>
      setTimeout(() => {
        setCurrentStep(t.step);
        setProgress(t.progress);
      }, t.delay)
    );

    try {
      const [report] = await Promise.all([
        apiRequest('/api/github/scan', {
          method: 'POST',
          timeoutMs: 30000,
          body: {
            username: profile.login,
            scanLevel,
            targetRole: targetRoles[0] || 'Full-stack',
            targetRoles,
            seniority,
          },
        }),
        new Promise((r) => setTimeout(r, 1950)),
      ]);

      timers.forEach((t) => clearTimeout(t));
      if (report.quota) setQuota(report.quota);
      saveScanToHistory(report);
      hapticSuccess();
      setCurrentStep(6);
      setProgress(100);
      try {
        sessionStorage.setItem(`bugbuster_gh_report_${report.shareToken}`, JSON.stringify(report));
      } catch {
        // Ignore storage quota
      }
      setTimeout(() => {
        navigate(`/results/github/${report.shareToken}`, { state: { report }, replace: true });
      }, 220);
    } catch (err) {
      timers.forEach((t) => clearTimeout(t));
      if (err.quota) setQuota(err.quota);
      hapticError();
      setPhase('error');
      setError(err.message || 'Could not complete GitHub diagnosis.');
      setErrorMeta({
        code: err.code || err.payload?.code || '',
        suggestions: err.payload?.suggestions || [],
        retryAfterSeconds: err.payload?.retryAfterSeconds || null,
      });
    }
  };

  if (phase === 'lookup') {
    return (
      <div className="container section" style={{ maxWidth: 640 }}>
        <PageHead
          title={`Looking up @${decodedUsername} — GitHub Doctor`}
          description="Fetching GitHub profile preview."
          path={`/scan/github/${encodeURIComponent(decodedUsername)}`}
          noindex
        />
        <div className="card skeleton-card" style={{ padding: 28 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
            <div style={{ width: 68, height: 68, borderRadius: 9999, background: 'var(--bg-subtle)' }} />
            <div style={{ flex: 1 }}>
              <div className="skeleton-line skeleton-line--lg" style={{ marginBottom: 8 }} />
              <div className="skeleton-line skeleton-line--sm" />
            </div>
          </div>
          <p className="muted" style={{ marginTop: 18, marginBottom: 0 }}>
            Looking up @{decodedUsername} on GitHub…
          </p>
        </div>
      </div>
    );
  }

  if (phase === 'error') {
    const isNotFound = errorMeta.code === 'NOT_FOUND';
    const isRateLimit = errorMeta.code === 'RATE_LIMITED' || errorMeta.code === 'QUOTA_EXCEEDED';

    return (
      <div className="container section" style={{ maxWidth: 600, textAlign: 'center' }}>
        <div className="card" style={{ padding: 28 }}>
          <span className={`status-badge ${isRateLimit ? 'status-warning' : 'status-fail'}`} style={{ marginBottom: 12 }}>
            <span className="status-dot" aria-hidden="true" />
            {isNotFound ? 'Account not found' : isRateLimit ? 'Rate limit reached' : 'Lookup unavailable'}
          </span>
          <h1 style={{ margin: '0 0 8px', fontSize: '1.45rem' }}>
            {isNotFound ? `We couldn't find @${decodedUsername}` : 'GitHub lookup paused'}
          </h1>
          <p style={{ margin: '0 0 18px', color: 'var(--text-slate)' }}>{error}</p>

          {errorMeta.retryAfterSeconds && (
            <p className="pill-tag" style={{ marginBottom: 16 }}>
              Retry in ~{Math.ceil(errorMeta.retryAfterSeconds / 60)} min
            </p>
          )}

          {errorMeta.suggestions?.length > 0 && (
            <div style={{ marginBottom: 18 }}>
              <div style={{ fontSize: '0.86rem', color: 'var(--text-slate)', marginBottom: 8 }}>
                Did you mean one of these profiles?
              </div>
              <div style={{ display: 'flex', justifyContent: 'center', flexWrap: 'wrap', gap: 8 }}>
                {errorMeta.suggestions.map((s) => (
                  <button
                    key={s}
                    type="button"
                    className="try-chip"
                    onClick={() => navigate(`/scan/github/${encodeURIComponent(s)}`)}
                  >
                    @{s}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div style={{ display: 'flex', justifyContent: 'center', flexWrap: 'wrap', gap: 10 }}>
            <Link to="/" className="btn btn-primary">
              Back to scanner
            </Link>
            <Link to="/results/github/sample-github-octocat" className="btn btn-secondary">
              View sample GitHub report
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (phase === 'preview' && profile) {
    const joinedYear = profile.createdAt ? new Date(profile.createdAt).toLocaleDateString(undefined, { year: 'numeric', month: 'short' }) : 'N/A';

    return (
      <div className="container section" style={{ maxWidth: 740 }}>
        <PageHead
          title={`Confirm @${profile.login} — GitHub Doctor`}
          description={`Confirm GitHub profile preview for @${profile.login} before starting audit.`}
          path={`/scan/github/${encodeURIComponent(profile.login)}`}
          noindex
        />

        <div className="glass-card" style={{ padding: 28 }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 10, marginBottom: 16 }}>
            <span className="status-badge status-sample">
              <span className="status-dot" aria-hidden="true" />
              Is this you? Confirm profile before scanning
            </span>
            <a
              href={profile.htmlUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="pill-tag"
              style={{ color: 'var(--accent)' }}
            >
              github.com/{profile.login} ↗
            </a>
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 20, alignItems: 'center', marginBottom: 20 }}>
            <img
              src={profile.avatarUrl}
              alt={`${profile.login} avatar`}
              width={88}
              height={88}
              style={{ borderRadius: 9999, border: '2px solid var(--accent)', flexShrink: 0 }}
            />
            <div style={{ flex: 1, minWidth: 220 }}>
              <h1 style={{ margin: '0 0 2px', fontSize: '1.55rem' }}>
                {profile.name || profile.login}
              </h1>
              <div style={{ color: 'var(--accent)', fontWeight: 600, marginBottom: 6 }}>@{profile.login}</div>
              <p style={{ margin: 0, color: 'var(--text-slate)', fontSize: '0.94rem' }}>
                {profile.bio || 'No bio set on GitHub profile yet.'}
              </p>
            </div>
          </div>

          <div className="grid-4-stack" style={{ marginBottom: 22 }}>
            <div style={{ padding: 12, borderRadius: 12, background: 'var(--bg-subtle)' }}>
              <div style={{ fontSize: '0.78rem', color: 'var(--text-slate)' }}>Public Repos</div>
              <div style={{ fontWeight: 700, fontSize: '1.15rem' }}>{profile.publicRepos}</div>
            </div>
            <div style={{ padding: 12, borderRadius: 12, background: 'var(--bg-subtle)' }}>
              <div style={{ fontSize: '0.78rem', color: 'var(--text-slate)' }}>Followers / Following</div>
              <div style={{ fontWeight: 700, fontSize: '1.15rem' }}>
                {profile.followers} / {profile.following}
              </div>
            </div>
            <div style={{ padding: 12, borderRadius: 12, background: 'var(--bg-subtle)' }}>
              <div style={{ fontSize: '0.78rem', color: 'var(--text-slate)' }}>Location</div>
              <div style={{ fontWeight: 700, fontSize: '0.96rem', marginTop: 2 }}>{profile.location || 'Not set'}</div>
            </div>
            <div style={{ padding: 12, borderRadius: 12, background: 'var(--bg-subtle)' }}>
              <div style={{ fontSize: '0.78rem', color: 'var(--text-slate)' }}>Joined GitHub</div>
              <div style={{ fontWeight: 700, fontSize: '0.96rem', marginTop: 2 }}>{joinedYear}</div>
            </div>
          </div>

          {/* Target Role (max 2) + Seniority + Scan Depth */}
          <div style={{ display: 'grid', gap: 16, marginBottom: 22 }}>
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8, gap: 8, flexWrap: 'wrap' }}>
                <span className="field-label" style={{ margin: 0 }}>
                  What are you aiming for? (Select up to 2 roles)
                </span>
                <span className="pill-tag">{targetRoles.length}/2 selected</span>
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }} role="group" aria-label="Target career roles">
                {TARGET_ROLES.map((role) => {
                  const selected = targetRoles.includes(role);
                  return (
                    <button
                      key={role}
                      type="button"
                      aria-pressed={selected}
                      className={selected ? 'btn btn-primary' : 'btn btn-secondary'}
                      style={{ minHeight: 40, padding: '6px 14px', fontSize: '0.85rem', borderRadius: 9999 }}
                      onClick={() => toggleRoleChip(role)}
                    >
                      {selected ? `✓ ${role}` : role}
                    </button>
                  );
                })}
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(230px, 1fr))', gap: 14 }}>
              <div>
                <span className="field-label">Experience level</span>
                <div className="segmented-control" style={{ gridTemplateColumns: 'repeat(3, minmax(0, 1fr))' }}>
                  {SENIORITY_LEVELS.map((lvl) => (
                    <button
                      key={lvl}
                      type="button"
                      className={`segmented-control__btn${seniority === lvl ? ' is-active' : ''}`}
                      onClick={() => {
                        hapticTap('light');
                        setSeniority(lvl);
                      }}
                    >
                      {lvl}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <span className="field-label">Scan depth</span>
                <div className="segmented-control" style={{ gridTemplateColumns: 'repeat(2, minmax(0, 1fr))' }}>
                  <button
                    type="button"
                    className={`segmented-control__btn${scanLevel === 'quick' ? ' is-active' : ''}`}
                    onClick={() => setScanLevel('quick')}
                  >
                    Quick Scan (Public)
                  </button>
                  <button
                    type="button"
                    className={`segmented-control__btn${scanLevel === 'deep' ? ' is-active' : ''}`}
                    onClick={() => {
                      if (!oauthConnected) {
                        navigate(`/github/connect?next=${encodeURIComponent(`/scan/github/${profile.login}`)}`);
                        return;
                      }
                      setScanLevel('deep');
                    }}
                  >
                    {oauthConnected ? `Deep Scan (@${oauthLogin})` : 'Deep Scan (OAuth)'}
                  </button>
                </div>
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, justifyContent: 'flex-end' }}>
            <Link to="/" className="btn btn-secondary">
              Change username
            </Link>
            <button type="button" className="btn btn-primary" onClick={startDiagnosis}>
              Confirm &amp; run {scanLevel === 'deep' ? 'Deep Scan' : 'Quick Scan'}
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Animated scanning screen with the 6 live steps
  return (
    <div className="container">
      <PageHead
        title={`Diagnosing @${decodedUsername} — GitHub Doctor`}
        description={`Running GitHub Doctor audit for @${decodedUsername}.`}
        path={`/scan/github/${encodeURIComponent(decodedUsername)}`}
        noindex
      />
      <div className="scan-stage">
        <div className="pulse-rings" aria-hidden="true">
          <div className="pulse-ring" />
          <div className="pulse-ring" />
          <div className="pulse-ring" />
        </div>

        <section className="card scan-card" aria-live="polite" aria-label={`Diagnosing ${decodedUsername}`}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
            <span className="status-badge status-sample">
              <span className="status-dot" aria-hidden="true" />
              GitHub Doctor · {scanLevel === 'deep' ? 'Deep Scan' : 'Quick Scan'}
            </span>
            <span style={{ fontWeight: 700, fontSize: '0.95rem', color: 'var(--accent)' }}>{progress}%</span>
          </div>

          <h1 style={{ margin: '14px 0 6px', fontSize: '1.5rem', fontWeight: 700, wordBreak: 'break-word' }}>
            Diagnosing @{profile?.login || decodedUsername}
          </h1>
          <p style={{ margin: 0, color: 'var(--text-slate)', fontSize: '0.94rem' }}>
            Inspecting profile metadata, repositories, README quality, secret patterns, OSV CVEs, and activity…
          </p>

          <div
            className="category-bar-track"
            style={{ marginTop: 18, height: 10 }}
            role="progressbar"
            aria-valuenow={progress}
            aria-valuemin={0}
            aria-valuemax={100}
          >
            <div
              style={{
                width: `${progress}%`,
                height: '100%',
                background: 'var(--accent)',
                borderRadius: 9999,
                transition: 'width 0.35s ease',
              }}
            />
          </div>

          <ol className="scan-step-list">
            {GITHUB_SCAN_STEPS.map((label, idx) => {
              const isDone = idx < currentStep;
              const isActive = idx === currentStep;
              return (
                <li
                  key={label}
                  className={`scan-step-item ${isDone ? 'done' : ''} ${isActive ? 'active' : ''}`}
                >
                  <span
                    aria-hidden="true"
                    style={{
                      width: 24,
                      height: 24,
                      borderRadius: 9999,
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontSize: '0.78rem',
                      fontWeight: 700,
                      flexShrink: 0,
                      background: isDone
                        ? 'var(--status-pass-bg)'
                        : isActive
                          ? 'var(--accent)'
                          : 'var(--bg-card)',
                      color: isDone
                        ? 'var(--status-pass)'
                        : isActive
                          ? '#FFFFFF'
                          : 'var(--text-slate)',
                      border: isDone || isActive ? 'none' : '1px solid var(--border)',
                    }}
                  >
                    {isDone ? '✓' : idx + 1}
                  </span>
                  <span>{label}</span>
                  {isActive && (
                    <span style={{ marginLeft: 'auto', fontSize: '0.78rem', color: 'var(--accent)' }}>
                      Running…
                    </span>
                  )}
                </li>
              );
            })}
          </ol>
        </section>
      </div>
    </div>
  );
}
