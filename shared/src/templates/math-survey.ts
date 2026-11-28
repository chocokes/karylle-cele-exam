import { type Distractor, type QuestionTemplate, n, f, SRC, G, sind, cosd, tand } from './engine';

function comb(nn: number, k: number): number {
  let r = 1;
  for (let i = 1; i <= k; i++) r = (r * (nn - k + i)) / i;
  return r;
}

export const MATH_SURVEY_TEMPLATES: QuestionTemplate[] = [
  {
    id: 'econ.compound-future',
    subject: 'AMSTC',
    topic: 'AM-ECON',
    subtopic: 'Compound interest — future worth',
    difficulty: 'intermediate',
    type: 'computational',
    learningObjective: 'Compute future worth with a nominal rate compounded m times per year.',
    estimatedTimeSeconds: 90,
    sources: [SRC.econ],
    build(r) {
      const P = r.range(10000, 500000, 5000);
      const rate = r.range(4, 12, 0.5);
      const years = r.int(3, 15);
      const m = r.pick([1, 2, 4, 12]);
      const mName = { 1: 'annually', 2: 'semi-annually', 4: 'quarterly', 12: 'monthly' }[m]!;
      const i = rate / 100;
      const F = P * (1 + i / m) ** (m * years);
      const distractors: Distractor[] = [
        { value: P * (1 + i * years), mistake: 'conceptual' as const, rationale: 'Used simple interest P(1 + in) instead of compound interest.' },
        { value: P * (1 + i / m) ** (m * (years - 1)), mistake: 'arithmetic' as const, rationale: 'Counted one period (year) too few.' },
      ];
      if (m > 1) distractors.push({ value: P * (1 + i) ** years, mistake: 'misinterpretation' as const, rationale: `Ignored the ${mName} compounding and compounded annually.` });
      else distractors.push({ value: P * (1 + i) ** (years + 1), mistake: 'arithmetic' as const, rationale: 'Counted one period too many.' });
      return {
        stem: `₱${n(P, 8)} is deposited in a bank that pays ${n(rate)}% interest compounded ${mName}. How much will be in the account after ${years} years if no withdrawals are made?`,
        formula: 'F = P\\left(1+\\frac{r}{m}\\right)^{mn}',
        answer: F,
        prefix: '₱',
        decimals: 2,
        distractors,
        steps: [
          `Rate per period: i = r/m = ${n(rate)}%/${m} = ${f((i / m) * 100, 4)}%`,
          `Number of periods: mn = ${m}(${years}) = ${m * years}`,
          `$F = ${n(P, 8)}(1 + ${f(i / m, 6)})^{${m * years}} = ₱${f(F, 2)}$`,
        ],
        explanation: 'With compound interest, interest earns interest each period. Convert the nominal annual rate to a rate per compounding period and count the total number of periods.',
        commonMistakes: ['Using simple interest.', 'Not adjusting for the compounding frequency.', 'Wrong number of periods.'],
        expression: `${P}*(1+${i}/${m})^(${m}*${years})`,
      };
    },
  },
  {
    id: 'econ.effective-rate',
    subject: 'AMSTC',
    topic: 'AM-ECON',
    subtopic: 'Effective annual interest rate',
    difficulty: 'beginner',
    type: 'formula',
    learningObjective: 'Convert a nominal rate to an effective annual rate.',
    estimatedTimeSeconds: 60,
    sources: [SRC.econ],
    build(r) {
      const rate = r.range(6, 18, 0.5);
      const m = r.pick([2, 4, 12]);
      const mName = { 2: 'semi-annually', 4: 'quarterly', 12: 'monthly' }[m]!;
      const ie = ((1 + rate / 100 / m) ** m - 1) * 100;
      return {
        stem: `What is the effective annual interest rate corresponding to a nominal rate of ${n(rate)}% compounded ${mName}?`,
        formula: 'i_{eff} = \\left(1+\\frac{r}{m}\\right)^m - 1',
        answer: ie,
        unit: '%',
        decimals: 3,
        distractors: [
          { value: rate, mistake: 'conceptual', rationale: 'Assumed the effective rate equals the nominal rate.' },
          { value: rate / m, mistake: 'misinterpretation', rationale: 'Gave the rate per compounding period r/m.' },
          { value: ((1 + rate / 100) ** m - 1) * 100, mistake: 'wrong_formula', rationale: 'Compounded the full nominal rate m times: (1 + r)^m − 1.' },
        ],
        steps: [`$i_{eff} = \\left(1 + \\frac{${f(rate / 100, 4)}}{${m}}\\right)^{${m}} - 1 = ${f(ie / 100, 5)} = ${f(ie, 3)}\\%$`],
        explanation: 'The effective rate is the actual interest earned in one year when compounding occurs more than once a year; it is always at least the nominal rate.',
        commonMistakes: ['Treating nominal and effective rates as equal.', 'Using r instead of r/m inside the bracket.'],
        expression: `((1+${rate}/100/${m})^${m}-1)*100`,
      };
    },
  },
  {
    id: 'econ.annuity-pw',
    subject: 'AMSTC',
    topic: 'AM-ECON',
    subtopic: 'Ordinary annuity — present worth',
    difficulty: 'intermediate',
    type: 'computational',
    learningObjective: 'Compute the present worth of a uniform series of end-of-period payments.',
    estimatedTimeSeconds: 120,
    sources: [SRC.econ],
    build(r) {
      const A = r.range(5000, 50000, 1000);
      const rate = r.range(5, 12, 0.5);
      const N = r.int(5, 20);
      const i = rate / 100;
      const P = (A * ((1 + i) ** N - 1)) / (i * (1 + i) ** N);
      return {
        stem: `A contractor will receive ₱${n(A, 8)} at the end of each year for ${N} years from equipment rental. If money is worth ${n(rate)}% compounded annually, what is the present worth of these receipts?`,
        formula: 'P = A\\frac{(1+i)^n - 1}{i(1+i)^n}',
        answer: P,
        prefix: '₱',
        decimals: 2,
        distractors: [
          { value: A * N, mistake: 'conceptual', rationale: 'Ignored the time value of money (simply A × n).' },
          { value: (A * ((1 + i) ** N - 1)) / i, mistake: 'wrong_formula', rationale: 'Computed the future worth F of the annuity, not the present worth.' },
          { value: A / i, mistake: 'assumption', rationale: 'Treated the series as a perpetuity (P = A/i).' },
        ],
        steps: [
          `(1 + i)^n = (1 + ${f(i, 4)})^${N} = ${f((1 + i) ** N, 6)}`,
          `$P = ${n(A, 8)}\\cdot\\frac{${f((1 + i) ** N, 6)} - 1}{${f(i, 4)}(${f((1 + i) ** N, 6)})} = ₱${f(P, 2)}$`,
        ],
        explanation: 'Each end-of-year payment is discounted to time zero; the closed form sums the geometric series of discounted payments.',
        commonMistakes: ['Using the future-worth factor.', 'Treating a finite annuity as a perpetuity.'],
        expression: `${A}*((1+${i})^${N}-1)/(${i}*(1+${i})^${N})`,
      };
    },
  },
  {
    id: 'econ.sl-depreciation',
    subject: 'AMSTC',
    topic: 'AM-ECON',
    subtopic: 'Straight-line depreciation — book value',
    difficulty: 'beginner',
    type: 'computational',
    learningObjective: 'Compute book value using the straight-line method.',
    estimatedTimeSeconds: 75,
    sources: [SRC.econ],
    build(r) {
      const FC = r.range(500000, 5000000, 50000);
      const SV = Math.round(FC * r.range(0.05, 0.2, 0.01));
      const life = r.int(5, 15);
      const m = r.int(2, life - 1);
      const d = (FC - SV) / life;
      const BV = FC - m * d;
      return {
        stem: `A backhoe costs ₱${n(FC, 9)} and has an estimated salvage value of ₱${n(SV, 9)} after ${life} years. Using the straight-line method, what is its book value at the end of year ${m}?`,
        formula: 'BV_m = FC - m\\frac{FC - SV}{n}',
        answer: BV,
        prefix: '₱',
        decimals: 2,
        distractors: [
          { value: d, mistake: 'misinterpretation', rationale: 'Gave the annual depreciation charge instead of the book value.' },
          { value: FC - (m * FC) / life, mistake: 'assumption', rationale: 'Ignored the salvage value.' },
          { value: FC - (m - 1) * d, mistake: 'arithmetic', rationale: 'Used (m − 1) years of depreciation.' },
        ],
        steps: [
          `Annual depreciation: d = (FC − SV)/n = (${n(FC, 9)} − ${n(SV, 9)})/${life} = ₱${f(d, 2)}`,
          `Book value after ${m} years: BV = FC − m·d = ${n(FC, 9)} − ${m}(${f(d, 2)}) = ₱${f(BV, 2)}`,
        ],
        explanation: 'Straight-line depreciation spreads the depreciable amount (FC − SV) equally over the life; book value decreases linearly to the salvage value.',
        commonMistakes: ['Forgetting the salvage value.', 'Reporting depreciation instead of book value.'],
        expression: `${FC}-${m}*(${FC}-${SV})/${life}`,
      };
    },
  },
  {
    id: 'calc.max-area-river',
    subject: 'AMSTC',
    topic: 'AM-CALC',
    subtopic: 'Optimization — maximum area',
    difficulty: 'intermediate',
    type: 'situational',
    learningObjective: 'Set up and solve an optimization problem using derivatives.',
    estimatedTimeSeconds: 120,
    sources: [SRC.calculus],
    build(r) {
      const F = r.range(200, 2000, 20);
      const A = (F * F) / 8;
      return {
        stem: `A rectangular lot beside a straight river is to be fenced on three sides only; no fence is needed along the river. If ${n(F)} m of fencing is available, what is the largest area that can be enclosed?`,
        formula: 'A = x(F - 2x),\\quad \\frac{dA}{dx} = F - 4x = 0',
        answer: A,
        unit: 'm²',
        distractors: [
          { value: (F * F) / 16, mistake: 'assumption', rationale: 'Fenced all four sides (square of side F/4).' },
          { value: (F * F) / 9, mistake: 'assumption', rationale: 'Assumed all three fenced sides are equal (x = F/3), which is not optimal.' },
          { value: (F * F) / 4, mistake: 'arithmetic', rationale: 'Algebra slip when substituting x = F/4.' },
        ],
        steps: [
          'Let x = side perpendicular to the river; the side parallel to the river is F − 2x.',
          `A(x) = x(${n(F)} − 2x) → dA/dx = ${n(F)} − 4x = 0 → x = ${n(F / 4)} m`,
          `Parallel side = ${n(F)} − 2(${n(F / 4)}) = ${n(F / 2)} m`,
          `A_max = ${n(F / 4)}(${n(F / 2)}) = ${n(A)} m²`,
        ],
        explanation: 'Express the area in one variable using the fencing constraint, then set the derivative to zero. The optimum has the river-parallel side twice the perpendicular side.',
        commonMistakes: ['Including the river side in the constraint.', 'Assuming equal sides without optimizing.'],
        expression: `${F}^2/8`,
      };
    },
  },
  {
    id: 'calc.definite-integral',
    subject: 'AMSTC',
    topic: 'AM-CALC',
    subtopic: 'Area under a curve',
    difficulty: 'beginner',
    type: 'formula',
    learningObjective: 'Evaluate the area under a power curve with a definite integral.',
    estimatedTimeSeconds: 60,
    sources: [SRC.calculus],
    build(r) {
      const k = r.range(1, 6, 0.5);
      const a = r.range(2, 6, 1);
      const A = (k * a ** 3) / 3;
      return {
        stem: `Find the area bounded by the curve $y = ${n(k)}x^2$, the x-axis, and the lines x = 0 and x = ${n(a)}.`,
        formula: 'A = \\int_0^a kx^2\\,dx = \\frac{ka^3}{3}',
        answer: A,
        unit: 'square units',
        distractors: [
          { value: (k * a ** 3) / 2, mistake: 'wrong_formula', rationale: 'Integrated x² as x³/2 instead of x³/3.' },
          { value: k * a * a, mistake: 'misinterpretation', rationale: 'Evaluated the function y(a) instead of integrating.' },
          { value: 2 * k * a, mistake: 'misinterpretation', rationale: 'Differentiated instead of integrating.' },
        ],
        steps: [
          `$A = \\int_0^{${n(a)}} ${n(k)}x^2\\,dx = ${n(k)}\\left[\\frac{x^3}{3}\\right]_0^{${n(a)}}$`,
          `$A = \\frac{${n(k)}(${n(a)})^3}{3} = ${n(A)}$`,
        ],
        explanation: 'The area under a non-negative curve equals its definite integral; the antiderivative of xⁿ is xⁿ⁺¹/(n + 1).',
        commonMistakes: ['Wrong power-rule denominator.', 'Confusing differentiation and integration.'],
        expression: `${k}*${a}^3/3`,
      };
    },
  },
  {
    id: 'de.radioactive-decay',
    subject: 'AMSTC',
    topic: 'AM-DE',
    subtopic: 'Exponential decay — dN/dt = −kN',
    difficulty: 'intermediate',
    type: 'computational',
    learningObjective: 'Solve a first-order decay model using the half-life to find the rate constant.',
    estimatedTimeSeconds: 120,
    sources: [SRC.de],
    build(r) {
      const m0 = r.range(50, 500, 10);
      const T = r.range(5, 30, 1);
      let t = r.range(2, Math.round(2.5 * T), 1);
      if (t % T === 0) t += 1;
      const m = m0 * Math.exp((-Math.LN2 / T) * t);
      return {
        stem: `A radioactive material decays at a rate proportional to the amount present. Its half-life is ${n(T)} years. If ${n(m0)} g are present initially, how much remains after ${n(t)} years?`,
        formula: 'm = m_0 e^{-kt},\\quad k = \\frac{\\ln 2}{T_{1/2}}',
        answer: m,
        unit: 'g',
        distractors: [
          { value: Math.max(0.1, m0 * (1 - t / (2 * T))), mistake: 'conceptual', rationale: 'Assumed linear decay (half the amount lost per half-life, linearly).' },
          { value: m0 * Math.exp(-t / T), mistake: 'wrong_formula', rationale: 'Used k = 1/T instead of k = ln2/T.' },
          { value: m0 / 2 ** (T / t), mistake: 'misinterpretation', rationale: 'Inverted the exponent: used T/t instead of t/T.' },
        ],
        steps: [
          `k = ln 2 / T = 0.6931/${n(T)} = ${f(Math.LN2 / T, 5)} per year`,
          `$m = ${n(m0)}e^{-${f(Math.LN2 / T, 5)}(${n(t)})} = ${n(m)}$ g`,
          `Equivalent: m = m₀(1/2)^(t/T) = ${n(m0)}(0.5)^(${f(t / T, 4)})`,
        ],
        explanation: 'Separating variables in dm/dt = −km gives m = m₀e^(−kt). At t = T½, m = m₀/2, so k = ln2/T½.',
        commonMistakes: ['Using k = 1/T.', 'Assuming linear decay.'],
        expression: `${m0}*exp(-ln(2)/${T}*${t})`,
      };
    },
  },
  {
    id: 'eda.binomial',
    subject: 'AMSTC',
    topic: 'AM-EDA',
    subtopic: 'Binomial distribution',
    difficulty: 'intermediate',
    type: 'computational',
    learningObjective: 'Compute exact binomial probabilities.',
    estimatedTimeSeconds: 100,
    sources: [SRC.stats],
    build(r) {
      const N = r.int(5, 12);
      const k = r.int(1, N - 1);
      const p = r.pick([0.1, 0.15, 0.2, 0.25, 0.3, 0.4, 0.5, 0.6]);
      const P = comb(N, k) * p ** k * (1 - p) ** (N - k);
      let cum = 0;
      for (let j = 0; j <= k; j++) cum += comb(N, j) * p ** j * (1 - p) ** (N - j);
      return {
        stem: `Records show that ${n(p * 100)}% of concrete cylinders from a supplier fail the strength requirement. If ${N} cylinders are tested independently, what is the probability that exactly ${k} of them fail?`,
        formula: 'P(X=k) = \\binom{n}{k}p^k(1-p)^{n-k}',
        answer: P,
        sig: 4,
        distractors: [
          { value: p ** k, mistake: 'conceptual', rationale: 'Ignored the number of arrangements and the probability of the remaining successes.' },
          { value: comb(N, k) * p ** k, mistake: 'wrong_formula', rationale: 'Omitted the (1 − p)^(n − k) factor.' },
          { value: cum, mistake: 'misinterpretation', rationale: 'Computed P(X ≤ k) instead of P(X = k).' },
        ],
        steps: [
          `C(${N}, ${k}) = ${comb(N, k)}`,
          `P = ${comb(N, k)}(${p})^${k}(${f(1 - p, 2)})^${N - k} = ${f(P, 5)}`,
        ],
        explanation: 'Each test is an independent Bernoulli trial with the same failure probability, so the count of failures is binomial.',
        commonMistakes: ['Dropping the combination term.', 'Confusing exact with cumulative probability.'],
        expression: `comb(${N},${k})*${p}^${k}*(1-${p})^(${N}-${k})`,
      };
    },
  },
  {
    id: 'eda.sample-std',
    subject: 'AMSTC',
    topic: 'AM-EDA',
    subtopic: 'Sample standard deviation',
    difficulty: 'beginner',
    type: 'computational',
    learningObjective: 'Compute the sample standard deviation (n − 1 divisor).',
    estimatedTimeSeconds: 120,
    sources: [SRC.stats],
    build(r) {
      const count = r.int(5, 7);
      const data: number[] = [];
      for (let i = 0; i < count; i++) data.push(r.int(18, 36));
      if (new Set(data).size === 1) data[0] += 2;
      const mean = data.reduce((a, b) => a + b, 0) / count;
      const ss = data.reduce((a, b) => a + (b - mean) ** 2, 0);
      const s = Math.sqrt(ss / (count - 1));
      return {
        stem: `The 28-day compressive strengths (MPa) of ${count} concrete cylinders from one pour are: ${data.join(', ')}. What is the sample standard deviation?`,
        formula: 's = \\sqrt{\\frac{\\sum (x_i-\\bar{x})^2}{n-1}}',
        answer: s,
        unit: 'MPa',
        sig: 4,
        distractors: [
          { value: Math.sqrt(ss / count), mistake: 'assumption', rationale: 'Used the population formula (divide by n) for sample data.' },
          { value: ss / (count - 1), mistake: 'misinterpretation', rationale: 'Reported the variance s² instead of s.' },
          { value: data.reduce((a, b) => a + Math.abs(b - mean), 0) / count, mistake: 'wrong_formula', rationale: 'Computed the mean absolute deviation.' },
        ],
        steps: [
          `Mean: x̄ = ${data.reduce((a, b) => a + b, 0)}/${count} = ${f(mean, 4)}`,
          `Σ(xᵢ − x̄)² = ${f(ss, 4)}`,
          `s = √(${f(ss, 4)}/${count - 1}) = ${f(s, 4)} MPa`,
        ],
        explanation: 'For a sample, dividing by n − 1 (Bessel’s correction) gives an unbiased estimate of the population variance.',
        commonMistakes: ['Dividing by n for sample data.', 'Forgetting the square root.'],
        expression: `sqrt(${ss}/${count - 1})`,
      };
    },
  },
  {
    id: 'nm.newton-raphson',
    subject: 'AMSTC',
    topic: 'AM-NM',
    subtopic: 'Newton–Raphson method',
    difficulty: 'intermediate',
    type: 'computational',
    learningObjective: 'Perform one Newton–Raphson iteration.',
    estimatedTimeSeconds: 90,
    sources: [SRC.numerical],
    build(r) {
      let N = r.int(10, 90);
      if (Number.isInteger(Math.sqrt(N))) N += 1;
      const x0 = Math.round(Math.sqrt(N));
      const fx = x0 * x0 - N;
      const x1 = x0 - fx / (2 * x0);
      return {
        stem: `Using the Newton–Raphson method on $f(x) = x^2 - ${N}$ with initial guess x₀ = ${x0}, what is x₁ after one iteration?`,
        formula: 'x_{n+1} = x_n - \\frac{f(x_n)}{f\'(x_n)}',
        answer: x1,
        decimals: 4,
        distractors: [
          { value: x0 + fx / (2 * x0), mistake: 'arithmetic', rationale: 'Sign error — added f/f′ instead of subtracting.' },
          { value: Math.sqrt(N), mistake: 'misinterpretation', rationale: 'Gave the exact root rather than the first iterate.' },
          { value: x0 - fx / x0, mistake: 'wrong_formula', rationale: "Used f′(x) = x instead of 2x." },
        ],
        steps: [
          `f(x₀) = ${x0}² − ${N} = ${fx}`,
          `f′(x) = 2x → f′(x₀) = ${2 * x0}`,
          `x₁ = ${x0} − (${fx})/${2 * x0} = ${f(x1, 5)}`,
        ],
        explanation: 'Newton’s method follows the tangent line at the current guess to its x-intercept; it converges quadratically near a simple root.',
        commonMistakes: ['Sign errors.', 'Wrong derivative.'],
        expression: `${x0}-(${x0}^2-${N})/(2*${x0})`,
      };
    },
  },
  {
    id: 'phy.projectile-range',
    subject: 'AMSTC',
    topic: 'AM-PHY',
    subtopic: 'Projectile motion — horizontal range',
    difficulty: 'beginner',
    type: 'computational',
    learningObjective: 'Compute the range of a projectile launched and landing at the same elevation.',
    estimatedTimeSeconds: 75,
    sources: [SRC.physics],
    build(r) {
      const v = r.range(10, 40, 1);
      let th = r.range(20, 70, 5);
      if (th === 45) th = 40;
      const R = (v * v * sind(2 * th)) / G;
      return {
        stem: `A ball is kicked from level ground with an initial velocity of ${n(v)} m/s at ${th}° above the horizontal. Neglecting air resistance (g = 9.81 m/s²), how far from the launch point does it land?`,
        formula: 'R = \\frac{v_0^2 \\sin 2\\theta}{g}',
        answer: R,
        unit: 'm',
        distractors: [
          { value: (v * v * sind(th)) / G, mistake: 'wrong_formula', rationale: 'Used sin θ instead of sin 2θ.' },
          { value: (v * v * sind(2 * th)) / (2 * G), mistake: 'arithmetic', rationale: 'Divided by 2g instead of g.' },
          { value: (v * v * sind(th) ** 2) / (2 * G), mistake: 'misinterpretation', rationale: 'Computed the maximum height instead of the range.' },
        ],
        steps: [
          `$R = \\frac{(${n(v)})^2 \\sin(${2 * th}°)}{9.81} = ${n(R)}$ m`,
        ],
        explanation: 'Time of flight is 2v₀sinθ/g; multiplying by the horizontal velocity v₀cosθ gives v₀²(2 sinθ cosθ)/g = v₀² sin2θ/g.',
        commonMistakes: ['sin θ vs sin 2θ.', 'Calculator in radian mode.'],
        expression: `${v}^2*sind(2*${th})/9.81`,
      };
    },
  },
  {
    id: 'phy.spring-work',
    subject: 'AMSTC',
    topic: 'AM-PHY',
    subtopic: 'Work done by a spring',
    difficulty: 'beginner',
    type: 'formula',
    learningObjective: 'Compute the work required to stretch a linear spring between two positions.',
    estimatedTimeSeconds: 75,
    sources: [SRC.physics],
    build(r) {
      const k = r.range(200, 2000, 50);
      const x1 = r.range(0.02, 0.08, 0.01);
      const x2 = x1 + r.range(0.03, 0.12, 0.01);
      const W = 0.5 * k * (x2 * x2 - x1 * x1);
      return {
        stem: `A spring has a stiffness of ${n(k)} N/m. How much work is required to stretch it from ${n(x1 * 100)} cm to ${n(x2 * 100)} cm beyond its free length?`,
        formula: 'W = \\frac{1}{2}k\\left(x_2^2 - x_1^2\\right)',
        answer: W,
        unit: 'J',
        distractors: [
          { value: 0.5 * k * (x2 - x1) ** 2, mistake: 'wrong_formula', rationale: 'Used ½k(x₂ − x₁)² — the squares must be taken separately.' },
          { value: k * (x2 * x2 - x1 * x1), mistake: 'arithmetic', rationale: 'Forgot the ½ factor.' },
          { value: 0.5 * k * x2 * x2, mistake: 'assumption', rationale: 'Assumed the spring starts from its free length.' },
        ],
        steps: [
          `Convert: x₁ = ${n(x1)} m, x₂ = ${n(x2)} m`,
          `W = ½(${n(k)})[(${n(x2)})² − (${n(x1)})²] = ${n(W)} J`,
        ],
        explanation: 'Spring force grows linearly with stretch, so the work is the area under the force–displacement line between the two positions.',
        commonMistakes: ['Squaring the difference instead of differencing the squares.', 'Not converting cm to m.'],
        expression: `0.5*${k}*(${x2}^2-${x1}^2)`,
      };
    },
  },
  {
    id: 'sur.temperature-correction',
    subject: 'AMSTC',
    topic: 'SUR-CSL',
    subtopic: 'Taping — temperature correction',
    difficulty: 'intermediate',
    type: 'computational',
    learningObjective: 'Apply the temperature correction to a taped distance.',
    estimatedTimeSeconds: 90,
    sources: [SRC.surveying],
    build(r) {
      const L = r.range(100, 900, 0.5);
      let T = r.range(5, 40, 1);
      if (T === 20) T = 33;
      const a = 0.0000116;
      const C = a * L * (T - 20);
      const corrected = L + C;
      return {
        stem: `A steel tape standardized at 20°C was used to measure a line as ${f(L, 3)} m when the temperature was ${T}°C. If the coefficient of thermal expansion of steel is 0.0000116 per °C, what is the corrected length of the line?`,
        formula: 'C_t = \\alpha L(T - T_s)',
        answer: corrected,
        unit: 'm',
        decimals: 3,
        distractors: [
          { value: L - C, mistake: 'conceptual', rationale: 'Applied the correction with the wrong sign.' },
          { value: L + a * L * T, mistake: 'assumption', rationale: 'Used the field temperature T instead of the change (T − 20°C).' },
          { value: L + 10 * C, mistake: 'arithmetic', rationale: 'Decimal-place slip in the correction.' },
        ],
        steps: [
          `C = αL(T − Ts) = 0.0000116(${f(L, 3)})(${T} − 20) = ${f(C, 4)} m`,
          T > 20
            ? 'The tape expanded (too long), so measured distances are too short → add the correction.'
            : 'The tape contracted (too short), so measured distances are too long → subtract (C is negative).',
          `Corrected length = ${f(L, 3)} + (${f(C, 4)}) = ${f(corrected, 3)} m`,
        ],
        explanation: 'A tape longer than standard reads fewer units than the true distance, so the true length is the measured length plus a positive correction (and vice versa).',
        commonMistakes: ['Wrong sign of correction.', 'Using T instead of T − Ts.'],
        expression: `${L}+0.0000116*${L}*(${T}-20)`,
      };
    },
  },
  {
    id: 'sur.simple-curve',
    subject: 'AMSTC',
    topic: 'SUR-CSL',
    subtopic: 'Simple horizontal curve elements',
    difficulty: 'intermediate',
    type: 'computational',
    learningObjective: 'Compute tangent distance and length of a simple circular curve.',
    estimatedTimeSeconds: 90,
    sources: [SRC.surveying],
    build(r) {
      const R = r.range(150, 800, 10);
      const I = r.range(20, 80, 2);
      const askTangent = r.next() < 0.5;
      const T = R * tand(I / 2);
      const Lc = (Math.PI * R * I) / 180;
      const LC = 2 * R * sind(I / 2);
      if (askTangent) {
        return {
          stem: `A simple circular curve has a radius of ${n(R)} m and an intersection (central) angle of ${I}°. What is the tangent distance T?`,
          formula: 'T = R\\tan\\frac{I}{2}',
          answer: T,
          unit: 'm',
          decimals: 2,
          distractors: [
            { value: R * tand(I), mistake: 'wrong_formula', rationale: 'Used tan I instead of tan(I/2).' },
            { value: R * sind(I / 2), mistake: 'wrong_formula', rationale: 'Used sin(I/2) instead of tan(I/2).' },
            { value: Lc, mistake: 'misinterpretation', rationale: 'Computed the length of curve instead of the tangent distance.' },
          ],
          steps: [`T = R tan(I/2) = ${n(R)} tan(${I / 2}°) = ${f(T, 2)} m`],
          explanation: 'The tangent distance runs from the PC (or PT) to the PI; the right triangle formed by R, T and the line to the PI has angle I/2 at the center.',
          commonMistakes: ['Using the full angle I.', 'Using sine instead of tangent.'],
          expression: `${R}*tand(${I}/2)`,
        };
      }
      return {
        stem: `A simple circular curve has a radius of ${n(R)} m and a central angle of ${I}°. What is the length of the curve (arc basis)?`,
        formula: 'L_c = \\frac{\\pi R I}{180°}',
        answer: Lc,
        unit: 'm',
        decimals: 2,
        distractors: [
          { value: R * I, mistake: 'unit_conversion', rationale: 'Multiplied R by I in degrees without converting to radians.' },
          { value: LC, mistake: 'misinterpretation', rationale: 'Computed the long chord 2R sin(I/2) instead of the arc length.' },
          { value: T, mistake: 'misinterpretation', rationale: 'Computed the tangent distance.' },
        ],
        steps: [`L_c = πRI/180 = π(${n(R)})(${I})/180 = ${f(Lc, 2)} m`],
        explanation: 'Arc length equals radius times the central angle in radians.',
        commonMistakes: ['Forgetting the degree-to-radian conversion.', 'Confusing arc and chord.'],
        expression: `pi*${R}*${I}/180`,
      };
    },
  },
  {
    id: 'sur.departure',
    subject: 'AMSTC',
    topic: 'SUR-CSL',
    subtopic: 'Traverse — latitude and departure',
    difficulty: 'beginner',
    type: 'computational',
    learningObjective: 'Compute the departure of a traverse course from its bearing.',
    estimatedTimeSeconds: 60,
    sources: [SRC.surveying],
    build(r) {
      const L = r.range(100, 800, 0.5);
      const th = r.range(10, 80, 1);
      const quad = r.pick(['N', 'S']);
      const ew = r.pick(['E', 'W']);
      const dep = L * sind(th);
      return {
        stem: `A traverse course has a length of ${f(L, 2)} m and a bearing of ${quad} ${th}° ${ew}. What is the magnitude of its departure?`,
        formula: '\\text{Dep} = L\\sin\\beta,\\quad \\text{Lat} = L\\cos\\beta',
        answer: dep,
        unit: 'm',
        decimals: 2,
        distractors: [
          { value: L * cosd(th), mistake: 'misinterpretation', rationale: 'Computed the latitude L cos β instead of the departure.' },
          { value: L * tand(th), mistake: 'wrong_formula', rationale: 'Used tan β.' },
          { value: Math.abs(L * Math.sin(th)), mistake: 'unit_conversion', rationale: 'Calculator in radian mode while entering degrees.' },
        ],
        steps: [`Departure = L sin β = ${f(L, 2)} sin ${th}° = ${f(dep, 2)} m (${ew === 'E' ? 'east, positive' : 'west, negative'})`],
        explanation: 'Bearings are measured from the north–south meridian, so the east–west component (departure) uses the sine of the bearing angle.',
        commonMistakes: ['Swapping sine and cosine.', 'Radian mode.'],
        expression: `${L}*sind(${th})`,
      };
    },
  },
  {
    id: 'hwy.stopping-sight-distance',
    subject: 'AMSTC',
    topic: 'TR-HWY',
    subtopic: 'Stopping sight distance',
    difficulty: 'board',
    type: 'computational',
    learningObjective: 'Compute stopping sight distance including reaction distance and grade effect.',
    estimatedTimeSeconds: 120,
    sources: [SRC.highway],
    build(r) {
      const V = r.range(40, 100, 10);
      const t = 2.5;
      const fr = r.range(0.28, 0.4, 0.01);
      const Gp = r.pick([0, 2, 3, 4, -2, -3]);
      const Gd = Gp / 100;
      const ssd = 0.278 * V * t + (V * V) / (254 * (fr + Gd));
      const grade = Gp === 0 ? 'on a level road' : Gp > 0 ? `on a ${Gp}% upgrade` : `on a ${Math.abs(Gp)}% downgrade`;
      const distractors: Distractor[] = [
        { value: (V * V) / (254 * (fr + Gd)), mistake: 'misinterpretation' as const, rationale: 'Included only the braking distance (omitted the perception–reaction distance).' },
        { value: V * t + (V * V) / (254 * (fr + Gd)), mistake: 'unit_conversion' as const, rationale: 'Used V in km/h for the reaction distance without converting to m/s.' },
      ];
      if (Gp !== 0) distractors.push({ value: 0.278 * V * t + (V * V) / (254 * fr), mistake: 'assumption' as const, rationale: 'Ignored the effect of grade.' });
      distractors.push({ value: 0.278 * V * t + (V * V) / (127 * (fr + Gd)), mistake: 'wrong_formula' as const, rationale: 'Used 127 (from the curve-radius formula) instead of 254.' });
      return {
        stem: `Compute the stopping sight distance for a design speed of ${V} km/h ${grade}. Use a perception–reaction time of 2.5 s and a coefficient of friction of ${f(fr, 2)}.`,
        formula: 'SSD = 0.278Vt + \\frac{V^2}{254(f \\pm G)}',
        answer: ssd,
        unit: 'm',
        decimals: 1,
        distractors,
        steps: [
          `Reaction distance: 0.278Vt = 0.278(${V})(2.5) = ${f(0.278 * V * t, 2)} m`,
          `Braking distance: V²/[254(f + G)] = ${V}²/[254(${f(fr, 2)} ${Gd >= 0 ? '+' : '−'} ${Math.abs(Gd)})] = ${f((V * V) / (254 * (fr + Gd)), 2)} m`,
          `SSD = ${f(ssd, 1)} m`,
        ],
        explanation: 'SSD is the distance traveled during perception–reaction plus the braking distance. Upgrades shorten braking (+G) and downgrades lengthen it (−G).',
        commonMistakes: ['Omitting the reaction distance.', 'Wrong sign for the grade.', 'Unit conversion of km/h.'],
        expression: `0.278*${V}*2.5+${V}^2/(254*(${fr}+${Gd}))`,
      };
    },
  },
  {
    id: 'te.flow-density-speed',
    subject: 'AMSTC',
    topic: 'TR-TE',
    subtopic: 'Fundamental traffic flow relation q = kv',
    difficulty: 'beginner',
    type: 'formula',
    learningObjective: 'Apply the fundamental relationship of traffic flow.',
    estimatedTimeSeconds: 45,
    sources: [SRC.traffic],
    build(r) {
      const k = r.range(15, 80, 1);
      const v = r.range(30, 90, 5);
      const q = k * v;
      return {
        stem: `On a highway lane, the traffic density is ${k} vehicles/km and the space-mean speed is ${v} km/h. What is the flow rate?`,
        formula: 'q = kv',
        answer: q,
        unit: 'veh/h',
        sig: 5,
        distractors: [
          { value: v / k, mistake: 'misinterpretation', rationale: 'Divided speed by density — dimensionally this is not a flow rate.' },
          { value: (k * v) / 60, mistake: 'unit_conversion', rationale: 'Converted to vehicles per minute.' },
          { value: k + v, mistake: 'arithmetic', rationale: 'Added instead of multiplied.' },
        ],
        steps: [`q = kv = ${k}(${v}) = ${q} veh/h`],
        explanation: 'Flow (veh/h) equals density (veh/km) times space-mean speed (km/h).',
        commonMistakes: ['Using time-mean speed.', 'Unit errors.'],
        expression: `${k}*${v}`,
      };
    },
  },
  {
    id: 'te.peak-hour-factor',
    subject: 'AMSTC',
    topic: 'TR-TE',
    subtopic: 'Peak hour factor',
    difficulty: 'intermediate',
    type: 'computational',
    learningObjective: 'Compute the peak hour factor from 15-minute counts.',
    estimatedTimeSeconds: 75,
    sources: [SRC.traffic],
    build(r) {
      const counts = [r.range(200, 420, 5), r.range(200, 420, 5), r.range(200, 420, 5), r.range(200, 420, 5)];
      const V = counts.reduce((a, b) => a + b, 0);
      const mx = Math.max(...counts);
      const phf = V / (4 * mx);
      return {
        stem: `Fifteen-minute traffic counts during the peak hour at an approach were ${counts.join(', ')} vehicles. Determine the peak hour factor (PHF).`,
        formula: 'PHF = \\frac{V}{4V_{15,max}}',
        answer: phf,
        decimals: 3,
        distractors: [
          { value: (4 * mx) / V, mistake: 'arithmetic', rationale: 'Inverted the ratio.' },
          { value: mx / V, mistake: 'misinterpretation', rationale: 'Divided the peak 15-minute count by the hourly volume (no factor 4).' },
          { value: V / (4 * Math.min(...counts)), mistake: 'wrong_formula', rationale: 'Used the lowest 15-minute count.' },
        ],
        steps: [
          `Hourly volume V = ${counts.join(' + ')} = ${V} veh`,
          `Peak 15-min volume = ${mx} veh`,
          `PHF = ${V}/(4 × ${mx}) = ${f(phf, 3)}`,
        ],
        explanation: 'PHF compares the hourly volume with the flow rate implied by the busiest 15 minutes; it is at most 1.0.',
        commonMistakes: ['Inverting the ratio.', 'Forgetting the factor 4.'],
        expression: `${V}/(4*${mx})`,
      };
    },
  },
  {
    id: 'qs.slab-cement-bags',
    subject: 'AMSTC',
    topic: 'CM-QS',
    subtopic: 'Concrete quantity take-off — cement',
    difficulty: 'beginner',
    type: 'application',
    learningObjective: 'Estimate concrete volume and cement bags from a given mix factor.',
    estimatedTimeSeconds: 90,
    sources: [SRC.estimating],
    build(r) {
      const L = r.range(4, 12, 0.5);
      const W = r.range(3, 8, 0.5);
      const t = r.pick([100, 125, 150, 200]);
      const V = L * W * (t / 1000);
      const bags = Math.ceil(V * 9 - 1e-9);
      return {
        stem: `A concrete slab measures ${n(L)} m × ${n(W)} m and is ${t} mm thick. Using a mix factor of 9.0 bags of 40-kg cement per cubic meter of concrete (given), how many whole bags of cement are required?`,
        formula: 'N_{bags} = \\lceil V \\times 9.0 \\rceil',
        answer: bags,
        unit: 'bags',
        decimals: 0,
        distractors: [
          { value: Math.ceil(L * W * (t / 100) * 9 - 1e-9), mistake: 'unit_conversion', rationale: 'Divided the thickness in mm by 100 instead of 1000 (unit conversion slip).' },
          { value: Math.ceil(V * 7.5 - 1e-9), mistake: 'assumption', rationale: 'Used a different mix factor (7.5 bags/m³) instead of the given 9.0.' },
          { value: Math.ceil(V - 1e-9), mistake: 'misinterpretation', rationale: 'Reported the concrete volume (m³) rounded up, not the bags.' },
        ],
        steps: [
          `Volume: V = ${n(L)} × ${n(W)} × ${f(t / 1000, 3)} = ${f(V, 3)} m³`,
          `Cement: ${f(V, 3)} × 9.0 = ${f(V * 9, 2)} bags → round up to ${bags} bags`,
        ],
        explanation: 'Quantity surveying rounds material counts up to whole units because partial bags cannot be ordered.',
        commonMistakes: ['mm → m conversion.', 'Not rounding up.'],
        expression: `ceil(${L}*${W}*${t}/1000*9-0.000000001)`,
      };
    },
  },
  {
    id: 'cm.earned-value',
    subject: 'AMSTC',
    topic: 'CM-CMPM',
    subtopic: 'Earned value — performance indices',
    difficulty: 'intermediate',
    type: 'application',
    learningObjective: 'Compute CPI or SPI and interpret project performance.',
    estimatedTimeSeconds: 75,
    sources: [SRC.cm],
    build(r) {
      const PV = r.range(10, 60, 0.5);
      const EV = Math.round(PV * r.range(0.7, 1.15, 0.01) * 100) / 100;
      const AC = Math.round(EV * r.range(0.8, 1.25, 0.01) * 100) / 100;
      const askCPI = r.next() < 0.5;
      const val = askCPI ? EV / AC : EV / PV;
      return {
        stem: `At the end of month 6, a building project has a planned value of ₱${f(PV, 2)} M, an earned value of ₱${f(EV, 2)} M and an actual cost of ₱${f(AC, 2)} M. What is the ${askCPI ? 'cost performance index (CPI)' : 'schedule performance index (SPI)'}?`,
        formula: askCPI ? 'CPI = \\frac{EV}{AC}' : 'SPI = \\frac{EV}{PV}',
        answer: val,
        decimals: 3,
        distractors: askCPI
          ? [
              { value: AC / EV, mistake: 'arithmetic', rationale: 'Inverted the ratio (AC/EV).' },
              { value: EV / PV, mistake: 'misinterpretation', rationale: 'Computed SPI instead of CPI.' },
              { value: PV / AC, mistake: 'wrong_formula', rationale: 'Used planned value instead of earned value.' },
            ]
          : [
              { value: PV / EV, mistake: 'arithmetic', rationale: 'Inverted the ratio (PV/EV).' },
              { value: EV / AC, mistake: 'misinterpretation', rationale: 'Computed CPI instead of SPI.' },
              { value: AC / PV, mistake: 'wrong_formula', rationale: 'Used actual cost instead of earned value.' },
            ],
        steps: [
          askCPI ? `CPI = EV/AC = ${f(EV, 2)}/${f(AC, 2)} = ${f(val, 3)}` : `SPI = EV/PV = ${f(EV, 2)}/${f(PV, 2)} = ${f(val, 3)}`,
          `${askCPI ? (val < 1 ? 'CPI < 1 → over budget' : 'CPI ≥ 1 → at or under budget') : val < 1 ? 'SPI < 1 → behind schedule' : 'SPI ≥ 1 → on or ahead of schedule'}`,
        ],
        explanation: 'Earned value compares the value of work actually performed with what was planned (schedule) and what it actually cost (cost).',
        commonMistakes: ['Mixing up CPI and SPI.', 'Inverting ratios.'],
        expression: askCPI ? `${EV}/${AC}` : `${EV}/${PV}`,
      };
    },
  },
  {
    id: 'cm.cpm-duration',
    subject: 'AMSTC',
    topic: 'CM-CMPM',
    subtopic: 'Critical path method — project duration',
    difficulty: 'beginner',
    type: 'situational',
    learningObjective: 'Identify the critical path of a small network and its duration.',
    estimatedTimeSeconds: 90,
    sources: [SRC.cm],
    build(r) {
      const A = r.int(2, 8);
      let B = r.int(3, 12);
      const C = r.int(3, 12);
      if (B === C) B += 2;
      const D = r.int(2, 8);
      const T = A + Math.max(B, C) + D;
      return {
        stem: `A project network has four activities: A (${A} days) starts the project; B (${B} days) and C (${C} days) can both start after A is finished; D (${D} days) can start only when both B and C are finished. What is the minimum project duration?`,
        formula: 'T = A + \\max(B, C) + D',
        answer: T,
        unit: 'days',
        decimals: 0,
        distractors: [
          { value: A + B + C + D, mistake: 'assumption', rationale: 'Assumed all activities are sequential.' },
          { value: A + Math.min(B, C) + D, mistake: 'conceptual', rationale: 'Took the shorter parallel path; the critical path is the longest path.' },
          { value: A + B + C, mistake: 'arithmetic', rationale: 'Omitted activity D and summed both parallel activities.' },
        ],
        steps: [
          `Path A–B–D = ${A} + ${B} + ${D} = ${A + B + D} days`,
          `Path A–C–D = ${A} + ${C} + ${D} = ${A + C + D} days`,
          `Critical path = longest = ${T} days (${B > C ? 'A–B–D' : 'A–C–D'})`,
        ],
        explanation: 'The project cannot finish before its longest chain of dependent activities; that chain is the critical path and its activities have zero total float.',
        commonMistakes: ['Summing all durations.', 'Choosing the shortest path.'],
        expression: `${A}+max(${B},${C})+${D}`,
      };
    },
  },
];
