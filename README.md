# BugBuster Lab — Website Tester & GitHub Doctor

**BugBuster Lab** is a 2-in-1 real-time engineering audit platform (`"Scan, explain, fix"`) featuring:
1. **Website Tester**: Live Speed / Core Web Vitals (PageSpeed Insights + plain-English Beginner Mode & Expert Mode), Digital Carbon Footprint score, SEO (25-page same-domain crawl, heading map, readability, keywords), Passive Security (TLS, HSTS/CSP/COOP/COEP/CORP, exposed-file probe, cookies, SRI, DNS/SPF/DMARC/CAA/DNSSEC), WCAG 2.2 Accessibility, Responsive Viewport audit (`360px / 768px / 1280px`), Tech Stack detection, Social Share Simulator, Fix Pack generator, and BugBuster AI Chatbot.
2. **GitHub Doctor**: Real-time GitHub profile & repository diagnostics (ETag-cached REST/GraphQL), README quality scorer, secret-leak scanner (masked fragments only), OSV.dev dependency CVE scanner, 6-pillar Radar score, 90-day contribution heatmap, Recruiter's Eye 30-second simulation, Instant LinkedIn/CV Resume Summary, **AI Enhancer Studio**, **GitHub OAuth Deep Scan** (PKCE + encrypted tokens), and **one-click Pull Request fixes** on new branches.
3. **BugBuster AI Assistant (`/api/chat`)**: Context-aware streaming Gemini assistant supporting English & Hindi, Beginner & Expert explanations, copyable code snippets, and IP rate-limiting (`20 req/min`).
4. **SEO & Developer Growth Pages**: Build-time prerendered landing pages (`/website-speed-test`, `/seo-checker`, `/accessibility-checker-wcag`, `/website-security-scanner`, `/github-profile-analyzer`, `/broken-link-checker`), `/blog` (5 technical playbooks), `/docs` (public API & rate limits), JSON-LD schemas, and `sitemap.xml`.

---

## Quick Start (Local Development)

### Prerequisites
- **Node.js 24+** (uses native `node:crypto` Argon2id and `node:test`)
- **npm 10+**

### 1. Configure Environment Variables
Copy `.env.example` to `backend/.env` and fill in any optional API keys you have (the app ships with seed/sample reports and smart templates so every feature works even before keys are added):

```bash
cp .env.example backend/.env
```

### 2. Start Backend & Frontend

```bash
# Terminal 1 — Backend (http://localhost:4000)
cd backend && npm install && npm run dev

# Terminal 2 — Frontend (http://localhost:5173)
cd frontend && npm install && npm run dev
```

### 3. Run Tests & Production Build

```bash
# Run unit & security tests (SSRF, GitHub username regex, scoring, secret masking)
npm test

# Build frontend production bundle
npm run build
```

---

## Deploy to Vercel

1. Push the repository to GitHub and import it in **Vercel**.
2. Vercel reads [`vercel.json`](vercel.json) automatically:
   - `api/index.js` serves the Express API (`/api/*`)
   - `frontend/dist` serves the Vite React SPA with strict security headers & CSP.
3. Add Environment Variables in **Vercel → Project Settings → Environment Variables**:
   - `SESSION_SECRET`, `TOKEN_ENCRYPTION_KEY`, `JWT_SECRET`
   - `APP_BASE_URL` (your `https://...vercel.app` URL)
   - `GITHUB_TOKEN` (optional PAT for 5,000 req/hr public lookups)
   - `GITHUB_OAUTH_CLIENT_ID` & `GITHUB_OAUTH_CLIENT_SECRET` (for Deep Scan + PRs; set GitHub OAuth callback URL to `https://your-app.vercel.app/api/auth/github/callback`)
   - `ANTHROPIC_API_KEY` (for AI Enhancer)
   - `GEMINI_API_KEY` (for Website Frontend Code Assistant)
   - `PAGESPEED_API_KEY` (optional, for higher PageSpeed Insights quota)
4. Deploy!

---

## Developer REST API v1 & CLI

Generate an API key at `/docs/api` (after signing in), then pass `X-API-Key: bb_live_...`.

### Endpoints
- `POST /api/v1/scan/website` — `{ "url": "https://example.com" }`
- `POST /api/v1/scan/github` — `{ "username": "torvalds" }`
- `POST /api/scan/bulk` — `{ "domains": ["example.com", "mysite.org"] }`
- `GET /badge/github/:username.svg` (and `/api/badge/github/:username.svg`) — Opt-in embeddable SVG score badge (24-hour cache)
- `GET /api/badge/github/:username/card.svg` — 1200×630 shareable report card image
- `GET /api/badge/website/:domain.svg` — Embeddable SVG website score badge
- `PATCH /api/github/reports/:token/role` — Instant Target Role & Seniority recompute without re-fetching GitHub
- `GET|PATCH /api/github/secrets/:findingId` — Masked-only Secret Rescue step state & false-positive dismissal
- `POST /api/github/portfolio-convert` — Grounded Project-to-Portfolio generator (`[ADD DETAIL HERE]` placeholders when unknown)
- `POST /api/github/starter-repo` — Deep Scan starter repository creator (with audit logging)
- `GET|PATCH /api/github/roadmap/:username` — Persisted 30-day roadmap tasks
- `GET|POST|DELETE /api/leaderboards` — Opt-in college/city/role leaderboards & Most Improved tracking

### CLI & GitHub Action

```bash
npx bugbuster scan https://example.com --threshold 80
npx bugbuster github torvalds --threshold 75
```

Exits with code `1` if the overall score falls below `--threshold`.

---

## Security Architecture
- **SSRF Protection**: `assertSafePublicUrl` rejects non-HTTP(S) protocols, localhost, raw IPs, and private/link-local IPv4/IPv6 ranges — including across every redirect hop in `fetchWithTimeout`.
- **Secret Handling**: Detected GitHub secrets are always masked (`AKIA****WXYZ`) and never stored raw.
- **Prompt Injection Defense**: All untrusted GitHub bio/repo text sent to Anthropic is stripped of control tags and isolated inside `<untrusted_github_data>` blocks.
- **OAuth & Auth**: Passwords hashed with `argon2id`, GitHub OAuth uses `state` + PKCE (`S256`) + AES-256-GCM encrypted token storage + full revocation and audit logging.
- **Headers & Validation**: Helmet, strict CORS allow-list, Origin/CSRF check on mutating requests, Zod schema validation, and parameterized SQLite queries.

---

## Recruiter's Eye and Secret Rescue UI

BugBuster Lab's GitHub report exposes two signature coaching views inside the `[Overview] [Recruiter's Eye] [Repositories] [Security] [Roadmap] [Fixes]` tab architecture:

1. **Recruiter's Eye View** ([`RecruitersEyeTab.jsx`](frontend/src/components/recruiter/RecruitersEyeTab.jsx)):
   - Simulates a hiring reviewer's first 30 seconds using `HotspotMock` (interactive pulsing landmarks `1–5`), `RecruiterScanPlayer` (8-second sped-up walkthrough with Pause/Replay/Skip and a static fallback when `prefers-reduced-motion: reduce` is enabled), `ScoreRing`, `SubScoreBar`, `StrengthConcernCard`, `QuickWinCard`, and a sortable/searchable `EvidenceTable`.
   - Changing the Target Role (`Frontend`, `Backend`, `Full-stack`, `AI/ML`, `Data`, `Embedded/Robotics`, `DevOps`, `Mobile`, `Intern/Student`, `Freelancer`) or Seniority (`Student`, `Junior`, `Mid`) calls `computeRecruiterViewClient` ([`recruiterScoring.js`](frontend/src/utils/recruiterScoring.js)) and [`gapAnalysisClient.js`](frontend/src/utils/gapAnalysisClient.js) to recompute Hireability, Role Fit, Quick Wins, and Evidence instantly from cached report signals without re-fetching GitHub. All scoring rules are documented in [`docs/scoring.md`](docs/scoring.md).
2. **Secret Rescue Plan** ([`SecretRescuePage.jsx`](frontend/src/pages/SecretRescuePage.jsx) at `/rescue/:findingId` and [`SecurityTab.jsx`](frontend/src/components/security/SecurityTab.jsx)):
   - Displays a sticky triage header (`SeverityChip`, `MaskedSecretBox`, public exposure stats), `RescueQueue`, and the 6-step `RescueStepper` (`Rotate`, `Check logs`, `Move to env`, `Clean git history` with `git filter-repo`/BFG guides, `Prevent regressions`, `Verify via re-scan`).
   - Full secret values never leave the scanner memory (`redactSecretFindingsForPublicScan` and `stripSecretsFromText`). Public scans of another developer's account show only the repo-level notice and a safe private outreach message template.
   - Standalone mock fixtures live at [`frontend/src/mocks/recruiterView.json`](frontend/src/mocks/recruiterView.json) and [`frontend/src/mocks/secretFindings.json`](frontend/src/mocks/secretFindings.json) so both screens work offline or before API keys are configured.
