import { useState } from 'react';
import { Bar } from 'react-chartjs-2';
import ScoreGauge from './ScoreGauge.jsx';
import { apiRequest } from '../utils/api.js';
import { validateGitHubInput } from '../utils/githubUsername.js';
import { useAuth } from '../context/AuthContext.jsx';

export default function GitHubComparePanel() {
  const { setQuota } = useAuth();
  const [userA, setUserA] = useState('torvalds');
  const [userB, setUserB] = useState('gaearon');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [results, setResults] = useState(null);

  const handleCompare = async (e) => {
    e.preventDefault();
    setError('');

    const checkA = validateGitHubInput(userA);
    if (!checkA.valid) {
      setError(`Profile 1: ${checkA.error}`);
      return;
    }
    const checkB = validateGitHubInput(userB);
    if (!checkB.valid) {
      setError(`Profile 2: ${checkB.error}`);
      return;
    }

    setLoading(true);
    try {
      const data = await apiRequest('/api/github/compare', {
        method: 'POST',
        timeoutMs: 35000,
        body: { usernames: [checkA.username, checkB.username] },
      });
      if (data.quota) setQuota(data.quota);
      setResults(data.results || []);
    } catch (err) {
      if (err.quota) setQuota(err.quota);
      setError(err.message || 'Could not compare GitHub profiles.');
    } finally {
      setLoading(false);
    }
  };

  const chartData = results?.length === 2
    ? {
        labels: ['Profile', 'Repositories', 'Docs', 'Security', 'Activity', 'Brand'],
        datasets: [
          {
            label: `@${results[0].username}`,
            data: [
              results[0].subScores?.profile ?? 0,
              results[0].subScores?.repositories ?? 0,
              results[0].subScores?.documentation ?? 0,
              results[0].subScores?.security ?? 0,
              results[0].subScores?.activity ?? 0,
              results[0].subScores?.brand ?? 0,
            ],
            backgroundColor: '#4F46E5',
            borderRadius: 6,
          },
          {
            label: `@${results[1].username}`,
            data: [
              results[1].subScores?.profile ?? 0,
              results[1].subScores?.repositories ?? 0,
              results[1].subScores?.documentation ?? 0,
              results[1].subScores?.security ?? 0,
              results[1].subScores?.activity ?? 0,
              results[1].subScores?.brand ?? 0,
            ],
            backgroundColor: '#14B8A6',
            borderRadius: 6,
          },
        ],
      }
    : null;

  return (
    <div>
      <form onSubmit={handleCompare} className="card" style={{ padding: 22 }} noValidate>
        <h2 style={{ margin: '0 0 6px', fontSize: '1.15rem' }}>Compare two GitHub profiles side by side</h2>
        <p style={{ margin: '0 0 16px', fontSize: '0.88rem', color: 'var(--text-slate)' }}>
          Great for interview prep, portfolio benchmarking, or team leads.
        </p>

        <div className="compare-inputs-grid">
          <div>
            <label htmlFor="gh-compare-a" className="field-label">GitHub Profile 1</label>
            <input
              id="gh-compare-a"
              type="text"
              className="input-field"
              value={userA}
              onChange={(e) => setUserA(e.target.value)}
              placeholder="torvalds or github.com/torvalds"
            />
          </div>
          <div>
            <label htmlFor="gh-compare-b" className="field-label">GitHub Profile 2</label>
            <input
              id="gh-compare-b"
              type="text"
              className="input-field"
              value={userB}
              onChange={(e) => setUserB(e.target.value)}
              placeholder="gaearon or github.com/gaearon"
            />
          </div>
        </div>

        {error && <p role="alert" className="field-error-text" style={{ marginTop: 12 }}>{error}</p>}

        <div style={{ marginTop: 16 }}>
          <button type="submit" className="btn btn-primary" disabled={loading}>
            {loading ? 'Comparing profiles…' : 'Compare GitHub profiles'}
          </button>
        </div>
      </form>

      {results?.length === 2 && (
        <div style={{ marginTop: 22, display: 'grid', gap: 18 }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 16 }}>
            {results.map((r) => (
              <div key={r.username} className="card" style={{ padding: 20, display: 'flex', alignItems: 'center', gap: 16 }}>
                <ScoreGauge score={r.overallScore} size={96} label={`Grade ${r.grade}`} />
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
                    <img src={r.profile?.avatarUrl} alt="" width={28} height={28} style={{ borderRadius: 9999 }} />
                    <strong style={{ fontSize: '1.1rem' }}>@{r.username}</strong>
                  </div>
                  <div className="pill-tag" style={{ marginBottom: 6 }}>{r.developerLevel}</div>
                  <div style={{ fontSize: '0.84rem', color: 'var(--text-slate)' }}>
                    {r.stats?.totalRepos ?? 0} repos · ★ {r.stats?.totalStars ?? 0} · {r.heatmap?.totalLast90Days ?? 0} contribs/90d
                  </div>
                </div>
              </div>
            ))}
          </div>

          {chartData && (
            <div className="card" style={{ padding: 20 }}>
              <h3 style={{ margin: '0 0 12px', fontSize: '1.1rem' }}>Sub-Score Comparison</h3>
              <Bar
                data={chartData}
                options={{
                  responsive: true,
                  scales: { y: { min: 0, max: 100 } },
                }}
              />
            </div>
          )}
        </div>
      )}
    </div>
  );
}
