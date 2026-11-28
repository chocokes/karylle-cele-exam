import { describe, expect, it } from 'vitest';
import {
  ALL_TEMPLATES,
  ALL_TOPICS,
  QuestionSchema,
  approxEqual,
  buildSeedBank,
  evaluateExpression,
  generateTemplateQuestions,
  instantiateTemplate,
  parseNumericChoice,
  similarTemplateQuestion,
} from '../src';

const SEEDS = Array.from({ length: 60 }, (_, i) => i + 1);

describe('deterministic question templates', () => {
  it('has a healthy number of templates', () => {
    expect(ALL_TEMPLATES.length).toBeGreaterThanOrEqual(55);
    expect(new Set(ALL_TEMPLATES.map((t) => t.id)).size).toBe(ALL_TEMPLATES.length);
  });

  for (const t of ALL_TEMPLATES) {
    it(`${t.id} produces valid, self-consistent questions`, () => {
      for (const seed of SEEDS) {
        const q = instantiateTemplate(t, seed);
        QuestionSchema.parse(q);
        // four distinct choices, exactly one correct, and the key points at it
        expect(new Set(q.choices.map((c) => c.text)).size).toBe(4);
        expect(q.choices.filter((c) => c.isCorrect)).toHaveLength(1);
        expect(q.choices.find((c) => c.isCorrect)!.label).toBe(q.correct);
        // every wrong choice carries a mistake category and rationale (Learn From My Mistakes)
        for (const c of q.choices.filter((c) => !c.isCorrect)) {
          expect(c.mistakeCategory).toBeTruthy();
          expect(c.rationale?.length).toBeGreaterThan(10);
        }
        const blob = JSON.stringify(q);
        expect(blob).not.toMatch(/NaN|undefined|Infinity/);
        if (q.verificationExpression) {
          // deterministic recomputation must pass and match the displayed correct choice
          expect(q.validation.deterministic).toBe('pass');
          const value = evaluateExpression(q.verificationExpression);
          const shown = parseNumericChoice(q.choices.find((c) => c.isCorrect)!.text);
          expect(shown).not.toBeNull();
          const tol = Math.max(Math.abs(value) * 0.003, 0.006);
          expect(Math.abs(shown! - value)).toBeLessThanOrEqual(tol);
          // no distractor may display (numerically) the same value as the answer
          for (const c of q.choices.filter((c) => !c.isCorrect)) {
            const v = parseNumericChoice(c.text);
            if (v !== null) expect(approxEqual(v, value, 0.002)).toBe(false);
          }
        }
      }
    });
  }

  it('is reproducible and varies with the seed', () => {
    const t = ALL_TEMPLATES[0];
    expect(instantiateTemplate(t, 5)).toEqual(instantiateTemplate(t, 5));
    expect(instantiateTemplate(t, 5).id).not.toBe(instantiateTemplate(t, 6).id);
  });

  it('reproduces the spec example (6 m span, 10 kN/m → 45 kN·m)', () => {
    expect(evaluateExpression('10*6^2/8')).toBe(45);
  });

  it('generates similar questions with different values', () => {
    const q = instantiateTemplate(ALL_TEMPLATES[0], 3);
    const s = similarTemplateQuestion(q, 99)!;
    expect(s.templateId).toBe(q.templateId);
    expect(s.id).not.toBe(q.id);
  });

  it('filters by subject/topic and falls back when filters are too narrow', () => {
    const qs = generateTemplateQuestions({ subject: 'HGE', topics: ['GE-BC'] }, 4, 10);
    expect(qs).toHaveLength(4);
    expect(qs.every((q) => q.topic === 'GE-BC')).toBe(true);
    const fallback = generateTemplateQuestions({ subject: 'SAD', topics: ['SAD-PSC'], types: ['computational'] }, 2, 1);
    expect(fallback.length).toBe(2);
  });
});

describe('seed bank', () => {
  const bank = buildSeedBank();
  it('has unique ids and content hashes', () => {
    expect(new Set(bank.map((q) => q.id)).size).toBe(bank.length);
    expect(new Set(bank.map((q) => q.contentHash)).size).toBe(bank.length);
  });
  it('covers every official coverage topic', () => {
    const covered = new Set(bank.map((q) => q.topic));
    const missing = ALL_TOPICS.filter((t) => !covered.has(t.code)).map((t) => t.code);
    expect(missing).toEqual([]);
  });
  it('labels every question as an original AI-generated practice question', () => {
    expect(bank.every((q) => q.label === 'ORIGINAL AI-GENERATED PRACTICE QUESTION')).toBe(true);
  });
});
