import { Link } from 'react-router-dom';

/**
 * Pricing tier card supporting highlighted "Pro" plan styling.
 */
export default function PricingCard({ name, price, period, description, features, ctaLabel, ctaTo, highlighted = false }) {
  return (
    <article
      className={`card card-interactive ${highlighted ? 'pricing-pro' : ''}`}
      style={{ padding: 26, display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}
    >
      <div>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
          <h2 style={{ margin: 0, fontSize: '1.25rem', fontWeight: 700 }}>{name}</h2>
          {highlighted && (
            <span className="status-badge status-sample">Most popular</span>
          )}
        </div>

        <div style={{ margin: '16px 0 8px', display: 'flex', alignItems: 'baseline', gap: 6 }}>
          <span style={{ fontSize: '2.25rem', fontWeight: 700, letterSpacing: '-0.03em' }}>{price}</span>
          <span style={{ color: 'var(--text-slate)', fontSize: '0.92rem' }}>{period}</span>
        </div>

        <p style={{ margin: '0 0 18px', color: 'var(--text-slate)', fontSize: '0.94rem' }}>{description}</p>

        <ul style={{ listStyle: 'none', margin: '0 0 24px', padding: 0, display: 'flex', flexDirection: 'column', gap: 10 }}>
          {features.map((feat) => (
            <li key={feat} style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: '0.94rem' }}>
              <span style={{ color: 'var(--status-pass)', fontWeight: 700 }} aria-hidden="true">
                ✓
              </span>
              <span>{feat}</span>
            </li>
          ))}
        </ul>
      </div>

      <Link to={ctaTo} className={`btn ${highlighted ? 'btn-primary' : 'btn-secondary'}`} style={{ width: '100%' }}>
        {ctaLabel}
      </Link>
    </article>
  );
}
