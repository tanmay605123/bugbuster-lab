import { fetchWithTimeout } from '../utils/fetcher.js';

const ANALYTICS_PATTERNS = [
  { name: 'Google Analytics (GA4)', regex: /googletagmanager\.com\/gtag\/js|gtag\(['"]config['"]/i },
  { name: 'Google Tag Manager', regex: /googletagmanager\.com\/gtm\.js|GTM-[A-Z0-9]+/i },
  { name: 'Plausible Analytics', regex: /plausible\.io\/js\//i },
  { name: 'Cloudflare Web Analytics', regex: /static\.cloudflareinsights\.com/i },
  { name: 'Fathom Analytics', regex: /usefathom\.com\/script\.js/i },
  { name: 'PostHog', regex: /posthog\.com|app\.posthog\.com/i },
  { name: 'Mixpanel', regex: /cdn\.mxpnl\.com|mixpanel\.init/i },
  { name: 'Umami', regex: /umami\.is|data-website-id=/i },
  { name: 'Microsoft Clarity', regex: /clarity\.ms\/tag\//i },
];

async function fetchTrancoRank(domain) {
  try {
    const res = await fetchWithTimeout(
      `https://tranco-list.eu/api/ranks/domain/${encodeURIComponent(domain)}`,
      {},
      3500
    );
    if (!res.ok) return null;
    const data = await res.json();
    const latest = Array.isArray(data?.ranks) && data.ranks.length > 0 ? data.ranks[0] : null;
    if (latest && typeof latest.rank === 'number') {
      return { rank: latest.rank, date: latest.date };
    }
  } catch {
    // Ignore Tranco timeout/network failure cleanly
  }
  return null;
}

/**
 * Live Traffic & Popularity Check Module.
 * Queries the real-time Tranco Global Top-1M Domain Ranking API, inspects the live HTML
 * for installed analytics trackers, and evaluates organic/social traffic readiness.
 * Never fabricates synthetic monthly visit counts.
 */
async function fetchDomainAgeRdap(domain) {
  try {
    const parts = domain.split('.');
    const apex = parts.length > 2 ? parts.slice(-2).join('.') : domain;
    const res = await fetch(`https://rdap.org/domain/${encodeURIComponent(apex)}`, {
      signal: AbortSignal.timeout(2500),
    });
    if (!res.ok) return null;
    const data = await res.json();
    const regEvent = (data.events || []).find((e) => e.eventAction === 'registration');
    if (!regEvent?.eventDate) return null;
    const created = new Date(regEvent.eventDate);
    if (Number.isNaN(created.getTime())) return null;
    const ageYears = Number(((Date.now() - created.getTime()) / (365.25 * 86400_000)).toFixed(1));
    return { registeredAt: created.toISOString().slice(0, 10), ageYears };
  } catch {
    return null;
  }
}

export async function runTrafficCheck(snapshot, seoResult) {
  const { domain, html, $, finalUrl } = snapshot;

  const [tranco, domainAge] = await Promise.all([fetchTrancoRank(domain), fetchDomainAgeRdap(domain)]);
  const detectedTrackers = ANALYTICS_PATTERNS.filter((p) => p.regex.test(html)).map((p) => p.name);

  const socialPreview = {
    title: ($('meta[property="og:title"]').attr('content') || $('title').first().text() || domain).trim(),
    description: (
      $('meta[property="og:description"]').attr('content') ||
      $('meta[name="description"]').attr('content') ||
      'No meta description found for social share preview.'
    ).trim(),
    image: ($('meta[property="og:image"]').attr('content') || '').trim(),
    url: finalUrl || `https://${domain}/`,
    domain,
  };

  const robotsMeta = ($('meta[name="robots"]').attr('content') || '').toLowerCase();
  const isIndexable = !robotsMeta.includes('noindex');
  const sitemapFound = Boolean(seoResult?.metrics?.sitemapFound);
  const ogComplete = Boolean(seoResult?.metrics?.openGraphComplete);

  let score = 68;
  if (tranco) {
    if (tranco.rank <= 1000) score += 28;
    else if (tranco.rank <= 25000) score += 22;
    else if (tranco.rank <= 250000) score += 16;
    else score += 10;
  }
  if (detectedTrackers.length > 0) score += 4;
  if (isIndexable && sitemapFound) score += 4;
  if (ogComplete) score += 3;
  score = Math.max(25, Math.min(100, score));

  const issues = [];

  if (tranco) {
    issues.push({
      id: 'traffic-global-rank',
      category: 'traffic',
      title: `Global popularity rank #${tranco.rank.toLocaleString()} (Tranco Top 1M)`,
      status: 'pass',
      explanation: `Real-time lookup in the Tranco global web ranking (${tranco.date}) places ${domain} at rank #${tranco.rank.toLocaleString()} worldwide among the top 1,000,000 domains.`,
      howToFix:
        'Connect your Google Analytics 4 or Search Console property to inspect exact first-party visitor counts, acquisition channels, and top landing pages.',
      impact: 'Medium',
      effort: 'Low',
    });
  } else {
    issues.push({
      id: 'traffic-global-rank',
      category: 'traffic',
      title: 'Outside Tranco Global Top 1M traffic rank',
      status: 'warning',
      explanation: `${domain} is not currently listed in the Tranco Top 1,000,000 global popularity index (many newer, regional, or B2B websites sit outside the top 1M). Exact private visit counts require your own analytics.`,
      howToFix:
        'Focus on high-intent organic search landing pages, publish helpful guides listed in your XML sitemap, and build authoritative backlinks to grow search visibility.',
      impact: 'Medium',
      effort: 'Medium',
    });
  }

  if (detectedTrackers.length > 0) {
    issues.push({
      id: 'traffic-analytics-tags',
      category: 'traffic',
      title: `Analytics detected: ${detectedTrackers.join(', ')}`,
      status: 'pass',
      explanation: `Found active visitor measurement script(s) in the page HTML: ${detectedTrackers.join(', ')}.`,
      howToFix:
        'Verify conversion goals and UTM campaign parameters are configured inside your analytics dashboard.',
      impact: 'Low',
      effort: 'Low',
    });
  } else {
    issues.push({
      id: 'traffic-analytics-tags',
      category: 'traffic',
      title: 'No client-side web analytics tag detected in HTML',
      status: 'warning',
      explanation: `No common analytics script (Google Analytics, Plausible, Cloudflare Web Analytics, PostHog, etc.) was detected in ${domain}’s initial HTML. You may be using server-side analytics or missing visitor tracking.`,
      howToFix:
        'If you do not already track visits server-side, install privacy-friendly analytics (Plausible, Cloudflare Web Analytics, or GA4) to measure real traffic sources and top pages.',
      impact: 'Medium',
      effort: 'Low',
    });
  }

  issues.push({
    id: 'traffic-acquisition-readiness',
    category: 'traffic',
    title:
      isIndexable && sitemapFound && ogComplete
        ? 'Organic & social traffic signals ready'
        : 'Organic or social sharing traffic signals incomplete',
    status: isIndexable && sitemapFound && ogComplete ? 'pass' : 'warning',
    explanation: `Real-time check: Indexable (${isIndexable ? 'Yes' : 'Blocked by noindex'}), XML Sitemap (${sitemapFound ? 'Found' : 'Missing'}), Open Graph social cards (${ogComplete ? 'Complete' : 'Incomplete'}).`,
    howToFix:
      'Ensure indexability is open, keep /sitemap.xml active in Google Search Console, and complete Open Graph tags so shared links convert well on social channels.',
    impact: 'Medium',
    effort: 'Low',
  });

  const note = tranco
    ? `Global rank #${tranco.rank.toLocaleString()} (Tranco) · ${detectedTrackers.length > 0 ? detectedTrackers[0] : 'No client analytics tag detected'}.`
    : `Not in Tranco Top 1M · ${detectedTrackers.length > 0 ? detectedTrackers[0] : 'No analytics script detected in HTML'}.`;

  return {
    category: 'traffic',
    label: 'Traffic',
    score,
    note,
    metrics: {
      globalRank: tranco ? `#${tranco.rank.toLocaleString()}` : 'Not in Top 1M',
      globalRankDate: tranco?.date || null,
      domainAge,
      socialPreview,
      detectedTrackers,
      indexable: isIndexable,
      sitemapFound,
      socialCardsReady: ogComplete,
    },
    issues,
  };
}
