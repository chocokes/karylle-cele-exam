import { type QuestionTemplate, n, f, SRC, sind, cosd } from './engine';

const kNm = 'kN·m';

export const STRUCTURAL_TEMPLATES: QuestionTemplate[] = [
  {
    id: 'sad.ss-udl-mmax',
    subject: 'SAD',
    topic: 'SAD-TOS',
    subtopic: 'Shear and bending moment — simply supported beam with UDL',
    difficulty: 'beginner',
    type: 'computational',
    learningObjective: 'Compute the maximum bending moment of a simply supported beam carrying a full-span uniformly distributed load.',
    estimatedTimeSeconds: 90,
    sources: [SRC.structures],
    build(r) {
      const w = r.range(5, 40, 1);
      const L = r.range(3, 12, 0.5);
      const M = (w * L * L) / 8;
      return {
        stem: `A simply supported beam has a span of ${n(L)} m and carries a uniformly distributed load of ${n(w)} kN/m over its entire length. What is the maximum bending moment?`,
        formula: 'M_{max} = \\frac{wL^2}{8}',
        answer: M,
        unit: kNm,
        distractors: [
          { value: (w * L * L) / 2, mistake: 'wrong_formula', rationale: 'Used the cantilever formula wL²/2 instead of wL²/8 for a simply supported span.' },
          { value: (w * L * L) / 12, mistake: 'assumption', rationale: 'Used wL²/12, the fixed-end moment of a fixed–fixed beam, but the supports here are simple.' },
          { value: w * L, mistake: 'misinterpretation', rationale: 'Computed the total load W = wL (kN) instead of the bending moment.' },
          { value: (w * L * L) / 4, mistake: 'wrong_formula', rationale: 'Treated the total load wL as a single midspan point load (PL/4).' },
        ],
        steps: [
          `Total load: W = wL = ${n(w)}(${n(L)}) = ${n(w * L)} kN`,
          `By symmetry each reaction is R = wL/2 = ${n((w * L) / 2)} kN`,
          `Maximum moment occurs at midspan where shear is zero: $M_{max} = \\frac{wL^2}{8} = \\frac{${n(w)}(${n(L)})^2}{8}$`,
          `$M_{max} = \\frac{${n(w * L * L)}}{8} = ${n(M)}$ kN·m`,
        ],
        explanation:
          'For a simply supported beam under a full-span UDL the shear is zero at midspan, so the maximum moment equals the area of the shear diagram from the support to midspan: (wL/2)(L/2)/2 = wL²/8.',
        commonMistakes: [
          'Using wL²/2 (cantilever) or wL²/12 (fixed-end moment).',
          'Reporting the total load wL instead of the moment.',
          'Forgetting to square the span.',
        ],
        expression: `${w}*${L}^2/8`,
      };
    },
  },
  {
    id: 'sad.ss-point-mmax',
    subject: 'SAD',
    topic: 'SAD-TOS',
    subtopic: 'Bending moment — simply supported beam with midspan point load',
    difficulty: 'beginner',
    type: 'computational',
    learningObjective: 'Compute the maximum moment of a simply supported beam with a concentrated load at midspan.',
    estimatedTimeSeconds: 75,
    sources: [SRC.structures],
    build(r) {
      const P = r.range(20, 200, 5);
      const L = r.range(3, 10, 0.5);
      const M = (P * L) / 4;
      return {
        stem: `A simply supported beam with a span of ${n(L)} m carries a concentrated load of ${n(P)} kN at midspan. Neglecting the beam weight, determine the maximum bending moment.`,
        formula: 'M_{max} = \\frac{PL}{4}',
        answer: M,
        unit: kNm,
        distractors: [
          { value: (P * L) / 8, mistake: 'assumption', rationale: 'PL/8 is the fixed-end/midspan moment of a fixed–fixed beam; the supports are simple.' },
          { value: (P * L) / 2, mistake: 'arithmetic', rationale: 'Multiplied the reaction P/2 by the full span L instead of L/2.' },
          { value: P * L, mistake: 'wrong_formula', rationale: 'Used the cantilever tip-load moment PL.' },
        ],
        steps: [
          `Reactions: R_A = R_B = P/2 = ${n(P / 2)} kN`,
          `Moment at midspan: M = R_A(L/2) = ${n(P / 2)}(${n(L / 2)})`,
          `$M_{max} = \\frac{PL}{4} = \\frac{${n(P)}(${n(L)})}{4} = ${n(M)}$ kN·m`,
        ],
        explanation: 'The moment under the load equals the left reaction times its distance to the load: (P/2)(L/2) = PL/4.',
        commonMistakes: ['Using the full span as the lever arm of the reaction.', 'Confusing simple supports with fixed supports.'],
        expression: `${P}*${L}/4`,
      };
    },
  },
  {
    id: 'sad.ss-point-reaction',
    subject: 'SAD',
    topic: 'SAD-EM',
    subtopic: 'Equilibrium of rigid bodies — support reactions',
    difficulty: 'beginner',
    type: 'computational',
    learningObjective: 'Apply moment equilibrium to find support reactions of a simply supported beam.',
    estimatedTimeSeconds: 75,
    sources: [SRC.mechanics],
    build(r) {
      const L = r.range(5, 12, 1);
      let a = r.range(1, L - 1, 0.5);
      if (Math.abs(a - L / 2) < 1e-9) a = a + 0.5 <= L - 1 ? a + 0.5 : a - 0.5;
      const P = r.range(10, 150, 5);
      const RA = (P * (L - a)) / L;
      return {
        stem: `A ${n(L)}-m simply supported beam AB carries a concentrated load of ${n(P)} kN located ${n(a)} m from support A. Neglecting the weight of the beam, what is the reaction at A?`,
        formula: 'R_A = \\frac{P(L-a)}{L}',
        answer: RA,
        unit: 'kN',
        distractors: [
          { value: (P * a) / L, mistake: 'misinterpretation', rationale: 'Used the distance from A (a) instead of the distance from B (L − a); this is actually R_B.' },
          { value: P / 2, mistake: 'assumption', rationale: 'Assumed the load is shared equally, which is only true for a midspan load.' },
          { value: (P * (L - a)) / a, mistake: 'arithmetic', rationale: 'Divided by a instead of the span L when solving ΣM_B = 0.' },
        ],
        steps: [
          'Take moments about B (counterclockwise positive): ΣM_B = 0',
          `R_A(${n(L)}) − ${n(P)}(${n(L - a)}) = 0`,
          `R_A = ${n(P)}(${n(L - a)}) / ${n(L)} = ${n(RA)} kN`,
          `Check: R_B = P − R_A = ${n(P - RA)} kN`,
        ],
        explanation: 'Summing moments about the opposite support eliminates the unknown reaction there, leaving one equation in R_A. The support closer to the load carries the larger share.',
        commonMistakes: ['Using the wrong lever arm (distance from the wrong support).', 'Assuming equal reactions for an off-center load.'],
        expression: `${P}*(${L}-${a})/${L}`,
      };
    },
  },
  {
    id: 'sad.cant-udl-mmax',
    subject: 'SAD',
    topic: 'SAD-TOS',
    subtopic: 'Bending moment — cantilever with UDL',
    difficulty: 'beginner',
    type: 'computational',
    learningObjective: 'Determine the fixed-end moment of a cantilever beam under uniform load.',
    estimatedTimeSeconds: 75,
    sources: [SRC.structures],
    build(r) {
      const w = r.range(4, 30, 1);
      const L = r.range(1.5, 6, 0.5);
      const M = (w * L * L) / 2;
      return {
        stem: `A cantilever beam ${n(L)} m long carries a uniformly distributed load of ${n(w)} kN/m along its entire length. Determine the magnitude of the maximum bending moment.`,
        formula: 'M_{max} = \\frac{wL^2}{2}',
        answer: M,
        unit: kNm,
        distractors: [
          { value: (w * L * L) / 8, mistake: 'assumption', rationale: 'Used wL²/8, which applies to a simply supported beam.' },
          { value: w * L * L, mistake: 'arithmetic', rationale: 'Used the full length as the lever arm of the resultant instead of L/2.' },
          { value: (w * L * L) / 6, mistake: 'wrong_formula', rationale: 'Used wL²/6, the result for a triangular load on a cantilever.' },
        ],
        steps: [
          `Resultant of the UDL: W = wL = ${n(w * L)} kN acting at L/2 = ${n(L / 2)} m from the support`,
          `Maximum moment at the fixed support: M = W(L/2) = ${n(w * L)}(${n(L / 2)})`,
          `$M_{max} = \\frac{wL^2}{2} = ${n(M)}$ kN·m (hogging)`,
        ],
        explanation: 'The maximum moment of a cantilever occurs at the fixed support and equals the resultant load times the distance from the support to the resultant.',
        commonMistakes: ['Placing the resultant at the free end instead of at L/2.', 'Using simply supported beam formulas.'],
        expression: `${w}*${L}^2/2`,
      };
    },
  },
  {
    id: 'sad.ss-udl-deflection',
    subject: 'SAD',
    topic: 'SAD-SOM',
    subtopic: 'Beam deflection — simply supported beam with UDL',
    difficulty: 'intermediate',
    type: 'computational',
    learningObjective: 'Compute midspan deflection with consistent units (N, mm, MPa).',
    estimatedTimeSeconds: 150,
    sources: [SRC.som],
    build(r) {
      const w = r.range(10, 40, 2);
      const L = r.range(4, 9, 0.5);
      const I = r.range(150, 500, 50);
      const E = 200;
      const Lmm = L * 1000;
      const d = (5 * w * Lmm ** 4) / (384 * E * 1000 * I * 1e6);
      return {
        stem: `A simply supported steel beam (E = ${E} GPa) spans ${n(L)} m and carries a uniformly distributed load of ${n(w)} kN/m including its own weight. The moment of inertia of the section is ${n(I)} × 10^6 mm^4. Determine the maximum deflection.`,
        formula: '\\delta_{max} = \\frac{5wL^4}{384EI}',
        answer: d,
        unit: 'mm',
        sig: 4,
        distractors: [
          { value: (w * Lmm ** 4) / (384 * E * 1000 * I * 1e6), mistake: 'assumption', rationale: 'Used wL⁴/(384EI), the deflection of a fixed–fixed beam.' },
          { value: (w * Lmm ** 4) / (8 * E * 1000 * I * 1e6), mistake: 'wrong_formula', rationale: 'Used wL⁴/(8EI), the tip deflection of a cantilever.' },
          { value: d * 1000, mistake: 'unit_conversion', rationale: 'Used E = 200 (GPa) directly with N and mm units — result is off by 10³.' },
        ],
        steps: [
          `Convert units: w = ${n(w)} kN/m = ${n(w)} N/mm, L = ${n(Lmm)} mm, E = ${n(E * 1000)} MPa, I = ${n(I)} × 10^6 mm^4`,
          `$\\delta = \\frac{5(${n(w)})(${n(Lmm)})^4}{384(${n(E * 1000)})(${n(I)} \\times 10^6)}$`,
          `δ = ${n(d)} mm`,
        ],
        explanation: 'Deflection formulas require one consistent unit system. With N and mm, the load in kN/m converts directly to N/mm and E must be in MPa (N/mm²).',
        commonMistakes: ['Mixing meters with millimeters.', 'Leaving E in GPa.', 'Using the fixed-end or cantilever deflection formula.'],
        expression: `5*${w}*${Lmm}^4/(384*${E * 1000}*${I}*10^6)`,
      };
    },
  },
  {
    id: 'sad.axial-stress',
    subject: 'SAD',
    topic: 'SAD-SOM',
    subtopic: 'Simple stress — axial normal stress',
    difficulty: 'beginner',
    type: 'computational',
    learningObjective: 'Compute normal stress in a circular rod under axial load.',
    estimatedTimeSeconds: 60,
    sources: [SRC.som],
    build(r) {
      const d = r.range(12, 40, 2);
      const P = r.range(20, 200, 5);
      const A = (Math.PI * d * d) / 4;
      const s = (P * 1000) / A;
      return {
        stem: `A solid circular steel rod with a diameter of ${n(d)} mm is subjected to an axial tensile load of ${n(P)} kN. What is the normal stress in the rod?`,
        formula: '\\sigma = \\frac{P}{A} = \\frac{P}{\\pi d^2/4}',
        answer: s,
        unit: 'MPa',
        distractors: [
          { value: s / 4, mistake: 'wrong_formula', rationale: 'Used A = πd² (treated the diameter as the radius).' },
          { value: s / 1000, mistake: 'unit_conversion', rationale: 'Kept P in kN with area in mm² — the result is in GPa, not MPa.' },
          { value: s / 2, mistake: 'arithmetic', rationale: 'Used A = πd²/2 instead of πd²/4.' },
        ],
        steps: [
          `Area: $A = \\frac{\\pi d^2}{4} = \\frac{\\pi(${n(d)})^2}{4} = ${n(A)}$ mm²`,
          `$\\sigma = \\frac{P}{A} = \\frac{${n(P)} \\times 1000}{${n(A)}} = ${n(s)}$ MPa`,
        ],
        explanation: 'Normal stress is force per unit area. Using newtons and mm² gives MPa (N/mm²) directly.',
        commonMistakes: ['Confusing radius and diameter.', 'Not converting kN to N.'],
        expression: `${P}*1000/(pi*${d}^2/4)`,
      };
    },
  },
  {
    id: 'sad.axial-deformation',
    subject: 'SAD',
    topic: 'SAD-SOM',
    subtopic: 'Axial deformation',
    difficulty: 'intermediate',
    type: 'computational',
    learningObjective: 'Compute axial elongation using δ = PL/AE with consistent units.',
    estimatedTimeSeconds: 90,
    sources: [SRC.som],
    build(r) {
      const L = r.range(1, 6, 0.5);
      const A = r.range(200, 2000, 50);
      const P = r.range(50, 300, 10);
      const E = 200;
      const d = (P * 1000 * L * 1000) / (A * E * 1000);
      return {
        stem: `A steel bar ${n(L)} m long with a cross-sectional area of ${n(A)} mm² carries an axial tensile force of ${n(P)} kN. If E = ${E} GPa, what is the elongation of the bar?`,
        formula: '\\delta = \\frac{PL}{AE}',
        answer: d,
        unit: 'mm',
        distractors: [
          { value: d / (L * 1000), mistake: 'misinterpretation', rationale: 'Computed the strain ε = P/(AE), not the elongation.' },
          { value: d / 1000, mistake: 'unit_conversion', rationale: 'Left L in meters while using N, mm² and MPa.' },
          { value: d * 2, mistake: 'arithmetic', rationale: 'Arithmetic slip doubling the result.' },
          { value: d * 1000, mistake: 'unit_conversion', rationale: 'Used E = 200 (GPa) directly instead of 200,000 MPa.' },
        ],
        steps: [
          `Convert: P = ${n(P * 1000)} N, L = ${n(L * 1000)} mm, E = ${n(E * 1000)} MPa`,
          `$\\delta = \\frac{PL}{AE} = \\frac{${n(P * 1000)}(${n(L * 1000)})}{${n(A)}(${n(E * 1000)})} = ${n(d)}$ mm`,
        ],
        explanation: 'Elongation is strain times length; strain is stress over modulus. Keep every quantity in N and mm.',
        commonMistakes: ['Reporting strain instead of elongation.', 'Unit inconsistency between meters and millimeters.'],
        expression: `${P}*1000*${L}*1000/(${A}*${E}*1000)`,
      };
    },
  },
  {
    id: 'sad.flexure-rect',
    subject: 'SAD',
    topic: 'SAD-SOM',
    subtopic: 'Flexural stress in beams',
    difficulty: 'intermediate',
    type: 'computational',
    learningObjective: 'Apply the flexure formula σ = Mc/I to a rectangular section.',
    estimatedTimeSeconds: 100,
    sources: [SRC.som],
    build(r) {
      const b = r.range(200, 400, 50);
      let h = r.range(300, 700, 50);
      if (h <= b) h = b + 200;
      const M = r.range(20, 200, 5);
      const s = (6 * M * 1e6) / (b * h * h);
      return {
        stem: `A rectangular beam section ${n(b)} mm wide and ${n(h)} mm deep is subjected to a bending moment of ${n(M)} kN·m about its strong axis. Determine the maximum flexural stress.`,
        formula: '\\sigma = \\frac{Mc}{I} = \\frac{6M}{bh^2}',
        answer: s,
        unit: 'MPa',
        distractors: [
          { value: (12 * M * 1e6) / (b * h * h), mistake: 'assumption', rationale: 'Used c = h instead of h/2 (distance from the neutral axis to the extreme fiber).' },
          { value: (6 * M * 1e6) / (b * b * h), mistake: 'misinterpretation', rationale: 'Swapped b and h — bent the section about the weak axis.' },
          { value: (1.5 * M * 1e6) / (b * h * h), mistake: 'wrong_formula', rationale: 'Used I = bh³/3 (about the base) instead of the centroidal bh³/12.' },
        ],
        steps: [
          `$I = \\frac{bh^3}{12} = \\frac{${n(b)}(${n(h)})^3}{12} = ${n((b * h ** 3) / 12)}$ mm⁴, c = h/2 = ${n(h / 2)} mm`,
          `$\\sigma = \\frac{Mc}{I} = \\frac{${n(M)} \\times 10^6 (${n(h / 2)})}{${n((b * h ** 3) / 12)}} = ${n(s)}$ MPa`,
        ],
        explanation: 'Bending stress varies linearly from the neutral axis; it is maximum at the extreme fiber c = h/2. For rectangles, Mc/I simplifies to 6M/(bh²).',
        commonMistakes: ['Using the full depth for c.', 'Using the moment of inertia about the base.', 'Mixing kN·m with mm units.'],
        expression: `6*${M}*10^6/(${b}*${h}^2)`,
      };
    },
  },
  {
    id: 'sad.torsion-solid',
    subject: 'SAD',
    topic: 'SAD-SOM',
    subtopic: 'Torsion of solid circular shafts',
    difficulty: 'intermediate',
    type: 'computational',
    learningObjective: 'Compute maximum torsional shear stress τ = Tc/J.',
    estimatedTimeSeconds: 90,
    sources: [SRC.som],
    build(r) {
      const d = r.range(40, 120, 5);
      const T = r.range(1, 20, 0.5);
      const tau = (16 * T * 1e6) / (Math.PI * d ** 3);
      return {
        stem: `A solid circular shaft ${n(d)} mm in diameter transmits a torque of ${n(T)} kN·m. What is the maximum shearing stress in the shaft?`,
        formula: '\\tau_{max} = \\frac{Tc}{J} = \\frac{16T}{\\pi d^3}',
        answer: tau,
        unit: 'MPa',
        distractors: [
          { value: tau * 2, mistake: 'wrong_formula', rationale: 'Used I = πd⁴/64 instead of the polar moment J = πd⁴/32.' },
          { value: tau / 1000, mistake: 'unit_conversion', rationale: 'Converted kN·m to N·mm using 10³ instead of 10⁶.' },
          { value: tau / 2, mistake: 'arithmetic', rationale: 'Arithmetic slip in J (used πd⁴/16).' },
        ],
        steps: [
          `$J = \\frac{\\pi d^4}{32} = ${n((Math.PI * d ** 4) / 32)}$ mm⁴, c = d/2 = ${n(d / 2)} mm`,
          `T = ${n(T)} kN·m = ${n(T * 1e6)} N·mm`,
          `$\\tau = \\frac{16T}{\\pi d^3} = \\frac{16(${n(T * 1e6)})}{\\pi(${n(d)})^3} = ${n(tau)}$ MPa`,
        ],
        explanation: 'Torsional shear stress is maximum at the outer surface; for a solid circle Tc/J reduces to 16T/(πd³).',
        commonMistakes: ['Using the rectangular moment of inertia instead of the polar moment.', 'kN·m to N·mm conversion (×10⁶).'],
        expression: `16*${T}*10^6/(pi*${d}^3)`,
      };
    },
  },
  {
    id: 'sad.euler-buckling',
    subject: 'SAD',
    topic: 'SAD-SOM',
    subtopic: 'Columns — Euler critical load',
    difficulty: 'advanced',
    type: 'computational',
    learningObjective: 'Compute the Euler critical load and recognize the effect of end conditions (effective length).',
    estimatedTimeSeconds: 120,
    sources: [SRC.som],
    build(r) {
      const L = r.range(3, 8, 0.5);
      const I = r.range(5, 60, 1);
      const E = 200;
      const Pcr = (Math.PI ** 2 * E * 1000 * I * 1e6) / (L * 1000) ** 2 / 1000;
      return {
        stem: `A steel column (E = ${E} GPa) is ${n(L)} m long and pinned at both ends. The least moment of inertia of its section is ${n(I)} × 10^6 mm^4. Determine the Euler critical buckling load.`,
        formula: 'P_{cr} = \\frac{\\pi^2 EI}{(KL)^2}',
        answer: Pcr,
        unit: 'kN',
        distractors: [
          { value: Pcr * 4, mistake: 'assumption', rationale: 'Used K = 0.5 (fixed–fixed) although the column is pinned–pinned (K = 1).' },
          { value: Pcr / 4, mistake: 'assumption', rationale: 'Used K = 2 (fixed–free, flagpole) instead of K = 1.' },
          { value: Pcr / 0.49, mistake: 'assumption', rationale: 'Used K = 0.7 (fixed–pinned) instead of K = 1.' },
        ],
        steps: [
          'Pinned–pinned column: K = 1, so KL = L',
          `$P_{cr} = \\frac{\\pi^2 (${n(E * 1000)})(${n(I)} \\times 10^6)}{(${n(L * 1000)})^2}$ N`,
          `P_cr = ${n(Pcr * 1000)} N = ${n(Pcr)} kN`,
        ],
        explanation: 'Euler load depends on the effective length KL; end restraint changes K and the critical load varies with 1/(KL)².',
        commonMistakes: ['Wrong effective length factor.', 'Using the larger (strong-axis) moment of inertia.', 'Mixing m and mm.'],
        expression: `pi^2*${E * 1000}*${I}*10^6/(${L * 1000})^2/1000`,
      };
    },
  },
  {
    id: 'sad.hoop-stress',
    subject: 'SAD',
    topic: 'SAD-SOM',
    subtopic: 'Thin-walled pressure vessels',
    difficulty: 'beginner',
    type: 'computational',
    learningObjective: 'Distinguish hoop (tangential) stress from longitudinal stress in thin-walled cylinders.',
    estimatedTimeSeconds: 75,
    sources: [SRC.som],
    build(r) {
      const D = r.range(600, 2000, 50);
      const t = r.range(6, 20, 1);
      const p = r.range(0.5, 3, 0.1);
      const s = (p * D) / (2 * t);
      return {
        stem: `A thin-walled cylindrical tank with an inside diameter of ${n(D)} mm and wall thickness of ${n(t)} mm contains gas at an internal pressure of ${n(p)} MPa. What is the tangential (hoop) stress in the wall?`,
        formula: '\\sigma_t = \\frac{pD}{2t}',
        answer: s,
        unit: 'MPa',
        distractors: [
          { value: s / 2, mistake: 'misinterpretation', rationale: 'Computed the longitudinal stress pD/(4t) instead of the hoop stress.' },
          { value: s * 2, mistake: 'arithmetic', rationale: 'Dropped the factor 2: used pD/t.' },
          { value: s / 4, mistake: 'wrong_formula', rationale: 'Used the radius in the longitudinal formula (pr/4t).' },
        ],
        steps: [`$\\sigma_t = \\frac{pD}{2t} = \\frac{${n(p)}(${n(D)})}{2(${n(t)})} = ${n(s)}$ MPa`],
        explanation: 'Cutting the cylinder along its length, the pressure force pDL is resisted by two wall strips of area tL, so σ_t = pD/(2t). The longitudinal stress is half of this.',
        commonMistakes: ['Confusing hoop and longitudinal stress.', 'Using radius where diameter is required.'],
        expression: `${p}*${D}/(2*${t})`,
      };
    },
  },
  {
    id: 'sad.rc-balanced-ratio',
    subject: 'SAD',
    topic: 'SAD-RCBC',
    subtopic: 'Balanced steel ratio (strength design)',
    difficulty: 'board',
    type: 'code',
    learningObjective: 'Compute the balanced reinforcement ratio including the β₁ factor for the given concrete strength.',
    estimatedTimeSeconds: 150,
    sources: [SRC.nscp, SRC.aci],
    build(r) {
      const fc = r.pick([21, 24, 28, 30, 32, 35]);
      const fy = r.pick([276, 345, 415, 420]);
      const b1 = fc <= 28 ? 0.85 : Math.max(0.65, 0.85 - (0.05 * (fc - 28)) / 7);
      const rho = (0.85 * b1 * fc * 600) / (fy * (600 + fy));
      const noB1 = (0.85 * fc * 600) / (fy * (600 + fy));
      const fixedB1 = (0.85 * 0.85 * fc * 600) / (fy * (600 + fy));
      return {
        stem: `Using strength design (ε_cu = 0.003, E_s = 200 GPa), determine the balanced steel ratio ρ_b of a rectangular reinforced concrete beam with f'c = ${fc} MPa and fy = ${fy} MPa.`,
        formula: "\\rho_b = \\frac{0.85\\beta_1 f'_c}{f_y}\\cdot\\frac{600}{600+f_y}",
        answer: rho,
        decimals: 4,
        distractors: [
          { value: noB1, mistake: 'wrong_formula', rationale: 'Omitted β₁ — the stress-block depth is a = β₁c.' },
          ...(fc > 28
            ? [{ value: fixedB1, mistake: 'assumption' as const, rationale: "Used β₁ = 0.85 although f'c exceeds 28 MPa, where β₁ must be reduced." }]
            : []),
          { value: 0.75 * rho, mistake: 'misinterpretation' as const, rationale: 'Computed 0.75ρ_b (an older maximum-steel limit) rather than ρ_b itself.' },
          { value: (0.85 * b1 * fc) / fy, mistake: 'wrong_formula' as const, rationale: 'Dropped the strain-compatibility term 600/(600 + fy).' },
        ],
        steps: [
          fc <= 28
            ? `f'c = ${fc} MPa ≤ 28 MPa → β₁ = 0.85`
            : `f'c = ${fc} MPa > 28 MPa → β₁ = 0.85 − 0.05(${fc} − 28)/7 = ${f(b1, 4)}`,
          'Strain compatibility at balanced condition: c_b/d = 600/(600 + fy)',
          `$\\rho_b = \\frac{0.85(${f(b1, 4)})(${fc})}{${fy}}\\cdot\\frac{600}{600+${fy}} = ${f(rho, 5)}$`,
        ],
        explanation:
          'At balanced failure, concrete reaches ε = 0.003 while steel just yields (ε_y = fy/Es). The factor 600 = 0.003 × 200,000 MPa comes from that strain compatibility, and β₁ converts the neutral-axis depth to the equivalent stress-block depth.',
        commonMistakes: ["Forgetting to reduce β₁ for f'c > 28 MPa.", 'Omitting β₁ entirely.', 'Confusing ρ_b with a maximum steel limit.'],
        expression: `0.85*${b1}*${fc}*600/(${fy}*(600+${fy}))`,
      };
    },
  },
  {
    id: 'sad.rc-singly-mn',
    subject: 'SAD',
    topic: 'SAD-RCBC',
    subtopic: 'Design moment strength of a singly reinforced beam',
    difficulty: 'board',
    type: 'computational',
    learningObjective: 'Compute φMn of a tension-controlled singly reinforced rectangular beam.',
    estimatedTimeSeconds: 240,
    sources: [SRC.nscp, SRC.aci],
    build(r) {
      let b = 0, d = 0, db = 0, nb = 0, fc = 0, fy = 0, As = 0, a = 0, c = 0, et = 0;
      for (let attempt = 0; attempt < 50; attempt++) {
        b = r.range(250, 400, 50);
        d = r.range(400, 650, 25);
        db = r.pick([16, 20, 25]);
        nb = r.int(3, 5);
        fc = r.pick([21, 24, 28]);
        fy = r.pick([276, 415]);
        As = (nb * Math.PI * db * db) / 4;
        a = (As * fy) / (0.85 * fc * b);
        c = a / 0.85;
        et = (0.003 * (d - c)) / c;
        if (et >= 0.005) break;
      }
      const phiMn = (0.9 * As * fy * (d - a / 2)) / 1e6;
      return {
        stem: `A rectangular beam has b = ${b} mm and effective depth d = ${d} mm. It is reinforced with ${nb}-${db} mm diameter bars in tension. Using f'c = ${fc} MPa and fy = ${fy} MPa, and assuming the section is tension-controlled (φ = 0.90), determine the design moment strength φMn.`,
        formula: "a = \\frac{A_s f_y}{0.85 f'_c b},\\quad \\phi M_n = \\phi A_s f_y\\left(d-\\frac{a}{2}\\right)",
        answer: phiMn,
        unit: kNm,
        distractors: [
          { value: phiMn / 0.9, mistake: 'assumption', rationale: 'Reported the nominal strength Mn — forgot the strength reduction factor φ.' },
          { value: (0.9 * As * fy * d) / 1e6, mistake: 'wrong_formula', rationale: 'Used the full depth d as the lever arm instead of (d − a/2).' },
          { value: (0.9 * As * fy * (d - a)) / 1e6, mistake: 'arithmetic', rationale: 'Used (d − a) instead of (d − a/2).' },
        ],
        steps: [
          `$A_s = ${nb}\\cdot\\frac{\\pi(${db})^2}{4} = ${n(As)}$ mm²`,
          `$a = \\frac{${n(As)}(${fy})}{0.85(${fc})(${b})} = ${n(a)}$ mm`,
          `c = a/β₁ = ${n(a)}/0.85 = ${n(c)} mm; ε_t = 0.003(d − c)/c = ${f(et, 4)} ≥ 0.005 → tension-controlled, φ = 0.90`,
          `$\\phi M_n = 0.90(${n(As)})(${fy})\\left(${d}-\\frac{${n(a)}}{2}\\right) = ${n(phiMn)}$ kN·m`,
        ],
        explanation: 'The Whitney stress block replaces the concrete stress distribution with 0.85f′c over depth a. Equating compression C = 0.85f′c·a·b to tension T = As·fy gives a; the internal couple arm is d − a/2.',
        commonMistakes: ['Forgetting φ.', 'Using d instead of (d − a/2).', 'Not checking whether the section is tension-controlled.'],
        expression: `0.9*${As}*${fy}*(${d}-${a}/2)/10^6`,
      };
    },
  },
  {
    id: 'sad.steel-tension-yield',
    subject: 'SAD',
    topic: 'SAD-STL',
    subtopic: 'Tension members — yielding on the gross section (LRFD)',
    difficulty: 'intermediate',
    type: 'code',
    learningObjective: 'Compute LRFD design tensile strength for yielding of the gross section.',
    estimatedTimeSeconds: 90,
    sources: [SRC.nscp, SRC.aisc],
    build(r) {
      const Ag = r.range(1500, 6000, 100);
      const grade = r.pick([
        { Fy: 248, Fu: 400, name: 'A36' },
        { Fy: 345, Fu: 450, name: 'A572 Gr. 50' },
      ]);
      const phiPn = (0.9 * grade.Fy * Ag) / 1000;
      return {
        stem: `A steel tension member (${grade.name}, Fy = ${grade.Fy} MPa, Fu = ${grade.Fu} MPa) has a gross area of ${n(Ag)} mm². Using LRFD, what is the design tensile strength based on yielding of the gross section?`,
        formula: '\\phi_t P_n = 0.90 F_y A_g',
        answer: phiPn,
        unit: 'kN',
        distractors: [
          { value: (0.75 * grade.Fu * Ag) / 1000, mistake: 'wrong_formula', rationale: 'Used the rupture check (0.75·Fu) on the gross area — rupture uses the effective net area Ae.' },
          { value: (grade.Fy * Ag) / 1.67 / 1000, mistake: 'misinterpretation', rationale: 'Computed the ASD allowable strength Pn/Ω (Ω = 1.67), not the LRFD design strength.' },
          { value: (grade.Fy * Ag) / 1000, mistake: 'assumption', rationale: 'Reported the nominal strength Pn without φ = 0.90.' },
        ],
        steps: [
          `Nominal yield strength: Pn = Fy·Ag = ${grade.Fy}(${n(Ag)}) = ${n((grade.Fy * Ag) / 1000)} kN`,
          `Design strength: φPn = 0.90(${n((grade.Fy * Ag) / 1000)}) = ${n(phiPn)} kN`,
        ],
        explanation: 'For tension members, LRFD checks yielding on the gross area (φ = 0.90) and rupture on the effective net area (φ = 0.75); the smaller value governs. This item asks only for the yielding limit state.',
        commonMistakes: ['Mixing ASD and LRFD.', 'Using Fu with the gross area.', 'Forgetting φ.'],
        expression: `0.9*${grade.Fy}*${Ag}/1000`,
      };
    },
  },
  {
    id: 'sad.footing-size',
    subject: 'SAD',
    topic: 'SAD-FTG',
    subtopic: 'Sizing of square isolated footing',
    difficulty: 'intermediate',
    type: 'application',
    learningObjective: 'Size a square footing using unfactored (service) loads and the allowable net soil pressure.',
    estimatedTimeSeconds: 100,
    sources: [SRC.nscp, SRC.geotech],
    build(r) {
      const D = r.range(300, 1200, 50);
      const L = r.range(150, 800, 50);
      const qa = r.range(150, 300, 10);
      const B = Math.sqrt((D + L) / qa);
      return {
        stem: `A square column footing supports a service dead load of ${n(D)} kN and a service live load of ${n(L)} kN. The allowable net soil bearing pressure is ${n(qa)} kPa. Neglecting the weight of the footing and soil above it, what is the minimum required width of the footing?`,
        formula: 'B = \\sqrt{\\frac{D+L}{q_{a}}}',
        answer: B,
        unit: 'm',
        decimals: 2,
        distractors: [
          { value: Math.sqrt((1.2 * D + 1.6 * L) / qa), mistake: 'assumption', rationale: 'Used factored loads (1.2D + 1.6L); footing area is sized with service loads against allowable pressure.' },
          { value: (D + L) / qa, mistake: 'misinterpretation', rationale: 'Reported the required area (m²) instead of the width.' },
          { value: Math.sqrt(D / qa), mistake: 'misinterpretation', rationale: 'Used the dead load only.' },
        ],
        steps: [
          `Service load: P = D + L = ${n(D)} + ${n(L)} = ${n(D + L)} kN`,
          `Required area: A = P/q_a = ${n(D + L)}/${n(qa)} = ${n((D + L) / qa)} m²`,
          `B = √A = ${f(B, 3)} m`,
        ],
        explanation: 'Allowable (working) soil pressure already contains a factor of safety, so the plan area is found with unfactored service loads. Factored loads are used later for shear and flexure design of the footing.',
        commonMistakes: ['Using factored loads for sizing.', 'Reporting area instead of width.'],
        expression: `sqrt((${D}+${L})/${qa})`,
      };
    },
  },
  {
    id: 'sad.cylinder-strength',
    subject: 'SAD',
    topic: 'SAD-CMT',
    subtopic: 'Concrete cylinder compression test',
    difficulty: 'beginner',
    type: 'application',
    learningObjective: 'Compute compressive strength from a standard cylinder test.',
    estimatedTimeSeconds: 60,
    sources: [SRC.astm],
    build(r) {
      const P = r.range(350, 900, 5);
      const A = (Math.PI * 150 * 150) / 4;
      const s = (P * 1000) / A;
      return {
        stem: `A standard 150 mm × 300 mm concrete cylinder fails at a maximum load of ${n(P)} kN in a compression test. What is the compressive strength of the specimen?`,
        formula: "f'_c = \\frac{P}{\\pi d^2/4}",
        answer: s,
        unit: 'MPa',
        distractors: [
          { value: (P * 1000) / (150 * 300), mistake: 'wrong_formula', rationale: 'Divided by d × h (longitudinal section) instead of the loaded circular area.' },
          { value: (P * 1000) / (Math.PI * 150 * 150), mistake: 'wrong_formula', rationale: 'Used A = πd² (diameter treated as radius).' },
          { value: (P * 1000) / (Math.PI * 300 * 300 / 4), mistake: 'misinterpretation', rationale: 'Used the 300 mm height as the diameter.' },
        ],
        steps: [
          `A = π(150)²/4 = ${n(A)} mm²`,
          `f = P/A = ${n(P * 1000)}/${n(A)} = ${n(s)} MPa`,
        ],
        explanation: 'The load acts on the circular end face of the cylinder, so the stress is load over πd²/4 with d = 150 mm.',
        commonMistakes: ['Using the wrong dimension as the diameter.', 'Using the side (longitudinal) area.'],
        expression: `${P}*1000/(pi*150^2/4)`,
      };
    },
  },
  {
    id: 'sad.load-combination',
    subject: 'SAD',
    topic: 'SAD-CODE',
    subtopic: 'Basic factored load combinations (strength design)',
    difficulty: 'intermediate',
    type: 'code',
    learningObjective: 'Determine the governing factored load from the basic gravity load combinations 1.4D and 1.2D + 1.6L.',
    estimatedTimeSeconds: 75,
    sources: [SRC.nscp],
    build(r) {
      const D = r.range(10, 40, 1);
      const L = r.range(5, 30, 1);
      const U = Math.max(1.4 * D, 1.2 * D + 1.6 * L);
      const other = Math.min(1.4 * D, 1.2 * D + 1.6 * L);
      return {
        stem: `A floor beam carries a service dead load of ${n(D)} kN/m and a service live load of ${n(L)} kN/m (no roof, wind or seismic load). Considering only the basic gravity combinations U = 1.4D and U = 1.2D + 1.6L, what is the governing factored load?`,
        formula: 'U = \\max(1.4D,\\; 1.2D + 1.6L)',
        answer: U,
        unit: 'kN/m',
        distractors: [
          { value: D + L, mistake: 'misinterpretation', rationale: 'Used the unfactored service load D + L.' },
          { value: 1.4 * D + 1.7 * L, mistake: 'wrong_formula', rationale: 'Used the superseded 1.4D + 1.7L combination from older codes.' },
          { value: other, mistake: 'conceptual', rationale: 'Chose the smaller combination; the governing (design) load is the largest.' },
        ],
        steps: [
          `U₁ = 1.4D = 1.4(${n(D)}) = ${n(1.4 * D)} kN/m`,
          `U₂ = 1.2D + 1.6L = 1.2(${n(D)}) + 1.6(${n(L)}) = ${n(1.2 * D + 1.6 * L)} kN/m`,
          `Governing U = ${n(U)} kN/m`,
        ],
        explanation: 'Strength design requires the member to resist the most severe factored combination; for gravity-only loading, compare 1.4D and 1.2D + 1.6L and take the larger.',
        commonMistakes: ['Using outdated load factors.', 'Taking the smaller combination.'],
        expression: `max(1.4*${D}, 1.2*${D}+1.6*${L})`,
      };
    },
  },
  {
    id: 'sad.two-cable-tension',
    subject: 'SAD',
    topic: 'SAD-EM',
    subtopic: 'Equilibrium of a particle — concurrent forces',
    difficulty: 'intermediate',
    type: 'computational',
    learningObjective: 'Resolve concurrent forces to find cable tensions supporting a weight.',
    estimatedTimeSeconds: 120,
    sources: [SRC.mechanics],
    build(r) {
      const a1 = r.pick([30, 35, 40, 45, 50, 55, 60]);
      let a2 = r.pick([30, 35, 40, 45, 50, 55, 60]);
      if (a2 === a1) a2 = a1 === 60 ? 45 : a1 + 10;
      const W = r.range(5, 50, 1);
      const T1 = (W * cosd(a2)) / sind(a1 + a2);
      return {
        stem: `A ${n(W)}-kN weight hangs from a ring supported by two cables. Cable 1 makes an angle of ${a1}° with the horizontal on the left, and cable 2 makes an angle of ${a2}° with the horizontal on the right. Determine the tension in cable 1.`,
        formula: 'T_1 = \\frac{W\\cos\\theta_2}{\\sin(\\theta_1+\\theta_2)}',
        answer: T1,
        unit: 'kN',
        distractors: [
          { value: (W * cosd(a1)) / sind(a1 + a2), mistake: 'misinterpretation', rationale: 'Swapped the angles — this is the tension in cable 2.' },
          { value: W / 2, mistake: 'assumption', rationale: 'Assumed the cables share the weight equally, which holds only for a symmetric arrangement.' },
          { value: W / (2 * sind(a1)), mistake: 'assumption', rationale: 'Used the symmetric two-cable formula W/(2 sin θ).' },
        ],
        steps: [
          `ΣFx = 0: T₁cos${a1}° = T₂cos${a2}°`,
          `ΣFy = 0: T₁sin${a1}° + T₂sin${a2}° = ${n(W)}`,
          `Solving (or Lami's theorem): $T_1 = \\frac{W\\cos ${a2}°}{\\sin(${a1}°+${a2}°)} = ${n(T1)}$ kN`,
        ],
        explanation: 'For three concurrent forces in equilibrium, write ΣFx = 0 and ΣFy = 0 (or use Lami’s theorem). The steeper cable carries more of the vertical load.',
        commonMistakes: ['Swapping angles between cables.', 'Assuming equal tensions.'],
        expression: `${W}*cosd(${a2})/sind(${a1}+${a2})`,
      };
    },
  },
];
