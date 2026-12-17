export default function StrengthConcernCard({
  item,
  type = 'strength', // strength | concern
  canFix = true,
  highlighted = false,
  onFix,
}) {
  const isStrength = type === 'strength';
  const accentColor = isStrength ? 'var(--status-pass)' : 'var(--status-warning)';
  const bg = isStrength ? 'var(--status-pass-bg)' : 'var(--status-warning-bg)';

  return (
    <article
      className="card"
      id={`recruiter-card-${item.hotspotId || item.id}`}
      style={{
        padding: 14,
        borderColor: highlighted ? 'var(--accent)' : undefined,
        boxShadow: highlighted ? '0 0 0 2px var(--accent-soft)' : undefined,
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10 }}>
        <span
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 6,
            fontSize: '0.78rem',
            fontWeight: 700,
            padding: '2px 9px',
            borderRadius: 9999,
            background: bg,
            color: accentColor,
          }}
        >
          <span aria-hidden="true">{isStrength ? '✓' : '!'}</span>
          <span>{isStrength ? 'Strength' : 'Quick Win Opportunity'}</span>
        </span>
        {item.hotspotId && <span className="pill-tag">Area #{item.hotspotId}</span>}
      </div>

      <h4 style={{ margin: '8px 0 4px', fontSize: '0.98rem' }}>{item.title}</h4>
      <p style={{ margin: '0 0 8px', fontSize: '0.88rem', color: 'var(--text-slate)' }}>{item.explanation}</p>
      <div style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-primary)' }}>
        Evidence: {item.evidence}
      </div>

      {!isStrength && canFix && onFix && (
        <div style={{ marginTop: 10 }}>
          <button
            type="button"
            className="btn btn-secondary"
            style={{ minHeight: 44, padding: '6px 14px', fontSize: '0.84rem' }}
            onClick={() => onFix(item)}
          >
            Fix this
          </button>
        </div>
      )}
    </article>
  );
}
