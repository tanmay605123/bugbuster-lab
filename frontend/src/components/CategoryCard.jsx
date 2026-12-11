function getBarColor(score) {
  if (score >= 80) return 'var(--status-pass)';
  if (score >= 60) return 'var(--status-warning)';
  return 'var(--status-fail)';
}

function getStatusText(score) {
  if (score >= 80) return 'Pass';
  if (score >= 60) return 'Warning';
  return 'Fail';
}

/**
 * Category score card displaying title, numeric score, growing progress bar,
 * accessible status text, and an optional one-line summary note.
 */
export default function CategoryCard({
  title,
  score,
  note,
  selected = false,
  onClick,
  isEstimate = false,
}) {
  const safeScore = Math.max(0, Math.min(100, Number(score) || 0));
  const barColor = isEstimate ? 'var(--accent)' : getBarColor(safeScore);
  const statusWord = isEstimate ? 'Sample' : getStatusText(safeScore);

  const Element = onClick ? 'button' : 'div';

  return (
    <Element
      type={onClick ? 'button' : undefined}
      onClick={onClick}
      className={`card card-interactive category-score-card ${selected ? 'selected' : ''}`}
      aria-pressed={onClick ? selected : undefined}
    >
      <div className="category-card-title">{title}</div>
      <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 4 }}>
        <span className="category-card-num" style={{ color: barColor }}>
          {safeScore}
        </span>
        <span style={{ fontSize: '0.7rem', fontWeight: 700, color: barColor }}>{statusWord}</span>
      </div>
      <div className="category-bar-track" aria-hidden="true">
        <div
          className="category-bar-fill"
          style={{ width: `${safeScore}%`, backgroundColor: barColor }}
        />
      </div>
      {note && <p className="category-card-note">{note}</p>}
    </Element>
  );
}
