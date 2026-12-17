# BugBuster Lab — GitHub Doctor Scoring Specification

All scores in BugBuster Lab GitHub Doctor are computed deterministically from verified GitHub API signals and file/metadata checks. BugBuster Lab **never invents percentiles** and never guarantees hiring outcomes.

---

## 1. Overall GitHub Score (`0–100`)

The overall score is a weighted average of six category sub-scores:

| Sub-score Bucket | Weight | Fallback (if no checks in bucket) |
| --- | --- | --- |
| Profile | 18% | 70 |
| Repositories | 20% | 70 |
| Documentation | 17% | 65 |
| Security | 20% | 80 |
| Activity | 13% | 65 |
| Professional Brand (`brand`) | 12% | 65 |

### Bucket Deduction Rules
Each bucket starts at **100** points and deducts points per check failure (clamped between **12** and **100**):

- `ERROR` status:
  - `Critical`: `-24`
  - `High`: `-16`
  - `Medium` / `Low`: `-10`
- `WARNING` status:
  - `High`: `-9`
  - `Medium`: `-6`
  - `Low`: `-3`
- `PASS` status: `0` deduction.

### Grade & Developer Level Mapping

| Score Range | Letter Grade | Developer Level |
| --- | --- | --- |
| 95–100 | `A+` | `Standout` |
| 90–94 | `A` | `Standout` |
| 85–89 | `A-` | `Standout` |
| 80–84 | `B+` | `Professional` |
| 73–79 | `B` | `Professional` |
| 68–72 | `C+` | `Professional` |
| 65–67 | `C+` | `Growing` |
| 55–64 | `C` | `Growing` |
| 48–54 | `D` | `Growing` |
| 40–47 | `D` | `Getting started` |
| 0–39 | `F` | `Getting started` |

---

## 2. Repository README Score (`0–100`)

Computed by `scoreReadmeText(readmeText, repoName)`:

- Missing or empty README: `0`
- Base points for existing README: `+12`
- Top-level `# Title` heading: `+10`
- Length: `+12` (>= 80 words) or `+6` (30–79 words)
- Install/setup instructions (`## Install`, `npm install`, `pip install`, etc.): `+18`
- Usage examples or fenced code blocks: `+18`
- Screenshots, demo images, or GIFs: `+12`
- License section or badge: `+8`
- Status/tech badges (`shields.io`, `badgen.net`, workflow badges): `+5`
- Tech stack / architecture section: `+5`
- Template-dump cap: unmodified CRA/starter templates (`< 60` chars or CRA boilerplate) are capped at `22`.

---

## 3. Top Quick Wins Ranking

Actionable checks (`ERROR` or `WARNING`) are ranked by:

```text
estimatedPoints = check.estimatedPoints || max(2, round(SEVERITY_BASE * statusMultiplier))
ratio = estimatedPoints / EFFORT_WEIGHT
```

- `SEVERITY_BASE`: Critical = `12`, High = `8`, Medium = `5`, Low = `3`
- `statusMultiplier`: `ERROR` = `1.25`, `WARNING` = `0.8`
- `EFFORT_WEIGHT`: Low = `1`, Medium = `2`, High = `3`

The top 5 items by descending `ratio` (and `estimatedPoints` tie-breaker) appear as Top Quick Wins.

---

## 4. Recruiter's-Eye Hireability Score (`0–100`)

> **Disclaimer:** An estimate based on public GitHub signals, not a hiring decision.

Computed deterministically for the user's selected **Target Role** (up to 2 roles) and **Seniority** (`Student`, `Junior`, `Mid`) across six weighted dimensions:

| Dimension | Weight | Key Measurable Signals |
| --- | --- | --- |
| Profile Clarity | 16% | Avatar present, real name, 10–160 char bio, Profile README score, portfolio/location |
| Project Quality | 22% | Pinned/top repos with descriptions, avg README score, homepage/demo URLs, non-empty repos, repo stars |
| Skill Evidence | 22% | Language & topic overlap against `/data/role-profiles/<role>.json` expectations (tests, CI, Docker/API/frontend/etc.) |
| Consistency | 14% | Commits in last 90 days, active streak, non-stale top repos (adjusted cleanly for `Student`/`Junior`/`Mid` thresholds) |
| Collaboration | 14% | License files, PRs/issues hygiene, `CONTRIBUTING.md`, clean commits, security docs |
| Polish | 12% | Zero critical exposed secrets, kebab-case naming, `.gitignore`, badges/topics, demo links |

Re-selecting a Target Role or Seniority recalculates **Hireability** and **Role Fit** immediately using cached report signals without making a new GitHub API request.

---

## 5. Role Fit Score (`0–100`)

Measures how strongly repository code, topics, CI workflows, dependency manifests, and documentation prove the required and bonus competencies defined in `/data/role-profiles/*.json` for the selected roles and seniority tier.
