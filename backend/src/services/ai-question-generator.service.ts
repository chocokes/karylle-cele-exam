import {
  AiGeneratedBatchSchema,
  QUESTION_TYPES,
  SUBJECT_MAP,
  textSimilarity,
  type GenerateQuestionsRequest,
  type Question,
} from '@karylle/shared';
import type { Db } from '../db/pool';
import { existingHashes, getQuestion, updateValidation, upsertQuestion } from '../db/question-repo';
import type { Logger } from '../utils/logger';
import type { AiProviderService } from './ai-provider.service';
import { generationMessages } from './ai-prompts';
import { AiValidationService, deterministicCheck, toQuestion } from './ai-validation.service';

export interface GenerationSummary {
  batchId: string;
  requested: number;
  generated: number;
  verified: number;
  flagged: number;
  needsReview: number;
  pending: number;
  rejected: number;
  duplicates: number;
  provider: string | null;
  fallbackUsed: boolean;
  errors: string[];
}

const CHUNK = 5;
const NEAR_DUPLICATE = 0.85;

export class AiQuestionGeneratorService {
  private validator: AiValidationService;
  constructor(
    private db: Db,
    private ai: AiProviderService,
    private log?: Logger,
  ) {
    this.validator = new AiValidationService(ai);
  }

  async generate(userId: string, req: GenerateQuestionsRequest): Promise<{ summary: GenerationSummary; questions: Question[] }> {
    const subject = SUBJECT_MAP[req.subject];
    const topics = req.topic ? subject.topics.filter((t) => t.code === req.topic) : subject.topics;
    if (!topics.length) throw new Error(`Unknown topic ${req.topic} for ${req.subject}`);
    const types = req.types?.length ? req.types : ([...QUESTION_TYPES] as typeof QUESTION_TYPES[number][]);
    const batch = await this.db.query(
      `insert into ai_generated_batches (user_id, subject_code, topic_code, difficulty, question_types, requested_count)
       values ($1,$2,$3,$4,$5,$6) returning id`,
      [userId, req.subject, req.topic ?? null, req.difficulty, types, req.count],
    );
    const batchId: string = batch.rows[0].id;
    const summary: GenerationSummary = {
      batchId,
      requested: req.count,
      generated: 0,
      verified: 0,
      flagged: 0,
      needsReview: 0,
      pending: 0,
      rejected: 0,
      duplicates: 0,
      provider: null,
      fallbackUsed: false,
      errors: [],
    };
    const known = await existingHashes(this.db, userId, req.subject);
    const hashes = new Set(known.map((k) => k.hash));
    const stems = known.filter((k) => !req.topic || k.topic === req.topic).map((k) => k.stem);
    const stored: Question[] = [];
    let remaining = req.count;
    let attempts = 0;
    let model: string | null = null;
    while (remaining > 0 && attempts < Math.ceil(req.count / CHUNK) + 2) {
      attempts++;
      const n = Math.min(CHUNK, remaining);
      try {
        const res = await this.ai.completeJson(
          'question_generation',
          generationMessages({ subject: req.subject, topics, difficulty: req.difficulty, types, count: n, avoidStems: stems.slice(-15) }),
          AiGeneratedBatchSchema,
          userId,
        );
        summary.provider = res.provider;
        summary.fallbackUsed ||= res.fallbackUsed;
        model = res.model;
        const accepted: { q: Question; expected: number | null; unit: string | null }[] = [];
        for (const raw of res.data.questions.slice(0, n)) {
          let q: Question;
          try {
            q = toQuestion(raw, req.subject, topics[0].code, userId, new Date().toISOString());
            if (res.provider === 'gemini') q.origin = 'gemini';
          } catch (e) {
            summary.rejected++;
            summary.errors.push(`Rejected malformed question: ${(e as Error).message}`);
            continue;
          }
          if (hashes.has(q.contentHash) || stems.some((s) => textSimilarity(s, q.stem) >= NEAR_DUPLICATE)) {
            summary.duplicates++;
            continue;
          }
          const ins = await upsertQuestion(this.db, q, { ownerId: userId, batchId });
          if (ins === 'duplicate') {
            summary.duplicates++;
            continue;
          }
          hashes.add(q.contentHash);
          stems.push(q.stem);
          summary.generated++;
          remaining--;
          accepted.push({ q, expected: raw.verification?.expected_value ?? null, unit: raw.verification?.unit ?? null });
        }
        // Independent verification of the chunk runs in parallel (Gemini reasoning calls are slow).
        await Promise.all(
          accepted.map(async ({ q, expected, unit }) => {
            let validation: Question['validation'];
            if (!req.verify) {
              const det = deterministicCheck(q, expected, unit);
              validation = { status: det.status === 'fail' ? 'flagged' : 'pending', deterministic: det.status, gemini: 'not_run', notes: det.detail };
            } else if (res.provider === 'gemini') {
              // Independent verification must not be done by the provider that generated the item.
              validation = { ...q.validation, status: 'needs_review', notes: 'Generated by the fallback provider (Gemini); independent Gemini verification is not meaningful — needs human review or a Groq-generated replacement.' };
            } else {
              validation = (await this.validator.verify(q, userId, this.db, expected, unit)).validation;
            }
            await updateValidation(this.db, q.id, validation, new Date().toISOString());
          }),
        );
        for (const { q } of accepted) {
          const fresh = await getQuestion(this.db, q.id, userId);
          if (!fresh) continue;
          stored.push(fresh);
          const s = fresh.validation.status;
          if (s === 'verified' || s === 'verified_deterministic') summary.verified++;
          else if (s === 'flagged') summary.flagged++;
          else if (s === 'needs_review') summary.needsReview++;
          else summary.pending++;
        }
      } catch (err) {
        const msg = (err as Error).message;
        summary.errors.push(msg);
        this.log?.warn({ batchId, err: msg }, 'generation chunk failed');
        // Stop early when providers are unavailable rather than burning retries.
        if (/not_configured|not set|HTTP 401|HTTP 403/i.test(msg) || (err as any).code === 'not_configured') break;
      }
    }
    const status = summary.generated === 0 ? 'failed' : summary.generated < req.count ? 'partial' : 'completed';
    await this.db.query(
      `update ai_generated_batches set generated_count=$2, verified_count=$3, flagged_count=$4, rejected_count=$5, duplicate_count=$6,
         status=$7, provider=$8, model=$9, error=$10, completed_at=now() where id=$1`,
      [batchId, summary.generated, summary.verified, summary.flagged, summary.rejected, summary.duplicates, status, summary.provider, model, summary.errors.join(' | ').slice(0, 2000) || null],
    );
    return { summary, questions: stored };
  }
}
