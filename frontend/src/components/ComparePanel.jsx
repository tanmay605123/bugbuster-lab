import { useState } from 'react';
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  BarElement,
  Title,
  Tooltip,
  Legend,
} from 'chart.js';
import { Bar } from 'react-chartjs-2';
import ScoreGauge from './ScoreGauge.jsx';
import { apiRequest } from '../utils/api.js';
import { validateDomainInput } from '../utils/domain.js';
import { useAuth } from '../context/AuthContext.jsx';

ChartJS.register(CategoryScale, LinearScale, BarElement, Title, Tooltip, Legend);

const SITE_COLORS = ['#4F46E5', '#0D9488', '#D97706', '#7C3AED', '#2563EB'];

const CATEGORY_CHARTS = [
  { key: 'performance', label: 'Performance' },
  { key: 'seo', label: 'SEO' },
  { key: 'security', label: 'Security' },
  { key: 'frontend', label: 'Frontend Health' },
  { key: 'accessibility', label: 'Accessibility' },
  { key: 'traffic', label: 'Traffic & Visibility' },
];

/**
 * Side-by-side domain comparison panel (2 to 5 websites) with matching score cards
 * and a Chart.js bar chart for every category.
 */
export default function ComparePanel({ initialDomains = ['google.com', 'wikipedia.org', 'github.com'] }) {
  const { setQuota } = useAuth();
  const [domains, setDomains] = useState(initialDomains);
  const [fieldErrors, setFieldErrors] = useState({});
  const [apiError, setApiError] = useState('');
  const [loading, setLoading] = useState(false);
  const [results, setResults] = useState(null);

  const updateDomain = (idx, value) => {
    setDomains((prev) => prev.map((d, i) => (i === idx ? value : d)));
    setFieldErrors((prev) => {
      const next = { ...prev };
      delete next[idx];
      return next;
    });
  };

  const addInput = () => {
    if (domains.length < 5) {
      setDomains((prev) => [...prev, '']);
    }
  };

  const removeInput = (idx) => {
    if (domains.length > 2) {
      setDomains((prev) => prev.filter((_, i) => i !== idx));
      setFieldErrors({});
    }
  };

  const handleCompare = async (e) => {
    e.preventDefault();
    setApiError('');

    const nextErrors = {};
    const cleaned = [];
    domains.forEach((raw, idx) => {
      const check = validateDomainInput(raw);
      if (!check.valid) {
        nextErrors[idx] = check.error;
      } else {
        cleaned.push(check.domain);
      }
    });

    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors);
      return;
    }

    setLoading(true);
    try {
      const data = await apiRequest('/api/compare', {
        method: 'POST',
        body: { domains: cleaned },
      });
      if (data.quota) {
        setQuota(data.quota);
      }
      setResults(data.results);
    } catch (err) {
      if (err.quota) {
        setQuota(err.quota);
      }
      setApiError(err.message || 'Could not compare websites.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div>
      <form onSubmit={handleCompare} className="card" style={{ padding: 22 }} noValidate>
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginBottom: 16 }}>
          <div>
            <h2 style={{ margin: 0, fontSize: '1.15rem' }}>Enter 2 to 5 websites</h2>
            <p style={{ margin: '4px 0 0', fontSize: '0.88rem', color: 'var(--text-slate)' }}>
              Real-time live comparison across speed, SEO, security, accessibility, and traffic rank.
            </p>
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={addInput}
              disabled={domains.length >= 5}
            >
              + Add site
            </button>
          </div>
        </div>

        <div className="compare-inputs-grid">
          {domains.map((val, idx) => (
            <div key={idx}>
              <label htmlFor={`compare-domain-${idx}`} className="field-label">
                Website {idx + 1}
              </label>
              <div style={{ display: 'flex', gap: 6 }}>
                <input
                  id={`compare-domain-${idx}`}
                  type="text"
                  value={val}
                  onChange={(e) => updateDomain(idx, e.target.value)}
                  placeholder="example.com"
                  className={`input-field ${fieldErrors[idx] ? 'input-error' : ''}`}
                  aria-invalid={Boolean(fieldErrors[idx])}
                />
                {domains.length > 2 && (
                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={() => removeInput(idx)}
                    aria-label={`Remove website ${idx + 1}`}
                    style={{ padding: '0 12px' }}
                  >
                    ×
                  </button>
                )}
              </div>
              {fieldErrors[idx] && <p className="field-error-text">{fieldErrors[idx]}</p>}
            </div>
          ))}
        </div>

        {apiError && (
          <p role="alert" className="field-error-text" style={{ marginTop: 12 }}>
            {apiError}
          </p>
        )}

        <div style={{ marginTop: 18 }}>
          <button type="submit" className="btn btn-primary" disabled={loading}>
            {loading ? 'Comparing sites…' : 'Compare'}
          </button>
        </div>
      </form>

      {results && (
        <div style={{ marginTop: 28 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 14 }}>
            <h2 style={{ margin: 0, fontSize: '1.3rem' }}>Overall score cards</h2>
            <span className="status-badge status-pass">
              <span className="status-dot" aria-hidden="true" />
              Live results
            </span>
          </div>

          <div className="compare-inputs-grid" style={{ marginBottom: 28 }}>
            {results.map((site, idx) => (
              <div key={`${site.domain}-${idx}`} className="card card-interactive" style={{ padding: 20, textAlign: 'center' }}>
                <ScoreGauge score={site.overallScore} size={108} label={site.domain} />
                <h3 style={{ margin: '12px 0 4px', fontSize: '1.05rem', wordBreak: 'break-word' }}>{site.domain}</h3>
                <div style={{ fontSize: '0.84rem', color: 'var(--text-slate)' }}>
                  Perf {site.categoryScores.performance} · SEO {site.categoryScores.seo} · Sec {site.categoryScores.security} · A11y {site.categoryScores.accessibility}
                </div>
              </div>
            ))}
          </div>

          <h2 style={{ margin: '0 0 14px', fontSize: '1.3rem' }}>Category breakdown charts</h2>
          <div className="grid-2-stack">
            {CATEGORY_CHARTS.map((cat) => {
              const chartData = {
                labels: results.map((r) => r.domain),
                datasets: [
                  {
                    label: `${cat.label} score`,
                    data: results.map((r) => r.categoryScores[cat.key]),
                    backgroundColor: results.map((_, idx) => SITE_COLORS[idx % SITE_COLORS.length]),
                    borderRadius: 8,
                  },
                ],
              };

              const options = {
                responsive: true,
                maintainAspectRatio: false,
                plugins: {
                  legend: { display: false },
                },
                scales: {
                  y: {
                    beginAtZero: true,
                    max: 100,
                    ticks: { stepSize: 20 },
                  },
                },
              };

              return (
                <div key={cat.key} className="card" style={{ padding: 20 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
                    <h3 style={{ margin: 0, fontSize: '1.05rem' }}>{cat.label}</h3>
                    <span className="pill-tag">Live data</span>
                  </div>
                  <div style={{ height: 220 }}>
                    <Bar data={chartData} options={options} />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
