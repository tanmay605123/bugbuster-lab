/**
 * Lightweight inline SVG trend sparkline for saved sites.
 */
export default function Sparkline({ points = [75, 78, 80, 82] }) {
  const width = 110;
  const height = 34;
  const padding = 4;

  if (!points || points.length === 0) {
    return null;
  }

  const min = Math.min(...points, 50);
  const max = Math.max(...points, 100);
  const span = max - min || 1;

  const coords = points.map((val, idx) => {
    const x =
      points.length === 1
        ? width / 2
        : padding + (idx / (points.length - 1)) * (width - padding * 2);
    const y = height - padding - ((val - min) / span) * (height - padding * 2);
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });

  const last = coords[coords.length - 1].split(',');

  return (
    <svg
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      role="img"
      aria-label={`Score trend: ${points.join(', ')}`}
    >
      <polyline
        fill="none"
        stroke="var(--accent)"
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        points={coords.join(' ')}
      />
      <circle cx={last[0]} cy={last[1]} r="3.5" fill="var(--accent)" />
    </svg>
  );
}
