export default function ProgressRail({
  steps = [],
  activeStep = 1,
  onSelectStep,
}) {
  const doneCount = steps.filter((s) => s.done).length;
  const pct = steps.length ? Math.round((doneCount / steps.length) * 100) : 0;

  return (
    <div style={{ display: 'grid', gap: 10 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.86rem', fontWeight: 700 }}>
        <span>Rescue progress</span>
        <span aria-live="polite" style={{ color: 'var(--accent)' }}>
          {doneCount} of {steps.length} done
        </span>
      </div>
      <div
        className="category-bar-track"
        style={{ height: 8 }}
        role="progressbar"
        aria-label="Rescue completion"
        aria-valuenow={pct}
        aria-valuemin={0}
        aria-valuemax={100}
      >
        <div className="category-bar-fill" style={{ width: `${pct}%`, background: 'var(--status-pass)' }} />
      </div>

      <nav aria-label="Rescue steps" style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
        {steps.map((step) => {
          const isActive = activeStep === step.stepNumber;
          return (
            <button
              key={step.stepNumber}
              type="button"
              onClick={() => onSelectStep?.(step.stepNumber)}
              aria-current={isActive ? 'step' : undefined}
              className={isActive ? 'btn btn-primary' : 'btn btn-secondary'}
              style={{
                minHeight: 44,
                padding: '6px 12px',
                fontSize: '0.8rem',
                borderRadius: 9999,
              }}
            >
              {step.done ? '✓' : step.stepNumber}. {step.title.split(' ').slice(0, 2).join(' ')}
            </button>
          );
        })}
      </nav>
    </div>
  );
}
