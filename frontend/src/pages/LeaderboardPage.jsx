import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import PageHead from '../components/PageHead.jsx';
import { apiRequest } from '../utils/api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { SENIORITY_LEVELS, TARGET_ROLES } from '../utils/targetRoles.js';

export default function LeaderboardPage() {
  const { user } = useAuth();
  const [entries, setEntries] = useState([]);
  const [myEntry, setMyEntry] = useState(null);
  const [sort, setSort] = useState('improved'); // improved | score
  const [roleFilter, setRoleFilter] = useState('All');
  const [cityFilter, setCityFilter] = useState('');
  const [collegeFilter, setCollegeFilter] = useState('');
  const [displayName, setDisplayName] = useState(user?.name || '');
  const [college, setCollege] = useState('');
  const [city, setCity] = useState('');
  const [role, setRole] = useState('Full-stack');
  const [seniority, setSeniority] = useState('Junior');
  const [confirmOwner, setConfirmOwner] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');
  const [error, setError] = useState('');

  const loadLeaderboard = () => {
    const params = new URLSearchParams({ sort });
    if (roleFilter !== 'All') params.set('role', roleFilter);
    if (cityFilter.trim()) params.set('city', cityFilter.trim());
    if (collegeFilter.trim()) params.set('college', collegeFilter.trim());
    apiRequest(`/api/leaderboards?${params.toString()}`)
      .then((res) => {
        setEntries(res.entries || []);
        setMyEntry(res.myEntry || null);
      })
      .catch(() => {});
  };

  useEffect(() => {
    loadLeaderboard();
  }, [sort, roleFilter, cityFilter, collegeFilter]);

  const handleJoin = async (e) => {
    e.preventDefault();
    setError('');
    setStatusMsg('');
    try {
      const res = await apiRequest('/api/leaderboards/opt-in', {
        method: 'POST',
        body: { displayName, college, city, role, seniority, confirmOwner },
      });
      setStatusMsg(`Joined leaderboard as ${res.displayName} (@${res.username}).`);
      loadLeaderboard();
    } catch (err) {
      setError(err.message || 'Connect GitHub OAuth first to join the opt-in leaderboard.');
    }
  };

  const handleRemoveMe = async () => {
    setError('');
    setStatusMsg('');
    try {
      await apiRequest('/api/leaderboards/me', { method: 'DELETE' });
      setMyEntry(null);
      setStatusMsg('Removed your entry from the leaderboard immediately.');
      loadLeaderboard();
    } catch (err) {
      setError(err.message || 'Could not remove entry.');
    }
  };

  return (
    <div className="container section" style={{ maxWidth: 1080 }}>
      <PageHead
        title="Opt-In GitHub Leaderboards — BugBuster Lab"
        description="Celebrating Most Improved builders and Top GitHub Doctor scores — strictly opt-in with GitHub ownership verification."
        path="/leaderboard"
      />

      <header style={{ marginBottom: 22 }}>
        <span className="status-badge status-sample" style={{ marginBottom: 8 }}>
          Strictly Opt-In · Verified Ownership
        </span>
        <h1 style={{ margin: '0 0 6px', fontSize: '1.9rem' }}>GitHub Builder Leaderboards</h1>
        <p style={{ margin: 0, color: 'var(--text-slate)' }}>
          Celebrating growth and consistency. Nobody is ever listed from someone else&apos;s scan — join only with verified GitHub OAuth, and leave anytime in one click.
        </p>
      </header>

      {/* Filters & Sort */}
      <section className="card" style={{ padding: 18, marginBottom: 18 }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
          <div className="segmented-control" style={{ maxWidth: 380 }}>
            <button
              type="button"
              className={`segmented-control__btn${sort === 'improved' ? ' is-active' : ''}`}
              onClick={() => setSort('improved')}
            >
              Most Improved This Month
            </button>
            <button
              type="button"
              className={`segmented-control__btn${sort === 'score' ? ' is-active' : ''}`}
              onClick={() => setSort('score')}
            >
              Top Scores
            </button>
          </div>
          {myEntry && (
            <button type="button" className="btn btn-secondary" style={{ minHeight: 44 }} onClick={handleRemoveMe}>
              Remove me from leaderboard
            </button>
          )}
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 10 }}>
          <select className="input-field" value={roleFilter} onChange={(e) => setRoleFilter(e.target.value)} aria-label="Filter by role">
            <option value="All">All roles</option>
            {TARGET_ROLES.map((r) => (
              <option key={r} value={r}>
                {r}
              </option>
            ))}
          </select>
          <input
            type="search"
            className="input-field"
            placeholder="Filter by city…"
            value={cityFilter}
            onChange={(e) => setCityFilter(e.target.value)}
            aria-label="Filter by city"
          />
          <input
            type="search"
            className="input-field"
            placeholder="Filter by college / org…"
            value={collegeFilter}
            onChange={(e) => setCollegeFilter(e.target.value)}
            aria-label="Filter by college"
          />
        </div>
      </section>

      {/* Leaderboard Table */}
      <section className="card" style={{ padding: 20, marginBottom: 22, overflowX: 'auto' }}>
        {entries.length === 0 ? (
          <p className="muted" style={{ margin: 0 }}>
            No opt-in builders match these filters yet. Be the first to join below!
          </p>
        ) : (
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.9rem' }}>
            <thead>
              <tr style={{ borderBottom: '2px solid var(--border)', textAlign: 'left' }}>
                <th style={{ padding: '10px 8px' }}>#</th>
                <th style={{ padding: '10px 8px' }}>Builder</th>
                <th style={{ padding: '10px 8px' }}>Role</th>
                <th style={{ padding: '10px 8px' }}>City / College</th>
                <th style={{ padding: '10px 8px' }}>Score</th>
                <th style={{ padding: '10px 8px' }}>Monthly Gain</th>
              </tr>
            </thead>
            <tbody>
              {entries.map((entry) => (
                <tr key={entry.username} style={{ borderBottom: '1px solid var(--border)' }}>
                  <td style={{ padding: '10px 8px', fontWeight: 700 }}>{entry.rank}</td>
                  <td style={{ padding: '10px 8px' }}>
                    <strong>{entry.displayName}</strong>{' '}
                    <span className="pill-tag">@{entry.username}</span>
                  </td>
                  <td style={{ padding: '10px 8px' }}>{entry.role} ({entry.seniority})</td>
                  <td style={{ padding: '10px 8px', color: 'var(--text-slate)' }}>
                    {[entry.city, entry.college].filter(Boolean).join(' · ') || '—'}
                  </td>
                  <td style={{ padding: '10px 8px', fontWeight: 700, color: 'var(--accent)' }}>{entry.latestScore}/100</td>
                  <td style={{ padding: '10px 8px' }}>
                    <span className="status-badge status-pass">+{entry.monthlyDelta} pts</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      {/* Strict Opt-In Join Form */}
      <section className="glass-card" style={{ padding: 22 }}>
        <h2 style={{ margin: '0 0 6px', fontSize: '1.2rem' }}>Join Opt-In Leaderboard</h2>
        <p style={{ margin: '0 0 14px', fontSize: '0.88rem', color: 'var(--text-slate)' }}>
          Requires GitHub OAuth sign-in to confirm this username belongs to you. You control your display name and can remove yourself anytime.
        </p>

        {!user ? (
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <Link to="/login" className="btn btn-primary" style={{ minHeight: 44 }}>
              Sign in first
            </Link>
            <Link to="/github/connect?next=/leaderboard" className="btn btn-secondary" style={{ minHeight: 44 }}>
              Connect GitHub OAuth
            </Link>
          </div>
        ) : (
          <form onSubmit={handleJoin} style={{ display: 'grid', gap: 12 }}>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 10 }}>
              <input
                type="text"
                className="input-field"
                required
                placeholder="Public display name"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                aria-label="Public display name"
              />
              <input
                type="text"
                className="input-field"
                placeholder="City (optional)"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                aria-label="City"
              />
              <input
                type="text"
                className="input-field"
                placeholder="College / University (optional)"
                value={college}
                onChange={(e) => setCollege(e.target.value)}
                aria-label="College"
              />
              <select className="input-field" value={role} onChange={(e) => setRole(e.target.value)} aria-label="Primary role">
                {TARGET_ROLES.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
              <select className="input-field" value={seniority} onChange={(e) => setSeniority(e.target.value)} aria-label="Seniority level">
                {SENIORITY_LEVELS.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>

            <label style={{ display: 'flex', alignItems: 'center', gap: 8, minHeight: 44, fontSize: '0.9rem' }}>
              <input
                type="checkbox"
                checked={confirmOwner}
                onChange={(e) => setConfirmOwner(e.target.checked)}
              />
              <span>I confirm this connected GitHub username belongs to me and opt in to public display.</span>
            </label>

            {error && <p role="alert" className="field-error-text">{error}</p>}
            {statusMsg && <p role="status" style={{ color: 'var(--status-pass)', fontWeight: 700, margin: 0 }}>{statusMsg}</p>}

            <div>
              <button type="submit" className="btn btn-primary" style={{ minHeight: 44 }}>
                Save my leaderboard entry
              </button>
            </div>
          </form>
        )}
      </section>
    </div>
  );
}
