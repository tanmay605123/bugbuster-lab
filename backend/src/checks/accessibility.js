/**
 * Live Accessibility Check Module.
 * Audits real HTML DOM elements with cheerio for:
 *   - Missing image `alt` attributes
 *   - Form inputs/selects/textareas lacking associated labels
 *   - Missing `<html lang>` attribute
 *   - Viewport zoom blocking (`user-scalable=no` / `maximum-scale=1`)
 *   - Empty buttons/links without accessible names
 *   - Missing `<main>` landmark or skipped heading levels
 */
export async function runAccessibilityCheck(snapshot) {
  const { domain, $ } = snapshot;

  const htmlLang = ($('html').attr('lang') || '').trim();
  const viewport = ($('meta[name="viewport"]').attr('content') || '').toLowerCase();
  const blocksZoom = /user-scalable\s*=\s*(no|0)/i.test(viewport) || /maximum-scale\s*=\s*1(\.0+)?\b/i.test(viewport);

  // 1. Image alt text audit
  const allImages = $('img').toArray();
  const imagesMissingAlt = allImages.filter((el) => el.attribs?.alt === undefined);

  // 2. Form control labels audit
  const formControls = $('input, select, textarea').toArray().filter((el) => {
    const type = (el.attribs?.type || 'text').toLowerCase();
    return !['hidden', 'submit', 'button', 'reset', 'image'].includes(type);
  });

  const labelForIds = new Set(
    $('label[for]')
      .toArray()
      .map((el) => el.attribs?.for)
      .filter(Boolean)
  );

  const unlabeledControls = formControls.filter((el) => {
    const id = el.attribs?.id;
    const hasForLabel = id && labelForIds.has(id);
    const wrappedByLabel = $(el).closest('label').length > 0;
    const hasAria = Boolean(el.attribs?.['aria-label'] || el.attribs?.['aria-labelledby']);
    const hasTitle = Boolean(el.attribs?.title);
    return !hasForLabel && !wrappedByLabel && !hasAria && !hasTitle;
  });

  // 3. Empty interactive buttons / links without accessible text
  const emptyInteractive = $('button, a[href]').toArray().filter((el) => {
    const text = $(el).text().replace(/\s+/g, ' ').trim();
    const aria = (el.attribs?.['aria-label'] || el.attribs?.['aria-labelledby'] || el.attribs?.title || '').trim();
    const imgAlt = $(el).find('img[alt]').toArray().some((img) => (img.attribs?.alt || '').trim().length > 0);
    return !text && !aria && !imgAlt;
  });

  // 4. Landmark, heading skips & duplicate IDs
  const hasMain = $('main, [role="main"]').length > 0;
  const headingLevels = $('h1, h2, h3, h4, h5, h6')
    .toArray()
    .map((el) => Number(el.tagName.slice(1)));
  let skippedHeadings = 0;
  for (let i = 1; i < headingLevels.length; i += 1) {
    if (headingLevels[i] - headingLevels[i - 1] > 1) {
      skippedHeadings += 1;
    }
  }

  const seenIds = new Set();
  const duplicateIds = new Set();
  for (const el of $('[id]').toArray()) {
    const idVal = (el.attribs?.id || '').trim();
    if (!idVal) continue;
    if (seenIds.has(idVal)) duplicateIds.add(idVal);
    else seenIds.add(idVal);
  }

  // 5. Skip link, positive tabindex focus order traps, ARIA misuse, and reduced-motion check
  const hasSkipLink = $('a[href^="#main"], a.skip-link, a[href="#content"]').length > 0;
  const positiveTabIndex = $('[tabindex]')
    .toArray()
    .filter((el) => Number(el.attribs?.tabindex) > 0).length;
  const ariaMisuse = $('[role="button"]:not(button):not(a), [aria-hidden="true"] a, [aria-hidden="true"] button').length;
  const hasReducedMotionCss = /prefers-reduced-motion/i.test(snapshot.html || '');

  let score = 100;
  const issues = [];

  if (imagesMissingAlt.length > 0) {
    score -= Math.min(25, imagesMissingAlt.length * 5);
    issues.push({
      id: 'a11y-img-alt',
      category: 'accessibility',
      title: `${imagesMissingAlt.length} of ${allImages.length} images missing alt text`,
      status: imagesMissingAlt.length >= 3 ? 'fail' : 'warning',
      explanation: `Found ${imagesMissingAlt.length} <img> element${imagesMissingAlt.length > 1 ? 's' : ''} on ${domain} without an alt attribute. Screen readers cannot describe images that lack alt text.`,
      howToFix:
        'Add concise, descriptive alt="..." text to every informative <img>, and use alt="" on decorative icons or background graphics.',
      impact: 'High',
      effort: 'Low',
    });
  } else {
    issues.push({
      id: 'a11y-img-alt',
      category: 'accessibility',
      title:
        allImages.length > 0
          ? `All ${allImages.length} images include alt attributes`
          : 'No images missing alt attributes',
      status: 'pass',
      explanation:
        allImages.length > 0
          ? `Checked ${allImages.length} <img> tags and confirmed every one carries an alt attribute.`
          : 'No <img> elements were missing alt attributes on this page.',
      howToFix: 'Keep adding meaningful alt descriptions whenever new images are uploaded.',
      impact: 'High',
      effort: 'Low',
    });
  }

  if (unlabeledControls.length > 0) {
    score -= Math.min(20, unlabeledControls.length * 7);
    issues.push({
      id: 'a11y-form-labels',
      category: 'accessibility',
      title: `${unlabeledControls.length} form field${unlabeledControls.length > 1 ? 's' : ''} missing accessible labels`,
      status: 'warning',
      explanation: `Detected ${unlabeledControls.length} of ${formControls.length} form inputs without a <label>, aria-label, or aria-labelledby. Placeholder text disappears on focus and is not a reliable label.`,
      howToFix:
        'Associate every input, select, and textarea with a visible <label for="input-id"> or an explicit aria-label.',
      impact: 'Medium',
      effort: 'Low',
    });
  } else if (formControls.length > 0) {
    issues.push({
      id: 'a11y-form-labels',
      category: 'accessibility',
      title: `All ${formControls.length} form fields have labels`,
      status: 'pass',
      explanation: `Checked ${formControls.length} form controls and confirmed each has an associated label or ARIA name.`,
      howToFix: 'Keep visible labels paired with inputs for clarity across assistive tech and mobile.',
      impact: 'Medium',
      effort: 'Low',
    });
  }

  if (!htmlLang) {
    score -= 10;
    issues.push({
      id: 'a11y-html-lang',
      category: 'accessibility',
      title: 'Missing lang attribute on <html>',
      status: 'warning',
      explanation:
        'The root <html> tag has no lang="..." attribute, so screen readers may guess the wrong pronunciation rules.',
      howToFix: 'Add the primary language code to the root tag, e.g. <html lang="en">.',
      impact: 'Medium',
      effort: 'Low',
    });
  } else {
    issues.push({
      id: 'a11y-html-lang',
      category: 'accessibility',
      title: `Document language declared (lang="${htmlLang}")`,
      status: 'pass',
      explanation: `Found <html lang="${htmlLang}"> so assistive technology uses the right voice and pronunciation.`,
      howToFix: 'Also add lang="..." attributes on inline phrases in other languages if needed.',
      impact: 'Low',
      effort: 'Low',
    });
  }

  if (blocksZoom) {
    score -= 14;
    issues.push({
      id: 'a11y-zoom',
      category: 'accessibility',
      title: 'Viewport meta tag prevents pinch-to-zoom',
      status: 'fail',
      explanation:
        'Found user-scalable=no or maximum-scale=1 in <meta name="viewport">, which blocks low-vision users from zooming in on mobile.',
      howToFix:
        'Use <meta name="viewport" content="width=device-width, initial-scale=1.0" /> without user-scalable=no or maximum-scale=1.',
      impact: 'High',
      effort: 'Low',
    });
  }

  if (emptyInteractive.length > 0) {
    score -= Math.min(16, emptyInteractive.length * 4);
    issues.push({
      id: 'a11y-empty-controls',
      category: 'accessibility',
      title: `${emptyInteractive.length} icon button${emptyInteractive.length > 1 ? 's' : ''} or link${emptyInteractive.length > 1 ? 's' : ''} lack accessible text`,
      status: 'warning',
      explanation: `Found ${emptyInteractive.length} interactive <button> or <a> elements with no visible text, aria-label, or image alt text.`,
      howToFix:
        'Add a clear aria-label="..." (for example, aria-label="Open menu") on icon-only buttons and links.',
      impact: 'Medium',
      effort: 'Low',
    });
  }

  if (!hasMain || skippedHeadings > 0) {
    score -= 6;
    issues.push({
      id: 'a11y-landmarks',
      category: 'accessibility',
      title: !hasMain ? 'Missing <main> landmark region' : `Heading hierarchy skips ${skippedHeadings} level(s)`,
      status: 'warning',
      explanation: !hasMain
        ? 'No <main> element (or role="main") was found to help keyboard and screen-reader users jump past navigation.'
        : `Headings jump over levels ${skippedHeadings} time(s) (for example, jumping from <h1> straight to <h3>).`,
      howToFix: !hasMain
        ? 'Wrap the primary page content inside a <main> element.'
        : 'Keep heading levels sequential (h1 → h2 → h3) without skipping levels.',
      impact: 'Low',
      effort: 'Low',
    });
  }

  if (duplicateIds.size > 0) {
    score -= Math.min(10, duplicateIds.size * 3);
    issues.push({
      id: 'a11y-duplicate-ids',
      category: 'accessibility',
      title: `${duplicateIds.size} duplicate HTML id attribute${duplicateIds.size > 1 ? 's' : ''} found`,
      status: 'warning',
      wcag: 'WCAG 4.1.1 / 4.1.2 (Level A)',
      explanation: `Duplicate id values (${Array.from(duplicateIds).slice(0, 4).join(', ')}) break <label for="..."> and aria-labelledby associations for screen readers.`,
      howToFix: 'Ensure every id attribute in the DOM is unique across the page.',
      impact: 'Medium',
      effort: 'Low',
    });
  }

  if (!hasSkipLink) {
    score -= 3;
    issues.push({
      id: 'a11y-skip-link',
      category: 'accessibility',
      title: 'Missing keyboard "Skip to main content" link',
      status: 'warning',
      wcag: 'WCAG 2.4.1 Bypass Blocks (Level A)',
      explanation: 'Keyboard and switch users have to tab through the entire header navigation on every page load without a skip link.',
      howToFix: 'Add `<a href="#main-content" class="skip-link">Skip to main content</a>` as the first element inside <body>.',
      impact: 'Medium',
      effort: 'Low',
    });
  }

  if (positiveTabIndex > 0 || ariaMisuse > 0) {
    score -= 5;
    issues.push({
      id: 'a11y-aria-focus',
      category: 'accessibility',
      title: `${positiveTabIndex} positive tabindex · ${ariaMisuse} ARIA focus/role issue(s)`,
      status: 'warning',
      wcag: 'WCAG 2.4.3 Focus Order / 4.1.2 Name, Role, Value (Level A)',
      explanation: 'Positive tabindex (>0) disrupts natural keyboard order, and interactive elements inside aria-hidden="true" trap screen-reader focus.',
      howToFix: 'Use tabindex="0" or native <button>/<a> elements, and never place focusable controls inside aria-hidden="true".',
      impact: 'Medium',
      effort: 'Low',
    });
  }

  // Ensure every accessibility issue carries a WCAG 2.2 criterion tag
  const WCAG_MAP = {
    'a11y-img-alt': 'WCAG 1.1.1 Non-text Content (Level A)',
    'a11y-form-labels': 'WCAG 1.3.1 / 3.3.2 Labels or Instructions (Level A)',
    'a11y-html-lang': 'WCAG 3.1.1 Language of Page (Level A)',
    'a11y-zoom': 'WCAG 1.4.4 Resize Text (Level AA)',
    'a11y-empty-controls': 'WCAG 4.1.2 Name, Role, Value (Level A)',
    'a11y-landmarks': 'WCAG 1.3.1 Info and Relationships (Level A)',
    'a11y-skip-link': 'WCAG 2.4.1 Bypass Blocks (Level A)',
    'a11y-aria-focus': 'WCAG 2.4.3 Focus Order (Level A)',
    'a11y-duplicate-ids': 'WCAG 4.1.1 Parsing / 4.1.2 Name, Role, Value (Level A)',
  };
  for (const iss of issues) {
    if (!iss.wcag && WCAG_MAP[iss.id]) iss.wcag = WCAG_MAP[iss.id];
  }

  const finalScore = Math.max(15, Math.min(100, Math.round(score)));
  const note =
    imagesMissingAlt.length > 0 || unlabeledControls.length > 0
      ? `${imagesMissingAlt.length} image(s) missing alt · ${unlabeledControls.length} unlabeled form field(s).`
      : 'Good alt text, form labels, and language metadata detected in DOM.';

  return {
    category: 'accessibility',
    label: 'Accessibility',
    score: finalScore,
    note,
    metrics: {
      htmlLang: htmlLang || 'missing',
      totalImages: allImages.length,
      imagesMissingAlt: imagesMissingAlt.length,
      formControls: formControls.length,
      unlabeledInputs: unlabeledControls.length,
      emptyInteractive: emptyInteractive.length,
      hasMainLandmark: hasMain,
      blocksZoom,
      hasSkipLink,
      positiveTabIndex,
      ariaMisuse,
      hasReducedMotionCss,
    },
    issues,
  };
}
