import { useScanExperience } from '../context/ScanExperienceContext.jsx';
import { hapticTap } from '../utils/native.js';

/**
 * Shared segmented switch allowing users to toggle between Beginner Mode
 * (plain-English guidance first) and Expert Mode (raw metrics & code snippets).
 */
export default function ExperienceModeToggle({ compact = false }) {
  const { experienceMode, setExperienceMode } = useScanExperience();

  return (
    <div
      role="group"
      aria-label="Reading mode"
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        padding: 3,
        borderRadius: 999,
        border: '1px solid var(--border)',
        background: 'var(--bg-soft)',
        gap: 2,
      }}
    >
      <button
        type="button"
        aria-pressed={experienceMode === 'beginner'}
        onClick={() => {
          hapticTap('light');
          setExperienceMode('beginner');
        }}
        className={`btn ${experienceMode === 'beginner' ? 'btn-primary' : 'btn-secondary'}`}
        style={{
          minHeight: compact ? 30 : 36,
          padding: compact ? '3px 10px' : '4px 12px',
          fontSize: '0.8rem',
          border: 'none',
          borderRadius: 999,
        }}
      >
        Beginner
      </button>
      <button
        type="button"
        aria-pressed={experienceMode === 'expert'}
        onClick={() => {
          hapticTap('light');
          setExperienceMode('expert');
        }}
        className={`btn ${experienceMode === 'expert' ? 'btn-primary' : 'btn-secondary'}`}
        style={{
          minHeight: compact ? 30 : 36,
          padding: compact ? '3px 10px' : '4px 12px',
          fontSize: '0.8rem',
          border: 'none',
          borderRadius: 999,
        }}
      >
        Expert
      </button>
    </div>
  );
}
