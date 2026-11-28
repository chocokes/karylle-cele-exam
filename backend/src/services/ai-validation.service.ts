import {
  AI_QUESTION_LABEL,
  GeminiReviewSchema,
  SUBJECT_MAP,
  approxEqual,
  parseNumericChoice,
  questionContentHash,
  tryEvaluate,
  uuidv4,
  type AiGeneratedQuestion,
  type GeminiReview,
  type Question,
  type QuestionValidation,
  type SubjectCode,
} from '@karylle/shared';
import type { DbClient } from '../db/pool';
import { AiProviderError } from './ai-errors';
import type { AiProviderService } from './ai-provider.service';
import { verificationMessages } from './ai-prompts';

export interface DeterministicResult {
  status: 'pass' | 'fail' | 'not_applicable';
  computed: number | null;
  detail: string;
  /** True when the only discrepancy is a factor of 1000ⁿ (a unit-prefix presentation mismatch). */
  scaleOnly?: boolean;
}

function isPowerOf1000Ratio(a: number, b: number): boolean {
  if (!a || !b) return false;
  const r = Math.abs(a / b);
  return [1e3, 1e6, 1e-3, 1e-6].some((f) => Math.abs(r / f - 1) < 0.015);
}

/** Converts a Groq payload into a Question and runs structural checks. Throws on unrecoverable problems. */
export function toQuestion(raw: AiGeneratedQuestion, subject: SubjectCode, fallbackTopic: string, ownerId: string, nowIso: string): Question {
  const labels = raw.choices.map((c) => c.label);
  if (new Set(labels).size !== 4) throw new Error('choices must use four distinct labels A–D');
  if (new Set(raw.choices.map((c) => c.text.trim().toLowerCase())).size !== 4) throw new Error('choices must be distinct');
  const validTopic = SUBJECT_MAP[subject].topics.some((t) => t.code === raw.topic) ? raw.topic : fallbackTopic;
  const ordered = ['A', 'B', 'C', 'D'].map((l) => raw.choices.find((c) => c.label === l)!);
  const choices = ordered.map((c) => ({
    label: c.label,
    text: c.text.trim(),
    isCorrect: c.label === raw.correct,
    mistakeCategory: c.label === raw.correct ? null : (c.mistake_category ?? 'conceptual'),
    rationale: c.label === raw.correct ? 'Correct answer.' : (c.rationale ?? null),
  }));
  return {
    id: uuidv4(),
    label: AI_QUESTION_LABEL,
    subject,
    topic: validTopic,
    subtopic: raw.subtopic,
    difficulty: raw.difficulty,
    type: raw.type,
    stem: raw.stem.trim(),
    choices,
    correct: raw.correct,
    formula: raw.formula,
    solution: { steps: raw.solution_steps, finalAnswer: raw.final_answer },
    explanation: raw.explanation,
    commonMistakes: raw.common_mistakes,
    learningObjective: raw.learning_objective,
    estimatedTimeSeconds: raw.estimated_time_seconds,
    sources: raw.sources,
    validation: { status: 'pending', deterministic: 'not_run', gemini: 'not_run', checkedAt: null, notes: null },
    origin: 'groq',
    templateId: null,
    templateSeed: null,
    verificationExpression: raw.verification?.expression ?? null,
    contentHash: questionContentHash(raw.stem, choices.map((c) => c.text)),
    ownerId,
    createdAt: nowIso,
    updatedAt: nowIso,
  };
}

/**
 * Deterministic check: evaluates the generator's arithmetic expression with the app's own safe evaluator and
 * confirms it matches (a) the stated expected value and (b) the numeric value of the keyed choice — and that no
 * other choice matches better.
 */
const SI_PREFIX: Record<string, number> = { G: 1e9, M: 1e6, k: 1e3, c: 1e-2, m: 1e-3, 'µ': 1e-6, u: 1e-6 };

/** Unit text after the number in a choice, e.g. "1.10 MN" → "MN", "45 kN·m" → "kN·m". */
export function unitOf(text: string): string {
  const m = /-?[\d.,]+(?:\s*(?:×|x)\s*10\^?\{?-?\d+\}?)?\s*([^\s(]+)/.exec(text.replace(/−/g, '-'));
  return m ? m[1].trim() : '';
}

function splitPrefix(unit: string): [number, string] {
  if (unit.length > 1 && SI_PREFIX[unit[0]] !== undefined && /^[A-Za-zΩ]/.test(unit.slice(1)) && !/^(min|mol|mph)$/.test(unit)) {
    return [SI_PREFIX[unit[0]], unit.slice(1)];
  }
  return [1, unit];
}

/**
 * Factor converting a value expressed in `from` into `to` when the units differ only by an SI prefix
 * (kN → MN, mm → m, kPa → MPa). Returns 1 when the units are equal or unrelated.
 */
export function prefixFactor(from: string | undefined | null, to: string): number {
  if (!from || !to || from === to) return 1;
  const [fa, fb] = splitPrefix(from);
  const [ta, tb] = splitPrefix(to);
  return fb && fb === tb ? fa / ta : 1;
}

export function deterministicCheck(q: Question, expectedValue?: number | null, expressionUnit?: string | null): DeterministicResult {
  if (!q.verificationExpression) return { status: 'not_applicable', computed: null, detail: 'No verification expression (conceptual item).' };
  let computed = tryEvaluate(q.verificationExpression);
  if (computed === null) return { status: 'fail', computed: null, detail: `Expression could not be evaluated: ${q.verificationExpression}` };
  if (expectedValue != null && !approxEqual(computed, expectedValue, 0.01)) {
    return { status: 'fail', computed, detail: `Expression evaluates to ${computed}, generator expected ${expectedValue}.`, scaleOnly: isPowerOf1000Ratio(computed, expectedValue) };
  }
  const keyed = q.choices.find((c) => c.isCorrect)!;
  // The generator may compute in kN while the choices are written in MN (etc.): rescale by the SI prefix only.
  const computedRaw = computed;
  const factor = prefixFactor(expressionUnit, unitOf(keyed.text));
  computed = computedRaw * factor;
  const keyedValue = parseNumericChoice(keyed.text);
  if (keyedValue === null) return { status: 'fail', computed, detail: `Keyed choice "${keyed.text}" has no numeric value to compare.` };
  if (!approxEqual(keyedValue, computed, 0.015)) {
    const better = q.choices.find((c) => !c.isCorrect && (() => { const v = parseNumericChoice(c.text); return v !== null && approxEqual(v, computed, 0.015); })());
    return {
      status: 'fail',
      computed,
      detail: `Computed ${computed} does not match keyed choice ${keyed.label} (${keyed.text})${better ? `; it matches choice ${better.label} instead` : ''}.`,
      scaleOnly: !better && isPowerOf1000Ratio(computed, keyedValue),
    };
  }
  const clash = q.choices.find((c) => !c.isCorrect && (() => { const v = parseNumericChoice(c.text); return v !== null && approxEqual(v, computed, 0.002); })());
  if (clash) return { status: 'fail', computed, detail: `Choice ${clash.label} has the same value as the answer.` };
  return {
    status: 'pass',
    computed,
    detail: `Recomputed ${computedRaw}${expressionUnit ? ` ${expressionUnit}` : ''}${factor !== 1 ? ` (= ${computed} ${unitOf(keyed.text)})` : ''} matches choice ${keyed.label}.`,
  };
}

const CRITICAL = ['mathematical_correctness', 'formula_selection', 'unit_consistency', 'dimensional_consistency', 'correct_answer'] as const;

/** Combines the deterministic check and the Gemini review into a validation status. */
export function decideStatus(det: DeterministicResult, review: GeminiReview | null, keyed: string, geminiError?: string): QuestionValidation {
  const now = new Date().toISOString();
  if (det.status === 'fail' && det.scaleOnly && review && review.agrees_with_key && review.independent_answer === keyed && review.checks.correct_answer === 'pass') {
    return {
      status: 'needs_review',
      deterministic: 'fail',
      gemini: 'agree',
      checkedAt: now,
      notes: `Gemini independently agrees with the key; the calculator result differs only by a unit prefix (×1000): ${det.detail}`,
    };
  }
  if (det.status === 'fail') {
    return { status: 'flagged', deterministic: 'fail', gemini: review ? (review.agrees_with_key ? 'agree' : 'disagree') : geminiError ? 'unavailable' : 'not_run', checkedAt: now, notes: `Deterministic check failed: ${det.detail}` };
  }
  if (!review) {
    return {
      status: 'pending',
      deterministic: det.status,
      gemini: geminiError ? 'unavailable' : 'not_run',
      checkedAt: now,
      notes: geminiError ? `Gemini verification unavailable (${geminiError}). Needs independent verification.` : 'Awaiting independent verification.',
    };
  }
  const disagrees = !review.agrees_with_key || (review.independent_answer !== null && review.independent_answer !== keyed) || review.checks.correct_answer === 'fail';
  if (disagrees) {
    return {
      status: 'flagged',
      deterministic: det.status,
      gemini: 'disagree',
      checkedAt: now,
      notes: `Gemini disagrees with the answer key (Gemini: ${review.independent_answer ?? 'none'}, key: ${keyed}). ${review.issues.join(' ')}`.trim(),
    };
  }
  const criticalFail = CRITICAL.some((k) => review.checks[k] === 'fail');
  if (criticalFail) {
    return { status: 'flagged', deterministic: det.status, gemini: 'disagree', checkedAt: now, notes: `Gemini found errors: ${review.issues.join(' ')}`.trim() };
  }
  const anyFail = Object.values(review.checks).some((v) => v === 'fail');
  const criticalUncertain = CRITICAL.some((k) => review.checks[k] === 'uncertain');
  if (anyFail || criticalUncertain || review.confidence < 0.6) {
    return {
      status: 'needs_review',
      deterministic: det.status,
      gemini: 'uncertain',
      checkedAt: now,
      notes: `Gemini agrees with the key but raised concerns (confidence ${review.confidence}): ${review.issues.join(' ')}`.trim(),
    };
  }
  return { status: 'verified', deterministic: det.status, gemini: 'agree', checkedAt: now, notes: `Independently verified by Gemini (confidence ${review.confidence}).` };
}

export class AiValidationService {
  constructor(private ai: AiProviderService) {}

  async geminiReview(q: Question, userId: string | null): Promise<{ review: GeminiReview | null; model?: string; error?: string }> {
    try {
      const r = await this.ai.completeJson('quality_verification', verificationMessages(q), GeminiReviewSchema, userId);
      return { review: r.data, model: r.model };
    } catch (err) {
      const code = err instanceof AiProviderError ? err.code : (err as Error).message.slice(0, 120);
      return { review: null, error: code };
    }
  }

  /** Full verification pipeline. Writes validation logs when a db client is given. */
  async verify(q: Question, userId: string | null, db?: DbClient, expectedValue?: number | null, expressionUnit?: string | null): Promise<{ validation: QuestionValidation; review: GeminiReview | null; deterministic: DeterministicResult }> {
    const det = q.origin === 'template' ? { status: 'pass' as const, computed: null, detail: 'Template question (deterministic).' } : deterministicCheck(q, expectedValue, expressionUnit);
    const { review, model, error } = await this.geminiReview(q, userId);
    const validation = decideStatus(det, review, q.correct, error);
    if (db) {
      await db.query(
        `insert into question_validation_logs (question_id, validator, status, agrees, model, details, created_by) values ($1,'deterministic',$2,$3,null,$4,$5)`,
        [q.id, det.status, det.status === 'not_applicable' ? null : det.status === 'pass', JSON.stringify(det), userId],
      );
      await db.query(
        `insert into question_validation_logs (question_id, validator, status, agrees, model, details, created_by) values ($1,'gemini',$2,$3,$4,$5,$6)`,
        [q.id, review ? validation.gemini : 'unavailable', review ? validation.gemini === 'agree' : null, model ?? null, JSON.stringify(review ?? { error }), userId],
      );
    }
    return { validation, review, deterministic: det };
  }
}
