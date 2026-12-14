import tls from 'node:tls';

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
        rejectUnauthorized: false,
      },
      () => {
        try {
          const cert = socket.getPeerCertificate();
          const protocol = socket.getProtocol();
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
  const { domain, headers, usedHttps, httpRedirectsToHttps, assetAudit } = snapshot;
  const tlsInfo = await inspectTlsCertificate(domain);
  const mixedContent = assetAudit?.mixedContent || [];

  const hasHsts = Boolean(headers['strict-transport-security']);
  const cspHeader = headers['content-security-policy'] || '';
  const hasCsp = Boolean(cspHeader);
  const hasFrameProtection =
    Boolean(headers['x-frame-options']) || /frame-ancestors/i.test(cspHeader);
  const hasNoSniff = /nosniff/i.test(headers['x-content-type-options'] || '');
  const hasReferrerPolicy = Boolean(headers['referrer-policy']);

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

  // 4. DNS & email anti-spoofing lookup (SPF/DMARC)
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
      title: 'DNS, SPF, and DMARC records verified',
      status: 'pass',
      explanation: `DNS resolves reliably (${dnsResult.ipv4[0] || dnsResult.ipv6[0]}) with both SPF and DMARC anti-spoofing records active.`,
      howToFix: 'Monitor DMARC aggregate reports to ensure legitimate mail senders stay aligned.',
      impact: 'Medium',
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
      headers: {
        hsts: hasHsts,
        csp: hasCsp,
        xFrameOptions: hasFrameProtection,
        xContentTypeOptions: hasNoSniff,
        referrerPolicy: hasReferrerPolicy,
      },
      dnsResolved: dnsResult.resolved,
      ipv4Count: dnsResult.ipv4.length,
      ipv6Count: dnsResult.ipv6.length,
      hasSpf: dnsResult.hasSpf,
      hasDmarc: dnsResult.hasDmarc,
    },
    issues,
  };
}
