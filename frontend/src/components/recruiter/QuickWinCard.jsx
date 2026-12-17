export default function QuickWinCard({
  win,
  canFix = true,
  highlighted = false,
  onAction,
}) {
  return (
    <article
      className="card"
      style={{
        padding: 16,
        minWidth: 230,
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        gap: 12,
        borderColor: highlighted ? 'var(--accent)' : undefined,
      }}
    >
      <div>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 8 }}>
          <span className="status-badge status-pass">+{win.pointsGain} pts</span>
          <span className="pill-tag">{win.timeMinutes} min</span>
        </div>
        <h4 style={{ margin: '0 0 6px', fontSize: '0.96rem', lineHeight: 1.35 }}>{win.title}</h4>
      </div>

      {canFix ? (
        <button
          type="button"
          className={win.canFixViaPr ? 'btn btn-primary' : 'btn btn-secondary'}
          style={{ minHeight: 44, width: '100%', fontSize: '0.84rem' }}
          onClick={() => onAction?.(win)}
        >
          {win.canFixViaPr ? 'Fix with a pull request' : 'Do it manually'}
        </button>
      ) : (
        <span className="pill-tag" style={{ textAlign: 'center' }}>
          Sign in as owner to apply fixes
        </span>
      )}
    </article>
  );
}
