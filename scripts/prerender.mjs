import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { SEO_TOOL_PAGES, BASE_URL } from '../frontend/src/data/seoToolsData.js';
import { BLOG_ARTICLES } from '../frontend/src/data/blogArticles.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');
const DIST_DIR = path.join(ROOT_DIR, 'frontend', 'dist');

function escapeHtml(value = '') {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function buildNavHtml() {
  return `
  <a href="#main-content" class="skip-link">Skip to main content</a>
  <header class="navbar">
    <div class="container navbar-inner">
      <a href="/" class="brand-logo" style="font-weight:700;text-decoration:none;color:inherit;">BugBuster Lab</a>
      <nav aria-label="Primary navigation" style="display:flex;flex-wrap:wrap;gap:14px;align-items:center;">
        <a href="/website-speed-test">Speed Test</a>
        <a href="/seo-checker">SEO Checker</a>
        <a href="/accessibility-checker-wcag">WCAG 2.2</a>
        <a href="/website-security-scanner">Security</a>
        <a href="/github-profile-analyzer">GitHub Doctor</a>
        <a href="/blog">Blog</a>
        <a href="/docs">API &amp; Docs</a>
      </nav>
    </div>
  </header>`;
}

function buildFooterHtml() {
  return `
  <footer class="footer">
    <div class="container footer-grid">
      <p>BugBuster Lab — Scan, explain, fix. Real-time Website Tester &amp; GitHub Doctor with Beginner and Expert modes.</p>
      <div class="footer-links" style="display:flex;flex-wrap:wrap;gap:12px;">
        <a href="/website-speed-test">Speed Test</a>
        <a href="/seo-checker">SEO Checker</a>
        <a href="/accessibility-checker-wcag">WCAG 2.2</a>
        <a href="/website-security-scanner">Security Scanner</a>
        <a href="/github-profile-analyzer">GitHub Analyzer</a>
        <a href="/broken-link-checker">Broken Links</a>
        <a href="/blog">Blog</a>
        <a href="/docs">API &amp; Docs</a>
        <a href="/privacy">Privacy</a>
        <a href="/terms">Terms</a>
      </div>
    </div>
  </footer>`;
}

function buildHomeRootHtml() {
  const toolLinks = SEO_TOOL_PAGES.map(
    (t) =>
      `<li><a href="${escapeHtml(t.path)}"><strong>${escapeHtml(t.h1)}</strong></a> — ${escapeHtml(t.description)}</li>`
  ).join('\n');

  const blogLinks = BLOG_ARTICLES.map(
    (a) =>
      `<li><a href="/blog/${escapeHtml(a.slug)}">${escapeHtml(a.title)}</a> — ${escapeHtml(a.excerpt)}</li>`
  ).join('\n');

  return `
  ${buildNavHtml()}
  <main id="main-content" class="container section" style="max-width:960px;margin:24px auto;padding:0 16px;">
    <h1>Website Tester &amp; GitHub Doctor — Scan, Explain, Fix</h1>
    <p>
      BugBuster Lab is a two-in-one developer audit platform built for students, freelancers, founders, and small teams.
      Enter any public URL to inspect Core Web Vitals, technical SEO across 25 pages, WCAG 2.2 accessibility, passive HTTP security headers, and digital carbon footprint—or enter any GitHub username to simulate a 30-second recruiter review, detect masked secret leaks, and open 1-click Pull Request fixes.
    </p>
    <p>
      Switch seamlessly between <strong>Beginner Mode</strong> (plain-English guidance and step-by-step fix checklists) and <strong>Expert Mode</strong> (raw telemetry, WCAG mappings, and copyable React, Next.js, Nginx, Express, and Vercel code snippets), or ask <strong>BugBuster AI</strong> in English or Hindi right inside your report.
    </p>
    <section>
      <h2>Free Website &amp; GitHub Audit Tools</h2>
      <ul>
        ${toolLinks}
      </ul>
    </section>
    <section>
      <h2>Developer Guides &amp; Playbooks</h2>
      <ul>
        ${blogLinks}
      </ul>
    </section>
  </main>
  ${buildFooterHtml()}`;
}

function buildToolRootHtml(tool) {
  const checklistHtml = tool.checklist.map((item) => `<li>${escapeHtml(item)}</li>`).join('\n');
  const sectionsHtml = tool.sections
    .map(
      (sec) => `
      <section>
        <h2>${escapeHtml(sec.heading)}</h2>
        ${sec.paragraphs.map((p) => `<p>${escapeHtml(p)}</p>`).join('\n')}
      </section>`
    )
    .join('\n');
  const faqsHtml = tool.faqs
    .map(
      (f) => `
      <article>
        <h3>${escapeHtml(f.q)}</h3>
        <p>${escapeHtml(f.a)}</p>
      </article>`
    )
    .join('\n');
  const otherLinks = SEO_TOOL_PAGES.filter((p) => p.slug !== tool.slug)
    .map((p) => `<a href="${escapeHtml(p.path)}">${escapeHtml(p.badge)}</a>`)
    .join(' · ');

  return `
  ${buildNavHtml()}
  <main id="main-content" class="container section" style="max-width:960px;margin:24px auto;padding:0 16px;">
    <h1>${escapeHtml(tool.h1)}</h1>
    <p>${escapeHtml(tool.subtitle)}</p>
    <section>
      <h2>What This Audit Checks</h2>
      <ul>${checklistHtml}</ul>
    </section>
    ${sectionsHtml}
    <section>
      <h2>Frequently Asked Questions</h2>
      ${faqsHtml}
    </section>
    <section>
      <h2>Related Tools &amp; Playbooks</h2>
      <p>${otherLinks} · <a href="/blog">Engineering &amp; SEO Guides</a> · <a href="/docs">Public API Docs</a></p>
    </section>
  </main>
  ${buildFooterHtml()}`;
}

function buildBlogIndexRootHtml() {
  const items = BLOG_ARTICLES.map(
    (post) => `
    <article>
      <h2><a href="/blog/${escapeHtml(post.slug)}">${escapeHtml(post.title)}</a></h2>
      <p>${escapeHtml(post.category)} · ${escapeHtml(post.readTime)} · ${escapeHtml(post.publishedDate)}</p>
      <p>${escapeHtml(post.excerpt)}</p>
    </article>`
  ).join('\n');

  return `
  ${buildNavHtml()}
  <main id="main-content" class="container section" style="max-width:960px;margin:24px auto;padding:0 16px;">
    <h1>BugBuster Lab Guides &amp; Playbooks</h1>
    <p>Plain-English engineering guides on Core Web Vitals, WCAG 2.2 accessibility, HTTP security headers, technical SEO, and GitHub portfolio readiness.</p>
    ${items}
  </main>
  ${buildFooterHtml()}`;
}

function buildBlogArticleRootHtml(article) {
  const sectionsHtml = article.sections
    .map(
      (sec) => `
      <section>
        <h2>${escapeHtml(sec.heading)}</h2>
        ${sec.paragraphs.map((p) => `<p>${escapeHtml(p)}</p>`).join('\n')}
        ${sec.code ? `<pre><code>${escapeHtml(sec.code)}</code></pre>` : ''}
      </section>`
    )
    .join('\n');

  return `
  ${buildNavHtml()}
  <main id="main-content" class="container section" style="max-width:880px;margin:24px auto;padding:0 16px;">
    <article>
      <p>${escapeHtml(article.category)} · ${escapeHtml(article.readTime)} · Published ${escapeHtml(article.publishedDate)}</p>
      <h1>${escapeHtml(article.title)}</h1>
      <p>${escapeHtml(article.description)}</p>
      ${sectionsHtml}
      <p><a href="${escapeHtml(article.relatedToolPath)}">${escapeHtml(article.relatedToolLabel)}</a> · <a href="/blog">All BugBuster Guides</a></p>
    </article>
  </main>
  ${buildFooterHtml()}`;
}

function buildDocsRootHtml() {
  return `
  ${buildNavHtml()}
  <main id="main-content" class="container section" style="max-width:920px;margin:24px auto;padding:0 16px;">
    <h1>BugBuster API, CLI &amp; GitHub Action</h1>
    <p>Integrate automated Website Audits and GitHub Doctor checks into your CI/CD workflows using REST API v1 endpoints (/api/v1/scan/website and /api/v1/scan/github) or the CLI (npx bugbuster scan https://your-site.com --threshold 80).</p>
    <h2>Public API Rate Limits</h2>
    <ul>
      <li>Website &amp; GitHub Scans: 45 requests per 15 minutes per IP</li>
      <li>BugBuster AI Chat (/api/chat): 20 requests per minute per IP</li>
      <li>General REST API v1 (/api/v1/*): 120 requests per 15 minutes per IP</li>
    </ul>
  </main>
  ${buildFooterHtml()}`;
}

function renderTemplate(templateHtml, { title, description, pagePath, jsonLd, rootHtml }) {
  const fullUrl = `${BASE_URL}${pagePath}`;
  let out = templateHtml;

  out = out.replace(/<title>[\s\S]*?<\/title>/i, `<title>${escapeHtml(title)}</title>`);
  out = out.replace(
    /<meta\s+name="description"\s+content="[\s\S]*?"\s*\/?>/i,
    `<meta name="description" content="${escapeHtml(description)}" />`
  );
  out = out.replace(
    /<link\s+rel="canonical"\s+href="[^"]*"\s*\/?>/i,
    `<link rel="canonical" href="${escapeHtml(fullUrl)}" />`
  );
  out = out.replace(
    /<meta\s+property="og:title"\s+content="[\s\S]*?"\s*\/?>/i,
    `<meta property="og:title" content="${escapeHtml(title)}" />`
  );
  out = out.replace(
    /<meta\s+property="og:description"\s+content="[\s\S]*?"\s*\/?>/i,
    `<meta property="og:description" content="${escapeHtml(description)}" />`
  );
  out = out.replace(
    /<meta\s+property="og:url"\s+content="[^"]*"\s*\/?>/i,
    `<meta property="og:url" content="${escapeHtml(fullUrl)}" />`
  );
  out = out.replace(
    /<meta\s+name="twitter:title"\s+content="[\s\S]*?"\s*\/?>/i,
    `<meta name="twitter:title" content="${escapeHtml(title)}" />`
  );
  out = out.replace(
    /<meta\s+name="twitter:description"\s+content="[\s\S]*?"\s*\/?>/i,
    `<meta name="twitter:description" content="${escapeHtml(description)}" />`
  );
  out = out.replace(
    /<script\s+type="application\/ld\+json">[\s\S]*?<\/script>/i,
    `<script type="application/ld+json">${JSON.stringify(jsonLd)}</script>`
  );
  out = out.replace(
    /<div id="root">[\s\S]*?<\/body>/i,
    `<div id="root">${rootHtml}</div>\n  </body>`
  );

  return out;
}

export function runPrerender() {
  const indexHtmlPath = path.join(DIST_DIR, 'index.html');
  if (!fs.existsSync(indexHtmlPath)) {
    throw new Error(`Cannot prerender: ${indexHtmlPath} does not exist. Run vite build first.`);
  }
  const baseTemplate = fs.readFileSync(indexHtmlPath, 'utf8');

  const homeJsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      { '@type': 'WebSite', name: 'BugBuster Lab', url: `${BASE_URL}/` },
      {
        '@type': 'Organization',
        name: 'BugBuster Lab',
        url: `${BASE_URL}/`,
        logo: `${BASE_URL}/apple-touch-icon.png`,
      },
      {
        '@type': 'SoftwareApplication',
        name: 'BugBuster Lab',
        applicationCategory: 'DeveloperApplication',
        operatingSystem: 'Web',
        description:
          'Two-in-one Website Tester and GitHub Doctor with Core Web Vitals, SEO, WCAG 2.2 accessibility, passive security checks, BugBuster AI assistant, and 1-click GitHub PR fixes.',
        url: `${BASE_URL}/`,
        offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
      },
    ],
  };

  const routesToWrite = [
    {
      outFile: indexHtmlPath,
      title: 'BugBuster Lab — Website Tester & GitHub Doctor',
      description:
        'Scan any website for Core Web Vitals, SEO, passive security headers & WCAG 2.2 accessibility, or audit your GitHub profile with 1-click PR fixes and BugBuster AI.',
      pagePath: '/',
      jsonLd: homeJsonLd,
      rootHtml: buildHomeRootHtml(),
    },
    ...SEO_TOOL_PAGES.map((tool) => ({
      outFile: path.join(DIST_DIR, tool.slug, 'index.html'),
      title: tool.title,
      description: tool.description,
      pagePath: tool.path,
      jsonLd: {
        '@context': 'https://schema.org',
        '@graph': [
          {
            '@type': 'SoftwareApplication',
            name: tool.h1,
            applicationCategory: 'DeveloperApplication',
            operatingSystem: 'Web',
            url: `${BASE_URL}${tool.path}`,
            description: tool.description,
            offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
          },
          {
            '@type': 'BreadcrumbList',
            itemListElement: [
              { '@type': 'ListItem', position: 1, name: 'Home', item: `${BASE_URL}/` },
              { '@type': 'ListItem', position: 2, name: tool.h1, item: `${BASE_URL}${tool.path}` },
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
      },
      rootHtml: buildToolRootHtml(tool),
    })),
    {
      outFile: path.join(DIST_DIR, 'blog', 'index.html'),
      title: 'Developer SEO, Web Performance & GitHub Guides — BugBuster Lab Blog',
      description:
        'Read plain-English developer guides on fixing LCP, meeting WCAG 2.2, tightening security headers, optimizing GitHub profiles, and ranking on Google.',
      pagePath: '/blog',
      jsonLd: {
        '@context': 'https://schema.org',
        '@graph': [
          {
            '@type': 'Blog',
            name: 'BugBuster Lab Engineering & SEO Guides',
            url: `${BASE_URL}/blog`,
          },
          {
            '@type': 'BreadcrumbList',
            itemListElement: [
              { '@type': 'ListItem', position: 1, name: 'Home', item: `${BASE_URL}/` },
              { '@type': 'ListItem', position: 2, name: 'Blog', item: `${BASE_URL}/blog` },
            ],
          },
        ],
      },
      rootHtml: buildBlogIndexRootHtml(),
    },
    ...BLOG_ARTICLES.map((article) => ({
      outFile: path.join(DIST_DIR, 'blog', article.slug, 'index.html'),
      title: `${article.title} — BugBuster Lab`,
      description: article.description,
      pagePath: `/blog/${article.slug}`,
      jsonLd: {
        '@context': 'https://schema.org',
        '@graph': [
          {
            '@type': 'Article',
            headline: article.title,
            description: article.description,
            datePublished: article.publishedDate,
            author: { '@type': 'Organization', name: 'BugBuster Lab' },
            mainEntityOfPage: `${BASE_URL}/blog/${article.slug}`,
          },
          {
            '@type': 'BreadcrumbList',
            itemListElement: [
              { '@type': 'ListItem', position: 1, name: 'Home', item: `${BASE_URL}/` },
              { '@type': 'ListItem', position: 2, name: 'Blog', item: `${BASE_URL}/blog` },
              { '@type': 'ListItem', position: 3, name: article.title, item: `${BASE_URL}/blog/${article.slug}` },
            ],
          },
        ],
      },
      rootHtml: buildBlogArticleRootHtml(article),
    })),
    {
      outFile: path.join(DIST_DIR, 'docs', 'index.html'),
      title: 'Developer API, CLI & Rate Limits — BugBuster Lab',
      description: 'Free public API documentation, rate limits, CLI, and GitHub Actions CI gate for BugBuster Lab.',
      pagePath: '/docs',
      jsonLd: {
        '@context': 'https://schema.org',
        '@type': 'TechArticle',
        headline: 'BugBuster API, CLI & GitHub Action Documentation',
        url: `${BASE_URL}/docs`,
      },
      rootHtml: buildDocsRootHtml(),
    },
  ];

  for (const route of routesToWrite) {
    fs.mkdirSync(path.dirname(route.outFile), { recursive: true });
    const rendered = renderTemplate(baseTemplate, route);
    fs.writeFileSync(route.outFile, rendered, 'utf8');
  }

  return routesToWrite.length;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const count = runPrerender();
  console.log(`Prerendered ${count} HTML routes into ${DIST_DIR}`);
}
