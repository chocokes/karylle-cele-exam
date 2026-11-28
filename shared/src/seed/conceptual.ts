import { AI_QUESTION_LABEL, type Difficulty, type MistakeCategory, type QuestionType, type SubjectCode } from '../blueprint';
import { deterministicUuid, questionContentHash } from '../ids';
import { CHOICE_LABELS, type Question, type Source } from '../schemas';
import { SEED_TIMESTAMP, SRC } from '../templates/engine';

interface ConceptualDef {
  key: string;
  subject: SubjectCode;
  topic: string;
  subtopic: string;
  difficulty: Difficulty;
  type: QuestionType;
  stem: string;
  correct: string;
  wrong: { text: string; mistake: MistakeCategory; rationale: string }[];
  explanation: string;
  steps: string[];
  commonMistakes: string[];
  learningObjective: string;
  time: number;
  sources: Source[];
  formula?: string;
}

const RA11058: Source = { title: 'Republic Act No. 11058 (2018) and DOLE Department Order No. 198-18 (IRR)', detail: 'Occupational Safety and Health Standards law' };
const DO13: Source = { title: 'DOLE Department Order No. 13, s. 1998', detail: 'Guidelines governing OSH in the construction industry' };
const OSHA_HOC: Source = { title: 'Hierarchy of controls (NIOSH / ISO 45001 practice)', detail: 'General OSH risk-control principle' };
const ASTM_C150: Source = { title: 'ASTM C150 — Standard Specification for Portland Cement', detail: 'Cement Types I–V' };
const ASTM_C143: Source = { title: 'ASTM C143 — Slump of Hydraulic-Cement Concrete', detail: 'Slump test' };

const DEFS: ConceptualDef[] = [
  // ---------------------------------------------------------------- SAD
  {
    key: 'sad.ecu', subject: 'SAD', topic: 'SAD-CODE', subtopic: 'Strength design assumptions', difficulty: 'beginner', type: 'code',
    stem: 'In the strength design of reinforced concrete (NSCP/ACI 318 basis), what maximum usable compressive strain is assumed at the extreme concrete compression fiber?',
    correct: '0.003',
    wrong: [
      { text: '0.002', mistake: 'conceptual', rationale: '0.002 is roughly the strain at peak stress of the concrete stress–strain curve, not the usable limit.' },
      { text: '0.005', mistake: 'misinterpretation', rationale: '0.005 is the net tensile steel strain limit for tension-controlled sections.' },
      { text: '0.0035', mistake: 'assumption', rationale: '0.0035 is the value used by some other codes (e.g., Eurocode 2), not NSCP/ACI.' },
    ],
    explanation: 'NSCP (adopting ACI 318) assumes the maximum usable strain at the extreme concrete compression fiber is 0.003. This, with Es = 200 GPa, gives the 600 MPa constant in balanced-condition formulas.',
    steps: ['Recall the design assumptions of the strength (USD) method.', 'Concrete crushing strain limit: ε_cu = 0.003.'],
    commonMistakes: ['Confusing ε_cu with the tension-controlled limit 0.005.'],
    learningObjective: 'Recall the strain assumptions of strength design.', time: 30, sources: [SRC.nscp, SRC.aci],
  },
  {
    key: 'sad.phi-tension', subject: 'SAD', topic: 'SAD-CODE', subtopic: 'Strength reduction factors', difficulty: 'intermediate', type: 'code',
    stem: 'Under NSCP 2015 (based on ACI 318-14), what strength reduction factor φ applies to the flexural strength of a tension-controlled reinforced concrete section?',
    correct: '0.90',
    wrong: [
      { text: '0.65', mistake: 'misinterpretation', rationale: '0.65 is for compression-controlled sections with ordinary ties.' },
      { text: '0.75', mistake: 'misinterpretation', rationale: '0.75 is the factor for shear and torsion.' },
      { text: '0.85', mistake: 'assumption', rationale: '0.85 was the shear factor in older ACI editions — not the current flexure factor.' },
    ],
    explanation: 'Tension-controlled sections (net tensile strain ε_t ≥ 0.005) have ductile behavior and use φ = 0.90. Between ε_ty and 0.005 the factor transitions to the compression-controlled value.',
    steps: ['Determine whether the section is tension-controlled (ε_t ≥ 0.005).', 'For tension-controlled flexure: φ = 0.90.'],
    commonMistakes: ['Using the shear factor 0.75 for flexure.'],
    learningObjective: 'Select φ according to the strain condition of the section.', time: 30, sources: [SRC.nscp, SRC.aci],
  },
  {
    key: 'sad.indeterminate', subject: 'SAD', topic: 'SAD-TOS', subtopic: 'Determinacy and stability', difficulty: 'beginner', type: 'conceptual',
    stem: 'A stable planar beam has five independent support reaction components. How is the beam classified?',
    correct: 'Statically indeterminate to the second degree',
    wrong: [
      { text: 'Statically determinate', mistake: 'conceptual', rationale: 'A planar body has only three independent equilibrium equations; five unknowns exceed that.' },
      { text: 'Statically indeterminate to the fifth degree', mistake: 'arithmetic', rationale: 'The degree is the number of unknowns minus the equations available (5 − 3).' },
      { text: 'Geometrically unstable', mistake: 'misinterpretation', rationale: 'The beam is stated to be stable; extra reactions make it indeterminate, not unstable.' },
    ],
    explanation: 'For a planar rigid body, three equations of equilibrium are available (ΣFx, ΣFy, ΣM). With r = 5 reactions, the degree of indeterminacy is r − 3 = 2.',
    steps: ['Equilibrium equations for a planar body: 3.', 'Degree of indeterminacy = r − 3 = 5 − 3 = 2.'],
    commonMistakes: ['Counting the reactions as the degree of indeterminacy.'],
    learningObjective: 'Classify beams by static determinacy.', time: 40, sources: [SRC.structures],
  },
  {
    key: 'sad.poisson', subject: 'SAD', topic: 'SAD-SOM', subtopic: 'Elastic constants', difficulty: 'beginner', type: 'conceptual',
    stem: "Which expression correctly defines Poisson's ratio for a bar under uniaxial axial load?",
    correct: 'The negative of the ratio of lateral strain to axial strain',
    wrong: [
      { text: 'The ratio of axial stress to axial strain', mistake: 'misinterpretation', rationale: 'That ratio is the modulus of elasticity E.' },
      { text: 'The ratio of shear stress to shear strain', mistake: 'misinterpretation', rationale: 'That ratio is the shear modulus G.' },
      { text: 'The ratio of axial strain to lateral strain', mistake: 'conceptual', rationale: 'The ratio is inverted; Poisson’s ratio is lateral over axial.' },
    ],
    explanation: "Poisson's ratio ν = −ε_lateral/ε_axial. For most metals ν ≈ 0.25–0.33; isotropic materials obey G = E/[2(1 + ν)].",
    steps: ['Axial load causes axial strain and an opposite-sign lateral strain.', 'ν = −ε_lat/ε_axial.'],
    commonMistakes: ['Inverting the ratio.'],
    learningObjective: "Define Poisson's ratio and relate it to E and G.", time: 30, sources: [SRC.som],
    formula: '\\nu = -\\frac{\\varepsilon_{lat}}{\\varepsilon_{axial}}',
  },
  {
    key: 'sad.slump', subject: 'SAD', topic: 'SAD-CMT', subtopic: 'Fresh concrete tests', difficulty: 'beginner', type: 'conceptual',
    stem: 'The slump test on freshly mixed concrete is primarily used to measure which property?',
    correct: 'Consistency (workability) of the fresh concrete',
    wrong: [
      { text: 'Compressive strength of the hardened concrete', mistake: 'misinterpretation', rationale: 'Strength is measured on hardened cylinders, not by slump.' },
      { text: 'Air content of the fresh concrete', mistake: 'misinterpretation', rationale: 'Air content uses the pressure, volumetric or gravimetric methods.' },
      { text: 'Initial setting time of the cement paste', mistake: 'conceptual', rationale: 'Setting time is measured with Vicat or penetration-resistance tests.' },
    ],
    explanation: 'The slump cone test measures the vertical subsidence of a concrete specimen as an index of consistency and batch-to-batch uniformity.',
    steps: ['Identify what the slump cone measures: subsidence of fresh concrete.', 'This indicates consistency/workability.'],
    commonMistakes: ['Assuming slump indicates strength.'],
    learningObjective: 'Identify the purpose of common concrete tests.', time: 25, sources: [ASTM_C143],
  },
  {
    key: 'sad.prestress-purpose', subject: 'SAD', topic: 'SAD-PSC', subtopic: 'Prestressing concepts', difficulty: 'beginner', type: 'conceptual',
    stem: 'What is the basic purpose of prestressing a concrete beam?',
    correct: 'To introduce compressive stresses that counteract the tensile stresses produced by service loads',
    wrong: [
      { text: 'To increase the modulus of elasticity of the concrete', mistake: 'conceptual', rationale: 'Prestressing does not change the material modulus.' },
      { text: 'To eliminate the need for shear reinforcement in all cases', mistake: 'assumption', rationale: 'Prestress helps shear capacity but does not eliminate shear design.' },
      { text: 'To reduce the self-weight of the member', mistake: 'misinterpretation', rationale: 'Prestress may allow slimmer sections, but the purpose is to control tensile stress.' },
    ],
    explanation: 'Concrete is weak in tension. A tendon tensioned and anchored to the concrete precompresses the zones that would otherwise crack under service loads; an eccentric tendon also creates a counter-moment.',
    steps: ['Concrete cracks at low tensile stress.', 'Prestress adds P/A ± Pe·c/I to offset load stresses.'],
    commonMistakes: ['Confusing prestressing with increasing material strength.'],
    learningObjective: 'Explain why concrete is prestressed.', time: 30, sources: [{ title: 'Design of Prestressed Concrete (e.g., Nilson; Naaman)', detail: 'Basic concepts' }],
    formula: 'f = -\\frac{P}{A} \\pm \\frac{Pec}{I} \\mp \\frac{Mc}{I}',
  },
  {
    key: 'sad.block-shear', subject: 'SAD', topic: 'SAD-STL', subtopic: 'Connections — block shear', difficulty: 'intermediate', type: 'conceptual',
    stem: 'Block shear rupture in a bolted tension connection involves which combination of failure surfaces?',
    correct: 'Tension rupture on one plane combined with shear yielding or rupture on a perpendicular plane',
    wrong: [
      { text: 'Bearing failure of the bolts only', mistake: 'misinterpretation', rationale: 'Bearing is a separate limit state at the bolt holes.' },
      { text: 'Yielding of the gross section along the full member length', mistake: 'misinterpretation', rationale: 'That is the gross-section yielding limit state.' },
      { text: 'Shear rupture of the bolt shanks', mistake: 'conceptual', rationale: 'Bolt shear is a fastener limit state; block shear tears out a block of the connected element.' },
    ],
    explanation: 'In block shear, a block of the connected element tears out: one surface fails in tension and the perpendicular surface(s) fail in shear. Design checks combine both contributions.',
    steps: ['Identify the tearing block around the bolt group.', 'Tension plane + shear plane(s) act together.'],
    commonMistakes: ['Confusing block shear with bolt shear.'],
    learningObjective: 'Recognize the block shear limit state.', time: 35, sources: [SRC.aisc, SRC.nscp],
  },
  {
    key: 'sad.punching', subject: 'SAD', topic: 'SAD-FTG', subtopic: 'Two-way (punching) shear', difficulty: 'intermediate', type: 'code',
    stem: 'For two-way (punching) shear in an isolated footing designed by NSCP/ACI, where is the critical section located?',
    correct: 'At a distance d/2 from the face of the column',
    wrong: [
      { text: 'At a distance d from the face of the column', mistake: 'misinterpretation', rationale: 'Distance d is the critical section for one-way (beam) shear.' },
      { text: 'At the face of the column', mistake: 'assumption', rationale: 'The face of the column is the critical section for flexure, not punching shear.' },
      { text: 'At the edge of the footing', mistake: 'conceptual', rationale: 'Shear is checked near the column where it is largest.' },
    ],
    explanation: 'Punching shear is checked on a perimeter b₀ located d/2 from the column faces; one-way shear is checked at d from the face; flexure at the face of the column.',
    steps: ['Two-way shear perimeter: d/2 from the column faces.', 'One-way shear: at d; flexure: at the column face.'],
    commonMistakes: ['Mixing one-way and two-way critical sections.'],
    learningObjective: 'Locate critical sections in footing design.', time: 30, sources: [SRC.nscp, SRC.aci],
  },
  {
    key: 'sad.two-force', subject: 'SAD', topic: 'SAD-EM', subtopic: 'Two-force members', difficulty: 'beginner', type: 'conceptual',
    stem: 'A straight member connected by pins at its two ends and loaded only at those pins is a two-force member. Which statement about the forces is correct?',
    correct: 'The two forces are equal, opposite and collinear along the line joining the pins',
    wrong: [
      { text: 'The forces can act in any direction as long as they are equal', mistake: 'conceptual', rationale: 'Moment equilibrium forces them to be collinear with the line of the pins.' },
      { text: 'The member carries bending moment as well as axial force', mistake: 'misinterpretation', rationale: 'With loads only at the pins, there is no transverse load to cause bending.' },
      { text: 'The forces must be perpendicular to the member', mistake: 'assumption', rationale: 'They act along the member axis (tension or compression).' },
    ],
    explanation: 'For equilibrium, ΣF = 0 requires the forces to be equal and opposite; ΣM = 0 requires them to share the same line of action — the line joining the pins.',
    steps: ['Apply ΣF = 0 → equal and opposite.', 'Apply ΣM = 0 → collinear.'],
    commonMistakes: ['Assuming truss members carry bending.'],
    learningObjective: 'Use two-force member behavior in truss and frame analysis.', time: 30, sources: [SRC.mechanics],
  },
  {
    key: 'sad.28day', subject: 'SAD', topic: 'SAD-CMT', subtopic: 'Concrete strength testing', difficulty: 'beginner', type: 'conceptual',
    stem: "The specified compressive strength f'c of concrete used in design is normally based on tests of standard cylinders at what age (unless otherwise specified)?",
    correct: '28 days',
    wrong: [
      { text: '7 days', mistake: 'misinterpretation', rationale: '7-day tests are early indicators, not the basis of f′c.' },
      { text: '14 days', mistake: 'misinterpretation', rationale: '14 days is not the standard acceptance age.' },
      { text: '56 days', mistake: 'assumption', rationale: 'Later ages may be specified for some mixes, but the default is 28 days.' },
    ],
    explanation: "Unless the project specifies another age, f'c is based on 28-day tests of standard cylinders cured under standard conditions.",
    steps: ['Recall the standard test age for f′c: 28 days.'],
    commonMistakes: ['Using 7-day results as f′c.'],
    learningObjective: 'Recall the standard age for f′c.', time: 20, sources: [SRC.aci, SRC.astm],
  },
  // ---------------------------------------------------------------- AMSTC
  {
    key: 'osh.ra11058', subject: 'AMSTC', topic: 'CM-OSH', subtopic: 'Philippine OSH legislation', difficulty: 'beginner', type: 'code',
    stem: 'Which Philippine law, enacted in 2018, strengthens compliance with Occupational Safety and Health standards and provides penalties for violations?',
    correct: 'Republic Act No. 11058',
    wrong: [
      { text: 'Republic Act No. 9184', mistake: 'misinterpretation', rationale: 'R.A. 9184 is the Government Procurement Reform Act.' },
      { text: 'Republic Act No. 4566', mistake: 'misinterpretation', rationale: "R.A. 4566 is the Contractors' License Law." },
      { text: 'Presidential Decree No. 1096', mistake: 'misinterpretation', rationale: 'P.D. 1096 is the National Building Code of the Philippines.' },
    ],
    explanation: 'R.A. 11058 (2018), implemented by DOLE D.O. 198-18, requires employers to comply with OSH standards, provides workers’ rights to know and to refuse unsafe work, and sets administrative fines.',
    steps: ['Identify the 2018 OSH law: R.A. 11058.'],
    commonMistakes: ['Confusing construction-related laws (procurement, licensing, building code).'],
    learningObjective: 'Identify the OSH law governing construction workplaces.', time: 25, sources: [RA11058],
  },
  {
    key: 'osh.hierarchy', subject: 'AMSTC', topic: 'CM-OSH', subtopic: 'Hazard control', difficulty: 'beginner', type: 'conceptual',
    stem: 'In the hierarchy of hazard controls, which measure is considered the MOST effective?',
    correct: 'Elimination of the hazard',
    wrong: [
      { text: 'Personal protective equipment (PPE)', mistake: 'conceptual', rationale: 'PPE is the least effective control — it is the last line of defense.' },
      { text: 'Administrative controls such as signage and training', mistake: 'conceptual', rationale: 'Administrative controls rely on behavior and rank below engineering controls.' },
      { text: 'Engineering controls such as guardrails', mistake: 'conceptual', rationale: 'Engineering controls rank below elimination and substitution.' },
    ],
    explanation: 'The hierarchy, from most to least effective: elimination, substitution, engineering controls, administrative controls, PPE.',
    steps: ['Recall the order: elimination → substitution → engineering → administrative → PPE.'],
    commonMistakes: ['Relying on PPE as the primary control.'],
    learningObjective: 'Rank hazard controls by effectiveness.', time: 20, sources: [OSHA_HOC, DO13],
  },
  {
    key: 'cm.critical-path', subject: 'AMSTC', topic: 'CM-CMPM', subtopic: 'CPM fundamentals', difficulty: 'beginner', type: 'conceptual',
    stem: 'In a CPM network, the critical path is best described as:',
    correct: 'The longest path through the network, whose activities have zero total float',
    wrong: [
      { text: 'The path containing the most activities', mistake: 'misinterpretation', rationale: 'Criticality depends on duration, not the number of activities.' },
      { text: 'The shortest path from start to finish', mistake: 'conceptual', rationale: 'The project cannot finish before its longest path.' },
      { text: 'The path with the most expensive activities', mistake: 'misinterpretation', rationale: 'Cost does not determine the critical path.' },
    ],
    explanation: 'The critical path determines the minimum project duration; any delay to a critical activity delays the project because its total float is zero.',
    steps: ['Compute path durations.', 'The longest has zero float and is critical.'],
    commonMistakes: ['Choosing the shortest path.'],
    learningObjective: 'Define the critical path.', time: 25, sources: [SRC.cm],
  },
  {
    key: 'cm.total-float', subject: 'AMSTC', topic: 'CM-CMPM', subtopic: 'Float computations', difficulty: 'intermediate', type: 'formula',
    stem: 'Which expression gives the total float (TF) of an activity in CPM?',
    correct: 'TF = LS − ES (equivalently LF − EF)',
    wrong: [
      { text: 'TF = EF − ES', mistake: 'misinterpretation', rationale: 'EF − ES is the activity duration.' },
      { text: 'TF = ES of successor − EF of activity', mistake: 'misinterpretation', rationale: 'That is free float (for the earliest successor).' },
      { text: 'TF = LF − ES', mistake: 'wrong_formula', rationale: 'LF − ES equals duration plus total float.' },
    ],
    explanation: 'Total float is how long an activity can be delayed without delaying the project: latest start minus earliest start (or latest finish minus earliest finish).',
    steps: ['Forward pass gives ES/EF; backward pass gives LS/LF.', 'TF = LS − ES = LF − EF.'],
    commonMistakes: ['Confusing total float with free float.'],
    learningObjective: 'Compute total float from forward/backward pass values.', time: 30, sources: [SRC.cm],
    formula: 'TF = LS - ES = LF - EF',
  },
  {
    key: 'mat.type3', subject: 'AMSTC', topic: 'CM-MAT', subtopic: 'Types of portland cement', difficulty: 'beginner', type: 'conceptual',
    stem: 'Which ASTM C150 portland cement type is intended for high early strength?',
    correct: 'Type III',
    wrong: [
      { text: 'Type I', mistake: 'misinterpretation', rationale: 'Type I is normal (general-purpose) cement.' },
      { text: 'Type IV', mistake: 'misinterpretation', rationale: 'Type IV is low heat of hydration cement for mass concrete.' },
      { text: 'Type V', mistake: 'misinterpretation', rationale: 'Type V is high sulfate-resistant cement.' },
    ],
    explanation: 'ASTM C150: Type I normal, Type II moderate sulfate resistance, Type III high early strength, Type IV low heat of hydration, Type V high sulfate resistance.',
    steps: ['Recall the C150 cement types and their uses.'],
    commonMistakes: ['Mixing up Types III and IV.'],
    learningObjective: 'Select the appropriate cement type.', time: 20, sources: [ASTM_C150],
  },
  {
    key: 'hwy.superelevation', subject: 'AMSTC', topic: 'TR-HWY', subtopic: 'Horizontal alignment', difficulty: 'beginner', type: 'conceptual',
    stem: 'What is the main purpose of superelevation on a horizontal highway curve?',
    correct: 'To counteract the centrifugal effect on vehicles traveling around the curve',
    wrong: [
      { text: 'To improve surface drainage on tangent sections', mistake: 'misinterpretation', rationale: 'Normal crown handles drainage on tangents.' },
      { text: 'To increase the sight distance on the curve', mistake: 'misinterpretation', rationale: 'Sight distance depends on lateral clearance, not cross slope.' },
      { text: 'To reduce the length of the curve', mistake: 'conceptual', rationale: 'Superelevation does not change curve geometry length.' },
    ],
    explanation: 'Banking the roadway lets a component of vehicle weight, together with side friction, provide the centripetal force: e + f = V²/(127R) with V in km/h and R in m.',
    steps: ['Centripetal requirement on a curve: V²/(gR).', 'Superelevation e plus side friction f supply it.'],
    commonMistakes: ['Associating superelevation with drainage only.'],
    learningObjective: 'Explain superelevation.', time: 25, sources: [SRC.highway],
    formula: 'e + f = \\frac{V^2}{127R}',
  },
  {
    key: 'sur.balanced-sights', subject: 'AMSTC', topic: 'SUR-CSL', subtopic: 'Differential leveling errors', difficulty: 'intermediate', type: 'conceptual',
    stem: 'In differential leveling, keeping backsight and foresight distances equal at each setup primarily eliminates which error?',
    correct: 'Collimation error of the instrument and the effect of earth curvature and refraction',
    wrong: [
      { text: 'Errors due to an unplumbed leveling rod', mistake: 'misinterpretation', rationale: 'Rod plumbness is handled by waving the rod or using a rod level.' },
      { text: 'Settlement of the instrument tripod', mistake: 'misinterpretation', rationale: 'Settlement is minimized by firm setups and quick readings.' },
      { text: 'Reading errors on the rod graduations', mistake: 'conceptual', rationale: 'Random reading errors are not removed by balancing sights.' },
    ],
    explanation: 'A tilted line of sight and curvature/refraction introduce errors proportional to sight distance; equal BS and FS distances make these errors cancel in the elevation difference.',
    steps: ['Error ∝ sight length.', 'Equal BS and FS lengths → errors cancel in BS − FS.'],
    commonMistakes: ['Thinking balanced sights remove all errors.'],
    learningObjective: 'Recognize systematic errors in leveling.', time: 30, sources: [SRC.surveying],
  },
  {
    key: 'eda.correlation', subject: 'AMSTC', topic: 'AM-EDA', subtopic: 'Correlation', difficulty: 'beginner', type: 'conceptual',
    stem: 'A regression of pavement roughness against traffic loading gives a correlation coefficient r = −0.95. Which interpretation is correct?',
    correct: 'There is a strong negative linear relationship between the variables',
    wrong: [
      { text: 'There is a weak negative linear relationship', mistake: 'misinterpretation', rationale: '|r| close to 1 indicates a strong relationship.' },
      { text: '95% of the variation in one variable is caused by the other', mistake: 'conceptual', rationale: 'r² (≈ 0.90) is the explained variation, and correlation does not prove causation.' },
      { text: 'There is no relationship because r is negative', mistake: 'conceptual', rationale: 'A negative r indicates an inverse relationship, not its absence.' },
    ],
    explanation: 'The sign of r gives the direction of a linear relationship and its magnitude gives the strength; r² is the coefficient of determination.',
    steps: ['|r| = 0.95 → strong.', 'Sign negative → inverse.'],
    commonMistakes: ['Confusing r with r².'],
    learningObjective: 'Interpret correlation coefficients.', time: 25, sources: [SRC.stats],
  },
  {
    key: 'te.los-a', subject: 'AMSTC', topic: 'TR-TE', subtopic: 'Level of service', difficulty: 'beginner', type: 'conceptual',
    stem: 'In highway capacity analysis, Level of Service (LOS) A represents which operating condition?',
    correct: 'Free-flow operation with high freedom to maneuver',
    wrong: [
      { text: 'Flow at capacity', mistake: 'misinterpretation', rationale: 'Capacity corresponds to the boundary of LOS E.' },
      { text: 'Forced or breakdown flow', mistake: 'misinterpretation', rationale: 'That is LOS F.' },
      { text: 'Stable flow with noticeable restrictions on speed', mistake: 'misinterpretation', rationale: 'That describes intermediate levels (C/D).' },
    ],
    explanation: 'LOS ranges from A (best, free flow) to F (breakdown). LOS E is near capacity.',
    steps: ['Recall LOS A–F definitions.'],
    commonMistakes: ['Equating LOS A with maximum flow.'],
    learningObjective: 'Interpret levels of service.', time: 20, sources: [SRC.traffic],
  },
  {
    key: 'qs.formwork-unit', subject: 'AMSTC', topic: 'CM-QS', subtopic: 'Formwork take-off', difficulty: 'beginner', type: 'application',
    stem: 'In quantity surveying, formwork for concrete elements is normally measured in which unit?',
    correct: 'Square meters of contact area between formwork and concrete',
    wrong: [
      { text: 'Cubic meters of concrete placed', mistake: 'misinterpretation', rationale: 'Concrete volume is measured in m³; formwork is measured by contact area.' },
      { text: 'Linear meters of the member length only', mistake: 'assumption', rationale: 'Length alone ignores the member perimeter in contact with forms.' },
      { text: 'Kilograms of formwork material', mistake: 'conceptual', rationale: 'Formwork is measured by area, then converted to lumber/plywood quantities.' },
    ],
    explanation: 'Formwork quantities are based on the surface area of concrete in contact with the forms, from which plywood and lumber are estimated.',
    steps: ['Identify the surfaces in contact with forms.', 'Sum their areas in m².'],
    commonMistakes: ['Measuring formwork by concrete volume.'],
    learningObjective: 'Apply standard units of measurement in take-offs.', time: 20, sources: [SRC.estimating],
  },
  // ---------------------------------------------------------------- HGE
  {
    key: 'hy.capillary', subject: 'HGE', topic: 'HY-FP', subtopic: 'Surface tension and capillarity', difficulty: 'beginner', type: 'conceptual',
    stem: 'For water in a clean glass capillary tube, how does the capillary rise change if the tube diameter is halved?',
    correct: 'It doubles',
    wrong: [
      { text: 'It is halved', mistake: 'conceptual', rationale: 'Capillary rise is inversely proportional to diameter.' },
      { text: 'It becomes four times larger', mistake: 'wrong_formula', rationale: 'Rise varies with 1/d, not 1/d².' },
      { text: 'It does not change', mistake: 'conceptual', rationale: 'Rise depends on tube diameter.' },
    ],
    explanation: 'h = 4σcosθ/(γd). Halving d doubles h.',
    steps: ['h = 4σ cos θ/(γd) ∝ 1/d.', 'd → d/2 ⇒ h → 2h.'],
    commonMistakes: ['Assuming dependence on d².'],
    learningObjective: 'Apply the capillary rise relation.', time: 30, sources: [SRC.hydraulics],
    formula: 'h = \\frac{4\\sigma\\cos\\theta}{\\gamma d}',
  },
  {
    key: 'hy.metacenter', subject: 'HGE', topic: 'HY-BF', subtopic: 'Stability of floating bodies', difficulty: 'intermediate', type: 'conceptual',
    stem: 'A floating body is in stable equilibrium when:',
    correct: 'The metacenter is above the center of gravity (positive metacentric height)',
    wrong: [
      { text: 'The center of buoyancy is above the center of gravity', mistake: 'assumption', rationale: 'That guarantees stability for submerged bodies, but floating bodies can be stable with B below G.' },
      { text: 'The metacenter coincides with the center of gravity', mistake: 'misinterpretation', rationale: 'GM = 0 is neutral equilibrium.' },
      { text: 'The center of gravity is above the metacenter', mistake: 'conceptual', rationale: 'Negative GM produces an overturning couple — unstable.' },
    ],
    explanation: 'When a floating body heels, the center of buoyancy shifts. If the metacenter M is above G, the buoyancy–weight couple restores the body (GM = BM − BG > 0, BM = I/V).',
    steps: ['BM = I/V_d.', 'GM = BM − BG; stable if GM > 0.'],
    commonMistakes: ['Applying the submerged-body rule to floating bodies.'],
    learningObjective: 'Determine stability from metacentric height.', time: 35, sources: [SRC.hydraulics],
    formula: 'GM = \\frac{I}{V_d} - BG',
  },
  {
    key: 'ge.coarse-grained', subject: 'HGE', topic: 'GE-SC', subtopic: 'USCS major divisions', difficulty: 'beginner', type: 'conceptual',
    stem: 'In the Unified Soil Classification System, a soil is classified as coarse-grained when:',
    correct: 'More than 50% of the soil is retained on the No. 200 (0.075 mm) sieve',
    wrong: [
      { text: 'More than 50% passes the No. 200 sieve', mistake: 'conceptual', rationale: 'That defines fine-grained soils.' },
      { text: 'More than 50% is retained on the No. 4 sieve', mistake: 'misinterpretation', rationale: 'The No. 4 sieve separates gravel from sand within coarse-grained soils.' },
      { text: 'The liquid limit is less than 50', mistake: 'misinterpretation', rationale: 'LL classifies plasticity of fine-grained soils.' },
    ],
    explanation: 'USCS divides soils at the No. 200 sieve: coarse-grained (>50% retained) and fine-grained (≥50% passing). Coarse soils are split into gravels and sands at the No. 4 sieve.',
    steps: ['Check % passing No. 200.', '< 50% passing → coarse-grained.'],
    commonMistakes: ['Confusing the No. 4 and No. 200 sieves.'],
    learningObjective: 'Apply USCS major divisions.', time: 25, sources: [SRC.astmD2487],
  },
  {
    key: 'ge.ucs-cu', subject: 'HGE', topic: 'GE-SST', subtopic: 'Unconfined compression test', difficulty: 'beginner', type: 'formula',
    stem: 'An unconfined compression test on a saturated clay gives an unconfined compressive strength $q_u$. What is the undrained shear strength $c_u$?',
    correct: '$c_u = q_u/2$',
    wrong: [
      { text: '$c_u = q_u$', mistake: 'wrong_formula', rationale: '$q_u$ is the diameter of the Mohr circle; $c_u$ is its radius.' },
      { text: '$c_u = 2q_u$', mistake: 'arithmetic', rationale: 'Inverted the relationship.' },
      { text: '$c_u = q_u \\tan\\phi$', mistake: 'conceptual', rationale: 'For saturated clay under undrained loading, $\\phi_u \\approx 0$.' },
    ],
    explanation: 'With σ₃ = 0 and σ₁ = q_u, the Mohr circle has radius q_u/2. Under undrained conditions (φ_u = 0) the failure envelope is horizontal, so c_u equals the radius.',
    steps: ['σ₃ = 0, σ₁ = q_u.', 'Radius = q_u/2 = c_u (φ_u = 0).'],
    commonMistakes: ['Using q_u directly as shear strength.'],
    learningObjective: 'Interpret the UC test with Mohr’s circle.', time: 25, sources: [SRC.geotech],
    formula: 'c_u = \\frac{q_u}{2}',
  },
  {
    key: 'ge.quick-condition', subject: 'HGE', topic: 'GE-FFS', subtopic: 'Seepage — quick condition', difficulty: 'intermediate', type: 'conceptual',
    stem: 'A "quick" (boiling) condition in sand occurs when:',
    correct: 'Upward seepage reduces the effective stress to zero ($i \\geq i_{cr}$)',
    wrong: [
      { text: 'Downward seepage increases the effective stress', mistake: 'conceptual', rationale: 'Downward seepage stabilizes the soil.' },
      { text: 'The water table drops below the sand layer', mistake: 'misinterpretation', rationale: 'Lowering the water table increases effective stress.' },
      { text: 'The sand becomes fully dry', mistake: 'misinterpretation', rationale: 'Quick condition requires water flowing upward.' },
    ],
    explanation: 'Upward seepage force iγw per unit volume offsets the buoyant weight γ′. When i reaches i_cr = γ′/γw = (Gs − 1)/(1 + e) ≈ 1, effective stress vanishes and sand loses strength.',
    steps: ['σ′ = (γ′ − iγw)z.', 'σ′ = 0 when i = γ′/γw.'],
    commonMistakes: ['Thinking quick sand is a soil type rather than a condition.'],
    learningObjective: 'Explain the critical hydraulic gradient.', time: 35, sources: [SRC.geotech],
    formula: 'i_{cr} = \\frac{G_s - 1}{1 + e}',
  },
  {
    key: 'ge.k-order', subject: 'HGE', topic: 'GE-LEP', subtopic: 'Earth pressure coefficients', difficulty: 'beginner', type: 'conceptual',
    stem: 'For the same cohesionless backfill, which ordering of earth pressure coefficients is correct?',
    correct: '$K_p > K_0 > K_a$',
    wrong: [
      { text: '$K_a > K_0 > K_p$', mistake: 'conceptual', rationale: 'Active pressure is the smallest, passive the largest.' },
      { text: '$K_0 > K_p > K_a$', mistake: 'conceptual', rationale: 'Passive pressure exceeds the at-rest value.' },
      { text: '$K_p = K_0 = K_a$', mistake: 'misinterpretation', rationale: 'Wall movement changes the lateral pressure state.' },
    ],
    explanation: 'Wall movement away from the soil reduces pressure to the active state; no movement gives at-rest; movement into the soil mobilizes passive resistance.',
    steps: ['Active: wall moves away — minimum.', 'At rest: no movement.', 'Passive: wall pushes soil — maximum.'],
    commonMistakes: ['Reversing active and passive.'],
    learningObjective: 'Relate wall movement to lateral earth pressure states.', time: 25, sources: [SRC.geotech],
  },
  {
    key: 'ge.ocr', subject: 'HGE', topic: 'GE-CS', subtopic: 'Stress history', difficulty: 'beginner', type: 'formula',
    stem: 'How is the overconsolidation ratio (OCR) of a clay defined?',
    correct: 'Preconsolidation pressure divided by the present effective overburden pressure',
    wrong: [
      { text: 'Present effective overburden pressure divided by the preconsolidation pressure', mistake: 'arithmetic', rationale: 'The ratio is inverted.' },
      { text: 'Compression index divided by recompression index', mistake: 'misinterpretation', rationale: 'That ratio is unrelated to stress history.' },
      { text: 'Total overburden pressure divided by pore pressure', mistake: 'conceptual', rationale: 'OCR is defined with effective stresses.' },
    ],
    explanation: 'OCR = σ′c/σ′₀. OCR = 1 is normally consolidated; OCR > 1 is overconsolidated.',
    steps: ['OCR = σ′c/σ′₀.'],
    commonMistakes: ['Inverting the ratio.'],
    learningObjective: 'Define OCR and classify stress history.', time: 25, sources: [SRC.geotech],
    formula: "OCR = \\frac{\\sigma'_c}{\\sigma'_0}",
  },
  {
    key: 'hy.pascal', subject: 'HGE', topic: 'HY-HS', subtopic: "Pascal's law", difficulty: 'beginner', type: 'conceptual',
    stem: 'At a point in a fluid at rest, how does the pressure act?',
    correct: 'With equal intensity in all directions',
    wrong: [
      { text: 'Only vertically downward', mistake: 'conceptual', rationale: 'Pressure at a point is a scalar acting equally in all directions.' },
      { text: 'Greater in the horizontal direction', mistake: 'misinterpretation', rationale: 'There is no directional preference in a static fluid.' },
      { text: 'Only normal to the free surface', mistake: 'misinterpretation', rationale: 'On any surface, pressure acts normal to that surface; at a point it is isotropic.' },
    ],
    explanation: "Pascal's law: in a static fluid (no shear), the pressure at a point is the same in every direction.",
    steps: ['Static fluid has no shear stress.', 'Equilibrium of a fluid wedge gives equal pressure in all directions.'],
    commonMistakes: ['Treating pressure as directional.'],
    learningObjective: "State Pascal's law.", time: 20, sources: [SRC.hydraulics],
  },
];

export function buildConceptualQuestions(): Question[] {
  return DEFS.map((d) => {
    const id = deterministicUuid(`concept:${d.key}`);
    // Deterministic placement of the correct answer based on the key hash.
    const pos = parseInt(id.slice(0, 2), 16) % 4;
    const ordered = d.wrong.slice();
    ordered.splice(pos, 0, { text: d.correct, mistake: null as any, rationale: 'Correct answer.' });
    const choices = ordered.map((c, i) => ({
      label: CHOICE_LABELS[i],
      text: c.text,
      isCorrect: i === pos,
      mistakeCategory: i === pos ? null : c.mistake,
      rationale: c.rationale,
    }));
    return {
      id,
      label: AI_QUESTION_LABEL,
      subject: d.subject,
      topic: d.topic,
      subtopic: d.subtopic,
      difficulty: d.difficulty,
      type: d.type,
      stem: d.stem,
      choices,
      correct: CHOICE_LABELS[pos],
      formula: d.formula ?? '',
      solution: { steps: d.steps, finalAnswer: d.correct },
      explanation: d.explanation,
      commonMistakes: d.commonMistakes,
      learningObjective: d.learningObjective,
      estimatedTimeSeconds: d.time,
      sources: d.sources,
      validation: {
        status: 'pending',
        deterministic: 'not_applicable',
        gemini: 'not_run',
        checkedAt: SEED_TIMESTAMP,
        notes: 'Curated conceptual item. Run Gemini verification or review manually before relying on it.',
      },
      origin: 'seed',
      templateId: null,
      templateSeed: null,
      verificationExpression: null,
      contentHash: questionContentHash(d.stem, choices.map((c) => c.text)),
      ownerId: null,
      createdAt: SEED_TIMESTAMP,
      updatedAt: SEED_TIMESTAMP,
    } satisfies Question;
  });
}
