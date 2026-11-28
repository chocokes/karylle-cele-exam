import {
  SYNC_ENTITIES,
  SYNC_RECORD_SCHEMAS,
  decideMerge,
  getTemplate,
  instantiateTemplate,
  type SyncChange,
  type SyncEntity,
  type SyncMutation,
  type SyncPullResponse,
  type SyncPushResult,
} from '@karylle/shared';
import type pg from 'pg';
import type { Db } from '../db/pool';
import { withTransaction } from '../db/pool';
import { questionsSince, upsertQuestion } from '../db/question-repo';
import { recomputeSessionResult, recomputeStudyProgress } from './progress.service';

type Row = Record<string, any>;
const iso = (v: any) => (v == null ? null : new Date(v).toISOString());

interface EntityDef {
  table: string;
  /** Primary key column. */
  pk: string;
  columns: (rec: any, userId: string) => Row;
  fromRow: (row: Row, client: pg.PoolClient | Db) => Promise<any> | any;
}

const ENTITIES: Record<SyncEntity, EntityDef> = {
  exam: {
    table: 'examinations',
    pk: 'id',
    columns: (r, userId) => ({
      id: r.id,
      user_id: userId,
      kind: r.kind,
      title: r.title,
      subjects: r.subjects,
      questions_per_session: r.questionsPerSession,
      source: r.source,
      status: r.status,
      result: r.result ? JSON.stringify(r.result) : null,
      created_at: r.createdAt,
      updated_at: r.updatedAt,
      completed_at: r.completedAt ?? null,
    }),
    fromRow: (r) => ({
      id: r.id,
      kind: r.kind,
      title: r.title,
      subjects: r.subjects,
      questionsPerSession: r.questions_per_session,
      source: r.source,
      status: r.status,
      result: r.result,
      createdAt: iso(r.created_at),
      updatedAt: iso(r.updated_at),
      completedAt: iso(r.completed_at),
    }),
  },
  exam_session: {
    table: 'examination_sessions',
    pk: 'id',
    columns: (r, userId) => ({
      id: r.id,
      examination_id: r.examId,
      user_id: userId,
      subject_code: r.subject,
      position: r.position,
      duration_seconds: r.durationSeconds,
      status: r.status,
      started_at: r.startedAt ?? null,
      ends_at: r.endsAt ?? null,
      submitted_at: r.submittedAt ?? null,
      current_index: r.currentIndex ?? 0,
      created_at: r.createdAt,
      updated_at: r.updatedAt,
    }),
    fromRow: async (r, db) => {
      const qs = await db.query('select question_id from examination_questions where session_id = $1 order by position', [r.id]);
      const res = await db.query('select * from examination_results where session_id = $1', [r.id]);
      const x = res.rows[0];
      return {
        id: r.id,
        examId: r.examination_id,
        subject: r.subject_code,
        position: r.position,
        durationSeconds: r.duration_seconds,
        status: r.status,
        questionIds: qs.rows.map((q) => q.question_id),
        startedAt: iso(r.started_at),
        endsAt: iso(r.ends_at),
        submittedAt: iso(r.submitted_at),
        currentIndex: r.current_index,
        result: x
          ? { total: x.total, correct: x.correct, incorrect: x.incorrect, unanswered: x.unanswered, scorePercent: x.score_percent, averageTimeSeconds: x.average_time_seconds, topicBreakdown: x.topic_breakdown }
          : null,
        createdAt: iso(r.created_at),
        updatedAt: iso(r.updated_at),
      };
    },
  },
  exam_answer: {
    table: 'student_answers',
    pk: 'id',
    columns: (r, userId) => ({
      id: r.id,
      user_id: userId,
      session_id: r.sessionId,
      question_id: r.questionId,
      selected_choice: r.selected ?? null,
      marked_for_review: !!r.marked,
      time_spent_seconds: r.timeSpentSeconds ?? 0,
      updated_at: r.updatedAt,
    }),
    fromRow: (r) => ({
      id: r.id,
      sessionId: r.session_id,
      questionId: r.question_id,
      selected: r.selected_choice,
      marked: r.marked_for_review,
      timeSpentSeconds: Number(r.time_spent_seconds),
      updatedAt: iso(r.updated_at),
    }),
  },
  practice_attempt: {
    table: 'practice_attempts',
    pk: 'id',
    columns: (r, userId) => ({
      id: r.id,
      user_id: userId,
      subject_code: r.subject ?? null,
      difficulty: r.difficulty ?? null,
      question_types: r.types ?? [],
      topic_codes: r.topics ?? [],
      mode: r.mode,
      question_ids: r.questionIds,
      answers: JSON.stringify(r.answers ?? []),
      status: r.status,
      started_at: r.startedAt,
      completed_at: r.completedAt ?? null,
      updated_at: r.updatedAt,
    }),
    fromRow: (r) => ({
      id: r.id,
      subject: r.subject_code,
      difficulty: r.difficulty,
      types: r.question_types,
      topics: r.topic_codes,
      mode: r.mode,
      questionIds: r.question_ids,
      answers: r.answers,
      status: r.status,
      startedAt: iso(r.started_at),
      completedAt: iso(r.completed_at),
      updatedAt: iso(r.updated_at),
    }),
  },
  bookmark: {
    table: 'bookmarked_questions',
    pk: 'id',
    columns: (r, userId) => ({ id: r.id, user_id: userId, question_id: r.questionId, note: r.note ?? null, created_at: r.createdAt, updated_at: r.updatedAt }),
    fromRow: (r) => ({ id: r.id, questionId: r.question_id, note: r.note, createdAt: iso(r.created_at), updatedAt: iso(r.updated_at) }),
  },
  mistake: {
    table: 'incorrect_questions',
    pk: 'id',
    columns: (r, userId) => ({
      id: r.id,
      user_id: userId,
      question_id: r.questionId,
      subject_code: r.subject,
      topic_code: r.topic,
      last_selected: r.lastSelected ?? null,
      mistake_category: r.category,
      occurrences: r.occurrences,
      correct_streak: r.correctStreak,
      mastered: r.mastered,
      last_seen_at: r.lastSeenAt,
      mastered_at: r.masteredAt ?? null,
      updated_at: r.updatedAt,
    }),
    fromRow: (r) => ({
      id: r.id,
      questionId: r.question_id,
      subject: r.subject_code,
      topic: r.topic_code,
      lastSelected: r.last_selected,
      category: r.mistake_category,
      occurrences: r.occurrences,
      correctStreak: r.correct_streak,
      mastered: r.mastered,
      lastSeenAt: iso(r.last_seen_at),
      masteredAt: iso(r.mastered_at),
      updatedAt: iso(r.updated_at),
    }),
  },
  formula_favorite: {
    table: 'formula_favorites',
    pk: 'id',
    columns: (r, userId) => ({ id: r.id, user_id: userId, formula_id: r.formulaId, updated_at: r.updatedAt }),
    fromRow: (r) => ({ id: r.id, formulaId: r.formula_id, updatedAt: iso(r.updated_at) }),
  },
  profile: {
    table: 'user_profiles',
    pk: 'user_id',
    columns: (r, userId) => ({
      user_id: userId,
      display_name: r.displayName,
      school: r.school ?? null,
      target_exam: r.targetExam ?? null,
      language: r.language,
      theme: r.theme,
      daily_goal: r.dailyGoal,
      default_questions_per_session: r.defaultQuestionsPerSession,
      shuffle_choices: r.shuffleChoices,
      updated_at: r.updatedAt,
    }),
    fromRow: (r) => ({
      id: r.user_id,
      displayName: r.display_name,
      school: r.school,
      targetExam: r.target_exam,
      language: r.language,
      theme: r.theme,
      dailyGoal: r.daily_goal,
      defaultQuestionsPerSession: r.default_questions_per_session,
      shuffleChoices: r.shuffle_choices,
      updatedAt: iso(r.updated_at),
    }),
  },
};

/** Entities are applied in dependency order so foreign keys resolve within a single push. */
const APPLY_ORDER: SyncEntity[] = ['profile', 'exam', 'exam_session', 'exam_answer', 'practice_attempt', 'bookmark', 'mistake', 'formula_favorite'];
const ANSWER_GRACE_MS = 5000;

export interface PushInput {
  mutations: SyncMutation[];
  templateRefs?: { templateId: string; seed: number }[];
  deviceId: string;
  platform?: string;
}

export class SyncService {
  constructor(private db: Db) {}

  /** Registers deterministic template questions created offline on a device (regenerated server-side, never trusted from the client). */
  async importTemplateQuestions(refs: { templateId: string; seed: number }[]): Promise<{ imported: number; unknown: string[] }> {
    const unknown: string[] = [];
    let imported = 0;
    await withTransaction(this.db, async (client) => {
      for (const ref of refs.slice(0, 500)) {
        const t = getTemplate(ref.templateId);
        if (!t || !Number.isInteger(ref.seed)) {
          unknown.push(ref.templateId);
          continue;
        }
        const q = instantiateTemplate(t, ref.seed);
        const exists = await client.query('select 1 from questions where id = $1', [q.id]);
        if (exists.rowCount) continue;
        const r = await upsertQuestion(client, { ...q, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() }, { ownerId: null });
        if (r === 'inserted') imported++;
      }
    });
    return { imported, unknown };
  }

  async push(userId: string, input: PushInput): Promise<{ results: SyncPushResult[]; serverTime: string }> {
    if (input.templateRefs?.length) await this.importTemplateQuestions(input.templateRefs);
    const results = new Map<string, SyncPushResult>();
    const sorted = input.mutations
      .map((m, i) => ({ m, i }))
      .sort((a, b) => APPLY_ORDER.indexOf(a.m.entity) - APPLY_ORDER.indexOf(b.m.entity) || a.i - b.i)
      .map((x) => x.m);
    const touchedSessions = new Set<string>();
    let progressDirty = false;

    for (const m of sorted) {
      try {
        const r = await withTransaction(this.db, (client) => this.applyOne(client, userId, m, touchedSessions));
        results.set(m.mutationId, r);
        if (r.status === 'applied' && (m.entity === 'exam_answer' || m.entity === 'practice_attempt' || m.entity === 'exam_session')) progressDirty = true;
      } catch (err) {
        results.set(m.mutationId, { mutationId: m.mutationId, status: 'rejected', error: (err as Error).message.slice(0, 300) });
      }
    }
    for (const sessionId of touchedSessions) {
      await recomputeSessionResult(this.db, userId, sessionId);
      progressDirty = true;
    }
    if (progressDirty) await recomputeStudyProgress(this.db, userId);
    await this.db.query(
      `insert into user_devices (user_id, device_id, platform, last_sync_at) values ($1,$2,$3, now())
       on conflict (user_id, device_id) do update set last_sync_at = now(), platform = coalesce(excluded.platform, user_devices.platform)`,
      [userId, input.deviceId.slice(0, 80), input.platform ?? null],
    );
    return { results: input.mutations.map((m) => results.get(m.mutationId)!), serverTime: new Date().toISOString() };
  }

  private async applyOne(client: pg.PoolClient, userId: string, m: SyncMutation, touchedSessions: Set<string>): Promise<SyncPushResult> {
    const seen = await client.query('select status from sync_mutations where mutation_id = $1', [m.mutationId]);
    if (seen.rowCount) return { mutationId: m.mutationId, status: 'duplicate' };
    const def = ENTITIES[m.entity];
    const record = m.op === 'delete' ? null : SYNC_RECORD_SCHEMAS[m.entity].parse(m.data);
    if (record && record.id !== m.recordId) throw new Error('recordId does not match data.id');
    if (m.entity === 'profile' && m.recordId !== userId) throw new Error('profile id must equal the user id');

    const pkValue = m.entity === 'profile' ? userId : m.recordId;
    const existing = await client.query(`select * from ${def.table} where ${def.pk} = $1 for update`, [pkValue]);
    const ex = existing.rows[0];
    if (ex && ex.user_id !== userId) throw new Error('record belongs to another user');
    const existingData = ex ? await def.fromRow(ex, client) : null;
    const decision = decideMerge(
      m.entity,
      ex ? { data: existingData, updatedAt: iso(ex.updated_at)!, deleted: ex.deleted } : null,
      { data: record, updatedAt: m.updatedAt, deleted: m.op === 'delete' },
    );
    let status: SyncPushResult['status'] = decision === 'apply' ? 'applied' : decision;

    if (status === 'applied' && record && m.entity === 'exam_answer') {
      const a = record as any;
      const s = await client.query('select user_id, status, submitted_at from examination_sessions where id = $1', [a.sessionId]);
      if (!s.rowCount || s.rows[0].user_id !== userId) throw new Error('session not found for answer');
      const submittedAt = s.rows[0].submitted_at ? Date.parse(s.rows[0].submitted_at) : null;
      if (submittedAt && Date.parse(a.updatedAt) > submittedAt + ANSWER_GRACE_MS) {
        status = 'stale'; // answer changed after the session was submitted (e.g. from another device)
      }
    }
    if (status === 'applied' && record && m.entity === 'exam_session') {
      const s = record as any;
      const e = await client.query('select user_id from examinations where id = $1', [s.examId]);
      if (!e.rowCount || e.rows[0].user_id !== userId) throw new Error('examination not found for session');
    }

    if (status === 'applied') {
      if (m.op === 'delete') {
        await client.query(`update ${def.table} set deleted = true, updated_at = $2 where ${def.pk} = $1`, [pkValue, m.updatedAt]);
      } else {
        const cols = def.columns(record, userId);
        const names = Object.keys(cols);
        const values = Object.values(cols);
        const updates = names.filter((c) => c !== def.pk && c !== 'user_id').map((c) => `${c} = excluded.${c}`);
        await client.query(
          `insert into ${def.table} (${names.join(', ')}, deleted) values (${names.map((_, i) => `$${i + 1}`).join(', ')}, false)
           on conflict (${def.pk}) do update set ${updates.join(', ')}, deleted = false`,
          values,
        );
        if (m.entity === 'exam_session') {
          const s = record as any;
          const have = await client.query('select count(*)::int as n from examination_questions where session_id = $1', [s.id]);
          if (have.rows[0].n === 0) {
            const found = await client.query('select id from questions where id = any($1::uuid[]) and (owner_id is null or owner_id = $2)', [s.questionIds, userId]);
            if (found.rowCount !== new Set(s.questionIds).size) throw new Error('session references questions unknown to the server (sync templateRefs first)');
            for (const [i, qid] of (s.questionIds as string[]).entries()) {
              await client.query('insert into examination_questions (session_id, question_id, position) values ($1,$2,$3) on conflict do nothing', [s.id, qid, i]);
            }
          }
          if (s.status === 'submitted' || s.status === 'auto_submitted') touchedSessions.add(s.id);
        }
        if (m.entity === 'exam_answer') {
          const a = record as any;
          const s = await client.query('select status from examination_sessions where id = $1', [a.sessionId]);
          if (s.rows[0]?.status === 'submitted' || s.rows[0]?.status === 'auto_submitted') touchedSessions.add(a.sessionId);
        }
      }
    }
    await client.query(
      'insert into sync_mutations (mutation_id, user_id, entity, record_id, status, device_id) values ($1,$2,$3,$4,$5,$6)',
      [m.mutationId, userId, m.entity, m.recordId, status, m.deviceId.slice(0, 80)],
    );
    if (status === 'stale' && ex) {
      return { mutationId: m.mutationId, status, serverRecord: { data: existingData, updatedAt: iso(ex.updated_at)!, deleted: ex.deleted } };
    }
    return { mutationId: m.mutationId, status };
  }

  async pull(userId: string, cursor: number, limit = 500): Promise<SyncPullResponse> {
    limit = Math.max(1, Math.min(limit, 1000));
    const changes: SyncChange[] = [];
    for (const entity of SYNC_ENTITIES) {
      const def = ENTITIES[entity];
      const r = await this.db.query(`select * from ${def.table} where user_id = $1 and seq > $2 order by seq limit $3`, [userId, cursor, limit]);
      for (const row of r.rows) {
        changes.push({ entity, recordId: row[def.pk], data: await def.fromRow(row, this.db), updatedAt: iso(row.updated_at)!, deleted: !!row.deleted, seq: row.seq });
      }
    }
    for (const { question, seq } of await questionsSince(this.db, userId, cursor, limit)) {
      changes.push({ entity: 'question', recordId: question.id, data: question, updatedAt: question.updatedAt, deleted: question.validation.status === 'rejected', seq });
    }
    const sp = await this.db.query('select * from study_progress where user_id = $1 and seq > $2 order by seq limit $3', [userId, cursor, limit]);
    for (const row of sp.rows) {
      changes.push({
        entity: 'study_progress',
        recordId: row.topic_code,
        data: {
          id: row.topic_code,
          subject: row.subject_code,
          topic: row.topic_code,
          answered: row.answered,
          correct: row.correct,
          accuracy: row.accuracy,
          mastery: row.mastery,
          lastStudiedAt: iso(row.last_studied_at),
          updatedAt: iso(row.updated_at),
        },
        updatedAt: iso(row.updated_at)!,
        deleted: false,
        seq: row.seq,
      });
    }
    changes.sort((a, b) => a.seq - b.seq);
    const page = changes.slice(0, limit);
    const hasMore = changes.length > limit;
    const nextCursor = page.length ? page[page.length - 1].seq : cursor;
    return { changes: page, cursor: nextCursor, hasMore, serverTime: new Date().toISOString() };
  }

  async status(userId: string) {
    const devices = await this.db.query('select device_id, platform, label, last_sync_at from user_devices where user_id = $1 order by last_sync_at desc', [userId]);
    const counts: Record<string, number> = {};
    for (const entity of SYNC_ENTITIES) {
      const def = ENTITIES[entity];
      counts[entity] = (await this.db.query(`select count(*)::int as n from ${def.table} where user_id = $1 and not deleted`, [userId])).rows[0].n;
    }
    const last = await this.db.query('select max(received_at) as t, count(*)::int as n from sync_mutations where user_id = $1', [userId]);
    return {
      devices: devices.rows.map((d) => ({ deviceId: d.device_id, platform: d.platform, label: d.label, lastSyncAt: iso(d.last_sync_at) })),
      counts,
      lastMutationAt: iso(last.rows[0].t),
      totalMutations: last.rows[0].n,
      serverTime: new Date().toISOString(),
    };
  }
}
