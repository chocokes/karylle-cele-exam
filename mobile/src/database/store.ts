import { create } from 'zustand';
import {
  SUBJECT_MAP,
  answerRecordId,
  bookmarkRecordId,
  buildSeedBank,
  createExamPlan,
  examSubjectScores,
  favoriteRecordId,
  mistakeRecordId,
  referencePass,
  scoreSession,
  selectExamQuestions,
  startSessionTimes,
  updateMistakeRecord,
  uuidv4,
  weightedScore,
  type BookmarkRecord,
  type ChoiceLabel,
  type Difficulty,
  type ExamAnswerRecord,
  type ExamRecord,
  type ExamSessionRecord,
  type FormulaFavoriteRecord,
  type MistakeRecord,
  type PracticeAttemptRecord,
  type ProfileRecord,
  type Question,
  type QuestionType,
  type StudyProgressRecord,
  type SubjectCode,
  type SyncEntity,
  type SyncMutation,
} from '@karylle/shared';
import { Platform } from 'react-native';
import { nowIso, nowMs } from '@/services/clock';
import { createLocalDb } from './localdb';
import type { Collection, LocalDb } from './types';

export type Deletable<T> = T & { _deleted?: boolean };

export interface ConversationCache {
  id: string;
  title: string;
  updatedAt: string;
  messages: { id: string; role: 'user' | 'assistant'; content: string; createdAt: string; verification?: any; provider?: string | null }[];
}

export interface SyncMeta {
  cursor: number;
  lastSyncAt: string | null;
  lastError: string | null;
  status: 'idle' | 'syncing' | 'offline' | 'error' | 'signed_out';
  deviceId: string;
  conflictsResolved: number;
  rejected: { entity: string; recordId: string; error: string; at: string }[];
}

export interface DataState {
  ready: boolean;
  engine: string;
  userId: string | null;
  questions: Record<string, Question>;
  exams: Record<string, Deletable<ExamRecord>>;
  sessions: Record<string, Deletable<ExamSessionRecord>>;
  answers: Record<string, Deletable<ExamAnswerRecord>>;
  attempts: Record<string, Deletable<PracticeAttemptRecord>>;
  bookmarks: Record<string, Deletable<BookmarkRecord>>;
  mistakes: Record<string, Deletable<MistakeRecord>>;
  favorites: Record<string, Deletable<FormulaFavoriteRecord>>;
  profile: ProfileRecord | null;
  progress: Record<string, StudyProgressRecord>;
  conversations: Record<string, ConversationCache>;
  outbox: SyncMutation[];
  templateRefs: { templateId: string; seed: number }[];
  meta: SyncMeta;
  onboardingDone: boolean;
}

const ENTITY_COLLECTION: Record<SyncEntity, Collection> = {
  exam: 'exams',
  exam_session: 'sessions',
  exam_answer: 'answers',
  practice_attempt: 'attempts',
  bookmark: 'bookmarks',
  mistake: 'mistakes',
  formula_favorite: 'favorites',
  profile: 'profile',
};
export const COLLECTION_ENTITY = Object.fromEntries(Object.entries(ENTITY_COLLECTION).map(([e, c]) => [c, e])) as Record<Collection, SyncEntity>;
const USER_COLLECTIONS: Collection[] = ['exams', 'sessions', 'answers', 'attempts', 'bookmarks', 'mistakes', 'favorites', 'profile', 'progress', 'conversations'];

let db: LocalDb = createLocalDb();
let syncHint: () => void = () => undefined;
/** The sync engine registers a callback to be poked after local writes. */
export function setSyncHint(fn: () => void) {
  syncHint = fn;
}

const initialMeta: SyncMeta = { cursor: 0, lastSyncAt: null, lastError: null, status: 'signed_out', deviceId: '', conflictsResolved: 0, rejected: [] };

export const useData = create<DataState>(() => ({
  ready: false,
  engine: db.engine,
  userId: null,
  questions: {},
  exams: {},
  sessions: {},
  answers: {},
  attempts: {},
  bookmarks: {},
  mistakes: {},
  favorites: {},
  profile: null,
  progress: {},
  conversations: {},
  outbox: [],
  templateRefs: [],
  meta: initialMeta,
  onboardingDone: false,
}));

const set = useData.setState;
const get = useData.getState;

/* ---------------------------------------------------------------------------------------------- */
/* Initialization                                                                                  */
/* ---------------------------------------------------------------------------------------------- */

export async function initStore(): Promise<void> {
  try {
    await db.init();
  } catch {
    const { MemoryDb } = await import('./types');
    db = new MemoryDb();
    await db.init();
  }
  const docs = await db.loadAll();
  const state: Partial<DataState> = {
    questions: {},
    exams: {},
    sessions: {},
    answers: {},
    attempts: {},
    bookmarks: {},
    mistakes: {},
    favorites: {},
    progress: {},
    conversations: {},
    profile: null,
  };
  for (const d of docs) {
    const value = JSON.parse(d.json);
    if (d.collection === 'profile') state.profile = value;
    else (state as any)[d.collection][d.id] = value;
  }
  // Bundle the starter question bank so the app works fully offline. On later launches, apply wording fixes
  // shipped with a new app version (only to copies the server has not updated since).
  const seedUpdates = buildSeedBank().filter((q) => {
    const local = state.questions![q.id];
    return !local || (local.contentHash !== q.contentHash && local.updatedAt <= q.updatedAt);
  });
  for (const q of seedUpdates) state.questions![q.id] = q;
  if (seedUpdates.length) await db.putDocs(seedUpdates.map((q) => ({ collection: 'questions', id: q.id, json: JSON.stringify(q) })));
  const outboxRows = await db.loadOutbox();
  let deviceId = await db.getMeta('deviceId');
  if (!deviceId) {
    deviceId = `${Platform.OS}-${uuidv4().slice(0, 13)}`;
    await db.setMeta('deviceId', deviceId);
  }
  const metaRaw = await db.getMeta('sync');
  const refsRaw = await db.getMeta('templateRefs');
  set({
    ...(state as DataState),
    ready: true,
    engine: db.engine,
    userId: await db.getMeta('userId'),
    outbox: outboxRows.map((r) => JSON.parse(r.json)),
    templateRefs: refsRaw ? JSON.parse(refsRaw) : [],
    meta: { ...initialMeta, ...(metaRaw ? JSON.parse(metaRaw) : {}), deviceId, status: 'idle' },
    onboardingDone: (await db.getMeta('onboardingDone')) === '1',
  });
}

export async function setOnboardingDone() {
  set({ onboardingDone: true });
  await db.setMeta('onboardingDone', '1');
}

export async function saveSyncMeta(patch: Partial<SyncMeta>) {
  const meta = { ...get().meta, ...patch };
  set({ meta });
  const { status: _s, ...persisted } = meta;
  await db.setMeta('sync', JSON.stringify(persisted));
}

/**
 * Binds local data to an account. Signing in as a different user clears that device's personal data
 * (the question bank is kept). Data created in offline guest mode is adopted by the first account.
 */
export async function bindUser(userId: string, displayName: string) {
  const s = get();
  if (s.userId && s.userId !== userId && !s.userId.startsWith('guest-')) {
    await db.clearCollections(USER_COLLECTIONS);
    await db.deleteOutbox(s.outbox.map((m) => m.mutationId));
    set({ exams: {}, sessions: {}, answers: {}, attempts: {}, bookmarks: {}, mistakes: {}, favorites: {}, profile: null, progress: {}, conversations: {}, outbox: [] });
    await saveSyncMeta({ cursor: 0, lastSyncAt: null });
  }
  const wasGuest = s.userId?.startsWith('guest-');
  set({ userId });
  await db.setMeta('userId', userId);
  if (wasGuest) await adoptGuestData(userId);
  if (!get().profile) await updateProfile({ displayName });
}

export async function enterGuestMode() {
  const id = get().userId?.startsWith('guest-') ? get().userId! : `guest-${uuidv4()}`;
  set({ userId: id });
  await db.setMeta('userId', id);
  if (!get().profile) await updateProfile({ displayName: 'Engineer' });
}

/** Re-keys user-scoped ids from the guest id and queues everything for upload. */
async function adoptGuestData(userId: string) {
  const s = get();
  const bookmarks = Object.values(s.bookmarks).filter((b) => !b._deleted);
  const mistakes = Object.values(s.mistakes).filter((m) => !m._deleted);
  const favorites = Object.values(s.favorites).filter((f) => !f._deleted);
  set({ bookmarks: {}, mistakes: {}, favorites: {} });
  await db.clearCollections(['bookmarks', 'mistakes', 'favorites']);
  await db.deleteOutbox(s.outbox.map((m) => m.mutationId));
  set({ outbox: [] });
  for (const b of bookmarks) await write('bookmarks', { ...b, id: bookmarkRecordId(userId, b.questionId) });
  for (const m of mistakes) await write('mistakes', { ...m, id: mistakeRecordId(userId, m.questionId) });
  for (const f of favorites) await write('favorites', { ...f, id: favoriteRecordId(userId, f.formulaId) });
  for (const c of ['exams', 'sessions', 'answers', 'attempts'] as const) {
    for (const rec of Object.values(get()[c]) as any[]) if (!rec._deleted) await write(c, rec, { keepTimestamp: true });
  }
  if (s.profile) await write('profile', { ...s.profile, id: userId });
}

export async function signOutLocal(clearData: boolean) {
  if (clearData) {
    await db.clearCollections(USER_COLLECTIONS);
    await db.deleteOutbox(get().outbox.map((m) => m.mutationId));
    set({ exams: {}, sessions: {}, answers: {}, attempts: {}, bookmarks: {}, mistakes: {}, favorites: {}, profile: null, progress: {}, conversations: {}, outbox: [], userId: null });
    await db.setMeta('userId', null);
    await saveSyncMeta({ cursor: 0, lastSyncAt: null, status: 'signed_out' });
  } else {
    await saveSyncMeta({ status: 'signed_out' });
  }
}

/* ---------------------------------------------------------------------------------------------- */
/* Generic writes                                                                                  */
/* ---------------------------------------------------------------------------------------------- */

/** Persists a record locally and queues a sync mutation (coalescing older pending writes to the same record). */
export async function write(collection: Collection, record: any, opts: { keepTimestamp?: boolean; deleted?: boolean; sync?: boolean } = {}) {
  const updatedAt = opts.keepTimestamp && record.updatedAt ? record.updatedAt : nowIso();
  const value = { ...record, updatedAt, ...(opts.deleted ? { _deleted: true } : {}) };
  if (!opts.deleted) delete value._deleted;
  if (collection === 'profile') set({ profile: value });
  else set({ [collection]: { ...(get() as any)[collection], [value.id]: value } } as any);
  await db.putDocs([{ collection, id: collection === 'profile' ? 'me' : value.id, json: JSON.stringify(value) }]);
  const entity = COLLECTION_ENTITY[collection];
  if (!entity || opts.sync === false) return value;
  const { _deleted, ...data } = value;
  const mutation: SyncMutation = {
    mutationId: uuidv4(),
    entity,
    recordId: value.id,
    op: opts.deleted ? 'delete' : 'upsert',
    data: opts.deleted ? undefined : data,
    updatedAt,
    deviceId: get().meta.deviceId,
  };
  const superseded = get().outbox.filter((m) => m.entity === entity && m.recordId === value.id && !inFlight.has(m.mutationId));
  if (superseded.length) await db.deleteOutbox(superseded.map((m) => m.mutationId));
  set({ outbox: [...get().outbox.filter((m) => !superseded.includes(m)), mutation] });
  await db.putOutbox([{ mutationId: mutation.mutationId, json: JSON.stringify(mutation), createdAt: updatedAt }]);
  syncHint();
  return value;
}

/** Applies a server copy without creating a mutation. */
export async function applyServerRecord(collection: Collection, data: any, deleted: boolean) {
  const value = { ...data, ...(deleted ? { _deleted: true } : {}) };
  if (collection === 'profile') set({ profile: value });
  else set({ [collection]: { ...(get() as any)[collection], [value.id]: value } } as any);
  await db.putDocs([{ collection, id: collection === 'profile' ? 'me' : value.id, json: JSON.stringify(value) }]);
}

export async function putQuestions(qs: Question[]) {
  if (!qs.length) return;
  const map = { ...get().questions };
  for (const q of qs) map[q.id] = q;
  set({ questions: map });
  await db.putDocs(qs.map((q) => ({ collection: 'questions', id: q.id, json: JSON.stringify(q) })));
}

export async function putProgress(rows: StudyProgressRecord[]) {
  const map = { ...get().progress };
  for (const r of rows) map[r.id] = r;
  set({ progress: map });
  await db.putDocs(rows.map((r) => ({ collection: 'progress', id: r.id, json: JSON.stringify(r) })));
}

export async function putConversation(c: ConversationCache) {
  set({ conversations: { ...get().conversations, [c.id]: c } });
  await db.putDocs([{ collection: 'conversations', id: c.id, json: JSON.stringify(c) }]);
}

export async function removeConversation(id: string) {
  const next = { ...get().conversations };
  delete next[id];
  set({ conversations: next });
  await db.deleteDocs([{ collection: 'conversations', id }]);
}

/** Template questions generated on this device; the server regenerates them from (templateId, seed). */
async function rememberTemplateQuestions(qs: Question[]) {
  const refs = qs.filter((q) => q.origin === 'template' && q.templateId && q.templateSeed != null).map((q) => ({ templateId: q.templateId!, seed: q.templateSeed! }));
  if (!refs.length) return;
  const all = [...get().templateRefs, ...refs];
  set({ templateRefs: all });
  await db.setMeta('templateRefs', JSON.stringify(all));
}

export async function clearTemplateRefs(sent: { templateId: string; seed: number }[]) {
  const key = (r: { templateId: string; seed: number }) => `${r.templateId}:${r.seed}`;
  const sentKeys = new Set(sent.map(key));
  const rest = get().templateRefs.filter((r) => !sentKeys.has(key(r)));
  set({ templateRefs: rest });
  await db.setMeta('templateRefs', JSON.stringify(rest));
}

export const inFlight = new Set<string>();

export async function removeOutbox(ids: string[]) {
  const set1 = new Set(ids);
  set({ outbox: get().outbox.filter((m) => !set1.has(m.mutationId)) });
  await db.deleteOutbox(ids);
}

/* ---------------------------------------------------------------------------------------------- */
/* Domain actions                                                                                  */
/* ---------------------------------------------------------------------------------------------- */

export function liveValues<T>(map: Record<string, Deletable<T>>): T[] {
  return Object.values(map).filter((x) => !(x as any)._deleted) as T[];
}

export async function updateProfile(patch: Partial<ProfileRecord>) {
  const s = get();
  const base: ProfileRecord = s.profile ?? {
    id: s.userId && !s.userId.startsWith('guest-') ? s.userId : uuidv4(),
    displayName: 'Engineer',
    school: null,
    targetExam: null,
    language: 'en',
    theme: 'system',
    dailyGoal: 20,
    defaultQuestionsPerSession: 40,
    shuffleChoices: true,
    updatedAt: nowIso(),
  };
  const id = s.userId && !s.userId.startsWith('guest-') ? s.userId : base.id;
  return write('profile', { ...base, ...patch, id }, { sync: !s.userId?.startsWith('guest-') });
}

export interface NewExamInput {
  kind: 'full_board' | 'subject';
  subject?: SubjectCode;
  questionsPerSession: number;
  extraQuestions?: Question[]; // e.g. freshly AI-generated questions to prefer
}

export async function createExam(input: NewExamInput): Promise<ExamRecord> {
  const s = get();
  const subjects: SubjectCode[] = input.kind === 'full_board' ? ['SAD', 'AMSTC', 'HGE'] : [input.subject!];
  const seen = new Set<string>([...liveValues(s.sessions).flatMap((x) => x.questionIds), ...liveValues(s.attempts).flatMap((a) => a.questionIds)]);
  const bank = [...(input.extraQuestions ?? []), ...Object.values(s.questions)];
  const ids: Record<string, string[]> = {};
  const generated: Question[] = [];
  for (const code of subjects) {
    const preferred = (input.extraQuestions ?? []).filter((q) => q.subject === code && q.validation.status !== 'rejected' && q.validation.status !== 'flagged');
    const r = selectExamQuestions({ subject: code, count: Math.max(0, input.questionsPerSession - preferred.length), bank: bank.filter((q) => !preferred.some((p) => p.id === q.id)), seed: Math.floor(nowMs() % 2_147_483_647) + code.length, seenIds: seen, timestamp: nowIso() });
    ids[code] = [...preferred.map((q) => q.id), ...r.questions.map((q) => q.id)].slice(0, input.questionsPerSession);
    generated.push(...r.generated);
  }
  if (generated.length) {
    await putQuestions(generated);
    await rememberTemplateQuestions(generated);
  }
  const plan = createExamPlan({ kind: input.kind, subjects, questionsPerSession: input.questionsPerSession, source: input.extraQuestions?.length ? 'mixed' : 'bank', nowIso: nowIso() }, ids);
  await write('exams', plan.exam);
  for (const sess of plan.sessions) await write('sessions', sess);
  return plan.exam;
}

export async function startSession(sessionId: string): Promise<ExamSessionRecord> {
  const sess = get().sessions[sessionId];
  if (sess.status !== 'not_started') return sess;
  const times = startSessionTimes(sess.durationSeconds, nowMs());
  const updated = await write('sessions', { ...sess, status: 'in_progress', ...times });
  const exam = get().exams[sess.examId];
  if (exam && exam.status === 'not_started') await write('exams', { ...exam, status: 'in_progress' });
  return updated;
}

export async function saveAnswer(sessionId: string, questionId: string, patch: { selected?: ChoiceLabel | null; marked?: boolean; addTime?: number }) {
  const sess = get().sessions[sessionId];
  if (!sess || sess.status !== 'in_progress') return;
  const id = answerRecordId(sessionId, questionId);
  const prev = get().answers[id];
  const rec: ExamAnswerRecord = {
    id,
    sessionId,
    questionId,
    selected: patch.selected !== undefined ? patch.selected : (prev?.selected ?? null),
    marked: patch.marked !== undefined ? patch.marked : (prev?.marked ?? false),
    timeSpentSeconds: Math.min(36000, Math.round(((prev?.timeSpentSeconds ?? 0) + (patch.addTime ?? 0)) * 10) / 10),
    updatedAt: nowIso(),
  };
  await write('answers', rec);
}

export async function setSessionIndex(sessionId: string, index: number) {
  const sess = get().sessions[sessionId];
  if (!sess || sess.status !== 'in_progress' || sess.currentIndex === index) return;
  // Position is a convenience; persist locally without spamming the outbox on every swipe.
  await write('sessions', { ...sess, currentIndex: index });
}

/** Submits (or auto-submits on expiry) a session: scores it, logs mistakes and finalizes the exam when complete. */
export async function submitSession(sessionId: string, auto = false): Promise<ExamSessionRecord> {
  const s = get();
  const sess = s.sessions[sessionId];
  if (sess.status === 'submitted' || sess.status === 'auto_submitted') return sess;
  const answers = liveValues(s.answers).filter((a) => a.sessionId === sessionId);
  const result = scoreSession(sess.questionIds, s.questions, answers);
  const submittedAt = auto && sess.endsAt ? sess.endsAt : nowIso();
  const updated = await write('sessions', { ...sess, status: auto ? 'auto_submitted' : 'submitted', submittedAt, result });
  await logMistakes(sess.questionIds.map((qid) => ({ qid, selected: answers.find((a) => a.questionId === qid)?.selected ?? null })), false);
  const exam = get().exams[sess.examId];
  const sessions = liveValues(get().sessions).filter((x) => x.examId === sess.examId);
  const allDone = sessions.every((x) => x.status === 'submitted' || x.status === 'auto_submitted');
  if (exam) {
    const scores = examSubjectScores(sessions);
    await write('exams', {
      ...exam,
      status: allDone ? 'completed' : 'in_progress',
      completedAt: allDone ? nowIso() : null,
      result: { weightedScore: weightedScore(scores), subjectScores: scores, passedReference: referencePass(scores) },
    });
  }
  return updated;
}

/** Auto-submits any session whose time ran out while the app was closed/minimized. */
export async function autoSubmitExpired(): Promise<string[]> {
  const expired = liveValues(get().sessions).filter((x) => x.status === 'in_progress' && x.endsAt && Date.parse(x.endsAt) <= nowMs());
  for (const x of expired) await submitSession(x.id, true);
  return expired.map((x) => x.id);
}

async function logMistakes(items: { qid: string; selected: ChoiceLabel | null }[], includeUnanswered = true) {
  const s = get();
  const uid = s.userId ?? 'local';
  for (const { qid, selected } of items) {
    const q = s.questions[qid];
    if (!q) continue;
    if (selected == null && !includeUnanswered) continue;
    const id = mistakeRecordId(uid, qid);
    const existing = get().mistakes[id];
    const next = updateMistakeRecord(uid, existing && !existing._deleted ? existing : undefined, q, selected, nowIso());
    if (next) await write('mistakes', next);
  }
}

export interface PracticeInput {
  subject: SubjectCode | null;
  difficulty: Difficulty | null;
  types: QuestionType[];
  topics: string[];
  count: number;
  mode: PracticeAttemptRecord['mode'];
  questions?: Question[]; // explicit list (e.g. mistakes review or AI-generated)
}

export async function createPractice(input: PracticeInput): Promise<PracticeAttemptRecord> {
  const s = get();
  let picked: Question[] = input.questions ?? [];
  if (!picked.length) {
    const pool = Object.values(s.questions).filter(
      (q) =>
        q.validation.status !== 'rejected' &&
        q.validation.status !== 'flagged' &&
        (!input.subject || q.subject === input.subject) &&
        (!input.topics.length || input.topics.includes(q.topic)) &&
        (!input.difficulty || q.difficulty === input.difficulty) &&
        (!input.types.length || input.types.includes(q.type)),
    );
    const attempted = new Set(liveValues(s.attempts).flatMap((a) => a.answers.map((x) => x.questionId)));
    const shuffled = pool.sort(() => Math.random() - 0.5).sort((a, b) => Number(attempted.has(a.id)) - Number(attempted.has(b.id)));
    picked = shuffled.slice(0, input.count);
    if (picked.length < input.count) {
      const { generateTemplateQuestions } = await import('@karylle/shared');
      const fresh = generateTemplateQuestions(
        { subject: input.subject, topics: input.topics, difficulty: input.difficulty, types: input.types },
        input.count - picked.length,
        Math.floor(nowMs() % 1_000_000_000),
        nowIso(),
      ).filter((q) => !s.questions[q.id]);
      await putQuestions(fresh);
      await rememberTemplateQuestions(fresh);
      picked = [...picked, ...fresh];
    }
  } else {
    await putQuestions(picked.filter((q) => !s.questions[q.id]));
    await rememberTemplateQuestions(picked.filter((q) => !s.questions[q.id]));
  }
  if (!picked.length) throw new Error('No questions match these filters yet. Try fewer filters or generate questions with AI.');
  const attempt: PracticeAttemptRecord = {
    id: uuidv4(),
    subject: input.subject,
    difficulty: input.difficulty,
    types: input.types,
    topics: input.topics,
    mode: input.mode,
    questionIds: picked.map((q) => q.id),
    answers: [],
    status: 'in_progress',
    startedAt: nowIso(),
    completedAt: null,
    updatedAt: nowIso(),
  };
  return write('attempts', attempt);
}

export async function answerPractice(attemptId: string, questionId: string, selected: ChoiceLabel | null, timeSpentSeconds: number) {
  const att = get().attempts[attemptId];
  const q = get().questions[questionId];
  if (!att || !q || att.answers.some((a) => a.questionId === questionId)) return;
  const answers = [...att.answers, { questionId, selected, correct: selected === q.correct, timeSpentSeconds: Math.round(timeSpentSeconds * 10) / 10, answeredAt: nowIso() }];
  const done = answers.length >= att.questionIds.length;
  await write('attempts', { ...att, answers, status: done ? 'completed' : 'in_progress', completedAt: done ? nowIso() : null });
  await logMistakes([{ qid: questionId, selected }], true);
}

export async function finishPractice(attemptId: string) {
  const att = get().attempts[attemptId];
  if (!att || att.status === 'completed') return;
  await write('attempts', { ...att, status: 'completed', completedAt: nowIso() });
}

export async function addQuestionToPractice(attemptId: string, q: Question) {
  const att = get().attempts[attemptId];
  if (!att) return;
  await putQuestions([q]);
  await rememberTemplateQuestions([q]);
  await write('attempts', { ...att, questionIds: [...att.questionIds, q.id], status: 'in_progress', completedAt: null });
}

export async function toggleBookmark(questionId: string) {
  const s = get();
  const uid = s.userId ?? 'local';
  const id = bookmarkRecordId(uid, questionId);
  const existing = s.bookmarks[id];
  const q = s.questions[questionId];
  if (q) await rememberTemplateQuestions([q]);
  if (existing && !existing._deleted) return write('bookmarks', existing, { deleted: true });
  return write('bookmarks', { id, questionId, note: null, createdAt: nowIso(), updatedAt: nowIso() });
}

export async function toggleFavorite(formulaId: string) {
  const s = get();
  const id = favoriteRecordId(s.userId ?? 'local', formulaId);
  const existing = s.favorites[id];
  if (existing && !existing._deleted) return write('favorites', existing, { deleted: true });
  return write('favorites', { id, formulaId, updatedAt: nowIso() });
}

export function isBookmarked(questionId: string): boolean {
  const s = get();
  const b = s.bookmarks[bookmarkRecordId(s.userId ?? 'local', questionId)];
  return !!b && !b._deleted;
}

export function subjectName(code: SubjectCode) {
  return SUBJECT_MAP[code].shortName;
}

export async function deleteExam(examId: string) {
  const s = get();
  const exam = s.exams[examId];
  if (!exam) return;
  await write('exams', exam, { deleted: true });
  for (const x of liveValues(s.sessions).filter((x) => x.examId === examId)) await write('sessions', x, { deleted: true });
}

export async function resetLocalQuestionBank() {
  const seed = buildSeedBank();
  await putQuestions(seed);
}
