# Karylle CELE Exam

**AI-powered Civil Engineer Licensure Examination (CELE) simulator for the Philippines, based on the PRC revised examination program (March 2026).**
One codebase runs on Android phones and tablets, iPhones and iPads, and in desktop and laptop browsers (Windows, macOS). Everything syncs through your own backend.

> All questions are **ORIGINAL AI-GENERATED PRACTICE QUESTIONS**. Scores, readiness and weighted averages are **simulator estimates, not official PRC ratings**.

## Install on Android (phone only, no PC)

Download the signed APK (`CELE-AI-BOARD-EXAM-SIMULATOR-v1.0.0.apk`), tap it and install. It works offline right away. To turn on AI features and cross-device sync, deploy the backend from your phone with the Render Blueprint in this repository: **[docs/PHONE-SETUP.md](docs/PHONE-SETUP.md)**.

## What it does

| Area | Highlights |
|---|---|
| **Board simulation** | Official schedule: Day 1 Structural Analysis & Design (6 h, 35%); Day 2 AM Math/Surveying/Transportation/Construction (5 h, 35%); Day 2 PM Hydraulics & Geotechnical (4 h, 30%). Full two-day or single-subject simulations, configurable item counts (clearly marked as *simulator configuration*). Countdown driven by persisted timestamps, so it survives minimizing, closing, browser refresh and reboot. Auto-submits at 00:00, even if the time ran out while the app was closed. Question navigator, mark-for-review, autosave, submit confirmation, keyboard shortcuts on desktop. No AI, hints or solutions until you submit. |
| **Practice** | Subject, difficulty (Beginner → Board level), six question types, 5/10/20/30/50/custom items, random or topic-specific. Instant feedback, an AI teacher explanation after every answer, "similar question with new values", and a session summary. |
| **AI (Groq + Gemini)** | Groq writes questions, tutors and explains. Gemini independently verifies math and quality (10 checks) and is the fallback when Groq is down. The app also recomputes every numeric answer key with its own safe calculator. If Groq and Gemini disagree, the question is **flagged**, excluded from exams, and needs re-verification or human review. API keys live only on the server. |
| **Learn From My Mistakes** | Every wrong choice is tagged with a cause (wrong formula, unit conversion, arithmetic, assumption, misinterpretation, conceptual). The app finds your weakest topic and gives a 4-step plan with a 5-question mastery test. A question counts as mastered after 2 correct answers in a row. |
| **AI Tutor** | Chat about any CELE topic with step-by-step solutions, worked examples and practice problems. Optional Gemini cross-check of calculations, English/Filipino, saved conversation history. |
| **Formula library** | 85 formulas in 17 categories with rendered notation, variables and SI units, applications, worked examples and references; searchable, with favorites. |
| **Question bank** | 211 starter questions bundled for offline use, plus **61 parametric templates** that generate unlimited calculator-verified problems offline. Search and filters by validation status, AI batch generation, bookmarks, human review. |
| **Analytics** | Readiness score, subject comparison, improvement trend, topic mastery, weakness analysis, solving time, a weighted score computed only when all three subjects exist, and a reference passing rule (GWA ≥ 70, no subject < 50). |
| **PDF reports** | Examination report and detailed answer review: rendered on-device on Android/iOS (works offline, opens the share sheet); downloaded from the server in browsers (print-to-PDF fallback when offline). |
| **Offline + sync** | Local-first: SQLite on Android/iOS, IndexedDB plus a service worker in browsers. An outbox with idempotent mutations, last-writer-wins on a server-corrected clock, and lifecycle protection (a submitted exam can never be reopened by another device). |

## Repository layout

```
cele-ai-board-exam/
├── shared/            @karylle/shared — PRC blueprint, zod schemas, question templates, formula library,
│                      scoring, analytics, sync rules, report builders (used by app AND backend)
├── backend/           Express 5 + TypeScript API (auth, sync, exams, Groq/Gemini services, PDF)
│   ├── src/config     env.ts, ai.config.ts
│   ├── src/services   groq / gemini / ai-provider / ai-fallback / ai-validation / ai-question-generator /
│   │                  ai-tutor / ai-explanation / auth / sync / progress / report services
│   ├── src/routes, controllers, middleware, validators, db, utils
│   └── .env.example
├── mobile/            Expo SDK 58 app (Android, iOS, web) — Expo Router, TypeScript
│   ├── src/app        20+ screens (file-based routes)
│   ├── src/components design system, math rendering, charts, exam components
│   ├── src/database   local store (SQLite / IndexedDB) + outbox
│   ├── src/services   API client, sync engine, session, AI client, PDF, clock
│   ├── e2e/           Playwright end-to-end + responsive suite
│   └── eas.json       Android APK/AAB and iOS build profiles
├── database/migrations  PostgreSQL / Supabase schema (27 tables, RLS)
└── docs/              architecture, API, deployment, builds, testing
```

## Quick start (local)

Requirements: Node.js ≥ 20.19 (22 LTS recommended), PostgreSQL 14+ (or a Supabase project).

```bash
npm install                                   # installs all workspaces
cp backend/.env.example backend/.env          # then edit DATABASE_URL, APP_JWT_SECRET, GROQ_API_KEY, GEMINI_API_KEY
npm run db:migrate                            # creates tables + RLS policies
npm run db:seed                               # PRC blueprint, formula library, 211 starter questions
npm run dev:backend                           # API on http://localhost:4000
npm run dev:web                               # app in the browser (press "a"/"i" in `npm run dev:mobile` for devices)
```

Check your AI keys with `npm run ai:check -w backend`. It makes one tiny real call per AI route.

Point the app at your server with `EXPO_PUBLIC_API_URL` (build time) or from **Settings → Server** (run time).
The Android emulator reaches your computer at `http://10.0.2.2:4000`. A physical phone needs your computer's LAN IP or a deployed URL.

## Tests

```bash
npm test                      # shared (90 tests) + backend (23 integration tests against real PostgreSQL, mocked AI HTTP)
npm run typecheck             # shared, backend, mobile
npm run build:web -w @karylle/mobile && node mobile/e2e/serve.mjs mobile/dist 8090 &
node mobile/e2e/run.mjs       # 175 Playwright checks across 9 screen sizes
python3 mobile/e2e/android_device_test.py <apk> <backend-url> <out-dir>   # release APK on an emulator/phone
```

See [docs/TESTING.md](docs/TESTING.md) for what each suite covers and what still needs manual testing on devices.

## Documentation

- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md): local-first data flow, sync and conflict rules, AI routing and verification pipeline, security
- [docs/API.md](docs/API.md): REST API reference
- [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md): Supabase, backend hosting, web deployment, cross-device setup
- [docs/BUILDS.md](docs/BUILDS.md): Android APK / AAB and iOS builds with EAS (and locally)
- [docs/TESTING.md](docs/TESTING.md): test matrix and results

## Security notes

- `GROQ_API_KEY`, `GEMINI_API_KEY`, `APP_JWT_SECRET` and `DATABASE_URL` exist **only** in `backend/.env` (git-ignored). The app has no access to them; the E2E build is scanned for key patterns.
- Passwords use scrypt. Access tokens are short-lived; refresh tokens rotate on every use and are stored hashed.
- On Android/iOS, tokens are stored with expo-secure-store (Keystore/Keychain). In browsers, `localStorage` for that origin.
- Every request body is validated with zod. AI and auth endpoints are rate-limited per user/IP. Errors are scrubbed of anything that looks like a key.
- Row Level Security is enabled on every table. The backend additionally scopes every query by user.
- Personal-use mode: set `OWNER_EMAIL` to allow only your account.
