import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import HeroIllustration from '../components/HeroIllustration.jsx';
import Faq from '../components/Faq.jsx';
import PageHead from '../components/PageHead.jsx';
import OnboardingTour from '../components/OnboardingTour.jsx';
import { validateDomainInput } from '../utils/domain.js';
import { validateGitHubInput } from '../utils/githubUsername.js';
import { getScanModeSync, setScanMode } from '../utils/secureStorage.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useI18n } from '../context/I18nContext.jsx';
import { hapticTap } from '../utils/native.js';

const TRY_DOMAINS = ['google.com', 'wikipedia.org', 'github.com'];
const TRY_GITHUB_USERS = [
  { label: 'torvalds', value: 'torvalds' },
  { label: 'gaearon', value: 'gaearon' },
  { label: 'sindresorhus', value: 'sindresorhus' },
  { label: 'yourname', value: '' },
];

const FEATURE_CARDS = [
  {
    id: 'speed',
    title: 'Speed',
    desc: 'Measure Core Web Vitals on mobile and desktop, page weight, scripts, and server response time.',
    icon: (
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path d="M13 2L4 14H12L11 22L20 10H12L13 2Z" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
      </svg>
    ),
  },
  {
    id: 'seo',
    title: 'SEO',
    desc: 'Inspect titles, meta descriptions, headings, canonicals, sitemaps, structured data, and broken links.',
    icon: (
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <circle cx="11" cy="11" r="7" stroke="currentColor" strokeWidth="2" />
        <path d="M20 20L16.65 16.65" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
      </svg>
    ),
  },
  {
    id: 'security',
    title: 'Security',
    desc: 'Check SSL validity and expiry, HSTS, CSP, X-Frame-Options headers, and basic DNS health.',
    icon: (
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path
          d="M12 3L19 7V12C19 16.5 16 20 12 21C8 20 5 16.5 5 12V7L12 3Z"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinejoin="round"
        />
      </svg>
    ),
  },
  {
    id: 'traffic',
    title: 'Traffic',
    desc: 'Inspect live Tranco global popularity rank, installed analytics tags, and organic/social readiness.',
    icon: (
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path d="M4 20V14M10 20V8M16 20V11M22 20V4" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
      </svg>
    ),
  },
];

const STATS_ITEMS = [
  { id: 'cats', target: 5, suffix: '', label: 'Test categories', sub: 'Speed, SEO, Security, A11y, Traffic' },
  { id: 'checks', target: 24, suffix: '+', label: 'Checks per scan', sub: 'Each with plain-English fixes' },
  { id: 'time', target: 4, suffix: 's', label: 'Target scan time', sub: 'Instant report breakdown' },
  { id: 'free', target: 3, suffix: '', label: 'Free checks per day', sub: 'No account or install needed' },
];

const SHOWCASE_TOOLS = {
  speed: {
    label: 'Speed',
    title: 'Spot slow assets before visitors bounce',
    description:
      'BugBuster Lab checks mobile and desktop Core Web Vitals, render-blocking scripts, image bloat, and server TTFB — then gives exact steps to shave seconds off load time.',
    checklist: [
      'Mobile & desktop LCP, INP, and CLS metrics',
      'Image weight, script weight, and request breakdown',
      'Copy-ready fixes for hero images and blocking JS',
    ],
  },
  seo: {
    label: 'SEO',
    title: 'Catch invisible ranking blockers early',
    description:
      'From missing meta descriptions to broken internal links and multi-hop redirects, every technical SEO issue is explained in plain language.',
    checklist: [
      'Title tags, meta descriptions, headings & canonicals',
      'robots.txt, XML sitemap, Open Graph & JSON-LD checks',
      'Broken link detection and redirect chain audit',
    ],
  },
  security: {
    label: 'Security',
    title: 'Verify SSL and modern browser protections',
    description:
      'Keep visitor trust intact by verifying TLS certificate expiry, DNS records, and protective HTTP response headers.',
    checklist: [
      'SSL certificate validity and days until expiry',
      'HSTS, Content-Security-Policy, and X-Frame-Options',
      'Basic DNS lookup across A, AAAA, and SPF records',
    ],
  },
  traffic: {
    label: 'Traffic',
    title: 'See real global rank & analytics readiness',
    description:
      'Every scan queries the live Tranco Top-1M ranking and checks your HTML for active analytics scripts, indexability, sitemap, and social share cards.',
    checklist: [
      'Real-time Tranco Top-1M global popularity rank lookup',
      'Detection of GA4, GTM, Plausible, Cloudflare Analytics & more',
      'Live organic indexability, sitemap, and Open Graph checks',
    ],
  },
};

/**
 * Animated count-up stat value that respects prefers-reduced-motion.
 */
function CountUpStat({ target, suffix }) {
  const [value, setValue] = useState(0);

  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (prefersReduced) {
      setValue(target);
      return undefined;
    }

    let frame;
    const duration = 900;
    const start = performance.now();

    const step = (now) => {
      const elapsed = now - start;
      const ratio = Math.min(1, elapsed / duration);
      const eased = 1 - Math.pow(1 - ratio, 3);
      setValue(Math.round(target * eased));
      if (ratio < 1) {
        frame = requestAnimationFrame(step);
      }
    };

    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [target]);

  return (
    <div className="stat-value">
      {value}
      {suffix}
    </div>
  );
}

/**
 * Page 1: BugBuster Lab Landing Page.
 */
export default function LandingPage() {
  const [mode, setMode] = useState(() => getScanModeSync());
  const [domainInput, setDomainInput] = useState('');
  const [githubInput, setGithubInput] = useState('');
  const [domainError, setDomainError] = useState('');
  const [activeTool, setActiveTool] = useState('speed');
  const inputRef = useRef(null);
  const navigate = useNavigate();
  const { quota, isOnline } = useAuth();
  const { t } = useI18n();

  const remaining = quota?.remainingToday ?? 3;
  const dailyLimit = quota?.dailyLimit ?? 3;
  const isGithubMode = mode === 'github';
  const currentValue = isGithubMode ? githubInput : domainInput;

  const handleModeChange = (nextMode) => {
    if (nextMode === mode) return;
    hapticTap('light');
    setMode(nextMode);
    setScanMode(nextMode);
    setDomainError('');
    setTimeout(() => inputRef.current?.focus(), 40);
  };

  const handleScanSubmit = (e) => {
    e.preventDefault();
    if (!isOnline) {
      setDomainError('You are offline. Connect to the internet to run a live scan, or view cached scans in History.');
      return;
    }
    if (remaining <= 0) {
      setDomainError(
        `You have used all ${dailyLimit} free checks for today. Upgrade to Pro for 100 checks/day or try again tomorrow.`
      );
      return;
    }
    if (isGithubMode) {
      const check = validateGitHubInput(githubInput);
      if (!check.valid) {
        hapticTap('light');
        setDomainError(check.error);
        inputRef.current?.focus();
        return;
      }
      hapticTap('medium');
      setDomainError('');
      navigate(`/scan/github/${encodeURIComponent(check.username)}`);
      return;
    }

    const check = validateDomainInput(domainInput);
    if (!check.valid) {
      hapticTap('light');
      setDomainError(check.error);
      inputRef.current?.focus();
      return;
    }
    hapticTap('medium');
    setDomainError('');
    navigate(`/scan/website/${encodeURIComponent(check.domain)}`);
  };

  const handleTryDomain = (domain) => {
    hapticTap('light');
    setDomainInput(domain);
    setDomainError('');
    inputRef.current?.focus();
  };

  const handleTryGitHub = (chip) => {
    hapticTap('light');
    setDomainError('');
    if (chip.value) {
      setGithubInput(chip.value);
    } else {
      setGithubInput('');
    }
    inputRef.current?.focus();
  };

  const focusHeroInput = () => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
    setTimeout(() => inputRef.current?.focus(), 250);
  };

  const toolData = SHOWCASE_TOOLS[activeTool];

  return (
    <div className="container">
      <PageHead
        title="BugBuster Lab — Website Speed, SEO & Security Tester"
        description="Scan any website in real time for speed, SEO, SSL security, accessibility, frontend health, and traffic rank with plain-English fixes and Gemini code."
        path="/"
      />
      {/* Hero Panel */}
      <section className="hero-panel" aria-labelledby="hero-heading">
        <div className="hero-badge">
          Free · {remaining} of {dailyLimit} checks left today
        </div>

        {/* Mode Switch */}
        <div className="mode-switch-wrap">
          <div className="mode-switch" role="tablist" aria-label="Audit mode">
            <button
              type="button"
              role="tab"
              aria-selected={!isGithubMode}
              className={`mode-switch__btn${!isGithubMode ? ' is-active' : ''}`}
              onClick={() => handleModeChange('website')}
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <circle cx="12" cy="12" r="10" />
                <path d="M2 12h20M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z" />
              </svg>
              <span>{t('mode_website')}</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={isGithubMode}
              className={`mode-switch__btn${isGithubMode ? ' is-active' : ''}`}
              onClick={() => handleModeChange('github')}
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                <path fillRule="evenodd" clipRule="evenodd" d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.53 1.032 1.53 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0112 6.844c.85.004 1.705.115 2.504.337 1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.019 10.019 0 0022 12.017C22 6.484 17.522 2 12 2z" />
              </svg>
              <span>{t('mode_github')}</span>
            </button>
          </div>
        </div>

        <h1 id="hero-heading" className="hero-title">
          {isGithubMode ? (
            <>
              {t('hero_github_title_1')} <span className="hero-title-accent">{t('hero_github_title_2')}</span>
            </>
          ) : (
            <>
              {t('hero_website_title_1')} <span className="hero-title-accent">{t('hero_website_title_2')}</span>
            </>
          )}
        </h1>

        <p className="hero-subtitle">
          {isGithubMode ? t('hero_github_sub') : t('hero_website_sub')}
        </p>

        <form className="scan-form" onSubmit={handleScanSubmit} noValidate>
          <label htmlFor="hero-domain-input" className="sr-only">
            {isGithubMode ? 'GitHub username or profile URL' : 'Website address to test'}
          </label>
          <div className="scan-input-row">
            <input
              ref={inputRef}
              id="hero-domain-input"
              type="text"
              value={currentValue}
              onChange={(e) => {
                if (isGithubMode) {
                  setGithubInput(e.target.value);
                } else {
                  setDomainInput(e.target.value);
                }
                if (domainError) setDomainError('');
              }}
              onFocus={() => {
                inputRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
              }}
              placeholder={
                isGithubMode
                  ? 'Enter GitHub username or github.com/username'
                  : 'Enter a web address (e.g. example.com)'
              }
              className={`input-field ${domainError ? 'input-error' : ''}`}
              aria-invalid={Boolean(domainError)}
              aria-describedby={domainError ? 'hero-domain-error' : 'hero-scan-notice'}
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
            />
            <button type="submit" className="btn btn-primary" disabled={!isOnline}>
              {!isOnline
                ? 'Offline — Connect to scan'
                : isGithubMode
                  ? t('btn_diagnose_gh')
                  : t('btn_test_site')}
            </button>
          </div>
          {domainError && (
            <p id="hero-domain-error" role="alert" className="field-error-text" style={{ textAlign: 'left' }}>
              {domainError}
            </p>
          )}
          {remaining <= 0 && !domainError && (
            <p role="status" className="field-error-text" style={{ textAlign: 'left' }}>
              Daily free limit reached ({dailyLimit}/{dailyLimit} used today).{' '}
              <Link to="/pricing" style={{ color: 'var(--accent)', textDecoration: 'underline' }}>
                Upgrade to Pro
              </Link>{' '}
              for 100 checks/day.
            </p>
          )}
          <p id="hero-scan-notice" className="scan-consent-notice">
            {t('consent_notice')}
          </p>
        </form>

        <div className="try-row">
          <span>{t('try_label')}</span>
          {isGithubMode
            ? TRY_GITHUB_USERS.map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  className="try-chip"
                  onClick={() => handleTryGitHub(preset)}
                >
                  {preset.label}
                </button>
              ))
            : TRY_DOMAINS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  className="try-chip"
                  onClick={() => handleTryDomain(preset)}
                >
                  {preset}
                </button>
              ))}
        </div>

        <OnboardingTour />
        <HeroIllustration />
      </section>

      {/* Four Feature Cards */}
      <section className="section" aria-labelledby="features-heading">
        <h2 id="features-heading" style={{ textAlign: 'center', margin: '0 0 8px', fontSize: '1.65rem' }}>
          Everything your site needs to stay fast, visible, and safe
        </h2>
        <p style={{ textAlign: 'center', margin: '0 auto 28px', maxWidth: 560, color: 'var(--text-slate)' }}>
          Every scan checks four core pillars plus accessibility, turning technical signals into clear fixes.
        </p>

        <div className="grid-4-stack">
          {FEATURE_CARDS.map((card) => (
            <article key={card.id} className="card card-interactive feature-card">
              <div className="feature-icon">{card.icon}</div>
              <h3 style={{ margin: '0 0 6px', fontSize: '1.1rem', fontWeight: 700 }}>{card.title}</h3>
              <p style={{ margin: 0, color: 'var(--text-slate)', fontSize: '0.92rem' }}>{card.desc}</p>
            </article>
          ))}
        </div>
      </section>

      {/* Stats Strip with Count-Up Numbers */}
      <section className="section" style={{ paddingTop: 0 }} aria-label="Scanner highlights">
        <div className="grid-4-stack">
          {STATS_ITEMS.map((stat) => (
            <div key={stat.id} className="card card-interactive stat-card">
              <CountUpStat target={stat.target} suffix={stat.suffix} />
              <div className="stat-label">{stat.label}</div>
              <div className="stat-sub">{stat.sub}</div>
            </div>
          ))}
        </div>
      </section>

      {/* Dark "One scan, four tools" Section */}
      <section id="tools" className="section" aria-labelledby="tools-heading">
        <div className="dark-showcase">
          <div style={{ maxWidth: 620 }}>
            <span className="pill-tag" style={{ background: 'rgba(255,255,255,0.08)', color: '#A5B4FC', borderColor: 'rgba(255,255,255,0.16)' }}>
              All-in-one scanner
            </span>
            <h2 id="tools-heading" style={{ margin: '12px 0 8px', fontSize: 'clamp(1.5rem, 3.5vw, 2rem)' }}>
              One scan, four tools
            </h2>
            <p style={{ margin: 0, color: '#CBD5E1' }}>
              Switch between tools below to see what BugBuster Lab checks during each automated website audit.
            </p>
          </div>

          <div className="showcase-grid">
            <div className="showcase-buttons" role="tablist" aria-label="Scanner tools">
              {Object.entries(SHOWCASE_TOOLS).map(([key, item]) => {
                const selected = key === activeTool;
                return (
                  <button
                    key={key}
                    type="button"
                    role="tab"
                    aria-selected={selected}
                    aria-controls={`showcase-panel-${key}`}
                    className="showcase-tab-btn"
                    onClick={() => setActiveTool(key)}
                  >
                    <span>{item.label}</span>
                    <span aria-hidden="true">→</span>
                  </button>
                );
              })}
            </div>

            <div
              id={`showcase-panel-${activeTool}`}
              role="tabpanel"
              className="showcase-panel"
            >
              <h3 style={{ margin: '0 0 10px', fontSize: '1.35rem', color: '#FFFFFF' }}>{toolData.title}</h3>
              <p style={{ margin: 0, color: '#CBD5E1', fontSize: '0.96rem' }}>{toolData.description}</p>
              <ul className="checklist">
                {toolData.checklist.map((item) => (
                  <li key={item}>
                    <span style={{ color: '#4ADE80', fontWeight: 700 }} aria-hidden="true">
                      ✓
                    </span>
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </section>

      {/* FAQ Accordion */}
      <section className="section" aria-labelledby="faq-heading">
        <h2 id="faq-heading" style={{ textAlign: 'center', margin: '0 0 8px', fontSize: '1.65rem' }}>
          Frequently asked questions
        </h2>
        <p style={{ textAlign: 'center', margin: 0, color: 'var(--text-slate)' }}>
          Quick answers about free checks, traffic estimates, and setup.
        </p>
        <Faq />
      </section>

      {/* Specialized SEO Tools & Engineering Guides */}
      <section className="section" aria-labelledby="seo-directory-heading">
        <div className="glass-card" style={{ padding: '24px 22px' }}>
          <h2 id="seo-directory-heading" style={{ margin: '0 0 6px', fontSize: '1.35rem' }}>
            Dedicated Auditors &amp; Developer Guides
          </h2>
          <p style={{ margin: '0 0 14px', color: 'var(--text-slate)', fontSize: '0.94rem' }}>
            Jump straight to a focused scanner or read our practical guides on Core Web Vitals, WCAG 2.2, security headers, and GitHub portfolios.
          </p>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            <Link to="/website-speed-test" className="btn btn-secondary" style={{ minHeight: 40, fontSize: '0.85rem' }}>Website Speed Test</Link>
            <Link to="/seo-checker" className="btn btn-secondary" style={{ minHeight: 40, fontSize: '0.85rem' }}>SEO Checker</Link>
            <Link to="/accessibility-checker-wcag" className="btn btn-secondary" style={{ minHeight: 40, fontSize: '0.85rem' }}>WCAG 2.2 Accessibility</Link>
            <Link to="/website-security-scanner" className="btn btn-secondary" style={{ minHeight: 40, fontSize: '0.85rem' }}>Security Scanner</Link>
            <Link to="/github-profile-analyzer" className="btn btn-secondary" style={{ minHeight: 40, fontSize: '0.85rem' }}>GitHub Profile Analyzer</Link>
            <Link to="/broken-link-checker" className="btn btn-secondary" style={{ minHeight: 40, fontSize: '0.85rem' }}>Broken Link Checker</Link>
            <Link to="/blog" className="btn btn-primary" style={{ minHeight: 40, fontSize: '0.85rem' }}>Read All 5 Guides →</Link>
          </div>
        </div>
      </section>

      {/* Closing Banner */}
      <section className="section" aria-labelledby="closing-heading">
        <div className="closing-banner">
          <h2 id="closing-heading" style={{ margin: '0 0 10px', fontSize: 'clamp(1.6rem, 4vw, 2.2rem)' }}>
            Ready to bust some bugs?
          </h2>
          <p style={{ margin: '0 auto 22px', maxWidth: 500, color: '#CBD5E1' }}>
            Run a free website scan right now and get prioritized, plain-English fixes in seconds.
          </p>
          <button type="button" className="btn btn-dark" onClick={focusHeroInput}>
            Test a website now
          </button>
        </div>
      </section>
    </div>
  );
}
