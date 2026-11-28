import { describe, expect, it } from 'vitest';
import { approxEqual, evaluateExpression, formatSig, parseNumericChoice, tryEvaluate } from '../src';

describe('safe expression evaluator', () => {
  it('evaluates arithmetic with precedence and powers', () => {
    expect(evaluateExpression('10*6^2/8')).toBe(45);
    expect(evaluateExpression('-2^2')).toBe(-4);
    expect(evaluateExpression('2^3^2')).toBe(512);
    expect(evaluateExpression('(1+2)*(3+4)')).toBe(21);
  });
  it('supports functions, constants and implicit multiplication', () => {
    expect(evaluateExpression('sqrt(16)+abs(-3)')).toBe(7);
    expect(evaluateExpression('2pi')).toBeCloseTo(2 * Math.PI);
    expect(evaluateExpression('sind(30)')).toBeCloseTo(0.5);
    expect(evaluateExpression('comb(5,2)')).toBe(10);
    expect(evaluateExpression('max(1.4*20, 1.2*20+1.6*10)')).toBe(40);
    expect(evaluateExpression('16*2*10^6/(π*50^3)')).toBeCloseTo((16 * 2e6) / (Math.PI * 125000));
  });
  it('rejects unsafe or malformed input', () => {
    expect(() => evaluateExpression('process.exit()')).toThrow();
    expect(() => evaluateExpression('constructor')).toThrow();
    expect(() => evaluateExpression('1+')).toThrow();
    expect(tryEvaluate('alert(1)')).toBeNull();
    expect(tryEvaluate('1/0')).toBeNull();
  });
  it('parses numeric choices', () => {
    expect(parseNumericChoice('45 kN·m')).toBe(45);
    expect(parseNumericChoice('₱12,345.67')).toBe(12345.67);
    expect(parseNumericChoice('−3.5 m')).toBe(-3.5);
    expect(parseNumericChoice('2.5 × 10^4 Pa')).toBe(25000);
    expect(parseNumericChoice('CL — lean clay')).toBeNull();
  });
  it('formats significant figures', () => {
    expect(formatSig(45)).toBe('45');
    expect(formatSig(0.028816, 4)).toBe('0.02882');
    expect(formatSig(2467401.1, 4)).toBe('2,467,000');
    expect(approxEqual(100, 100.5, 0.01)).toBe(true);
    expect(approxEqual(100, 102, 0.01)).toBe(false);
  });
});
