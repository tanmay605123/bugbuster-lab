import { fetchPageSnapshot, resolveDomainDns } from '../utils/fetcher.js';
import { runSpeedCheck } from './speed.js';
import { runSeoCheck } from './seo.js';
import { runSecurityCheck } from './security.js';
import { runAccessibilityCheck } from './accessibility.js';
import { runFrontendCheck } from './frontend.js';
import { runTrafficCheck } from './traffic.js';

function buildFixPack(domain, finalUrl, seoMetrics, socialPreview) {
  const origin = (() => {
    try {
      return new URL(finalUrl).origin;
    } catch {
      return `https://${domain}`;
    }
  })();

  const title = (socialPreview?.title || domain).replace(/"/g, '&quot;');
  const desc = (socialPreview?.description || `${domain} — official website.`).replace(/"/g, '&quot;');

  return {
    'vercel.json': JSON.stringify(
      {
        headers: [
          {
            source: '/(.*)',
            headers: [
              { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains; preload' },
              { key: 'X-Frame-Options', value: 'DENY' },
              { key: 'X-Content-Type-Options', value: 'nosniff' },
              { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
              { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
              {
                key: 'Content-Security-Policy',
                value: "default-src 'self'; img-src 'self' https: data:; style-src 'self' 'unsafe-inline'; script-src 'self'; object-src 'none'; frame-ancestors 'none'",
              },
            ],
          },
        ],
      },
      null,
      2
    ),
    'robots.txt': `User-agent: *\nAllow: /\n\nSitemap: ${origin}/sitemap.xml\n`,
    'sitemap.xml': `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n  <url>\n    <loc>${origin}/</loc>\n    <changefreq>weekly</changefreq>\n    <priority>1.0</priority>\n  </url>\n</urlset>\n`,
    'meta-tags.html': `<meta charset="UTF-8" />\n<meta name="viewport" content="width=device-width, initial-scale=1.0" />\n<title>${title}</title>\n<meta name="description" content="${desc}" />\n<link rel="canonical" href="${origin}/" />\n<meta property="og:type" content="website" />\n<meta property="og:title" content="${title}" />\n<meta property="og:description" content="${desc}" />\n<meta property="og:url" content="${origin}/" />\n<meta name="twitter:card" content="summary_large_image" />\n`,
    'schema.jsonld': JSON.stringify(
      {
        '@context': 'https://schema.org',
        '@type': 'WebSite',
        name: title,
        url: origin,
        description: desc,
      },
      null,
      2
    ),
    'security.txt': `Contact: mailto:security@${domain}\nExpires: ${new Date(Date.now() + 365 * 86400_000).toISOString()}\nPreferred-Languages: en\nCanonical: ${origin}/.well-known/security.txt\n`,
  };
}

function attachStackFixes(issue, domain) {
  const id = issue.id || '';
  if (id === 'sec-headers' || id === 'sec-isolation-headers') {
    return {
      'React/Vite': '// Add headers in vercel.json or netlify.toml for static Vite builds',
      'Next.js': `// next.config.js\nasync headers() { return [{ source: '/(.*)', headers: [{ key: 'X-Frame-Options', value: 'DENY' }, { key: 'X-Content-Type-Options', value: 'nosniff' }] }]; }`,
      Express: `import helmet from 'helmet';\napp.use(helmet({ contentSecurityPolicy: true, hsts: { maxAge: 63072000, preload: true } }));`,
      Nginx: `add_header Strict-Transport-Security "max-age=63072000; includeSubDomains; preload" always;\nadd_header X-Frame-Options "DENY" always;\nadd_header X-Content-Type-Options "nosniff" always;\nadd_header Referrer-Policy "strict-origin-when-cross-origin" always;`,
      Vercel: `{ "headers": [{ "source": "/(.*)", "headers": [{ "key": "X-Frame-Options", "value": "DENY" }, { "key": "X-Content-Type-Options", "value": "nosniff" }] }] }`,
      Netlify: `[[headers]]\n  for = "/*"\n  [headers.values]\n    X-Frame-Options = "DENY"\n    X-Content-Type-Options = "nosniff"`,
      WordPress: `# Add to .htaccess\nHeader always set X-Frame-Options "DENY"\nHeader always set X-Content-Type-Options "nosniff"`,
    };
  }
  if (id.startsWith('seo-')) {
    return {
      'React/Vite': `// index.html\n<title>${domain} — Fast, Modern App</title>\n<meta name="description" content="Clear 120-155 char summary." />\n<link rel="canonical" href="https://${domain}/" />`,
      'Next.js': `export const metadata = { title: '${domain}', description: 'Clear summary', alternates: { canonical: 'https://${domain}/' } };`,
      Express: `res.setHeader('Link', '<https://${domain}/>; rel="canonical"');`,
      Nginx: `# Serve /robots.txt and /sitemap.xml from root public directory`,
      Vercel: `// Place robots.txt & sitemap.xml in public/ so Vercel serves them at /robots.txt`,
      Netlify: `# Place robots.txt & sitemap.xml in publish directory`,
      WordPress: `// Configure Yoast SEO or RankMath for canonical URLs, XML sitemaps, and Open Graph tags`,
    };
  }
  return {
    'React/Vite': `// ${issue.howToFix}`,
    'Next.js': `// Use next/image, next/font, and metadata API to resolve: ${issue.title}`,
    Express: `// Enable compression() and Cache-Control middleware for static assets`,
    Nginx: `gzip on;\nbrotli on;\nexpires 7d;`,
    Vercel: `// Configure caching & headers in vercel.json`,
    Netlify: `// Configure caching & headers in netlify.toml`,
    WordPress: `// Use WP Rocket / Cloudflare edge caching and WebP image optimization`,
  };
}

/**
 * Runs a 100% real-time live scan against the target domain.
 */
export async function runWebsiteScan(domain) {
  const [dnsResult, snapshot] = await Promise.all([
    resolveDomainDns(domain),
    fetchPageSnapshot(domain),
  ]);

  const [speed, seo, security, frontend, accessibility] = await Promise.all([
    runSpeedCheck(snapshot),
    runSeoCheck(snapshot),
    runSecurityCheck(snapshot, dnsResult),
    runFrontendCheck(snapshot),
    runAccessibilityCheck(snapshot),
  ]);

  const traffic = await runTrafficCheck(snapshot, seo);

  const categoryScores = {
    performance: speed.score,
    seo: seo.score,
    security: security.score,
    frontend: frontend.score,
    accessibility: accessibility.score,
    traffic: traffic.score,
  };

  const overallScore = Math.round(
    speed.score * 0.25 +
      seo.score * 0.25 +
      security.score * 0.2 +
      frontend.score * 0.15 +
      accessibility.score * 0.15
  );

  const IMPACT_PTS = { High: 7, Medium: 4, Low: 2 };
  const EFFORT_DIV = { Low: 1, Medium: 1.5, High: 2.5 };

  const issues = [
    ...speed.issues,
    ...seo.issues,
    ...security.issues,
    ...frontend.issues,
    ...accessibility.issues,
    ...traffic.issues,
  ].map((issue) => {
    const basePts = IMPACT_PTS[issue.impact] || 4;
    const estimatedPoints =
      issue.status === 'fail' ? basePts + 2 : issue.status === 'warning' ? basePts : 0;
    return {
      ...issue,
      estimatedPoints,
      stackSnippets: attachStackFixes(issue, domain),
    };
  });

  const actionable = issues.filter((i) => i.status === 'fail' || i.status === 'warning');
  const top5Fixes = [...actionable]
    .sort(
      (a, b) =>
        b.estimatedPoints / (EFFORT_DIV[b.effort] || 1.5) -
        a.estimatedPoints / (EFFORT_DIV[a.effort] || 1.5)
    )
    .slice(0, 5)
    .map((i) => ({
      id: i.id,
      title: i.title,
      category: i.category,
      impact: i.impact,
      effort: i.effort,
      estimatedPoints: i.estimatedPoints,
      howToFix: i.howToFix,
    }));

  const secGaps = security.issues.filter((i) => i.status === 'fail' || i.status === 'warning').length;
  const speedMood = speed.score >= 85 ? 'fast' : speed.score >= 65 ? 'moderately fast' : 'slow';
  const plainSummary = `${domain} is ${speedMood} (${speed.score}/100) with ${secGaps} security gap${secGaps === 1 ? '' : 's'} and ${actionable.length} total item${actionable.length === 1 ? '' : 's'} to improve.`;

  const categories = {
    performance: { label: speed.label, score: speed.score, note: speed.note },
    seo: { label: seo.label, score: seo.score, note: seo.note },
    security: { label: security.label, score: security.score, note: security.note },
    frontend: { label: frontend.label, score: frontend.score, note: frontend.note },
    accessibility: {
      label: accessibility.label,
      score: accessibility.score,
      note: accessibility.note,
    },
    traffic: { label: traffic.label, score: traffic.score, note: traffic.note },
  };

  const metrics = {
    performance: speed.metrics,
    seo: seo.metrics,
    security: security.metrics,
    frontend: frontend.metrics,
    accessibility: accessibility.metrics,
    traffic: traffic.metrics,
  };

  const fixPack = buildFixPack(domain, snapshot.finalUrl, seo.metrics, traffic.metrics?.socialPreview);

  return {
    mode: 'website',
    domain,
    finalUrl: snapshot.finalUrl,
    httpStatus: snapshot.statusCode,
    isSample: false,
    testedAt: new Date().toISOString(),
    overallScore,
    plainSummary,
    top5Fixes,
    categoryScores,
    categories,
    metrics,
    fixPack,
    issues,
  };
}
