import { useState } from 'react';

const TOUR_KEY = 'bb_onboarding_dismissed_v1';

export default function OnboardingTour() {
  const [dismissed, setDismissed] = useState(() => {
    try {
      return window.localStorage?.getItem(TOUR_KEY) === '1';
    } catch {
      return false;
    }
  });

  if (dismissed) return null;

  const dismiss = () => {
    setDismissed(true);
    try {
      window.localStorage?.setItem(TOUR_KEY, '1');
    } catch {
      // Ignore
    }
  };

  return (
    <section
      className="glass-card"
      style={{ padding: 18, marginTop: 22, textAlign: 'left' }}
      aria-label="Quick onboarding tour"
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, marginBottom: 10 }}>
        <span className="pill-tag" style={{ color: 'var(--accent)' }}>New · 2-in-1 Audit Tour</span>
        <button type="button" className="btn btn-ghost" style={{ minHeight: 32, padding: '4px 10px' }} onClick={dismiss}>
          Dismiss ×
        </button>
      </div>
      <div className="grid-3-stack">
        <div style={{ padding: 10, borderRadius: 10, background: 'var(--bg-subtle)' }}>
          <strong>1. Switch Audit Modes</strong>
          <div style={{ fontSize: '0.84rem', color: 'var(--text-slate)', marginTop: 2 }}>
            Toggle between Website Tester and GitHub Doctor right above the search bar.
          </div>
        </div>
        <div style={{ padding: 10, borderRadius: 10, background: 'var(--bg-subtle)' }}>
          <strong>2. Instant Diagnostics &amp; Fix Pack</strong>
          <div style={{ fontSize: '0.84rem', color: 'var(--text-slate)', marginTop: 2 }}>
            Get Core Web Vitals, WCAG 2.2 checks, secret-leak scanning, and copy-paste AI prompts.
          </div>
        </div>
        <div style={{ padding: 10, borderRadius: 10, background: 'var(--bg-subtle)' }}>
          <strong>3. One-Click Safe PRs</strong>
          <div style={{ fontSize: '0.84rem', color: 'var(--text-slate)', marginTop: 2 }}>
            Generate a custom Profile README and open Pull Requests on new branches with your approval.
          </div>
        </div>
      </div>
    </section>
  );
}
