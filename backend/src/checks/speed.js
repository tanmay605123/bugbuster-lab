/**
 * Speed & Performance Check Module
 *
 * PLUG-IN POINT FOR REAL CHECKS (Version 2+):
 * Replace `runSpeedCheck` body with a call to the Google PageSpeed Insights API:
 *   GET https://www.googleapis.com/pagespeedonline/v5/runPagespeed?url=https://${domain}&strategy=mobile&key=${API_KEY}
 *   GET https://www.googleapis.com/pagespeedonline/v5/runPagespeed?url=https://${domain}&strategy=desktop&key=${API_KEY}
 * Map Lighthouse audits (`largest-contentful-paint`, `interaction-to-next-paint`,
 * `cumulative-layout-shift`, `render-blocking-resources`, `uses-optimized-images`,
 * `server-response-time`, `total-byte-weight`, `network-requests`) to the standard
 * issue shape below.
 */

export async function runSpeedCheck(domain, options = {}) {
  const { scoreOverride } = options;
  const score = typeof scoreOverride === 'number' ? scoreOverride : 78;

  const metrics = {
    isSample: true,
    mobile: {
      lcp: '3.4 s',
      inp: '185 ms',
      cls: '0.07',
    },
    desktop: {
      lcp: '1.9 s',
      inp: '95 ms',
      cls: '0.03',
    },
    pageSize: '2.8 MB',
    requests: 54,
    imageWeight: '1.65 MB',
    scriptWeight: '690 KB',
    ttfb: '310 ms',
  };

  const issues = [
    {
      id: 'perf-hero-image',
      category: 'performance',
      title: 'Hero image too large',
      status: 'fail',
      explanation: `The main banner image on ${domain} weighs 1.1 MB and slows down mobile Largest Contentful Paint (LCP: 3.4 s). Visitors on cellular connections wait extra seconds before the page looks ready.`,
      howToFix:
        'Convert the hero image to WebP or AVIF, resize it to the largest width it actually renders (around 1600px), add width/height attributes, and preload it with <link rel="preload" as="image">.',
      impact: 'High',
      effort: 'Low',
    },
    {
      id: 'perf-render-blocking-scripts',
      category: 'performance',
      title: 'Scripts block page loading',
      status: 'warning',
      explanation:
        'Three JavaScript files (690 KB total script weight across 54 requests) sit in the <head> without defer or async, pausing visual rendering and pushing mobile INP to 185 ms.',
      howToFix:
        'Add the defer attribute to non-critical <script> tags, inline only tiny critical CSS, and lazy-load analytics or chat widgets after the first paint.',
      impact: 'High',
      effort: 'Medium',
    },
    {
      id: 'perf-cwv-bundle',
      category: 'performance',
      title: 'Core Web Vitals (Mobile & Desktop) need LCP tuning',
      status: 'warning',
      explanation:
        'Desktop Core Web Vitals pass (LCP 1.9 s, INP 95 ms, CLS 0.03), while mobile LCP (3.4 s) is above the 2.5 s target. Total page weight is 2.8 MB across 54 requests.',
      howToFix:
        'Compress images, enable Brotli/Gzip text compression, and defer third-party scripts so mobile LCP drops under 2.5 s and INP stays below 200 ms.',
      impact: 'High',
      effort: 'Medium',
    },
    {
      id: 'perf-ttfb',
      category: 'performance',
      title: 'Server response time (TTFB) is healthy',
      status: 'pass',
      explanation: `The server for ${domain} responded in 310 ms (TTFB), which gives browsers a fast head start before downloading assets.`,
      howToFix:
        'Keep caching HTML at your CDN edge and monitor TTFB under load so it continues to stay well under 600 ms.',
      impact: 'Medium',
      effort: 'Low',
    },
  ];

  return {
    category: 'performance',
    label: 'Performance',
    score,
    note: 'Mobile hero image and render-blocking scripts slow down first paint.',
    metrics,
    issues,
  };
}
