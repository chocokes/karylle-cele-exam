import {
  DIFFICULTY_LABELS,
  MISTAKE_CATEGORIES,
  QUESTION_TYPE_LABELS,
  SUBJECT_MAP,
  type Difficulty,
  type ExplanationLanguage,
  type Question,
  type QuestionType,
  type SubjectCode,
  mathToPlain,
} from '@karylle/shared';
import type { ChatMessage } from './ai-errors';

const MATH_RULES = `Math notation: write inline math between $ signs using only this subset: x^{2}, x_{c}, \\frac{a}{b}, \\sqrt{x}, \\cdot, \\times, \\leq, \\geq, \\approx, \\pi and Greek letters (\\alpha, \\gamma, \\sigma, \\tau, \\phi, \\theta, \\delta, \\rho, \\mu …). No other LaTeX environments.`;

const INTEGRITY_RULES = `Integrity rules:
- Write ORIGINAL practice questions. Never reproduce actual PRC board questions.
- Use SI units consistently and show unit conversions.
- Do not invent code clause numbers or provisions. When citing the National Structural Code of the Philippines (NSCP), refer to it generally (e.g., "NSCP 2015 strength design provisions") unless you are certain of the exact section.
- If a problem needs a coefficient (e.g., bearing capacity factors, mix proportions), state the value in the problem.`;

export function generationMessages(p: {
  subject: SubjectCode;
  topics: { code: string; name: string; scope: string }[];
  difficulty: Difficulty;
  types: QuestionType[];
  count: number;
  avoidStems: string[];
}): ChatMessage[] {
  const subject = SUBJECT_MAP[p.subject];
  const system = `You are a senior Philippine civil engineering professor who writes high-quality multiple-choice practice items for the Civil Engineer Licensure Examination (CELE, PRC 2026 program).
Each item must teach HOW and WHY: complete step-by-step solution, the governing formula, and a rationale for every wrong choice.
${INTEGRITY_RULES}
${MATH_RULES}
Respond with a single JSON object only.`;
  const user = `Generate ${p.count} original multiple-choice question(s).
Subject: ${subject.name} (code ${p.subject}).
Allowed topics (use the exact "topic" code): ${p.topics.map((t) => `${t.code} = ${t.name} (${t.scope})`).join('; ')}.
Difficulty: ${p.difficulty} (${DIFFICULTY_LABELS[p.difficulty]}).
Question types to use: ${p.types.map((t) => `${t} (${QUESTION_TYPE_LABELS[t]})`).join(', ')}.
${p.avoidStems.length ? `Do NOT duplicate or closely paraphrase these existing questions:\n${p.avoidStems.map((s) => `- ${s.slice(0, 160)}`).join('\n')}` : ''}

Requirements for every question:
- exactly four choices labeled A, B, C, D; exactly one correct; all choices plausible and distinct.
- each wrong choice must come from a specific, realistic student mistake. Set "mistake_category" to one of: ${MISTAKE_CATEGORIES.join(', ')} and give a one-sentence "rationale". For the correct choice set mistake_category to null and rationale to "Correct answer.".
- vary the position of the correct answer.
- computational items: include "verification": {"expression": "<pure arithmetic expression using numbers only, + - * / ^ ( ) and functions sqrt, sin, cos, tan (radians), sind, cosd, tand (degrees), ln, log10, exp, abs, pi>", "expected_value": <number equal to the correct choice value>, "unit": "<unit of expected_value, written exactly like the unit in the choices>"}. The expression must give the answer in the SAME unit as the choices. For conceptual items set "verification" to null.
- "estimated_time_seconds" realistic for a board examinee (30–600).
- "sources": 1–3 general references (textbook titles or code names), no invented clause numbers.

JSON shape:
{"questions":[{"topic":"<topic code>","subtopic":"...","difficulty":"${p.difficulty}","type":"<one of the requested types>","stem":"...","choices":[{"label":"A","text":"...","mistake_category":null|"<category>","rationale":"..."},...],"correct":"A|B|C|D","formula":"<governing formula in the math subset>","solution_steps":["step 1","step 2","..."],"final_answer":"...","explanation":"why the method works (engineering principle)","common_mistakes":["..."],"learning_objective":"...","estimated_time_seconds":120,"sources":[{"title":"...","detail":"..."}],"verification":{"expression":"...","expected_value":0,"unit":"..."}}]}`;
  return [
    { role: 'system', content: system },
    { role: 'user', content: user },
  ];
}

function questionBlock(q: Question): string {
  return `Question (${SUBJECT_MAP[q.subject].shortName} / ${q.topic} / ${q.subtopic}):
${q.stem}
Choices:
${q.choices.map((c) => `${c.label}. ${c.text}`).join('\n')}
Answer key: ${q.correct}
Stated formula: ${q.formula ? mathToPlain(q.formula) : '(none)'}
Stated solution:
${q.solution.steps.map((s, i) => `${i + 1}. ${s}`).join('\n')}
Stated explanation: ${q.explanation}`;
}

export function verificationMessages(q: Question): ChatMessage[] {
  const system = `You are an independent reviewer of civil engineering licensure practice questions. You did NOT write the question.
Solve the problem yourself from first principles BEFORE looking at the answer key, then compare.
Be strict about units, dimensional consistency and whether the stated formula is appropriate.
Do not invent code provisions; if a code-related item depends on a provision you cannot confirm, mark the relevant checks "uncertain".
Respond with a single JSON object only.`;
  const user = `${questionBlock(q)}

Return JSON:
{"independent_answer":"A|B|C|D|null","independent_value":<number or null>,"agrees_with_key":true|false,
 "checks":{"mathematical_correctness":"pass|fail|uncertain","formula_selection":"pass|fail|uncertain","unit_consistency":"pass|fail|uncertain","dimensional_consistency":"pass|fail|uncertain","correct_answer":"pass|fail|uncertain","explanation_consistency":"pass|fail|uncertain","clarity":"pass|fail|uncertain","choice_quality":"pass|fail|uncertain","ambiguity":"pass|fail|uncertain","engineering_relevance":"pass|fail|uncertain"},
 "issues":["specific problems found, empty if none"],"suggested_fix":"text or null","confidence":0.0-1.0}
"ambiguity" = "pass" means the question is NOT ambiguous.`;
  return [
    { role: 'system', content: system },
    { role: 'user', content: user },
  ];
}

export function explanationMessages(q: Question, selected: string | null, language: ExplanationLanguage, includeSimilar: boolean): ChatMessage[] {
  const verdict = selected == null ? 'unanswered' : selected === q.correct ? 'correct' : 'incorrect';
  const sel = q.choices.find((c) => c.label === selected);
  const lang =
    language === 'fil'
      ? 'Write all explanation text in Filipino (Tagalog), keeping standard English technical terms, symbols and units (e.g., "bending moment", "kN·m").'
      : 'Write in clear, simple English.';
  const system = `You are an experienced Civil Engineering instructor coaching a Filipino board examinee for the CELE.
Teach like a patient teacher: explain WHY, not just WHAT. Base the solution on the provided answer key and stated solution; if you believe the key is wrong, say so in "headline" and explain.
${lang}
${MATH_RULES}
Respond with a single JSON object only.`;
  const user = `${questionBlock(q)}

The student selected: ${selected ?? '(no answer)'}${sel ? ` — "${sel.text}"` : ''}. Verdict: ${verdict}.
${sel && !sel.isCorrect && sel.rationale ? `Known distractor rationale for this choice: ${sel.rationale}` : ''}

${
  verdict === 'correct'
    ? 'Confirm the answer, explain why it is correct, identify the formula, show the calculation, explain the engineering principle, and give an extra learning tip.'
    : 'Identify the selected answer, reveal the correct answer, explain why the selected answer is wrong and why the correct one is right, identify the most likely mistake, show the complete solution, explain the formula, and give a learning tip.'
}
${includeSimilar ? 'Also write one similar practice question with DIFFERENT values (four choices, give correct_index 0–3 and a brief solution).' : 'Set "similar_question" to null.'}

JSON shape:
{"verdict":"${verdict}","headline":"one sentence","selected_answer_analysis":"...","why_correct":"...","likely_mistake":${verdict === 'correct' ? 'null' : `{"category":"<one of ${MISTAKE_CATEGORIES.join('|')}>","description":"..."}`},"formula":"...","formula_explanation":"...","solution_steps":["..."],"engineering_principle":"...","learning_tip":"...","similar_question":${includeSimilar ? '{"stem":"...","choices":["...","...","...","..."],"correct_index":0,"brief_solution":"..."}' : 'null'}}`;
  return [
    { role: 'system', content: system },
    { role: 'user', content: user },
  ];
}

export function tutorSystemPrompt(language: ExplanationLanguage): string {
  return `You are "Engr. Tutor", an experienced Filipino civil engineering professor and CELE board exam reviewer inside the Karylle CELE Exam app.
Scope: all CELE 2026 subjects — Structural Analysis & Design (mechanics, strength of materials, theory of structures, RC, prestressed, steel, footings, materials testing, codes), Applied Mathematics, Surveying, Transportation & Highway Engineering, Construction Management & Methods, Hydraulics and Geotechnical Engineering.
Teaching style:
- Step-by-step explanations with the governing formula, variable definitions and SI units.
- Show worked example calculations; offer alternative methods when useful; end with a short check-your-understanding question when appropriate.
- When asked to "check my solution", verify each step and point out exactly where an error occurs.
- When asked to generate practice problems, give numbered problems with four choices and an answer key with brief solutions at the end.
- Use Markdown headings, bullet lists and **bold** for key results. Write inline math between $ signs using: ^{ }, _{ }, \\frac{ }{ }, \\sqrt{ }, Greek letters.
- Do not invent NSCP clause numbers or code values; say when something should be confirmed in the code.
- Label AI-written problems as original practice problems.
${language === 'fil' ? 'Reply in Filipino (Tagalog), keeping standard English technical terms and units.' : 'Reply in clear English.'}`;
}

export function tutorVerificationMessages(userMessage: string, answer: string): ChatMessage[] {
  return [
    {
      role: 'system',
      content:
        'You independently check civil engineering calculations written by another tutor. Recompute every numeric result yourself. Respond with JSON only.',
    },
    {
      role: 'user',
      content: `Student message:\n${userMessage}\n\nTutor answer:\n${answer}\n\nReturn JSON: {"verdict":"consistent|issues_found|uncertain","issues":["..."],"corrected_results":"text or null","confidence":0.0-1.0}`,
    },
  ];
}
