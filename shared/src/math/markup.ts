/**
 * Tiny math markup (a safe LaTeX subset) shared by the app renderer and the PDF/plain-text exporters.
 *   x_{sub}  x^{sup}  \frac{a}{b}  \sqrt{x}  \text{..}  plus common symbol commands (\alpha, \cdot, \leq, ...)
 * Inline math inside prose is delimited by $...$.
 */

export type MathNode =
  | { k: 'text'; v: string }
  | { k: 'sub'; c: MathNode[] }
  | { k: 'sup'; c: MathNode[] }
  | { k: 'frac'; n: MathNode[]; d: MathNode[] }
  | { k: 'sqrt'; c: MathNode[] };

const SYMBOLS: Record<string, string> = {
  alpha: 'α', beta: 'β', gamma: 'γ', Gamma: 'Γ', delta: 'δ', Delta: 'Δ', epsilon: 'ε', varepsilon: 'ε',
  zeta: 'ζ', eta: 'η', theta: 'θ', Theta: 'Θ', kappa: 'κ', lambda: 'λ', Lambda: 'Λ', mu: 'μ', nu: 'ν',
  xi: 'ξ', pi: 'π', Pi: 'Π', rho: 'ρ', sigma: 'σ', Sigma: 'Σ', tau: 'τ', phi: 'φ', varphi: 'φ', Phi: 'Φ',
  chi: 'χ', psi: 'ψ', Psi: 'Ψ', omega: 'ω', Omega: 'Ω',
  cdot: '·', times: '×', div: '÷', pm: '±', mp: '∓', leq: '≤', le: '≤', geq: '≥', ge: '≥', neq: '≠',
  approx: '≈', infty: '∞', int: '∫', sum: 'Σ', prod: 'Π', partial: '∂', nabla: '∇', circ: '°', degree: '°',
  rightarrow: '→', to: '→', leftarrow: '←', Rightarrow: '⇒', propto: '∝', angle: '∠', perp: '⊥',
  parallel: '∥', ldots: '…', cdots: '⋯', quad: '  ', qquad: '    ', ',': ' ', ';': ' ', '!': '',
  left: '', right: '', bar: '', vec: '', hat: '', mathrm: '', mathbf: '', displaystyle: '', rm: '', it: '', bf: '', mathit: '', textstyle: '',
  sin: 'sin', cos: 'cos', tan: 'tan', log: 'log', ln: 'ln', exp: 'exp', max: 'max', min: 'min',
};

export function parseMath(src: string): MathNode[] {
  let i = 0;
  function readGroup(): MathNode[] {
    // Expects '{' at i
    if (src[i] !== '{') {
      // single token
      if (src[i] === '\\') {
        const save = i;
        const nodes = parseCommand();
        if (nodes) return nodes;
        i = save + 1;
        return [{ k: 'text', v: '\\' }];
      }
      const ch = src[i++] ?? '';
      return [{ k: 'text', v: ch }];
    }
    i++; // skip {
    const nodes = parseSeq('}');
    i++; // skip }
    return nodes;
  }
  function readScriptArg(): MathNode[] {
    if (src[i] === '{' || src[i] === '\\') return readGroup();
    // Lenient: allow short lowercase words like M_max, q_ult, γ_sat
    const m = /^[A-Za-z]{2,5}(?![A-Za-z0-9])/.exec(src.slice(i));
    if (m && /^[a-z]+$/.test(m[0])) {
      i += m[0].length;
      return [{ k: 'text', v: m[0] }];
    }
    const num = /^-?\d+(\.\d+)?/.exec(src.slice(i));
    if (num) {
      i += num[0].length;
      return [{ k: 'text', v: num[0] }];
    }
    return readGroup();
  }
  function parseCommand(): MathNode[] | null {
    // at '\'
    const m = /^\\([A-Za-z]+|[,;!{}\\ ])/.exec(src.slice(i));
    if (!m) return null;
    const name = m[1];
    i += m[0].length;
    // As in LaTeX, a space after a font/sizing command is not printed (\rm m → m).
    if (SYMBOLS[name] === '') while (src[i] === ' ') i++;
    if (name === 'frac' || name === 'dfrac' || name === 'tfrac') {
      skipSpaces();
      const n = readGroup();
      skipSpaces();
      const d = readGroup();
      return [{ k: 'frac', n, d }];
    }
    if (name === 'sqrt') {
      skipSpaces();
      if (src[i] === '[') {
        // nth root: \sqrt[3]{x} -> render index as superscript before radical
        const end = src.indexOf(']', i);
        const idx = src.slice(i + 1, end);
        i = end + 1;
        return [{ k: 'sup', c: [{ k: 'text', v: idx }] }, { k: 'sqrt', c: readGroup() }];
      }
      return [{ k: 'sqrt', c: readGroup() }];
    }
    if (name === 'text' || name === 'mathrm' || name === 'textrm' || name === 'mathbf' || name === 'operatorname') {
      skipSpaces();
      if (src[i] === '{') {
        const end = matchBrace(i);
        const v = src.slice(i + 1, end);
        i = end + 1;
        return [{ k: 'text', v }];
      }
      return [];
    }
    if (name === '{' || name === '}') return [{ k: 'text', v: name }];
    if (name === '\\') return [{ k: 'text', v: ' ' }];
    if (name === ' ') return [{ k: 'text', v: ' ' }];
    if (name in SYMBOLS) return [{ k: 'text', v: SYMBOLS[name] }];
    return [{ k: 'text', v: name }];
  }
  function matchBrace(start: number): number {
    let depth = 0;
    for (let j = start; j < src.length; j++) {
      if (src[j] === '{') depth++;
      else if (src[j] === '}') {
        depth--;
        if (depth === 0) return j;
      }
    }
    return src.length;
  }
  function skipSpaces() {
    while (src[i] === ' ') i++;
  }
  function parseSeq(stop?: string): MathNode[] {
    const out: MathNode[] = [];
    let buf = '';
    const flush = () => {
      if (buf) out.push({ k: 'text', v: buf });
      buf = '';
    };
    while (i < src.length) {
      const c = src[i];
      if (stop && c === stop) break;
      if (c === '_' || c === '^') {
        flush();
        i++;
        const arg = readScriptArg();
        out.push(c === '_' ? { k: 'sub', c: arg } : { k: 'sup', c: arg });
        continue;
      }
      if (c === '\\') {
        flush();
        const nodes = parseCommand();
        if (nodes) out.push(...nodes);
        else {
          buf += c;
          i++;
        }
        continue;
      }
      if (c === '{') {
        flush();
        out.push(...readGroup());
        continue;
      }
      buf += c;
      i++;
    }
    flush();
    return merge(out);
  }
  return parseSeq();
}

const GREEK_WORDS = /\b(alpha|beta|gamma|delta|epsilon|theta|lambda|mu|sigma|tau|phi|rho|omega|eta|nu|psi|Delta|Sigma|Omega|Gamma|Phi)\b/g;

function merge(nodes: MathNode[]): MathNode[] {
  const out: MathNode[] = [];
  for (const n of nodes) {
    const last = out[out.length - 1];
    if (n.k === 'text' && last?.k === 'text') last.v += n.v;
    else out.push(n);
  }
  // Models sometimes write Greek letters as bare words inside math ("gamma'"); show the symbols.
  for (const n of out) if (n.k === 'text') n.v = n.v.replace(GREEK_WORDS, (w) => SYMBOLS[w] ?? w);
  return out;
}

/** Normalizes LaTeX delimiters \( … \) and \[ … \] to the app's $ … $ / $$ … $$ form. */
export function normalizeMathDelimiters(text: string): string {
  return text
    .replace(/\\\[([\s\S]+?)\\\]/g, (_m, inner) => `$$${inner}$$`)
    .replace(/\\\(([\s\S]+?)\\\)/g, (_m, inner) => `$${inner}$`);
}

/** Splits prose into text and $math$ segments. A literal dollar can be written as \$. */
export function splitInlineMath(input: string): { math: boolean; v: string }[] {
  const text = normalizeMathDelimiters(input);
  const out: { math: boolean; v: string }[] = [];
  let buf = '';
  let inMath = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === '\\' && text[i + 1] === '$') {
      buf += '$';
      i++;
      continue;
    }
    if (c === '$') {
      if (buf) out.push({ math: inMath, v: buf });
      buf = '';
      inMath = !inMath;
      if (text[i + 1] === '$') i++; // treat $$ like $
      continue;
    }
    buf += c;
  }
  if (buf) out.push({ math: inMath, v: buf });
  return out;
}

const SUP: Record<string, string> = {
  '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹',
  '+': '⁺', '-': '⁻', '−': '⁻', '(': '⁽', ')': '⁾', n: 'ⁿ', i: 'ⁱ', '.': '·', '/': 'ᐟ',
};
const SUB: Record<string, string> = {
  '0': '₀', '1': '₁', '2': '₂', '3': '₃', '4': '₄', '5': '₅', '6': '₆', '7': '₇', '8': '₈', '9': '₉',
  '+': '₊', '-': '₋', a: 'ₐ', e: 'ₑ', h: 'ₕ', i: 'ᵢ', j: 'ⱼ', k: 'ₖ', l: 'ₗ', m: 'ₘ', n: 'ₙ', o: 'ₒ',
  p: 'ₚ', r: 'ᵣ', s: 'ₛ', t: 'ₜ', u: 'ᵤ', v: 'ᵥ', x: 'ₓ',
};

function mapAll(s: string, table: Record<string, string>): string | null {
  let r = '';
  for (const ch of s) {
    const m = table[ch];
    if (m === undefined) return null;
    r += m;
  }
  return r;
}

export function nodesToPlain(nodes: MathNode[]): string {
  return nodes
    .map((n) => {
      switch (n.k) {
        case 'text':
          return n.v;
        case 'sup': {
          const inner = nodesToPlain(n.c);
          return mapAll(inner, SUP) ?? `^(${inner})`;
        }
        case 'sub': {
          const inner = nodesToPlain(n.c);
          return mapAll(inner, SUB) ?? `_${inner}`;
        }
        case 'frac': {
          const a = nodesToPlain(n.n);
          const b = nodesToPlain(n.d);
          const wrap = (s: string) => (/^[\w.²³]+$/u.test(s) ? s : `(${s})`);
          return `${wrap(a)}/${wrap(b)}`;
        }
        case 'sqrt':
          return `√(${nodesToPlain(n.c)})`;
      }
    })
    .join('');
}

/** Converts markup (with or without $ delimiters) to readable Unicode text. */
export function mathToPlain(src: string): string {
  return nodesToPlain(parseMath(src));
}

/** Converts prose containing $...$ segments into plain Unicode text. */
export function richToPlain(text: string): string {
  return splitInlineMath(text)
    .map((s) => (s.math ? mathToPlain(s.v) : s.v))
    .join('');
}
