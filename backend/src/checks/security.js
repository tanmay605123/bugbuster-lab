import tls from 'node:tls';
import { fetchWithTimeout } from '../utils/fetcher.js';

const OUTDATED_JS_PATTERNS = [
  { name: 'jQuery < 3.5', regex: /jquery[/-](1\.[0-9.]+|2\.[0-9.]+|3\.[0-4]\.[0-9]+)/i, cve: 'CVE-2020-11022 / XSS' },
  { name: 'Bootstrap 3.x', regex: /bootstrap[/-](3\.[0-9.]+)/i, cve: 'CVE-2019-8331' },
  { name: 'Lodash < 4.17.21', regex: /lodash[/@-](4\.17\.(?:0|1[0-9]|20))/i, cve: 'CVE-2021-23337' },
  { name: 'AngularJS 1.x (EOL)', regex: /angular(?:\.min)?\.js|angularjs\/1\./i, cve: 'End-of-Life XSS risks' },
];

async function probePassivePath(origin, pathName) {
  try {
    const res = await fetchWithTimeout(`${origin}${pathName}`, { method: 'GET', redirect: 'manual' }, 2200);
    const body = (await res.text()).slice(0, 600);
    const contentType = (res.headers.get('content-type') || '').toLowerCase();
    const isHtmlFallback = /<!doctype html|<html/i.test(body) || contentType.includes('text/html');
    return { path: pathName, status: res.status, body, isHtmlFallback };
  } catch {
    return { path: pathName, status: 0, body: '', isHtmlFallback: false };
  }
}

function inspectTlsCertificate(domain) {
  return new Promise((resolve) => {
    let settled = false;
    const done = (result) => {
      if (!settled) {
        settled = true;
        resolve(result);
      }
    };

    const socket = tls.connect(
      {
        host: domain,
        port: 443,
        servername: domain,
        ALPNProtocols: ['h2', 'http/1.1'],
        rejectUnauthorized: false,
      },
      () => {
        try {
          const cert = socket.getPeerCertificate();
          const protocol = socket.getProtocol();
          const cipher = socket.getCipher();
          const alpnProtocol = socket.alpnProtocol || null;
          const authorized = socket.authorized;
          const authError = socket.authorizationError || null;
          socket.end();

          if (!cert || !cert.valid_to) {
            done({ connected: true, valid: false, reason: 'No certificate returned' });
            return;
          }

          const expiresAt = new Date(cert.valid_to);
          const daysRemaining = Math.floor((expiresAt.getTime() - Date.now()) / (1000 * 60 * 60 * 24));
          const valid = Boolean(authorized && daysRemaining > 0);

          done({
            connected: true,
            valid,
            authorized,
            authError,
            protocol,
            cipherName: cipher?.name || null,
            alpnProtocol,
            issuer: cert.issuer?.O || cert.issuer?.CN || 'Unknown CA',
            subject: cert.subject?.CN || domain,
            validTo: cert.valid_to,
            daysRemaining,
          });
        } catch (err) {
          socket.destroy();
          done({ connected: false, valid: false, reason: err?.message || 'TLS inspection failed' });
        }
      }
    );

    socket.setTimeout(4000, () => {
      socket.destroy();
      done({ connected: false, valid: false, reason: 'TLS handshake timed out' });
    });

    socket.on('error', (err) => {
      done({ connected: false, valid: false, reason: err?.message || 'TLS connection error' });
    });
  });
}

/**
 * Live Security Check Module.
 * Inspects real TLS certificate validity & expiry via node:tls, real HTTP security
 * response headers (HSTS, CSP, X-Frame-Options, X-Content-Type-Options, Referrer-Policy),
 * HTTP->HTTPS redirection, and live DNS / SPF / DMARC records.
 */
export async function runSecurityCheck(snapshot, dnsResult) {
  const { domain, headers, setCookies = [], usedHttps, httpRedirectsToHttps, assetAudit, $, finalUrl } = snapshot;
  const origin = new URL(finalUrl || `https://${domain}/`).origin;

  const [tlsInfo, envProbe, gitProbe, phpProbe, secTxtProbe] = await Promise.all([
    inspectTlsCertificate(domain),
    probePassivePath(origin, '/.env'),
    probePassivePath(origin, '/.git/HEAD'),
    probePassivePath(origin, '/phpinfo.php'),
    probePassivePath(origin, '/.well-known/security.txt'),
  ]);
  const mixedContent = assetAudit?.mixedContent || [];

  const hstsVal = headers['strict-transport-security'] || '';
  const hasHsts = Boolean(hstsVal);
  const hasHstsPreload = /preload/i.test(hstsVal);
  const cspHeader = headers['content-security-policy'] || '';
  const hasCsp = Boolean(cspHeader);
  const hasFrameProtection =
    Boolean(headers['x-frame-options']) || /frame-ancestors/i.test(cspHeader);
  const hasNoSniff = /nosniff/i.test(headers['x-content-type-options'] || '');
  const hasReferrerPolicy = Boolean(headers['referrer-policy']);
  const hasPermissionsPolicy = Boolean(headers['permissions-policy']);
  const hasCoop = Boolean(headers['cross-origin-opener-policy']);
  const hasCoep = Boolean(headers['cross-origin-embedder-policy']);
  const hasCorp = Boolean(headers['cross-origin-resource-policy']);

  let score = 100;
  const issues = [];

  // 1. SSL/TLS validity & expiry
  if (!tlsInfo.connected || !tlsInfo.valid) {
    score -= 35;
    issues.push({
      id: 'sec-ssl',
      category: 'security',
      title: 'SSL/TLS certificate invalid or unreachable',
      status: 'fail',
      explanation: `Could not verify a valid trusted TLS certificate on ${domain}:443 (${tlsInfo.authError || tlsInfo.reason || 'untrusted certificate'}). Browsers will show security warnings to visitors.`,
      howToFix:
        'Install a valid TLS certificate (such as Let’s Encrypt or your CDN’s managed SSL) covering the exact domain name and enable HTTPS on port 443.',
      impact: 'High',
      effort: 'Medium',
    });
  } else if (tlsInfo.daysRemaining < 21) {
    score -= 15;
    issues.push({
      id: 'sec-ssl',
      category: 'security',
      title: `SSL certificate expiring soon (${tlsInfo.daysRemaining} days left)`,
      status: 'warning',
      explanation: `The TLS certificate for ${domain} (issued by ${tlsInfo.issuer}) expires on ${tlsInfo.validTo} — only ${tlsInfo.daysRemaining} days remaining.`,
      howToFix:
        'Renew your SSL certificate immediately and verify automatic renewal (Certbot/ACME or CDN managed certs) is running.',
      impact: 'High',
      effort: 'Low',
    });
  } else {
    issues.push({
      id: 'sec-ssl',
      category: 'security',
      title: `SSL valid (${tlsInfo.daysRemaining} days remaining · ${tlsInfo.protocol || 'TLS'})`,
      status: 'pass',
      explanation: `Verified a trusted TLS certificate on ${domain} issued by ${tlsInfo.issuer}, valid for ${tlsInfo.daysRemaining} more days (${tlsInfo.protocol}).`,
      howToFix:
        'Keep certificate auto-renewal enabled so renewal happens at least 30 days before expiry.',
      impact: 'High',
      effort: 'Low',
    });
  }

  // 2. HTTPS & HTTP redirect
  if (!usedHttps || !httpRedirectsToHttps) {
    score -= !usedHttps ? 20 : 6;
    issues.push({
      id: 'sec-https-redirect',
      category: 'security',
      title: !usedHttps ? 'Site served over insecure HTTP' : 'HTTP does not redirect cleanly to HTTPS',
      status: !usedHttps ? 'fail' : 'warning',
      explanation: !usedHttps
        ? `${domain} failed to load over HTTPS and fell back to plain HTTP.`
        : `Requests to http://${domain}/ did not return a direct 301/308 redirect to https://.`,
      howToFix:
        'Configure a permanent 301 redirect from http:// to https:// at your CDN, reverse proxy, or web server.',
      impact: 'High',
      effort: 'Low',
    });
  }

  if (mixedContent.length > 0) {
    score -= Math.min(20, mixedContent.length * 6);
    issues.push({
      id: 'sec-mixed-content',
      category: 'security',
      title: `${mixedContent.length} insecure http:// mixed-content resource${mixedContent.length > 1 ? 's' : ''} on HTTPS page`,
      status: 'fail',
      explanation: `Found ${mixedContent.length} insecure http:// reference(s) (${mixedContent.slice(0, 3).map((m) => m.url).join(', ')}) inside an HTTPS page, which browsers block or flag as "Not Secure".`,
      howToFix: 'Update all asset URLs (scripts, stylesheets, images, iframes, form actions) to https://.',
      impact: 'High',
      effort: 'Low',
    });
  }

  // 3. Security headers check
  const missingHeaders = [];
  if (!hasHsts) missingHeaders.push('Strict-Transport-Security');
  if (!hasCsp) missingHeaders.push('Content-Security-Policy');
  if (!hasFrameProtection) missingHeaders.push('X-Frame-Options');
  if (!hasNoSniff) missingHeaders.push('X-Content-Type-Options');
  if (!hasReferrerPolicy) missingHeaders.push('Referrer-Policy');

  if (missingHeaders.length >= 3) {
    score -= 22;
    issues.push({
      id: 'sec-headers',
      category: 'security',
      title: `Missing ${missingHeaders.length} security headers`,
      status: 'warning',
      explanation: `Live HTTP headers on ${domain} are missing: ${missingHeaders.join(', ')}. These headers protect against clickjacking, MIME-sniffing, protocol downgrades, and XSS.`,
      howToFix: `Configure your CDN, Nginx, or Express Helmet middleware to send ${missingHeaders.join(', ')} on HTML responses.`,
      impact: 'High',
      effort: 'Low',
    });
  } else if (missingHeaders.length > 0) {
    score -= missingHeaders.length * 5;
    issues.push({
      id: 'sec-headers',
      category: 'security',
      title: `Missing security header${missingHeaders.length > 1 ? 's' : ''}: ${missingHeaders.join(', ')}`,
      status: 'warning',
      explanation: `${domain} sends most browser security headers, but is missing ${missingHeaders.join(', ')}.`,
      howToFix: `Add ${missingHeaders.join(' and ')} to your web server or CDN response headers.`,
      impact: 'Medium',
      effort: 'Low',
    });
  } else {
    issues.push({
      id: 'sec-headers',
      category: 'security',
      title: 'Core browser security headers present',
      status: 'pass',
      explanation:
        'Verified Strict-Transport-Security, Content-Security-Policy, clickjacking protection, X-Content-Type-Options, and Referrer-Policy.',
      howToFix:
        'Review CSP directives periodically to avoid overly broad wildcards or unsafe-inline rules.',
      impact: 'High',
      effort: 'Low',
    });
  }

  // 4. DNS & email anti-spoofing lookup (SPF/DMARC/CAA/DNSSEC)
  if (!dnsResult.hasSpf || !dnsResult.hasDmarc) {
    score -= 6;
    const missingDns = [!dnsResult.hasSpf && 'SPF', !dnsResult.hasDmarc && 'DMARC']
      .filter(Boolean)
      .join(' and ');
    issues.push({
      id: 'sec-dns',
      category: 'security',
      title: `DNS resolved (${dnsResult.ipv4[0] || dnsResult.ipv6[0] || 'A/AAAA'}), missing ${missingDns} record`,
      status: 'warning',
      explanation: `DNS resolves cleanly for ${domain} (${dnsResult.ipv4.length} IPv4, ${dnsResult.ipv6.length} IPv6), but no ${missingDns} TXT record was found to prevent email domain spoofing.`,
      howToFix: `Publish TXT records for ${!dnsResult.hasSpf ? 'SPF (v=spf1 ...) ' : ''}${!dnsResult.hasDmarc ? `and DMARC at _dmarc.${domain} (v=DMARC1; p=quarantine;)` : ''} in your DNS provider.`,
      impact: 'Medium',
      effort: 'Low',
    });
  } else {
    issues.push({
      id: 'sec-dns',
      category: 'security',
      title: `DNS, SPF, and DMARC verified${dnsResult.dnssecEnabled ? ' · DNSSEC active' : ''}`,
      status: 'pass',
      explanation: `DNS resolves reliably (${dnsResult.ipv4[0] || dnsResult.ipv6[0]}) with SPF, DMARC${dnsResult.hasCaa ? ', CAA' : ''}${dnsResult.hasDkimHint ? ', DKIM hint' : ''}.`,
      howToFix: 'Monitor DMARC aggregate reports and consider publishing a CAA record if not yet set.',
      impact: 'Medium',
      effort: 'Low',
    });
  }

  // 5. Passive exposed sensitive files check
  const exposedFiles = [];
  if (envProbe.status === 200 && !envProbe.isHtmlFallback && /=/.test(envProbe.body)) exposedFiles.push('/.env');
  if (gitProbe.status === 200 && !gitProbe.isHtmlFallback && /ref:/i.test(gitProbe.body)) exposedFiles.push('/.git/HEAD');
  if (phpProbe.status === 200 && /phpinfo|php version/i.test(phpProbe.body)) exposedFiles.push('/phpinfo.php');

  if (exposedFiles.length > 0) {
    score -= 28;
    issues.push({
      id: 'sec-exposed-files',
      category: 'security',
      title: `CRITICAL: Sensitive path exposed (${exposedFiles.join(', ')})`,
      status: 'fail',
      explanation: `Passive GET check found sensitive internal file(s) publicly accessible at ${exposedFiles.join(', ')}.`,
      howToFix: 'Block access to dotfiles (.env, .git) and diagnostic files in your web server/CDN immediately and rotate any exposed secrets.',
      impact: 'High',
      effort: 'Low',
    });
  } else {
    issues.push({
      id: 'sec-exposed-files',
      category: 'security',
      title: 'No exposed .env, .git, or phpinfo files detected',
      status: 'pass',
      explanation: 'Passive probe confirmed common sensitive endpoints are blocked or absent.',
      howToFix: 'Keep dotfile blocking enabled in production server configuration.',
      impact: 'High',
      effort: 'Low',
    });
  }

  const hasSecurityTxt =
    secTxtProbe.status === 200 && !secTxtProbe.isHtmlFallback && /contact:/i.test(secTxtProbe.body);

  // 6. Cookie security flags
  const insecureCookies = setCookies.filter(
    (c) => !/secure/i.test(c) || !/httponly/i.test(c) || !/samesite/i.test(c)
  );
  if (insecureCookies.length > 0) {
    score -= 5;
    issues.push({
      id: 'sec-cookies',
      category: 'security',
      title: `${insecureCookies.length} cookie(s) missing Secure, HttpOnly, or SameSite flags`,
      status: 'warning',
      explanation: 'Session or tracking cookies without Secure, HttpOnly, and SameSite=Lax/Strict are vulnerable to interception or CSRF.',
      howToFix: 'Set `Secure; HttpOnly; SameSite=Lax` on all session and authentication cookies.',
      impact: 'Medium',
      effort: 'Low',
    });
  }

  // 7. Outdated JS libraries, SRI & passive open-redirect param check
  const scriptSrcs = $('script[src]')
    .toArray()
    .map((el) => ({ src: el.attribs?.src || '', integrity: el.attribs?.integrity || '' }));
  const outdatedLibs = [];
  for (const s of scriptSrcs) {
    for (const pat of OUTDATED_JS_PATTERNS) {
      if (pat.regex.test(s.src)) {
        outdatedLibs.push(`${pat.name} (${pat.cve})`);
      }
    }
  }
  if (outdatedLibs.length > 0) {
    score -= 8;
    issues.push({
      id: 'sec-outdated-js',
      category: 'security',
      title: `Outdated client JS library detected: ${outdatedLibs[0]}`,
      status: 'warning',
      explanation: `Detected potentially vulnerable frontend library URL(s): ${outdatedLibs.join(', ')}.`,
      howToFix: 'Upgrade frontend vendor libraries to actively patched versions and run `npm audit`.',
      impact: 'Medium',
      effort: 'Medium',
    });
  }

  const externalScriptsNoSri = scriptSrcs.filter(
    (s) => /^https?:\/\//i.test(s.src) && !s.src.includes(domain) && !s.integrity
  ).length;
  if (externalScriptsNoSri > 0) {
    score -= 3;
    issues.push({
      id: 'sec-sri',
      category: 'security',
      title: `${externalScriptsNoSri} third-party script(s) lack Subresource Integrity (SRI)`,
      status: 'warning',
      explanation: 'External CDN scripts without `integrity="sha384-..."` cannot be verified if the CDN is compromised.',
      howToFix: 'Add `integrity` + `crossorigin="anonymous"` attributes to static third-party CDN scripts, or self-host bundles.',
      impact: 'Low',
      effort: 'Low',
    });
  }

  const openRedirectHints = $('a[href]')
    .toArray()
    .filter((el) => /[?&](?:redirect|next|returnUrl|url)=https?%3A|[?&](?:redirect|next|returnUrl|url)=https?:\/\//i.test(el.attribs?.href || ''))
    .length;
  if (openRedirectHints > 0) {
    score -= 3;
    issues.push({
      id: 'sec-open-redirect-hint',
      category: 'security',
      title: `${openRedirectHints} link(s) pass external URLs in redirect/next parameters`,
      status: 'warning',
      explanation: 'Links carrying full external URLs in redirect/next query params can enable phishing if the server does not allow-list targets.',
      howToFix: 'Validate redirect targets against an allow-list of relative paths or trusted origins on the server.',
      impact: 'Medium',
      effort: 'Low',
    });
  }

  // Cross-origin isolation & Permissions-Policy summary
  if (!hasPermissionsPolicy || !hasCoop) {
    score -= 3;
    issues.push({
      id: 'sec-isolation-headers',
      category: 'security',
      title: `Missing modern hardening headers (${[!hasPermissionsPolicy && 'Permissions-Policy', !hasCoop && 'COOP'].filter(Boolean).join(', ')})`,
      status: 'warning',
      explanation: 'Permissions-Policy restricts browser features (camera/mic/geolocation) and Cross-Origin-Opener-Policy isolates browsing context.',
      howToFix: 'Add `Permissions-Policy: camera=(), microphone=(), geolocation=()` and `Cross-Origin-Opener-Policy: same-origin`.',
      impact: 'Low',
      effort: 'Low',
    });
  }

  const finalScore = Math.max(15, Math.min(100, Math.round(score)));
  const note = !tlsInfo.valid
    ? 'SSL certificate needs attention and headers should be hardened.'
    : missingHeaders.length > 0
      ? `SSL valid (${tlsInfo.daysRemaining}d left); missing ${missingHeaders.slice(0, 2).join(', ')}.`
      : `SSL valid (${tlsInfo.daysRemaining}d left) and all core security headers active.`;

  return {
    category: 'security',
    label: 'Security',
    score: finalScore,
    note,
    metrics: {
      sslValid: tlsInfo.valid,
      sslIssuer: tlsInfo.issuer || 'N/A',
      sslExpiresInDays: tlsInfo.daysRemaining ?? null,
      tlsProtocol: tlsInfo.protocol || 'N/A',
      tlsCipher: tlsInfo.cipherName || 'N/A',
      alpnProtocol: tlsInfo.alpnProtocol || 'http/1.1',
      headers: {
        hsts: hasHsts,
        hstsPreload: hasHstsPreload,
        csp: hasCsp,
        xFrameOptions: hasFrameProtection,
        xContentTypeOptions: hasNoSniff,
        referrerPolicy: hasReferrerPolicy,
        permissionsPolicy: hasPermissionsPolicy,
        coop: hasCoop,
        coep: hasCoep,
        corp: hasCorp,
      },
      dnsResolved: dnsResult.resolved,
      ipv4Count: dnsResult.ipv4.length,
      ipv6Count: dnsResult.ipv6.length,
      hasSpf: dnsResult.hasSpf,
      hasDmarc: dnsResult.hasDmarc,
      hasCaa: dnsResult.hasCaa,
      hasDkimHint: dnsResult.hasDkimHint,
      dnssecEnabled: dnsResult.dnssecEnabled,
      hasSecurityTxt,
      exposedFilesCount: exposedFiles.length,
      outdatedLibsCount: outdatedLibs.length,
      externalScriptsNoSri,
    },
    issues,
  };
}
