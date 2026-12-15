# OmniResearch PRO

**All-in-one market, competitor, keyword, creator, audience & site-audit intelligence — in one suite.**

[![Build Windows](https://img.shields.io/github/actions/workflow/status/Zcross091/Research-Tools/build-windows.yml?branch=main&label=Build%20Windows)](https://github.com/Zcross091/Research-Tools/actions/workflows/build-windows.yml)
[![Build APK](https://img.shields.io/github/actions/workflow/status/Zcross091/Research-Tools/build.yml?branch=main&label=Build%20APK)](https://github.com/Zcross091/Research-Tools/actions/workflows/build.yml)
[![Latest release](https://img.shields.io/github/v/release/Zcross091/Research-Tools?label=Latest%20release)](https://github.com/Zcross091/Research-Tools/releases/latest)
[![Platform](https://img.shields.io/badge/platform-Windows%20%7C%20Web%20%7C%20Android-lightgrey)](#download)

OmniResearch PRO is a **free all-in-one SEO and market research suite** that consolidates the workflows of Similarweb, Semrush, Ahrefs, SocialBlade, vidIQ, SparkToro, and Google Trends into a single application — website traffic checking, keyword research, competitor analysis, backlink intelligence, YouTube analytics, audience research, and full site audits, with no premium-tool subscription required. It runs in three modes:

- **Web portal** — launch instantly in the browser: <https://zcross091.github.io/Research-Tools/>
- **Desktop (Windows)** — native installer + portable build (Electron)
- **Mobile (Android)** — signed APK (Capacitor)

The app is **dual-engine**: when the local Python backend is running it serves live-enriched data; otherwise an on-device estimation engine keeps every module working offline. Every metric carries a transparent **Data Confidence** score and source attribution.

## Screenshots

![OmniResearch website traffic checker dashboard — competitor visits, rankings, traffic channels and directory segmentation](docs/screenshots/website-traffic-checker-dashboard.png)

![OmniResearch site audit tool — SEO health score, crawled pages, broken links and missing meta/canonical issues](docs/screenshots/site-audit-seo-checker.png)

![OmniResearch audience intelligence dashboard — target audience size, platform affinity and sentiment analysis](docs/screenshots/audience-intelligence-dashboard.png)

---

## Table of Contents

- [Screenshots](#screenshots)
- [Features](#features)
- [Architecture](#architecture)
- [Quickstart](#quickstart)
- [Configuration](#configuration)
- [API Reference](#api-reference)
- [Project Structure](#project-structure)
- [Testing](#testing)
- [Security Model](#security-model)
- [Release Process](#release-process)
- [How OmniResearch Compares](#how-omniresearch-compares)
- [FAQ](#faq)
- [Contributing](#contributing)

---

## Features

| Module | Capabilities |
|---|---|
| **Website Intelligence** | Monthly visits with 36-month history, global/country/category rank, bounce rate, pages/visit, session duration, traffic channels, top countries, directory (sub-path) segmentation, competitor matrix, backlink profile, e-commerce shopper intelligence, live technology-stack detection |
| **Keywords & Trends** | 12-month trend timeline (0–100), search volume, keyword difficulty, CPC, search intent, rising/breakout queries, live Google Autocomplete suggestions, People-Also-Ask grouped by question type, keyword-gap matrix |
| **Creator & Video SEO** | Channel subscribers/views/videos, SocialBlade-style grade, estimated earnings, growth projections, engagement rate, YouTube video tag inspector with SEO score |
| **Audience & Brand** | Platform affinity scores, Reddit community discovery, sentiment distribution with executive summary, demographics, trending topics/hashtags, viral articles |
| **Site Audit** | Multi-page crawl (sitemap-seeded, rate-limited): health score/grade, broken links, missing titles/meta/canonicals/H1/ALT text, status summary |
| **Compare** | Side-by-side website and keyword comparisons |
| **First-Party Connectors** | Import Google Search Console / GA4 CSV exports to ground estimates in your own data |
| **Executive Export** | One-click CSV export and print-ready PDF brief with white-label agency branding |

---

## Architecture

```mermaid
flowchart LR
    subgraph clients [Clients]
        WEB[Web portal<br/>GitHub Pages]
        DESK[Desktop<br/>Electron · Windows]
        MOB[Mobile<br/>Capacitor · Android]
    end
    subgraph app [Frontend — React + Vite + Tailwind]
        UI[Module dashboards<br/>lazy-loaded per tab]
        API[Dual-engine API layer]
        ENG[On-device engine<br/>offline fallback]
    end
    subgraph backend [Backend — FastAPI + SQLite]
        R[Routers /api/*]
        S[Services: traffic · keywords · social<br/>audience · crawler · tech detection]
        DB[(SQLite cache<br/>settings · audits · connectors)]
    end
    WEB --> UI
    DESK --> UI
    MOB --> UI
    UI --> API
    API -->|backend reachable| R
    API -->|offline| ENG
    R --> S --> DB
```

- **Frontend:** React 18, Vite, Tailwind CSS, Recharts (code-split per tab), Lucide icons. Served from `file://` in Electron/Capacitor via a relative base path.
- **Backend:** FastAPI + Pydantic v2, SQLite (WAL) for caching/settings/audits, `httpx` async clients with SSRF-guarded fetching.
- **CI/CD:** GitHub Actions builds the Windows installer/portable and the signed Android APK on every push to `main`, publishing to GitHub Releases.

---

## Quickstart

### Prerequisites

- Python 3.11+
- Node.js 20+

### 1. Backend (optional, recommended)

```powershell
cd backend
python -m pip install -r requirements.txt

$env:PYTHONPATH = "."
python -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```

API and interactive docs: <http://127.0.0.1:8000/docs> · Health: <http://127.0.0.1:8000/health>

### 2. Frontend (development)

```powershell
cd frontend
npm.cmd install
npm.cmd run dev        # http://localhost:5173 (proxies /api → :8000)
```

### 3. Production builds

```powershell
cd frontend
npm.cmd run build                # web bundle → frontend/dist (synced copy in /app for Pages)
npm.cmd run build:win            # Windows installer + portable (.exe) via electron-builder
```

> The hosted web portal bundle lives in [`app/`](app/) and is kept in sync from `frontend/dist` on release.

---

## Configuration

### Backend environment variables

| Variable | Default | Description |
|---|---|---|
| `OMNI_CORS_ORIGINS` | — | Extra comma-separated origins allowed by CORS (e.g. a deployed portal origin) |
| `OMNI_RATE_LIMIT_PER_MIN` | `180` | Per-IP request limit on `/api/*` (HTTP 429 when exceeded; `0` disables) |
| `OMNI_ALLOW_PRIVATE_HOSTS` | unset | Set to `1` only for local development against `localhost` targets — disables SSRF host protections |
| `DATAFORSEO_LOGIN` / `DATAFORSEO_PASSWORD` | — | Optional DataForSEO credentials (or save them in-app under Settings) |
| `AHREFS_API_KEY`, `CRUX_API_KEY`, `YOUTUBE_API_KEY` | — | Optional third-party API keys |

### Android signing (CI)

Signed APK releases require four GitHub Actions secrets. When they are absent, CI warns and skips signing (the unsigned build is still produced for verification):

```powershell
.\scripts\generate-keystore.ps1 -Password "<strong-password>"   # creates keystore + base64 payload
Get-Content .\release.keystore.base64.txt | gh secret set ANDROID_KEYSTORE_BASE64
gh secret set KEYSTORE_PASSWORD
gh secret set KEY_ALIAS
gh secret set KEY_PASSWORD
```

> The signing keystore is the app's permanent update identity. Keep a safe backup of it — losing it means Android users must uninstall/reinstall on the next update.

---

## API Reference

Base URL (local): `http://127.0.0.1:8000` — interactive OpenAPI docs at `/docs`.

| Endpoint | Description |
|---|---|
| `GET /health` | Liveness + version |
| `GET /api/traffic/analyze?domain=` | Website & competitor intelligence |
| `GET /api/keywords/analyze?q=&country=` | Keyword volume, difficulty, trends, gap matrix |
| `GET /api/keywords/suggestions?q=` | Live autocomplete suggestions |
| `GET /api/social/analyze?query=` | Creator/channel analysis |
| `GET /api/social/tags?video_id=` (alias `/video-tags?url=`) | YouTube video tag inspection |
| `GET /api/audience/analyze?topic=` | Audience & brand intelligence |
| `GET\|POST /api/audit/run?domain=&max_pages=` | Run a site audit crawl (5–50 pages) |
| `GET /api/audit/results?domain=` | Latest stored audit (runs one if absent) |
| `GET /api/connectors/summary?domain=` | First-party data status |
| `POST /api/connectors/gsc/upload` | Multipart: `domain` + CSV `file` (≤ 10 MiB) |
| `POST /api/connectors/ga4/upload` | Multipart: `domain` + CSV `file` (≤ 10 MiB) |
| `POST /api/summary/generate` | Executive summary bullets — JSON `{ "module_type": "traffic", "data": {…} }` |
| `GET /api/settings/keys` | Credential status (masked; never returns full secrets) |
| `POST /api/settings/keys` | Save credentials — omitted fields are left untouched, `""` clears a field |

Static portals served by the backend: `/` (API index), `/landing`, `/portal`, `/web`, `/app/`, `/downloads/`, `/static/`.

---

## Project Structure

```
.
├── index.html                 # Public landing page (GitHub Pages root)
├── app/                       # Hosted web-portal bundle (synced from frontend/dist)
├── frontend/
│   ├── src/
│   │   ├── components/        # Dashboards, modals, navbar, splash
│   │   ├── services/          # api.js (dual-engine) · clientEngine.js (offline) · updater.js
│   │   └── App.jsx            # Shell, theming, tab routing, request sequencing
│   ├── electron/              # Desktop shell (main + preload)
│   └── package.json           # Version source of truth for releases/updater
├── backend/
│   ├── app/
│   │   ├── routers/           # traffic · keywords · social · audience · audit · connectors · settings · summary
│   │   ├── services/          # Intelligence engines + SSRF url_guard
│   │   ├── models/            # Pydantic schemas
│   │   ├── database.py        # SQLite (WAL): cache · settings · audits · connectors
│   │   └── main.py            # App factory: CORS, rate limiting, static portals
│   └── tests/
├── scripts/                   # Keystore generation and maintenance utilities
└── .github/workflows/         # Build Windows · Build APK · Release APK
```

---

## Testing

```powershell
cd backend
python -m pytest tests -q      # 17 tests: services, SSRF guard, rate limiting, portal serving
cd ../frontend
npm.cmd run build              # production build smoke check
```

The traffic newly-launched test is fully hermetic (upstream RDAP/Tranco calls stubbed); a few service tests exercise live public endpoints and require network access.

---

## Security Model

- **SSRF protection:** user-supplied targets are validated before fetching — non-public IPs (loopback/private/link-local incl. cloud metadata), non-standard ports, and redirect hops to internal hosts are rejected (`OMNI_ALLOW_PRIVATE_HOSTS=1` opts out for local dev only).
- **CORS:** restricted to local dev origins and `file://` (Electron/Capacitor); extend explicitly via `OMNI_CORS_ORIGINS`.
- **Rate limiting:** per-IP fixed-window limit on `/api/*`.
- **Secrets:** API keys are stored in the local SQLite settings store and never returned in full by the API (masked status only). Signing keys live only in CI secrets — never in the repository.
- **Desktop hardening:** sandboxed renderer, context isolation, `webSecurity` on, DevTools disabled in packaged builds, navigation locked to the bundled UI, all web permissions denied by default.

---

## Release Process

1. Bump the version: `cd frontend && npm.cmd version patch --no-git-tag-version`
2. Rebuild and sync the web portal: `npm.cmd run build`, then copy `frontend/dist` → `app/`
3. Commit and push to `main`
4. CI builds the Windows `.exe` pair and signed APK, publishing both to the matching GitHub Release (e.g. `v1.0.15`); GitHub Pages redeploys the portal automatically

---

## How OmniResearch Compares

OmniResearch PRO replaces a stack of separate subscriptions with one interface. Use it if you're looking for a **Similarweb alternative**, a **Semrush alternative**, a **SocialBlade alternative**, or a **Google Trends alternative** without per-tool pricing:

| Capability | Similarweb | Semrush / Ahrefs | SocialBlade / vidIQ | Google Trends | **OmniResearch PRO** |
|---|:---:|:---:|:---:|:---:|:---:|
| Website traffic & competitor analysis | ✅ | partial | — | — | ✅ |
| Keyword research (volume, KD, CPC) | — | ✅ | — | partial | ✅ |
| Backlink & authority profile | partial | ✅ | — | — | ✅ |
| YouTube creator analytics & earnings | — | — | ✅ | — | ✅ |
| Video SEO tag inspector | — | — | ✅ | — | ✅ |
| Audience & platform affinity | partial | — | partial | — | ✅ |
| Site audit crawler | — | ✅ | — | — | ✅ |
| Works offline / no account | ❌ | ❌ | ❌ | ❌ | ✅ |
| Free core use | ❌ | ❌ | partial | ✅ | ✅ |

> Estimates are model-derived where no public dataset exists (hence the per-metric Data Confidence score); connect your own Google Search Console / GA4 data for exact first-party numbers.

---

## FAQ

### Is OmniResearch a free Similarweb alternative?
Yes — website traffic estimates, rankings, competitor matrices, traffic channels, and technology detection are built in, without a Similarweb subscription. Connect the optional local backend for live data enrichment.

### Can I do keyword research without Semrush or Ahrefs?
Yes. Enter any keyword to get search volume, keyword difficulty, CPC, intent classification, trend history, country volumes, rising/breakout queries, People-Also-Ask questions, and a keyword-gap matrix — free, with no account.

### Does it work offline?
Yes. The dual-engine design falls back to an on-device engine when the Python backend isn't running, so every module keeps working without a connection (live autocomplete, audits, and video-tag extraction use the backend when available).

### Which platforms are supported?
Web (any modern browser), Windows desktop (installer or portable `.exe`), and Android (signed `.apk` with in-place updates). Download links are on the [releases page](https://github.com/Zcross091/Research-Tools/releases/latest).

### Is my data private?
Traffic/keyword lookups made by the optional backend query public sources (RDAP, Tranco, search suggestions). API keys you save stay in the local SQLite store and are never returned in full by the API. See the [Security Model](#security-model).

---

## Contributing

Contributions are welcome. Please:

1. Fork the repository and create a feature branch from `main`
2. Keep changes focused; follow the existing code style in neighboring files
3. Run the backend test suite and a production frontend build before submitting
4. Open a pull request with a clear description of the change and how it was verified

---

Built for SEO professionals, digital marketers, agencies, and creators who need website traffic insights, keyword ideas, competitor benchmarks, backlink data, YouTube channel analytics, audience demographics, and technical site audits — in one free research tool instead of six subscriptions.

<sub>OmniResearch PRO · Unified Market, Competitor & SEO Intelligence · Built by StateCraft</sub>
