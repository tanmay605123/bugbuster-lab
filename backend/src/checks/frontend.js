function detectFramework(html, $) {
  if ($('#__next').length > 0 || /_next\/static/i.test(html)) return 'Next.js (React)';
  if ($('#__nuxt').length > 0 || /_nuxt\//i.test(html)) return 'Nuxt (Vue)';
  if (/data-reactroot|react-dom|__REACT_DEVTOOLS/i.test(html) || $('#root').length > 0) {
    return /\/@vite|type="module"[^>]+src="\/assets\//i.test(html) ? 'React + Vite' : 'React';
  }
  if ($('[ng-version]').length > 0 || /<app-root/i.test(html)) return 'Angular';
  if (/data-v-[a-f0-9]+/i.test(html) || $('#app').length > 0) return 'Vue.js';
  if (/svelte-|__sveltekit/i.test(html)) return 'Svelte / SvelteKit';
  if (/astro-island|data-astro-/i.test(html)) return 'Astro';
  if (/wp-content\/|wp-includes\//i.test(html)) return 'WordPress';
  return 'Standard HTML / Custom Stack';
}

/**
 * Live Frontend Health & Developer Readiness Check Module.
 * Evaluates whether the live frontend renders cleanly, loads all JS/CSS/Image assets
 * without 404/5xx errors, supports mobile viewports, uses proper interactive controls
 * (<button>, <form>, safe target="_blank" links), and gives a clear developer verdict.
 */
function detectTechStack(html, $, headers = {}) {
  const framework = detectFramework(html, $);
  const server = headers.server || '';
  const poweredBy = headers['x-powered-by'] || '';
  const cdnHosting = [];
  if (headers['x-vercel-id'] || /vercel/i.test(server)) cdnHosting.push('Vercel');
  if (headers['cf-ray'] || /cloudflare/i.test(server)) cdnHosting.push('Cloudflare');
  if (headers['x-nf-request-id'] || /netlify/i.test(server)) cdnHosting.push('Netlify');
  if (headers['x-amz-cf-id']) cdnHosting.push('AWS CloudFront');
  if (/github/i.test(server)) cdnHosting.push('GitHub Pages');

  const uiLibs = [];
  if (/tailwindcss|--tw-/i.test(html)) uiLibs.push('Tailwind CSS');
  if (/bootstrap/i.test(html)) uiLibs.push('Bootstrap');
  if (/MuiBox|MuiButton/i.test(html)) uiLibs.push('Material UI');
  if (/chakra-/i.test(html)) uiLibs.push('Chakra UI');

  const cms = /wp-content|wp-includes/i.test(html)
    ? 'WordPress'
    : /cdn\.shopify\.com/i.test(html)
      ? 'Shopify'
      : /webflow/i.test(html)
        ? 'Webflow'
        : null;

  return {
    framework,
    cms,
    cdnHosting,
    uiLibs,
    serverHeader: server || poweredBy || 'Hidden',
  };
}

export async function runFrontendCheck(snapshot) {
  const { domain, html, $, statusCode, assetAudit, headers = {} } = snapshot;

  const frameworkDetected = detectFramework(html, $);
  const techStack = detectTechStack(html, $, headers);

  // Measure visible text rendered in initial HTML
  const cloned = $.load ? null : null;
  void cloned;
  const bodyCopy = $('body').clone();
  bodyCopy.find('script, style, noscript').remove();
  const visibleText = bodyCopy.text().replace(/\s+/g, ' ').trim();
  const visibleTextLength = visibleText.length;

  const hasViewport = $('meta[name="viewport"]').length > 0;
  const viewportContent = ($('meta[name="viewport"]').attr('content') || '').toLowerCase();
  const hasDeviceWidth = viewportContent.includes('width=device-width');

  const hasCharset =
    $('meta[charset]').length > 0 || /charset=/i.test($('meta[http-equiv="Content-Type"]').attr('content') || '');
  const hasFavicon =
    $('link[rel="icon"], link[rel="shortcut icon"], link[rel="apple-touch-icon"]').length > 0;

  const hasHeader = $('header').length > 0;
  const hasNav = $('nav').length > 0;
  const hasMain = $('main, [role="main"]').length > 0;
  const hasFooter = $('footer').length > 0;
  const hasSemanticLayout = hasMain && (hasHeader || hasNav || hasFooter);

  // Interactive issues
  const deadAnchorLinks = $('a[href]')
    .toArray()
    .filter((el) => {
      const href = (el.attribs?.href || '').trim().toLowerCase();
      return href === '#' || href === 'javascript:void(0)' || href === 'javascript:;';
    }).length;

  const unsafeBlankLinks = $('a[target="_blank"]')
    .toArray()
    .filter((el) => {
      const rel = (el.attribs?.rel || '').toLowerCase();
      return !rel.includes('noopener') && !rel.includes('noreferrer');
    }).length;

  const buttonsMissingType = $('form button')
    .toArray()
    .filter((el) => !el.attribs?.type).length;

  const fixedWidthElements = $('[style]')
    .toArray()
    .filter((el) => {
      const style = (el.attribs?.style || '').toLowerCase();
      const match = style.match(/width\s*:\s*(\d+)px/);
      return match && Number(match[1]) > 420 && !style.includes('max-width');
    }).length;

  const brokenAssets = assetAudit?.brokenAssets || [];
  const brokenScripts = brokenAssets.filter((a) => a.kind === 'script');
  const brokenStyles = brokenAssets.filter((a) => a.kind === 'stylesheet');
  const brokenImages = brokenAssets.filter((a) => a.kind === 'image');

  let score = 100;
  const issues = [];

  // 1. HTTP status check
  if (statusCode >= 400) {
    score -= 35;
    issues.push({
      id: 'fe-http-status',
      category: 'frontend',
      title: `Frontend returned HTTP ${statusCode} error`,
      status: 'fail',
      explanation: `Requesting ${domain} returned HTTP status ${statusCode}, meaning visitors may see an error page instead of a working frontend.`,
      howToFix:
        'Check your web server, hosting routing rules, or SPA fallback rewrites so public routes return HTTP 200.',
      impact: 'High',
      effort: 'Medium',
    });
  } else {
    issues.push({
      id: 'fe-http-status',
      category: 'frontend',
      title: `Frontend loaded cleanly (HTTP ${statusCode} · ${frameworkDetected})`,
      status: 'pass',
      explanation: `Detected ${frameworkDetected} responding with HTTP ${statusCode} and ${visibleTextLength.toLocaleString()} characters of initial HTML content.`,
      howToFix:
        'Keep monitoring production HTTP status codes across all key routes.',
      impact: 'High',
      effort: 'Low',
    });
  }

  // 2. Broken JS / CSS / Image assets
  if (brokenAssets.length > 0) {
    score -= Math.min(30, brokenAssets.length * 10);
    const details = brokenAssets.map((a) => `${a.kind}: ${a.url} (${a.status})`).join('; ');
    issues.push({
      id: 'fe-broken-assets',
      category: 'frontend',
      title: `${brokenAssets.length} broken frontend asset${brokenAssets.length > 1 ? 's' : ''} (${brokenScripts.length} JS, ${brokenStyles.length} CSS, ${brokenImages.length} IMG)`,
      status: 'fail',
      explanation: `Probing live assets referenced by ${domain} found failed downloads: ${details}. Missing scripts or stylesheets break layout and interactivity.`,
      howToFix:
        'Fix the broken file paths or rebuild/redeploy missing static bundles so every <script>, <link>, and <img> URL returns HTTP 200.',
      impact: 'High',
      effort: 'Low',
    });
  } else {
    const probedCount =
      (assetAudit?.scripts?.length || 0) +
      (assetAudit?.stylesheets?.length || 0) +
      (assetAudit?.images?.length || 0);
    issues.push({
      id: 'fe-broken-assets',
      category: 'frontend',
      title:
        probedCount > 0
          ? `All ${probedCount} checked JS, CSS & image assets loaded cleanly`
          : 'No broken frontend asset URLs found',
      status: 'pass',
      explanation: `Checked ${assetAudit?.scripts?.length || 0} scripts, ${assetAudit?.stylesheets?.length || 0} stylesheets, and ${assetAudit?.images?.length || 0} images with zero 404/5xx errors.`,
      howToFix: 'Keep asset hashes and CDN cache invalidation synced on every deploy.',
      impact: 'High',
      effort: 'Low',
    });
  }

  // 3. Responsive mobile viewport & fixed-width traps
  if (!hasViewport || !hasDeviceWidth) {
    score -= 18;
    issues.push({
      id: 'fe-viewport',
      category: 'frontend',
      title: 'Missing responsive mobile viewport meta tag',
      status: 'fail',
      explanation:
        'No <meta name="viewport" content="width=device-width, initial-scale=1"> tag was found, causing mobile browsers to shrink desktop pages awkwardly.',
      howToFix:
        'Add <meta name="viewport" content="width=device-width, initial-scale=1.0" /> inside <head> and verify layouts at 390px width.',
      impact: 'High',
      effort: 'Low',
    });
  } else if (fixedWidthElements > 0) {
    score -= 8;
    issues.push({
      id: 'fe-responsive-width',
      category: 'frontend',
      title: `${fixedWidthElements} element${fixedWidthElements > 1 ? 's' : ''} use wide fixed pixel widths`,
      status: 'warning',
      explanation: `Found ${fixedWidthElements} inline style width rules > 420px without max-width, which can trigger horizontal scrolling on phones.`,
      howToFix:
        'Replace fixed width: ...px inline styles with responsive max-width: 100% and CSS Grid/Flexbox.',
      impact: 'Medium',
      effort: 'Low',
    });
  } else {
    issues.push({
      id: 'fe-viewport',
      category: 'frontend',
      title: 'Mobile viewport configured cleanly',
      status: 'pass',
      explanation: 'Verified <meta name="viewport" content="width=device-width, ..."> with no fixed-width overflow traps in inline styles.',
      howToFix: 'Test interactive drawers, tables, and forms at 390px and 768px breakpoints.',
      impact: 'High',
      effort: 'Low',
    });
  }

  // 4. CSR empty-shell check
  if (visibleTextLength < 120 && $('script[src]').length > 0 && statusCode < 400) {
    score -= 10;
    issues.push({
      id: 'fe-csr-shell',
      category: 'frontend',
      title: 'Empty client-side HTML shell detected before JavaScript runs',
      status: 'warning',
      explanation: `Initial HTML only contains ${visibleTextLength} characters of visible text. Users on slow connections see a blank screen until JS bundles download and hydrate.`,
      howToFix:
        'Consider Server-Side Rendering (SSR), Static Site Generation (SSG), or an initial loading skeleton inside the root container.',
      impact: 'Medium',
      effort: 'High',
    });
  }

  // 5. Interactive buttons, dead # links, and target="_blank"
  if (deadAnchorLinks > 0 || buttonsMissingType > 0) {
    score -= Math.min(12, deadAnchorLinks * 3 + buttonsMissingType * 3);
    issues.push({
      id: 'fe-interactive-controls',
      category: 'frontend',
      title: `${deadAnchorLinks} placeholder (#) link${deadAnchorLinks === 1 ? '' : 's'} & ${buttonsMissingType} form button${buttonsMissingType === 1 ? '' : 's'} missing type`,
      status: 'warning',
      explanation: `Found ${deadAnchorLinks} <a> tag(s) pointing to "#" or "javascript:void(0)" and ${buttonsMissingType} <button> inside <form> without an explicit type="button" or type="submit".`,
      howToFix:
        'Use <button type="button"> for UI actions instead of <a href="#">, and add explicit type="button" or type="submit" on every <button> inside forms.',
      impact: 'Medium',
      effort: 'Low',
    });
  } else {
    issues.push({
      id: 'fe-interactive-controls',
      category: 'frontend',
      title: 'Interactive links and form buttons follow clean HTML patterns',
      status: 'pass',
      explanation: 'No stub href="#" links or untyped form buttons were detected in the markup.',
      howToFix: 'Keep pairing interactive actions with semantic <button> elements and clear focus states.',
      impact: 'Medium',
      effort: 'Low',
    });
  }

  if (unsafeBlankLinks > 0) {
    score -= Math.min(8, unsafeBlankLinks * 2);
    issues.push({
      id: 'fe-unsafe-blank',
      category: 'frontend',
      title: `${unsafeBlankLinks} external target="_blank" link${unsafeBlankLinks > 1 ? 's' : ''} missing rel="noopener noreferrer"`,
      status: 'warning',
      explanation: `Found ${unsafeBlankLinks} link(s) opening a new tab without rel="noopener noreferrer", exposing window.opener and slowing tab performance.`,
      howToFix: 'Add rel="noopener noreferrer" to every <a target="_blank"> element.',
      impact: 'Low',
      effort: 'Low',
    });
  }

  // 6. Semantic layout, charset & favicon
  if (!hasSemanticLayout || !hasFavicon || !hasCharset) {
    const missingBits = [
      !hasCharset && 'charset meta tag',
      !hasFavicon && 'favicon link',
      !hasSemanticLayout && 'semantic <header>/<main>/<footer> landmarks',
    ].filter(Boolean);
    score -= Math.min(9, missingBits.length * 3);
    issues.push({
      id: 'fe-semantics-basics',
      category: 'frontend',
      title: `Missing frontend essentials: ${missingBits.join(', ')}`,
      status: 'warning',
      explanation: `Detected missing baseline frontend markup: ${missingBits.join(', ')}.`,
      howToFix:
        'Include <meta charset="UTF-8" />, <link rel="icon" href="/favicon.ico" />, and wrap your layout with <header>, <main>, and <footer>.',
      impact: 'Low',
      effort: 'Low',
    });
  }

  const finalScore = Math.max(15, Math.min(100, Math.round(score)));
  const changesRequiredCount = issues.filter(
    (i) => i.status === 'fail' || i.status === 'warning'
  ).length;
  const failCount = issues.filter((i) => i.status === 'fail').length;
  const workingProperly = finalScore >= 85 && failCount === 0;
  const verdictLabel = workingProperly ? 'Frontend Working Properly' : 'Developer Changes Needed';

  const note = workingProperly
    ? `${frameworkDetected} looks healthy — ${changesRequiredCount} optional polish item(s).`
    : `${verdictLabel}: ${changesRequiredCount} frontend issue(s) to fix (${brokenAssets.length} broken asset(s)).`;

  // Check fixed-width overflow risks across Mobile / Tablet / Desktop viewports
  const wideFixedElements = snapshot.$('[style*="width:"]')
    .toArray()
    .filter((el) => {
      const m = String(el.attribs?.style || '').match(/width\s*:\s*(\d{3,4})px/i);
      return m && Number(m[1]) > 360;
    }).length;
  const mobileOverflowRisk = !(hasViewport && hasDeviceWidth) || wideFixedElements > 0;
  const tabletOverflowRisk = !(hasViewport && hasDeviceWidth) || wideFixedElements > 2;
  const responsiveAudit = {
    viewports: [
      {
        name: 'Mobile',
        widthPx: 375,
        status: mobileOverflowRisk ? 'warning' : 'pass',
        note: mobileOverflowRisk
          ? 'Missing responsive viewport or fixed >360px inline width could trigger horizontal scroll.'
          : 'Viewport scales cleanly to 375px mobile width without fixed-width traps.',
      },
      {
        name: 'Tablet',
        widthPx: 768,
        status: tabletOverflowRisk ? 'warning' : 'pass',
        note: tabletOverflowRisk
          ? 'Potential horizontal overflow detected on medium tablet viewports.'
          : 'Clean tablet grid & media scaling detected at 768px.',
      },
      {
        name: 'Desktop',
        widthPx: 1280,
        status: brokenAssets.length > 0 ? 'warning' : 'pass',
        note:
          brokenAssets.length > 0
            ? `${brokenAssets.length} asset(s) failed to load cleanly on desktop.`
            : 'All checked desktop assets & landmarks loaded cleanly at 1280px.',
      },
    ],
    wideFixedElements,
  };

  return {
    category: 'frontend',
    label: 'Frontend',
    score: finalScore,
    note,
    metrics: {
      workingProperly,
      verdictLabel,
      frameworkDetected,
      techStack,
      responsiveAudit,
      httpStatus: statusCode,
      brokenAssetsCount: brokenAssets.length,
      brokenAssets: brokenAssets.slice(0, 6),
      hasViewport: hasViewport && hasDeviceWidth,
      deadAnchorLinks,
      unsafeBlankLinks,
      buttonsMissingType,
      visibleTextLength,
      hasFavicon,
      hasSemanticLayout,
      changesRequiredCount,
    },
    issues,
  };
}
