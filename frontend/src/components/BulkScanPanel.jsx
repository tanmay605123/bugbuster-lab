import { useState } from 'react';
import { apiRequest } from '../utils/api.js';
import { useAuth } from '../context/AuthContext.jsx';

export default function BulkScanPanel() {
  const { setQuota } = useAuth();
  const [rawText, setRawText] = useState('example.com\nwikipedia.org');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [results, setResults] = useState(null);

  const handleCsvUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const content = String(reader.result || '');
      const tokens = content
        .split(/[\r\n,;]+/)
        .map((s) => s.trim())
        .filter((s) => s && !/^url|domain$/i.test(s))
        .slice(0, 10);
      setRawText(tokens.join('\n'));
    };
    reader.readAsText(file);
  };

  const handleBulkScan = async (e) => {
    e.preventDefault();
    setError('');
    const domains = rawText
      .split(/[\r\n,;]+/)
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 10);

    if (!domains.length) {
      setError('Enter or upload at least one domain/URL (up to 10).');
      return;
    }

    setLoading(true);
    try {
      const data = await apiRequest('/api/scan/bulk', {
        method: 'POST',
        timeoutMs: 35000,
        body: { domains },
      });
      if (data.quota) setQuota(data.quota);
      setResults(data);
    } catch (err) {
      if (err.quota) setQuota(err.quota);
      setError(err.message || 'Bulk scan failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div>
      <form onSubmit={handleBulkScan} className="card" style={{ padding: 22 }} noValidate>
        <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 10, marginBottom: 12 }}>
          <div>
            <h2 style={{ margin: 0, fontSize: '1.15rem' }}>Bulk Website Audit (CSV or URL list)</h2>
            <p style={{ margin: '4px 0 0', fontSize: '0.88rem', color: 'var(--text-slate)' }}>
              Scan up to 10 domains you own or have permission to audit in one batch.
            </p>
          </div>
          <label className="btn btn-secondary" style={{ cursor: 'pointer' }}>
            Upload CSV
            <input type="file" accept=".csv,.txt" onChange={handleCsvUpload} style={{ display: 'none' }} />
          </label>
        </div>

        <label htmlFor="bulk-urls-input" className="field-label">URLs / domains (one per line, max 10)</label>
        <textarea
          id="bulk-urls-input"
          rows={5}
          className="input-field"
          value={rawText}
          onChange={(e) => setRawText(e.target.value)}
          placeholder="example.com&#10;mysite.org"
        />

        {error && <p role="alert" className="field-error-text" style={{ marginTop: 10 }}>{error}</p>}

        <div style={{ marginTop: 14 }}>
          <button type="submit" className="btn btn-primary" disabled={loading}>
            {loading ? 'Scanning batch…' : 'Run Bulk Scan'}
          </button>
        </div>
      </form>

      {results?.results && (
        <section className="card" style={{ padding: 20, marginTop: 18, overflowX: 'auto' }}>
          <h3 style={{ margin: '0 0 12px', fontSize: '1.1rem' }}>Batch Results</h3>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.9rem' }}>
            <thead>
              <tr style={{ borderBottom: '2px solid var(--border)', textAlign: 'left' }}>
                <th style={{ padding: '8px' }}>Domain</th>
                <th style={{ padding: '8px' }}>Overall</th>
                <th style={{ padding: '8px' }}>Speed</th>
                <th style={{ padding: '8px' }}>SEO</th>
                <th style={{ padding: '8px' }}>Security</th>
                <th style={{ padding: '8px' }}>A11y</th>
                <th style={{ padding: '8px' }}>Summary</th>
              </tr>
            </thead>
            <tbody>
              {results.results.map((r) => (
                <tr key={r.domain} style={{ borderBottom: '1px solid var(--border)' }}>
                  <td style={{ padding: '8px', fontWeight: 700 }}>{r.domain}</td>
                  <td style={{ padding: '8px', fontWeight: 700, color: 'var(--accent)' }}>
                    {r.status === 'ok' ? `${r.overallScore}/100` : 'Error'}
                  </td>
                  <td style={{ padding: '8px' }}>{r.categoryScores?.performance ?? '—'}</td>
                  <td style={{ padding: '8px' }}>{r.categoryScores?.seo ?? '—'}</td>
                  <td style={{ padding: '8px' }}>{r.categoryScores?.security ?? '—'}</td>
                  <td style={{ padding: '8px' }}>{r.categoryScores?.accessibility ?? '—'}</td>
                  <td style={{ padding: '8px', color: 'var(--text-slate)', fontSize: '0.84rem' }}>
                    {r.status === 'ok' ? r.plainSummary : r.error}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}
    </div>
  );
}
