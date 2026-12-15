import dns from 'node:dns/promises';
import * as cheerio from 'cheerio';
import { assertSafePublicUrl } from './ssrf.js';

const USER_AGENT =
  'Mozilla/5.0 (compatible; BugBusterLab/1.0; +https://bugbuster-lab.vercel.app)';
const MAX_HTML_BYTES = 2_000_000;

/**
 * Performs an SSRF-checked fetch with an AbortController timeout so slow or internal servers never compromise or hang a scan.
 */
export async function fetchWithTimeout(url, options = {}, timeoutMs = 6000) {
  await assertSafePublicUrl(url);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, {
      ...options,
      redirect: options.redirect || 'manual',
      signal: controller.signal,
      headers: {
        'user-agent': USER_AGENT,
        accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        ...(options.headers || {}),
      },
    });
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Checks whether a hostname resolves in public DNS before scanning.
 */
export async function resolveDomainDns(domain) {
  const [aResult, aaaaResult, mxResult, txtResult, dmarcResult] = await Promise.allSettled([
    dns.resolve4(domain),
    dns.resolve6(domain),
    dns.resolveMx(domain),
    dns.resolveTxt(domain),
    dns.resolveTxt(`_dmarc.${domain}`),
  ]);

  const ipv4 = aResult.status === 'fulfilled' ? aResult.value : [];
  const ipv6 = aaaaResult.status === 'fulfilled' ? aaaaResult.value : [];
  const mx = mxResult.status === 'fulfilled' ? mxResult.value : [];
  const txt = txtResult.status === 'fulfilled' ? txtResult.value.map((parts) => parts.join('')) : [];
  const dmarc =
    dmarcResult.status === 'fulfilled' ? dmarcResult.value.map((parts) => parts.join('')) : [];

  return {
    resolved: ipv4.length > 0 || ipv6.length > 0,
    ipv4,
    ipv6,
    mx,
    txt,
    dmarc,
    hasSpf: txt.some((record) => /v=spf1/i.test(record)),
    hasDmarc: dmarc.some((record) => /v=DMARC1/i.test(record)),
  };
}

function headersToObject(headers) {
  const map = {};
  headers.forEach((value, key) => {
    map[key.toLowerCase()] = value;
  });
  return map;
}

async function followUrl(startUrl, maxHops = 6) {
  let currentUrl = startUrl;
  const redirectChain = [];
  let response = null;
  let ttfbMs = 0;
  const totalStart = performance.now();

  for (let hop = 0; hop <= maxHops; hop += 1) {
    const reqStart = performance.now();
    const res = await fetchWithTimeout(currentUrl, { redirect: 'manual' }, 5500);
    ttfbMs = Math.round(performance.now() - reqStart);

    if (res.status >= 300 && res.status < 400) {
      const location = res.headers.get('location');
      if (!location) {
        response = res;
        break;
      }
      const nextUrl = new URL(location, currentUrl).toString();
      redirectChain.push({ from: currentUrl, to: nextUrl, status: res.status });
      try {
        await res.arrayBuffer();
      } catch {
        // Ignore body drain error
      }
      currentUrl = nextUrl;
      continue;
    }

    response = res;
    break;
  }

  if (!response) {
    throw new Error('Too many redirects while loading the page.');
  }

  const contentLength = Number(response.headers.get('content-length') || 0);
  if (contentLength > MAX_HTML_BYTES * 3) {
    throw new Error('Target HTML response exceeded maximum allowed size.');
  }

  const rawText = await response.text();
  const totalMs = Math.round(performance.now() - totalStart);
  const cappedHtml = rawText.length > MAX_HTML_BYTES ? rawText.slice(0, MAX_HTML_BYTES) : rawText;

  return {
    finalUrl: currentUrl,
    statusCode: response.status,
    headers: headersToObject(response.headers),
    redirectChain,
    ttfbMs,
    totalMs,
    html: cappedHtml,
    htmlBytes: Buffer.byteLength(rawText, 'utf8'),
  };
}

async function probeAsset(url, kind) {
  try {
    let res = await fetchWithTimeout(url, { method: 'HEAD', redirect: 'follow' }, 2500);
    if (res.status === 405 || res.status === 501) {
      res = await fetchWithTimeout(url, { method: 'GET', redirect: 'follow' }, 2500);
    }
    const bytes = Number(res.headers.get('content-length')) || 0;
    try {
      await res.arrayBuffer();
    } catch {
      // Ignore drain error
    }
    const broken = res.status === 404 || res.status === 410 || res.status >= 500;
    return { url, kind, status: res.status, ok: res.ok, broken, bytes };
  } catch (err) {
    return {
      url,
      kind,
      status: 0,
      ok: false,
      broken: false,
      bytes: 0,
      error: err?.message || 'Timeout',
    };
  }
}

/**
 * Probes live frontend assets (scripts, stylesheets, images) and scans for mixed-content http:// references.
 */
export async function probePageAssets($, finalUrl, usedHttps) {
  const collect = (selector, attr, limit) => {
    const out = [];
    for (const el of $(selector).toArray()) {
      const raw = (el.attribs?.[attr] || '').trim();
      if (!raw || raw.startsWith('data:') || raw.startsWith('blob:')) continue;
      try {
        const resolved = new URL(raw, finalUrl).toString();
        if (/^https?:\/\//i.test(resolved) && !out.includes(resolved)) {
          out.push(resolved);
        }
      } catch {
        // Ignore invalid URL
      }
      if (out.length >= limit) break;
    }
    return out;
  };

  const scriptUrls = collect('script[src]', 'src', 6);
  const styleUrls = collect('link[rel="stylesheet"][href]', 'href', 5);
  const imageUrls = collect('img[src]', 'src', 6);

  // Detect mixed-content URLs when page is served over HTTPS
  const mixedContent = [];
  if (usedHttps) {
    const checkMixed = (selector, attr, kind) => {
      for (const el of $(selector).toArray()) {
        const raw = (el.attribs?.[attr] || '').trim();
        if (/^http:\/\//i.test(raw)) {
          mixedContent.push({ kind, url: raw });
        }
      }
    };
    checkMixed('script[src]', 'src', 'script');
    checkMixed('link[rel="stylesheet"][href]', 'href', 'stylesheet');
    checkMixed('img[src]', 'src', 'image');
    checkMixed('iframe[src]', 'src', 'iframe');
    checkMixed('form[action]', 'action', 'form');
  }

  const [scripts, stylesheets, images] = await Promise.all([
    Promise.all(scriptUrls.map((u) => probeAsset(u, 'script'))),
    Promise.all(styleUrls.map((u) => probeAsset(u, 'stylesheet'))),
    Promise.all(imageUrls.map((u) => probeAsset(u, 'image'))),
  ]);

  const allProbed = [...scripts, ...stylesheets, ...images];
  const brokenAssets = allProbed.filter((a) => a.broken);

  return {
    scripts,
    stylesheets,
    images,
    brokenAssets,
    mixedContent,
  };
}

/**
 * Fetches live HTML, headers, redirect hops, and timings for a domain.
 * Tries HTTPS first; if HTTPS fails, falls back to HTTP and records the TLS error.
 */
export async function fetchPageSnapshot(domain) {
  let httpsError = null;
  let snapshot = null;
  let usedHttps = true;

  try {
    snapshot = await followUrl(`https://${domain}/`);
    usedHttps = snapshot.finalUrl.startsWith('https://');
  } catch (err) {
    httpsError = err?.message || 'HTTPS connection failed';
    usedHttps = false;
    try {
      snapshot = await followUrl(`http://${domain}/`);
    } catch (httpErr) {
      throw new Error(
        `Could not connect to ${domain} over HTTPS (${httpsError}) or HTTP (${httpErr?.message || 'request failed'}).`
      );
    }
  }

  // Also check if http:// redirects cleanly to https://
  let httpRedirectStatus = null;
  let httpRedirectsToHttps = false;
  try {
    const httpProbe = await fetchWithTimeout(`http://${domain}/`, { redirect: 'manual' }, 2500);
    httpRedirectStatus = httpProbe.status;
    const loc = httpProbe.headers.get('location') || '';
    httpRedirectsToHttps =
      httpProbe.status >= 300 && httpProbe.status < 400 && loc.toLowerCase().startsWith('https://');
    try {
      await httpProbe.arrayBuffer();
    } catch {
      // Ignore drain error
    }
  } catch {
    // Ignore HTTP probe failure if port 80 is closed
  }

  const $ = cheerio.load(snapshot.html || '');
  const assetAudit = await probePageAssets($, snapshot.finalUrl, usedHttps);

  return {
    domain,
    usedHttps,
    httpsError,
    httpRedirectStatus,
    httpRedirectsToHttps,
    ...snapshot,
    $,
    assetAudit,
  };
}
