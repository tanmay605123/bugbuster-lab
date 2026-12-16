# BugBuster Lab — Website Tester & GitHub Doctor

**BugBuster Lab** is a 2-in-1 real-time engineering audit platform featuring:
1. **Website Tester**: Live Speed / Core Web Vitals (PageSpeed Insights), SEO (same-domain crawl, heading map, readability, keywords), Security (TLS, HSTS/CSP/COOP/COEP/CORP, passive exposed-file probe, cookies, SRI, DNS/SPF/DMARC/CAA/DNSSEC), WCAG 2.2 Accessibility, Tech Stack detection, Social Share Simulator, Fix Pack generator, and Gemini Frontend Code Assistant.
2. **GitHub Doctor**: Real-time GitHub profile & repository diagnostics (ETag-cached REST/GraphQL), README quality scorer, secret-leak scanner (masked fragments only), OSV.dev dependency CVE scanner, 6-pillar Radar score, 90-day contribution heatmap, **AI Enhancer Studio** (Anthropic Claude + smart templates), **GitHub OAuth Deep Scan** (PKCE + encrypted tokens), and **one-click Pull Request fixes** on new branches.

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
- `GET /api/badge/github/:username.svg` — Embeddable SVG score badge
- `GET /api/badge/website/:domain.svg` — Embeddable SVG website score badge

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
