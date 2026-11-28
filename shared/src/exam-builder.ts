import { SUBJECT_MAP, type SubjectCode } from './blueprint';
import { recordIdFor, uuidv4 } from './ids';
import type { ExamRecord, ExamSessionRecord, Question } from './schemas';
import { createRng, generateTemplateQuestions } from './templates';

const STATUS_PRIORITY: Record<string, number> = {
  verified: 0,
  verified_deterministic: 0,
  pending: 1,
  needs_review: 2,
  flagged: 3,
  rejected: 99,
};

export interface SelectOptions {
  subject: SubjectCode;
  count: number;
  bank: Question[];
  seed: number;
  /** Question ids the student has already seen (preferred last). */
  seenIds?: Set<string>;
  /** Whether flagged questions may be used when nothing else is available (never rejected ones). */
  allowFlagged?: boolean;
  timestamp?: string;
}

export interface SelectResult {
  questions: Question[];
  /** Newly generated deterministic questions that were not in the bank (should be stored). */
  generated: Question[];
}

/**
 * Picks `count` questions for a subject, spreading them as evenly as possible across the
 * subject's coverage topics. Unseen and verified questions are preferred. Shortfalls are filled
 * with freshly generated deterministic template questions so an exam can always be built offline.
 */
export function selectExamQuestions(opts: SelectOptions): SelectResult {
  const rng = createRng(opts.seed);
  const subject = SUBJECT_MAP[opts.subject];
  const usable = opts.bank.filter(
    (q) => q.subject === opts.subject && q.validation.status !== 'rejected' && (opts.allowFlagged || q.validation.status !== 'flagged'),
  );
  const byTopic = new Map<string, Question[]>();
  for (const t of subject.topics) byTopic.set(t.code, []);
  for (const q of rng.shuffle(usable)) {
    if (!byTopic.has(q.topic)) byTopic.set(q.topic, []);
    byTopic.get(q.topic)!.push(q);
  }
  const seen = opts.seenIds ?? new Set<string>();
  for (const list of byTopic.values()) {
    list.sort(
      (a, b) =>
        Number(seen.has(a.id)) - Number(seen.has(b.id)) ||
        (STATUS_PRIORITY[a.validation.status] ?? 5) - (STATUS_PRIORITY[b.validation.status] ?? 5),
    );
  }
  const picked: Question[] = [];
  const hashes = new Set<string>();
  const topics = rng.shuffle([...byTopic.keys()]);
  let progress = true;
  while (picked.length < opts.count && progress) {
    progress = false;
    for (const t of topics) {
      if (picked.length >= opts.count) break;
      const list = byTopic.get(t)!;
      while (list.length) {
        const q = list.shift()!;
        if (hashes.has(q.contentHash)) continue;
        hashes.add(q.contentHash);
        picked.push(q);
        progress = true;
        break;
      }
    }
  }
  const generated: Question[] = [];
  if (picked.length < opts.count) {
    const fresh = generateTemplateQuestions({ subject: opts.subject }, (opts.count - picked.length) * 2, opts.seed * 31 + 17, opts.timestamp);
    for (const q of fresh) {
      if (picked.length >= opts.count) break;
      if (hashes.has(q.contentHash)) continue;
      hashes.add(q.contentHash);
      picked.push(q);
      if (!opts.bank.some((b) => b.id === q.id)) generated.push(q);
    }
  }
  return { questions: rng.shuffle(picked), generated };
}

export interface ExamPlanInput {
  kind: 'full_board' | 'subject';
  subjects: SubjectCode[];
  questionsPerSession: number;
  source: 'bank' | 'ai' | 'mixed';
  nowIso: string;
  examId?: string;
}

export function createExamPlan(input: ExamPlanInput, questionIdsBySubject: Record<string, string[]>): { exam: ExamRecord; sessions: ExamSessionRecord[] } {
  const examId = input.examId ?? uuidv4();
  const subjects = input.kind === 'full_board' ? (['SAD', 'AMSTC', 'HGE'] as SubjectCode[]) : input.subjects;
  const title =
    input.kind === 'full_board'
      ? 'Full CELE Board Simulation (2 days)'
      : `${SUBJECT_MAP[subjects[0]].shortName} — Subject Simulation`;
  const exam: ExamRecord = {
    id: examId,
    kind: input.kind,
    title,
    subjects,
    questionsPerSession: input.questionsPerSession,
    source: input.source,
    status: 'not_started',
    createdAt: input.nowIso,
    updatedAt: input.nowIso,
    completedAt: null,
    result: null,
  };
  const sessions: ExamSessionRecord[] = subjects.map((code, i) => ({
    id: recordIdFor('session', examId, code),
    examId,
    subject: code,
    position: i,
    durationSeconds: SUBJECT_MAP[code].durationMinutes * 60,
    status: 'not_started',
    questionIds: questionIdsBySubject[code] ?? [],
    startedAt: null,
    endsAt: null,
    submittedAt: null,
    currentIndex: 0,
    result: null,
    createdAt: input.nowIso,
    updatedAt: input.nowIso,
  }));
  return { exam, sessions };
}

export function answerRecordId(sessionId: string, questionId: string): string {
  return recordIdFor('answer', sessionId, questionId);
}
