import PricingCard from '../components/PricingCard.jsx';
import PageHead from '../components/PageHead.jsx';

const PLANS = [
  {
    name: 'Free',
    price: '$0',
    period: 'forever',
    description: 'Great for quick spot-checks on your website and public GitHub profile.',
    features: [
      '3 checks per day (Website + GitHub Quick Scan)',
      'Speed, SEO, Security, Accessibility & GitHub Doctor',
      'Plain-language fixes & copy-as-AI prompts',
      'Sample reports & Fix Pack downloads',
    ],
    ctaLabel: 'Start for free',
    ctaTo: '/',
    highlighted: false,
  },
  {
    name: 'Pro',
    price: '$19',
    period: 'per month',
    description: 'Built for freelancers, founders, and developers shipping every week.',
    features: [
      '100 checks per day (Website + GitHub Deep Scan)',
      'One-click GitHub PR fixes & AI Enhancer Studio',
      'Weekly scheduled monitors & regression alerts',
      'White-label PDF, Markdown, JSON & API keys',
    ],
    ctaLabel: 'Choose Pro',
    ctaTo: '/signup',
    highlighted: true,
  },
  {
    name: 'Business',
    price: '$59',
    period: 'per month',
    description: 'Full monitoring, bulk CSV audits, and agency reporting.',
    features: [
      'Unlimited checks per day & bulk CSV scans',
      'Daily automatic re-tests & CI/CD gates',
      'Team members & shared workspaces',
      'Branded white-label client PDF reports',
    ],
    ctaLabel: 'Get Business',
    ctaTo: '/signup',
    highlighted: false,
  },
];

/**
 * Page 8: Pricing Page (linked from the top bar).
 */
export default function PricingPage() {
  return (
    <div className="container section" style={{ paddingTop: 28 }}>
      <PageHead
        title="Pricing Plans (Free, Pro & Business) — BugBuster Lab"
        description="Start scanning websites free with 3 checks per day, or upgrade to Pro or Business for 100+ daily scans, saved sites, re-tests, and PDF exports."
        path="/pricing"
      />
      <div style={{ textAlign: 'center', maxWidth: 620, margin: '0 auto 32px' }}>
        <span className="hero-badge">Simple, transparent plans</span>
        <h1 style={{ margin: '0 0 10px', fontSize: 'clamp(1.65rem, 4vw, 2.35rem)' }}>
          Pick a plan that fits your release pace
        </h1>
        <p style={{ margin: 0, color: 'var(--text-slate)' }}>
          Start free with 3 daily scans, or upgrade when you want saved sites, scheduled re-tests, and PDF exports.
        </p>
      </div>

      <div className="grid-3-stack">
        {PLANS.map((plan) => (
          <PricingCard key={plan.name} {...plan} />
        ))}
      </div>
    </div>
  );
}
