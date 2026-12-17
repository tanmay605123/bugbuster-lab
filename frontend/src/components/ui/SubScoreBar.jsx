export default function SubScoreBar({ label, value = 0, description = '' }) {
  const clamped = Math.max(0, Math.min(100, Number(value) || 0));
  const toneColor =
    clamped >= 78 ? 'var(--status-pass)' : clamped >= 55 ? 'var(--accent)' : 'var(--status-warning)';

  return (
    <div style={{ display: 'grid', gap: 5 }} title={description || undefined}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, fontSize: '0.86rem' }}>
        <span style={{ fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: 6 }}>
          <span>{label}</span>
          {description && (
            <button
              type="button"
              className="btn-ghost"
              aria-label={`About ${label}: ${description}`}
              title={description}
              style={{
                border: '1px solid var(--border)',
                borderRadius: 9999,
                width: 20,
                height: 20,
                fontSize: '0.72rem',
                fontWeight: 700,
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                padding: 0,
                cursor: 'help',
                color: 'var(--text-slate)',
              }}
            >
              ?
            </button>
          )}
        </span>
        <span style={{ fontWeight: 700, color: toneColor }}>{clamped}/100</span>
      </div>
      <div
        className="category-bar-track"
        style={{ height: 8 }}
        role="progressbar"
        aria-label={label}
        aria-valuenow={clamped}
        aria-valuemin={0}
        aria-valuemax={100}
      >
        <div
          className="category-bar-fill"
          style={{
            width: `${clamped}%`,
            background: toneColor,
          }}
        />
      </div>
    </div>
  );
}
