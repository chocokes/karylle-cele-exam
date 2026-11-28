# Testing

## Automated suites

| Suite | Command | What it covers | Latest result |
|---|---|---|---|
| Shared domain | `npm test -w shared` | Safe expression evaluator (incl. injection attempts); math markup; **every one of the 61 question templates for 60 random seeds**: schema-valid, 4 distinct choices, key matches the independently re-evaluated answer, no distractor equal to the answer, every distractor has a mistake category + rationale; seed bank uniqueness and coverage of all 39 official topics; scoring and weighted score (only with all 3 subjects); reference pass rule; timer math across "app closed" gaps; exam builder topic balance and offline fill; analytics, streaks, mistakes → mastery; sync conflict rules; report HTML; formula library completeness | **90/90 passed** |
| Backend integration | `npm test -w backend` (needs PostgreSQL; `TEST_DATABASE_URL`, default `postgres://postgres:postgres@localhost:5432/karylle_test`) | Fresh migrations + seed on a real database; auth (register, owner, login, refresh rotation, logout, single-owner mode, bad tokens); question bank; **cross-device sync** (push from "phone", idempotent replay, server-side re-scoring, stale writes rejected, answers after submission rejected, cursor-paged pull on "desktop", device list); bookmark LWW + soft delete; PDF reports (real `%PDF`); per-user isolation; **Groq generation + Gemini verification** with mocked provider HTTP (verified / flagged on wrong key / needs-review, validation logs, batches, usage logs); JSON repair retry; duplicate prevention; Gemini-down → `pending` (no self-verification by Groq); Groq-down → Gemini fallback; explanation verdict cannot be faked by the model; tutor history + Gemini check; 503 guidance when keys are missing; keys never in error bodies; AI rate limit; Gemini OpenAI-compatible endpoint; repair of model JSON (unescaped LaTeX, Groq `failed_generation`); unit-prefix (kN vs MN) handling in the calculator check | **23/23 passed** |
| Type checking | `npm run typecheck` | shared, backend, mobile (strict TS) | clean |
| Native bundles | `npm run export:native -w @karylle/mobile` | Android + iOS JS bundles compile to Hermes bytecode | **passed** (android 4.6 MB, ios 4.3 MB) |
| Web E2E + responsive | `node mobile/e2e/run.mjs` (backend + `mobile/dist` served) | See below | **175/175 passed** (226 s) |
| Android release APK on a device | `python3 mobile/e2e/android_device_test.py <apk> <backend-url> <out-dir>` | See *Android device test* below | **21/22 + 6/6 targeted** |

### E2E / responsive matrix (Chromium via Playwright)

Every main screen (home, board, practice, tutor, bank, formulas, analytics, settings, mistakes, history, profile, sync, formula detail) was checked at each size for **no horizontal overflow** (no element past the viewport edge, no page-level horizontal scroll) and **no runtime errors**. Navigation was checked too: bottom bar + "More" sheet on phones, rail/sidebar on tablets and desktops.

| Profile | Viewport | Navigation | Checks |
|---|---|---|---|
| Small Android phone | 360×740, touch | bottom bar | 16/16 |
| Large Android phone (Pixel 7) | 412×915, touch | bottom bar | 16/16 |
| iPhone 14 | 390×664, touch | bottom bar | 16/16 |
| Android tablet portrait | 800×1280, touch | icon rail | 15/15 |
| iPad portrait | 810×1080, touch | icon rail | 15/15 |
| iPad landscape | 1080×810, touch | sidebar | 15/15 |
| Laptop | 1366×768 | sidebar | 15/15 |
| Desktop | 1920×1080 | sidebar | 15/15 |
| Wide desktop | 2560×1440 | sidebar | 15/15 |

Flow checks (34): UI registration; 4-hour timer for Hydraulics & Geotechnical; no solutions/AI during the exam; keyboard shortcut answer selection; **timer and answers survive a browser refresh**; submit confirmation with unanswered count; results with withheld weighted score (single subject); correct answers revealed; explanation screen with stored solution and **honest "AI not configured" message** (no fabricated AI output); backend re-scored the synced exam; **both PDFs download as real PDFs**; practice with feedback after every answer and a summary; wrong answers appear in Learn From My Mistakes; tutor reports missing configuration; **second device (iPad) receives history and mistakes via sync**; **web app reloads offline** (service worker + IndexedDB); practice offline; Back returns to the existing tab (no duplicate screens); offline status shown; offline changes sync after reconnecting; phone navigator sheet; **auto-submit at 00:00** (fake clock); **auto-submit of a session that expired while the app was closed**; dark mode; every button has an accessible name; **an expired access token is refreshed silently** (the user stays signed in and sync works).

Screenshots of each size are written to `mobile/e2e/artifacts/`.

## Android device test (signed release APK)

The signed release APK (`ph.karylle.celeexam` 1.0.0, universal ABIs) was installed on an **Android 12 emulator** (x86_64, Google APIs image) and driven through UI Automator by `mobile/e2e/android_device_test.py`. The backend ran the production build from a clean clone, with the Render start command, a fresh PostgreSQL database, and **live Groq and Gemini keys**. The emulator ran without hardware acceleration (software CPU emulation, roughly 20–50× slower than a phone), so the script presses "Wait" on Android "isn't responding" dialogs and stretches its timeouts (`TIMEOUT_SCALE=3`).

Full run (22 checks): **21 passed.**

| Area | Result |
|---|---|
| Install; only Internet / network-state / Wi-Fi-state permissions | pass |
| App opens; onboarding; sign-in screen | pass |
| Account created on the backend from the phone; dashboard | pass |
| Navigation (bottom bar, More sheet); formula library and worked example | pass |
| Practice: answer feedback, stored solution, **AI teacher explanation from Groq** | pass |
| Timed exam (4 h Hydraulics & Geotechnical): countdown, answers, mark for review | pass |
| **Force-stop and reopen:** resume offered, 2/10 answers kept, timer kept running while closed | pass |
| Submit, scoring, results (weighted score withheld with one subject) | pass |
| **AI Tutor (Groq)** | pass |
| Analytics | pass |
| **AI question generation (Groq) + Gemini verification** | pass (backend log: `question_generation` groq/gpt-oss-120b, `quality_verification` gemini) |
| Sync "Up to date" | pass |
| PDF report | **fail in this build**: the emulator's preinstalled WebView 91 (2021) renderer crashed while expo-print rendered the report, and expo-print does not handle a renderer crash, so Android closed the app. |

Fix and targeted re-test (final APK; 6 checks, **6 passed**). When online and signed in, the app now downloads the server-rendered PDF (pdfkit, no WebView) and only falls back to on-device rendering when offline. On the final APK:
- the upgrade installs over the previous version (same key) and keeps data;
- the app reopens signed in; results open from History; **the PDF is downloaded and Android's share/print screen opens** (the 29.7 KB server PDF was confirmed in the app cache);
- after the 60-minute access token expired, reopening kept the user signed in, the refresh token rotated on the server, and **sync worked**.

Bugs found on the device and fixed before release:
- **Token refresh sent no `Content-Type`** (HTTP 400). After 60 minutes every AI/sync request failed, and reopening the app signed the user out. A web E2E regression check now covers this (it fails on the old code).
- Onboarding buttons and bottom-sheet dialog buttons (e.g. "Start the timer?") sat under the Android navigation bar (edge-to-edge); dark status-bar icons on navy screens.
- Online detection required Android's Google connectivity probe (VALIDATED), which fails behind captive portals even when the backend is reachable.

## Not covered here (needs your devices / accounts)

Be aware of these gaps; they could not be exercised in the build environment:

- **Supabase Auth mode.** The proxy and JWT/JWKS verification code is implemented, but it was only tested in local auth mode. All migrations, including the RLS policies, were applied and tested on PostgreSQL 16 with Supabase-compatible roles. Policy isolation was verified with the `authenticated` role.
- **Physical phones and iOS.** The signed release APK was tested on an Android 12 emulator (see *Android device test* above), not on a physical phone. On-device PDF rendering (offline fallback) could not be confirmed there because of the emulator's outdated WebView. iOS was not built (it needs an Apple developer account and EAS or Xcode).
- **Safari (macOS/iPad) and Edge.** Only Chromium is installed in the build environment. Edge is Chromium-based. Safari should be checked manually, especially the IndexedDB storage, the service worker and the print dialog.
- **The Dockerfile** was not built (no Docker available). Its steps were run individually (`tsup` build, `node dist/server.js`, migrations).

## Manual device checklist (recommended before relying on it for review)

1. Android phone (preview APK): sign in, practice 5 items offline (airplane mode), reconnect, then confirm Device Sync shows 0 pending.
2. Start a subject simulation, answer a few items, swipe the app away, wait 2 minutes and reopen. The timer should show about 2 minutes less, with answers intact.
3. iPad: sign in with the same account. History, mistakes and the in-progress session should all appear. Resume the session; the timer should agree with the phone.
4. Let a short session expire while the app is closed (use the 5-question custom count). Reopen: the session is auto-submitted and the results show "Time expired".
5. Results → *Examination report (PDF)*: on a phone the share sheet should open; on a laptop the PDF should download.
6. With AI keys configured: practice explanation in English and Filipino, tutor question with "verify with Gemini", generate 5 questions and review any flagged ones.
7. Rotate phone and tablet in exam, practice and analytics. Nothing should be clipped or overlapping.
