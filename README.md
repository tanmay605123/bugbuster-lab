# BugBuster Lab

**BugBuster Lab** is a responsive, real-time website tester that scans any live web address across **Speed, SEO, Security, Accessibility, and Traffic Rank**, explains every finding in plain language, and always tells the user how to fix it.

It inspects live HTTP responses, server TTFB, HTML assets, DOM accessibility, `robots.txt`, `/sitemap.xml`, broken links, live TLS/SSL certificates (`node:tls`), DNS/SPF/DMARC records (`node:dns`), and Tranco Top-1M popularity rankings.

---

## Project Structure

```text
bugbuster-lab/
├── README.md
├── backend/
│   ├── package.json
│   ├── data/                     # SQLite database created automatically (bugbuster.db)
│   └── src/
│       ├── index.js              # Express server & route mounting
│       ├── db.js                 # better-sqlite3 schema (users, saved_sites, reports)
│       ├── middleware/
│       │   └── auth.js           # JWT verification (requireAuth, optionalAuth)
│       ├── utils/
│       │   └── domain.js         # Domain validation & normalization
│       ├── checks/               # Modular check engines (plug real APIs here)
│       │   ├── index.js          # Orchestrator aggregating scores, metrics & issues
│       │   ├── speed.js          # Performance & Core Web Vitals checks
│       │   ├── seo.js            # Title, meta, sitemap, broken links, schema checks
│       │   ├── security.js       # SSL, security headers & DNS lookup checks
│       │   ├── accessibility.js  # Alt text, color contrast & form label checks
│       │   └── traffic.js        # Traffic estimates, sources, top pages & countries
│       └── routes/
│           ├── auth.js           # /api/auth/signup, /login, /google (placeholder), /me
│           ├── scan.js           # POST /api/scan, POST /api/compare, GET /api/reports/:id
│           └── sites.js          # /api/sites CRUD & re-test endpoints
└── frontend/
    ├── index.html                # Inter font + dark mode pre-hydration script
    ├── package.json
    ├── vite.config.js            # Proxies /api/* to http://localhost:4000
    └── src/
        ├── main.jsx
        ├── App.jsx
        ├── styles/index.css      # Mobile-first design system, dark mode & reduced motion
        ├── context/
        │   ├── AuthContext.jsx
        │   └── ThemeContext.jsx
        ├── utils/
        │   ├── api.js
        │   ├── domain.js
        │   └── pdfExport.js
        ├── components/
        │   ├── AnimatedBackground.jsx
        │   ├── AuthForm.jsx
        │   ├── CategoryCard.jsx
        │   ├── ComparePanel.jsx
        │   ├── Faq.jsx
        │   ├── Footer.jsx
        │   ├── HeroIllustration.jsx
        │   ├── IssueRow.jsx
        │   ├── Navbar.jsx
        │   ├── PricingCard.jsx
        │   ├── ScanProgress.jsx
        │   ├── ScoreGauge.jsx
        │   ├── Sparkline.jsx
        │   └── Tabs.jsx
        └── pages/
            ├── LandingPage.jsx
            ├── ScanningPage.jsx
            ├── ResultsPage.jsx
            ├── ReportPage.jsx
            ├── LoginPage.jsx
            ├── SignupPage.jsx
            ├── ComparePage.jsx
            ├── PricingPage.jsx
            └── MySitesPage.jsx
```

---

## Install & Run

### Prerequisites
- **Node.js** 18+ (tested with Node 24)
- **npm** 9+

### 1. Start the Backend (Port 4000)

```bash
cd backend
npm install
npm run dev
```

Optional environment variables:
- `PORT` (default: `4000`)
- `JWT_SECRET` (default: development secret in `src/middleware/auth.js`)
- `CORS_ORIGIN` (default: `http://localhost:5173`)

### 2. Start the Frontend (Port 5173)

Open a second terminal:

```bash
cd frontend
npm install
npm run dev
```

Visit **http://localhost:5173** in your browser. Vite automatically proxies `/api` requests to `http://localhost:4000`.

### Production Build (Frontend)

```bash
cd frontend
npm run build
```

---

## Where to Plug in Real Checks Later

Each check module in `backend/src/checks/` returns the exact same shape (`score`, `note`, `metrics`, and `issues[]` with `{ id, category, title, status, explanation, howToFix, impact, effort }`), so you can upgrade one module at a time:

1. **Speed & Core Web Vitals (`backend/src/checks/speed.js`)**:
   - Call the **Google PageSpeed Insights API** (`https://www.googleapis.com/pagespeedonline/v5/runPagespeed`) for `strategy=mobile` and `strategy=desktop`.
   - Map `largest-contentful-paint`, `interaction-to-next-paint`, `cumulative-layout-shift`, `server-response-time`, `total-byte-weight`, and `render-blocking-resources` into `metrics` and `issues`.
2. **SEO (`backend/src/checks/seo.js`)**:
   - Fetch `https://${domain}` HTML with `fetch` + an HTML parser (such as `cheerio`) to inspect `<title>`, `<meta name="description">`, `<h1>`–`<h3>`, `<link rel="canonical">`, Open Graph tags, JSON-LD structured data, `/robots.txt`, `/sitemap.xml`, broken links, and redirect hops.
3. **Security (`backend/src/checks/security.js`)**:
   - Use Node's `node:tls` (`tls.connect`) to inspect certificate validity and expiry date, `fetch` headers for `strict-transport-security`, `content-security-policy`, and `x-frame-options`, and `node:dns/promises` for A/AAAA/MX/TXT records.
4. **Accessibility (`backend/src/checks/accessibility.js`)**:
   - Run `axe-core` via headless browser (Playwright/Puppeteer) or DOM checks for missing `alt` text, WCAG contrast ratios, and form `<label>` associations.
5. **Traffic (`backend/src/checks/traffic.js`)**:
   - Connect a third-party traffic intelligence API (e.g., Similarweb, Semrush, or DataForSEO) and continue labeling numbers as estimates.
6. **Google Sign-In (`backend/src/routes/auth.js`)**:
   - Replace the `/api/auth/google` placeholder with Google OAuth 2.0 ID token verification.
