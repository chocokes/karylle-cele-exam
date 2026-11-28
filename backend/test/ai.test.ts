import { buildSeedBank } from '@karylle/shared';
import type pg from 'pg';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { buildTestApp, geminiJson, geminiOpenAiJson, groqJson, httpError, registerUser, resetDatabase, type TestApp } from './helpers';

let pool: pg.Pool;
let t: TestApp;
let token: string;
const auth = () => ({ Authorization: `Bearer ${token}` });

const goodItem = {
  topic: 'SAD-TOS',
  subtopic: 'Bending moment of simply supported beams',
  difficulty: 'board',
  type: 'computational',
  stem: 'A simply supported beam spanning 8 m carries a uniform load of 12 kN/m over the whole span. Determine the maximum bending moment.',
  choices: [
    { label: 'A', text: '384 kN·m', mistake_category: 'wrong_formula', rationale: 'Used the cantilever formula wL²/2.' },
    { label: 'B', text: '96 kN·m', mistake_category: null, rationale: 'Correct answer.' },
    { label: 'C', text: '64 kN·m', mistake_category: 'assumption', rationale: 'Used the fixed-end moment wL²/12.' },
    { label: 'D', text: '192 kN·m', mistake_category: 'wrong_formula', rationale: 'Treated the load as a midspan point load.' },
  ],
  correct: 'B',
  formula: 'M_{max} = \\frac{wL^2}{8}',
  solution_steps: ['M = wL²/8', 'M = 12(8)²/8 = 96 kN·m'],
  final_answer: '96 kN·m',
  explanation: 'Shear is zero at midspan, where the moment is maximum.',
  common_mistakes: ['Using wL²/2'],
  learning_objective: 'Compute Mmax for a UDL on a simple span.',
  estimated_time_seconds: 90,
  sources: [{ title: 'Structural Analysis (Hibbeler)' }],
  verification: { expression: '12*8^2/8', expected_value: 96, unit: 'kN·m' },
};
// Answer key deliberately wrong (keyed C) — the deterministic check must catch it.
const wrongKeyItem = {
  ...goodItem,
  stem: 'A simply supported girder with a 10 m span supports a uniformly distributed load of 20 kN/m. What is the maximum bending moment?',
  choices: [
    { label: 'A', text: '1000 kN·m', mistake_category: 'wrong_formula', rationale: 'Cantilever formula.' },
    { label: 'B', text: '250 kN·m', mistake_category: 'arithmetic', rationale: 'x' },
    { label: 'C', text: '166.7 kN·m', mistake_category: null, rationale: 'Correct answer.' },
    { label: 'D', text: '500 kN·m', mistake_category: 'wrong_formula', rationale: 'Point load formula.' },
  ],
  correct: 'C',
  verification: { expression: '20*10^2/8', expected_value: 250, unit: 'kN·m' },
};
const conceptualItem = {
  ...goodItem,
  type: 'conceptual',
  topic: 'SAD-CODE',
  stem: 'Which load factor multiplies the live load in the basic gravity combination U = 1.2D + ?L used in strength design?',
  choices: [
    { label: 'A', text: '1.6', mistake_category: null, rationale: 'Correct answer.' },
    { label: 'B', text: '1.7', mistake_category: 'wrong_formula', rationale: 'Older code factor.' },
    { label: 'C', text: '1.4', mistake_category: 'misinterpretation', rationale: 'Dead-load-only factor.' },
    { label: 'D', text: '1.0', mistake_category: 'assumption', rationale: 'Service load.' },
  ],
  correct: 'A',
  verification: null,
};

const review = (answer: string | null, agrees: boolean, overrides: Record<string, string> = {}, confidence = 0.92) => ({
  independent_answer: answer,
  independent_value: null,
  agrees_with_key: agrees,
  checks: {
    mathematical_correctness: 'pass',
    formula_selection: 'pass',
    unit_consistency: 'pass',
    dimensional_consistency: 'pass',
    correct_answer: agrees ? 'pass' : 'fail',
    explanation_consistency: 'pass',
    clarity: 'pass',
    choice_quality: 'pass',
    ambiguity: 'pass',
    engineering_relevance: 'pass',
    ...overrides,
  },
  issues: agrees ? [] : ['Recomputed answer differs from key.'],
  suggested_fix: null,
  confidence,
});

beforeAll(async () => {
  pool = await resetDatabase();
});
beforeEach(async () => {
  t = buildTestApp(pool);
  const email = `ai${Math.random().toString(36).slice(2)}@example.com`;
  token = (await registerUser(t.app, email)).accessToken;
});
afterAll(async () => {
  await pool.end();
});

describe('Groq question generation + Gemini verification', () => {
  it('generates, verifies, flags disagreements and records validation logs', async () => {
    t.groq.enqueue(() => groqJson({ questions: [goodItem, wrongKeyItem, conceptualItem] }));
    t.gemini.enqueue(
      () => geminiJson(review('B', true)), // good item → verified
      // wrong-key item is flagged by the deterministic check, Gemini also disagrees
      () => geminiJson(review('B', false)),
      () => geminiJson(review('A', true, { clarity: 'fail' }, 0.8)), // conceptual: agrees but clarity concern → needs_review
    );
    const res = await request(t.app).post('/api/ai/generate').set(auth()).send({ subject: 'SAD', difficulty: 'board', count: 3 });
    expect(res.status).toBe(201);
    expect(res.body.summary).toMatchObject({ generated: 3, verified: 1, flagged: 1, needsReview: 1, provider: 'groq', fallbackUsed: false });
    const byStem = Object.fromEntries(res.body.questions.map((q: any) => [q.stem, q]));
    expect(byStem[goodItem.stem].validation).toMatchObject({ status: 'verified', deterministic: 'pass', gemini: 'agree' });
    expect(byStem[wrongKeyItem.stem].validation.status).toBe('flagged');
    expect(byStem[wrongKeyItem.stem].validation.notes).toMatch(/Deterministic check failed/);
    expect(byStem[conceptualItem.stem].validation.status).toBe('needs_review');
    expect(res.body.questions.every((q: any) => q.label === 'ORIGINAL AI-GENERATED PRACTICE QUESTION' && q.origin === 'groq')).toBe(true);

    // prompts: generation went to Groq with JSON mode; verification went to Gemini; keys only in headers
    expect(t.groq.calls[0].url).toBe('https://api.groq.com/openai/v1/chat/completions');
    expect(t.groq.calls[0].body.response_format).toEqual({ type: 'json_object' });
    expect(t.groq.calls[0].headers.Authorization).toBe('Bearer gsk_testkey_abcdefghijklmnop');
    expect(t.gemini.calls[0].url).toMatch(/generativelanguage\.googleapis\.com\/v1beta\/models\/.+:generateContent$/);
    expect(t.gemini.calls[0].headers['x-goog-api-key']).toBeTruthy();
    expect(t.gemini.calls[0].body.generationConfig.responseMimeType).toBe('application/json');

    const logs = await pool.query('select validator, status from question_validation_logs where question_id = $1 order by id', [byStem[wrongKeyItem.stem].id]);
    expect(logs.rows.map((r) => r.validator)).toEqual(['deterministic', 'gemini']);
    expect(logs.rows[0].status).toBe('fail');
    const batch = await pool.query('select status, generated_count, flagged_count from ai_generated_batches where id = $1', [res.body.summary.batchId]);
    expect(batch.rows[0]).toMatchObject({ status: 'completed', generated_count: 3, flagged_count: 1 });
    const usage = await request(t.app).get('/api/ai/usage').set(auth());
    expect(usage.body.items.some((r: any) => r.provider === 'groq' && r.task === 'question_generation')).toBe(true);

    // flagged question requires another verification or human review
    const flaggedId = byStem[wrongKeyItem.stem].id;
    t.gemini.enqueue(() => geminiJson(review('B', false)));
    const again = await request(t.app).post(`/api/ai/verify/${flaggedId}`).set(auth());
    expect(again.body.validation.status).toBe('flagged');
    const human = await request(t.app).post(`/api/questions/${flaggedId}/review`).set(auth()).send({ decision: 'rejected', note: 'Key is wrong; correct answer is 250 kN·m' });
    expect(human.body.validation.status).toBe('rejected');
  });

  it('prevents duplicates and repairs invalid JSON with one corrective retry', async () => {
    t.groq.enqueue(
      () => groqJson('Here you go: {"questions": [{"topic": "SAD-TOS"}]}'), // invalid schema
      () => groqJson({ questions: [goodItem] }),
    );
    t.gemini.fallbackHandler = () => geminiJson(review('B', true));
    const first = await request(t.app).post('/api/ai/generate').set(auth()).send({ subject: 'SAD', count: 1 });
    expect(first.body.summary.generated).toBe(1);
    expect(t.groq.calls[1].body.messages.at(-1).content).toMatch(/did not match the required JSON schema/);
    t.groq.enqueue(() => groqJson({ questions: [goodItem] }), () => groqJson({ questions: [goodItem] }), () => groqJson({ questions: [goodItem] }));
    const dup = await request(t.app).post('/api/ai/generate').set(auth()).send({ subject: 'SAD', count: 1 });
    expect(dup.body.summary.generated).toBe(0);
    expect(dup.body.summary.duplicates).toBeGreaterThan(0);
  });

  it('keeps verification pending when Gemini is unavailable (no Groq fallback for independence)', async () => {
    t.groq.enqueue(() => groqJson({ questions: [{ ...goodItem, stem: goodItem.stem.replace('8 m', '9 m'), verification: { expression: '12*9^2/8', expected_value: 121.5 }, choices: goodItem.choices.map((c) => (c.label === 'B' ? { ...c, text: '121.5 kN·m' } : c)) }] }));
    t.gemini.fallbackHandler = () => httpError(503, 'overloaded');
    const res = await request(t.app).post('/api/ai/generate').set(auth()).send({ subject: 'SAD', count: 1 });
    expect(res.body.summary.generated).toBe(1);
    expect(res.body.questions[0].validation).toMatchObject({ status: 'pending', deterministic: 'pass', gemini: 'unavailable' });
    expect(t.groq.calls).toHaveLength(1); // Groq was NOT used to verify its own question
  });
});

describe('AI explanations, fallback and tutor', () => {
  const q = buildSeedBank().find((x) => x.templateId === 'sad.ss-udl-mmax')!;
  const wrong = q.choices.find((c) => !c.isCorrect)!;
  const explanation = {
    verdict: 'correct', // model claims correct — server must override with the real verdict
    headline: 'Not quite — the beam is simply supported.',
    selected_answer_analysis: 'You used the cantilever formula.',
    why_correct: 'For simple supports Mmax = wL²/8.',
    likely_mistake: { category: 'wrong_formula', description: 'Cantilever vs simple span.' },
    formula: 'M_{max} = \\frac{wL^2}{8}',
    formula_explanation: 'Area of shear diagram to midspan.',
    solution_steps: ['Compute W = wL', 'Mmax = wL²/8'],
    engineering_principle: 'Moment is maximum where shear is zero.',
    learning_tip: 'Always identify supports first.',
    similar_question: { stem: 'A 5 m simple beam carries 8 kN/m. Find Mmax.', choices: ['25 kN·m', '100 kN·m', '16.7 kN·m', '50 kN·m'], correct_index: 0, brief_solution: '8(25)/8 = 25' },
  };

  it('explains an incorrect answer with Groq and corrects a contradictory verdict', async () => {
    t.groq.enqueue(() => groqJson(explanation));
    const res = await request(t.app).post('/api/ai/explain').set(auth()).send({ questionId: q.id, selected: wrong.label, language: 'fil' });
    expect(res.status).toBe(200);
    expect(res.body.provider).toBe('groq');
    expect(res.body.explanation.verdict).toBe('incorrect');
    expect(res.body.explanation.likely_mistake.category).toBe('wrong_formula');
    expect(t.groq.calls[0].body.messages[0].content).toMatch(/Filipino/);
  });

  it('falls back to Gemini when Groq is unavailable', async () => {
    t.groq.fallbackHandler = () => httpError(503, 'groq down');
    t.gemini.enqueue(() => geminiJson({ ...explanation, verdict: 'correct' }));
    const res = await request(t.app).post('/api/ai/explain').set(auth()).send({ questionId: q.id, selected: q.correct });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ provider: 'gemini', fallbackUsed: true });
    expect(res.body.explanation.likely_mistake).toBeNull();
    const logs = await pool.query("select provider, success, fallback_used from ai_usage_logs where task = 'explanation' order by id desc limit 3");
    expect(logs.rows.some((r) => r.provider === 'groq' && !r.success)).toBe(true);
    expect(logs.rows.some((r) => r.provider === 'gemini' && r.success && r.fallback_used)).toBe(true);
  });

  it('runs a tutor conversation with history and optional Gemini verification', async () => {
    t.groq.enqueue(() => groqJson('## Moment distribution\nStart with fixed-end moments $FEM = \\frac{wL^2}{12}$ …'));
    const first = await request(t.app).post('/api/tutor/messages').set(auth()).send({ message: 'Teach me the moment distribution method' });
    expect(first.status).toBe(200);
    const convId = first.body.conversation.id;
    expect(first.body.conversation.title).toMatch(/moment distribution/i);
    t.groq.enqueue(() => groqJson('Mmax = 10(6)²/8 = 45 kN·m'));
    t.gemini.enqueue(() => geminiJson({ verdict: 'consistent', issues: [], corrected_results: null, confidence: 0.95 }));
    const second = await request(t.app).post('/api/tutor/messages').set(auth()).send({ conversationId: convId, message: 'Check my solution: w=10, L=6, M=45', verifyWithGemini: true });
    expect(second.body.assistantMessage.verification.verdict).toBe('consistent');
    // the second Groq call contained the conversation history
    const sent = t.groq.calls[1].body.messages.map((m: any) => m.content).join('\n');
    expect(sent).toMatch(/Teach me the moment distribution method/);
    const conv = await request(t.app).get(`/api/tutor/conversations/${convId}`).set(auth());
    expect(conv.body.messages.map((m: any) => m.role)).toEqual(['user', 'assistant', 'user', 'assistant']);
    const list = await request(t.app).get('/api/tutor/conversations').set(auth());
    expect(list.body.items[0].messageCount).toBe(4);
    await request(t.app).delete(`/api/tutor/conversations/${convId}`).set(auth()).expect(204);
  });

  it('returns 503 with setup guidance when AI keys are missing, and never leaks keys in errors', async () => {
    const noKeys = buildTestApp(pool, { GROQ_API_KEY: '', GEMINI_API_KEY: '' });
    const tok = (await registerUser(noKeys.app, `nokeys${Date.now()}@example.com`)).accessToken;
    const res = await request(noKeys.app).post('/api/tutor/messages').set({ Authorization: `Bearer ${tok}` }).send({ message: 'hi' });
    expect(res.status).toBe(503);
    expect(res.body.error.code).toBe('ai_not_configured');
    t.groq.fallbackHandler = () => httpError(401, 'Invalid API Key gsk_testkey_abcdefghijklmnop');
    t.gemini.fallbackHandler = () => httpError(403, 'API key not valid AIzaTestKey_abcdefghijklmnop');
    const bad = await request(t.app).post('/api/tutor/messages').set(auth()).send({ message: 'hello' });
    expect(bad.status).toBe(502);
    expect(JSON.stringify(bad.body)).not.toMatch(/gsk_|AIza/);
  });

  it('rate-limits AI endpoints per user', async () => {
    const limited = buildTestApp(pool, { RATE_LIMIT_AI_PER_MINUTE: '2' });
    const tok = (await registerUser(limited.app, `rl${Date.now()}@example.com`)).accessToken;
    limited.groq.fallbackHandler = () => groqJson('ok');
    const send = () => request(limited.app).post('/api/tutor/messages').set({ Authorization: `Bearer ${tok}` }).send({ message: 'hi' });
    expect((await send()).status).toBe(200);
    expect((await send()).status).toBe(200);
    const third = await send();
    expect(third.status).toBe(429);
    expect(third.body.error.code).toBe('rate_limited');
  });

  it('uses the Gemini OpenAI-compatible endpoint with the key as a Bearer token', async () => {
    const compat = buildTestApp(pool, { GEMINI_API_STYLE: 'openai' });
    const tok = (await registerUser(compat.app, `compat${Date.now()}@example.com`)).accessToken;
    compat.groq.enqueue(() => groqJson({ questions: [{ ...goodItem, stem: goodItem.stem.replace('8 m', '7 m'), verification: { expression: '12*7^2/8', expected_value: 73.5 }, choices: goodItem.choices.map((c) => (c.label === 'B' ? { ...c, text: '73.5 kN·m' } : c)) }] }));
    compat.gemini.enqueue(() => geminiOpenAiJson(review('B', true)));
    const res = await request(compat.app).post('/api/ai/generate').set({ Authorization: `Bearer ${tok}` }).send({ subject: 'SAD', count: 1 });
    expect(res.body.questions[0].validation.status).toBe('verified');
    expect(compat.gemini.calls[0].url).toBe('https://generativelanguage.googleapis.com/v1beta/openai/chat/completions');
    expect(compat.gemini.calls[0].headers.Authorization).toBe('Bearer AIzaTestKey_abcdefghijklmnop');
    expect(compat.gemini.calls[0].body.response_format).toEqual({ type: 'json_object' });
  });

  it('creates similar template questions deterministically without AI', async () => {
    const res = await request(t.app).post('/api/ai/similar').set(auth()).send({ questionId: q.id, count: 2 });
    expect(res.status).toBe(200);
    expect(res.body.source).toBe('template');
    expect(res.body.questions).toHaveLength(2);
    expect(res.body.questions.every((x: any) => x.templateId === q.templateId && x.id !== q.id)).toBe(true);
    expect(t.groq.calls).toHaveLength(0);
  });
});
