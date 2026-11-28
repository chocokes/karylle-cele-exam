import { AI_QUESTION_LABEL, type Difficulty, type MistakeCategory, type QuestionType, type SubjectCode } from '../blueprint';
import { deterministicUuid, questionContentHash } from '../ids';
import { approxEqual, formatFixed, formatSig, tryEvaluate } from '../math/expression';
import { CHOICE_LABELS, type Choice, type Question, type Source } from '../schemas';

/* ------------------------------------------------------------------------------------------------ */
/* Seeded RNG (mulberry32)                                                                           */
/* ------------------------------------------------------------------------------------------------ */

export interface Rng {
  next(): number;
  int(min: number, max: number): number;
  /** Random value in [min, max] snapped to `step`. */
  range(min: number, max: number, step: number): number;
  pick<T>(items: readonly T[]): T;
  shuffle<T>(items: T[]): T[];
}

export function createRng(seed: number): Rng {
  let a = seed >>> 0 || 0x9e3779b9;
  const next = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const rng: Rng = {
    next,
    int: (min, max) => Math.floor(next() * (max - min + 1)) + min,
    range: (min, max, step) => {
      const n = Math.round((max - min) / step);
      const v = min + Math.floor(next() * (n + 1)) * step;
      return Math.round(v * 1e9) / 1e9;
    },
    pick: (items) => items[Math.floor(next() * items.length)],
    shuffle: (items) => {
      const arr = items.slice();
      for (let i = arr.length - 1; i > 0; i--) {
        const j = Math.floor(next() * (i + 1));
        [arr[i], arr[j]] = [arr[j], arr[i]];
      }
      return arr;
    },
  };
  return rng;
}

/* ------------------------------------------------------------------------------------------------ */
/* Template contract                                                                                 */
/* ------------------------------------------------------------------------------------------------ */

export interface Distractor {
  value: number | string;
  mistake: MistakeCategory;
  rationale: string;
}

export interface TemplateOutput {
  stem: string;
  formula: string;
  /** Numeric answer (formatted with `unit`) or a categorical answer string. */
  answer: number | string;
  unit?: string;
  /** Text placed before the number, e.g. "₱". */
  prefix?: string;
  /** Significant figures for numeric formatting (default 4). Ignored when `decimals` is set. */
  sig?: number;
  decimals?: number;
  /** Candidate wrong answers; three distinct ones are chosen. Provide at least three. */
  distractors: Distractor[];
  steps: string[];
  explanation: string;
  commonMistakes: string[];
  /** Arithmetic expression that evaluates to the numeric answer — used for deterministic verification. */
  expression?: string;
}

export interface QuestionTemplate {
  id: string;
  subject: SubjectCode;
  topic: string;
  subtopic: string;
  difficulty: Difficulty;
  type: QuestionType;
  learningObjective: string;
  estimatedTimeSeconds: number;
  sources: Source[];
  build(r: Rng): TemplateOutput;
}

/* ------------------------------------------------------------------------------------------------ */
/* Number helpers for authoring                                                                      */
/* ------------------------------------------------------------------------------------------------ */

/** Short display of an input value (no trailing zeros, thousands separators). */
export function n(v: number, sig = 5): string {
  return formatSig(v, sig);
}
export const f = formatFixed;
export const deg = (d: number) => (d * Math.PI) / 180;
export const sind = (d: number) => Math.sin(deg(d));
export const cosd = (d: number) => Math.cos(deg(d));
export const tand = (d: number) => Math.tan(deg(d));
export const GAMMA_W = 9.81; // kN/m³
export const G = 9.81; // m/s²

/* ------------------------------------------------------------------------------------------------ */
/* Instantiation                                                                                      */
/* ------------------------------------------------------------------------------------------------ */

export const SEED_TIMESTAMP = '2026-11-01T00:00:00.000Z';

export interface InstantiateOptions {
  /** ISO timestamp for createdAt/updatedAt. Defaults to SEED_TIMESTAMP for deterministic seed banks. */
  timestamp?: string;
  /** Override the difficulty label (template difficulty is used otherwise). */
  difficulty?: Difficulty;
}

export function formatAnswer(out: TemplateOutput, value: number | string): string {
  if (typeof value === 'string') return value;
  const body = out.decimals !== undefined ? formatFixed(value, out.decimals) : formatSig(value, out.sig ?? 4);
  const withPrefix = out.prefix ? `${out.prefix}${body}` : body;
  return out.unit ? `${withPrefix} ${out.unit}` : withPrefix;
}

export function instantiateTemplate(t: QuestionTemplate, seed: number, opts: InstantiateOptions = {}): Question {
  const r = createRng(hashSeed(t.id, seed));
  const out = t.build(r);
  const correctText = formatAnswer(out, out.answer);

  // Pick three distinct distractors (distinct text and not numerically equal to the answer).
  const used = new Set([correctText]);
  const picked: Distractor[] = [];
  const candidates = r.shuffle(out.distractors.slice());
  for (const d of candidates) {
    if (picked.length === 3) break;
    if (typeof d.value === 'number') {
      if (!Number.isFinite(d.value)) continue;
      if (typeof out.answer === 'number' && approxEqual(d.value, out.answer, 0.004)) continue;
      if (picked.some((p) => typeof p.value === 'number' && approxEqual(p.value as number, d.value as number, 0.004))) continue;
    }
    const text = formatAnswer(out, d.value);
    if (used.has(text)) continue;
    used.add(text);
    picked.push(d);
  }
  // Fallback distractors (only for numeric answers) if the template could not supply three distinct ones.
  const factors = [1.25, 0.8, 1.5, 0.5, 2, 0.75];
  for (const k of factors) {
    if (picked.length === 3 || typeof out.answer !== 'number') break;
    const v = out.answer * k;
    const text = formatAnswer(out, v);
    if (used.has(text)) continue;
    used.add(text);
    picked.push({ value: v, mistake: 'arithmetic', rationale: `An arithmetic slip that scales the result by ${k}.` });
  }
  if (picked.length < 3) throw new Error(`Template ${t.id} could not produce 3 distinct distractors`);

  const options = r.shuffle([
    { text: correctText, isCorrect: true, mistake: null as MistakeCategory | null, rationale: 'Correct answer.' },
    ...picked.map((d) => ({ text: formatAnswer(out, d.value), isCorrect: false, mistake: d.mistake, rationale: d.rationale })),
  ]);
  const choices: Choice[] = options.map((o, i) => ({
    label: CHOICE_LABELS[i],
    text: o.text,
    isCorrect: o.isCorrect,
    mistakeCategory: o.mistake,
    rationale: o.rationale,
  }));
  const correct = choices.find((c) => c.isCorrect)!.label;

  let deterministic: 'pass' | 'fail' | 'not_applicable' = 'not_applicable';
  if (out.expression && typeof out.answer === 'number') {
    const v = tryEvaluate(out.expression);
    deterministic = v !== null && approxEqual(v, out.answer, 1e-6) ? 'pass' : 'fail';
  }
  const ts = opts.timestamp ?? SEED_TIMESTAMP;
  return {
    id: deterministicUuid(`tpl:${t.id}:${seed}`),
    label: AI_QUESTION_LABEL,
    subject: t.subject,
    topic: t.topic,
    subtopic: t.subtopic,
    difficulty: opts.difficulty ?? t.difficulty,
    type: t.type,
    stem: out.stem,
    choices,
    correct,
    formula: out.formula,
    solution: { steps: out.steps, finalAnswer: correctText },
    explanation: out.explanation,
    commonMistakes: out.commonMistakes,
    learningObjective: t.learningObjective,
    estimatedTimeSeconds: t.estimatedTimeSeconds,
    sources: t.sources,
    validation: {
      status: deterministic === 'fail' ? 'flagged' : 'verified_deterministic',
      deterministic,
      gemini: 'not_run',
      checkedAt: ts,
      notes:
        deterministic === 'pass'
          ? 'Answer recomputed by the deterministic calculator.'
          : deterministic === 'fail'
            ? 'Deterministic recomputation did not match the stored answer.'
            : 'Answer key produced by a rule-based template (categorical answer).',
    },
    origin: 'template',
    templateId: t.id,
    templateSeed: seed,
    verificationExpression: out.expression ?? null,
    contentHash: questionContentHash(out.stem, choices.map((c) => c.text)),
    ownerId: null,
    createdAt: ts,
    updatedAt: ts,
  };
}

function hashSeed(id: string, seed: number): number {
  let h = 2166136261 ^ seed;
  for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619);
  return (h ^ (seed * 2654435761)) >>> 0;
}

/** Common source references (generic textbook/code citations — no invented clause numbers). */
export const SRC = {
  mechanics: { title: 'Engineering Mechanics — Statics (e.g., Hibbeler; Beer & Johnston)', detail: 'Equilibrium of particles and rigid bodies' },
  som: { title: 'Mechanics of Materials (e.g., Hibbeler; Gere & Goodno)', detail: 'Standard stress, deformation and deflection relations' },
  structures: { title: 'Structural Analysis (e.g., Hibbeler; Kassimali)', detail: 'Beam formulas for standard support and load cases' },
  nscp: { title: 'National Structural Code of the Philippines (NSCP 2015, Vol. 1)', detail: 'Strength design provisions (based on ACI 318-14 for concrete and AISC 360 for steel). Use the edition specified by PRC.' },
  aci: { title: 'ACI 318 — Building Code Requirements for Structural Concrete', detail: 'Basis of NSCP concrete provisions' },
  aisc: { title: 'AISC 360 — Specification for Structural Steel Buildings', detail: 'Basis of NSCP steel provisions' },
  astm: { title: 'ASTM C39 — Compressive Strength of Cylindrical Concrete Specimens', detail: 'Test method for concrete cylinders' },
  econ: { title: 'Engineering Economy (e.g., Blank & Tarquin; Sta. Maria)', detail: 'Interest, annuity and depreciation relations' },
  calculus: { title: 'Calculus (e.g., Stewart; Thomas)', detail: 'Differentiation, optimization and integration' },
  de: { title: 'Elementary Differential Equations (e.g., Zill; Boyce & DiPrima)', detail: 'First-order linear models' },
  stats: { title: 'Probability and Statistics for Engineers (e.g., Walpole; Montgomery)', detail: 'Descriptive statistics and discrete distributions' },
  numerical: { title: 'Numerical Methods for Engineers (e.g., Chapra & Canale)', detail: 'Root-finding methods' },
  physics: { title: 'University Physics (e.g., Young & Freedman)', detail: 'Kinematics and work-energy' },
  surveying: { title: 'Surveying (e.g., Wolf & Ghilani — Elementary Surveying; La Putt)', detail: 'Taping corrections, traverse and horizontal curves' },
  highway: { title: 'AASHTO — A Policy on Geometric Design of Highways and Streets; Garber & Hoel — Traffic and Highway Engineering', detail: 'Sight distance and traffic flow relations' },
  traffic: { title: 'Traffic and Highway Engineering (Garber & Hoel); Highway Capacity Manual', detail: 'Fundamental traffic flow relations' },
  estimating: { title: 'Construction estimating references (e.g., Fajardo — Simplified Construction Estimate)', detail: 'Quantity take-off practice; mix factors are given in the problem statement' },
  cm: { title: 'Construction Planning and Management (e.g., PMI PMBOK; Halpin)', detail: 'Critical path method and earned value management' },
  hydraulics: { title: 'Fluid Mechanics and Hydraulics (e.g., Gillesania; Streeter; Munson)', detail: 'Hydrostatics, continuity, energy and momentum relations' },
  water: { title: 'Water Supply and Sewerage (e.g., Steel & McGhee; Viessman)', detail: 'Water demand estimation' },
  geotech: { title: 'Principles of Geotechnical Engineering (Das & Sobhan)', detail: 'Phase relations, effective stress, consolidation, bearing capacity, earth pressure' },
  astmD2487: { title: 'ASTM D2487 — Unified Soil Classification System (USCS)', detail: 'Plasticity chart and A-line' },
} satisfies Record<string, Source>;
