import ScoreGauge from '../ScoreGauge.jsx';

export default function ScoreRing({
  score = 0,
  size = 132,
  label = 'Hireability',
  subtitle = '',
  levelLabel = '',
}) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center', gap: 8 }}>
      <div aria-live="polite">
        <ScoreGauge score={score} size={size} label={label} />
      </div>
      {subtitle && (
        <div style={{ fontWeight: 700, fontSize: '0.95rem', color: 'var(--text-primary)' }}>
          {subtitle}
        </div>
      )}
      {levelLabel && (
        <span className="pill-tag" style={{ fontWeight: 700, color: 'var(--accent)' }}>
          {levelLabel}
        </span>
      )}
    </div>
  );
}
