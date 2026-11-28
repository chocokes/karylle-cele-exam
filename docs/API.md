# REST API

Base URL: your backend, e.g. `http://localhost:4000`. JSON in and out. Authenticated routes need `Authorization: Bearer <accessToken>`.
Errors look like `{ "error": { "code": "bad_request", "message": "…", "details": [...] } }`. Every response carries `X-Request-Id`.

## Health & reference

| Method | Path | Auth | Description |
|---|---|---|---|
| GET | `/api/health` | – | `{status, db, ai:{groq,gemini}, authMode, serverTime}` (key **presence** only) |
| GET | `/api/blueprint` | – | Official PRC program (subjects, times, weights, topics) + simulator presets + disclaimers |

## Auth

| Method | Path | Body | Response |
|---|---|---|---|
| GET | `/api/auth/config` | – | `{mode: 'local'|'supabase', singleOwner}` |
| POST | `/api/auth/register` | `{email, password(≥8), displayName}` | `201 {accessToken, refreshToken, expiresAt, user}`; with Supabase email confirmation on, `202 {confirmationRequired: true}` |
| POST | `/api/auth/login` | `{email, password, deviceLabel?}` | `{accessToken, refreshToken, expiresAt, user}` |
| POST | `/api/auth/refresh` | `{refreshToken}` | new token pair (refresh tokens rotate; reuse → 401) |
| POST | `/api/auth/logout` | `{refreshToken?}` | `204` |
| GET | `/api/auth/me` | auth | `{user, profile}` |

When `OWNER_EMAIL` is set, any other email gets `403`.

## Question bank

| Method | Path | Notes |
|---|---|---|
| GET | `/api/questions?subject=&topic=&difficulty=&type=&status=&search=&limit=&offset=` | `{items: Question[], total}` (global + your own) |
| GET | `/api/questions/download?subject=&offset=` | 500 per page, `nextOffset` for offline download |
| GET | `/api/questions/:id` | one `Question` |
| GET | `/api/questions/:id/validation-logs` | deterministic / gemini / human log entries |
| POST | `/api/questions/:id/review` | `{decision: 'verified'|'rejected'|'needs_review', note?}`: human review |

`Question` (see `shared/src/schemas.ts`): `id, label ("ORIGINAL AI-GENERATED PRACTICE QUESTION"), subject, topic, subtopic, difficulty, type, stem, choices[4]{label,text,isCorrect,mistakeCategory,rationale}, correct, formula, solution{steps,finalAnswer}, explanation, commonMistakes, learningObjective, estimatedTimeSeconds, sources, validation{status,deterministic,gemini,notes,checkedAt}, origin, templateId, templateSeed, verificationExpression, contentHash, ownerId, createdAt, updatedAt`.

## AI (rate-limited, `RATE_LIMIT_AI_PER_MINUTE`)

| Method | Path | Body | Response |
|---|---|---|---|
| GET | `/api/ai/status` | – | provider configuration + routing table |
| GET | `/api/ai/usage` | – | 30-day usage per provider/task (calls, tokens, latency, fallbacks) |
| POST | `/api/ai/generate` | `{subject, topic?, difficulty='board', types?, count 1–20, verify=true}` | `201 {summary:{batchId, generated, verified, flagged, needsReview, pending, rejected, duplicates, provider, fallbackUsed, errors}, questions}` |
| POST | `/api/ai/verify/:id` | – | Gemini review: `{question, validation, review, deterministic}` |
| POST | `/api/ai/explain` | `{questionId, selected: 'A'..'D'|null, language: 'en'|'fil', includeSimilar=true, question?}` | `{explanation: AiExplanation, provider, model, fallbackUsed}` |
| POST | `/api/ai/similar` | `{questionId, count 1–5}` | `{source: 'template'|'ai', questions}` |

AI errors: `503 ai_not_configured` (missing keys), `429 rate_limited`, `502 ai_server_error|ai_invalid_output|…`. Messages never include keys.

## AI Tutor

| Method | Path | Notes |
|---|---|---|
| GET | `/api/tutor/conversations` | list with message counts |
| GET | `/api/tutor/conversations/:id` | `{conversation, messages}` |
| DELETE | `/api/tutor/conversations/:id` | soft delete |
| POST | `/api/tutor/messages` | `{conversationId?, message, language, verifyWithGemini=false, questionId?}` → `{conversation, userMessage, assistantMessage{content (Markdown), verification?}, fallbackUsed}` |

## Sync

| Method | Path | Notes |
|---|---|---|
| POST | `/api/sync/push` | `{deviceId, platform?, mutations: SyncMutation[≤500], templateRefs?: {templateId, seed}[]}` → `{results: [{mutationId, status: 'applied'|'duplicate'|'stale'|'rejected', error?, serverRecord?}], serverTime}` |
| GET | `/api/sync/pull?cursor=0&limit=500` | `{changes: [{entity, recordId, data, updatedAt, deleted, seq}], cursor, hasMore, serverTime}` |
| GET | `/api/sync/status` | devices, record counts, last mutation |

Entities: `exam, exam_session, exam_answer, practice_attempt, bookmark, mistake, formula_favorite, profile` (push and pull), plus `question` and `study_progress` (pull only).

## Reports & analytics

| Method | Path | Notes |
|---|---|---|
| GET | `/api/reports/exams/:examId/summary.pdf` | examination report (scores, weighted score, topic performance, study plan, mistakes explained) |
| GET | `/api/reports/exams/:examId/answers.pdf` | detailed answer review with solutions |
| GET | `/api/analytics/summary` | server-side study progress + exam results |
