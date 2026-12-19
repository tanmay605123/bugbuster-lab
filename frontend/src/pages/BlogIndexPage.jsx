import { Link } from 'react-router-dom';
import PageHead from '../components/PageHead.jsx';
import SeoJsonLd from '../components/SeoJsonLd.jsx';
import { BLOG_ARTICLES } from '../data/blogArticles.js';
import { BASE_URL, SEO_TOOL_PAGES } from '../data/seoToolsData.js';

export default function BlogIndexPage() {
  const schema = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'Blog',
        name: 'BugBuster Lab Engineering & SEO Guides',
        url: `${BASE_URL}/blog`,
        description:
          'Practical developer guides on Core Web Vitals, WCAG 2.2 accessibility, HTTP security headers, technical SEO, and building a standout GitHub profile.',
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Home', item: `${BASE_URL}/` },
          { '@type': 'ListItem', position: 2, name: 'Blog', item: `${BASE_URL}/blog` },
        ],
      },
    ],
  };

  return (
    <div className="container section" style={{ maxWidth: 960 }}>
      <PageHead
        title="Developer SEO, Web Performance & GitHub Guides — BugBuster Lab Blog"
        description="Read plain-English developer guides on fixing LCP, meeting WCAG 2.2, tightening security headers, optimizing GitHub profiles, and ranking on Google."
        path="/blog"
      />
      <SeoJsonLd schema={schema} />

      <div style={{ marginBottom: 24 }}>
        <span className="status-badge status-sample" style={{ marginBottom: 10 }}>
          Engineering &amp; Growth Playbooks
        </span>
        <h1 style={{ margin: '0 0 8px', fontSize: 'clamp(1.7rem, 4vw, 2.3rem)' }}>
          BugBuster Lab Guides &amp; Playbooks
        </h1>
        <p style={{ margin: 0, color: 'var(--text-slate)', fontSize: '1rem', lineHeight: 1.6 }}>
          Clear, code-backed tutorials written for students, freelancers, and product engineers shipping faster, safer web apps and stronger GitHub portfolios.
        </p>
      </div>

      <div style={{ display: 'grid', gap: 16, marginBottom: 28 }}>
        {BLOG_ARTICLES.map((post) => (
          <article key={post.slug} className="card card-interactive" style={{ padding: 22 }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 8 }}>
              <span className="pill-tag">{post.category}</span>
              <span className="pill-tag">{post.readTime}</span>
              <span className="pill-tag">{post.publishedDate}</span>
            </div>
            <h2 style={{ margin: '0 0 8px', fontSize: '1.28rem' }}>
              <Link to={`/blog/${post.slug}`} style={{ color: 'var(--text-primary)', textDecoration: 'none' }}>
                {post.title}
              </Link>
            </h2>
            <p style={{ margin: '0 0 14px', color: 'var(--text-slate)', lineHeight: 1.6 }}>
              {post.excerpt}
            </p>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
              <Link to={`/blog/${post.slug}`} className="btn btn-primary" style={{ minHeight: 40, fontSize: '0.88rem' }}>
                Read article →
              </Link>
              <Link to={post.relatedToolPath} className="btn btn-secondary" style={{ minHeight: 40, fontSize: '0.88rem' }}>
                {post.relatedToolLabel}
              </Link>
            </div>
          </article>
        ))}
      </div>

      <section className="card" style={{ padding: 22 }}>
        <h2 style={{ margin: '0 0 12px', fontSize: '1.15rem' }}>Free Audit Tools</h2>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          {SEO_TOOL_PAGES.map((tool) => (
            <Link key={tool.slug} to={tool.path} className="btn btn-secondary" style={{ minHeight: 40, fontSize: '0.85rem' }}>
              {tool.badge}
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}
