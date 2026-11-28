import { describe, expect, it } from 'vitest';
import { mathToPlain, parseMath, richToPlain, splitInlineMath } from '../src';

describe('math markup', () => {
  it('parses fractions, scripts and symbols', () => {
    const nodes = parseMath('M_{max} = \\frac{wL^2}{8}');
    expect(nodes[0]).toEqual({ k: 'text', v: 'M' });
    expect(nodes[1]).toEqual({ k: 'sub', c: [{ k: 'text', v: 'max' }] });
    expect(nodes.some((n) => n.k === 'frac')).toBe(true);
    expect(mathToPlain('M_{max} = \\frac{wL^2}{8}')).toBe('Mₘₐₓ = wL²/8');
    expect(mathToPlain('\\sigma = \\frac{P}{A}')).toBe('σ = P/A');
    expect(mathToPlain('\\sqrt{2gh}')).toBe('√(2gh)');
  });
  it('is lenient with short word subscripts', () => {
    expect(mathToPlain('q_ult')).toBe('qᵤₗₜ');
    expect(mathToPlain('γ_w')).toBe('γ_w');
    expect(mathToPlain('x_1 + x_2')).toBe('x₁ + x₂');
  });
  it('splits inline math', () => {
    expect(splitInlineMath('Find $x^2$ now')).toEqual([
      { math: false, v: 'Find ' },
      { math: true, v: 'x^2' },
      { math: false, v: ' now' },
    ]);
    expect(richToPlain('Cost is \\$5 and $a^2$')).toBe('Cost is $5 and a²');
  });
});

describe('model-written math', () => {
  it('normalizes \( \) delimiters, \rm and bare Greek words', async () => {
    const { normalizeMathDelimiters, richToPlain, mathToPlain } = await import('../src');
    expect(normalizeMathDelimiters('span \\(L = 6\\;{\\rm m}\\) and \\[M = \\frac{wL^2}{8}\\]')).toBe('span $L = 6\\;{\\rm m}$ and $$M = \\frac{wL^2}{8}$$');
    expect(richToPlain('span \\(L = 6\\;{\\rm m}\\)')).toBe('span L = 6 m');
    expect(mathToPlain("gamma' = gamma_{sat} - gamma_w")).toBe("γ' = γₛₐₜ - γ_w");
  });
});
