import type { SubjectCode } from '../blueprint';
import { getTemplate, instantiateTemplate } from '../templates';

export interface FormulaVariable {
  symbol: string;
  meaning: string;
  unit: string;
}

export interface FormulaEntry {
  id: string;
  name: string;
  subject: SubjectCode;
  category: FormulaCategory;
  topic: string;
  equation: string;
  variables: FormulaVariable[];
  resultUnit: string;
  application: string;
  /** Worked example generated from a deterministic template (seed 1). */
  templateId?: string;
  /** Static worked example for formulas without a template. */
  example?: { problem: string; steps: string[]; answer: string };
  reference: string;
  keywords?: string[];
}

export const FORMULA_CATEGORIES = [
  'Engineering Mechanics',
  'Strength of Materials',
  'Structural Analysis',
  'Reinforced Concrete',
  'Steel Design',
  'Construction Materials',
  'Calculus',
  'Differential Equations',
  'Statistics & Numerical Methods',
  'Physics',
  'Engineering Economy',
  'Surveying',
  'Transportation',
  'Construction Management',
  'Fluid Mechanics',
  'Hydraulics',
  'Soil Mechanics',
] as const;
export type FormulaCategory = (typeof FORMULA_CATEGORIES)[number];

const v = (symbol: string, meaning: string, unit: string): FormulaVariable => ({ symbol, meaning, unit });

export const FORMULAS: FormulaEntry[] = [
  // Engineering Mechanics
  {
    id: 'em-equilibrium-reactions', name: 'Support reactions — simply supported beam with point load', subject: 'SAD', category: 'Engineering Mechanics', topic: 'SAD-EM',
    equation: 'R_A = \\frac{P(L-a)}{L},\\quad R_B = \\frac{Pa}{L}',
    variables: [v('P', 'Concentrated load', 'kN'), v('L', 'Span', 'm'), v('a', 'Distance of load from A', 'm')], resultUnit: 'kN',
    application: 'Reactions of beams and girders; first step of any shear/moment analysis.', templateId: 'sad.ss-point-reaction', reference: 'Statics (Hibbeler; Beer & Johnston)',
  },
  {
    id: 'em-lami', name: "Lami's theorem / two-cable equilibrium", subject: 'SAD', category: 'Engineering Mechanics', topic: 'SAD-EM',
    equation: 'T_1 = \\frac{W\\cos\\theta_2}{\\sin(\\theta_1+\\theta_2)}',
    variables: [v('W', 'Suspended weight', 'kN'), v('θ₁, θ₂', 'Cable angles from horizontal', '°'), v('T₁', 'Tension in cable 1', 'kN')], resultUnit: 'kN',
    application: 'Concurrent force systems, cables and hangers.', templateId: 'sad.two-cable-tension', reference: 'Statics (Hibbeler)',
  },
  {
    id: 'em-friction', name: 'Dry (Coulomb) friction', subject: 'SAD', category: 'Engineering Mechanics', topic: 'SAD-EM',
    equation: 'F \\le \\mu_s N,\\quad \\tan\\phi_s = \\mu_s',
    variables: [v('F', 'Friction force', 'N'), v('μs', 'Coefficient of static friction', '—'), v('N', 'Normal force', 'N'), v('φs', 'Angle of friction', '°')], resultUnit: 'N',
    application: 'Impending motion of blocks, wedges and belts.',
    example: {
      problem: 'A 500-N block rests on a level floor with μs = 0.35. What horizontal force is needed to start it moving?',
      steps: ['N = W = 500 N', 'F_max = μsN = 0.35(500) = 175 N', 'The applied force must reach 175 N.'],
      answer: '175 N',
    },
    reference: 'Statics (Hibbeler)',
  },
  {
    id: 'em-moi-rect', name: 'Moment of inertia — rectangle and parallel-axis theorem', subject: 'SAD', category: 'Engineering Mechanics', topic: 'SAD-EM',
    equation: 'I_x = \\frac{bh^3}{12},\\quad I = \\bar{I} + Ad^2',
    variables: [v('b', 'Width', 'mm'), v('h', 'Depth', 'mm'), v('A', 'Area', 'mm²'), v('d', 'Distance between parallel axes', 'mm')], resultUnit: 'mm⁴',
    application: 'Section properties for bending, deflection and buckling.',
    example: {
      problem: 'Find I of a 200 mm × 400 mm rectangle about its base.',
      steps: ['Ī = bh³/12 = 200(400)³/12 = 1.0667 × 10⁹ mm⁴', 'A = 80,000 mm², d = 200 mm', 'I_base = 1.0667 × 10⁹ + 80,000(200)² = 4.2667 × 10⁹ mm⁴ (= bh³/3)'],
      answer: '4.267 × 10⁹ mm⁴',
    },
    reference: 'Statics (Beer & Johnston)',
  },
  // Strength of Materials
  { id: 'som-axial-stress', name: 'Normal stress', subject: 'SAD', category: 'Strength of Materials', topic: 'SAD-SOM', equation: '\\sigma = \\frac{P}{A}', variables: [v('P', 'Axial load', 'N'), v('A', 'Cross-sectional area', 'mm²')], resultUnit: 'MPa', application: 'Rods, hangers, columns and bolts in tension or compression.', templateId: 'sad.axial-stress', reference: 'Mechanics of Materials (Hibbeler)' },
  { id: 'som-axial-deformation', name: 'Axial deformation', subject: 'SAD', category: 'Strength of Materials', topic: 'SAD-SOM', equation: '\\delta = \\frac{PL}{AE}', variables: [v('P', 'Axial load', 'N'), v('L', 'Length', 'mm'), v('A', 'Area', 'mm²'), v('E', 'Modulus of elasticity', 'MPa')], resultUnit: 'mm', application: 'Elongation of bars and statically indeterminate axial members.', templateId: 'sad.axial-deformation', reference: 'Mechanics of Materials (Hibbeler)' },
  { id: 'som-flexure', name: 'Flexure formula', subject: 'SAD', category: 'Strength of Materials', topic: 'SAD-SOM', equation: '\\sigma = \\frac{Mc}{I} = \\frac{M}{S}', variables: [v('M', 'Bending moment', 'N·mm'), v('c', 'Distance from neutral axis to extreme fiber', 'mm'), v('I', 'Moment of inertia', 'mm⁴'), v('S', 'Section modulus I/c', 'mm³')], resultUnit: 'MPa', application: 'Bending stress in beams.', templateId: 'sad.flexure-rect', reference: 'Mechanics of Materials (Gere & Goodno)' },
  {
    id: 'som-shear-stress', name: 'Transverse shear stress in beams', subject: 'SAD', category: 'Strength of Materials', topic: 'SAD-SOM',
    equation: '\\tau = \\frac{VQ}{Ib},\\quad \\tau_{max,rect} = \\frac{3V}{2A}',
    variables: [v('V', 'Shear force', 'N'), v('Q', 'First moment of area above the point', 'mm³'), v('I', 'Moment of inertia', 'mm⁴'), v('b', 'Width at the point', 'mm')], resultUnit: 'MPa',
    application: 'Shear in beams, web shear, connector design.',
    example: { problem: 'A 150 mm × 300 mm rectangular beam carries V = 45 kN. Find the maximum shear stress.', steps: ['A = 150(300) = 45,000 mm²', 'τmax = 3V/(2A) = 3(45,000)/(2 × 45,000) = 1.5 MPa'], answer: '1.5 MPa' },
    reference: 'Mechanics of Materials (Hibbeler)',
  },
  { id: 'som-torsion', name: 'Torsion of circular shafts', subject: 'SAD', category: 'Strength of Materials', topic: 'SAD-SOM', equation: '\\tau = \\frac{Tc}{J},\\quad J = \\frac{\\pi d^4}{32},\\quad \\theta = \\frac{TL}{JG}', variables: [v('T', 'Torque', 'N·mm'), v('c', 'Outer radius', 'mm'), v('J', 'Polar moment of inertia', 'mm⁴'), v('G', 'Shear modulus', 'MPa')], resultUnit: 'MPa', application: 'Shafts and torsional members.', templateId: 'sad.torsion-solid', reference: 'Mechanics of Materials (Hibbeler)' },
  { id: 'som-thin-wall', name: 'Thin-walled pressure vessels', subject: 'SAD', category: 'Strength of Materials', topic: 'SAD-SOM', equation: '\\sigma_t = \\frac{pD}{2t},\\quad \\sigma_L = \\frac{pD}{4t}', variables: [v('p', 'Internal pressure', 'MPa'), v('D', 'Inside diameter', 'mm'), v('t', 'Wall thickness', 'mm')], resultUnit: 'MPa', application: 'Tanks, pipes and pressure vessels (t/D small).', templateId: 'sad.hoop-stress', reference: 'Mechanics of Materials (Hibbeler)' },
  { id: 'som-euler', name: 'Euler critical load', subject: 'SAD', category: 'Strength of Materials', topic: 'SAD-SOM', equation: 'P_{cr} = \\frac{\\pi^2EI}{(KL)^2}', variables: [v('E', 'Modulus of elasticity', 'MPa'), v('I', 'Least moment of inertia', 'mm⁴'), v('K', 'Effective length factor', '—'), v('L', 'Unbraced length', 'mm')], resultUnit: 'N', application: 'Elastic buckling of slender columns. K = 1 pinned–pinned, 0.5 fixed–fixed, 0.7 fixed–pinned, 2 fixed–free.', templateId: 'sad.euler-buckling', reference: 'Mechanics of Materials (Hibbeler)' },
  {
    id: 'som-combined', name: 'Combined axial and bending stress', subject: 'SAD', category: 'Strength of Materials', topic: 'SAD-SOM',
    equation: '\\sigma = \\frac{P}{A} \\pm \\frac{Mc}{I}',
    variables: [v('P', 'Axial force', 'N'), v('A', 'Area', 'mm²'), v('M', 'Moment (e.g., Pe)', 'N·mm'), v('c', 'Distance to fiber', 'mm'), v('I', 'Moment of inertia', 'mm⁴')], resultUnit: 'MPa',
    application: 'Eccentrically loaded columns, footings and prestressed members.',
    example: { problem: 'A 300 mm square short column carries P = 900 kN at an eccentricity of 50 mm about one axis. Find the maximum compressive stress.', steps: ['A = 90,000 mm²; P/A = 10 MPa', 'M = Pe = 900,000(50) = 45 × 10⁶ N·mm; S = bh²/6 = 4.5 × 10⁶ mm³', 'M/S = 10 MPa', 'σmax = 10 + 10 = 20 MPa (compression)'], answer: '20 MPa' },
    reference: 'Mechanics of Materials (Gere & Goodno)',
  },
  {
    id: 'som-principal', name: 'Principal stresses (Mohr’s circle)', subject: 'SAD', category: 'Strength of Materials', topic: 'SAD-SOM',
    equation: '\\sigma_{1,2} = \\frac{\\sigma_x+\\sigma_y}{2} \\pm \\sqrt{\\left(\\frac{\\sigma_x-\\sigma_y}{2}\\right)^2 + \\tau_{xy}^2}',
    variables: [v('σx, σy', 'Normal stresses', 'MPa'), v('τxy', 'Shear stress', 'MPa')], resultUnit: 'MPa',
    application: 'Stress transformation and combined loading checks.',
    example: { problem: 'σx = 80 MPa, σy = 20 MPa, τxy = 40 MPa. Find σ1.', steps: ['Center = (80 + 20)/2 = 50 MPa', 'Radius = √(30² + 40²) = 50 MPa', 'σ1 = 50 + 50 = 100 MPa'], answer: '100 MPa' },
    reference: 'Mechanics of Materials (Hibbeler)',
  },
  // Structural Analysis
  { id: 'tos-ss-udl', name: 'Simply supported beam — full UDL', subject: 'SAD', category: 'Structural Analysis', topic: 'SAD-TOS', equation: 'M_{max} = \\frac{wL^2}{8},\\quad V_{max} = \\frac{wL}{2}', variables: [v('w', 'Uniform load', 'kN/m'), v('L', 'Span', 'm')], resultUnit: 'kN·m', application: 'Floor beams, purlins and girders under uniform load.', templateId: 'sad.ss-udl-mmax', reference: 'Structural Analysis (Hibbeler)', keywords: ['bending moment', 'shear'] },
  { id: 'tos-ss-point', name: 'Simply supported beam — midspan point load', subject: 'SAD', category: 'Structural Analysis', topic: 'SAD-TOS', equation: 'M_{max} = \\frac{PL}{4},\\quad \\delta_{max} = \\frac{PL^3}{48EI}', variables: [v('P', 'Point load', 'kN'), v('L', 'Span', 'm'), v('E', 'Modulus', 'MPa'), v('I', 'Moment of inertia', 'mm⁴')], resultUnit: 'kN·m', application: 'Beams supporting columns or concentrated equipment loads.', templateId: 'sad.ss-point-mmax', reference: 'Structural Analysis (Hibbeler)' },
  { id: 'tos-cantilever-udl', name: 'Cantilever — full UDL', subject: 'SAD', category: 'Structural Analysis', topic: 'SAD-TOS', equation: 'M_{max} = \\frac{wL^2}{2},\\quad \\delta_{max} = \\frac{wL^4}{8EI}', variables: [v('w', 'Uniform load', 'kN/m'), v('L', 'Length', 'm')], resultUnit: 'kN·m', application: 'Balconies, canopies and overhangs.', templateId: 'sad.cant-udl-mmax', reference: 'Structural Analysis (Hibbeler)' },
  { id: 'tos-ss-deflection', name: 'Simply supported beam — UDL deflection', subject: 'SAD', category: 'Structural Analysis', topic: 'SAD-SOM', equation: '\\delta_{max} = \\frac{5wL^4}{384EI}', variables: [v('w', 'Uniform load', 'N/mm'), v('L', 'Span', 'mm'), v('E', 'Modulus', 'MPa'), v('I', 'Moment of inertia', 'mm⁴')], resultUnit: 'mm', application: 'Serviceability checks for beams.', templateId: 'sad.ss-udl-deflection', reference: 'Mechanics of Materials (Hibbeler)' },
  {
    id: 'tos-fem', name: 'Fixed-end moments (common cases)', subject: 'SAD', category: 'Structural Analysis', topic: 'SAD-TOS',
    equation: 'FEM_{UDL} = \\frac{wL^2}{12},\\quad FEM_{P,mid} = \\frac{PL}{8}',
    variables: [v('w', 'Uniform load', 'kN/m'), v('P', 'Midspan point load', 'kN'), v('L', 'Span', 'm')], resultUnit: 'kN·m',
    application: 'Moment distribution and slope-deflection analysis of continuous beams and frames.',
    example: { problem: 'A fixed–fixed beam spans 6 m with w = 20 kN/m. Find the fixed-end moments and the midspan moment.', steps: ['FEM = wL²/12 = 20(36)/12 = 60 kN·m (hogging at each end)', 'Simple-span moment wL²/8 = 90 kN·m', 'Midspan = 90 − 60 = 30 kN·m (= wL²/24)'], answer: '60 kN·m at the ends; 30 kN·m at midspan' },
    reference: 'Structural Analysis (Kassimali)',
  },
  // Reinforced Concrete
  { id: 'rc-balanced', name: 'Balanced steel ratio', subject: 'SAD', category: 'Reinforced Concrete', topic: 'SAD-RCBC', equation: "\\rho_b = \\frac{0.85\\beta_1 f'_c}{f_y}\\cdot\\frac{600}{600+f_y}", variables: [v("f'c", 'Specified concrete strength', 'MPa'), v('fy', 'Steel yield strength', 'MPa'), v('β₁', 'Stress-block factor (0.85 for f′c ≤ 28 MPa)', '—')], resultUnit: '—', application: 'Ductility limits in beam design.', templateId: 'sad.rc-balanced-ratio', reference: 'NSCP 2015 / ACI 318-14 (verify the edition specified by PRC)' },
  { id: 'rc-mn', name: 'Singly reinforced beam — design moment strength', subject: 'SAD', category: 'Reinforced Concrete', topic: 'SAD-RCBC', equation: "a = \\frac{A_sf_y}{0.85f'_cb},\\quad \\phi M_n = \\phi A_sf_y\\left(d - \\frac{a}{2}\\right)", variables: [v('As', 'Tension steel area', 'mm²'), v('b', 'Beam width', 'mm'), v('d', 'Effective depth', 'mm'), v('φ', '0.90 for tension-controlled sections', '—')], resultUnit: 'kN·m', application: 'Flexural capacity of rectangular beams.', templateId: 'sad.rc-singly-mn', reference: 'NSCP 2015 / ACI 318-14' },
  {
    id: 'rc-asmin', name: 'Minimum flexural reinforcement', subject: 'SAD', category: 'Reinforced Concrete', topic: 'SAD-RCBC',
    equation: "A_{s,min} = \\max\\left(\\frac{0.25\\sqrt{f'_c}}{f_y},\\; \\frac{1.4}{f_y}\\right)b_wd",
    variables: [v("f'c", 'Concrete strength', 'MPa'), v('fy', 'Steel yield strength', 'MPa'), v('bw', 'Web width', 'mm'), v('d', 'Effective depth', 'mm')], resultUnit: 'mm²',
    application: 'Prevents sudden failure when the cracking moment exceeds the reinforced section capacity.',
    example: { problem: "b = 300 mm, d = 500 mm, f'c = 28 MPa, fy = 415 MPa. Find As,min.", steps: ['0.25√28/415 = 0.003188', '1.4/415 = 0.003373 (governs)', 'As,min = 0.003373(300)(500) = 506 mm²'], answer: '506 mm²' },
    reference: 'NSCP 2015 / ACI 318-14 (flexural members)',
  },
  {
    id: 'rc-vc', name: 'Concrete shear strength (simplified)', subject: 'SAD', category: 'Reinforced Concrete', topic: 'SAD-RCBC',
    equation: "V_c = 0.17\\lambda\\sqrt{f'_c}\\,b_wd,\\quad \\phi = 0.75",
    variables: [v('λ', 'Lightweight concrete factor (1.0 normal weight)', '—'), v("f'c", 'Concrete strength', 'MPa'), v('bw', 'Web width', 'mm'), v('d', 'Effective depth', 'mm')], resultUnit: 'N',
    application: 'One-way shear capacity of beams without considering stirrups.',
    example: { problem: "bw = 300 mm, d = 500 mm, f'c = 28 MPa, normal-weight concrete. Find φVc.", steps: ['Vc = 0.17(1)(√28)(300)(500) = 134,950 N ≈ 134.9 kN', 'φVc = 0.75(134.9) = 101.2 kN'], answer: '≈ 101 kN' },
    reference: 'NSCP 2015 / ACI 318-14 (shear)',
  },
  { id: 'rc-load-combo', name: 'Basic factored gravity combinations', subject: 'SAD', category: 'Reinforced Concrete', topic: 'SAD-CODE', equation: 'U = 1.4D,\\quad U = 1.2D + 1.6L', variables: [v('D', 'Dead load', 'kN or kN/m'), v('L', 'Live load', 'kN or kN/m')], resultUnit: 'same as loads', application: 'Strength design of members under gravity loads (other combinations apply with roof, wind, seismic loads).', templateId: 'sad.load-combination', reference: 'NSCP 2015 load combinations (Chapter 2)' },
  { id: 'rc-footing-area', name: 'Footing plan area', subject: 'SAD', category: 'Reinforced Concrete', topic: 'SAD-FTG', equation: 'A_{req} = \\frac{D + L}{q_{a}}', variables: [v('D, L', 'Service loads', 'kN'), v('qa', 'Allowable net soil pressure', 'kPa')], resultUnit: 'm²', application: 'Sizing isolated footings with service loads.', templateId: 'sad.footing-size', reference: 'NSCP 2015 footing provisions; Das — Foundation Engineering' },
  // Steel
  { id: 'stl-tension', name: 'Tension member strength (LRFD)', subject: 'SAD', category: 'Steel Design', topic: 'SAD-STL', equation: '\\phi P_n = \\min(0.90F_yA_g,\\; 0.75F_uA_e)', variables: [v('Fy', 'Yield stress', 'MPa'), v('Fu', 'Tensile strength', 'MPa'), v('Ag', 'Gross area', 'mm²'), v('Ae', 'Effective net area', 'mm²')], resultUnit: 'N', application: 'Truss chords, bracing and hangers.', templateId: 'sad.steel-tension-yield', reference: 'NSCP 2015 Chapter 5 / AISC 360' },
  {
    id: 'stl-compression', name: 'Compression member — flexural buckling (AISC/NSCP)', subject: 'SAD', category: 'Steel Design', topic: 'SAD-STL',
    equation: 'F_e = \\frac{\\pi^2E}{(KL/r)^2},\\quad F_{cr} = 0.658^{F_y/F_e}F_y \\;\\left(\\frac{KL}{r} \\le 4.71\\sqrt{\\frac{E}{F_y}}\\right),\\quad F_{cr} = 0.877F_e \\text{ otherwise}',
    variables: [v('KL/r', 'Slenderness ratio', '—'), v('E', 'Modulus (200,000 MPa)', 'MPa'), v('Fy', 'Yield stress', 'MPa')], resultUnit: 'MPa',
    application: 'Axial capacity φPn = 0.90FcrAg of steel columns.',
    example: { problem: 'A column has KL/r = 80, Fy = 248 MPa, E = 200 GPa. Find Fcr.', steps: ['4.71√(200,000/248) = 133.8 > 80 → inelastic', 'Fe = π²(200,000)/80² = 308.4 MPa', 'Fcr = 0.658^(248/308.4)(248) = 0.658^0.804(248) = 177.1 MPa'], answer: '≈ 177 MPa' },
    reference: 'AISC 360 Chapter E (basis of NSCP 2015 Chapter 5)',
  },
  {
    id: 'stl-fillet-weld', name: 'Fillet weld strength (LRFD)', subject: 'SAD', category: 'Steel Design', topic: 'SAD-STL',
    equation: '\\phi R_n = 0.75(0.60F_{EXX})(0.707w)L',
    variables: [v('FEXX', 'Electrode strength (E70 ≈ 482 MPa)', 'MPa'), v('w', 'Weld leg size', 'mm'), v('L', 'Weld length', 'mm')], resultUnit: 'N',
    application: 'Welded lap and gusset connections.',
    example: { problem: 'An 8-mm fillet weld 200 mm long uses E70 electrodes (FEXX = 482 MPa). Find φRn.', steps: ['Throat = 0.707(8) = 5.656 mm', 'φRn = 0.75(0.60 × 482)(5.656)(200) = 245,400 N'], answer: '≈ 245 kN' },
    reference: 'AISC 360 Chapter J (basis of NSCP 2015)',
  },
  // Construction materials
  { id: 'cmt-cylinder', name: 'Cylinder compressive strength', subject: 'SAD', category: 'Construction Materials', topic: 'SAD-CMT', equation: "f'_c = \\frac{P}{\\pi d^2/4}", variables: [v('P', 'Maximum load', 'N'), v('d', 'Cylinder diameter', 'mm')], resultUnit: 'MPa', application: 'Acceptance testing of concrete.', templateId: 'sad.cylinder-strength', reference: 'ASTM C39' },
  // Calculus & DE
  { id: 'calc-optimization', name: 'Optimization (first-derivative test)', subject: 'AMSTC', category: 'Calculus', topic: 'AM-CALC', equation: "\\frac{dA}{dx} = 0,\\quad \\frac{d^2A}{dx^2} < 0 \\Rightarrow \\text{maximum}", variables: [v('A(x)', 'Quantity to optimize', 'varies'), v('x', 'Decision variable', 'varies')], resultUnit: 'varies', application: 'Maximum area, minimum cost and material problems.', templateId: 'calc.max-area-river', reference: 'Calculus (Stewart)' },
  { id: 'calc-power-integral', name: 'Power rule for integration', subject: 'AMSTC', category: 'Calculus', topic: 'AM-CALC', equation: '\\int x^n\\,dx = \\frac{x^{n+1}}{n+1} + C\\quad (n \\ne -1)', variables: [v('n', 'Exponent', '—')], resultUnit: '—', application: 'Areas, volumes, centroids and work.', templateId: 'calc.definite-integral', reference: 'Calculus (Thomas)' },
  {
    id: 'calc-by-parts', name: 'Integration by parts', subject: 'AMSTC', category: 'Calculus', topic: 'AM-CALC',
    equation: '\\int u\\,dv = uv - \\int v\\,du', variables: [v('u', 'Function to differentiate', '—'), v('dv', 'Part to integrate', '—')], resultUnit: '—',
    application: 'Integrals of products such as x·eˣ or x·sin x.',
    example: { problem: 'Evaluate ∫x eˣ dx.', steps: ['u = x, dv = eˣdx → du = dx, v = eˣ', '∫x eˣ dx = x eˣ − ∫eˣdx = eˣ(x − 1) + C'], answer: 'eˣ(x − 1) + C' },
    reference: 'Calculus (Stewart)',
  },
  { id: 'de-decay', name: 'Exponential growth and decay', subject: 'AMSTC', category: 'Differential Equations', topic: 'AM-DE', equation: '\\frac{dN}{dt} = kN \\Rightarrow N = N_0e^{kt},\\quad k = -\\frac{\\ln 2}{T_{1/2}}', variables: [v('N₀', 'Initial amount', 'varies'), v('k', 'Rate constant', '1/time'), v('T½', 'Half-life', 'time')], resultUnit: 'varies', application: 'Population growth, radioactive decay, interest compounded continuously.', templateId: 'de.radioactive-decay', reference: 'Differential Equations (Zill)' },
  {
    id: 'de-cooling', name: "Newton's law of cooling", subject: 'AMSTC', category: 'Differential Equations', topic: 'AM-DE',
    equation: 'T = T_s + (T_0 - T_s)e^{-kt}', variables: [v('Ts', 'Surrounding temperature', '°C'), v('T₀', 'Initial temperature', '°C'), v('k', 'Cooling constant', '1/min')], resultUnit: '°C',
    application: 'Cooling of concrete, liquids or bodies in a constant-temperature environment.',
    example: { problem: 'A body at 90°C cools to 70°C in 10 min in a 30°C room. Find its temperature after 20 min.', steps: ['70 = 30 + 60e^(−10k) → e^(−10k) = 2/3', 'T(20) = 30 + 60(2/3)² = 30 + 26.67 = 56.67°C'], answer: '≈ 56.7 °C' },
    reference: 'Differential Equations (Zill)',
  },
  {
    id: 'de-linear', name: 'First-order linear ODE (integrating factor)', subject: 'AMSTC', category: 'Differential Equations', topic: 'AM-DE',
    equation: "y' + P(x)y = Q(x),\\quad \\mu = e^{\\int P\\,dx},\\quad y = \\frac{1}{\\mu}\\int \\mu Q\\,dx", variables: [v('P(x), Q(x)', 'Coefficient functions', '—'), v('μ', 'Integrating factor', '—')], resultUnit: '—',
    application: 'Mixing problems, RL circuits and other linear first-order models.',
    example: { problem: "Solve y' + 2y = 4.", steps: ['μ = e^(2x)', '(y e^(2x))′ = 4e^(2x) → y e^(2x) = 2e^(2x) + C', 'y = 2 + Ce^(−2x)'], answer: 'y = 2 + Ce^(−2x)' },
    reference: 'Differential Equations (Boyce & DiPrima)',
  },
  // Statistics & numerical
  { id: 'eda-binomial', name: 'Binomial probability', subject: 'AMSTC', category: 'Statistics & Numerical Methods', topic: 'AM-EDA', equation: 'P(X=k) = \\binom{n}{k}p^k(1-p)^{n-k}', variables: [v('n', 'Number of trials', '—'), v('k', 'Number of successes', '—'), v('p', 'Probability of success', '—')], resultUnit: '—', application: 'Quality control and acceptance sampling.', templateId: 'eda.binomial', reference: 'Walpole — Probability & Statistics' },
  { id: 'eda-std', name: 'Sample standard deviation', subject: 'AMSTC', category: 'Statistics & Numerical Methods', topic: 'AM-EDA', equation: 's = \\sqrt{\\frac{\\sum(x_i - \\bar{x})^2}{n-1}}', variables: [v('xᵢ', 'Observations', 'varies'), v('x̄', 'Sample mean', 'varies'), v('n', 'Sample size', '—')], resultUnit: 'same as data', application: 'Variability of test results (e.g., concrete strengths).', templateId: 'eda.sample-std', reference: 'Montgomery — Applied Statistics' },
  { id: 'nm-newton', name: 'Newton–Raphson iteration', subject: 'AMSTC', category: 'Statistics & Numerical Methods', topic: 'AM-NM', equation: "x_{n+1} = x_n - \\frac{f(x_n)}{f'(x_n)}", variables: [v('xₙ', 'Current estimate', '—'), v("f'", 'Derivative', '—')], resultUnit: '—', application: 'Roots of nonlinear equations (e.g., normal depth, friction factor).', templateId: 'nm.newton-raphson', reference: 'Chapra & Canale — Numerical Methods' },
  {
    id: 'nm-simpson', name: "Simpson's 1/3 rule", subject: 'AMSTC', category: 'Statistics & Numerical Methods', topic: 'AM-NM',
    equation: '\\int_a^b f\\,dx \\approx \\frac{h}{3}\\left[f_0 + 4(f_1+f_3+\\cdots) + 2(f_2+f_4+\\cdots) + f_n\\right]', variables: [v('h', 'Strip width (n even)', 'varies'), v('fᵢ', 'Ordinates', 'varies')], resultUnit: 'varies',
    application: 'Areas of irregular cross-sections and earthwork volumes.',
    example: { problem: 'Offsets at 10-m intervals are 4, 6, 7, 5, 3 m. Find the area.', steps: ['h = 10, n = 4', 'A = (10/3)[4 + 4(6 + 5) + 2(7) + 3] = (10/3)(65) = 216.7 m²'], answer: '≈ 216.7 m²' },
    reference: 'Chapra & Canale',
  },
  // Physics
  { id: 'phy-projectile', name: 'Projectile range', subject: 'AMSTC', category: 'Physics', topic: 'AM-PHY', equation: 'R = \\frac{v_0^2\\sin 2\\theta}{g},\\quad H = \\frac{v_0^2\\sin^2\\theta}{2g}', variables: [v('v₀', 'Launch speed', 'm/s'), v('θ', 'Launch angle', '°'), v('g', '9.81', 'm/s²')], resultUnit: 'm', application: 'Kinematics of projectiles on level ground.', templateId: 'phy.projectile-range', reference: 'Young & Freedman — University Physics' },
  { id: 'phy-spring', name: 'Work done on a linear spring', subject: 'AMSTC', category: 'Physics', topic: 'AM-PHY', equation: 'W = \\frac{1}{2}k\\left(x_2^2 - x_1^2\\right)', variables: [v('k', 'Spring constant', 'N/m'), v('x₁, x₂', 'Initial and final stretch', 'm')], resultUnit: 'J', application: 'Work–energy problems with springs.', templateId: 'phy.spring-work', reference: 'Young & Freedman' },
  // Engineering economy
  { id: 'econ-compound', name: 'Compound interest', subject: 'AMSTC', category: 'Engineering Economy', topic: 'AM-ECON', equation: 'F = P\\left(1 + \\frac{r}{m}\\right)^{mn}', variables: [v('P', 'Present amount', '₱'), v('r', 'Nominal annual rate', '—'), v('m', 'Compounding periods per year', '—'), v('n', 'Years', 'yr')], resultUnit: '₱', application: 'Future worth of investments and loans.', templateId: 'econ.compound-future', reference: 'Blank & Tarquin — Engineering Economy' },
  { id: 'econ-effective', name: 'Effective annual rate', subject: 'AMSTC', category: 'Engineering Economy', topic: 'AM-ECON', equation: 'i_{eff} = \\left(1 + \\frac{r}{m}\\right)^m - 1', variables: [v('r', 'Nominal rate', '—'), v('m', 'Periods per year', '—')], resultUnit: '—', application: 'Comparing loans with different compounding.', templateId: 'econ.effective-rate', reference: 'Blank & Tarquin' },
  { id: 'econ-annuity', name: 'Ordinary annuity — present worth', subject: 'AMSTC', category: 'Engineering Economy', topic: 'AM-ECON', equation: 'P = A\\frac{(1+i)^n - 1}{i(1+i)^n}', variables: [v('A', 'Uniform end-of-period amount', '₱'), v('i', 'Interest per period', '—'), v('n', 'Number of periods', '—')], resultUnit: '₱', application: 'Loan amortization and equipment economics.', templateId: 'econ.annuity-pw', reference: 'Blank & Tarquin' },
  { id: 'econ-sl', name: 'Straight-line depreciation', subject: 'AMSTC', category: 'Engineering Economy', topic: 'AM-ECON', equation: 'd = \\frac{FC - SV}{n},\\quad BV_m = FC - md', variables: [v('FC', 'First cost', '₱'), v('SV', 'Salvage value', '₱'), v('n', 'Useful life', 'yr')], resultUnit: '₱', application: 'Book value of construction equipment.', templateId: 'econ.sl-depreciation', reference: 'Blank & Tarquin' },
  // Surveying
  { id: 'sur-temp', name: 'Taping temperature correction', subject: 'AMSTC', category: 'Surveying', topic: 'SUR-CSL', equation: 'C_t = \\alpha L(T - T_s)', variables: [v('α', 'Coefficient of thermal expansion (steel 0.0000116/°C)', '1/°C'), v('L', 'Measured length', 'm'), v('T', 'Field temperature', '°C'), v('Ts', 'Standard temperature', '°C')], resultUnit: 'm', application: 'Correcting taped distances.', templateId: 'sur.temperature-correction', reference: 'Wolf & Ghilani — Elementary Surveying' },
  { id: 'sur-curve', name: 'Simple curve elements', subject: 'AMSTC', category: 'Surveying', topic: 'SUR-CSL', equation: 'T = R\\tan\\frac{I}{2},\\quad L_c = \\frac{\\pi RI}{180},\\quad LC = 2R\\sin\\frac{I}{2}', variables: [v('R', 'Radius', 'm'), v('I', 'Intersection angle', '°')], resultUnit: 'm', application: 'Layout of horizontal curves.', templateId: 'sur.simple-curve', reference: 'Wolf & Ghilani' },
  { id: 'sur-latdep', name: 'Latitude and departure', subject: 'AMSTC', category: 'Surveying', topic: 'SUR-CSL', equation: '\\text{Lat} = L\\cos\\beta,\\quad \\text{Dep} = L\\sin\\beta', variables: [v('L', 'Course length', 'm'), v('β', 'Bearing angle', '°')], resultUnit: 'm', application: 'Traverse computations and closure.', templateId: 'sur.departure', reference: 'Wolf & Ghilani' },
  {
    id: 'sur-curvature', name: 'Combined curvature and refraction correction', subject: 'AMSTC', category: 'Surveying', topic: 'SUR-CSL',
    equation: 'h_{cr} = 0.0675K^2', variables: [v('K', 'Sight distance', 'km'), v('hcr', 'Correction', 'm')], resultUnit: 'm',
    application: 'Long sights in leveling and trigonometric heighting.',
    example: { problem: 'Find the combined correction for a 2-km sight.', steps: ['hcr = 0.0675(2)² = 0.27 m'], answer: '0.27 m' },
    reference: 'Wolf & Ghilani',
  },
  {
    id: 'sur-vertical-curve', name: 'Symmetrical parabolic vertical curve', subject: 'AMSTC', category: 'Surveying', topic: 'SUR-CSL',
    equation: 'y = \\frac{(g_2 - g_1)}{2L}x^2,\\quad x_{high/low} = \\frac{-g_1L}{g_2 - g_1}', variables: [v('g₁, g₂', 'Grades (decimal)', '—'), v('L', 'Curve length', 'm'), v('x', 'Distance from PVC', 'm')], resultUnit: 'm',
    application: 'Elevations along crest and sag curves.',
    example: { problem: 'g₁ = +3%, g₂ = −2%, L = 200 m. Locate the highest point from the PVC.', steps: ['x = −g₁L/(g₂ − g₁) = −0.03(200)/(−0.05) = 120 m'], answer: '120 m from the PVC' },
    reference: 'Garber & Hoel — Traffic and Highway Engineering',
  },
  // Transportation
  { id: 'hwy-ssd', name: 'Stopping sight distance', subject: 'AMSTC', category: 'Transportation', topic: 'TR-HWY', equation: 'SSD = 0.278Vt + \\frac{V^2}{254(f \\pm G)}', variables: [v('V', 'Speed', 'km/h'), v('t', 'Perception–reaction time', 's'), v('f', 'Coefficient of friction', '—'), v('G', 'Grade (decimal)', '—')], resultUnit: 'm', application: 'Geometric design of highways.', templateId: 'hwy.stopping-sight-distance', reference: 'AASHTO Green Book; Garber & Hoel' },
  {
    id: 'hwy-radius', name: 'Minimum radius of horizontal curve', subject: 'AMSTC', category: 'Transportation', topic: 'TR-HWY',
    equation: 'R_{min} = \\frac{V^2}{127(e + f)}', variables: [v('V', 'Design speed', 'km/h'), v('e', 'Superelevation rate', '—'), v('f', 'Side friction factor', '—')], resultUnit: 'm',
    application: 'Horizontal alignment design.',
    example: { problem: 'V = 80 km/h, e = 0.08, f = 0.14. Find Rmin.', steps: ['R = 80²/[127(0.22)] = 6,400/27.94 = 229.1 m'], answer: '≈ 229 m' },
    reference: 'AASHTO Green Book',
  },
  { id: 'te-flow', name: 'Fundamental traffic flow relation', subject: 'AMSTC', category: 'Transportation', topic: 'TR-TE', equation: 'q = kv_s', variables: [v('q', 'Flow', 'veh/h'), v('k', 'Density', 'veh/km'), v('vs', 'Space-mean speed', 'km/h')], resultUnit: 'veh/h', application: 'Traffic stream analysis.', templateId: 'te.flow-density-speed', reference: 'Garber & Hoel' },
  { id: 'te-phf', name: 'Peak hour factor', subject: 'AMSTC', category: 'Transportation', topic: 'TR-TE', equation: 'PHF = \\frac{V}{4V_{15}}', variables: [v('V', 'Hourly volume', 'veh/h'), v('V₁₅', 'Maximum 15-minute volume', 'veh')], resultUnit: '—', application: 'Capacity and signal design.', templateId: 'te.peak-hour-factor', reference: 'Highway Capacity Manual' },
  // Construction management
  { id: 'cm-ev', name: 'Earned value indices', subject: 'AMSTC', category: 'Construction Management', topic: 'CM-CMPM', equation: 'CPI = \\frac{EV}{AC},\\quad SPI = \\frac{EV}{PV}', variables: [v('EV', 'Earned value', '₱'), v('AC', 'Actual cost', '₱'), v('PV', 'Planned value', '₱')], resultUnit: '—', application: 'Project cost and schedule control.', templateId: 'cm.earned-value', reference: 'PMI PMBOK' },
  { id: 'cm-cpm', name: 'CPM project duration and float', subject: 'AMSTC', category: 'Construction Management', topic: 'CM-CMPM', equation: 'T = \\max(\\text{path durations}),\\quad TF = LS - ES', variables: [v('ES, LS', 'Earliest and latest start', 'days')], resultUnit: 'days', application: 'Scheduling and critical path identification.', templateId: 'cm.cpm-duration', reference: 'Halpin — Construction Management' },
  { id: 'qs-cement', name: 'Concrete quantity and cement bags', subject: 'AMSTC', category: 'Construction Management', topic: 'CM-QS', equation: 'N_{bags} = \\lceil V \\times k \\rceil', variables: [v('V', 'Concrete volume', 'm³'), v('k', 'Mix factor (bags per m³, from the specification)', 'bags/m³')], resultUnit: 'bags', application: 'Material estimates for slabs, beams and footings.', templateId: 'qs.slab-cement-bags', reference: 'Fajardo — Simplified Construction Estimate' },
  // Fluid mechanics & hydraulics
  { id: 'hy-pressure', name: 'Hydrostatic pressure', subject: 'HGE', category: 'Fluid Mechanics', topic: 'HY-HS', equation: 'p = \\gamma h = (SG)\\gamma_wh', variables: [v('γw', 'Unit weight of water (9.81)', 'kN/m³'), v('SG', 'Specific gravity', '—'), v('h', 'Depth', 'm')], resultUnit: 'kPa', application: 'Tanks, dams and manometers.', templateId: 'hy.pressure-depth', reference: 'Munson — Fluid Mechanics' },
  { id: 'hy-plane-force', name: 'Force on a submerged plane', subject: 'HGE', category: 'Fluid Mechanics', topic: 'HY-HS', equation: 'F = \\gamma\\bar{h}A,\\quad y_p = \\bar{y} + \\frac{I_g}{A\\bar{y}}', variables: [v('h̄', 'Depth to centroid', 'm'), v('A', 'Area', 'm²'), v('Ig', 'Centroidal moment of inertia', 'm⁴')], resultUnit: 'kN', application: 'Gates, walls and dams.', templateId: 'hy.gate-force', reference: 'Gillesania — Fluid Mechanics & Hydraulics' },
  { id: 'hy-buoyancy', name: 'Archimedes principle', subject: 'HGE', category: 'Fluid Mechanics', topic: 'HY-BF', equation: 'B_F = \\gamma_{fluid}V_{sub}', variables: [v('γfluid', 'Unit weight of fluid', 'kN/m³'), v('Vsub', 'Submerged volume', 'm³')], resultUnit: 'kN', application: 'Floating structures, pontoons and caissons.', templateId: 'hy.floating-block', reference: 'Munson' },
  { id: 'hy-continuity', name: 'Continuity equation', subject: 'HGE', category: 'Fluid Mechanics', topic: 'HY-FF', equation: 'Q = A_1v_1 = A_2v_2', variables: [v('A', 'Flow area', 'm²'), v('v', 'Mean velocity', 'm/s')], resultUnit: 'm³/s', application: 'Pipes, nozzles and channels.', templateId: 'hy.continuity', reference: 'Munson' },
  {
    id: 'hy-bernoulli', name: 'Energy (Bernoulli) equation', subject: 'HGE', category: 'Fluid Mechanics', topic: 'HY-FF',
    equation: '\\frac{p_1}{\\gamma} + \\frac{v_1^2}{2g} + z_1 = \\frac{p_2}{\\gamma} + \\frac{v_2^2}{2g} + z_2 + h_L', variables: [v('p/γ', 'Pressure head', 'm'), v('v²/2g', 'Velocity head', 'm'), v('z', 'Elevation head', 'm'), v('hL', 'Head loss', 'm')], resultUnit: 'm',
    application: 'Pipelines, venturi meters, siphons and pumps.',
    example: { problem: 'Water at 2 m/s and 150 kPa flows horizontally into a section where v = 6 m/s. Neglecting losses, find p₂.', steps: ['p₂/γ = 150/9.81 + (2² − 6²)/(2 × 9.81) = 15.29 − 1.631 = 13.66 m', 'p₂ = 13.66(9.81) = 134 kPa'], answer: '≈ 134 kPa' },
    reference: 'Munson',
  },
  {
    id: 'hy-reynolds', name: 'Reynolds number', subject: 'HGE', category: 'Fluid Mechanics', topic: 'HY-FF',
    equation: 'Re = \\frac{vD}{\\nu} = \\frac{\\rho vD}{\\mu}', variables: [v('v', 'Velocity', 'm/s'), v('D', 'Diameter', 'm'), v('ν', 'Kinematic viscosity', 'm²/s')], resultUnit: '—',
    application: 'Laminar (Re < 2000) vs turbulent flow in pipes; for laminar flow f = 64/Re.',
    example: { problem: 'Water (ν = 1.0 × 10⁻⁶ m²/s) flows at 0.5 m/s in a 100-mm pipe. Find Re.', steps: ['Re = 0.5(0.1)/1.0 × 10⁻⁶ = 50,000 → turbulent'], answer: '50,000' },
    reference: 'Munson',
  },
  { id: 'hy-orifice', name: 'Orifice discharge', subject: 'HGE', category: 'Hydraulics', topic: 'HY-FF', equation: 'Q = C_dA\\sqrt{2gh}', variables: [v('Cd', 'Coefficient of discharge', '—'), v('A', 'Orifice area', 'm²'), v('h', 'Head', 'm')], resultUnit: 'm³/s', application: 'Tanks, outlets and flow measurement.', templateId: 'hy.orifice-flow', reference: 'Gillesania' },
  { id: 'hy-darcy', name: 'Darcy–Weisbach head loss', subject: 'HGE', category: 'Hydraulics', topic: 'HY-FF', equation: 'h_f = f\\frac{L}{D}\\frac{v^2}{2g}', variables: [v('f', 'Darcy friction factor', '—'), v('L', 'Pipe length', 'm'), v('D', 'Diameter', 'm'), v('v', 'Velocity', 'm/s')], resultUnit: 'm', application: 'Pipe network design.', templateId: 'hy.darcy-weisbach', reference: 'Munson' },
  {
    id: 'hy-hazen', name: 'Hazen–Williams (SI)', subject: 'HGE', category: 'Hydraulics', topic: 'HY-WS',
    equation: 'v = 0.849C_{HW}R^{0.63}S^{0.54}', variables: [v('CHW', 'Hazen–Williams coefficient', '—'), v('R', 'Hydraulic radius (D/4 for full pipes)', 'm'), v('S', 'Energy slope', '—')], resultUnit: 'm/s',
    application: 'Water distribution pipes (turbulent water flow).',
    example: { problem: 'A 300-mm pipe (C = 120) has S = 0.002. Find v.', steps: ['R = 0.3/4 = 0.075 m', 'v = 0.849(120)(0.075)^0.63(0.002)^0.54 = 0.849(120)(0.1956)(0.03487) = 0.695 m/s'], answer: '≈ 0.69 m/s' },
    reference: 'Viessman — Water Supply and Pollution Control',
  },
  { id: 'hy-manning', name: 'Manning equation', subject: 'HGE', category: 'Hydraulics', topic: 'HY-FF', equation: 'Q = \\frac{1}{n}AR^{2/3}S^{1/2}', variables: [v('n', 'Manning roughness', '—'), v('A', 'Flow area', 'm²'), v('R', 'Hydraulic radius A/P', 'm'), v('S', 'Channel slope', '—')], resultUnit: 'm³/s', application: 'Uniform flow in open channels and culverts.', templateId: 'hy.manning-rect', reference: 'Chow — Open-Channel Hydraulics' },
  {
    id: 'hy-weir', name: 'Rectangular sharp-crested weir (Francis, SI)', subject: 'HGE', category: 'Hydraulics', topic: 'HY-FF',
    equation: 'Q = 1.84LH^{3/2}', variables: [v('L', 'Effective crest length', 'm'), v('H', 'Head over crest', 'm')], resultUnit: 'm³/s',
    application: 'Flow measurement in channels.',
    example: { problem: 'A suppressed weir 2 m long has a head of 0.30 m. Find Q.', steps: ['Q = 1.84(2)(0.30)^1.5 = 1.84(2)(0.1643) = 0.605 m³/s'], answer: '≈ 0.605 m³/s' },
    reference: 'Gillesania',
  },
  {
    id: 'hy-critical-depth', name: 'Critical depth — rectangular channel', subject: 'HGE', category: 'Hydraulics', topic: 'HY-FF',
    equation: 'y_c = \\left(\\frac{q^2}{g}\\right)^{1/3},\\quad E_{min} = \\frac{3}{2}y_c', variables: [v('q', 'Discharge per unit width', 'm²/s'), v('g', '9.81', 'm/s²')], resultUnit: 'm',
    application: 'Specific energy, hydraulic jumps and channel transitions.',
    example: { problem: 'q = 3 m²/s. Find yc.', steps: ['yc = (9/9.81)^(1/3) = 0.972 m'], answer: '≈ 0.972 m' },
    reference: 'Chow — Open-Channel Hydraulics',
  },
  { id: 'hy-rotation', name: 'Rotating vessel paraboloid', subject: 'HGE', category: 'Fluid Mechanics', topic: 'HY-RE', equation: 'h = \\frac{\\omega^2r^2}{2g}', variables: [v('ω', 'Angular speed', 'rad/s'), v('r', 'Radius', 'm')], resultUnit: 'm', application: 'Relative equilibrium in rotating containers.', templateId: 'hy.rotating-vessel', reference: 'Gillesania' },
  { id: 'hy-jet', name: 'Jet force on a fixed plate', subject: 'HGE', category: 'Fluid Mechanics', topic: 'HY-HD', equation: 'F = \\rho Q(v_1 - v_2) = \\rho Av^2', variables: [v('ρ', 'Density (1000 for water)', 'kg/m³'), v('Q', 'Discharge', 'm³/s'), v('v', 'Jet velocity', 'm/s')], resultUnit: 'N', application: 'Momentum forces on plates, vanes and bends.', templateId: 'hy.jet-force', reference: 'Munson' },
  { id: 'ws-demand', name: 'Water demand', subject: 'HGE', category: 'Hydraulics', topic: 'HY-WS', equation: 'Q_{avg} = Pq,\\quad Q_{max} = kQ_{avg}', variables: [v('P', 'Population', 'persons'), v('q', 'Per-capita demand', 'L/person/day'), v('k', 'Peaking factor', '—')], resultUnit: 'm³/day', application: 'Sizing water supply components.', templateId: 'ws.max-day-demand', reference: 'Steel & McGhee' },
  // Soil mechanics
  { id: 'ge-unit-weights', name: 'Dry and saturated unit weight', subject: 'HGE', category: 'Soil Mechanics', topic: 'GE-SP', equation: '\\gamma_d = \\frac{G_s\\gamma_w}{1+e},\\quad \\gamma_{sat} = \\frac{(G_s+e)\\gamma_w}{1+e}', variables: [v('Gs', 'Specific gravity of solids', '—'), v('e', 'Void ratio', '—')], resultUnit: 'kN/m³', application: 'Phase relationships and stress computations.', templateId: 'ge.unit-weight', reference: 'Das — Principles of Geotechnical Engineering' },
  { id: 'ge-porosity', name: 'Porosity and void ratio', subject: 'HGE', category: 'Soil Mechanics', topic: 'GE-SP', equation: 'n = \\frac{e}{1+e},\\quad e = \\frac{n}{1-n}', variables: [v('e', 'Void ratio', '—'), v('n', 'Porosity', '—')], resultUnit: '—', application: 'Phase relationships.', templateId: 'ge.porosity', reference: 'Das' },
  { id: 'ge-se', name: 'Se = wGs relation', subject: 'HGE', category: 'Soil Mechanics', topic: 'GE-SP', equation: 'Se = wG_s', variables: [v('S', 'Degree of saturation', '—'), v('w', 'Water content', '—')], resultUnit: '—', application: 'Linking water content and saturation.', templateId: 'ge.degree-saturation', reference: 'Das' },
  { id: 'ge-uscs', name: 'USCS plasticity chart — A-line', subject: 'HGE', category: 'Soil Mechanics', topic: 'GE-SC', equation: 'PI_{A} = 0.73(LL - 20)', variables: [v('LL', 'Liquid limit', '%'), v('PI', 'Plasticity index', '%')], resultUnit: '%', application: 'Classifying fine-grained soils (C above, M below; L/H at LL = 50).', templateId: 'ge.uscs-fine', reference: 'ASTM D2487' },
  { id: 'ge-darcy', name: "Darcy's law", subject: 'HGE', category: 'Soil Mechanics', topic: 'GE-FFS', equation: 'Q = kiA,\\quad i = \\frac{\\Delta h}{L}', variables: [v('k', 'Coefficient of permeability', 'm/s'), v('i', 'Hydraulic gradient', '—'), v('A', 'Flow area', 'm²')], resultUnit: 'm³/s', application: 'Seepage under dams and through soils.', templateId: 'ge.darcy-seepage', reference: 'Das' },
  { id: 'ge-constant-head', name: 'Constant-head permeability test', subject: 'HGE', category: 'Soil Mechanics', topic: 'GE-FFS', equation: 'k = \\frac{QL}{Aht}', variables: [v('Q', 'Collected volume', 'cm³'), v('L', 'Specimen length', 'cm'), v('A', 'Area', 'cm²'), v('h', 'Head', 'cm'), v('t', 'Time', 's')], resultUnit: 'cm/s', application: 'Permeability of coarse soils.', templateId: 'ge.constant-head', reference: 'Das' },
  { id: 'ge-effective', name: 'Effective stress', subject: 'HGE', category: 'Soil Mechanics', topic: 'GE-STR', equation: "\\sigma' = \\sigma - u", variables: [v('σ', 'Total stress', 'kPa'), v('u', 'Pore water pressure', 'kPa')], resultUnit: 'kPa', application: 'Strength and settlement analyses.', templateId: 'ge.effective-stress', reference: 'Das' },
  { id: 'ge-terzaghi', name: 'Terzaghi bearing capacity', subject: 'HGE', category: 'Soil Mechanics', topic: 'GE-BC', equation: 'q_{ult} = cN_c + qN_q + \\frac{1}{2}\\gamma BN_\\gamma\\;\\text{(strip)}', variables: [v('c', 'Cohesion', 'kPa'), v('q', 'Overburden γDf', 'kPa'), v('B', 'Footing width', 'm'), v('Nc, Nq, Nγ', 'Bearing capacity factors', '—')], resultUnit: 'kPa', application: 'Shallow foundation design; square: 1.3cNc + qNq + 0.4γBNγ; circular: 1.3cNc + qNq + 0.3γBNγ.', templateId: 'ge.terzaghi-strip', reference: 'Das — Principles of Foundation Engineering' },
  { id: 'ge-consolidation', name: 'Primary consolidation settlement (NC clay)', subject: 'HGE', category: 'Soil Mechanics', topic: 'GE-CS', equation: "S = \\frac{C_cH}{1+e_0}\\log\\frac{\\sigma'_0 + \\Delta\\sigma}{\\sigma'_0}", variables: [v('Cc', 'Compression index', '—'), v('H', 'Layer thickness', 'm'), v('e₀', 'Initial void ratio', '—')], resultUnit: 'm', application: 'Settlement of buildings on clay.', templateId: 'ge.consolidation-nc', reference: 'Das' },
  {
    id: 'ge-time-factor', name: 'Time rate of consolidation', subject: 'HGE', category: 'Soil Mechanics', topic: 'GE-CS',
    equation: 'T_v = \\frac{c_vt}{H_{dr}^2},\\quad T_v \\approx \\frac{\\pi}{4}U^2\\;(U \\le 60\\%)', variables: [v('cv', 'Coefficient of consolidation', 'm²/yr'), v('t', 'Time', 'yr'), v('Hdr', 'Drainage path length', 'm'), v('U', 'Average degree of consolidation', '—')], resultUnit: '—',
    application: 'Predicting settlement versus time.',
    example: { problem: 'A 4-m clay layer drains top and bottom; cv = 2 m²/yr. Time for 50% consolidation?', steps: ['Hdr = 2 m; Tv(50%) = (π/4)(0.5)² = 0.196', 't = TvHdr²/cv = 0.196(4)/2 = 0.39 yr'], answer: '≈ 0.39 year' },
    reference: 'Das',
  },
  { id: 'ge-rankine', name: 'Rankine active earth pressure', subject: 'HGE', category: 'Soil Mechanics', topic: 'GE-LEP', equation: 'K_a = \\frac{1-\\sin\\phi}{1+\\sin\\phi},\\quad P_a = \\frac{1}{2}K_a\\gamma H^2', variables: [v('φ', 'Friction angle', '°'), v('γ', 'Unit weight', 'kN/m³'), v('H', 'Wall height', 'm')], resultUnit: 'kN/m', application: 'Retaining wall design.', templateId: 'ge.rankine-active', reference: 'Das' },
  { id: 'ge-infinite-slope', name: 'Infinite slope (dry, c = 0)', subject: 'HGE', category: 'Soil Mechanics', topic: 'GE-SS', equation: 'FS = \\frac{\\tan\\phi}{\\tan\\beta}', variables: [v('φ', 'Friction angle', '°'), v('β', 'Slope angle', '°')], resultUnit: '—', application: 'Stability of long natural slopes.', templateId: 'ge.infinite-slope-dry', reference: 'Das' },
  { id: 'ge-rc', name: 'Relative compaction', subject: 'HGE', category: 'Soil Mechanics', topic: 'GE-COMP', equation: 'RC = \\frac{\\gamma_{d,field}}{\\gamma_{d,max}} \\times 100\\%', variables: [v('γd,field', 'Field dry unit weight', 'kN/m³'), v('γd,max', 'Laboratory maximum dry unit weight', 'kN/m³')], resultUnit: '%', application: 'Earthwork quality control.', templateId: 'ge.relative-compaction', reference: 'Das' },
  {
    id: 'ge-mohr-coulomb', name: 'Mohr–Coulomb failure criterion', subject: 'HGE', category: 'Soil Mechanics', topic: 'GE-SST',
    equation: "\\tau_f = c' + \\sigma'\\tan\\phi'", variables: [v("c'", 'Effective cohesion', 'kPa'), v("σ'", 'Effective normal stress on failure plane', 'kPa'), v("φ'", 'Effective friction angle', '°')], resultUnit: 'kPa',
    application: 'Shear strength from direct shear and triaxial tests.',
    example: { problem: "c' = 10 kPa, φ' = 30°, σ' = 100 kPa. Find τf.", steps: ['τf = 10 + 100 tan 30° = 10 + 57.7 = 67.7 kPa'], answer: '67.7 kPa' },
    reference: 'Das',
  },
];

export function getFormula(id: string): FormulaEntry | undefined {
  return FORMULAS.find((f) => f.id === id);
}

export function formulaExample(entry: FormulaEntry): { problem: string; steps: string[]; answer: string } | null {
  if (entry.example) return entry.example;
  if (entry.templateId) {
    const t = getTemplate(entry.templateId);
    if (!t) return null;
    const q = instantiateTemplate(t, 1);
    return { problem: q.stem, steps: q.solution.steps, answer: q.solution.finalAnswer };
  }
  return null;
}

export function searchFormulas(query: string, category?: FormulaCategory | null): FormulaEntry[] {
  const q = query.trim().toLowerCase();
  return FORMULAS.filter((f) => {
    if (category && f.category !== category) return false;
    if (!q) return true;
    const hay = [f.name, f.category, f.application, f.equation, ...(f.keywords ?? []), ...f.variables.map((x) => x.meaning)]
      .join(' ')
      .toLowerCase();
    return q.split(/\s+/).every((tok) => hay.includes(tok));
  });
}
