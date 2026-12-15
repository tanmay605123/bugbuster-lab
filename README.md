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
        ├── styles/index.css      # Mobile-first design system, native shell, dark mode
        ├── context/
        │   ├── AuthContext.jsx
        │   └── ThemeContext.jsx
        ├── utils/
        │   ├── api.js            # Shared API client (VITE_API_BASE_URL + Vercel fallback)
        │   ├── domain.js
        │   ├── native.js         # Capacitor wrappers (Haptics, Share, Clipboard, Network, Browser)
        │   ├── pdfExport.js
        │   └── secureStorage.js  # @capacitor/preferences auth token & offline scan cache
        ├── components/
        │   ├── AnimatedBackground.jsx
        │   ├── AuthForm.jsx
        │   ├── BottomSheet.jsx
        │   ├── BottomTabBar.jsx
        │   ├── CategoryCard.jsx
        │   ├── ComparePanel.jsx
        │   ├── ErrorBoundary.jsx
        │   ├── Faq.jsx
        │   ├── Footer.jsx
        │   ├── FrontendCodePanel.jsx
        │   ├── HeroIllustration.jsx
        │   ├── IssueRow.jsx
        │   ├── MobileHeader.jsx
        │   ├── Navbar.jsx
        │   ├── OfflineBanner.jsx
        │   ├── PageHead.jsx
        │   ├── PricingCard.jsx
        │   ├── PullToRefresh.jsx
        │   ├── ScanProgress.jsx
        │   ├── ScoreGauge.jsx
        │   ├── Sparkline.jsx
        │   └── Tabs.jsx
        └── pages/
            ├── LandingPage.jsx
            ├── ScanningPage.jsx
            ├── ResultsPage.jsx
            ├── ReportPage.jsx
            ├── HistoryPage.jsx
            ├── ProfileSettingsPage.jsx
            ├── LoginPage.jsx
            ├── SignupPage.jsx
            ├── AuthCallbackPage.jsx
            ├── ComparePage.jsx
            ├── PricingPage.jsx
            ├── MySitesPage.jsx
            └── NotFoundPage.jsx
    ├── capacitor.config.ts       # App ID: com.bugbusterlab.app, webDir: dist
    ├── assets/                   # 1024x1024 icons + 2732x2732 light/dark splash PNGs
    ├── ios/                      # Native iOS Xcode project (Swift Package Manager)
    └── android/                  # Native Android Gradle project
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

## Native Mobile App (iOS & Android via Capacitor)

BugBuster Lab compiles from this single React + Vite codebase into native **iOS** and **Android** apps (`com.bugbusterlab.app`) powered by Capacitor, connecting to the live hosted API (`https://bugbuster-lab.vercel.app`) without bundling server secrets.

### Mobile Prerequisites
- **Node.js** 18+ & **npm** 9+
- **Android**: Java 17+ (`JDK 17`), Android Studio (Hedgehog or newer) with Android SDK 26+ & Platform SDK 37
- **iOS (macOS)**: Full Xcode 15+ installed from the Mac App Store + iOS Simulator runtime

### Build & Open Commands

```bash
cd frontend
cp .env.example .env          # Optional: override VITE_API_BASE_URL if needed
npm run build:mobile          # Builds dist/ and runs npx cap sync for ios & android
npx cap open ios              # Opens ios/App/App.xcodeproj in Xcode
npx cap open android          # Opens android/ in Android Studio
```

Or using the npm helper scripts:
```bash
npm run open:ios
npm run open:android
```

### Android Release Build (Signed AAB / APK)

1. Generate an upload keystore (one-time):
   ```bash
   keytool -genkey -v -keystore bugbuster-release.keystore -alias bugbuster \
     -keyalg RSA -keysize 2048 -validity 10000
   ```
2. Build a signed release **AAB** (for Google Play):
   ```bash
   cd frontend/android
   ./gradlew bundleRelease \
     -Pandroid.injected.signing.store.file=/path/to/bugbuster-release.keystore \
     -Pandroid.injected.signing.store.password=YOUR_STORE_PASS \
     -Pandroid.injected.signing.key.alias=bugbuster \
     -Pandroid.injected.signing.key.password=YOUR_KEY_PASS
   ```
   Output: `android/app/build/outputs/bundle/release/app-release.aab`
3. Build an installable release **APK** (for direct testing):
   ```bash
   cd frontend/android
   ./gradlew assembleRelease
   ```
   Output: `android/app/build/outputs/apk/release/app-release.apk`

### iOS Release Archive (TestFlight & App Store)

1. Run `npm run build:mobile && npx cap open ios`.
2. In Xcode, select **App** target -> **Signing & Capabilities** -> pick your Apple Developer Team (bundle identifier `com.bugbusterlab.app`).
3. Select **Any iOS Device (arm64)** as the build destination.
4. Click **Product -> Archive**.
5. Once archived, open the **Organizer** window -> click **Distribute App -> App Store Connect -> Upload** for TestFlight and App Store review.

### App Store & Google Play Release Checklist
- **Privacy Policy URL**: Host a public privacy policy URL on `https://bugbuster-lab.vercel.app/privacy` covering email auth, scan history, and analytics (no tracking across apps).
- **Supabase Google OAuth Redirect URL**: Add `com.bugbusterlab.app://auth/callback` to Supabase Auth -> URL Configuration -> Redirect URLs so in-app Google Sign-In returns directly into the mobile app.
- **Screenshots**:
  - Apple App Store: 6.7"/6.9" iPhone (`1290x2796` / `1320x2868`) and 5.5" or 6.5" iPhone (`1242x2688`).
  - Google Play Store: Phone screenshots (min 2, 9:16 portrait), `512x512` store icon, `1024x500` feature graphic.
- **App Description & Age Rating**: Developer Tools / Utilities (`4+` / `Everyone`), clearly stating that BugBuster Lab audits public URLs and offers optional account sync.

### Mobile Troubleshooting
- **`Unable to locate a Java Runtime` during Gradle sync**: Install JDK 17+ or configure `JAVA_HOME` (or open `frontend/android` in Android Studio which bundles its own JBR).
- **Xcode `xcode-select` points to CommandLineTools**: Install full Xcode from the App Store and run `sudo xcode-select -s /Applications/Xcode.app/Contents/Developer`.
- **API calls fail with CORS in mobile simulator**: Ensure `backend/src/app.js` is deployed to Vercel with `capacitor://localhost`, `http://localhost`, and `https://localhost` in `ALLOWED_ORIGINS`.
- **Splash screen stays visible**: `AuthContext` calls `hideNativeSplash()` in `.finally()`; verify `npm run build:mobile` synced the latest JS bundle into `ios/` and `android/`.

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
