/**
 * SEO Check Module
 *
 * PLUG-IN POINT FOR REAL CHECKS (Version 2+):
 * Fetch https://${domain} HTML (e.g., via undici/fetch + cheerio) and parse:
 *   - <title>, <meta name="description">, <h1>..<h3> hierarchy
 *   - <link rel="canonical">, Open Graph <meta property="og:*">
 *   - <script type="application/ld+json"> structured data
 *   - Fetch /robots.txt and /sitemap.xml
 *   - Crawl internal/external <a href> links to detect 4xx/5xx and multi-hop 301/302 chains
 */

export async function runSeoCheck(domain, options = {}) {
  const { scoreOverride } = options;
  const score = typeof scoreOverride === 'number' ? scoreOverride : 91;

  const metrics = {
    isSample: true,
    titleLength: 52,
    metaDescriptionPresent: true,
    h1Count: 1,
    canonicalPresent: true,
    robotsTxtFound: true,
    sitemapFound: true,
    openGraphComplete: true,
    structuredDataFound: true,
    brokenLinksCount: 2,
    redirectHops: 1,
  };

  const issues = [
    {
      id: 'seo-broken-links',
      category: 'seo',
      title: 'Two broken links found',
      status: 'warning',
      explanation: `Two internal links on ${domain} returned a 404 Not Found status (/pricing-old and /docs/getting-started). Dead links frustrate visitors and waste search crawler budget.`,
      howToFix:
        'Update both href attributes to point to the current live pages, or add 301 permanent redirects from the old URLs to their replacements.',
      impact: 'Medium',
      effort: 'Low',
    },
    {
      id: 'seo-redirect-chain',
      category: 'seo',
      title: 'Minor redirect hop detected on http:// to https://',
      status: 'warning',
      explanation:
        'Requests to http://www. redirect through two hops before landing on the canonical URL, adding ~120 ms of extra network delay for crawlers and visitors.',
      howToFix:
        'Configure your DNS or web server so non-canonical hostnames redirect straight to the final https:// URL in a single 301 hop.',
      impact: 'Low',
      effort: 'Low',
    },
    {
      id: 'seo-sitemap-found',
      category: 'seo',
      title: 'Sitemap found',
      status: 'pass',
      explanation: `An XML sitemap was found at https://${domain}/sitemap.xml and referenced cleanly, helping search engines discover all important pages.`,
      howToFix:
        'Keep your sitemap updated automatically whenever new pages are published and submit it in Google Search Console.',
      impact: 'Medium',
      effort: 'Low',
    },
    {
      id: 'seo-meta-descriptions',
      category: 'seo',
      title: 'Meta descriptions present',
      status: 'pass',
      explanation:
        'Your page includes a clear, unique title tag (52 characters) and meta description (144 characters) with well-structured H1/H2 headings.',
      howToFix:
        'Continue keeping titles under 60 characters and descriptions between 120–155 characters so search snippets never get cut off.',
      impact: 'Medium',
      effort: 'Low',
    },
    {
      id: 'seo-canonical-robots-og-schema',
      category: 'seo',
      title: 'Canonical, robots.txt, Open Graph, and structured data verified',
      status: 'pass',
      explanation:
        'Canonical tag points to the preferred URL, robots.txt allows indexing, Open Graph tags are ready for social previews, and JSON-LD structured data is valid.',
      howToFix:
        'Re-validate structured data with Google Rich Results Test whenever you change page templates or product metadata.',
      impact: 'Medium',
      effort: 'Low',
    },
  ];

  return {
    category: 'seo',
    label: 'SEO',
    score,
    note: 'Strong tags and sitemap, with two broken links to clean up.',
    metrics,
    issues,
  };
}
