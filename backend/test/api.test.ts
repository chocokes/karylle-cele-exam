import { randomUUID } from 'node:crypto';
import { buildSeedBank, createExamPlan, generateTemplateQuestions, recordIdFor, type ExamAnswerRecord } from '@karylle/shared';
import type pg from 'pg';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildTestApp, registerUser, resetDatabase, type TestApp } from './helpers';

let pool: pg.Pool;
let t: TestApp;

beforeAll(async () => {
  pool = await resetDatabase();
  t = buildTestApp(pool);
});
afterAll(async () => {
  await pool.end();
});

const auth = (token: string) => ({ Authorization: `Bearer ${token}` });

describe('auth', () => {
  it('registers the first user as owner, logs in, rotates refresh tokens and logs out', async () => {
    const reg = await registerUser(t.app, 'karylle@example.com', 'password123', 'Karylle');
    expect(reg.accessToken).toBeTruthy();
    const me = await request(t.app).get('/api/auth/me').set(auth(reg.accessToken));
    expect(me.status).toBe(200);
    expect(me.body.user).toMatchObject({ email: 'karylle@example.com', displayName: 'Karylle', isOwner: true });

    const bad = await request(t.app).post('/api/auth/login').send({ email: 'karylle@example.com', password: 'wrong-password' });
    expect(bad.status).toBe(401);
    const login = await request(t.app).post('/api/auth/login').send({ email: 'KARYLLE@example.com', password: 'password123' });
    expect(login.status).toBe(200);

    const r1 = await request(t.app).post('/api/auth/refresh').send({ refreshToken: login.body.refreshToken });
    expect(r1.status).toBe(200);
    // the old refresh token is revoked after rotation
    const reuse = await request(t.app).post('/api/auth/refresh').send({ refreshToken: login.body.refreshToken });
    expect(reuse.status).toBe(401);
    await request(t.app).post('/api/auth/logout').send({ refreshToken: r1.body.refreshToken }).expect(204);
    expect((await request(t.app).post('/api/auth/refresh').send({ refreshToken: r1.body.refreshToken })).status).toBe(401);
  });

  it('rejects duplicate emails, weak input and bad tokens', async () => {
    expect((await request(t.app).post('/api/auth/register').send({ email: 'karylle@example.com', password: 'password123', displayName: 'X' })).status).toBe(409);
    expect((await request(t.app).post('/api/auth/register').send({ email: 'not-an-email', password: 'short', displayName: '' })).status).toBe(400);
    expect((await request(t.app).get('/api/auth/me').set(auth('garbage.token.value'))).status).toBe(401);
    expect((await request(t.app).get('/api/questions')).status).toBe(401);
  });

  it('enforces single-owner mode when OWNER_EMAIL is set', async () => {
    const owned = buildTestApp(pool, { OWNER_EMAIL: 'karylle@example.com' });
    const res = await request(owned.app).post('/api/auth/register').send({ email: 'intruder@example.com', password: 'password123', displayName: 'X' });
    expect(res.status).toBe(403);
    const ok = await request(owned.app).post('/api/auth/login').send({ email: 'karylle@example.com', password: 'password123' });
    expect(ok.status).toBe(200);
  });
});

describe('question bank', () => {
  it('lists, filters, fetches and downloads questions', async () => {
    const { accessToken } = await registerUser(t.app, 'bank@example.com');
    const list = await request(t.app).get('/api/questions?subject=SAD&limit=5').set(auth(accessToken));
    expect(list.status).toBe(200);
    expect(list.body.items).toHaveLength(5);
    expect(list.body.items.every((q: any) => q.subject === 'SAD' && q.label === 'ORIGINAL AI-GENERATED PRACTICE QUESTION')).toBe(true);
    const one = await request(t.app).get(`/api/questions/${list.body.items[0].id}`).set(auth(accessToken));
    expect(one.body.choices).toHaveLength(4);
    const dl = await request(t.app).get('/api/questions/download?subject=HGE').set(auth(accessToken));
    expect(dl.body.total).toBe(buildSeedBank().filter((q) => q.subject === 'HGE').length);
    expect((await request(t.app).get('/api/questions/not-a-uuid').set(auth(accessToken))).status).toBe(400);
  });
});

describe('sync across devices', () => {
  it('pushes an exam from a phone, scores it on the server, and pulls it on a desktop', async () => {
    const { accessToken, user } = await registerUser(t.app, 'sync@example.com');
    const bank = buildSeedBank().filter((q) => q.subject === 'SAD').slice(0, 5);
    // include an offline-generated template question the server has never seen
    const offline = generateTemplateQuestions({ subject: 'SAD', topics: ['SAD-TOS'] }, 1, 777_001, new Date().toISOString())[0];
    const questions = [...bank, offline];
    const now = Date.now();
    const at = (s: number) => new Date(now + s * 1000).toISOString();
    const { exam, sessions } = createExamPlan({ kind: 'subject', subjects: ['SAD'], questionsPerSession: 6, source: 'bank', nowIso: at(0) }, { SAD: questions.map((q) => q.id) });
    const session = { ...sessions[0], status: 'in_progress' as const, startedAt: at(0), endsAt: at(6 * 3600), updatedAt: at(1) };
    const answers: ExamAnswerRecord[] = questions.map((q, i) => ({
      id: recordIdFor('answer', session.id, q.id),
      sessionId: session.id,
      questionId: q.id,
      selected: i < 4 ? q.correct : i === 4 ? (q.correct === 'A' ? 'B' : 'A') : null,
      marked: i === 2,
      timeSpentSeconds: 30 + i,
      updatedAt: at(10 + i),
    }));
    const submitted = { ...session, status: 'submitted' as const, submittedAt: at(100), updatedAt: at(100) };
    const mut = (entity: string, data: any, updatedAt = data.updatedAt) => ({ mutationId: randomUUID(), entity, recordId: data.id, op: 'upsert', data, updatedAt, deviceId: 'android-phone-1' });
    const mutations = [mut('exam', exam), mut('exam_session', submitted), ...answers.map((a) => mut('exam_answer', a))];
    const push = await request(t.app)
      .post('/api/sync/push')
      .set(auth(accessToken))
      .send({ deviceId: 'android-phone-1', platform: 'android', mutations, templateRefs: [{ templateId: offline.templateId, seed: offline.templateSeed }] });
    expect(push.status).toBe(200);
    expect(push.body.results.map((r: any) => r.status)).toEqual(mutations.map(() => 'applied'));

    // idempotent: replaying the same mutations changes nothing
    const replay = await request(t.app).post('/api/sync/push').set(auth(accessToken)).send({ deviceId: 'android-phone-1', mutations });
    expect(replay.body.results.every((r: any) => r.status === 'duplicate')).toBe(true);

    // server-authoritative scoring
    const res = await pool.query('select * from examination_results where session_id = $1', [session.id]);
    expect(res.rows[0]).toMatchObject({ total: 6, correct: 4, incorrect: 1, unanswered: 1 });
    expect(Number(res.rows[0].score_percent)).toBeCloseTo(66.7, 1);
    const examRow = await pool.query('select status, result from examinations where id = $1', [exam.id]);
    expect(examRow.rows[0].status).toBe('completed');
    expect(examRow.rows[0].result.weightedScore).toBeNull(); // only one subject → no weighted score

    // a stale write from another device can't revert the submitted session
    const stale = await request(t.app)
      .post('/api/sync/push')
      .set(auth(accessToken))
      .send({ deviceId: 'ipad-1', mutations: [mut('exam_session', { ...session, updatedAt: at(500) })] });
    expect(stale.body.results[0].status).toBe('stale');
    expect(stale.body.results[0].serverRecord.data.status).toBe('submitted');
    // answers changed after submission are rejected as stale
    const late = await request(t.app)
      .post('/api/sync/push')
      .set(auth(accessToken))
      .send({ deviceId: 'ipad-1', mutations: [mut('exam_answer', { ...answers[5], selected: 'A', updatedAt: at(900) })] });
    expect(late.body.results[0].status).toBe('stale');

    // desktop pulls everything with cursor paging
    const all: any[] = [];
    let cursor = 0;
    for (let i = 0; i < 50; i++) {
      const page = await request(t.app).get(`/api/sync/pull?cursor=${cursor}&limit=100`).set(auth(accessToken));
      all.push(...page.body.changes);
      cursor = page.body.cursor;
      if (!page.body.hasMore) break;
    }
    const pulledSession = all.find((c) => c.entity === 'exam_session' && c.recordId === session.id);
    expect(pulledSession.data.status).toBe('submitted');
    expect(pulledSession.data.questionIds).toEqual(questions.map((q) => q.id));
    expect(pulledSession.data.result.correct).toBe(4);
    expect(all.filter((c) => c.entity === 'exam_answer')).toHaveLength(6);
    expect(all.some((c) => c.entity === 'question' && c.recordId === offline.id)).toBe(true);
    expect(all.some((c) => c.entity === 'study_progress' && c.data.topic === bank[0].topic)).toBe(true);
    expect(all.some((c) => c.entity === 'profile' && c.recordId === user.id)).toBe(true);
    const nothingNew = await request(t.app).get(`/api/sync/pull?cursor=${cursor}`).set(auth(accessToken));
    expect(nothingNew.body.changes).toHaveLength(0);

    const status = await request(t.app).get('/api/sync/status').set(auth(accessToken));
    expect(status.body.devices.map((d: any) => d.deviceId).sort()).toEqual(['android-phone-1', 'ipad-1']);

    // PDF reports
    const pdf = await request(t.app).get(`/api/reports/exams/${exam.id}/summary.pdf`).set(auth(accessToken)).buffer(true).parse((r, cb) => {
      const chunks: Buffer[] = [];
      r.on('data', (c: Buffer) => chunks.push(c));
      r.on('end', () => cb(null, Buffer.concat(chunks)));
    });
    expect(pdf.status).toBe(200);
    expect(pdf.headers['content-type']).toBe('application/pdf');
    expect((pdf.body as Buffer).subarray(0, 5).toString()).toBe('%PDF-');
    const review = await request(t.app).get(`/api/reports/exams/${exam.id}/answers.pdf`).set(auth(accessToken));
    expect(review.status).toBe(200);

    // another user cannot read this exam's report or overwrite its records
    const other = await registerUser(t.app, 'other@example.com');
    expect((await request(t.app).get(`/api/reports/exams/${exam.id}/summary.pdf`).set(auth(other.accessToken))).status).toBe(404);
    const hijack = await request(t.app)
      .post('/api/sync/push')
      .set(auth(other.accessToken))
      .send({ deviceId: 'evil-device', mutations: [mut('exam', { ...exam, title: 'hijacked', updatedAt: at(5000) })] });
    expect(hijack.body.results[0].status).toBe('rejected');
  });

  it('handles bookmarks with last-writer-wins and soft deletes', async () => {
    const { accessToken, user } = await registerUser(t.app, 'bookmarks@example.com');
    const q = buildSeedBank()[0];
    const id = recordIdFor('bookmark', user.id, q.id);
    const t0 = new Date(Date.now() - 60_000).toISOString();
    const t1 = new Date().toISOString();
    const push = (op: string, updatedAt: string, device: string) =>
      request(t.app)
        .post('/api/sync/push')
        .set(auth(accessToken))
        .send({ deviceId: device, mutations: [{ mutationId: randomUUID(), entity: 'bookmark', recordId: id, op, data: op === 'upsert' ? { id, questionId: q.id, note: null, createdAt: t0, updatedAt } : undefined, updatedAt, deviceId: device }] });
    expect((await push('upsert', t0, 'phone')).body.results[0].status).toBe('applied');
    expect((await push('delete', t1, 'desktop')).body.results[0].status).toBe('applied');
    // an older offline upsert must not resurrect the newer delete
    expect((await push('upsert', new Date(Date.now() - 30_000).toISOString(), 'tablet')).body.results[0].status).toBe('stale');
    const row = await pool.query('select deleted from bookmarked_questions where id = $1', [id]);
    expect(row.rows[0].deleted).toBe(true);
  });
});

describe('platform', () => {
  it('reports health without leaking secrets and serves the blueprint', async () => {
    const h = await request(t.app).get('/api/health');
    expect(h.status).toBe(200);
    expect(JSON.stringify(h.body)).not.toMatch(/gsk_|AIza/);
    expect(h.body.ai).toEqual({ groq: true, gemini: true });
    const b = await request(t.app).get('/api/blueprint');
    expect(b.body.official.subjects.map((s: any) => [s.code, s.durationMinutes, s.weightPercent])).toEqual([
      ['SAD', 360, 35],
      ['AMSTC', 300, 35],
      ['HGE', 240, 30],
    ]);
    expect(b.headers['x-request-id']).toBeTruthy();
    expect(b.headers['x-powered-by']).toBeUndefined();
  });
});
