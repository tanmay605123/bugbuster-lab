import dns from 'node:dns/promises';
import * as cheerio from 'cheerio';

const USER_AGENT =
  'Mozilla/5.0 (compatible; BugBusterLab/1.0; +https://bugbuster-lab.vercel.app)';

/**
 * Performs a fetch with an AbortController timeout so slow servers never hang a scan.
 */
export async function fetchWithTimeout(url, options = {}, timeoutMs = 6000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, {
      ...options,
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
      // Drain body before moving to next hop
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

  const rawText = await response.text();
  const totalMs = Math.round(performance.now() - totalStart);
  const cappedHtml = rawText.length > 2_000_000 ? rawText.slice(0, 2_000_000) : rawText;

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

  return {
    domain,
    usedHttps,
    httpsError,
    httpRedirectStatus,
    httpRedirectsToHttps,
    ...snapshot,
    $,
  };
}
