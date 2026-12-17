export default function EmptyState({
  title = 'Nothing here yet',
  description = 'Run an audit or adjust your filters to see results.',
  action = null,
}) {
  return (
    <div className="card" style={{ padding: 28, textAlign: 'center', maxWidth: 520, margin: '0 auto' }}>
      <div
        aria-hidden="true"
        style={{
          width: 48,
          height: 48,
          borderRadius: 14,
          margin: '0 auto 12px',
          background: 'var(--accent-soft)',
          color: 'var(--accent)',
          display: 'grid',
          placeItems: 'center',
          fontSize: '1.35rem',
          fontWeight: 700,
        }}
      >
        ✦
      </div>
      <h3 style={{ margin: '0 0 6px', fontSize: '1.12rem' }}>{title}</h3>
      <p style={{ margin: '0 0 16px', color: 'var(--text-slate)', fontSize: '0.92rem' }}>{description}</p>
      {action}
    </div>
  );
}
