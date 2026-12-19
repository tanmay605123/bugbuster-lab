import { Link, useParams } from 'react-router-dom';
import PageHead from '../components/PageHead.jsx';
import SeoJsonLd from '../components/SeoJsonLd.jsx';
import { BLOG_ARTICLES, getBlogArticleBySlug } from '../data/blogArticles.js';
import { BASE_URL } from '../data/seoToolsData.js';

export default function BlogArticlePage() {
  const { slug } = useParams();
  const article = getBlogArticleBySlug(slug);

  if (!article) {
    return (
      <div className="container section" style={{ maxWidth: 620, textAlign: 'center' }}>
        <div className="card" style={{ padding: 28 }}>
          <h1 style={{ margin: '0 0 8px' }}>Article not found</h1>
          <p style={{ color: 'var(--text-slate)' }}>Browse all developer guides and audit playbooks in our blog.</p>
          <Link to="/blog" className="btn btn-primary">
            Back to Blog
          </Link>
        </div>
      </div>
    );
  }

  const pageUrl = `${BASE_URL}/blog/${article.slug}`;
  const schema = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'Article',
        headline: article.title,
        description: article.description,
        datePublished: article.publishedDate,
        author: { '@type': 'Organization', name: 'BugBuster Lab' },
        publisher: {
          '@type': 'Organization',
          name: 'BugBuster Lab',
          logo: { '@type': 'ImageObject', url: `${BASE_URL}/apple-touch-icon.png` },
        },
        mainEntityOfPage: pageUrl,
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Home', item: `${BASE_URL}/` },
          { '@type': 'ListItem', position: 2, name: 'Blog', item: `${BASE_URL}/blog` },
          { '@type': 'ListItem', position: 3, name: article.title, item: pageUrl },
        ],
      },
    ],
  };

  const related = BLOG_ARTICLES.filter((a) => a.slug !== article.slug).slice(0, 3);

  return (
    <div className="container section" style={{ maxWidth: 880 }}>
      <PageHead
        title={`${article.title} — BugBuster Lab`}
        description={article.description}
        path={`/blog/${article.slug}`}
      />
      <SeoJsonLd schema={schema} />

      <nav aria-label="Breadcrumb" style={{ marginBottom: 14, fontSize: '0.86rem', color: 'var(--text-slate)' }}>
        <Link to="/" style={{ color: 'var(--accent)', fontWeight: 600 }}>Home</Link>
        <span aria-hidden="true"> / </span>
        <Link to="/blog" style={{ color: 'var(--accent)', fontWeight: 600 }}>Blog</Link>
        <span aria-hidden="true"> / </span>
        <span>{article.category}</span>
      </nav>

      <article className="card" style={{ padding: '28px 24px', marginBottom: 24 }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 10 }}>
          <span className="status-badge status-sample">{article.category}</span>
          <span className="pill-tag">{article.readTime}</span>
          <span className="pill-tag">Published {article.publishedDate}</span>
        </div>

        <h1 style={{ margin: '0 0 12px', fontSize: 'clamp(1.6rem, 4vw, 2.25rem)', lineHeight: 1.2 }}>
          {article.title}
        </h1>
        <p style={{ margin: '0 0 22px', color: 'var(--text-slate)', fontSize: '1.05rem', lineHeight: 1.65 }}>
          {article.description}
        </p>

        {article.sections.map((sec) => (
          <section key={sec.heading} style={{ marginBottom: 22 }}>
            <h2 style={{ margin: '0 0 10px', fontSize: '1.3rem' }}>{sec.heading}</h2>
            {sec.paragraphs.map((p, idx) => (
              <p key={idx} style={{ margin: '0 0 12px', lineHeight: 1.75, color: 'var(--text-slate)' }}>
                {p}
              </p>
            ))}
            {sec.code && <pre className="code-block">{sec.code}</pre>}
          </section>
        ))}

        <div
          style={{
            marginTop: 24,
            padding: 20,
            borderRadius: 14,
            background: 'var(--accent-soft)',
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
          }}
        >
          <div>
            <div style={{ fontWeight: 700, fontSize: '1.02rem' }}>Ready to check your own site or profile?</div>
            <div style={{ fontSize: '0.88rem', color: 'var(--text-slate)' }}>
              Run a live BugBuster Lab scan with plain-English and copy-paste fixes.
            </div>
          </div>
          <Link to={article.relatedToolPath} className="btn btn-primary" style={{ minHeight: 44 }}>
            {article.relatedToolLabel} →
          </Link>
        </div>
      </article>

      <section className="card" style={{ padding: 22 }}>
        <h2 style={{ margin: '0 0 12px', fontSize: '1.15rem' }}>Related Developer Guides</h2>
        <div style={{ display: 'grid', gap: 10 }}>
          {related.map((item) => (
            <Link
              key={item.slug}
              to={`/blog/${item.slug}`}
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: 10,
                padding: '10px 14px',
                borderRadius: 10,
                background: 'var(--bg-subtle)',
                textDecoration: 'none',
                color: 'var(--text-primary)',
                fontWeight: 600,
              }}
            >
              <span>{item.title}</span>
              <span aria-hidden="true">→</span>
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}
