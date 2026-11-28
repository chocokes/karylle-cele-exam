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
