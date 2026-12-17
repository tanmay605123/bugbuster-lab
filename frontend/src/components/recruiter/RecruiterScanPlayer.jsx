import { useEffect, useState } from 'react';

export default function RecruiterScanPlayer({
  scanSteps = [],
  onHotspotFocus,
}) {
  const [prefersReduced, setPrefersReduced] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [stepIdx, setStepIdx] = useState(-1);
  const [elapsedSec, setElapsedSec] = useState(0);

  useEffect(() => {
    if (typeof window !== 'undefined' && window.matchMedia) {
      setPrefersReduced(window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    }
  }, []);

  useEffect(() => {
    if (!playing || prefersReduced || !scanSteps.length) return undefined;

    // 30 simulated recruiter seconds compressed to ~8 real seconds (~267ms per recruiter sec)
    const interval = setInterval(() => {
      setElapsedSec((prev) => {
        const next = Math.min(30, prev + 1);
        const foundIndex = scanSteps.findIndex((s) => next <= s.second);
        const resolvedIdx = foundIndex >= 0 ? foundIndex : scanSteps.length - 1;
        setStepIdx(resolvedIdx);
        onHotspotFocus?.(scanSteps[resolvedIdx]?.hotspotId || null);

        if (next >= 30) {
          setPlaying(false);
        }
        return next;
      });
    }, 267);

    return () => clearInterval(interval);
  }, [playing, prefersReduced, scanSteps, onHotspotFocus]);

  const startScan = () => {
    setElapsedSec(1);
    setStepIdx(0);
    setPlaying(true);
    onHotspotFocus?.(scanSteps[0]?.hotspotId || 1);
  };

  const skipScan = () => {
    setPlaying(false);
    setElapsedSec(30);
    const lastIdx = Math.max(0, scanSteps.length - 1);
    setStepIdx(lastIdx);
    onHotspotFocus?.(null);
  };

  // Reduced-motion users get a clean static numbered list directly
  if (prefersReduced) {
    return (
      <section className="card" style={{ padding: 18 }}>
        <h3 style={{ margin: '0 0 8px', fontSize: '1.05rem' }}>How a Recruiter Scans This Page (5 Steps)</h3>
        <ol style={{ margin: 0, paddingLeft: 20, display: 'grid', gap: 8 }}>
          {scanSteps.map((s) => (
            <li key={s.hotspotId} style={{ fontSize: '0.9rem' }}>
              <strong>{s.label}:</strong> {s.thought}
            </li>
          ))}
        </ol>
      </section>
    );
  }

  const activeStep = stepIdx >= 0 ? scanSteps[stepIdx] : null;

  return (
    <section className="card" style={{ padding: 18, marginBottom: 18 }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
        <div>
          <h3 style={{ margin: '0 0 2px', fontSize: '1.05rem' }}>30-Second Recruiter Scan Simulator</h3>
          <p style={{ margin: 0, fontSize: '0.84rem', color: 'var(--text-slate)' }}>
            Watch the exact reading order (hotspots 1 → 5) compressed into an 8-second walkthrough.
          </p>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
          <span className="pill-tag" style={{ fontWeight: 700 }} aria-live="polite">
            {elapsedSec}s / 30s
          </span>
          {!playing && stepIdx < 0 && (
            <button type="button" className="btn btn-primary" style={{ minHeight: 44 }} onClick={startScan}>
              ▶ Play the 30-second scan
            </button>
          )}
          {playing && (
            <button
              type="button"
              className="btn btn-secondary"
              style={{ minHeight: 44 }}
              onClick={() => setPlaying(false)}
            >
              ⏸ Pause
            </button>
          )}
          {!playing && stepIdx >= 0 && elapsedSec < 30 && (
            <button
              type="button"
              className="btn btn-primary"
              style={{ minHeight: 44 }}
              onClick={() => setPlaying(true)}
            >
              ▶ Resume
            </button>
          )}
          {stepIdx >= 0 && (
            <button type="button" className="btn btn-secondary" style={{ minHeight: 44 }} onClick={startScan}>
              ↺ Replay
            </button>
          )}
          {playing && (
            <button type="button" className="btn btn-secondary" style={{ minHeight: 44 }} onClick={skipScan}>
              Skip
            </button>
          )}
        </div>
      </div>

      {activeStep && (
        <div
          aria-live="polite"
          style={{
            marginTop: 12,
            padding: 12,
            borderRadius: 12,
            background: 'var(--accent-soft)',
            borderLeft: '4px solid var(--accent)',
            fontSize: '0.92rem',
          }}
        >
          <div style={{ fontWeight: 700, color: 'var(--accent)', marginBottom: 4 }}>
            Step {activeStep.hotspotId} of {scanSteps.length}: {activeStep.label}
          </div>
          <div>&ldquo;{activeStep.thought}&rdquo;</div>
        </div>
      )}
    </section>
  );
}
