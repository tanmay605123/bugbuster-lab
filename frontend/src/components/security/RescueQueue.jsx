import SeverityChip from '../ui/SeverityChip.jsx';

export default function RescueQueue({
  findings = [],
  activeId = '',
  onSelect,
}) {
  if (!findings.length) return null;

  return (
    <aside className="card" style={{ padding: 14 }} aria-label="Rescue queue">
      <div style={{ fontWeight: 700, fontSize: '0.88rem', marginBottom: 10 }}>
        Rescue Queue ({findings.length})
      </div>
      <div style={{ display: 'grid', gap: 8 }}>
        {findings.map((f) => {
          const doneSteps = (f.steps || []).filter((s) => s.done).length;
          const totalSteps = (f.steps || []).length || 6;
          const pct = Math.round((doneSteps / totalSteps) * 100);
          const selected = f.id === activeId;
          return (
            <button
              key={f.id}
              type="button"
              onClick={() => onSelect?.(f.id)}
              style={{
                textAlign: 'left',
                padding: 10,
                borderRadius: 10,
                border: selected ? '2px solid var(--accent)' : '1px solid var(--border)',
                background: selected ? 'var(--accent-soft)' : 'var(--bg-subtle)',
                cursor: 'pointer',
                minHeight: 44,
                color: 'var(--text-primary)',
                display: 'grid',
                gap: 5,
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                <strong style={{ fontSize: '0.84rem', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {f.repo}
                </strong>
                <SeverityChip severity={f.severity} />
              </div>
              <div style={{ fontSize: '0.78rem', color: 'var(--text-slate)' }}>
                {f.provider || 'Secret'} · {doneSteps}/{totalSteps} steps
              </div>
              <div className="category-bar-track" style={{ height: 5 }}>
                <div className="category-bar-fill" style={{ width: `${pct}%`, background: 'var(--status-pass)' }} />
              </div>
            </button>
          );
        })}
      </div>
    </aside>
  );
}
