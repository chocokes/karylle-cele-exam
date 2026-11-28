/**
 * PRC Civil Engineer Licensure Examination (CELE) — 2026 revised examination program.
 *
 * OFFICIAL facts encoded here (from the PRC revised examination program, March 2026):
 *   - subjects, exam days, time windows, durations and subject weights
 *   - the coverage topics listed under each subject
 *
 * NOT official (simulator configuration only):
 *   - the number of questions per session (PRC does not publish this in the program; it is configurable)
 *   - topic weighting inside a subject used for question distribution (equal weighting by default)
 */

export const APP_NAME = 'Karylle CELE Exam';
export const AI_QUESTION_LABEL = 'ORIGINAL AI-GENERATED PRACTICE QUESTION';
export const SIMULATOR_DISCLAIMER =
  'Simulator estimate only — not an official PRC rating. Scores and readiness values are computed by this app for study purposes.';
export const OFFICIAL_REFERENCE_URL =
  'https://www.prc.gov.ph/sites/default/files/RevisedExamProgramMarch2026CivilEngg.pdf';

export type SubjectCode = 'SAD' | 'AMSTC' | 'HGE';
export const SUBJECT_CODES: SubjectCode[] = ['SAD', 'AMSTC', 'HGE'];

export interface TopicDef {
  code: string;
  name: string;
  /** Short, plain description used in prompts and the UI. */
  scope: string;
}

export interface SubjectDef {
  code: SubjectCode;
  name: string;
  shortName: string;
  day: 1 | 2;
  dayLabel: string;
  startTime: string; // 24h "HH:MM", Philippine time
  endTime: string;
  timeWindowLabel: string;
  durationMinutes: number;
  /** Official subject weight in percent. */
  weightPercent: number;
  color: string;
  topics: TopicDef[];
}

export const SUBJECTS: SubjectDef[] = [
  {
    code: 'SAD',
    name: 'Principles of Structural Analysis and Design',
    shortName: 'Structural Analysis & Design',
    day: 1,
    dayLabel: 'Day 1',
    startTime: '08:00',
    endTime: '14:00',
    timeWindowLabel: '8:00 AM – 2:00 PM',
    durationMinutes: 360,
    weightPercent: 35,
    color: '#00B8D9',
    topics: [
      { code: 'SAD-EM', name: 'Engineering Mechanics', scope: 'Statics and dynamics of particles and rigid bodies, equilibrium, friction, trusses, centroids, moments of inertia, kinematics and kinetics.' },
      { code: 'SAD-SOM', name: 'Strength of Materials', scope: 'Stress and strain, axial deformation, torsion, flexural and shear stresses, thin-walled vessels, deflection, columns, combined stresses.' },
      { code: 'SAD-TOS', name: 'Theory of Structures', scope: 'Determinate and indeterminate structures, shear and moment diagrams, influence lines, deflection methods, moment distribution, slope-deflection.' },
      { code: 'SAD-RCBC', name: 'Reinforced Concrete Beams and Columns', scope: 'Strength design of RC beams (singly/doubly reinforced, T-beams), shear, columns, development length, serviceability.' },
      { code: 'SAD-PSC', name: 'Prestressed Concrete Beams', scope: 'Prestressing concepts, stresses at transfer and service, losses, eccentric tendons, load balancing.' },
      { code: 'SAD-STL', name: 'Steel Beams, Columns and Connections', scope: 'Tension members, compression members, flexural members, bolted and welded connections (LRFD/ASD).' },
      { code: 'SAD-FTG', name: 'Footings', scope: 'Isolated and combined footings, soil pressure, one-way and two-way shear, flexure in footings.' },
      { code: 'SAD-CMT', name: 'Construction Materials Testing', scope: 'Tests for concrete, aggregates, steel, and soils; specimen requirements; acceptance criteria.' },
      { code: 'SAD-CODE', name: 'Application of Governing Codes of Practice', scope: 'Application of the governing structural code (NSCP) — loads, load combinations, strength reduction factors and design provisions.' },
    ],
  },
  {
    code: 'AMSTC',
    name: 'Applied Mathematics, Surveying, Principles of Transportation and Highway Engineering, Construction Management and Methods',
    shortName: 'Math, Surveying, Transpo & Construction',
    day: 2,
    dayLabel: 'Day 2 (Morning)',
    startTime: '08:00',
    endTime: '13:00',
    timeWindowLabel: '8:00 AM – 1:00 PM',
    durationMinutes: 300,
    weightPercent: 35,
    color: '#5B8DEF',
    topics: [
      { code: 'AM-CALC', name: 'Calculus', scope: 'Limits, derivatives, maxima/minima, related rates, integration, areas and volumes.' },
      { code: 'AM-DE', name: 'Differential Equations', scope: 'First-order and higher-order ODEs, growth and decay, mixing, Newton cooling, linear equations.' },
      { code: 'AM-EDA', name: 'Engineering Data Analysis', scope: 'Descriptive statistics, probability, distributions, sampling, regression and correlation.' },
      { code: 'AM-NM', name: 'Numerical Methods', scope: 'Root finding, interpolation, numerical integration and differentiation, error analysis.' },
      { code: 'AM-PHY', name: 'Physics for Engineers', scope: 'Kinematics, dynamics, work-energy, momentum, fluids, heat, waves and electricity fundamentals.' },
      { code: 'AM-ECON', name: 'Economics', scope: 'Engineering economy: interest, annuities, depreciation, present worth, rate of return, break-even.' },
      { code: 'SUR-CSL', name: 'Construction Surveying and Layout', scope: 'Distance and taping corrections, leveling, traverse, curves (simple, compound, vertical), layout, earthworks.' },
      { code: 'CM-MAT', name: 'Materials for Construction', scope: 'Properties and uses of cement, aggregates, concrete, steel, timber, masonry and asphalt.' },
      { code: 'TR-HWY', name: 'Highway Engineering', scope: 'Geometric design, sight distance, superelevation, pavement design and materials.' },
      { code: 'CM-OSH', name: 'Construction Occupational Safety and Health', scope: 'Philippine OSH law and construction safety practice, hazards, PPE, safety programs.' },
      { code: 'TR-TE', name: 'Transportation Engineering', scope: 'Traffic flow, capacity, level of service, traffic studies, intersections and planning.' },
      { code: 'CM-QS', name: 'Quantity Surveying', scope: 'Quantity take-off and estimates for concrete, formworks, reinforcement, masonry and earthworks.' },
      { code: 'CM-CMPM', name: 'Construction Management Principles and Methods', scope: 'Planning and scheduling (CPM/PERT), earned value, contracts, productivity and equipment.' },
    ],
  },
  {
    code: 'HGE',
    name: 'Hydraulics and Principles of Geotechnical Engineering',
    shortName: 'Hydraulics & Geotechnical',
    day: 2,
    dayLabel: 'Day 2 (Afternoon)',
    startTime: '14:00',
    endTime: '18:00',
    timeWindowLabel: '2:00 PM – 6:00 PM',
    durationMinutes: 240,
    weightPercent: 30,
    color: '#22C55E',
    topics: [
      { code: 'HY-FP', name: 'Fluid Properties', scope: 'Density, specific weight, specific gravity, viscosity, surface tension, capillarity, compressibility.' },
      { code: 'HY-HS', name: 'Hydrostatics', scope: 'Pressure variation, manometers, forces on plane and curved surfaces, center of pressure.' },
      { code: 'HY-FF', name: 'Fluid Flow', scope: 'Continuity, energy equation, head losses, pipes in series/parallel, orifices, weirs and open channels.' },
      { code: 'HY-BF', name: 'Buoyancy and Flotation', scope: 'Archimedes principle, stability of floating bodies, metacentric height.' },
      { code: 'HY-RE', name: 'Relative Equilibrium of Liquids', scope: 'Liquids in linear acceleration and rotating vessels.' },
      { code: 'HY-HD', name: 'Hydrodynamics', scope: 'Momentum principle, forces on bends and vanes, jets, impulse-momentum.' },
      { code: 'HY-WS', name: 'Water Supply', scope: 'Demand estimation, distribution, reservoirs, pumps and water quality basics.' },
      { code: 'GE-SP', name: 'Soil Properties', scope: 'Phase relationships, unit weights, void ratio, porosity, water content, degree of saturation, Atterberg limits.' },
      { code: 'GE-SC', name: 'Soil Classification', scope: 'USCS and AASHTO classification systems, grain-size distribution, plasticity chart.' },
      { code: 'GE-FFS', name: 'Fluid Flow through Soil Mass', scope: "Darcy's law, permeability tests, flow nets, seepage, quick condition." },
      { code: 'GE-STR', name: 'Stresses in Soil Mass', scope: 'Total, neutral and effective stress, stress distribution under loads.' },
      { code: 'GE-SST', name: 'Soil Strength and Tests', scope: 'Mohr-Coulomb failure criterion, direct shear, triaxial and unconfined compression tests.' },
      { code: 'GE-BC', name: 'Bearing Capacity', scope: "Terzaghi and general bearing capacity equations, factor of safety, effect of water table." },
      { code: 'GE-COMP', name: 'Compaction', scope: 'Proctor tests, relative compaction, field density tests.' },
      { code: 'GE-CS', name: 'Consolidation and Settlement', scope: 'Primary consolidation, compression index, time rate of consolidation, immediate settlement.' },
      { code: 'GE-LEP', name: 'Lateral Earth Pressures', scope: 'At-rest, Rankine and Coulomb active/passive pressures, retaining walls.' },
      { code: 'GE-SS', name: 'Slope Stability', scope: 'Infinite and finite slopes, factor of safety, method of slices basics.' },
    ],
  },
];

export const SUBJECT_MAP: Record<SubjectCode, SubjectDef> = Object.fromEntries(
  SUBJECTS.map((s) => [s.code, s]),
) as Record<SubjectCode, SubjectDef>;

export const ALL_TOPICS: (TopicDef & { subject: SubjectCode })[] = SUBJECTS.flatMap((s) =>
  s.topics.map((t) => ({ ...t, subject: s.code })),
);

export function getSubject(code: SubjectCode): SubjectDef {
  return SUBJECT_MAP[code];
}

export function getTopic(code: string): (TopicDef & { subject: SubjectCode }) | undefined {
  return ALL_TOPICS.find((t) => t.code === code);
}

export function topicName(code: string): string {
  return getTopic(code)?.name ?? code;
}

export const DIFFICULTIES = ['beginner', 'intermediate', 'advanced', 'board'] as const;
export type Difficulty = (typeof DIFFICULTIES)[number];
export const DIFFICULTY_LABELS: Record<Difficulty, string> = {
  beginner: 'Beginner',
  intermediate: 'Intermediate',
  advanced: 'Advanced',
  board: 'Board Examination Level',
};

export const QUESTION_TYPES = [
  'conceptual',
  'computational',
  'formula',
  'situational',
  'application',
  'code',
] as const;
export type QuestionType = (typeof QUESTION_TYPES)[number];
export const QUESTION_TYPE_LABELS: Record<QuestionType, string> = {
  conceptual: 'Conceptual',
  computational: 'Computational',
  formula: 'Formula-based',
  situational: 'Situational',
  application: 'Engineering application',
  code: 'Code-related',
};

export const MISTAKE_CATEGORIES = [
  'conceptual',
  'wrong_formula',
  'arithmetic',
  'unit_conversion',
  'assumption',
  'misinterpretation',
] as const;
export type MistakeCategory = (typeof MISTAKE_CATEGORIES)[number];
export const MISTAKE_LABELS: Record<MistakeCategory, string> = {
  conceptual: 'Conceptual misunderstanding',
  wrong_formula: 'Wrong formula',
  arithmetic: 'Arithmetic error',
  unit_conversion: 'Unit conversion error',
  assumption: 'Incorrect assumption',
  misinterpretation: 'Misinterpretation of the question',
};

/** Simulator presets — NOT official PRC item counts. */
export const SIMULATOR_PRESETS = [
  { id: 'quick', label: 'Quick drill', questionsPerSession: 10, note: 'Simulator configuration' },
  { id: 'standard', label: 'Standard mock', questionsPerSession: 40, note: 'Simulator configuration' },
  { id: 'extended', label: 'Extended mock', questionsPerSession: 75, note: 'Simulator configuration' },
  { id: 'marathon', label: 'Marathon mock', questionsPerSession: 100, note: 'Simulator configuration' },
] as const;

export const MIN_QUESTIONS_PER_SESSION = 5;
export const MAX_QUESTIONS_PER_SESSION = 200;

/**
 * Reference passing rule for civil engineers (R.A. 544 as amended): a general weighted average of at least 70%
 * with no subject rating below 50%. Shown as a reference — always confirm with the latest PRC/Board resolution.
 */
export const REFERENCE_PASSING_RULE = {
  generalAverage: 70,
  minimumSubject: 50,
  note: 'Reference only (R.A. 544, as amended). Confirm with the latest PRC Board of Civil Engineering resolution.',
};
