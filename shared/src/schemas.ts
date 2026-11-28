import { z } from 'zod';
import { AI_QUESTION_LABEL, DIFFICULTIES, MISTAKE_CATEGORIES, QUESTION_TYPES, SUBJECT_CODES } from './blueprint';

export const SubjectCodeSchema = z.enum(SUBJECT_CODES as unknown as ['SAD', 'AMSTC', 'HGE']);
export const DifficultySchema = z.enum(DIFFICULTIES);
export const QuestionTypeSchema = z.enum(QUESTION_TYPES);
export const MistakeCategorySchema = z.enum(MISTAKE_CATEGORIES);
export const ChoiceLabelSchema = z.enum(['A', 'B', 'C', 'D']);
export type ChoiceLabel = z.infer<typeof ChoiceLabelSchema>;
export const CHOICE_LABELS: ChoiceLabel[] = ['A', 'B', 'C', 'D'];

export const ValidationStatusSchema = z.enum([
  'verified', // Gemini review agreed with the key (and deterministic check passed when applicable)
  'verified_deterministic', // answer reproduced by the app's deterministic calculator
  'pending', // not yet independently verified
  'flagged', // Groq and Gemini (or the calculator) disagree — needs another verification or human review
  'needs_review', // verification incomplete/uncertain — human review requested
  'rejected', // failed review; hidden from exams
]);
export type ValidationStatus = z.infer<typeof ValidationStatusSchema>;

export const QuestionOriginSchema = z.enum(['template', 'seed', 'groq', 'gemini']);
export type QuestionOrigin = z.infer<typeof QuestionOriginSchema>;

export const ChoiceSchema = z.object({
  label: ChoiceLabelSchema,
  text: z.string().min(1).max(600),
  isCorrect: z.boolean(),
  mistakeCategory: MistakeCategorySchema.nullable().optional(),
  rationale: z.string().max(800).nullable().optional(),
});
export type Choice = z.infer<typeof ChoiceSchema>;

export const SourceSchema = z.object({
  title: z.string().min(1).max(300),
  detail: z.string().max(500).optional(),
  url: z.string().max(500).optional(),
});
export type Source = z.infer<typeof SourceSchema>;

export const QuestionValidationSchema = z.object({
  status: ValidationStatusSchema,
  deterministic: z.enum(['pass', 'fail', 'not_applicable', 'not_run']).default('not_run'),
  gemini: z.enum(['agree', 'disagree', 'uncertain', 'unavailable', 'not_run']).default('not_run'),
  checkedAt: z.string().nullable().optional(),
  notes: z.string().max(2000).nullable().optional(),
});
export type QuestionValidation = z.infer<typeof QuestionValidationSchema>;

export const QuestionSchema = z.object({
  id: z.string().uuid(),
  label: z.literal(AI_QUESTION_LABEL),
  subject: SubjectCodeSchema,
  topic: z.string().min(2).max(20),
  subtopic: z.string().min(1).max(200),
  difficulty: DifficultySchema,
  type: QuestionTypeSchema,
  stem: z.string().min(10).max(4000),
  choices: z.array(ChoiceSchema).length(4),
  correct: ChoiceLabelSchema,
  formula: z.string().max(1000),
  solution: z.object({
    steps: z.array(z.string().max(1500)).min(1).max(30),
    finalAnswer: z.string().max(300),
  }),
  explanation: z.string().min(1).max(5000),
  commonMistakes: z.array(z.string().max(600)).max(10),
  learningObjective: z.string().max(500),
  estimatedTimeSeconds: z.number().int().min(15).max(1800),
  sources: z.array(SourceSchema).max(8),
  validation: QuestionValidationSchema,
  origin: QuestionOriginSchema,
  templateId: z.string().nullable().optional(),
  templateSeed: z.number().int().nullable().optional(),
  verificationExpression: z.string().max(500).nullable().optional(),
  contentHash: z.string().min(8).max(64),
  ownerId: z.string().uuid().nullable().optional(),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type Question = z.infer<typeof QuestionSchema>;

/* ---------------------------------------------------------------------------------------------- */
/* AI payload schemas                                                                              */
/* ---------------------------------------------------------------------------------------------- */

/** Shape Groq must return for each generated question (snake_case to match the prompt contract). */
export const AiGeneratedQuestionSchema = z.object({
  topic: z.string().min(2).max(20),
  subtopic: z.string().min(1).max(200),
  difficulty: DifficultySchema,
  type: QuestionTypeSchema,
  stem: z.string().min(10).max(4000),
  choices: z
    .array(
      z.object({
        label: ChoiceLabelSchema,
        text: z.string().min(1).max(600),
        mistake_category: MistakeCategorySchema.nullable().optional(),
        rationale: z.string().max(800).nullable().optional(),
      }),
    )
    .length(4),
  correct: ChoiceLabelSchema,
  formula: z.string().max(1000),
  solution_steps: z.array(z.string().max(1500)).min(1).max(30),
  final_answer: z.string().max(300),
  explanation: z.string().min(1).max(5000),
  common_mistakes: z.array(z.string().max(600)).max(10),
  learning_objective: z.string().max(500),
  estimated_time_seconds: z.number().int().min(15).max(1800),
  sources: z.array(SourceSchema).max(8),
  verification: z
    .object({
      expression: z.string().max(500),
      expected_value: z.number(),
      unit: z.string().max(40).optional(),
    })
    .nullable()
    .optional(),
});
export type AiGeneratedQuestion = z.infer<typeof AiGeneratedQuestionSchema>;

export const AiGeneratedBatchSchema = z.object({
  questions: z.array(AiGeneratedQuestionSchema).min(1).max(20),
});

const CheckResult = z.enum(['pass', 'fail', 'uncertain']);
export const GeminiReviewSchema = z.object({
  independent_answer: ChoiceLabelSchema.nullable(),
  independent_value: z.number().nullable().optional(),
  agrees_with_key: z.boolean(),
  checks: z.object({
    mathematical_correctness: CheckResult,
    formula_selection: CheckResult,
    unit_consistency: CheckResult,
    dimensional_consistency: CheckResult,
    correct_answer: CheckResult,
    explanation_consistency: CheckResult,
    clarity: CheckResult,
    choice_quality: CheckResult,
    ambiguity: CheckResult,
    engineering_relevance: CheckResult,
  }),
  issues: z.array(z.string().max(800)).max(20),
  suggested_fix: z.string().max(2000).nullable().optional(),
  confidence: z.number().min(0).max(1),
});
export type GeminiReview = z.infer<typeof GeminiReviewSchema>;

export const ExplanationLanguageSchema = z.enum(['en', 'fil']);
export type ExplanationLanguage = z.infer<typeof ExplanationLanguageSchema>;

export const AiExplanationSchema = z.object({
  verdict: z.enum(['correct', 'incorrect', 'unanswered']),
  headline: z.string().max(400),
  selected_answer_analysis: z.string().max(3000),
  why_correct: z.string().max(3000),
  likely_mistake: z
    .object({ category: MistakeCategorySchema, description: z.string().max(1500) })
    .nullable(),
  formula: z.string().max(1000),
  formula_explanation: z.string().max(2000),
  solution_steps: z.array(z.string().max(1500)).min(1).max(30),
  engineering_principle: z.string().max(2000),
  learning_tip: z.string().max(1500),
  similar_question: z
    .object({
      stem: z.string().max(3000),
      choices: z.array(z.string().max(400)).length(4),
      correct_index: z.number().int().min(0).max(3),
      brief_solution: z.string().max(2000),
    })
    .nullable(),
});
export type AiExplanation = z.infer<typeof AiExplanationSchema>;

/* ---------------------------------------------------------------------------------------------- */
/* Request schemas (shared by client and server)                                                   */
/* ---------------------------------------------------------------------------------------------- */

export const GenerateQuestionsRequestSchema = z.object({
  subject: SubjectCodeSchema,
  topic: z.string().max(20).optional(),
  difficulty: DifficultySchema.default('board'),
  types: z.array(QuestionTypeSchema).min(1).max(6).optional(),
  count: z.number().int().min(1).max(50).default(5),
  verify: z.boolean().default(true),
});
export type GenerateQuestionsRequest = z.infer<typeof GenerateQuestionsRequestSchema>;

export const ExplainRequestSchema = z.object({
  questionId: z.string().uuid(),
  selected: ChoiceLabelSchema.nullable(),
  language: ExplanationLanguageSchema.default('en'),
  includeSimilar: z.boolean().default(true),
  /** Lets the client send a question the server may not have yet (e.g. created offline from a template). */
  question: QuestionSchema.optional(),
});
export type ExplainRequest = z.infer<typeof ExplainRequestSchema>;

export const TutorMessageRequestSchema = z.object({
  conversationId: z.string().uuid().nullable().optional(),
  message: z.string().min(1).max(6000),
  language: ExplanationLanguageSchema.default('en'),
  verifyWithGemini: z.boolean().default(false),
  questionId: z.string().uuid().optional(),
});
export type TutorMessageRequest = z.infer<typeof TutorMessageRequestSchema>;

export const LoginRequestSchema = z.object({
  email: z.string().trim().toLowerCase().email().max(254),
  password: z.string().min(8).max(200),
});
export const RegisterRequestSchema = LoginRequestSchema.extend({
  displayName: z.string().trim().min(1).max(80),
});

/* ---------------------------------------------------------------------------------------------- */
/* Synced user records                                                                             */
/* ---------------------------------------------------------------------------------------------- */

const isoDate = z.string().min(10).max(40);

export const SessionResultSchema = z.object({
  total: z.number().int().min(0),
  correct: z.number().int().min(0),
  incorrect: z.number().int().min(0),
  unanswered: z.number().int().min(0),
  scorePercent: z.number().min(0).max(100),
  averageTimeSeconds: z.number().min(0),
  topicBreakdown: z.record(z.string(), z.object({ correct: z.number().int(), total: z.number().int() })),
});
export type SessionResult = z.infer<typeof SessionResultSchema>;

export const ExamRecordSchema = z.object({
  id: z.string().uuid(),
  kind: z.enum(['full_board', 'subject']),
  title: z.string().max(200),
  subjects: z.array(SubjectCodeSchema).min(1).max(3),
  questionsPerSession: z.number().int().min(1).max(500),
  source: z.enum(['bank', 'ai', 'mixed']),
  status: z.enum(['not_started', 'in_progress', 'completed']),
  createdAt: isoDate,
  updatedAt: isoDate,
  completedAt: isoDate.nullable().optional(),
  result: z
    .object({
      weightedScore: z.number().nullable(),
      subjectScores: z.record(z.string(), z.number()),
      passedReference: z.boolean().nullable(),
    })
    .nullable()
    .optional(),
});
export type ExamRecord = z.infer<typeof ExamRecordSchema>;

export const ExamSessionStatusSchema = z.enum(['not_started', 'in_progress', 'submitted', 'auto_submitted']);
export type ExamSessionStatus = z.infer<typeof ExamSessionStatusSchema>;

export const ExamSessionRecordSchema = z.object({
  id: z.string().uuid(),
  examId: z.string().uuid(),
  subject: SubjectCodeSchema,
  position: z.number().int().min(0).max(2),
  durationSeconds: z.number().int().min(60).max(8 * 3600),
  status: ExamSessionStatusSchema,
  questionIds: z.array(z.string().uuid()).min(1).max(500),
  startedAt: isoDate.nullable().optional(),
  endsAt: isoDate.nullable().optional(),
  submittedAt: isoDate.nullable().optional(),
  currentIndex: z.number().int().min(0).default(0),
  result: SessionResultSchema.nullable().optional(),
  createdAt: isoDate,
  updatedAt: isoDate,
});
export type ExamSessionRecord = z.infer<typeof ExamSessionRecordSchema>;

export const ExamAnswerRecordSchema = z.object({
  id: z.string().uuid(),
  sessionId: z.string().uuid(),
  questionId: z.string().uuid(),
  selected: ChoiceLabelSchema.nullable(),
  marked: z.boolean().default(false),
  timeSpentSeconds: z.number().min(0).max(36000).default(0),
  updatedAt: isoDate,
});
export type ExamAnswerRecord = z.infer<typeof ExamAnswerRecordSchema>;

export const PracticeAnswerSchema = z.object({
  questionId: z.string().uuid(),
  selected: ChoiceLabelSchema.nullable(),
  correct: z.boolean(),
  timeSpentSeconds: z.number().min(0).max(36000),
  answeredAt: isoDate,
});
export type PracticeAnswer = z.infer<typeof PracticeAnswerSchema>;

export const PracticeAttemptRecordSchema = z.object({
  id: z.string().uuid(),
  subject: SubjectCodeSchema.nullable(),
  difficulty: DifficultySchema.nullable(),
  types: z.array(QuestionTypeSchema).max(6),
  topics: z.array(z.string().max(20)).max(40),
  mode: z.enum(['random', 'topic', 'mastery', 'mistakes']),
  questionIds: z.array(z.string().uuid()).min(1).max(200),
  answers: z.array(PracticeAnswerSchema).max(200),
  status: z.enum(['in_progress', 'completed']),
  startedAt: isoDate,
  completedAt: isoDate.nullable().optional(),
  updatedAt: isoDate,
});
export type PracticeAttemptRecord = z.infer<typeof PracticeAttemptRecordSchema>;

export const BookmarkRecordSchema = z.object({
  id: z.string().uuid(),
  questionId: z.string().uuid(),
  note: z.string().max(1000).nullable().optional(),
  createdAt: isoDate,
  updatedAt: isoDate,
});
export type BookmarkRecord = z.infer<typeof BookmarkRecordSchema>;

export const MistakeRecordSchema = z.object({
  id: z.string().uuid(),
  questionId: z.string().uuid(),
  subject: SubjectCodeSchema,
  topic: z.string().max(20),
  lastSelected: ChoiceLabelSchema.nullable(),
  category: MistakeCategorySchema,
  occurrences: z.number().int().min(1),
  correctStreak: z.number().int().min(0),
  mastered: z.boolean(),
  lastSeenAt: isoDate,
  masteredAt: isoDate.nullable().optional(),
  updatedAt: isoDate,
});
export type MistakeRecord = z.infer<typeof MistakeRecordSchema>;

export const FormulaFavoriteRecordSchema = z.object({
  id: z.string().uuid(),
  formulaId: z.string().max(80),
  updatedAt: isoDate,
});
export type FormulaFavoriteRecord = z.infer<typeof FormulaFavoriteRecordSchema>;

export const ProfileRecordSchema = z.object({
  id: z.string().uuid(),
  displayName: z.string().max(80),
  school: z.string().max(120).nullable().optional(),
  targetExam: z.string().max(80).nullable().optional(),
  language: ExplanationLanguageSchema,
  theme: z.enum(['system', 'light', 'dark']),
  dailyGoal: z.number().int().min(1).max(500),
  defaultQuestionsPerSession: z.number().int().min(5).max(200),
  shuffleChoices: z.boolean(),
  updatedAt: isoDate,
});
export type ProfileRecord = z.infer<typeof ProfileRecordSchema>;

export const SYNC_ENTITIES = [
  'exam',
  'exam_session',
  'exam_answer',
  'practice_attempt',
  'bookmark',
  'mistake',
  'formula_favorite',
  'profile',
] as const;
export type SyncEntity = (typeof SYNC_ENTITIES)[number];

export const SYNC_RECORD_SCHEMAS: Record<SyncEntity, z.ZodType<{ id: string; updatedAt: string }>> = {
  exam: ExamRecordSchema,
  exam_session: ExamSessionRecordSchema,
  exam_answer: ExamAnswerRecordSchema,
  practice_attempt: PracticeAttemptRecordSchema,
  bookmark: BookmarkRecordSchema,
  mistake: MistakeRecordSchema,
  formula_favorite: FormulaFavoriteRecordSchema,
  profile: ProfileRecordSchema,
};

export const SyncMutationSchema = z.object({
  mutationId: z.string().uuid(),
  entity: z.enum(SYNC_ENTITIES),
  recordId: z.string().uuid(),
  op: z.enum(['upsert', 'delete']),
  data: z.unknown().optional(),
  updatedAt: isoDate,
  deviceId: z.string().max(80),
});
export type SyncMutation = z.infer<typeof SyncMutationSchema>;

export const SyncPushRequestSchema = z.object({
  mutations: z.array(SyncMutationSchema).min(1).max(500),
});

export type SyncPushStatus = 'applied' | 'duplicate' | 'stale' | 'rejected';
export interface SyncPushResult {
  mutationId: string;
  status: SyncPushStatus;
  error?: string;
  /** When stale, the newer server copy so the client can adopt it. */
  serverRecord?: { data: unknown; updatedAt: string; deleted: boolean } | null;
}

export interface SyncChange {
  entity: SyncEntity | 'question' | 'study_progress';
  recordId: string;
  data: unknown;
  updatedAt: string;
  deleted: boolean;
  /** Monotonic server sequence used as the pull cursor. */
  seq: number;
}

export interface SyncPullResponse {
  changes: SyncChange[];
  cursor: number;
  hasMore: boolean;
  serverTime: string;
}

export interface StudyProgressRecord {
  id: string;
  subject: string;
  topic: string;
  answered: number;
  correct: number;
  accuracy: number;
  mastery: MasteryLevel;
  lastStudiedAt: string | null;
  updatedAt: string;
}
export type MasteryLevel = 'not_started' | 'learning' | 'developing' | 'proficient' | 'mastered';
