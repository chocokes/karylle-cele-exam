# Testing

## Automated suites

| Suite | Command | What it covers | Latest result |
|---|---|---|---|
| Shared domain | `npm test -w shared` | Safe expression evaluator (incl. injection attempts); math markup; **every one of the 61 question templates for 60 random seeds**: schema-valid, 4 distinct choices, key matches the independently re-evaluated answer, no distractor equal to the answer, every distractor has a mistake category + rationale; seed bank uniqueness and coverage of all 39 official topics; scoring and weighted score (only with all 3 subjects); reference pass rule; timer math across "app closed" gaps; exam builder topic balance and offline fill; analytics, streaks, mistakes → mastery; sync conflict rules; report HTML; formula library completeness | **89/89 passed** |
| Backend integration | `npm test -w backend` (needs PostgreSQL; `TEST_DATABASE_URL`, default `postgres://postgres:postgres@localhost:5432/karylle_test`) | Fresh migrations + seed on a real database; auth (register, owner, login, refresh rotation, logout, single-owner mode, bad tokens); question bank; **cross-device sync** (push from "phone", idempotent replay, server-side re-scoring, stale writes rejected, answers after submission rejected, cursor-paged pull on "desktop", device list); bookmark LWW + soft delete; PDF reports (real `%PDF`); per-user isolation; **Groq generation + Gemini verification** with mocked provider HTTP (verified / flagged on wrong key / needs-review, validation logs, batches, usage logs); JSON repair retry; duplicate prevention; Gemini-down → `pending` (no self-verification by Groq); Groq-down → Gemini fallback; explanation verdict cannot be faked by the model; tutor history + Gemini check; 503 guidance when keys are missing; keys never in error bodies; AI rate limit | **16/16 passed** |
| Type checking | `npm run typecheck` | shared, backend, mobile (strict TS) | clean |
| Native bundles | `npm run export:native -w @karylle/mobile` | Android + iOS JS bundles compile to Hermes bytecode | **passed** (android 4.6 MB, ios 4.3 MB) |
| Web E2E + responsive | `node mobile/e2e/run.mjs` (backend + `mobile/dist` served) | See below | **172/172 passed** (226 s) |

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

Flow checks (34): UI registration; 4-hour timer for Hydraulics & Geotechnical; no solutions/AI during the exam; keyboard shortcut answer selection; **timer and answers survive a browser refresh**; submit confirmation with unanswered count; results with withheld weighted score (single subject); correct answers revealed; explanation screen with stored solution and **honest "AI not configured" message** (no fabricated AI output); backend re-scored the synced exam; **both PDFs download as real PDFs**; practice with feedback after every answer and a summary; wrong answers appear in Learn From My Mistakes; tutor reports missing configuration; **second device (iPad) receives history and mistakes via sync**; **web app reloads offline** (service worker + IndexedDB); practice offline; Back returns to the existing tab (no duplicate screens); offline status shown; offline changes sync after reconnecting; phone navigator sheet; **auto-submit at 00:00** (fake clock); **auto-submit of a session that expired while the app was closed**; dark mode; every button has an accessible name.

Screenshots of each size are written to `mobile/e2e/artifacts/`.

## Not covered here (needs your devices / accounts)

Be aware of these gaps; they could not be exercised in the build environment:

- **Real Groq and Gemini calls.** No API keys were available. The services are implemented against the providers' documented REST APIs, and both hosts were reachable from the build environment (they returned 401/403 without keys). All AI behavior was tested with mocked HTTP responses. After adding your keys, run `npm run ai:check -w backend`, then generate a small batch from **Question Bank → Generate with AI** and confirm the verification statuses.
- **Supabase Auth mode.** The proxy and JWT/JWKS verification code is implemented, but it was only tested in local auth mode. All migrations, including the RLS policies, were applied and tested on PostgreSQL 16 with Supabase-compatible roles. Policy isolation was verified with the `authenticated` role.
- **Physical Android/iOS devices and simulators.** Native builds need EAS, or a local Android SDK/Xcode. A local `gradlew assembleRelease` was attempted, but Maven Central rate-limited this environment (HTTP 429), so no APK was produced here. The Android/iOS JavaScript bundles compile. SQLite storage, secure-store tokens, the expo-print share sheet and the Android back-button handling run only on devices; they use the standard Expo SDK 58 APIs, checked against the installed type definitions.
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
