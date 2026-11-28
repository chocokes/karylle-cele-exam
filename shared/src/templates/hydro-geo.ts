import { type Distractor, type QuestionTemplate, n, f, SRC, G, GAMMA_W, sind, tand } from './engine';

const TERZAGHI: Record<number, { Nc: number; Nq: number; Ng: number }> = {
  20: { Nc: 17.69, Nq: 7.44, Ng: 3.64 },
  25: { Nc: 25.13, Nq: 12.72, Ng: 8.34 },
  30: { Nc: 37.16, Nq: 22.46, Ng: 19.13 },
  35: { Nc: 57.75, Nq: 41.44, Ng: 45.41 },
};

export const HYDRO_GEO_TEMPLATES: QuestionTemplate[] = [
  {
    id: 'hy.pressure-depth',
    subject: 'HGE',
    topic: 'HY-HS',
    subtopic: 'Pressure variation with depth',
    difficulty: 'beginner',
    type: 'computational',
    learningObjective: 'Compute gauge pressure in a liquid of given specific gravity.',
    estimatedTimeSeconds: 60,
    sources: [SRC.hydraulics],
    build(r) {
      const liquid = r.pick([
        { name: 'oil', sg: 0.85 },
        { name: 'oil', sg: 0.8 },
        { name: 'seawater', sg: 1.03 },
        { name: 'glycerin', sg: 1.26 },
        { name: 'fresh water', sg: 1.0 },
      ]);
      const h = r.range(1, 30, 0.5);
      const p = liquid.sg * GAMMA_W * h;
      const distractors: Distractor[] = [
        { value: p + 101.325, mistake: 'misinterpretation' as const, rationale: 'Added atmospheric pressure — that is absolute pressure, not gauge.' },
        { value: liquid.sg * h, mistake: 'unit_conversion' as const, rationale: 'Omitted the unit weight of water (9.81 kN/m³).' },
      ];
      if (liquid.sg !== 1) distractors.push({ value: GAMMA_W * h, mistake: 'assumption' as const, rationale: 'Ignored the specific gravity of the liquid (treated it as water).' });
      distractors.push({ value: (GAMMA_W * h) / liquid.sg, mistake: 'arithmetic' as const, rationale: 'Divided by the specific gravity instead of multiplying.' });
      return {
        stem: `What is the gauge pressure at a depth of ${n(h)} m below the free surface of ${liquid.name} (SG = ${liquid.sg}) in an open tank?`,
        formula: 'p = \\gamma h = (SG)\\gamma_w h',
        answer: p,
        unit: 'kPa',
        distractors,
        steps: [
          `γ = SG·γw = ${liquid.sg}(9.81) = ${f(liquid.sg * GAMMA_W, 4)} kN/m³`,
          `p = γh = ${f(liquid.sg * GAMMA_W, 4)}(${n(h)}) = ${n(p)} kPa (gauge)`,
        ],
        explanation: 'In a static liquid, pressure increases linearly with depth at the rate of the liquid’s unit weight. Gauge pressure is measured relative to atmospheric pressure.',
        commonMistakes: ['Confusing gauge and absolute pressure.', 'Ignoring SG.'],
        expression: `${liquid.sg}*9.81*${h}`,
      };
    },
  },
  {
    id: 'hy.gate-force',
    subject: 'HGE',
    topic: 'HY-HS',
    subtopic: 'Hydrostatic force on a submerged vertical plane',
    difficulty: 'intermediate',
    type: 'computational',
    learningObjective: 'Compute total hydrostatic force and center of pressure on a vertical rectangular gate.',
    estimatedTimeSeconds: 150,
    sources: [SRC.hydraulics],
    build(r) {
      const b = r.range(1, 4, 0.5);
      const H = r.range(1, 3, 0.5);
      const d = r.range(0.5, 5, 0.5);
      const yc = d + H / 2;
      const A = b * H;
      const F = GAMMA_W * yc * A;
      const yp = yc + (H * H) / (12 * yc);
      const askForce = r.next() < 0.6;
      if (askForce) {
        return {
          stem: `A vertical rectangular gate ${n(b)} m wide and ${n(H)} m high has its top edge ${n(d)} m below the water surface. Determine the total hydrostatic force on the gate.`,
          formula: 'F = \\gamma \\bar{h} A',
          answer: F,
          unit: 'kN',
          distractors: [
            { value: GAMMA_W * d * A, mistake: 'assumption', rationale: 'Used the depth to the top edge instead of to the centroid.' },
            { value: GAMMA_W * (d + H) * A, mistake: 'assumption', rationale: 'Used the depth to the bottom edge instead of to the centroid.' },
            { value: 0.5 * GAMMA_W * H * H * b, mistake: 'wrong_formula', rationale: 'Used ½γH²b, valid only when the top edge is at the surface.' },
          ],
          steps: [
            `Depth to centroid: h̄ = ${n(d)} + ${n(H)}/2 = ${n(yc)} m`,
            `Area: A = ${n(b)}(${n(H)}) = ${n(A)} m²`,
            `F = 9.81(${n(yc)})(${n(A)}) = ${n(F)} kN`,
          ],
          explanation: 'The resultant hydrostatic force on a plane area equals the pressure at its centroid times its area.',
          commonMistakes: ['Using the depth to an edge instead of the centroid.'],
          expression: `9.81*(${d}+${H}/2)*${b}*${H}`,
        };
      }
      return {
        stem: `A vertical rectangular gate ${n(b)} m wide and ${n(H)} m high has its top edge ${n(d)} m below the water surface. How far below the water surface is the center of pressure?`,
        formula: 'y_p = \\bar{y} + \\frac{I_g}{A\\bar{y}}',
        answer: yp,
        unit: 'm',
        decimals: 3,
        distractors: [
          { value: yc, mistake: 'conceptual', rationale: 'Assumed the center of pressure coincides with the centroid.' },
          { value: yc + (b * H ** 3) / 12 / A, mistake: 'arithmetic', rationale: 'Forgot to divide the I/A term by ȳ.' },
          { value: d + (2 * H) / 3, mistake: 'wrong_formula', rationale: 'Used the 2H/3 rule, valid only when the gate top is at the surface.' },
        ],
        steps: [
          `ȳ = ${n(d)} + ${n(H)}/2 = ${n(yc)} m; I_g = bH³/12 = ${n((b * H ** 3) / 12)} m⁴; A = ${n(A)} m²`,
          `y_p = ${n(yc)} + ${n((b * H ** 3) / 12)}/(${n(A)} × ${n(yc)}) = ${f(yp, 3)} m`,
        ],
        explanation: 'Pressure increases with depth, so the resultant acts below the centroid; the offset I_g/(Aȳ) shrinks as the gate gets deeper.',
        commonMistakes: ['Assuming y_p = ȳ.', 'Using the surface-gate 2H/3 rule for a submerged gate.'],
        expression: `(${d}+${H}/2)+(${H}^2)/(12*(${d}+${H}/2))`,
      };
    },
  },
  {
    id: 'hy.floating-block',
    subject: 'HGE',
    topic: 'HY-BF',
    subtopic: 'Archimedes principle — draft of a floating body',
    difficulty: 'beginner',
    type: 'computational',
    learningObjective: 'Use the equality of weight and buoyant force to find the submerged depth.',
    estimatedTimeSeconds: 75,
    sources: [SRC.hydraulics],
    build(r) {
      const h = r.range(0.2, 1.2, 0.05);
      const s = r.range(0.45, 0.9, 0.05);
      const fl = r.pick([{ name: 'fresh water', sg: 1.0 }, { name: 'seawater (SG = 1.03)', sg: 1.03 }]);
      const depth = (h * s) / fl.sg;
      const distractors: Distractor[] = [
        { value: h * (1 - s / fl.sg), mistake: 'misinterpretation' as const, rationale: 'Computed the height above the liquid surface (freeboard).' },
        { value: h * fl.sg / s, mistake: 'arithmetic' as const, rationale: 'Inverted the ratio of specific gravities.' },
      ];
      if (fl.sg !== 1) distractors.push({ value: h * s, mistake: 'assumption' as const, rationale: 'Assumed fresh water although the block floats in seawater.' });
      distractors.push({ value: h * s * s, mistake: 'arithmetic' as const, rationale: 'Applied the specific gravity twice.' });
      return {
        stem: `A rectangular timber block (SG = ${f(s, 2)}) with a height of ${f(h, 2)} m floats upright in ${fl.name}. What is the depth of the block below the liquid surface?`,
        formula: '\\gamma_{body} V = \\gamma_{fluid} V_{sub} \\Rightarrow D = h\\frac{SG_{body}}{SG_{fluid}}',
        answer: depth,
        unit: 'm',
        decimals: 3,
        distractors,
        steps: [
          'Weight = buoyant force: SG_b·γw·(A·h) = SG_f·γw·(A·D)',
          `D = h(SG_b/SG_f) = ${f(h, 2)}(${f(s, 2)}/${fl.sg}) = ${f(depth, 3)} m`,
        ],
        explanation: 'A floating body displaces its own weight of liquid; for a prism the draft is proportional to the ratio of specific gravities.',
        commonMistakes: ['Reporting freeboard instead of draft.', 'Ignoring the liquid’s SG.'],
        expression: `${h}*${s}/${fl.sg}`,
      };
    },
  },
  {
    id: 'hy.continuity',
    subject: 'HGE',
    topic: 'HY-FF',
    subtopic: 'Continuity equation',
    difficulty: 'beginner',
    type: 'formula',
    learningObjective: 'Apply continuity (A₁v₁ = A₂v₂) to a pipe reducer.',
    estimatedTimeSeconds: 60,
    sources: [SRC.hydraulics],
    build(r) {
      const D1 = r.range(150, 400, 25);
      const D2 = Math.round(D1 * r.range(0.4, 0.75, 0.05) / 5) * 5;
      const v1 = r.range(0.8, 3, 0.1);
      const v2 = v1 * (D1 / D2) ** 2;
      return {
        stem: `Water flows through a pipe that reduces from ${D1} mm to ${D2} mm in diameter. If the velocity in the ${D1}-mm pipe is ${n(v1)} m/s, what is the velocity in the ${D2}-mm pipe?`,
        formula: 'A_1v_1 = A_2v_2 \\Rightarrow v_2 = v_1\\left(\\frac{D_1}{D_2}\\right)^2',
        answer: v2,
        unit: 'm/s',
        distractors: [
          { value: v1 * (D1 / D2), mistake: 'wrong_formula', rationale: 'Used the diameter ratio instead of the area ratio (diameter squared).' },
          { value: v1 * (D2 / D1) ** 2, mistake: 'arithmetic', rationale: 'Inverted the ratio — velocity must increase in the smaller pipe.' },
          { value: v1 * (D1 / D2) ** 3, mistake: 'arithmetic', rationale: 'Cubed the diameter ratio.' },
        ],
        steps: [`v₂ = ${n(v1)}(${D1}/${D2})² = ${n(v2)} m/s`],
        explanation: 'For incompressible steady flow, the discharge Q = Av is constant, so velocity varies inversely with area (∝ 1/D²).',
        commonMistakes: ['Using diameters instead of areas.', 'Inverting the ratio.'],
        expression: `${v1}*(${D1}/${D2})^2`,
      };
    },
  },
  {
    id: 'hy.orifice-flow',
    subject: 'HGE',
    topic: 'HY-FF',
    subtopic: 'Flow through a small orifice',
    difficulty: 'intermediate',
    type: 'computational',
    learningObjective: 'Compute actual discharge through an orifice using a coefficient of discharge.',
    estimatedTimeSeconds: 90,
    sources: [SRC.hydraulics],
    build(r) {
      const Cd = r.range(0.6, 0.65, 0.01);
      const d = r.range(25, 100, 5);
      const h = r.range(1, 6, 0.25);
      const A = (Math.PI * (d / 1000) ** 2) / 4;
      const Q = Cd * A * Math.sqrt(2 * G * h) * 1000;
      return {
        stem: `Water discharges from a tank through a sharp-edged circular orifice ${d} mm in diameter under a constant head of ${n(h)} m. If the coefficient of discharge is ${f(Cd, 2)}, what is the discharge?`,
        formula: 'Q = C_d A\\sqrt{2gh}',
        answer: Q,
        unit: 'L/s',
        distractors: [
          { value: A * Math.sqrt(2 * G * h) * 1000, mistake: 'assumption', rationale: 'Computed the ideal (theoretical) discharge — omitted C_d.' },
          { value: Cd * A * Math.sqrt(G * h) * 1000, mistake: 'wrong_formula', rationale: 'Used √(gh) instead of √(2gh).' },
          { value: Q / 1000, mistake: 'unit_conversion', rationale: 'Reported m³/s as if it were L/s.' },
        ],
        steps: [
          `A = π(${f(d / 1000, 3)})²/4 = ${n(A)} m²`,
          `v_t = √(2gh) = √(2 × 9.81 × ${n(h)}) = ${f(Math.sqrt(2 * G * h), 4)} m/s`,
          `Q = ${f(Cd, 2)}(${n(A)})(${f(Math.sqrt(2 * G * h), 4)}) = ${n(Q / 1000)} m³/s = ${n(Q)} L/s`,
        ],
        explanation: 'Torricelli’s theorem gives the ideal jet velocity; C_d accounts for jet contraction and velocity losses.',
        commonMistakes: ['Forgetting C_d.', 'Unit conversion between m³/s and L/s.'],
        expression: `${Cd}*pi*(${d}/1000)^2/4*sqrt(2*9.81*${h})*1000`,
      };
    },
  },
  {
    id: 'hy.darcy-weisbach',
    subject: 'HGE',
    topic: 'HY-FF',
    subtopic: 'Pipe friction loss — Darcy–Weisbach',
    difficulty: 'advanced',
    type: 'computational',
    learningObjective: 'Compute head loss in a pipe from discharge, diameter and friction factor.',
    estimatedTimeSeconds: 150,
    sources: [SRC.hydraulics],
    build(r) {
      const fr = r.range(0.015, 0.03, 0.001);
      const L = r.range(100, 1000, 50);
      const D = r.range(150, 600, 50);
      const Q = r.range(20, 200, 5);
      const v = (Q / 1000) / ((Math.PI * (D / 1000) ** 2) / 4);
      const hf = (fr * L * v * v) / (2 * G * (D / 1000));
      return {
        stem: `Water flows at ${n(Q)} L/s through a ${n(L)}-m long pipe with a diameter of ${D} mm. If the Darcy friction factor is ${f(fr, 3)}, what is the head loss due to friction?`,
        formula: 'h_f = f\\frac{L}{D}\\frac{v^2}{2g}',
        answer: hf,
        unit: 'm',
        distractors: [
          { value: hf * 2, mistake: 'arithmetic', rationale: 'Used v²/g instead of v²/(2g).' },
          { value: hf / 1000, mistake: 'unit_conversion', rationale: 'Used D in millimeters in the L/D ratio.' },
          { value: (fr * L * (Q / 1000) ** 2) / (2 * G * (D / 1000)), mistake: 'misinterpretation', rationale: 'Substituted the discharge Q for the velocity v.' },
        ],
        steps: [
          `v = Q/A = ${f(Q / 1000, 3)}/[π(${f(D / 1000, 3)})²/4] = ${f(v, 4)} m/s`,
          `$h_f = ${f(fr, 3)}\\cdot\\frac{${n(L)}}{${f(D / 1000, 3)}}\\cdot\\frac{(${f(v, 4)})^2}{2(9.81)} = ${n(hf)}$ m`,
        ],
        explanation: 'Darcy–Weisbach expresses friction loss as a multiple of the velocity head; compute the mean velocity from continuity first.',
        commonMistakes: ['Using Q instead of v.', 'Unit inconsistency in D.'],
        expression: `${fr}*${L}/(${D}/1000)*((${Q}/1000)/(pi*(${D}/1000)^2/4))^2/(2*9.81)`,
      };
    },
  },
  {
    id: 'hy.manning-rect',
    subject: 'HGE',
    topic: 'HY-FF',
    subtopic: 'Open channel flow — Manning equation',
    difficulty: 'advanced',
    type: 'computational',
    learningObjective: 'Compute discharge in a rectangular channel using Manning’s equation.',
    estimatedTimeSeconds: 150,
    sources: [SRC.hydraulics],
    build(r) {
      const b = r.range(2, 6, 0.5);
      const y = r.range(0.5, 2, 0.1);
      const nn = r.pick([0.012, 0.013, 0.015, 0.017, 0.02, 0.025]);
      const S = r.pick([0.0005, 0.001, 0.0015, 0.002, 0.003]);
      const A = b * y;
      const P = b + 2 * y;
      const R = A / P;
      const Q = (1 / nn) * A * R ** (2 / 3) * Math.sqrt(S);
      return {
        stem: `A rectangular concrete channel ${n(b)} m wide carries water at a uniform depth of ${n(y)} m. The channel slope is ${S} and Manning’s n = ${nn}. What is the discharge?`,
        formula: 'Q = \\frac{1}{n}AR^{2/3}S^{1/2}',
        answer: Q,
        unit: 'm³/s',
        distractors: [
          { value: (1 / nn) * A * (A / b) ** (2 / 3) * Math.sqrt(S), mistake: 'assumption', rationale: 'Took the wetted perimeter as the bottom width only.' },
          { value: (1 / nn) * R ** (2 / 3) * Math.sqrt(S), mistake: 'misinterpretation', rationale: 'Computed the velocity V, not the discharge Q.' },
          { value: (1 / nn) * A * R ** (2 / 3) * Math.sqrt(S * 100), mistake: 'unit_conversion', rationale: 'Used the slope in percent instead of as a decimal.' },
        ],
        steps: [
          `A = by = ${n(b)}(${n(y)}) = ${n(A)} m²; P = b + 2y = ${n(P)} m`,
          `R = A/P = ${f(R, 4)} m`,
          `Q = (1/${nn})(${n(A)})(${f(R, 4)})^(2/3)(${S})^(1/2) = ${n(Q)} m³/s`,
        ],
        explanation: 'Manning’s equation relates mean velocity to hydraulic radius and slope; the wetted perimeter includes both sides and the bottom.',
        commonMistakes: ['Wrong wetted perimeter.', 'Reporting V instead of Q.'],
        expression: `(1/${nn})*${A}*(${A}/${P})^(2/3)*sqrt(${S})`,
      };
    },
  },
  {
    id: 'hy.rotating-vessel',
    subject: 'HGE',
    topic: 'HY-RE',
    subtopic: 'Rotating vessel — paraboloid of revolution',
    difficulty: 'intermediate',
    type: 'computational',
    learningObjective: 'Compute the rise of the free surface in a rotating cylinder.',
    estimatedTimeSeconds: 100,
    sources: [SRC.hydraulics],
    build(r) {
      const rad = r.range(0.2, 0.8, 0.05);
      const N = r.range(60, 200, 10);
      const w = (2 * Math.PI * N) / 60;
      const h = (w * w * rad * rad) / (2 * G);
      return {
        stem: `An open cylindrical vessel with a radius of ${f(rad, 2)} m, partly filled with water, is rotated about its vertical axis at ${N} rpm. What is the height of the paraboloid (vertical distance from the vertex to the water surface at the wall)?`,
        formula: 'h = \\frac{\\omega^2 r^2}{2g}',
        answer: h,
        unit: 'm',
        distractors: [
          { value: (N * N * rad * rad) / (2 * G), mistake: 'unit_conversion', rationale: 'Used ω in rpm instead of rad/s.' },
          { value: (w * w * rad * rad) / G, mistake: 'arithmetic', rationale: 'Omitted the 2 in 2g.' },
          { value: (w * w * rad) / (2 * G), mistake: 'arithmetic', rationale: 'Did not square the radius.' },
        ],
        steps: [
          `ω = 2πN/60 = 2π(${N})/60 = ${f(w, 4)} rad/s`,
          `h = ω²r²/(2g) = (${f(w, 4)})²(${f(rad, 2)})²/(2 × 9.81) = ${n(h)} m`,
        ],
        explanation: 'In forced-vortex rotation, the free surface is a paraboloid whose height above the vertex grows with ω²r².',
        commonMistakes: ['Not converting rpm to rad/s.', 'Dropping the 2 in 2g.'],
        expression: `(2*pi*${N}/60)^2*${rad}^2/(2*9.81)`,
      };
    },
  },
  {
    id: 'hy.jet-force',
    subject: 'HGE',
    topic: 'HY-HD',
    subtopic: 'Impulse–momentum — jet on a fixed flat plate',
    difficulty: 'intermediate',
    type: 'computational',
    learningObjective: 'Apply the momentum equation to a jet striking a fixed plate normally.',
    estimatedTimeSeconds: 90,
    sources: [SRC.hydraulics],
    build(r) {
      const d = r.range(25, 75, 5);
      const v = r.range(10, 40, 1);
      const A = (Math.PI * (d / 1000) ** 2) / 4;
      const F = 1000 * A * v * v;
      return {
        stem: `A horizontal water jet ${d} mm in diameter with a velocity of ${n(v)} m/s strikes a fixed flat plate held normal to the jet. Neglecting friction, what force is exerted on the plate?`,
        formula: 'F = \\rho Q v = \\rho A v^2',
        answer: F,
        unit: 'N',
        distractors: [
          { value: 0.5 * 1000 * A * v * v, mistake: 'wrong_formula', rationale: 'Used the dynamic pressure ½ρv² times area.' },
          { value: 1000 * A * v, mistake: 'misinterpretation', rationale: 'Computed the mass flow rate ρQ (kg/s), not the force.' },
          { value: 2 * 1000 * A * v * v, mistake: 'assumption', rationale: 'Assumed the jet is reversed 180° (cup-shaped vane).' },
        ],
        steps: [
          `A = π(${f(d / 1000, 3)})²/4 = ${n(A)} m²; Q = Av = ${n(A * v)} m³/s`,
          `F = ρQv = 1000(${n(A * v)})(${n(v)}) = ${n(F)} N`,
        ],
        explanation: 'The plate destroys the jet’s momentum in its original direction; the force equals the rate of change of momentum ρQ(v − 0).',
        commonMistakes: ['Using ½ρv²A.', 'Confusing mass flow with force.'],
        expression: `1000*pi*(${d}/1000)^2/4*${v}^2`,
      };
    },
  },
  {
    id: 'ws.max-day-demand',
    subject: 'HGE',
    topic: 'HY-WS',
    subtopic: 'Water demand estimation',
    difficulty: 'beginner',
    type: 'application',
    learningObjective: 'Estimate maximum-day water demand from population and per-capita consumption.',
    estimatedTimeSeconds: 60,
    sources: [SRC.water],
    build(r) {
      const P = r.range(10000, 200000, 1000);
      const q = r.range(150, 300, 10);
      const k = 1.5;
      const Q = (P * q * k) / 1000;
      return {
        stem: `A town has a design population of ${n(P, 8)} with an average per-capita consumption of ${q} L/day. Using a maximum-day factor of 1.5 (given), what is the maximum-day demand?`,
        formula: 'Q_{max\\,day} = k \\cdot P \\cdot q',
        answer: Q,
        unit: 'm³/day',
        sig: 5,
        distractors: [
          { value: (P * q) / 1000, mistake: 'assumption', rationale: 'Gave the average-day demand (ignored the maximum-day factor).' },
          { value: Q / 24, mistake: 'unit_conversion', rationale: 'Converted to m³/h but labeled as per day.' },
          { value: (P * q) / (1000 * k), mistake: 'arithmetic', rationale: 'Divided by the peaking factor.' },
        ],
        steps: [
          `Average day: Q_avg = ${n(P, 8)} × ${q} L/day = ${n((P * q) / 1000, 8)} m³/day`,
          `Maximum day: Q_max = 1.5 × ${n((P * q) / 1000, 8)} = ${n(Q, 8)} m³/day`,
        ],
        explanation: 'Water systems are sized for peak demands; peaking factors convert average demand to maximum-day or peak-hour demand.',
        commonMistakes: ['Forgetting the peaking factor.', 'L to m³ conversion.'],
        expression: `${P}*${q}*1.5/1000`,
      };
    },
  },
  {
    id: 'ge.unit-weight',
    subject: 'HGE',
    topic: 'GE-SP',
    subtopic: 'Phase relationships — dry and saturated unit weight',
    difficulty: 'beginner',
    type: 'formula',
    learningObjective: 'Compute dry or saturated unit weight from Gs and e.',
    estimatedTimeSeconds: 60,
    sources: [SRC.geotech],
    build(r) {
      const Gs = r.range(2.6, 2.75, 0.01);
      const e = r.range(0.5, 1.0, 0.05);
      const dry = r.next() < 0.5;
      const gd = (Gs * GAMMA_W) / (1 + e);
      const gs = ((Gs + e) * GAMMA_W) / (1 + e);
      const ans = dry ? gd : gs;
      return {
        stem: `A soil sample has a specific gravity of solids Gs = ${f(Gs, 2)} and a void ratio e = ${f(e, 2)}. Determine its ${dry ? 'dry unit weight' : 'saturated unit weight'}.`,
        formula: dry ? '\\gamma_d = \\frac{G_s\\gamma_w}{1+e}' : '\\gamma_{sat} = \\frac{(G_s+e)\\gamma_w}{1+e}',
        answer: ans,
        unit: 'kN/m³',
        distractors: dry
          ? [
              { value: gs, mistake: 'misinterpretation', rationale: 'Computed the saturated unit weight.' },
              { value: (Gs * GAMMA_W) / e, mistake: 'wrong_formula', rationale: 'Divided by e instead of (1 + e).' },
              { value: Gs * GAMMA_W, mistake: 'conceptual', rationale: 'Gave the unit weight of the solids alone (no voids).' },
            ]
          : [
              { value: gd, mistake: 'misinterpretation', rationale: 'Computed the dry unit weight.' },
              { value: gs - GAMMA_W, mistake: 'misinterpretation', rationale: 'Computed the submerged (buoyant) unit weight.' },
              { value: ((Gs + e) * GAMMA_W) / e, mistake: 'wrong_formula', rationale: 'Divided by e instead of (1 + e).' },
            ],
        steps: [
          dry
            ? `γd = ${f(Gs, 2)}(9.81)/(1 + ${f(e, 2)}) = ${f(gd, 3)} kN/m³`
            : `γsat = (${f(Gs, 2)} + ${f(e, 2)})(9.81)/(1 + ${f(e, 2)}) = ${f(gs, 3)} kN/m³`,
        ],
        explanation: 'Take a unit volume of solids (Vs = 1): voids volume = e, total volume = 1 + e. Weight of solids = Gsγw; when saturated, the voids add eγw of water.',
        commonMistakes: ['Dividing by e instead of 1 + e.', 'Mixing dry, saturated and buoyant unit weights.'],
        expression: dry ? `${Gs}*9.81/(1+${e})` : `(${Gs}+${e})*9.81/(1+${e})`,
      };
    },
  },
  {
    id: 'ge.porosity',
    subject: 'HGE',
    topic: 'GE-SP',
    subtopic: 'Void ratio and porosity',
    difficulty: 'beginner',
    type: 'formula',
    learningObjective: 'Convert void ratio to porosity.',
    estimatedTimeSeconds: 45,
    sources: [SRC.geotech],
    build(r) {
      const e = r.range(0.4, 1.4, 0.05);
      const nn = e / (1 + e);
      return {
        stem: `A clay specimen has a void ratio of ${f(e, 2)}. What is its porosity?`,
        formula: 'n = \\frac{e}{1+e}',
        answer: nn,
        decimals: 3,
        distractors: [
          { value: e, mistake: 'conceptual', rationale: 'Assumed porosity equals void ratio.' },
          { value: 1 / (1 + e), mistake: 'wrong_formula', rationale: 'Computed the volume fraction of solids 1/(1 + e).' },
          { value: e * (1 + e), mistake: 'arithmetic', rationale: 'Multiplied by (1 + e) instead of dividing.' },
        ],
        steps: [`n = e/(1 + e) = ${f(e, 2)}/(1 + ${f(e, 2)}) = ${f(nn, 3)}`],
        explanation: 'Void ratio compares voids to solids; porosity compares voids to total volume. Porosity is always less than 1.',
        commonMistakes: ['Confusing e and n.'],
        expression: `${e}/(1+${e})`,
      };
    },
  },
  {
    id: 'ge.degree-saturation',
    subject: 'HGE',
    topic: 'GE-SP',
    subtopic: 'Degree of saturation — Se = wGs',
    difficulty: 'intermediate',
    type: 'computational',
    learningObjective: 'Use Se = wGs to compute the degree of saturation.',
    estimatedTimeSeconds: 75,
    sources: [SRC.geotech],
    build(r) {
      const e = r.range(0.5, 1.0, 0.05);
      const Gs = r.range(2.6, 2.75, 0.01);
      const target = r.range(45, 98, 1) / 100;
      const w = Math.round(((target * e) / Gs) * 1000) / 10; // %
      const S = ((w / 100) * Gs) / e * 100;
      return {
        stem: `A soil has a water content of ${f(w, 1)}%, a specific gravity of solids of ${f(Gs, 2)} and a void ratio of ${f(e, 2)}. What is its degree of saturation?`,
        formula: 'S = \\frac{wG_s}{e}',
        answer: S,
        unit: '%',
        decimals: 1,
        distractors: [
          { value: ((w / 100) * e) / Gs * 100, mistake: 'wrong_formula', rationale: 'Swapped Gs and e in Se = wGs.' },
          { value: (w / 100) * Gs * 100, mistake: 'arithmetic', rationale: 'Forgot to divide by e.' },
          { value: ((w / 100) * Gs) / (1 + e) * 100, mistake: 'wrong_formula', rationale: 'Divided by (1 + e) instead of e.' },
        ],
        steps: [`S = wGs/e = (${f(w / 100, 3)})(${f(Gs, 2)})/${f(e, 2)} = ${f(S, 1)}%`],
        explanation: 'With Vs = 1, the volume of water is wGs and the volume of voids is e; their ratio is the degree of saturation.',
        commonMistakes: ['Using w in percent inside the formula without converting.', 'Swapping Gs and e.'],
        expression: `${w}/100*${Gs}/${e}*100`,
      };
    },
  },
  {
    id: 'ge.darcy-seepage',
    subject: 'HGE',
    topic: 'GE-FFS',
    subtopic: "Darcy's law — seepage quantity",
    difficulty: 'intermediate',
    type: 'computational',
    learningObjective: "Compute seepage using Darcy's law with unit conversion.",
    estimatedTimeSeconds: 100,
    sources: [SRC.geotech],
    build(r) {
      const k = r.pick([0.001, 0.002, 0.005, 0.01, 0.02]);
      const dh = r.range(1, 5, 0.5);
      const L = r.range(5, 30, 1);
      const A = r.range(1, 10, 0.5);
      const Q = (k / 100) * (dh / L) * A * 86400;
      return {
        stem: `Water seeps through a sand layer with a coefficient of permeability of ${k} cm/s. The head loss across a flow length of ${n(L)} m is ${n(dh)} m and the cross-sectional area of flow is ${n(A)} m². What is the seepage quantity?`,
        formula: 'Q = kiA,\\quad i = \\frac{\\Delta h}{L}',
        answer: Q,
        unit: 'm³/day',
        distractors: [
          { value: k * (dh / L) * A * 86400, mistake: 'unit_conversion', rationale: 'Used k in cm/s as if it were m/s.' },
          { value: (k / 100) * A * 86400, mistake: 'misinterpretation', rationale: 'Omitted the hydraulic gradient (took i = 1).' },
          { value: (k / 100) * (dh / L) * A, mistake: 'unit_conversion', rationale: 'Gave the discharge per second labeled as per day.' },
        ],
        steps: [
          `k = ${k} cm/s = ${k / 100} m/s; i = Δh/L = ${n(dh)}/${n(L)} = ${f(dh / L, 4)}`,
          `Q = kiA = ${k / 100}(${f(dh / L, 4)})(${n(A)}) = ${n((k / 100) * (dh / L) * A)} m³/s`,
          `Q = ${n((k / 100) * (dh / L) * A)} × 86,400 = ${n(Q)} m³/day`,
        ],
        explanation: "Darcy's law states that discharge velocity is proportional to the hydraulic gradient (v = ki) in laminar flow through soil.",
        commonMistakes: ['cm/s → m/s conversion.', 'Seconds vs days.'],
        expression: `${k}/100*(${dh}/${L})*${A}*86400`,
      };
    },
  },
  {
    id: 'ge.effective-stress',
    subject: 'HGE',
    topic: 'GE-STR',
    subtopic: 'Effective stress in layered soil',
    difficulty: 'board',
    type: 'situational',
    learningObjective: 'Compute total stress, pore pressure and effective stress at depth.',
    estimatedTimeSeconds: 150,
    sources: [SRC.geotech],
    build(r) {
      const H1 = r.range(2, 5, 0.5);
      const gd = r.range(15, 17.5, 0.5);
      const H2 = r.range(3, 8, 0.5);
      const gsat = r.range(18, 20.5, 0.5);
      const sigma = gd * H1 + gsat * H2;
      const u = GAMMA_W * H2;
      const eff = sigma - u;
      return {
        stem: `A soil profile consists of ${n(H1)} m of dry sand (γd = ${n(gd)} kN/m³) over ${n(H2)} m of saturated clay (γsat = ${n(gsat)} kN/m³). The water table is at the top of the clay. What is the effective stress at the bottom of the clay layer?`,
        formula: "\\sigma' = \\sigma - u",
        answer: eff,
        unit: 'kPa',
        distractors: [
          { value: sigma, mistake: 'misinterpretation', rationale: 'Gave the total stress (did not subtract pore water pressure).' },
          { value: gsat * (H1 + H2) - u, mistake: 'assumption', rationale: 'Treated the sand above the water table as saturated.' },
          { value: sigma - GAMMA_W * (H1 + H2), mistake: 'conceptual', rationale: 'Computed pore pressure from the ground surface instead of from the water table.' },
        ],
        steps: [
          `Total stress: σ = ${n(gd)}(${n(H1)}) + ${n(gsat)}(${n(H2)}) = ${n(sigma)} kPa`,
          `Pore pressure: u = 9.81(${n(H2)}) = ${n(u)} kPa`,
          `Effective stress: σ′ = ${n(sigma)} − ${n(u)} = ${n(eff)} kPa`,
        ],
        explanation: 'Terzaghi’s principle: soil behavior is governed by effective stress, the part of total stress carried by the soil skeleton.',
        commonMistakes: ['Reporting total stress.', 'Measuring pore pressure from the ground surface.'],
        expression: `${gd}*${H1}+${gsat}*${H2}-9.81*${H2}`,
      };
    },
  },
  {
    id: 'ge.terzaghi-strip',
    subject: 'HGE',
    topic: 'GE-BC',
    subtopic: "Terzaghi's bearing capacity — strip footing",
    difficulty: 'board',
    type: 'computational',
    learningObjective: "Compute ultimate bearing capacity using Terzaghi's equation for a strip footing.",
    estimatedTimeSeconds: 180,
    sources: [SRC.geotech],
    build(r) {
      const phi = r.pick([20, 25, 30, 35]);
      const N = TERZAGHI[phi];
      const c = r.pick([0, 0, 10, 15, 20, 25]);
      const g = r.range(16, 19, 0.5);
      const Df = r.range(1, 2, 0.25);
      const B = r.range(1, 3, 0.25);
      const q = g * Df;
      const qu = c * N.Nc + q * N.Nq + 0.5 * g * B * N.Ng;
      return {
        stem: `A strip footing ${n(B)} m wide is founded ${n(Df)} m below the ground surface in a soil with c = ${c} kPa, φ = ${phi}° and γ = ${n(g)} kN/m³ (water table is deep). Using Terzaghi's bearing capacity factors Nc = ${N.Nc}, Nq = ${N.Nq} and Nγ = ${N.Ng}, determine the ultimate bearing capacity.`,
        formula: 'q_{ult} = cN_c + qN_q + \\frac{1}{2}\\gamma BN_\\gamma',
        answer: qu,
        unit: 'kPa',
        distractors: [
          { value: c * N.Nc + q * N.Nq + g * B * N.Ng, mistake: 'arithmetic', rationale: 'Omitted the ½ in the γ term.' },
          { value: c * N.Nc + 0.5 * g * B * N.Ng, mistake: 'conceptual', rationale: 'Ignored the overburden (surcharge) term qNq.' },
          { value: 1.3 * c * N.Nc + q * N.Nq + 0.4 * g * B * N.Ng, mistake: 'wrong_formula', rationale: 'Used the square-footing form (1.3cNc + qNq + 0.4γBNγ).' },
        ],
        steps: [
          `Overburden pressure: q = γDf = ${n(g)}(${n(Df)}) = ${n(q)} kPa`,
          `cNc = ${c}(${N.Nc}) = ${n(c * N.Nc)} kPa`,
          `qNq = ${n(q)}(${N.Nq}) = ${n(q * N.Nq)} kPa`,
          `½γBNγ = 0.5(${n(g)})(${n(B)})(${N.Ng}) = ${n(0.5 * g * B * N.Ng)} kPa`,
          `q_ult = ${n(qu)} kPa`,
        ],
        explanation: 'Terzaghi’s equation sums contributions from cohesion, surcharge above the base, and the self-weight of the soil wedge below the footing.',
        commonMistakes: ['Using square-footing coefficients for a strip.', 'Forgetting the surcharge term.'],
        expression: `${c}*${N.Nc}+${g}*${Df}*${N.Nq}+0.5*${g}*${B}*${N.Ng}`,
      };
    },
  },
  {
    id: 'ge.consolidation-nc',
    subject: 'HGE',
    topic: 'GE-CS',
    subtopic: 'Primary consolidation settlement — normally consolidated clay',
    difficulty: 'board',
    type: 'computational',
    learningObjective: 'Compute primary consolidation settlement of a normally consolidated clay layer.',
    estimatedTimeSeconds: 150,
    sources: [SRC.geotech],
    build(r) {
      const H = r.range(2, 8, 0.5);
      const Cc = r.range(0.2, 0.6, 0.02);
      const e0 = r.range(0.8, 1.4, 0.05);
      const s0 = r.range(50, 150, 5);
      const ds = r.range(20, 100, 5);
      const S = ((Cc * H) / (1 + e0)) * Math.log10((s0 + ds) / s0) * 1000;
      return {
        stem: `A normally consolidated clay layer is ${n(H)} m thick with compression index Cc = ${f(Cc, 2)} and initial void ratio e₀ = ${f(e0, 2)}. The effective overburden pressure at mid-layer is ${s0} kPa, and a building adds ${ds} kPa at mid-layer. Estimate the primary consolidation settlement.`,
        formula: "S = \\frac{C_c H}{1+e_0}\\log\\frac{\\sigma'_0+\\Delta\\sigma}{\\sigma'_0}",
        answer: S,
        unit: 'mm',
        distractors: [
          { value: ((Cc * H) / (1 + e0)) * Math.log((s0 + ds) / s0) * 1000, mistake: 'wrong_formula', rationale: 'Used the natural logarithm instead of log base 10.' },
          { value: Cc * H * Math.log10((s0 + ds) / s0) * 1000, mistake: 'wrong_formula', rationale: 'Omitted the (1 + e₀) term.' },
          { value: ((Cc * H) / e0) * Math.log10((s0 + ds) / s0) * 1000, mistake: 'arithmetic', rationale: 'Divided by e₀ instead of (1 + e₀).' },
        ],
        steps: [
          `log[(${s0} + ${ds})/${s0}] = ${f(Math.log10((s0 + ds) / s0), 5)}`,
          `S = ${f(Cc, 2)}(${n(H)})/(1 + ${f(e0, 2)}) × ${f(Math.log10((s0 + ds) / s0), 5)} = ${f(S / 1000, 5)} m`,
          `S = ${n(S)} mm`,
        ],
        explanation: 'For NC clays, void ratio decreases linearly with log effective stress (slope Cc); the settlement equals Δe/(1 + e₀) times the layer thickness.',
        commonMistakes: ['ln vs log₁₀.', 'Omitting 1 + e₀.'],
        expression: `${Cc}*${H}/(1+${e0})*log10((${s0}+${ds})/${s0})*1000`,
      };
    },
  },
  {
    id: 'ge.rankine-active',
    subject: 'HGE',
    topic: 'GE-LEP',
    subtopic: 'Rankine active thrust — cohesionless backfill',
    difficulty: 'intermediate',
    type: 'computational',
    learningObjective: 'Compute the Rankine active earth thrust on a retaining wall.',
    estimatedTimeSeconds: 120,
    sources: [SRC.geotech],
    build(r) {
      const phi = r.range(25, 38, 1);
      const g = r.range(16, 20, 0.5);
      const H = r.range(3, 8, 0.5);
      const Ka = (1 - sind(phi)) / (1 + sind(phi));
      const Kp = 1 / Ka;
      const K0 = 1 - sind(phi);
      const Pa = 0.5 * Ka * g * H * H;
      return {
        stem: `A ${n(H)}-m high retaining wall with a smooth vertical back supports a horizontal cohesionless backfill with φ = ${phi}° and γ = ${n(g)} kN/m³. Using Rankine's theory, what is the total active thrust per meter of wall?`,
        formula: 'K_a = \\frac{1-\\sin\\phi}{1+\\sin\\phi},\\quad P_a = \\frac{1}{2}K_a\\gamma H^2',
        answer: Pa,
        unit: 'kN/m',
        distractors: [
          { value: 0.5 * Kp * g * H * H, mistake: 'misinterpretation', rationale: 'Used the passive coefficient Kp.' },
          { value: Ka * g * H * H, mistake: 'arithmetic', rationale: 'Forgot the ½ (used the base pressure times H).' },
          { value: 0.5 * K0 * g * H * H, mistake: 'assumption', rationale: 'Used the at-rest coefficient K₀ = 1 − sinφ (wall not allowed to yield).' },
        ],
        steps: [
          `Ka = (1 − sin${phi}°)/(1 + sin${phi}°) = ${f(Ka, 4)}`,
          `Pa = ½(${f(Ka, 4)})(${n(g)})(${n(H)})² = ${n(Pa)} kN/m, acting H/3 = ${f(H / 3, 3)} m above the base`,
        ],
        explanation: 'When the wall moves away from the backfill, the soil reaches the active state; the lateral pressure is triangular with resultant ½KaγH².',
        commonMistakes: ['Using Kp or K₀.', 'Forgetting ½.'],
        expression: `0.5*(1-sind(${phi}))/(1+sind(${phi}))*${g}*${H}^2`,
      };
    },
  },
  {
    id: 'ge.infinite-slope-dry',
    subject: 'HGE',
    topic: 'GE-SS',
    subtopic: 'Infinite slope — dry cohesionless soil',
    difficulty: 'intermediate',
    type: 'formula',
    learningObjective: 'Compute the factor of safety of a dry cohesionless infinite slope.',
    estimatedTimeSeconds: 60,
    sources: [SRC.geotech],
    build(r) {
      const phi = r.range(28, 40, 1);
      const beta = r.range(15, 27, 1);
      const FS = tand(phi) / tand(beta);
      return {
        stem: `A long natural slope in dry sand (c = 0, φ = ${phi}°) is inclined at ${beta}° to the horizontal. What is the factor of safety against sliding along a plane parallel to the slope?`,
        formula: 'FS = \\frac{\\tan\\phi}{\\tan\\beta}',
        answer: FS,
        decimals: 3,
        distractors: [
          { value: tand(beta) / tand(phi), mistake: 'arithmetic', rationale: 'Inverted the ratio.' },
          { value: phi / beta, mistake: 'wrong_formula', rationale: 'Took the ratio of the angles instead of their tangents.' },
          { value: sind(phi) / sind(beta), mistake: 'wrong_formula', rationale: 'Used sines instead of tangents.' },
        ],
        steps: [`FS = tan${phi}°/tan${beta}° = ${f(tand(phi), 4)}/${f(tand(beta), 4)} = ${f(FS, 3)}`],
        explanation: 'For a dry cohesionless infinite slope, the depth and unit weight cancel and the factor of safety depends only on the friction angle and slope angle.',
        commonMistakes: ['Inverting the ratio.', 'Using angle ratios.'],
        expression: `tand(${phi})/tand(${beta})`,
      };
    },
  },
  {
    id: 'ge.relative-compaction',
    subject: 'HGE',
    topic: 'GE-COMP',
    subtopic: 'Field compaction control — relative compaction',
    difficulty: 'intermediate',
    type: 'application',
    learningObjective: 'Compute relative compaction from field density test results.',
    estimatedTimeSeconds: 90,
    sources: [SRC.geotech],
    build(r) {
      let gm = 0, w = 0, gmax = 0, gd = 0, RC = 0;
      for (let k = 0; k < 40; k++) {
        gm = r.range(17, 21, 0.1);
        w = r.range(8, 18, 0.5);
        gmax = r.range(16.5, 19, 0.1);
        gd = gm / (1 + w / 100);
        RC = (gd / gmax) * 100;
        if (RC >= 85 && RC <= 102) break;
      }
      return {
        stem: `A sand-cone test on a compacted fill gives a moist unit weight of ${f(gm, 1)} kN/m³ and a water content of ${f(w, 1)}%. The laboratory maximum dry unit weight is ${f(gmax, 1)} kN/m³. What is the relative compaction?`,
        formula: 'RC = \\frac{\\gamma_{d,field}}{\\gamma_{d,max}}\\times 100\\%,\\quad \\gamma_d = \\frac{\\gamma}{1+w}',
        answer: RC,
        unit: '%',
        decimals: 1,
        distractors: [
          { value: (gm / gmax) * 100, mistake: 'assumption', rationale: 'Used the moist unit weight instead of the dry unit weight.' },
          { value: (gmax / gd) * 100, mistake: 'arithmetic', rationale: 'Inverted the ratio.' },
          { value: ((gm * (1 - w / 100)) / gmax) * 100, mistake: 'wrong_formula', rationale: 'Used γ(1 − w) instead of γ/(1 + w).' },
        ],
        steps: [
          `γd = ${f(gm, 1)}/(1 + ${f(w / 100, 3)}) = ${f(gd, 3)} kN/m³`,
          `RC = ${f(gd, 3)}/${f(gmax, 1)} × 100 = ${f(RC, 1)}%`,
        ],
        explanation: 'Compaction specifications compare field dry density with the laboratory maximum; water content must be removed first.',
        commonMistakes: ['Using moist unit weight.', 'Approximate γ(1 − w).'],
        expression: `${gm}/(1+${w}/100)/${gmax}*100`,
      };
    },
  },
  {
    id: 'ge.constant-head',
    subject: 'HGE',
    topic: 'GE-FFS',
    subtopic: 'Constant-head permeability test',
    difficulty: 'intermediate',
    type: 'computational',
    learningObjective: 'Compute the coefficient of permeability from a constant-head test.',
    estimatedTimeSeconds: 100,
    sources: [SRC.geotech],
    build(r) {
      const V = r.range(200, 1000, 10);
      const t = r.range(60, 600, 30);
      const L = r.range(10, 30, 1);
      const D = r.range(5, 10, 0.5);
      const h = r.range(30, 100, 5);
      const A = (Math.PI * D * D) / 4;
      const k = (V * L) / (A * h * t);
      return {
        stem: `In a constant-head permeability test, a sand specimen ${n(L)} cm long and ${n(D)} cm in diameter is subjected to a constant head of ${n(h)} cm. A volume of ${n(V)} cm³ of water is collected in ${n(t)} s. Determine the coefficient of permeability.`,
        formula: 'k = \\frac{QL}{Aht}',
        answer: k,
        unit: 'cm/s',
        sig: 3,
        distractors: [
          { value: (V * h) / (A * L * t), mistake: 'arithmetic', rationale: 'Inverted L and h (used i = L/h).' },
          { value: (V * L) / (Math.PI * D * D * h * t), mistake: 'wrong_formula', rationale: 'Used A = πD² (diameter as radius).' },
          { value: (V * L) / (A * h), mistake: 'misinterpretation', rationale: 'Forgot to divide by time.' },
        ],
        steps: [
          `A = π(${n(D)})²/4 = ${f(A, 3)} cm²`,
          `k = (${n(V)})(${n(L)})/[(${f(A, 3)})(${n(h)})(${n(t)})] = ${n(k, 3)} cm/s`,
        ],
        explanation: 'From Darcy’s law Q = kiA with i = h/L; rearranging gives k = QL/(Aht) where Q is the collected volume.',
        commonMistakes: ['Inverting the gradient.', 'Forgetting time.'],
        expression: `${V}*${L}/(pi*${D}^2/4*${h}*${t})`,
      };
    },
  },
  {
    id: 'ge.uscs-fine',
    subject: 'HGE',
    topic: 'GE-SC',
    subtopic: 'USCS — plasticity chart for fine-grained soils',
    difficulty: 'intermediate',
    type: 'conceptual',
    learningObjective: 'Classify a fine-grained inorganic soil using LL, PI and the A-line.',
    estimatedTimeSeconds: 75,
    sources: [SRC.astmD2487, SRC.geotech],
    build(r) {
      const high = r.next() < 0.5;
      const above = r.next() < 0.5;
      const LL = high ? r.range(55, 85, 1) : r.range(30, 45, 1);
      const aLine = 0.73 * (LL - 20);
      let PI = above ? Math.round(aLine + r.range(5, 15, 1)) : Math.round(Math.max(0, aLine - r.range(5, 12, 1)));
      if (above && PI < 8) PI = 8;
      if (above && PI >= LL) PI = LL - 5;
      const ans = above ? (high ? 'CH' : 'CL') : high ? 'MH' : 'ML';
      const all = ['CL', 'CH', 'ML', 'MH'];
      const label = (s: string) =>
        ({ CL: 'CL — lean clay', CH: 'CH — fat clay', ML: 'ML — silt', MH: 'MH — elastic silt' })[s]!;
      const distract = all
        .filter((s) => s !== ans)
        .map((s) => {
          const sameLine = (s[0] === 'C') === above;
          return {
            value: label(s),
            mistake: (sameLine ? 'misinterpretation' : 'conceptual') as 'misinterpretation' | 'conceptual',
            rationale: sameLine
              ? 'Used the wrong liquid-limit boundary (LL = 50 separates low and high plasticity).'
              : 'Placed the soil on the wrong side of the A-line (clays plot above, silts below).',
          };
        });
      return {
        stem: `A fine-grained inorganic soil (more than 50% passes the No. 200 sieve) has a liquid limit of ${LL} and a plasticity index of ${PI}. What is its USCS group symbol?`,
        formula: 'A\\text{-line: } PI = 0.73(LL - 20)',
        answer: label(ans),
        distractors: distract,
        steps: [
          `A-line PI at LL = ${LL}: 0.73(${LL} − 20) = ${f(aLine, 2)}`,
          `Actual PI = ${PI} → ${above ? 'above' : 'below'} the A-line → ${above ? 'clay (C)' : 'silt (M)'}`,
          `LL = ${LL} ${high ? '≥ 50 → high plasticity (H)' : '< 50 → low plasticity (L)'}`,
          `Group symbol: ${ans}`,
        ],
        explanation: 'The plasticity chart separates clays (above the A-line) from silts (below), and low (L) from high (H) plasticity at LL = 50.',
        commonMistakes: ['Using the U-line instead of the A-line.', 'Wrong LL boundary.'],
      };
    },
  },
];
