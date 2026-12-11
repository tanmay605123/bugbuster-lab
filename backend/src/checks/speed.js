import { fetchWithTimeout } from '../utils/fetcher.js';

function formatBytes(bytes) {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

async function probeImageSize(imgUrl) {
  try {
    const res = await fetchWithTimeout(imgUrl, { method: 'HEAD', redirect: 'follow' }, 2500);
    const len = Number(res.headers.get('content-length'));
    if (res.ok && Number.isFinite(len) && len > 0) {
      return { url: imgUrl, bytes: len };
    }
  } catch {
    // Ignore individual asset probe failures
  }
  return null;
}

/**
 * Live Speed & Performance Check Module.
 * Inspects real TTFB, total HTML download duration, HTML size, HTTP compression,
 * caching headers, render-blocking head scripts, stylesheet count, and image asset sizes.
 */
export async function runSpeedCheck(snapshot) {
  const { domain, ttfbMs, totalMs, htmlBytes, headers, $, finalUrl } = snapshot;

  const headScripts = $('head script[src]').toArray();
  const blockingHeadScripts = headScripts.filter((el) => {
    const attribs = el.attribs || {};
    const type = (attribs.type || '').toLowerCase();
    return attribs.defer === undefined && attribs.async === undefined && type !== 'module';
  });

  const allScripts = $('script[src]').length;
  const stylesheets = $('link[rel="stylesheet"]').length;
  const images = $('img').toArray();
  const imagesWithoutDimensions = images.filter(
    (el) => !el.attribs?.width || !el.attribs?.height
  ).length;

  // Probe up to 4 unique image URLs in parallel to measure real image weights
  const imageUrls = [];
  for (const img of images) {
    const src = img.attribs?.src;
    if (!src || src.startsWith('data:')) continue;
    try {
      const resolved = new URL(src, finalUrl).toString();
      if (/^https?:\/\//i.test(resolved) && !imageUrls.includes(resolved)) {
        imageUrls.push(resolved);
      }
    } catch {
      // Ignore malformed src
    }
    if (imageUrls.length >= 4) break;
  }

  const probedImages = (await Promise.all(imageUrls.map(probeImageSize))).filter(Boolean);
  const largestProbedImage = probedImages.sort((a, b) => b.bytes - a.bytes)[0] || null;

  const encoding = headers['content-encoding'] || 'none';
  const isCompressed = /br|gzip|deflate|zstd/i.test(encoding);
  const cacheControl = headers['cache-control'] || '';
  const hasCaching = Boolean(cacheControl || headers.etag || headers.expires);

  const legacyImages = images.filter((el) => {
    const src = (el.attribs?.src || '').toLowerCase();
    return /\.(png|jpe?g|bmp)(\?|$)/i.test(src);
  }).length;

  const totalAssetsInHtml = allScripts + stylesheets + images.length;

  let score = 100;
  const issues = [];

  // 1. Server response time (TTFB)
  if (ttfbMs > 1200) {
    score -= 22;
    issues.push({
      id: 'perf-ttfb',
      category: 'performance',
      title: `Slow server response time (TTFB: ${ttfbMs} ms)`,
      status: 'fail',
      explanation: `${domain} took ${ttfbMs} ms to send the first byte of HTML. Google recommends keeping TTFB under 600–800 ms so browsers can start loading assets promptly.`,
      howToFix:
        'Enable full-page or edge caching on a CDN, optimize slow database queries, and enable HTTP/2 or HTTP/3 on your origin server.',
      impact: 'High',
      effort: 'Medium',
    });
  } else if (ttfbMs > 600) {
    score -= 10;
    issues.push({
      id: 'perf-ttfb',
      category: 'performance',
      title: `Moderate server response time (TTFB: ${ttfbMs} ms)`,
      status: 'warning',
      explanation: `${domain} responded in ${ttfbMs} ms (TTFB). That is usable, though trimming it below 500 ms will noticeably improve initial paint.`,
      howToFix:
        'Cache HTML responses at your CDN edge where possible and reduce server-side work before sending the first byte.',
      impact: 'Medium',
      effort: 'Medium',
    });
  } else {
    issues.push({
      id: 'perf-ttfb',
      category: 'performance',
      title: `Fast server response time (TTFB: ${ttfbMs} ms)`,
      status: 'pass',
      explanation: `${domain} responded in ${ttfbMs} ms (total HTML download ${totalMs} ms), giving browsers a fast start.`,
      howToFix:
        'Continue monitoring TTFB and keep CDN edge caching enabled during traffic spikes.',
      impact: 'Medium',
      effort: 'Low',
    });
  }

  // 2. Render-blocking scripts in <head>
  if (blockingHeadScripts.length >= 3) {
    score -= 15;
    issues.push({
      id: 'perf-blocking-scripts',
      category: 'performance',
      title: `${blockingHeadScripts.length} render-blocking scripts in <head>`,
      status: 'fail',
      explanation: `Found ${blockingHeadScripts.length} external <script> tags inside <head> without defer, async, or type="module". Browsers must pause HTML parsing to download and run them before painting the page.`,
      howToFix:
        'Add defer (or async for independent analytics scripts) to <script src="..."> tags in <head>, or move non-critical scripts to the end of <body>.',
      impact: 'High',
      effort: 'Low',
    });
  } else if (blockingHeadScripts.length > 0) {
    score -= 7;
    issues.push({
      id: 'perf-blocking-scripts',
      category: 'performance',
      title: `${blockingHeadScripts.length} render-blocking script${blockingHeadScripts.length > 1 ? 's' : ''} in <head>`,
      status: 'warning',
      explanation: `Found ${blockingHeadScripts.length} script${blockingHeadScripts.length > 1 ? 's' : ''} in <head> missing defer or async attributes, which delays first render slightly.`,
      howToFix:
        'Add defer to <script src="..."> tags in <head> so scripts download in parallel without blocking HTML rendering.',
      impact: 'Medium',
      effort: 'Low',
    });
  } else {
    issues.push({
      id: 'perf-blocking-scripts',
      category: 'performance',
      title: 'No render-blocking scripts in <head>',
      status: 'pass',
      explanation: `All ${allScripts} external script tags avoid blocking <head> parsing (using defer, async, module, or body placement).`,
      howToFix:
        'Keep using defer or ES modules whenever you add new third-party scripts.',
      impact: 'Medium',
      effort: 'Low',
    });
  }

  // 3. Large probed images
  if (largestProbedImage && largestProbedImage.bytes > 600 * 1024) {
    score -= 16;
    issues.push({
      id: 'perf-large-image',
      category: 'performance',
      title: `Large image detected (${formatBytes(largestProbedImage.bytes)})`,
      status: 'fail',
      explanation: `An image on ${domain} (${largestProbedImage.url}) weighs ${formatBytes(largestProbedImage.bytes)}, which slows page loading on mobile connections.`,
      howToFix:
        'Compress and resize the image to its rendered dimensions, convert it to WebP or AVIF, and serve responsive srcset sizes.',
      impact: 'High',
      effort: 'Low',
    });
  } else if (largestProbedImage && largestProbedImage.bytes > 250 * 1024) {
    score -= 7;
    issues.push({
      id: 'perf-large-image',
      category: 'performance',
      title: `Image can be compressed further (${formatBytes(largestProbedImage.bytes)})`,
      status: 'warning',
      explanation: `Checked image ${largestProbedImage.url} is ${formatBytes(largestProbedImage.bytes)}. Keeping hero and inline images under 200 KB speeds up Largest Contentful Paint.`,
      howToFix:
        'Convert heavy PNG/JPEG assets to WebP or AVIF and enable lossy compression around 75–82% quality.',
      impact: 'Medium',
      effort: 'Low',
    });
  } else if (legacyImages > 0) {
    score -= 4;
    issues.push({
      id: 'perf-image-formats',
      category: 'performance',
      title: `${legacyImages} JPEG/PNG image${legacyImages > 1 ? 's' : ''} could use WebP/AVIF`,
      status: 'warning',
      explanation: `Detected ${legacyImages} image${legacyImages > 1 ? 's' : ''} using .jpg or .png URLs instead of modern WebP or AVIF formats.`,
      howToFix:
        'Use <picture> or an image CDN to serve WebP/AVIF automatically to modern browsers for 25–50% smaller files.',
      impact: 'Medium',
      effort: 'Low',
    });
  } else {
    issues.push({
      id: 'perf-images',
      category: 'performance',
      title:
        images.length === 0
          ? 'Lightweight HTML without heavy image payloads'
          : 'Checked image weights look lean',
      status: 'pass',
      explanation:
        largestProbedImage
          ? `Largest checked image is ${formatBytes(largestProbedImage.bytes)}, well within healthy web budgets.`
          : `Checked ${images.length} <img> elements on the page with no oversized image headers found.`,
      howToFix:
        'Keep serving WebP/AVIF images with explicit width and height attributes.',
      impact: 'Medium',
      effort: 'Low',
    });
  }

  // 4. Compression & HTML payload size
  if (!isCompressed && htmlBytes > 20 * 1024) {
    score -= 10;
    issues.push({
      id: 'perf-compression',
      category: 'performance',
      title: 'HTTP text compression (Brotli/Gzip) not detected',
      status: 'warning',
      explanation: `The HTML response (${formatBytes(htmlBytes)}) did not advertise Brotli or Gzip Content-Encoding, which increases transfer size.`,
      howToFix:
        'Enable Brotli (br) or Gzip compression on your web server or CDN for HTML, CSS, JS, and SVG responses.',
      impact: 'Medium',
      effort: 'Low',
    });
  } else {
    issues.push({
      id: 'perf-compression',
      category: 'performance',
      title: `HTML size ${formatBytes(htmlBytes)} (${isCompressed ? `compressed: ${encoding}` : 'small payload'})`,
      status: 'pass',
      explanation: `HTML document size is ${formatBytes(htmlBytes)} and ${isCompressed ? `served with ${encoding} compression` : 'already very small'}.`,
      howToFix:
        'Keep HTML payloads compact by avoiding huge inline JSON blobs or inline base64 images.',
      impact: 'Low',
      effort: 'Low',
    });
  }

  // 5. Image dimensions (CLS prevention) & caching
  if (imagesWithoutDimensions > 0) {
    score -= Math.min(8, imagesWithoutDimensions * 2);
    issues.push({
      id: 'perf-img-dimensions',
      category: 'performance',
      title: `${imagesWithoutDimensions} image${imagesWithoutDimensions > 1 ? 's' : ''} missing width/height attributes`,
      status: 'warning',
      explanation: `${imagesWithoutDimensions} of ${images.length} <img> tags lack explicit width and height attributes, which can cause layout shifts (CLS) while images load.`,
      howToFix:
        'Add intrinsic width and height attributes (or CSS aspect-ratio) to every <img> tag so browsers reserve space before the file downloads.',
      impact: 'Medium',
      effort: 'Low',
    });
  }

  if (!hasCaching) {
    score -= 5;
    issues.push({
      id: 'perf-caching',
      category: 'performance',
      title: 'Missing Cache-Control or ETag header on document',
      status: 'warning',
      explanation:
        'The response did not include Cache-Control, ETag, or Expires headers, meaning repeat visits may re-download unchanged content.',
      howToFix:
        'Set appropriate Cache-Control headers (e.g., max-age=3600 or CDN stale-while-revalidate for public pages, and immutable for hashed static assets).',
      impact: 'Low',
      effort: 'Low',
    });
  }

  const finalScore = Math.max(15, Math.min(100, Math.round(score)));
  const note =
    blockingHeadScripts.length > 0 || ttfbMs > 600
      ? `TTFB ${ttfbMs} ms · ${blockingHeadScripts.length} blocking head script(s) · ${totalAssetsInHtml} assets referenced.`
      : `Fast ${ttfbMs} ms TTFB · ${formatBytes(htmlBytes)} HTML · ${totalAssetsInHtml} assets referenced.`;

  return {
    category: 'performance',
    label: 'Performance',
    score: finalScore,
    note,
    metrics: {
      ttfbMs,
      totalLoadMs: totalMs,
      htmlSize: formatBytes(htmlBytes),
      compression: isCompressed ? encoding : 'none',
      totalAssetsInHtml,
      blockingHeadScripts: blockingHeadScripts.length,
      stylesheets,
      imageCount: images.length,
      largestProbedImage: largestProbedImage ? formatBytes(largestProbedImage.bytes) : 'N/A',
    },
    issues,
  };
}
