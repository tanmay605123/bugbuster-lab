import { fetchWithTimeout } from '../utils/fetcher.js';

const STOP_WORDS = new Set([
  'the', 'and', 'for', 'that', 'with', 'this', 'you', 'your', 'are', 'from', 'have',
  'not', 'but', 'all', 'can', 'our', 'more', 'will', 'about', 'what', 'when', 'how',
  'into', 'out', 'has', 'was', 'were', 'been', 'their', 'they', 'them', 'who', 'use',
]);

function computeKeywordAndReadability($) {
  const clone = $('body').clone();
  clone.find('script, style, noscript').remove();
  const text = clone.text().replace(/\s+/g, ' ').trim();
  const words = text.toLowerCase().match(/[a-z]{3,}/g) || [];
  const freq = {};
  for (const w of words) {
    if (STOP_WORDS.has(w)) continue;
    freq[w] = (freq[w] || 0) + 1;
  }
  const topKeywords = Object.entries(freq)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 10)
    .map(([word, count]) => ({
      word,
      count,
      densityPct: words.length ? Number(((count / words.length) * 100).toFixed(1)) : 0,
    }));

  const sentences = Math.max(1, (text.match(/[.!?]+/g) || []).length);
  const totalWords = Math.max(1, (text.match(/\b\w+\b/g) || []).length);
  const syllables = Math.max(totalWords, (text.toLowerCase().match(/[aeiouy]{1,2}/g) || []).length);
  const flesch = Math.max(
    0,
    Math.min(100, Math.round(206.835 - 1.015 * (totalWords / sentences) - 84.6 * (syllables / totalWords)))
  );

  if (brokenInternalCount > 0) {
    score -= Math.min(10, brokenInternalCount * 4);
    issues.push({
      id: 'seo-broken-internal',
      category: 'seo',
      title: `${brokenInternalCount} broken internal link(s) (4xx/5xx) across crawled pages`,
      status: 'warning',
      explanation: `Crawled ${crawledPagesCount} internal URLs on ${domain} and found ${brokenInternalCount} returning HTTP error status codes.`,
      howToFix: 'Update or redirect dead internal URLs (301/410) so crawlers and visitors never hit 404 dead ends.',
      impact: 'Medium',
      effort: 'Low',
    });
  }

  return { topKeywords, readabilityScore: flesch, wordCount: totalWords };
}

async function checkLinkStatus(url) {
  try {
    let res = await fetchWithTimeout(url, { method: 'HEAD', redirect: 'follow' }, 3000);
    if (res.status === 405 || res.status === 501) {
      res = await fetchWithTimeout(url, { method: 'GET', redirect: 'follow' }, 3000);
    }
    try {
      await res.arrayBuffer();
    } catch {
      // Ignore drain
    }
    // 403/429 often come from anti-bot rules on external sites; only flag true 404/410/5xx as broken
    const isBroken = res.status === 404 || res.status === 410 || res.status >= 500;
    if (brokenInternalCount > 0) {
    score -= Math.min(10, brokenInternalCount * 4);
    issues.push({
      id: 'seo-broken-internal',
      category: 'seo',
      title: `${brokenInternalCount} broken internal link(s) (4xx/5xx) across crawled pages`,
      status: 'warning',
      explanation: `Crawled ${crawledPagesCount} internal URLs on ${domain} and found ${brokenInternalCount} returning HTTP error status codes.`,
      howToFix: 'Update or redirect dead internal URLs (301/410) so crawlers and visitors never hit 404 dead ends.',
      impact: 'Medium',
      effort: 'Low',
    });
  }

  return { url, status: res.status, isBroken };
  } catch (err) {
    if (brokenInternalCount > 0) {
    score -= Math.min(10, brokenInternalCount * 4);
    issues.push({
      id: 'seo-broken-internal',
      category: 'seo',
      title: `${brokenInternalCount} broken internal link(s) (4xx/5xx) across crawled pages`,
      status: 'warning',
      explanation: `Crawled ${crawledPagesCount} internal URLs on ${domain} and found ${brokenInternalCount} returning HTTP error status codes.`,
      howToFix: 'Update or redirect dead internal URLs (301/410) so crawlers and visitors never hit 404 dead ends.',
      impact: 'Medium',
      effort: 'Low',
    });
  }

  return { url, status: 0, isBroken: false, error: err?.message || 'Timeout' };
  }
}

/**
 * Live SEO Check Module.
 * Parses the fetched HTML DOM with cheerio and makes live HTTP requests to
 * /robots.txt, /sitemap.xml, and up to 10 page links to detect real broken URLs.
 */
export async function runSeoCheck(snapshot) {
  const { domain, $, finalUrl, redirectChain } = snapshot;
  const origin = new URL(finalUrl).origin;

  const title = $('title').first().text().trim();
  const metaDesc = ($('meta[name="description"]').attr('content') || '').trim();
  const h1Count = $('h1').length;
  const canonical = ($('link[rel="canonical"]').attr('href') || '').trim();
  const robotsMeta = ($('meta[name="robots"]').attr('content') || '').toLowerCase();
  const ogTitle = ($('meta[property="og:title"]').attr('content') || '').trim();
  const ogDesc = ($('meta[property="og:description"]').attr('content') || '').trim();
  const ogImage = ($('meta[property="og:image"]').attr('content') || '').trim();
  const twitterCard = ($('meta[name="twitter:card"]').attr('content') || '').trim();
  const hreflangCount = $('link[rel="alternate"][hreflang]').length;
  const manifestHref = ($('link[rel="manifest"]').attr('href') || '').trim();
  const hasFavicon = $('link[rel="icon"], link[rel="shortcut icon"], link[rel="apple-touch-icon"]').length > 0;

  const headingMap = $('h1, h2, h3, h4, h5, h6')
    .toArray()
    .slice(0, 24)
    .map((el) => ({
      level: el.tagName.toLowerCase(),
      text: $(el).text().replace(/\s+/g, ' ').trim().slice(0, 90),
    }))
    .filter((h) => h.text);

  const totalImgs = $('img').length;
  const imgsWithAlt = $('img[alt]').length;
  const imageAltCoveragePct = totalImgs > 0 ? Math.round((imgsWithAlt / totalImgs) * 100) : 100;

  const { topKeywords, readabilityScore, wordCount } = computeKeywordAndReadability($);

  const jsonLdTags = $('script[type="application/ld+json"]').toArray();
  let validJsonLdCount = 0;
  for (const tag of jsonLdTags) {
    try {
      JSON.parse($(tag).html() || '');
      validJsonLdCount += 1;
    } catch {
      // Ignore invalid JSON-LD block
    }
  }

  // Fetch /robots.txt in real time
  let robotsTxtFound = false;
  let robotsTxtStatus = 0;
  let sitemapFromRobots = null;
  try {
    const robotsRes = await fetchWithTimeout(`${origin}/robots.txt`, { redirect: 'follow' }, 3000);
    robotsTxtStatus = robotsRes.status;
    if (robotsRes.ok) {
      const txt = await robotsRes.text();
      if (txt.trim().length > 0 && !/<!doctype html/i.test(txt)) {
        robotsTxtFound = true;
        const match = txt.match(/^sitemap:\s*(\S+)/im);
        if (match) sitemapFromRobots = match[1].trim();
      }
    }
  } catch {
    // robots.txt unavailable
  }

  // Fetch /sitemap.xml (or URL declared in robots.txt) in real time
  const sitemapTarget = sitemapFromRobots || `${origin}/sitemap.xml`;
  let sitemapFound = false;
  let sitemapStatus = 0;
  try {
    const smRes = await fetchWithTimeout(sitemapTarget, { redirect: 'follow' }, 3000);
    sitemapStatus = smRes.status;
    if (smRes.ok) {
      const xml = await smRes.text();
      if (/<(urlset|sitemapindex)\b/i.test(xml)) {
        sitemapFound = true;
      }
    }
  } catch {
    // sitemap unavailable
  }

  // Extract up to 10 unique internal/external links and probe their live HTTP status
  const linkCandidates = [];
  for (const anchor of $('a[href]').toArray()) {
    const href = (anchor.attribs?.href || '').trim();
    if (!href || href.startsWith('#') || /^(mailto:|tel:|javascript:)/i.test(href)) continue;
    try {
      const resolved = new URL(href, finalUrl).toString();
      if (/^https?:\/\//i.test(resolved) && !linkCandidates.includes(resolved)) {
        linkCandidates.push(resolved);
      }
    } catch {
      // Ignore invalid URL
    }
    if (linkCandidates.length >= 10) break;
  }

  const linkChecks = await Promise.all(linkCandidates.map(checkLinkStatus));
  const brokenLinks = linkChecks.filter((l) => l.isBroken);

  const internalLinks = linkCandidates.filter((u) => {
    try {
      return new URL(u).hostname === new URL(finalUrl).hostname;
    } catch {
      return false;
    }
  });
  const externalLinksCount = linkCandidates.length - internalLinks.length;

  // Same-domain crawl (up to 25 total pages including homepage) for duplicate meta & 404 detection
  let duplicateTitlesCount = 0;
  let duplicateDescsCount = 0;
  let brokenInternalCount = 0;
  let crawledPagesCount = 1;
  const seenTitles = new Set(title ? [title.toLowerCase()] : []);
  const seenDescs = new Set(metaDesc ? [metaDesc.toLowerCase()] : []);

  const crawlTargets = Array.from(new Set(internalLinks.filter((u) => u !== finalUrl))).slice(0, 24);
  const crawlDeadline = Date.now() + 3500;
  for (let i = 0; i < crawlTargets.length && Date.now() < crawlDeadline; i += 6) {
    const batch = crawlTargets.slice(i, i + 6);
    await Promise.allSettled(
      batch.map(async (pageUrl) => {
        try {
          const res = await fetchWithTimeout(pageUrl, { redirect: 'follow' }, 1600);
          if (res.status >= 400) {
            brokenInternalCount += 1;
            crawledPagesCount += 1;
            return;
          }
          if (!res.ok) return;
          const cType = res.headers.get('content-type') || '';
          if (!cType.includes('text/html')) return;
          const pageHtml = (await res.text()).slice(0, 120_000);
          crawledPagesCount += 1;
          const tMatch = pageHtml.match(/<title[^>]*>([^<]+)<\/title>/i);
          const dMatch = pageHtml.match(/<meta[^>]+name=["']description["'][^>]+content=["']([^"']+)["']/i);
          const tVal = tMatch ? tMatch[1].trim().toLowerCase() : '';
          const dVal = dMatch ? dMatch[1].trim().toLowerCase() : '';
          if (tVal) {
            if (seenTitles.has(tVal)) duplicateTitlesCount += 1;
            seenTitles.add(tVal);
          }
          if (dVal) {
            if (seenDescs.has(dVal)) duplicateDescsCount += 1;
            seenDescs.add(dVal);
          }
        } catch {
          // Ignore subpage crawl timeout
        }
      })
    );
  }

  let score = 100;
  const issues = [];

  // 1. Title tag
  if (!title) {
    score -= 18;
    issues.push({
      id: 'seo-title',
      category: 'seo',
      title: 'Missing <title> tag',
      status: 'fail',
      explanation: `No <title> tag was found on ${domain}. Search engines rely on the page title as the main clickable headline in search results.`,
      howToFix: 'Add a unique, descriptive <title> (30–60 characters) inside <head>.',
      impact: 'High',
      effort: 'Low',
    });
  } else if (title.length < 20 || title.length > 65) {
    score -= 6;
    issues.push({
      id: 'seo-title',
      category: 'seo',
      title: `Title length is ${title.length} characters (aim for 30–60)`,
      status: 'warning',
      explanation: `Detected title "${title.slice(0, 75)}${title.length > 75 ? '…' : ''}" (${title.length} chars). Titles over ~60 characters often get truncated in search results.`,
      howToFix: 'Tighten your <title> tag to 30–60 characters with primary keywords near the front.',
      impact: 'Medium',
      effort: 'Low',
    });
  } else {
    issues.push({
      id: 'seo-title',
      category: 'seo',
      title: `Title tag present (${title.length} characters)`,
      status: 'pass',
      explanation: `Found a well-sized <title>: "${title}".`,
      howToFix: 'Keep each page title unique and aligned with search intent.',
      impact: 'High',
      effort: 'Low',
    });
  }

  // 2. Meta description
  if (!metaDesc) {
    score -= 12;
    issues.push({
      id: 'seo-meta-description',
      category: 'seo',
      title: 'Missing meta description',
      status: 'warning',
      explanation: `${domain} does not have a <meta name="description"> tag, so search engines have to auto-extract a snippet from page text.`,
      howToFix:
        'Add <meta name="description" content="..."> in <head> with a clear 120–155 character summary of the page.',
      impact: 'Medium',
      effort: 'Low',
    });
  } else if (metaDesc.length < 60 || metaDesc.length > 165) {
    score -= 4;
    issues.push({
      id: 'seo-meta-description',
      category: 'seo',
      title: `Meta description is ${metaDesc.length} characters (aim for 70–160)`,
      status: 'warning',
      explanation: `Your meta description is ${metaDesc.length} characters long, which may be too short or get cut off in Google snippets.`,
      howToFix: 'Edit <meta name="description"> to sit cleanly between 110 and 155 characters.',
      impact: 'Low',
      effort: 'Low',
    });
  } else {
    issues.push({
      id: 'seo-meta-description',
      category: 'seo',
      title: `Meta description present (${metaDesc.length} characters)`,
      status: 'pass',
      explanation: `Meta description is well-sized at ${metaDesc.length} characters.`,
      howToFix: 'Keep every key landing page with its own unique meta description.',
      impact: 'Medium',
      effort: 'Low',
    });
  }

  // 3. H1 & robots noindex
  if (robotsMeta.includes('noindex')) {
    score -= 25;
    issues.push({
      id: 'seo-noindex',
      category: 'seo',
      title: 'Page has a noindex directive',
      status: 'fail',
      explanation:
        'Found <meta name="robots" content="noindex">, which instructs Google and other search engines not to show this page in search results.',
      howToFix:
        'Remove noindex from <meta name="robots"> if this page is meant to rank in organic search.',
      impact: 'High',
      effort: 'Low',
    });
  }

  if (h1Count === 0) {
    score -= 10;
    issues.push({
      id: 'seo-h1',
      category: 'seo',
      title: 'Missing <h1> main heading',
      status: 'warning',
      explanation: `No <h1> tag was found on ${domain}. A clear <h1> signals the page’s primary topic to users and search engines.`,
      howToFix: 'Add one clear <h1> heading describing the main topic near the top of the page.',
      impact: 'Medium',
      effort: 'Low',
    });
  } else if (h1Count > 1) {
    score -= 4;
    issues.push({
      id: 'seo-h1',
      category: 'seo',
      title: `Multiple <h1> headings found (${h1Count})`,
      status: 'warning',
      explanation: `Found ${h1Count} <h1> elements. Using one primary <h1> and nested <h2>/<h3> subheadings creates a clearer outline.`,
      howToFix: 'Keep a single <h1> for the main page title and convert secondary titles to <h2>.',
      impact: 'Low',
      effort: 'Low',
    });
  } else {
    issues.push({
      id: 'seo-h1',
      category: 'seo',
      title: 'Single clear <h1> heading present',
      status: 'pass',
      explanation: 'The page uses exactly one <h1> heading for clear topical hierarchy.',
      howToFix: 'Continue nesting <h2> and <h3> tags logically underneath <h1>.',
      impact: 'Medium',
      effort: 'Low',
    });
  }

  // 4. Canonical & Open Graph & Structured Data
  if (!canonical) {
    score -= 6;
    issues.push({
      id: 'seo-canonical',
      category: 'seo',
      title: 'Missing canonical link tag',
      status: 'warning',
      explanation:
        'No <link rel="canonical"> tag was found, which can allow query parameters or duplicate URLs to split ranking signals.',
      howToFix: `Add <link rel="canonical" href="${finalUrl}" /> inside <head>.`,
      impact: 'Medium',
      effort: 'Low',
    });
  } else {
    issues.push({
      id: 'seo-canonical',
      category: 'seo',
      title: 'Canonical URL configured',
      status: 'pass',
      explanation: `Canonical tag points to ${canonical}.`,
      howToFix: 'Ensure every indexable page points its canonical tag to its preferred HTTPS URL.',
      impact: 'Medium',
      effort: 'Low',
    });
  }

  const missingOg = [];
  if (!ogTitle) missingOg.push('og:title');
  if (!ogDesc) missingOg.push('og:description');
  if (!ogImage) missingOg.push('og:image');

  if (missingOg.length > 0) {
    score -= 5;
    issues.push({
      id: 'seo-opengraph',
      category: 'seo',
      title: `Missing Open Graph tags (${missingOg.join(', ')})`,
      status: 'warning',
      explanation: `Social share previews on LinkedIn, X, Slack, and WhatsApp use Open Graph meta tags. Missing: ${missingOg.join(', ')}.`,
      howToFix:
        'Add og:title, og:description, and a 1200×630 og:image <meta property="..."> tag in <head>.',
      impact: 'Low',
      effort: 'Low',
    });
  } else {
    issues.push({
      id: 'seo-opengraph',
      category: 'seo',
      title: 'Open Graph social preview tags complete',
      status: 'pass',
      explanation: 'Found og:title, og:description, and og:image tags ready for social sharing.',
      howToFix: 'Test social previews periodically when updating hero artwork.',
      impact: 'Low',
      effort: 'Low',
    });
  }

  if (validJsonLdCount === 0) {
    score -= 3;
    issues.push({
      id: 'seo-structured-data',
      category: 'seo',
      title: 'No JSON-LD structured data found',
      status: 'warning',
      explanation:
        'No valid <script type="application/ld+json"> schema was found, missing opportunities for rich search snippets.',
      howToFix:
        'Add Schema.org JSON-LD (such as Organization, WebSite, Article, or Product) inside <head>.',
      impact: 'Low',
      effort: 'Medium',
    });
  } else {
    issues.push({
      id: 'seo-structured-data',
      category: 'seo',
      title: `Valid JSON-LD structured data found (${validJsonLdCount} block${validJsonLdCount > 1 ? 's' : ''})`,
      status: 'pass',
      explanation: `Detected ${validJsonLdCount} valid JSON-LD structured data block${validJsonLdCount > 1 ? 's' : ''} for rich search features.`,
      howToFix: 'Keep schema fields aligned with visible page content.',
      impact: 'Medium',
      effort: 'Low',
    });
  }

  // 5. robots.txt & sitemap.xml
  if (!robotsTxtFound) {
    score -= 5;
    issues.push({
      id: 'seo-robots-txt',
      category: 'seo',
      title: `robots.txt not found (HTTP ${robotsTxtStatus || 'no response'})`,
      status: 'warning',
      explanation: `Could not find a valid robots.txt file at ${origin}/robots.txt.`,
      howToFix:
        'Add a /robots.txt file specifying User-agent: * rules and a Sitemap: https://.../sitemap.xml pointer.',
      impact: 'Low',
      effort: 'Low',
    });
  } else {
    issues.push({
      id: 'seo-robots-txt',
      category: 'seo',
      title: 'robots.txt found and accessible',
      status: 'pass',
      explanation: `Verified ${origin}/robots.txt (HTTP ${robotsTxtStatus}).`,
      howToFix: 'Review robots.txt whenever launching new sections to ensure important pages are not blocked.',
      impact: 'Low',
      effort: 'Low',
    });
  }

  if (!sitemapFound) {
    score -= 7;
    issues.push({
      id: 'seo-sitemap',
      category: 'seo',
      title: `XML sitemap not found at ${sitemapTarget}`,
      status: 'warning',
      explanation: `Checked ${sitemapTarget} (HTTP ${sitemapStatus || 'no response'}) and did not receive a valid XML sitemap.`,
      howToFix:
        'Generate an XML sitemap at /sitemap.xml listing your canonical URLs and reference it inside /robots.txt.',
      impact: 'Medium',
      effort: 'Low',
    });
  } else {
    issues.push({
      id: 'seo-sitemap',
      category: 'seo',
      title: 'XML sitemap found',
      status: 'pass',
      explanation: `Verified valid XML sitemap at ${sitemapTarget} (HTTP ${sitemapStatus}).`,
      howToFix: 'Keep your sitemap updated automatically and submit it in Google Search Console.',
      impact: 'Medium',
      effort: 'Low',
    });
  }

  // 6. Broken links & redirect chain
  if (brokenLinks.length > 0) {
    score -= Math.min(18, brokenLinks.length * 6);
    const listSummary = brokenLinks.map((b) => `${b.url} (${b.status})`).join(', ');
    issues.push({
      id: 'seo-broken-links',
      category: 'seo',
      title: `${brokenLinks.length} broken link${brokenLinks.length > 1 ? 's' : ''} detected`,
      status: 'fail',
      explanation: `Checked ${linkChecks.length} links on ${domain} and found ${brokenLinks.length} returning error status codes: ${listSummary}.`,
      howToFix:
        'Update or remove the broken href targets, or configure 301 redirects for moved internal URLs.',
      impact: 'High',
      effort: 'Low',
    });
  } else {
    issues.push({
      id: 'seo-broken-links',
      category: 'seo',
      title:
        linkChecks.length > 0
          ? `All ${linkChecks.length} checked links returned healthy responses`
          : 'No broken links found on page',
      status: 'pass',
      explanation:
        linkChecks.length > 0
          ? `Probed ${linkChecks.length} live links from ${domain} and found zero 404/410/5xx errors.`
          : 'No external or internal HTTP links required fixing.',
      howToFix: 'Run periodic link audits whenever pages or external references change.',
      impact: 'Medium',
      effort: 'Low',
    });
  }

  if (redirectChain.length > 2) {
    score -= 6;
    issues.push({
      id: 'seo-redirects',
      category: 'seo',
      title: `Redirect chain has ${redirectChain.length} hops`,
      status: 'warning',
      explanation: `Visiting ${domain} triggered ${redirectChain.length} redirects before reaching ${finalUrl}, slowing crawlers and visitors.`,
      howToFix: 'Collapse intermediate redirects so URLs resolve to the final canonical URL in 1 hop.',
      impact: 'Medium',
      effort: 'Low',
    });
  }

  if (!twitterCard) {
    score -= 2;
    issues.push({
      id: 'seo-twitter-card',
      category: 'seo',
      title: 'Missing Twitter / X Card meta tags',
      status: 'warning',
      explanation: 'No <meta name="twitter:card"> tag found for rich X/Twitter link previews.',
      howToFix: 'Add <meta name="twitter:card" content="summary_large_image" /> inside <head>.',
      impact: 'Low',
      effort: 'Low',
    });
  }

  if (duplicateTitlesCount > 0 || duplicateDescsCount > 0) {
    score -= 5;
    issues.push({
      id: 'seo-duplicate-meta',
      category: 'seo',
      title: `Duplicate metadata across crawled pages (${duplicateTitlesCount} title, ${duplicateDescsCount} desc)`,
      status: 'warning',
      explanation: `Crawled ${crawledPagesCount} same-domain pages and found duplicate <title> or meta description tags.`,
      howToFix: 'Give each route a distinct, descriptive <title> and <meta name="description">.',
      impact: 'Medium',
      effort: 'Medium',
    });
  }

  const finalScore = Math.max(15, Math.min(100, Math.round(score)));
  const note =
    brokenLinks.length > 0
      ? `${brokenLinks.length} broken link(s) found; ${sitemapFound ? 'sitemap verified' : 'sitemap missing'}.`
      : `${title ? 'Title' : 'Missing title'} & ${metaDesc ? 'meta description' : 'missing description'} · ${sitemapFound ? 'sitemap found' : 'no sitemap'}.`;

  if (brokenInternalCount > 0) {
    score -= Math.min(10, brokenInternalCount * 4);
    issues.push({
      id: 'seo-broken-internal',
      category: 'seo',
      title: `${brokenInternalCount} broken internal link(s) (4xx/5xx) across crawled pages`,
      status: 'warning',
      explanation: `Crawled ${crawledPagesCount} internal URLs on ${domain} and found ${brokenInternalCount} returning HTTP error status codes.`,
      howToFix: 'Update or redirect dead internal URLs (301/410) so crawlers and visitors never hit 404 dead ends.',
      impact: 'Medium',
      effort: 'Low',
    });
  }

  return {
    category: 'seo',
    label: 'SEO',
    score: finalScore,
    note,
    metrics: {
      titleLength: title.length,
      metaDescriptionPresent: Boolean(metaDesc),
      h1Count,
      canonicalPresent: Boolean(canonical),
      robotsTxtFound,
      sitemapFound,
      openGraphComplete: missingOg.length === 0,
      twitterCardPresent: Boolean(twitterCard),
      hreflangCount,
      manifestPresent: Boolean(manifestHref),
      hasFavicon,
      structuredDataBlocks: validJsonLdCount,
      linksChecked: linkChecks.length,
      internalLinksCount: internalLinks.length,
      externalLinksCount,
      brokenLinksCount: brokenLinks.length,
      redirectHops: redirectChain.length,
      imageAltCoveragePct,
      readabilityScore,
      wordCount,
      topKeywords,
      headingMap,
      crawledPagesCount,
      duplicateTitlesCount,
      duplicateDescsCount,
    },
    issues,
  };
}
