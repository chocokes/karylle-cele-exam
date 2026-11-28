import { describe, expect, it } from 'vitest';
import type { GeminiReview, Question } from '@karylle/shared';
import { extractJson, fixLatexControlChars, repairJsonBackslashes } from '../src/services/ai-provider.service';
import { decideStatus, deterministicCheck } from '../src/services/ai-validation.service';
import { GroqService } from '../src/services/groq.service';

describe('model output repair', () => {
  it('repairs unescaped LaTeX backslashes so the JSON parses', () => {
    const bad = '{"formula": "M = \\frac{wL^2}{8}", "note": "\\gamma_w and \\theta"}';
    expect(() => JSON.parse(bad)).toThrow();
    const fixed = JSON.parse(repairJsonBackslashes(bad));
    expect(fixed.formula).toBe('M = \\frac{wL^2}{8}');
    expect(fixed.note).toBe('\\gamma_w and \\theta');
  });

  it('restores LaTeX commands that JSON turned into control characters', () => {
    // "\frac" and "\theta" with single backslashes are *valid* JSON (\f, \t escapes) but corrupt the text.
    const parsed = JSON.parse('{"f": "\\frac{a}{b} and \\theta"}');
    expect(parsed.f.charCodeAt(0)).toBe(12);
    expect(fixLatexControlChars(parsed).f).toBe('\\frac{a}{b} and \\theta');
    expect((extractJson('Sure! ```json\n{"f": "\\frac{1}{2}"}\n```') as any).f).toBe('\\frac{1}{2}');
    // ordinary newlines in prose are untouched
    expect(fixLatexControlChars({ s: 'line one\nline two' }).s).toBe('line one\nline two');
  });

  it("recovers Groq's failed_generation instead of failing", async () => {
    const fake = async () =>
      new Response(JSON.stringify({ error: { message: 'Failed to generate JSON.', failed_generation: '{"a": "\\frac{1}{2}"}' } }), { status: 400 });
    const groq = new GroqService({ groq: { apiKey: 'k', model: 'openai/gpt-oss-120b', fastModel: 'x', baseUrl: 'https://api.groq.com/openai/v1' }, gemini: { apiKey: '', model: '', models: [], modelTimeoutMs: 1000, baseUrl: '', apiStyle: 'openai' }, timeoutMs: 5000, maxRetries: 0 }, fake);
    const r = await groq.complete({ messages: [{ role: 'user', content: 'x' }], temperature: 0, maxTokens: 10, json: true });
    expect((extractJson(r.text) as any).a).toBe('\\frac{1}{2}');
  });
});

describe('unit-prefix mismatches', () => {
  const q = {
    choices: [
      { label: 'A', text: '86.1 kN·m', isCorrect: true },
      { label: 'B', text: '43.0 kN·m', isCorrect: false },
      { label: 'C', text: '172 kN·m', isCorrect: false },
      { label: 'D', text: '21.5 kN·m', isCorrect: false },
    ],
    correct: 'A',
    verificationExpression: '86062.5',
  } as unknown as Question;
  const agree: GeminiReview = {
    independent_answer: 'A',
    agrees_with_key: true,
    checks: { mathematical_correctness: 'pass', formula_selection: 'pass', unit_consistency: 'pass', dimensional_consistency: 'pass', correct_answer: 'pass', explanation_consistency: 'pass', clarity: 'pass', choice_quality: 'pass', ambiguity: 'pass', engineering_relevance: 'pass' },
    issues: [],
    confidence: 0.9,
  };
  it('a ×1000-only mismatch needs review when Gemini agrees, and stays flagged when it disagrees', () => {
    const det = deterministicCheck(q, null);
    expect(det.status).toBe('fail');
    expect(det.scaleOnly).toBe(true);
    expect(decideStatus(det, agree, 'A').status).toBe('needs_review');
    expect(decideStatus(det, { ...agree, agrees_with_key: false, independent_answer: 'B' }, 'A').status).toBe('flagged');
  });
  it('a stated unit lets the calculator rescale (kN·m vs N·m is not rescaled, kN vs MN is)', () => {
    const mn = { ...q, choices: q.choices.map((c) => ({ ...c, text: c.text.replace('kN·m', 'MN') })), verificationExpression: '86.1*1000' } as unknown as Question;
    expect(deterministicCheck(mn, null, 'kN').status).toBe('pass');
  });
});
