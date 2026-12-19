import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import PageHead from '../components/PageHead.jsx';
import SeoJsonLd from '../components/SeoJsonLd.jsx';
import { BASE_URL, getSeoToolBySlug, SEO_TOOL_PAGES } from '../data/seoToolsData.js';
import { BLOG_ARTICLES } from '../data/blogArticles.js';
import { validateDomainInput } from '../utils/domain.js';
import { validateGitHubInput } from '../utils/githubUsername.js';
import { hapticTap } from '../utils/native.js';

export default function ToolLandingPage({ toolSlug }) {
  const navigate = useNavigate();
  const tool = getSeoToolBySlug(toolSlug);
  const [inputVal, setInputVal] = useState('');
  const [inputError, setInputError] = useState('');
  const [openFaq, setOpenFaq] = useState(0);

  const jsonLd = useMemo(() => {
    if (!tool) return null;
    const pageUrl = `${BASE_URL}${tool.path}`;
    return {
      '@context': 'https://schema.org',
      '@graph': [
        {
          '@type': 'SoftwareApplication',
          name: tool.h1,
          applicationCategory: 'DeveloperApplication',
          operatingSystem: 'Web',
          url: pageUrl,
          description: tool.description,
          offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
        },
        {
          '@type': 'BreadcrumbList',
          itemListElement: [
            { '@type': 'ListItem', position: 1, name: 'Home', item: `${BASE_URL}/` },
            { '@type': 'ListItem', position: 2, name: tool.h1, item: pageUrl },
          ],
        },
        {
          '@type': 'FAQPage',
          mainEntity: tool.faqs.map((f) => ({
            '@type': 'Question',
            name: f.q,
            acceptedAnswer: { '@type': 'Answer', text: f.a },
          })),
        },
      ],
    };
  }, [tool]);

  if (!tool) return null;

  const handleSubmit = (e) => {
    e.preventDefault();
    hapticTap('medium');
    setInputError('');
    if (tool.mode === 'github') {
      const check = validateGitHubInput(inputVal);
      if (!check.valid) {
        setInputError(check.error);
        return;
      }
      navigate(`/scan/github/${encodeURIComponent(check.username)}`);
      return;
    }
    const check = validateDomainInput(inputVal);
    if (!check.valid) {
      setInputError(check.error);
      return;
    }
    navigate(`/scan/website/${encodeURIComponent(check.domain)}`);
  };

  const otherTools = SEO_TOOL_PAGES.filter((p) => p.slug !== tool.slug);

  return (
    <div className="container section" style={{ maxWidth: 960 }}>
      <PageHead title={tool.title} description={tool.description} path={tool.path} />
      <SeoJsonLd schema={jsonLd} />

      <nav aria-label="Breadcrumb" style={{ marginBottom: 14, fontSize: '0.86rem', color: 'var(--text-slate)' }}>
        <Link to="/" style={{ color: 'var(--accent)', fontWeight: 600 }}>BugBuster Lab</Link>
        <span aria-hidden="true"> / </span>
        <span>{tool.badge}</span>
      </nav>

      {/* Hero + Embedded Live Scanner */}
      <section className="glass-card" style={{ padding: '28px 24px', marginBottom: 24 }}>
        <span className="status-badge status-sample" style={{ marginBottom: 10 }}>
          {tool.badge}
        </span>
        <h1 style={{ margin: '0 0 10px', fontSize: 'clamp(1.65rem, 4.2vw, 2.4rem)', lineHeight: 1.18 }}>
          {tool.h1}
        </h1>
        <p style={{ margin: '0 0 18px', color: 'var(--text-slate)', fontSize: '1.03rem', lineHeight: 1.6 }}>
          {tool.subtitle}
        </p>

        <form onSubmit={handleSubmit} className="scan-form" style={{ margin: 0, maxWidth: '100%' }}>
          <div className="scan-input-row">
            <label htmlFor={`tool-input-${tool.slug}`} className="sr-only">
              {tool.mode === 'github' ? 'GitHub username or profile URL' : 'Website URL'}
            </label>
            <input
              id={`tool-input-${tool.slug}`}
              type="text"
              className={`input-field ${inputError ? 'error' : ''}`}
              value={inputVal}
              onChange={(e) => {
                setInputVal(e.target.value);
                if (inputError) setInputError('');
              }}
              placeholder={tool.placeholder}
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
            />
            <button type="submit" className="btn btn-primary">
              {tool.ctaLabel}
            </button>
          </div>
          {inputError && <p className="field-error-text">{inputError}</p>}

          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8, marginTop: 10 }}>
            <span style={{ fontSize: '0.84rem', color: 'var(--text-slate)' }}>Try sample:</span>
            {tool.sampleChips.map((chip) => (
              <button
                key={chip}
                type="button"
                className="btn btn-secondary"
                style={{ minHeight: 34, padding: '4px 12px', fontSize: '0.82rem' }}
                onClick={() => {
                  hapticTap('light');
                  setInputVal(chip);
                  setInputError('');
                }}
              >
                {chip}
              </button>
            ))}
          </div>
          <p className="permission-notice" style={{ marginTop: 10 }}>
            Passive, non-intrusive checks only. Only scan websites or repositories you own or have permission to audit.
          </p>
        </form>
      </section>

      {/* What gets audited */}
      <section className="card" style={{ padding: 24, marginBottom: 24 }}>
        <h2 style={{ margin: '0 0 12px', fontSize: '1.25rem' }}>What This Audit Checks</h2>
        <ul style={{ margin: 0, paddingLeft: 20, display: 'grid', gap: 8, lineHeight: 1.55 }}>
          {tool.checklist.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      </section>

      {/* 350+ words educational SEO sections */}
      <article className="card" style={{ padding: 24, marginBottom: 24 }}>
        {tool.sections.map((sec) => (
          <section key={sec.heading} style={{ marginBottom: 18 }}>
            <h2 style={{ margin: '0 0 8px', fontSize: '1.22rem' }}>{sec.heading}</h2>
            {sec.paragraphs.map((p, idx) => (
              <p key={idx} style={{ margin: '0 0 10px', color: 'var(--text-slate)', lineHeight: 1.7 }}>
                {p}
              </p>
            ))}
          </section>
        ))}
      </article>

      {/* FAQ Section */}
      <section className="card" style={{ padding: 24, marginBottom: 24 }}>
        <h2 style={{ margin: '0 0 12px', fontSize: '1.25rem' }}>Frequently Asked Questions</h2>
        <div style={{ display: 'grid', gap: 10 }}>
          {tool.faqs.map((f, idx) => {
            const isOpen = openFaq === idx;
            return (
              <div
                key={f.q}
                style={{
                  borderRadius: 12,
                  border: '1px solid var(--border)',
                  background: 'var(--bg-subtle)',
                  overflow: 'hidden',
                }}
              >
                <button
                  type="button"
                  aria-expanded={isOpen}
                  onClick={() => setOpenFaq(isOpen ? -1 : idx)}
                  style={{
                    width: '100%',
                    textAlign: 'left',
                    padding: '12px 16px',
                    background: 'transparent',
                    border: 'none',
                    color: 'var(--text-primary)',
                    fontWeight: 700,
                    fontSize: '0.98rem',
                    cursor: 'pointer',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: 10,
                    minHeight: 44,
                  }}
                >
                  <span>{f.q}</span>
                  <span aria-hidden="true">{isOpen ? '−' : '+'}</span>
                </button>
                {isOpen && (
                  <p style={{ margin: 0, padding: '0 16px 14px', color: 'var(--text-slate)', lineHeight: 1.6 }}>
                    {f.a}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* Internal Linking */}
      <section className="card" style={{ padding: 24 }}>
        <h2 style={{ margin: '0 0 12px', fontSize: '1.15rem' }}>Explore More Free BugBuster Lab Tools &amp; Guides</h2>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 14 }}>
          {otherTools.map((other) => (
            <Link key={other.slug} to={other.path} className="btn btn-secondary" style={{ minHeight: 40, fontSize: '0.85rem' }}>
              {other.badge}
            </Link>
          ))}
          <Link to="/blog" className="btn btn-secondary" style={{ minHeight: 40, fontSize: '0.85rem' }}>
            Engineering &amp; SEO Guides →
          </Link>
          <Link to="/docs" className="btn btn-secondary" style={{ minHeight: 40, fontSize: '0.85rem' }}>
            Public API Docs →
          </Link>
        </div>
        <div style={{ fontSize: '0.88rem', color: 'var(--text-slate)' }}>
          Latest guide:{' '}
          <Link to={`/blog/${BLOG_ARTICLES[0].slug}`} style={{ color: 'var(--accent)', fontWeight: 600 }}>
            {BLOG_ARTICLES[0].title}
          </Link>
        </div>
      </section>
    </div>
  );
}
