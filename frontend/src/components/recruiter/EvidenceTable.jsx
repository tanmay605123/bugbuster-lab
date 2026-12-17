import { useMemo, useState } from 'react';

export default function EvidenceTable({ evidence = [] }) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [sortBy, setSortBy] = useState({ key: 'pointsEarned', dir: 'desc' });

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    const filtered = evidence.filter((row) => {
      if (!q) return true;
      return `${row.signal} ${row.valueFound} ${row.category}`.toLowerCase().includes(q);
    });
    const mult = sortBy.dir === 'asc' ? 1 : -1;
    return [...filtered].sort((a, b) => {
      if (sortBy.key === 'signal') return a.signal.localeCompare(b.signal) * mult;
      return ((a.pointsEarned || 0) - (b.pointsEarned || 0)) * mult;
    });
  }, [evidence, query, sortBy]);

  return (
    <section className="card" style={{ padding: 18 }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
        <div>
          <h3 style={{ margin: '0 0 2px', fontSize: '1.05rem' }}>Why this score?</h3>
          <p style={{ margin: 0, fontSize: '0.84rem', color: 'var(--text-slate)' }}>
            Transparent deterministic breakdown of every measured signal.
          </p>
        </div>
        <button
          type="button"
          className="btn btn-secondary"
          style={{ minHeight: 44 }}
          aria-expanded={open}
          onClick={() => setOpen((p) => !p)}
        >
          {open ? 'Hide evidence table' : `Show ${evidence.length} signals`}
        </button>
      </div>

      {open && (
        <div style={{ marginTop: 14 }}>
          <input
            type="search"
            className="input-field"
            placeholder="Search evidence signals…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            aria-label="Search evidence signals"
            style={{ marginBottom: 12 }}
          />
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.88rem' }}>
              <thead>
                <tr style={{ borderBottom: '2px solid var(--border)', textAlign: 'left' }}>
                  <th style={{ padding: '10px 8px' }}>Status</th>
                  <th style={{ padding: '10px 8px' }}>
                    <button
                      type="button"
                      className="btn-ghost"
                      style={{ border: 0, fontWeight: 700, cursor: 'pointer', minHeight: 44 }}
                      onClick={() =>
                        setSortBy((s) => ({ key: 'signal', dir: s.key === 'signal' && s.dir === 'asc' ? 'desc' : 'asc' }))
                      }
                    >
                      Signal
                    </button>
                  </th>
                  <th style={{ padding: '10px 8px' }}>Value Found</th>
                  <th style={{ padding: '10px 8px' }}>
                    <button
                      type="button"
                      className="btn-ghost"
                      style={{ border: 0, fontWeight: 700, cursor: 'pointer', minHeight: 44 }}
                      onClick={() =>
                        setSortBy((s) => ({
                          key: 'pointsEarned',
                          dir: s.key === 'pointsEarned' && s.dir === 'desc' ? 'asc' : 'desc',
                        }))
                      }
                    >
                      Points
                    </button>
                  </th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id} style={{ borderBottom: '1px solid var(--border)' }}>
                    <td style={{ padding: '10px 8px' }}>
                      <span
                        className={`status-badge ${
                          r.status === 'PASS' ? 'status-pass' : r.status === 'ERROR' ? 'status-fail' : 'status-warning'
                        }`}
                      >
                        {r.status === 'PASS' ? '✓ Pass' : r.status === 'ERROR' ? '✕ Gap' : '! Partial'}
                      </span>
                    </td>
                    <td style={{ padding: '10px 8px', fontWeight: 600 }}>{r.signal}</td>
                    <td style={{ padding: '10px 8px', color: 'var(--text-slate)' }}>{r.valueFound}</td>
                    <td style={{ padding: '10px 8px', fontWeight: 700 }}>
                      {r.pointsEarned}/{r.maxPoints}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </section>
  );
}
