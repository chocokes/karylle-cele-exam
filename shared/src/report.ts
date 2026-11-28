import {
  APP_NAME,
  AI_QUESTION_LABEL,
  MISTAKE_LABELS,
  REFERENCE_PASSING_RULE,
  SIMULATOR_DISCLAIMER,
  SUBJECT_MAP,
  topicName,
  type MistakeCategory,
  type SubjectCode,
} from './blueprint';
import { classifyMistake } from './analytics';
import { richToPlain, mathToPlain } from './math/markup';
import type { ExamAnswerRecord, ExamRecord, ExamSessionRecord, Question } from './schemas';
import { referencePass, weightedScore } from './scoring';

export interface ReportSubjectRow {
  subject: SubjectCode;
  name: string;
  weight: number;
  total: number;
  correct: number;
  incorrect: number;
  unanswered: number;
  score: number;
  status: string;
}

export interface ExamReportModel {
  appName: string;
  title: string;
  studentName: string;
  examDate: string;
  examType: string;
  generatedAt: string;
  subjects: ReportSubjectRow[];
  weightedScore: number | null;
  passedReference: boolean | null;
  totals: { correct: number; incorrect: number; unanswered: number; total: number };
  topics: { subject: SubjectCode; topic: string; name: string; correct: number; total: number; pct: number }[];
  studyPlan: string[];
  commonMistakes: { category: MistakeCategory; label: string; count: number; explanation: string }[];
  disclaimer: string;
  passingNote: string;
}

export interface AnswerReviewItem {
  n: number;
  subject: SubjectCode;
  topic: string;
  stem: string;
  choices: { label: string; text: string }[];
  selected: string | null;
  correct: string;
  isCorrect: boolean;
  formula: string;
  steps: string[];
  explanation: string;
  selectedRationale: string | null;
}

const MISTAKE_EXPLANATIONS: Record<MistakeCategory, string> = {
  conceptual: 'The underlying principle was misunderstood — revisit theory and definitions before drilling.',
  wrong_formula: 'A formula for a different case was used (e.g., cantilever vs. simply supported). State the governing case before substituting.',
  arithmetic: 'The setup was right but the computation slipped. Re-check the final steps or estimate the answer’s magnitude.',
  unit_conversion: 'Units were mixed (kN vs N, m vs mm, GPa vs MPa). Convert to one consistent system first.',
  assumption: 'A support, loading or code assumption did not match the problem statement.',
  misinterpretation: 'A different quantity than the one asked was computed (or the item was left blank).',
};

export function buildExamReport(input: {
  studentName: string;
  exam: ExamRecord;
  sessions: ExamSessionRecord[];
  questionsById: Map<string, Question>;
  answers: ExamAnswerRecord[];
  generatedAt: string;
}): ExamReportModel {
  const { exam, sessions, questionsById, answers } = input;
  const ansBySession = new Map<string, Map<string, ExamAnswerRecord>>();
  for (const a of answers) {
    if (!ansBySession.has(a.sessionId)) ansBySession.set(a.sessionId, new Map());
    ansBySession.get(a.sessionId)!.set(a.questionId, a);
  }
  const subjects: ReportSubjectRow[] = [];
  const topicAgg = new Map<string, { subject: SubjectCode; correct: number; total: number }>();
  const mistakeCounts = new Map<MistakeCategory, number>();
  const scores: Partial<Record<SubjectCode, number>> = {};
  for (const s of sessions.slice().sort((a, b) => a.position - b.position)) {
    const def = SUBJECT_MAP[s.subject];
    const done = s.status === 'submitted' || s.status === 'auto_submitted';
    const r = s.result;
    if (done && r) scores[s.subject] = r.scorePercent;
    subjects.push({
      subject: s.subject,
      name: def.name,
      weight: def.weightPercent,
      total: r?.total ?? s.questionIds.length,
      correct: r?.correct ?? 0,
      incorrect: r?.incorrect ?? 0,
      unanswered: r?.unanswered ?? (done ? 0 : s.questionIds.length),
      score: r?.scorePercent ?? 0,
      status: s.status === 'auto_submitted' ? 'Auto-submitted (time expired)' : done ? 'Submitted' : s.status === 'in_progress' ? 'In progress' : 'Not taken',
    });
    if (!done) continue;
    const amap = ansBySession.get(s.id) ?? new Map();
    for (const qid of s.questionIds) {
      const q = questionsById.get(qid);
      if (!q) continue;
      const a = amap.get(qid);
      const key = q.topic;
      const agg = topicAgg.get(key) ?? { subject: q.subject, correct: 0, total: 0 };
      agg.total++;
      if (a?.selected === q.correct) agg.correct++;
      else {
        const cat = classifyMistake(q, a?.selected ?? null);
        mistakeCounts.set(cat, (mistakeCounts.get(cat) ?? 0) + 1);
      }
      topicAgg.set(key, agg);
    }
  }
  const topics = [...topicAgg.entries()]
    .map(([topic, v]) => ({ subject: v.subject, topic, name: topicName(topic), correct: v.correct, total: v.total, pct: v.total ? Math.round((v.correct / v.total) * 1000) / 10 : 0 }))
    .sort((a, b) => a.pct - b.pct);
  const weak = topics.filter((t) => t.pct < 70).slice(0, 5);
  const studyPlan = weak.length
    ? weak.map((t, i) => `${i + 1}. ${t.name} (${t.pct}%): review the formula sheet, solve 10 practice problems, then a 5-question mastery test.`)
    : ['All topics at or above 70% in this simulation. Maintain with mixed timed drills and a full simulation each week.'];
  const totals = subjects.reduce(
    (acc, s) => ({ correct: acc.correct + s.correct, incorrect: acc.incorrect + s.incorrect, unanswered: acc.unanswered + s.unanswered, total: acc.total + s.total }),
    { correct: 0, incorrect: 0, unanswered: 0, total: 0 },
  );
  return {
    appName: APP_NAME,
    title: `${exam.title} — Examination Report`,
    studentName: input.studentName,
    examDate: exam.completedAt ?? exam.updatedAt,
    examType: exam.kind === 'full_board' ? 'Full board simulation (Day 1 and Day 2)' : 'Individual subject simulation',
    generatedAt: input.generatedAt,
    subjects,
    weightedScore: weightedScore(scores),
    passedReference: referencePass(scores),
    totals,
    topics,
    studyPlan,
    commonMistakes: [...mistakeCounts.entries()]
      .sort((a, b) => b[1] - a[1])
      .map(([category, count]) => ({ category, label: MISTAKE_LABELS[category], count, explanation: MISTAKE_EXPLANATIONS[category] })),
    disclaimer: SIMULATOR_DISCLAIMER,
    passingNote: `Reference rule: general weighted average ≥ ${REFERENCE_PASSING_RULE.generalAverage}% with no subject below ${REFERENCE_PASSING_RULE.minimumSubject}%. ${REFERENCE_PASSING_RULE.note}`,
  };
}

export function buildAnswerReview(session: ExamSessionRecord, questionsById: Map<string, Question>, answers: ExamAnswerRecord[]): AnswerReviewItem[] {
  const amap = new Map(answers.filter((a) => a.sessionId === session.id).map((a) => [a.questionId, a]));
  const items: AnswerReviewItem[] = [];
  session.questionIds.forEach((qid, i) => {
    const q = questionsById.get(qid);
    if (!q) return;
    const sel = amap.get(qid)?.selected ?? null;
    items.push({
      n: i + 1,
      subject: q.subject,
      topic: q.topic,
      stem: q.stem,
      choices: q.choices.map((c) => ({ label: c.label, text: c.text })),
      selected: sel,
      correct: q.correct,
      isCorrect: sel === q.correct,
      formula: q.formula,
      steps: q.solution.steps,
      explanation: q.explanation,
      selectedRationale: sel && sel !== q.correct ? q.choices.find((c) => c.label === sel)?.rationale ?? null : null,
    });
  });
  return items;
}

/* ---------------------------------------------------------------------------------------------- */
/* HTML renderers (expo-print on native; print window on web)                                      */
/* ---------------------------------------------------------------------------------------------- */

export function escapeHtml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}
const t = (s: string) => escapeHtml(richToPlain(s));

const BASE_CSS = `
  @page { margin: 18mm 14mm; }
  * { box-sizing: border-box; }
  body { font-family: -apple-system, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: #0B1F3A; font-size: 11pt; line-height: 1.45; margin: 0; }
  header { border-bottom: 3px solid #00B8D9; padding-bottom: 8px; margin-bottom: 14px; }
  .brand { font-size: 9pt; letter-spacing: 2px; text-transform: uppercase; color: #00869E; font-weight: 700; }
  h1 { font-size: 18pt; margin: 4px 0 2px; }
  h2 { font-size: 13pt; margin: 18px 0 6px; color: #0B1F3A; border-left: 4px solid #00B8D9; padding-left: 8px; }
  table { width: 100%; border-collapse: collapse; margin: 6px 0 10px; font-size: 10pt; }
  th, td { border: 1px solid #C9D6E8; padding: 5px 7px; text-align: left; vertical-align: top; }
  th { background: #EAF2FB; }
  .meta td { border: none; padding: 2px 0; }
  .big { font-size: 22pt; font-weight: 800; }
  .ok { color: #13834A; font-weight: 700; } .bad { color: #B42318; font-weight: 700; }
  .note { font-size: 9pt; color: #44546A; background: #F4F7FB; border: 1px solid #DCE5F0; padding: 8px; border-radius: 6px; }
  .q { page-break-inside: avoid; border: 1px solid #DCE5F0; border-radius: 8px; padding: 10px 12px; margin: 10px 0; }
  .q .tag { font-size: 8pt; color: #00869E; font-weight: 700; letter-spacing: 1px; }
  .mono { font-family: 'SFMono-Regular', Menlo, Consolas, monospace; }
  ol, ul { margin: 4px 0 4px 18px; padding: 0; }
`;

export function reportToHtml(m: ExamReportModel): string {
  const subjRows = m.subjects
    .map(
      (s) => `<tr><td>${escapeHtml(s.name)}</td><td>${s.weight}%</td><td>${s.correct}</td><td>${s.incorrect}</td><td>${s.unanswered}</td><td>${s.total}</td><td><b>${s.score.toFixed(1)}%</b></td><td>${escapeHtml(s.status)}</td></tr>`,
    )
    .join('');
  const topicRows = m.topics
    .map((tp) => `<tr><td>${escapeHtml(SUBJECT_MAP[tp.subject].shortName)}</td><td>${escapeHtml(tp.name)}</td><td>${tp.correct}/${tp.total}</td><td>${tp.pct.toFixed(1)}%</td></tr>`)
    .join('');
  const mistakes = m.commonMistakes.length
    ? `<table><tr><th>Mistake type</th><th>Count</th><th>What it means</th></tr>${m.commonMistakes
        .map((c) => `<tr><td>${escapeHtml(c.label)}</td><td>${c.count}</td><td>${escapeHtml(c.explanation)}</td></tr>`)
        .join('')}</table>`
    : '<p>No mistakes recorded.</p>';
  const weighted =
    m.weightedScore == null
      ? '<span>Not available — requires scores for all three subjects.</span>'
      : `<span class="big">${m.weightedScore.toFixed(1)}%</span> ${
          m.passedReference == null ? '' : m.passedReference ? '<span class="ok">Meets reference passing rule</span>' : '<span class="bad">Below reference passing rule</span>'
        }`;
  return `<!doctype html><html><head><meta charset="utf-8"><title>${escapeHtml(m.title)}</title><style>${BASE_CSS}</style></head><body>
  <header><div class="brand">${escapeHtml(m.appName)}</div><h1>${escapeHtml(m.title)}</h1></header>
  <table class="meta"><tr><td><b>Student:</b> ${escapeHtml(m.studentName)}</td><td><b>Examination date:</b> ${escapeHtml(new Date(m.examDate).toLocaleString())}</td></tr>
  <tr><td><b>Examination type:</b> ${escapeHtml(m.examType)}</td><td><b>Report generated:</b> ${escapeHtml(new Date(m.generatedAt).toLocaleString())}</td></tr></table>
  <h2>Overall weighted score (simulator estimate)</h2><p>${weighted}</p>
  <p>Correct: <b>${m.totals.correct}</b> · Incorrect: <b>${m.totals.incorrect}</b> · Unanswered: <b>${m.totals.unanswered}</b> · Total items: <b>${m.totals.total}</b></p>
  <h2>Subject scores</h2><table><tr><th>Subject</th><th>Weight</th><th>Correct</th><th>Incorrect</th><th>Unanswered</th><th>Items</th><th>Score</th><th>Status</th></tr>${subjRows}</table>
  <h2>Topic performance</h2>${topicRows ? `<table><tr><th>Subject</th><th>Topic</th><th>Correct</th><th>Score</th></tr>${topicRows}</table>` : '<p>No submitted sessions yet.</p>'}
  <h2>Recommended study plan</h2><ul>${m.studyPlan.map((s) => `<li>${escapeHtml(s)}</li>`).join('')}</ul>
  <h2>Common mistakes explained</h2>${mistakes}
  <p class="note">${escapeHtml(m.disclaimer)}<br/>${escapeHtml(m.passingNote)}<br/>All questions are ${escapeHtml(AI_QUESTION_LABEL)}S.</p>
  </body></html>`;
}

export function answerReviewToHtml(title: string, studentName: string, items: AnswerReviewItem[]): string {
  const body = items
    .map((it) => {
      const choices = it.choices
        .map((c) => {
          const mark = c.label === it.correct ? ' ✔' : c.label === it.selected ? ' ✘' : '';
          const style = c.label === it.correct ? ' class="ok"' : c.label === it.selected ? ' class="bad"' : '';
          return `<li${style}>${c.label}. ${t(c.text)}${mark}</li>`;
        })
        .join('');
      return `<div class="q"><div class="tag">#${it.n} · ${escapeHtml(SUBJECT_MAP[it.subject].shortName)} · ${escapeHtml(topicName(it.topic))} · ${escapeHtml(AI_QUESTION_LABEL)}</div>
      <p>${t(it.stem)}</p><ul style="list-style:none;margin-left:0">${choices}</ul>
      <p>Your answer: <b>${it.selected ?? '— (unanswered)'}</b> · Correct answer: <b>${it.correct}</b> ${it.isCorrect ? '<span class="ok">Correct</span>' : '<span class="bad">Incorrect</span>'}</p>
      ${it.selectedRationale ? `<p><b>Why your answer is wrong:</b> ${t(it.selectedRationale)}</p>` : ''}
      ${it.formula ? `<p><b>Formula:</b> <span class="mono">${escapeHtml(mathToPlain(it.formula))}</span></p>` : ''}
      <p><b>Solution:</b></p><ol>${it.steps.map((s) => `<li>${t(s)}</li>`).join('')}</ol>
      <p><b>Explanation:</b> ${t(it.explanation)}</p></div>`;
    })
    .join('');
  return `<!doctype html><html><head><meta charset="utf-8"><title>${escapeHtml(title)}</title><style>${BASE_CSS}</style></head><body>
  <header><div class="brand">${escapeHtml(APP_NAME)}</div><h1>${escapeHtml(title)}</h1><div>Student: ${escapeHtml(studentName)}</div></header>
  ${body}
  <p class="note">${escapeHtml(SIMULATOR_DISCLAIMER)}</p></body></html>`;
}
