import { describe, expect, it } from 'vitest';
import { prefixFactor, unitOf } from '../src/services/ai-validation.service';

describe('unit-aware deterministic check helpers', () => {
  it('reads units from choices and rescales SI prefixes only', () => {
    expect(unitOf('1.10 MN')).toBe('MN');
    expect(unitOf('45 kN·m')).toBe('kN·m');
    expect(prefixFactor('kN', 'MN')).toBeCloseTo(1e-3);
    expect(prefixFactor('mm', 'm')).toBeCloseTo(1e-3);
    expect(prefixFactor('kPa', 'MPa')).toBeCloseTo(1e-3);
    expect(prefixFactor('m', 'm')).toBe(1);
    expect(prefixFactor('kN·m', 'kN')).toBe(1);
    expect(prefixFactor('min', 'in')).toBe(1);
    expect(prefixFactor(null, 'kN')).toBe(1);
  });
});
