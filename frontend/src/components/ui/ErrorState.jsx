export default function ErrorState({
  title = 'Something went wrong',
  message = 'We could not load this section right now.',
  onRetry = null,
}) {
  return (
    <div
      className="card"
      role="alert"
      style={{
        padding: 24,
        borderColor: 'rgba(185, 28, 28, 0.3)',
        background: 'var(--status-fail-bg)',
      }}
    >
      <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
        <div>
          <h3 style={{ margin: '0 0 4px', fontSize: '1.05rem', color: 'var(--status-fail)' }}>{title}</h3>
          <p style={{ margin: 0, fontSize: '0.92rem', color: 'var(--text-primary)' }}>{message}</p>
        </div>
        {onRetry && (
          <button type="button" className="btn btn-primary" onClick={onRetry}>
            Retry
          </button>
        )}
      </div>
    </div>
  );
}
