import { useEffect, useState } from 'react';

function getGaugeColor(score) {
  if (score >= 80) return '#15803D';
  if (score >= 60) return '#B45309';
  return '#B91C1C';
}

function getGaugeLabel(score) {
  if (score >= 80) return 'Good';
  if (score >= 60) return 'Needs work';
  return 'At risk';
}

/**
 * Animated circular SVG gauge (0-100) that draws itself on mount.
 * Respects prefers-reduced-motion by jumping directly to target value.
 */
export default function ScoreGauge({ score = 82, size = 128, darkBg = false, label = 'Overall' }) {
  const clamped = Math.max(0, Math.min(100, Number(score) || 0));
  const strokeWidth = size >= 110 ? 10 : 8;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;

  const [displayProgress, setDisplayProgress] = useState(0);

  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (prefersReduced) {
      setDisplayProgress(clamped);
      return undefined;
    }

    const id = requestAnimationFrame(() => {
      setDisplayProgress(clamped);
    });
    return () => cancelAnimationFrame(id);
  }, [clamped]);

  const offset = circumference - (displayProgress / 100) * circumference;
  const color = darkBg ? '#818CF8' : getGaugeColor(clamped);
  const trackColor = darkBg ? 'rgba(255,255,255,0.16)' : 'var(--bg-subtle)';
  const statusWord = getGaugeLabel(clamped);

  return (
    <div
      className="gauge-wrap"
      style={{ width: size, height: size }}
      role="img"
      aria-label={`${label} score ${clamped} out of 100 (${statusWord})`}
    >
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} style={{ transform: 'rotate(-90deg)' }}>
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={trackColor}
          strokeWidth={strokeWidth}
        />
        <circle
          className="gauge-progress"
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={color}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
        />
      </svg>
      <div className="gauge-center" style={{ color: darkBg ? '#FFFFFF' : 'var(--text-primary)' }}>
        <span className="gauge-score" style={{ fontSize: size >= 110 ? '2rem' : '1.45rem' }}>
          {clamped}
        </span>
        <span className="gauge-label">{statusWord}</span>
      </div>
    </div>
  );
}
