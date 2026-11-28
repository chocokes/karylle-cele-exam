# Architecture

## Overview

```
 Android / iOS app (Expo, Hermes)        Browser app (Expo web + service worker)
 ┌───────────────────────────────┐       ┌────────────────────────────────────┐
 │ UI (Expo Router screens)      │       │ same screens, desktop/tablet layouts│
 │ zustand store  ◄─ in-memory   │       │ zustand store                       │
 │ SQLite (expo-sqlite)          │       │ IndexedDB                           │
 │ outbox of sync mutations      │       │ outbox of sync mutations            │
 └──────────────┬────────────────┘       └──────────────────┬─────────────────┘
                │  HTTPS (JWT)                               │
                ▼                                            ▼
        ┌───────────────────────────────────────────────────────────┐
        │ Express API (backend/)                                    │
        │  auth (local scrypt+JWT  |  Supabase Auth proxy + JWKS)   │
        │  sync push/pull · exams scoring · reports (pdfkit)        │
        │  AI: provider router → Groq / Gemini, fallback, validation│
        └───────────────┬──────────────────────────────┬────────────┘
                        │ pg                           │ HTTPS (server-side keys)
                        ▼                              ▼
             PostgreSQL / Supabase (RLS)       api.groq.com · generativelanguage.googleapis.com
```

The `@karylle/shared` workspace contains every rule that must behave identically on the device and on the server: the PRC blueprint, zod schemas, question templates, scoring, analytics, conflict rules and report models. The backend bundles it with tsup, and Metro compiles it into the app.

## Official program vs. simulator configuration

`shared/src/blueprint.ts` encodes only what the PRC program states: subjects, days, time windows, durations, weights and coverage topics. Question counts per session are **simulator presets** (10 / 40 / 75 / 100 / custom 5–200). They are labeled as such in the UI, the API (`GET /api/blueprint`) and the PDF reports. The reference passing rule (GWA ≥ 70%, no subject < 50%, R.A. 544 as amended) is shown as a reference with a note to confirm with the latest PRC resolution.

## Local-first data and synchronization

- **Every user record is created on the device first** with a client-generated UUID, and written to SQLite or IndexedDB plus an **outbox**. The UI reads only local state, so the app is fully usable offline.
- **IDs that must agree across devices are deterministic**: bookmark, mistake and favorite = hash(user, question/formula); exam answer = hash(session, question); session = hash(exam, subject).
- **Push** (`POST /api/sync/push`): batches of mutations `{mutationId, entity, recordId, op, data, updatedAt, deviceId}`. The server applies them in dependency order (profile → exam → session → answers → …). Each `mutationId` is recorded in `sync_mutations`, so a replay returns `duplicate`.
- **Conflict rules** (`shared/src/sync.ts`):
  1. Last writer wins on `updatedAt`, taken from a **server-corrected clock**: the app measures the offset against `serverTime` in API responses.
  2. Equal timestamps are treated as duplicates.
  3. **Lifecycle never goes backwards**: a submitted session, a completed exam or a completed practice attempt is never overwritten by an earlier state, whatever its timestamp.
  4. An answer changed more than 5 s after its session was submitted is rejected as stale. This covers the case where you keep answering on one device after submitting on another.
  5. A stale push returns the newer server record, and the device adopts it.
- **Pull** (`GET /api/sync/pull?cursor=`): every synced table has a `seq` column fed by one database sequence (trigger on insert/update), so a single cursor pages through all changes, including questions (global + own) and server-computed `study_progress`.
- **Offline-generated questions**: template questions created on a device are sent as `(templateId, seed)` references. The server **regenerates** them itself; it never trusts question content sent by a client.
- **Server-authoritative scoring**: when a submitted session arrives, the server re-scores it with its own answer keys (`examination_results`) and finalizes the exam's weighted score once all three subjects are scored.

## Examination timer

`startedAt` and `endsAt` are persisted when the session starts (server-corrected clock). Remaining time is always computed as `endsAt − now()`; `setInterval` only triggers re-renders. This survives minimizing, closing, browser refresh and device restart. On every app start and on every tick, a session whose `endsAt` has passed is **auto-submitted** with `submittedAt = endsAt`. During the exam the screen stays on (expo-keep-awake), Android back asks before leaving, and browsers warn before closing the tab.

## AI pipeline

`backend/src/config/ai.config.ts` routes tasks:

| Task | Primary | Fallback |
|---|---|---|
| question_generation, tutor, explanation | Groq | Gemini |
| math_verification, quality_verification | Gemini | **none**: Groq verifying its own output would not be independent |

- `groq.service.ts`: OpenAI-compatible chat completions on `api.groq.com`, JSON mode.
- `gemini.service.ts`: `generateContent` with `responseMimeType: application/json`.
- `ai-fallback.service.ts`: exponential backoff with jitter on 429, 5xx, timeouts and network errors. It falls back to the other provider when one is unavailable, unauthorized, not configured or truncated.
- `ai-provider.service.ts`: unified entry point. It validates JSON output with zod and makes **one corrective retry** that includes the validation errors. Every call is logged to `ai_usage_logs` (provider, model, task, tokens, latency, fallback, error code).
- `ai-validation.service.ts`: the verification pipeline for each generated question:
  1. Structural checks: 4 distinct choices A–D, the key exists, the topic belongs to the subject.
  2. **Deterministic check**: Groq must supply an arithmetic `verification.expression`. The app evaluates it with its own safe parser (`shared/src/math/expression.ts`, no `eval`). It must match the stated value **and** the keyed choice, and no distractor may match.
  3. **Gemini review**: solves the problem independently, then reports 10 checks (math, formula selection, units, dimensions, answer, explanation consistency, clarity, choice quality, ambiguity, relevance), its own answer and a confidence.
  4. Decision: deterministic fail → `flagged`; Gemini disagrees → `flagged` (disagreement recorded); critical checks uncertain, any other failure or low confidence → `needs_review`; Gemini unavailable → `pending`; otherwise `verified`. Every step is stored in `question_validation_logs`.
  5. Flagged and rejected questions are excluded from exams and practice. They can be re-verified (`POST /api/ai/verify/:id`) or human-reviewed (`POST /api/questions/:id/review`).
- **Duplicates**: an exact content hash per owner (unique index), plus near-duplicate detection (token Jaccard ≥ 0.85 against same-topic stems). Recent stems are also passed to Groq as "do not repeat".
- **Prompts** (`ai-prompts.ts`) require original items, SI units, the `$…$` math subset, a rationale and a mistake category for every distractor, and no invented code clause numbers.

## Deterministic question templates

`shared/src/templates/` holds 61 parametric generators across the three subjects, for example beam moments and deflections, RC φMn and ρb, Euler buckling, LRFD tension, economics, curves, SSD, Manning, Darcy, Terzaghi, consolidation and Rankine. Each template produces a full question: stem, formula, steps, explanation, and three distractors derived from real mistakes, each with its category. It also produces an arithmetic expression that the test suite re-evaluates for 60 random seeds per template. This gives unlimited offline practice, "similar question with different values", and fill-ins when the bank is short.

## Math rendering

Questions and formulas use a small LaTeX subset (`^{}`, `_{}`, `\frac`, `\sqrt`, Greek letters). `shared/src/math/markup.ts` parses it. `MathText` renders inline math in prose, using Unicode sub/superscripts where possible and smaller raised text otherwise. `Formula` lays out fractions and roots two-dimensionally with native views. PDFs use a Unicode conversion and the bundled DejaVu fonts.

## Responsive layout

`useLayout()` breakpoints: xs < 360, sm < 480, md < 768 (phones → **bottom navigation** with a "More" sheet), lg < 1024 (tablets → **icon rail**), xl/xxl ≥ 1024 (laptops/desktops → **full sidebar**). Screens switch between one, two and three columns. The exam screen uses a persistent navigator on landscape tablets and desktops, a navigator sheet on phones, and an optional instructions side panel on screens ≥ 1280 px wide.

## Security

See the README's security section. Backend middleware: helmet, CORS allow-list, request IDs, a 2 MB JSON limit, zod validation, three rate limiters (general, auth, AI), and an error handler that never leaks stack traces or keys. The database has RLS on all 27 tables, with policies keyed to `auth.uid()` (Supabase). Migration `0001` provides compatible `auth.uid()` and roles on plain PostgreSQL.
