/**
 * Safe arithmetic expression evaluator (no eval / Function).
 * Used to deterministically re-compute the numeric answer of computational questions.
 *
 * Grammar:  expr  := term (('+'|'-') term)*
 *           term  := unary (('*'|'/') unary | implicit-multiplication)*
 *           unary := ('+'|'-') unary | power
 *           power := primary ('^' unary)?
 *           primary := number | constant | func '(' expr (',' expr)* ')' | '(' expr ')'
 * Trig functions use radians; use sind/cosd/tand/asind/acosd/atand for degrees.
 */

const FUNCTIONS: Record<string, (...a: number[]) => number> = {
  sqrt: Math.sqrt,
  cbrt: Math.cbrt,
  abs: Math.abs,
  exp: Math.exp,
  ln: Math.log,
  log: Math.log10,
  log10: Math.log10,
  log2: Math.log2,
  sin: Math.sin,
  cos: Math.cos,
  tan: Math.tan,
  asin: Math.asin,
  acos: Math.acos,
  atan: Math.atan,
  atan2: Math.atan2,
  sinh: Math.sinh,
  cosh: Math.cosh,
  tanh: Math.tanh,
  sind: (d) => Math.sin((d * Math.PI) / 180),
  cosd: (d) => Math.cos((d * Math.PI) / 180),
  tand: (d) => Math.tan((d * Math.PI) / 180),
  asind: (x) => (Math.asin(x) * 180) / Math.PI,
  acosd: (x) => (Math.acos(x) * 180) / Math.PI,
  atand: (x) => (Math.atan(x) * 180) / Math.PI,
  min: Math.min,
  max: Math.max,
  pow: Math.pow,
  round: Math.round,
  floor: Math.floor,
  ceil: Math.ceil,
  fact: (n) => {
    if (n < 0 || n > 170 || !Number.isInteger(n)) return NaN;
    let r = 1;
    for (let i = 2; i <= n; i++) r *= i;
    return r;
  },
  comb: (n, k) => {
    if (k < 0 || k > n) return 0;
    let r = 1;
    for (let i = 1; i <= k; i++) r = (r * (n - k + i)) / i;
    return r;
  },
};

const CONSTANTS: Record<string, number> = { pi: Math.PI, e: Math.E, g: 9.81 };

type Tok = { t: 'num'; v: number } | { t: 'id'; v: string } | { t: 'op'; v: string };

function tokenize(src: string): Tok[] {
  const s = src.replace(/×|·/g, '*').replace(/÷/g, '/').replace(/π/g, 'pi').replace(/−/g, '-').replace(/\*\*/g, '^');
  const out: Tok[] = [];
  let i = 0;
  while (i < s.length) {
    const c = s[i];
    if (/\s/.test(c)) {
      i++;
      continue;
    }
    if (/[0-9.]/.test(c)) {
      const m = /^(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?/.exec(s.slice(i));
      if (!m) throw new Error(`Bad number at ${i}`);
      out.push({ t: 'num', v: parseFloat(m[0]) });
      i += m[0].length;
      continue;
    }
    if (/[A-Za-z_]/.test(c)) {
      const m = /^[A-Za-z_][A-Za-z_0-9]*/.exec(s.slice(i))!;
      out.push({ t: 'id', v: m[0] });
      i += m[0].length;
      continue;
    }
    if ('+-*/^(),'.includes(c)) {
      out.push({ t: 'op', v: c });
      i++;
      continue;
    }
    throw new Error(`Unexpected character "${c}"`);
  }
  return out;
}

export function evaluateExpression(src: string, vars: Record<string, number> = {}): number {
  if (src.length > 500) throw new Error('Expression too long');
  const toks = tokenize(src);
  let p = 0;
  const peek = () => toks[p];
  const isOp = (v: string) => peek()?.t === 'op' && (peek() as any).v === v;
  const expect = (v: string) => {
    if (!isOp(v)) throw new Error(`Expected "${v}"`);
    p++;
  };

  function expr(): number {
    let v = term();
    while (isOp('+') || isOp('-')) {
      const op = (toks[p++] as any).v;
      const r = term();
      v = op === '+' ? v + r : v - r;
    }
    return v;
  }
  function startsPrimary(): boolean {
    const t = peek();
    return !!t && (t.t === 'num' || t.t === 'id' || (t.t === 'op' && t.v === '('));
  }
  function term(): number {
    let v = unary();
    for (;;) {
      if (isOp('*') || isOp('/')) {
        const op = (toks[p++] as any).v;
        const r = unary();
        v = op === '*' ? v * r : v / r;
      } else if (startsPrimary()) {
        v = v * power(); // implicit multiplication, e.g. 2pi or 3(4)
      } else break;
    }
    return v;
  }
  function unary(): number {
    if (isOp('-')) {
      p++;
      return -unary();
    }
    if (isOp('+')) {
      p++;
      return unary();
    }
    return power();
  }
  function power(): number {
    const base = primary();
    if (isOp('^')) {
      p++;
      return Math.pow(base, unary());
    }
    return base;
  }
  function primary(): number {
    const t = toks[p++];
    if (!t) throw new Error('Unexpected end of expression');
    if (t.t === 'num') return t.v;
    if (t.t === 'id') {
      if (isOp('(')) {
        const fn = Object.prototype.hasOwnProperty.call(FUNCTIONS, t.v) ? FUNCTIONS[t.v] : undefined;
        if (!fn) throw new Error(`Unknown function "${t.v}"`);
        p++;
        const args = [expr()];
        while (isOp(',')) {
          p++;
          args.push(expr());
        }
        expect(')');
        return fn(...args);
      }
      if (Object.prototype.hasOwnProperty.call(vars, t.v)) return Number(vars[t.v]);
      if (Object.prototype.hasOwnProperty.call(CONSTANTS, t.v)) return CONSTANTS[t.v];
      throw new Error(`Unknown identifier "${t.v}"`);
    }
    if (t.v === '(') {
      const v = expr();
      expect(')');
      return v;
    }
    throw new Error(`Unexpected "${t.v}"`);
  }

  const result = expr();
  if (p !== toks.length) throw new Error('Unexpected trailing input');
  return result;
}

export function tryEvaluate(src: string, vars?: Record<string, number>): number | null {
  try {
    const v = evaluateExpression(src, vars);
    return Number.isFinite(v) ? v : null;
  } catch {
    return null;
  }
}

/** Relative closeness test with an absolute floor for values near zero. */
export function approxEqual(a: number, b: number, relTol = 0.01, absTol = 1e-9): boolean {
  if (!Number.isFinite(a) || !Number.isFinite(b)) return false;
  const diff = Math.abs(a - b);
  return diff <= absTol || diff <= relTol * Math.max(Math.abs(a), Math.abs(b));
}

/** Extracts the first numeric value from a choice text such as "45.0 kN·m" or "−3.2 × 10^4 Pa". */
export function parseNumericChoice(text: string): number | null {
  const cleaned = text.replace(/,/g, '').replace(/−/g, '-').replace(/\s+/g, ' ');
  const sci = /(-?\d+(?:\.\d+)?)\s*(?:×|x|\*)\s*10\^?\{?(-?\d+)\}?/.exec(cleaned);
  if (sci) return parseFloat(sci[1]) * Math.pow(10, parseInt(sci[2], 10));
  const m = /-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?/.exec(cleaned);
  return m ? parseFloat(m[0]) : null;
}

/** Formats a number to a given number of significant figures, without exponent for normal ranges. */
export function formatSig(value: number, sig = 4): string {
  if (!Number.isFinite(value)) return String(value);
  if (value === 0) return '0';
  const abs = Math.abs(value);
  if (abs >= 1e7 || abs < 1e-4) {
    const [m, e] = value.toExponential(sig - 1).split('e');
    return `${trimZeros(m)} × 10^${parseInt(e, 10)}`;
  }
  const digits = Math.max(0, sig - 1 - Math.floor(Math.log10(abs)));
  const rounded = Number(value.toPrecision(sig));
  const fixed = rounded.toFixed(Math.min(digits, 8));
  return withThousands(trimZeros(fixed));
}

export function formatFixed(value: number, decimals: number): string {
  return withThousands(value.toFixed(decimals));
}

function trimZeros(s: string): string {
  return s.includes('.') ? s.replace(/\.?0+$/, '') : s;
}

function withThousands(s: string): string {
  const [int, dec] = s.split('.');
  const neg = int.startsWith('-');
  const digits = neg ? int.slice(1) : int;
  const grouped = digits.length > 4 ? digits.replace(/\B(?=(\d{3})+(?!\d))/g, ',') : digits;
  return (neg ? '−' : '') + grouped + (dec !== undefined ? '.' + dec : '');
}
