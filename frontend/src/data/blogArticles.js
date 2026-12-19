export const BLOG_ARTICLES = [
  {
    slug: 'how-to-fix-lcp',
    title: 'How to Fix LCP (Largest Contentful Paint) Under 2.5 Seconds',
    description:
      'A step-by-step developer guide to diagnosing slow Largest Contentful Paint (LCP), preloading hero images, eliminating render-blocking CSS, and cutting TTFB.',
    publishedDate: '2026-12-18',
    readTime: '6 min read',
    category: 'Performance & CWV',
    relatedToolPath: '/website-speed-test',
    relatedToolLabel: 'Run Free Speed & LCP Test',
    excerpt:
      'Learn the exact four stages that slow down Largest Contentful Paint—and practical code snippets to bring mobile LCP well below 2.5 seconds.',
    sections: [
      {
        heading: 'What Largest Contentful Paint Actually Measures',
        paragraphs: [
          'Largest Contentful Paint (LCP) measures the exact moment the biggest visible element inside the user’s first screen—usually a hero headline, banner image, or product card—finishes rendering. Google classifies an LCP at or below 2.5 seconds as Good, while anything slower than 4.0 seconds signals a sluggish first impression that increases mobile bounce rates.',
          'Crucially, LCP is rarely caused by a single slow server. Instead, it is the sum of four sequential delays: server Time to First Byte (TTFB), resource load delay while waiting for HTML or CSS to discover the hero element, resource download duration, and main-thread render delay caused by oversized JavaScript bundles.',
        ],
      },
      {
        heading: 'Step 1: Never Lazy-Load Your Hero Image and Always Preload It',
        paragraphs: [
          'One of the most frequent mistakes on React and Next.js landing pages is adding loading="lazy" to every image component globally, including the top above-the-fold hero graphic. Lazy loading instructs the browser to wait until layout completes before fetching the image—guaranteeing a delayed LCP.',
          'Instead, mark only your primary above-the-fold hero graphic with fetchpriority="high" and explicit width and height attributes, and avoid hiding your hero headline behind full-screen fade-in animations at initial paint.',
        ],
        code: `<img
  src="/hero-preview.webp"
  alt="BugBuster Lab live dashboard"
  width="1200"
  height="630"
  fetchpriority="high"
  decoding="async"
/>`,
      },
      {
        heading: 'Step 2: Eliminate Render-Blocking Stylesheets and Heavy Fonts',
        paragraphs: [
          'Browsers refuse to paint text or layout while synchronous external CSS files or blocking Google Fonts stylesheets are still downloading. Self-hosting critical WOFF2 font subsets with font-display: swap lets the browser render readable system fallback text instantly instead of showing an invisible flash of unstyled text.',
          'For JavaScript-heavy single-page apps, split route-level code with React.lazy so chart libraries, PDF exporters, and secondary tabs are never downloaded on the critical initial landing route.',
        ],
      },
      {
        heading: 'Step 3: Serve Static Assets from an Edge CDN with Long Caching',
        paragraphs: [
          'Verify that /assets/* JavaScript and CSS chunks carry Cache-Control: public, max-age=31536000, immutable alongside Brotli compression, while your HTML shell stays fresh with must-revalidate. Run the BugBuster Lab Speed Test after each deploy to confirm your LCP score dropped in real time.',
        ],
      },
    ],
  },
  {
    slug: 'what-is-wcag-2-2',
    title: 'What Is WCAG 2.2? A Practical Checklist for Everyday Web Apps',
    description:
      'Understand WCAG 2.2 AA accessibility rules without legal jargon: focus visibility, 24x24px target sizes, contrast ratios, landmarks, and keyboard navigation.',
    publishedDate: '2026-12-18',
    readTime: '6 min read',
    category: 'Accessibility',
    relatedToolPath: '/accessibility-checker-wcag',
    relatedToolLabel: 'Check Your Site for WCAG 2.2',
    excerpt:
      'WCAG 2.2 added critical criteria for focus appearance, drag alternatives, and minimum touch target sizes. Here is what developers need to build right now.',
    sections: [
      {
        heading: 'Why WCAG 2.2 Matters Beyond Compliance Checkboxes',
        paragraphs: [
          'Web Content Accessibility Guidelines (WCAG) 2.2 builds on WCAG 2.1 with clearer protections for keyboard users, mobile touchscreen users, and people with cognitive or visual disabilities. Making a site accessible is not a separate polish phase—it directly improves usability for someone using a bright phone screen outdoors or navigating rapidly via keyboard shortcuts.',
          'The four core principles—Perceivable, Operable, Understandable, and Robust (POUR)—boil down to predictable HTML structure: text users can read, controls anyone can reach and activate, error messages that explain what went wrong, and semantic elements assistive tools recognize cleanly.',
        ],
      },
      {
        heading: 'What Changed in WCAG 2.2 (Including Target Size & Focus)',
        paragraphs: [
          'WCAG 2.2 introduces Focus Not Obscured (SC 2.4.11), meaning sticky headers, cookie banners, or floating chat buttons must never completely cover the currently focused keyboard link or button. It also adds Target Size Minimum (SC 2.5.8), requiring interactive targets to be at least 24x24 CSS pixels—though targeting 44x44px makes mobile usability far better.',
          'Finally, Redundant Entry and Accessible Authentication discourage forcing users to re-type data they already entered in the same flow or pass complex puzzle CAPTCHAs when password managers or passkeys can sign them in effortlessly.',
        ],
        code: `/* Ensure visible focus outlines everywhere */
:focus-visible {
  outline: 3px solid #4F46E5;
  outline-offset: 2px;
}

/* Keep interactive touch targets comfortable */
.btn, button, a.nav-link {
  min-height: 44px;
}`,
      },
      {
        heading: '5-Minute Audit Workflow You Can Run Today',
        paragraphs: [
          'Open your home page and press Tab repeatedly without touching your mouse or trackpad. Confirm you see a skip-to-main-content link first, never get trapped inside a modal, and always see a bright focus outline. Then run BugBuster Lab’s WCAG 2.2 Accessibility Checker to verify lang attributes, landmarks, alt text coverage, and form labels automatically.',
        ],
      },
    ],
  },
  {
    slug: 'github-profile-recruiter-ready',
    title: 'How to Make Your GitHub Profile Recruiter-Ready in 30 Minutes',
    description:
      'Optimize your GitHub bio, profile README, 6 pinned repositories, commit hygiene, and documentation so hiring managers see real engineering skill in 30 seconds.',
    publishedDate: '2026-12-18',
    readTime: '7 min read',
    category: 'GitHub & Career',
    relatedToolPath: '/github-profile-analyzer',
    relatedToolLabel: 'Analyze Your GitHub Profile',
    excerpt:
      'Recruiters spend less than 30 seconds scanning a GitHub profile. Focus on these five concrete signals to stand out honestly without fake activity.',
    sections: [
      {
        heading: 'What a Hiring Manager Looks For in the First 30 Seconds',
        paragraphs: [
          'Hiring managers rarely start by reading deep source files. First, they glance at your avatar, real name, concise role-focused bio, profile README, and six pinned repositories. If half of those pinned projects have blank descriptions or default names like project-1 or react-app, strong backend or frontend engineering often gets overlooked.',
          'The fastest way to transform your first screen is treating your GitHub landing page like an engineering portfolio rather than an unorganized scratchpad.',
        ],
      },
      {
        heading: 'Five High-Impact Fixes Ranked by Return on Effort',
        paragraphs: [
          'First, write a clear 10–160 character bio stating what you build and your primary stack (for example: "Full-stack TypeScript & Node.js engineer building developer tools & REST APIs"). Second, create a special repository named identically to your GitHub username with a concise README.md listing your core skills, 3–4 standout projects with live links, and contact info—no clutter or broken stat cards.',
          'Third, pin your 6 strongest non-fork repositories—ideally projects showcasing tests, CI workflows (.github/workflows), clear licenses (MIT or Apache-2.0), and live demo URLs. Fourth, clean up old test repos by archiving empty experiments instead of deleting learning milestones you still value. Fifth, scan your public repo trees for accidentally committed .env files or credentials.',
        ],
      },
      {
        heading: 'Automate README, License & CI Hygiene with Pull Requests',
        paragraphs: [
          'Instead of hand-creating SECURITY.md, dependabot.yml, and starter GitHub Actions across six repositories, run BugBuster Lab’s GitHub Doctor, review the Recruiter’s Eye tab for your target role, and apply approved documentation or workflow upgrades through clean Pull Requests.',
        ],
      },
    ],
  },
  {
    slug: 'website-security-headers-explained',
    title: 'Website Security Headers Explained Simply (CSP, HSTS, X-Frame & Cookies)',
    description:
      'Plain-English guide to essential HTTP security headers—Content-Security-Policy, HSTS preload, X-Content-Type-Options, Referrer-Policy, and Secure cookies—with copy-paste configs.',
    publishedDate: '2026-12-18',
    readTime: '6 min read',
    category: 'Security',
    relatedToolPath: '/website-security-scanner',
    relatedToolLabel: 'Scan Your Security Headers',
    excerpt:
      'Adding six standard HTTP response headers blocks clickjacking, MIME sniffing, downgrade attacks, and common XSS vectors with zero runtime slowdown.',
    sections: [
      {
        heading: 'What HTTP Security Headers Actually Do',
        paragraphs: [
          'Every time a visitor loads your site, your web server sends invisible instructions called HTTP response headers before the HTML renders. Security headers tell modern browsers what scripts are allowed to run, whether attackers can embed your site in an invisible iframe for clickjacking, and how strictly HTTPS must be enforced.',
          'Adding these headers costs almost zero milliseconds in latency while immediately hardening React, Next.js, Express, and static Vercel deployments against everyday automated attacks.',
        ],
      },
      {
        heading: 'The 6 Essential Headers Every Production Site Should Send',
        paragraphs: [
          'Content-Security-Policy (CSP) acts as an allow-list for scripts, styles, fonts, and fetch targets, stopping injected inline XSS payloads from executing. Strict-Transport-Security (HSTS) forces browsers to remember HTTPS-only connections. X-Frame-Options: DENY (paired with CSP frame-ancestors) stops clickjacking.',
          'X-Content-Type-Options: nosniff stops browsers from guessing executable MIME types on uploaded assets. Referrer-Policy: strict-origin-when-cross-origin protects internal URL tokens when visitors click outbound links. Finally, Permissions-Policy explicitly disables unused camera, microphone, and geolocation hardware APIs.',
        ],
        code: `{
  "headers": [
    { "key": "Strict-Transport-Security", "value": "max-age=63072000; includeSubDomains; preload" },
    { "key": "X-Content-Type-Options", "value": "nosniff" },
    { "key": "X-Frame-Options", "value": "DENY" },
    { "key": "Referrer-Policy", "value": "strict-origin-when-cross-origin" },
    { "key": "Permissions-Policy", "value": "camera=(), microphone=(), geolocation=()" }
  ]
}`,
      },
      {
        heading: 'Don’t Forget Cookie Flags and Exposed Dotfiles',
        paragraphs: [
          'Whenever your backend issues session cookies, attach HttpOnly (blocks JavaScript theft), Secure (HTTPS only), and SameSite=Lax or Strict (prevents CSRF). Finally, verify .env, .git/HEAD, and source maps are never served publicly by scanning your live domain in BugBuster Lab.',
        ],
      },
    ],
  },
  {
    slug: 'improve-seo-score-for-free',
    title: 'How to Improve Your SEO Score for Free in One Weekend',
    description:
      'Step-by-step free technical SEO playbook: fix SPA crawling with prerendering, add JSON-LD schema, submit sitemaps to Search Console, and clean up broken internal links.',
    publishedDate: '2026-12-18',
    readTime: '7 min read',
    category: 'Technical SEO',
    relatedToolPath: '/seo-checker',
    relatedToolLabel: 'Run Free Technical SEO Check',
    excerpt:
      'You do not need expensive monthly SEO subscriptions to rank cleanly on Google. Start with crawlable HTML, focused topic pages, structured data, and internal linking.',
    sections: [
      {
        heading: 'Fix the #1 Indie Site Mistake: Empty JavaScript HTML Shells',
        paragraphs: [
          'Many React, Vite, and Vue apps deploy cleanly for humans yet fail completely in Google search because view-source reveals nothing inside <div id="root"></div> except a JavaScript warning. While modern crawlers can execute JavaScript eventually, rendering queues add days or weeks of delay and hurt crawl priority.',
          'Adding lightweight build-time prerendering writes complete semantic HTML—your H1 headline, paragraphs, internal tool links, canonical URL, Open Graph tags, and JSON-LD schema—directly into dist HTML files while keeping smooth client hydration intact.',
        ],
      },
      {
        heading: 'Build Dedicated, Useful Landing Pages Instead of Stuffing Keywords',
        paragraphs: [
          'Trying to rank a single home page for speed testing, WCAG auditing, security scanning, and GitHub profile analysis dilutes search relevance. Instead, ship focused tool and guide pages—each answering one clear user intent with 300+ genuinely helpful words, unique title and meta descriptions, and structured FAQs.',
          'Connect them naturally via footer navigation, inline cards, and related reading links so both visitors and search bots explore your entire library effortlessly.',
        ],
      },
      {
        heading: 'Verify Sitemap, Robots.txt, and Structured Data Before Submitting',
        paragraphs: [
          'Ensure /robots.txt explicitly allows public pages and points to https://yourdomain.com/sitemap.xml, keep every canonical URL lowercase and consistent without trailing-slash mismatches, add SoftwareApplication + FAQPage JSON-LD, then scan your live URL with BugBuster Lab to confirm a 95+ SEO score before submitting your sitemap in Google Search Console.',
        ],
      },
    ],
  },
];

export function getBlogArticleBySlug(slug) {
  return BLOG_ARTICLES.find((a) => a.slug === slug) || null;
}
