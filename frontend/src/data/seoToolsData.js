export const BASE_URL = 'https://bugbuster-lab.vercel.app';

export const SEO_TOOL_PAGES = [
  {
    slug: 'website-speed-test',
    path: '/website-speed-test',
    title: 'Free Website Speed Test & Core Web Vitals Checker — BugBuster Lab',
    description:
      'Run a free live website speed test measuring LCP, INP, CLS, FCP, TBT, carbon footprint, and render-blocking assets with plain-English and developer fixes.',
    badge: 'Performance & Core Web Vitals',
    h1: 'Free Website Speed Test & Core Web Vitals Checker',
    subtitle:
      'Measure real loading speed, LCP, INP, CLS, page weight breakdown, HTTP/3 readiness, and digital carbon footprint in seconds.',
    mode: 'website',
    placeholder: 'https://your-website.com',
    ctaLabel: 'Test Site Speed',
    sampleChips: ['example.com', 'bugbuster-lab.vercel.app'],
    checklist: [
      'Largest Contentful Paint (LCP), First Contentful Paint (FCP), and Speed Index timing',
      'Cumulative Layout Shift (CLS) stability and Interaction to Next Paint (INP) responsiveness',
      'Page weight breakdown across JavaScript, CSS, images, and web fonts',
      'Compression checks (Brotli / Gzip), cache-control TTLs, and HTTP/2 or HTTP/3 support',
      'Third-party script weight and digital carbon footprint (grams CO2 per page view)',
      'Prioritized fixes with copyable React, Next.js, Nginx, and Vercel configuration snippets',
    ],
    sections: [
      {
        heading: 'Why Website Speed and Core Web Vitals Matter for Rankings and Revenue',
        paragraphs: [
          'Visitors decide within three seconds whether a web page feels trustworthy. When hero headlines delay rendering or navigation buttons lag after a tap, bounce rates climb and conversion rates fall across mobile and desktop sessions alike. Search engines also evaluate Core Web Vitals—specifically Largest Contentful Paint (LCP), Interaction to Next Paint (INP), and Cumulative Layout Shift (CLS)—as direct page experience signals in organic search.',
          'Many legacy auditing dashboards dump dozens of milliseconds and waterfall jargon without explaining what to change first. BugBuster Lab runs live checks against your public URL, calculates exact transfer sizes and cache headers, and presents both a Beginner Mode explanation and an Expert Mode implementation snippet tailored to modern frameworks like Vite, React, Next.js, Express, Nginx, and Vercel.',
        ],
      },
      {
        heading: 'How to Fix Slow Pages in 15 Minutes or Less',
        paragraphs: [
          'Start with the highest impact bottlenecks surfaced in your scan report. In most modern web applications, oversized unoptimized hero images account for more than half of initial byte weight. Converting hero graphics to WebP or AVIF, specifying explicit width and height attributes to eliminate layout shift, and adding a preload link tag for the primary image frequently shaves more than a full second off LCP.',
          'Next, verify that static JavaScript bundles and stylesheets are served with immutable long-lived Cache-Control headers and Brotli compression enabled at the CDN layer. Finally, review your third-party analytics and chat scripts: deferring non-critical scripts until after hydration keeps the main thread responsive so user taps register immediately under 200 milliseconds.',
        ],
      },
    ],
    faqs: [
      {
        q: 'What is a good Core Web Vitals score on BugBuster Lab?',
        a: 'Aim for LCP at or below 2.5 seconds, INP at or below 200 milliseconds, CLS at or below 0.1, and an overall Performance score of 85 or higher.',
      },
      {
        q: 'Does the speed test work on React, Next.js, and static websites?',
        a: 'Yes. BugBuster Lab inspects live HTML responses, headers, script payloads, CSS bundles, and Google PageSpeed Insights telemetry regardless of your frontend stack or hosting provider.',
      },
      {
        q: 'How is the website carbon footprint calculated?',
        a: 'We measure transferred bytes across HTML, scripts, stylesheets, images, and fonts, combine that with sustainable-web energy intensity factors, and show estimated grams of CO2 per visit plus practical weight-reduction wins.',
      },
    ],
  },
  {
    slug: 'seo-checker',
    path: '/seo-checker',
    title: 'Free Technical SEO Checker & Meta Tag Analyzer — BugBuster Lab',
    description:
      'Audit titles, meta descriptions, canonical URLs, headings, image alt coverage, JSON-LD structured data, sitemaps, and duplicate metadata across up to 25 pages.',
    badge: 'Technical SEO & Crawlability',
    h1: 'Free Technical SEO Checker & On-Page Audit Tool',
    subtitle:
      'Crawl up to 25 pages of your domain to uncover missing titles, broken internal links, thin content, heading gaps, and missing structured data.',
    mode: 'website',
    placeholder: 'https://your-website.com',
    ctaLabel: 'Run SEO Audit',
    sampleChips: ['example.com', 'bugbuster-lab.vercel.app'],
    checklist: [
      'Title tag length, meta description uniqueness, and canonical URL verification',
      'Single H1 validation and logical H1–H3 heading hierarchy map across your page',
      'Open Graph, Twitter Card social preview cards, favicon, and Web Manifest checks',
      'Multi-page same-domain crawl (up to 25 URLs) for duplicate titles and broken links',
      'JSON-LD schema validation (SoftwareApplication, FAQPage, Organization, Article)',
      'Auto-generated Fix Pack containing ready-to-deploy robots.txt, sitemap.xml, and meta tags',
    ],
    sections: [
      {
        heading: 'Make Your Pages Understandable to Search Engines and Social Networks',
        paragraphs: [
          'Even great products fail to rank on Google when crawlers encounter empty JavaScript shells, duplicate title tags, missing canonical links, or blocked indexing rules. A clean technical SEO foundation guarantees search engines can discover every important landing page, understand its primary topic from the heading structure, and display compelling rich snippets in results.',
          'BugBuster Lab inspects every critical on-page signal in one pass: title length, meta description clarity, robots directives, hreflang attributes, Open Graph images for LinkedIn and WhatsApp sharing, Flesch readability, top keyword density, and image alt coverage.',
        ],
      },
      {
        heading: 'Ready-to-Deploy Fix Pack for Instant SEO Gains',
        paragraphs: [
          'Instead of stopping at warnings, the SEO audit calculates projected points gained for each issue and lets you download a ready-to-use Fix Pack tailored to your scanned domain. Within seconds you can copy a valid robots.txt, sitemap.xml, canonical meta block, or JSON-LD schema straight into your repository or paste our generated AI prompt directly into Cursor, Claude Code, or Codex.',
        ],
      },
    ],
    faqs: [
      {
        q: 'How many pages does BugBuster Lab crawl during an SEO check?',
        a: 'Each live scan analyzes the entry URL in depth and crawls up to 25 internal links on the same domain to detect duplicate titles, duplicate meta descriptions, redirect chains, and 404 responses.',
      },
      {
        q: 'Why does a React or Vite site sometimes fail Google indexing?',
        a: 'Pure client-side SPAs serve an empty root div until JavaScript runs. Adding build-time prerendering or server-side HTML ensures search crawlers immediately see headings, body text, canonical links, and JSON-LD.',
      },
      {
        q: 'Does the SEO checker verify structured data?',
        a: 'Yes. We parse application/ld+json blocks on your page, confirm valid JSON syntax and @type declarations, and highlight opportunities to add Organization, SoftwareApplication, or FAQPage schema.',
      },
    ],
  },
  {
    slug: 'accessibility-checker-wcag',
    path: '/accessibility-checker-wcag',
    title: 'Free WCAG 2.2 Accessibility Checker & Contrast Audit — BugBuster Lab',
    description:
      'Test any website against WCAG 2.2 AA rules: color contrast, form labels, landmark regions, keyboard focus, skip links, alt text, and tap target sizes.',
    badge: 'WCAG 2.2 AA Compliance',
    h1: 'Free WCAG 2.2 Accessibility Checker',
    subtitle:
      'Catch color contrast issues, missing form labels, ARIA errors, broken landmarks, and small mobile tap targets with step-by-step HTML fixes.',
    mode: 'website',
    placeholder: 'https://your-website.com',
    ctaLabel: 'Check Accessibility',
    sampleChips: ['example.com', 'bugbuster-lab.vercel.app'],
    checklist: [
      'HTML lang attribute, skip-to-content link, and semantic <header>/<main>/<nav>/<footer> landmarks',
      'Image alt attribute coverage across informational and decorative graphics',
      'Form control label association and accessible button / link names for screen readers',
      'Heading level continuity so keyboard and assistive tech users can navigate sections',
      'Viewport responsive checks across 360px, 390px, 768px, and 1280px breakpoints',
      'Plain-English explanations paired with exact ARIA and semantic HTML fixes',
    ],
    sections: [
      {
        heading: 'Accessible Websites Serve Everyone and Outperform Inaccessible Competitors',
        paragraphs: [
          'Over one billion people worldwide rely on assistive technologies, keyboard navigation, high-contrast modes, or zoomed mobile viewports to browse the web. When buttons lack accessible names, forms omit label elements, or text fails 4.5:1 contrast requirements, real users are locked out—and organizations risk compliance failures under WCAG 2.2 AA standards.',
          'Good accessibility also strengthens SEO and conversion rates simultaneously. Descriptive image alt text helps search engines index visual assets, semantic landmark elements clarify page structure, and generous 44x44px touch targets dramatically reduce accidental mis-taps on phones.',
        ],
      },
      {
        heading: 'Practical Fixes Without Slowing Down Engineering',
        paragraphs: [
          'BugBuster Lab maps every accessibility check directly to WCAG 2.2 success criteria and scores how many points fixing each gap will add. Whether you are a student shipping your first portfolio or a product team preparing an audit, you get exact semantic HTML replacements rather than abstract compliance codes.',
        ],
      },
    ],
    faqs: [
      {
        q: 'Which accessibility standard does BugBuster Lab test against?',
        a: 'All automated DOM and structural checks map to WCAG 2.2 Level AA criteria, covering Perceivable, Operable, Understandable, and Robust fundamentals.',
      },
      {
        q: 'Can automated tools find 100% of accessibility problems?',
        a: 'Automated scans catch high-impact structural and semantic defects such as missing labels, contrast hints, missing lang attributes, and landmark gaps. We recommend pairing automated scans with a quick Tab-key walkthrough.',
      },
      {
        q: 'Are mobile touch-target sizes checked?',
        a: 'Yes. Both the Website Accessibility audit and Frontend Responsive audit inspect mobile layout readiness at 360px and 390px widths to surface overflow and cramped interactive controls.',
      },
    ],
  },
  {
    slug: 'website-security-scanner',
    path: '/website-security-scanner',
    title: 'Free Website Security Scanner & HTTP Headers Audit — BugBuster Lab',
    description:
      'Passive non-intrusive security check for CSP, HSTS, X-Frame-Options, cookie flags, TLS/HTTPS redirects, exposed .env/.git files, DNS DMARC/SPF, and outdated JS libraries.',
    badge: 'Passive Security & Headers',
    h1: 'Free Website Security Scanner & HTTP Headers Checker',
    subtitle:
      'Verify TLS certificates, security headers, cookie flags, DNS SPF/DMARC/CAA records, and accidentally exposed config files without intrusive payloads.',
    mode: 'website',
    placeholder: 'https://your-website.com',
    ctaLabel: 'Scan Security Headers',
    sampleChips: ['example.com', 'bugbuster-lab.vercel.app'],
    checklist: [
      'Strict Content-Security-Policy (CSP), HSTS preload, X-Frame-Options, and nosniff headers',
      'Referrer-Policy, Permissions-Policy, COOP, and CORP cross-origin isolation verification',
      'Set-Cookie Secure, HttpOnly, and SameSite safety flag inspection',
      'Passive checks for accidentally public .env, .git/HEAD, phpinfo, or source map exposure',
      'DNS authentication records: SPF, DMARC, CAA, DNSSEC indicators, and security.txt',
      'Copy-paste security header configs for Vercel, Nginx, Express Helmet, and Next.js',
    ],
    sections: [
      {
        heading: 'Prevent Common Web Vulnerabilities with Defense-in-Depth Headers',
        paragraphs: [
          'Most website security incidents stem not from exotic zero-day exploits, but from missing browser defenses and accidentally exposed artifacts: missing Content-Security-Policy headers leaving pages vulnerable to XSS, missing HttpOnly or SameSite cookie flags exposing sessions, or forgotten .env and .git directories left readable in public web roots.',
          'BugBuster Lab executes strictly passive, non-intrusive checks over HTTPS and public DNS. We never run brute-force attacks or destructive payloads, making it safe to benchmark your production apps and verify improvements after every deployment.',
        ],
      },
      {
        heading: 'Ship Production Security Headers in Two Minutes',
        paragraphs: [
          'Once the scan finishes, open the Security tab or Fix Pack generator to copy an immediately deployable vercel.json header block, Express Helmet setup, or Nginx location configuration tailored to your stack.',
        ],
      },
    ],
    faqs: [
      {
        q: 'Is the BugBuster Lab security scanner safe for production websites?',
        a: 'Yes. Every check is 100% passive—reading public HTTP response headers, HTML references, cookie attributes, TLS handshake metadata, and public DNS TXT/CAA records without intrusive payloads.',
      },
      {
        q: 'Which HTTP security headers give the biggest protection boost?',
        a: 'Strict-Transport-Security (HSTS), a tight Content-Security-Policy (CSP), X-Content-Type-Options: nosniff, X-Frame-Options: DENY (or frame-ancestors), Referrer-Policy, and Permissions-Policy form the essential baseline.',
      },
      {
        q: 'Does it check email domain spoofing protection too?',
        a: 'Yes. We query DNS TXT and CAA records to check whether SPF and DMARC policies are published to protect your domain from phishing and unauthorized certificate issuance.',
      },
    ],
  },
  {
    slug: 'github-profile-analyzer',
    path: '/github-profile-analyzer',
    title: 'Free GitHub Profile Analyzer & 1-Click PR Doctor — BugBuster Lab',
    description:
      'Score any public GitHub profile out of 100, simulate a 30-second recruiter scan, detect exposed API keys safely, and fix READMEs or licenses via 1-click pull requests.',
    badge: 'GitHub Doctor & Recruiter View',
    h1: 'Free GitHub Profile Analyzer & Repository Doctor',
    subtitle:
      'Audit profile README quality, pinned projects, commit consistency, secret leaks, and role readiness—plus auto-generate fixes via safe pull requests.',
    mode: 'github',
    placeholder: 'torvalds or github.com/username',
    ctaLabel: 'Analyze GitHub Profile',
    sampleChips: ['torvalds', 'octocat'],
    checklist: [
      '0–100 GitHub Doctor score across Profile, Repositories, Docs, Security, Activity & Brand',
      'Recruiter’s Eye 30-second simulation tailored to your target engineering role & seniority',
      'Masked secret-leak detection with step-by-step Secret Rescue Plan and key rotation links',
      'Per-repo README scoring, license/CI/topics audit, and dependency CVE lookup via OSV.dev',
      'Instant Resume & LinkedIn About summary plus Project-to-Portfolio case study converter',
      'Optional OAuth Deep Scan that opens reviewable Pull Requests instead of pushing to main',
    ],
    sections: [
      {
        heading: 'Turn Your GitHub Profile Into Concrete Proof for Hiring Managers',
        paragraphs: [
          'Hiring managers and technical recruiters routinely spend less than 30 seconds glancing at a candidate’s GitHub profile before moving on. Without a structured profile README, six curated pinned repositories with clear descriptions, documented installation steps, and visible automated tests, strong engineering work often goes unnoticed.',
          'GitHub Doctor evaluates every public signal deterministically and switches smoothly into coaching mode. Instead of harsh grades, you get top quick wins ranked by score gain, an honest Recruiter’s Eye preview, a 30-day role roadmap, and ready-to-copy LinkedIn and CV bullets.',
        ],
      },
      {
        heading: 'Find Exposed Keys Early and Fix Repository Hygiene in One Click',
        paragraphs: [
          'Accidental .env commits and leaked API keys are among the most common early-career mistakes on GitHub. BugBuster Lab scans file trees safely, masks any matched credential preview so full secrets are never displayed or stored, and guides you through rotating keys and cleaning git history before opening fixes via clean pull requests.',
        ],
      },
    ],
    faqs: [
      {
        q: 'Do I need to sign in with GitHub to analyze a profile?',
        a: 'No! Quick Scan works with just a public username or github.com profile URL. Signing in with GitHub OAuth is only needed if you want private-repo checks or 1-click Pull Request fixes.',
      },
      {
        q: 'Does Fix-by-PR ever push directly to my main branch?',
        a: 'Never. Every automated change creates a new branch such as bugbuster/fix-readme and opens a standard Pull Request for your review and explicit merge approval.',
      },
      {
        q: 'Are discovered secrets stored or sent to AI models?',
        a: 'No. Full secret values are masked immediately to first-4/last-4 characters, never written to logs or the database, and stripped completely from AI prompts.',
      },
    ],
  },
  {
    slug: 'broken-link-checker',
    path: '/broken-link-checker',
    title: 'Free Broken Link & Image Checker (Multi-Page Crawl) — BugBuster Lab',
    description:
      'Crawl up to 25 same-domain pages automatically to detect 404 broken links, broken images, redirect chains, and missing alt attributes with clear fix instructions.',
    badge: 'Multi-Page Crawl & Assets',
    h1: 'Free Broken Link & Broken Image Checker',
    subtitle:
      'Crawl internal links, external references, images, and redirect chains across up to 25 pages so visitors and search crawlers never hit dead ends.',
    mode: 'website',
    placeholder: 'https://your-website.com',
    ctaLabel: 'Check Broken Links',
    sampleChips: ['example.com', 'bugbuster-lab.vercel.app'],
    checklist: [
      'Same-domain multi-page crawl inspecting up to 25 linked pages per audit',
      'Detection of HTTP 4xx/5xx dead internal and external links on inspected pages',
      'Broken image source detection plus missing width/height and alt text coverage metrics',
      'Multi-hop redirect chain detection that wastes crawl budget and slows mobile loads',
      'Duplicate title and meta description conflict detection across crawled routes',
      'Actionable fix recommendations plus BugBuster AI assistance for bulk cleanup',
    ],
    sections: [
      {
        heading: 'Why Broken Links and Missing Images Hurt Both Trust and SEO',
        paragraphs: [
          'Few things make a website look neglected faster than a 404 error page or a broken product image icon. Beyond frustrating visitors, dead internal links waste search engine crawl budget, interrupt link equity flow across your site architecture, and trigger warnings in search console reports.',
          'Manually clicking through dozens of routes after every refactor is slow and error-prone. BugBuster Lab automatically follows internal navigation and content links up to 25 pages on your domain, flags failing HTTP status codes, uncovers multi-hop redirect chains, and surfaces broken or unlabelled image assets.',
        ],
      },
      {
        heading: 'Catch Dead Routes Before Users Do',
        paragraphs: [
          'Use the Broken Link Checker alongside our GitHub Action CI gate to run automated audits against preview or production URLs on every release. Combined with BugBuster AI chat, you can paste any flagged link defect and generate exact route redirects for Vercel, Nginx, or Express.',
        ],
      },
    ],
    faqs: [
      {
        q: 'How deep does the broken link crawler scan?',
        a: 'Each live Website scan crawls up to 25 same-domain URLs within strict SSRF safety boundaries and checks critical asset and link status codes cleanly.',
      },
      {
        q: 'Does it detect broken <img> elements as well as <a> links?',
        a: 'Yes. The Frontend and SEO modules inspect image attributes, missing alt text, and unreachable asset URLs so both visual defects and link defects are reported together.',
      },
      {
        q: 'Are localhost or internal network URLs blocked for safety?',
        a: 'Yes. BugBuster Lab enforces strict SSRF protection that only permits public http/https hostnames and blocks loopback, private, and link-local IP ranges.',
      },
    ],
  },
];

export function getSeoToolBySlug(slug) {
  return SEO_TOOL_PAGES.find((t) => t.slug === slug) || null;
}
