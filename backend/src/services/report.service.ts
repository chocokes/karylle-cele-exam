import { existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import PDFDocument from 'pdfkit';
import {
  APP_NAME,
  AI_QUESTION_LABEL,
  SUBJECT_MAP,
  buildAnswerReview,
  buildExamReport,
  mathToPlain,
  richToPlain,
  topicName,
  type AnswerReviewItem,
  type ExamAnswerRecord,
  type ExamRecord,
  type ExamReportModel,
  type ExamSessionRecord,
  type Question,
} from '@karylle/shared';
import type { Db } from '../db/pool';
import { getQuestionsByIds } from '../db/question-repo';
import { notFound } from '../utils/http-error';

const NAVY = '#0B1F3A';
const CYAN = '#00869E';
const GREY = '#44546A';

function fontDir(): string | null {
  const here = dirname(fileURLToPath(import.meta.url));
  for (const up of ['../../assets/fonts', '../assets/fonts', 'assets/fonts']) {
    const p = resolve(here, up);
    if (existsSync(resolve(p, 'DejaVuSans.ttf'))) return p;
  }
  return null;
}

function newDoc(title: string): PDFKit.PDFDocument {
  const doc = new PDFDocument({ size: 'A4', margins: { top: 50, bottom: 50, left: 48, right: 48 }, info: { Title: title, Author: APP_NAME } });
  const dir = fontDir();
  if (dir) {
    // DejaVu covers Greek letters, superscripts, ₱, ≤, √ and other symbols used in engineering text.
    doc.registerFont('body', resolve(dir, 'DejaVuSans.ttf'));
    doc.registerFont('bold', resolve(dir, 'DejaVuSans-Bold.ttf'));
  } else {
    doc.registerFont('body', 'Helvetica');
    doc.registerFont('bold', 'Helvetica-Bold');
  }
  doc.font('body');
  return doc;
}

function toBuffer(doc: PDFKit.PDFDocument): Promise<Buffer> {
  return new Promise((resolveBuf, reject) => {
    const chunks: Buffer[] = [];
    doc.on('data', (c: Buffer) => chunks.push(c));
    doc.on('end', () => resolveBuf(Buffer.concat(chunks)));
    doc.on('error', reject);
    doc.end();
  });
}

function header(doc: PDFKit.PDFDocument, title: string, subtitle?: string) {
  doc.fillColor(CYAN).font('bold').fontSize(9).text(APP_NAME.toUpperCase(), { characterSpacing: 2 });
  doc.fillColor(NAVY).font('bold').fontSize(17).text(title);
  if (subtitle) doc.font('body').fontSize(10).fillColor(GREY).text(subtitle);
  const y = doc.y + 4;
  doc.moveTo(doc.page.margins.left, y).lineTo(doc.page.width - doc.page.margins.right, y).lineWidth(2).strokeColor('#00B8D9').stroke();
  doc.moveDown(0.8);
}

function h2(doc: PDFKit.PDFDocument, text: string) {
  if (doc.y > doc.page.height - 120) doc.addPage();
  doc.moveDown(0.5).fillColor(NAVY).font('bold').fontSize(12.5).text(text).moveDown(0.25);
  doc.font('body').fontSize(10).fillColor('#111');
}

function table(doc: PDFKit.PDFDocument, headers: string[], rows: string[][], widths: number[]) {
  const left = doc.page.margins.left;
  const usable = doc.page.width - doc.page.margins.left - doc.page.margins.right;
  const total = widths.reduce((a, b) => a + b, 0);
  const w = widths.map((x) => (x / total) * usable);
  const drawRow = (cells: string[], bold: boolean, fill?: string) => {
    doc.font(bold ? 'bold' : 'body').fontSize(9);
    const heights = cells.map((c, i) => doc.heightOfString(c, { width: w[i] - 8 }));
    const h = Math.max(...heights) + 8;
    if (doc.y + h > doc.page.height - doc.page.margins.bottom) doc.addPage();
    const y = doc.y;
    let x = left;
    cells.forEach((c, i) => {
      if (fill) doc.rect(x, y, w[i], h).fill(fill);
      doc.rect(x, y, w[i], h).lineWidth(0.5).strokeColor('#C9D6E8').stroke();
      doc.fillColor('#111').text(c, x + 4, y + 4, { width: w[i] - 8 });
      x += w[i];
    });
    doc.x = left;
    doc.y = y + h;
  };
  drawRow(headers, true, '#EAF2FB');
  rows.forEach((r) => drawRow(r, false));
  doc.moveDown(0.5);
}

export function renderExamReportPdf(m: ExamReportModel): Promise<Buffer> {
  const doc = newDoc(m.title);
  header(doc, m.title, `Student: ${m.studentName}   •   Examination date: ${new Date(m.examDate).toLocaleString('en-PH')}`);
  doc.font('body').fontSize(10).fillColor('#111');
  doc.text(`Examination type: ${m.examType}`);
  doc.text(`Report generated: ${new Date(m.generatedAt).toLocaleString('en-PH')}`);
  h2(doc, 'Overall weighted score (simulator estimate)');
  if (m.weightedScore == null) doc.text('Not available — requires scores for all three subjects.');
  else {
    doc.font('bold').fontSize(20).fillColor(NAVY).text(`${m.weightedScore.toFixed(1)}%`);
    if (m.passedReference != null) {
      doc.font('bold').fontSize(10).fillColor(m.passedReference ? '#13834A' : '#B42318').text(m.passedReference ? 'Meets the reference passing rule' : 'Below the reference passing rule');
    }
    doc.font('body').fontSize(10).fillColor('#111');
  }
  doc.text(`Correct: ${m.totals.correct}   Incorrect: ${m.totals.incorrect}   Unanswered: ${m.totals.unanswered}   Total items: ${m.totals.total}`);
  h2(doc, 'Subject scores');
  table(
    doc,
    ['Subject', 'Weight', 'Correct', 'Incorrect', 'Unanswered', 'Score', 'Status'],
    m.subjects.map((s) => [s.name, `${s.weight}%`, String(s.correct), String(s.incorrect), String(s.unanswered), `${s.score.toFixed(1)}%`, s.status]),
    [34, 9, 9, 10, 12, 10, 16],
  );
  h2(doc, 'Topic performance');
  if (m.topics.length) table(doc, ['Subject', 'Topic', 'Correct', 'Score'], m.topics.map((t) => [SUBJECT_MAP[t.subject].shortName, t.name, `${t.correct}/${t.total}`, `${t.pct.toFixed(1)}%`]), [28, 46, 13, 13]);
  else doc.text('No submitted sessions yet.');
  h2(doc, 'Recommended study plan');
  m.studyPlan.forEach((s) => doc.text(`• ${s}`, { indent: 4 }));
  h2(doc, 'Common mistakes explained');
  if (m.commonMistakes.length) table(doc, ['Mistake type', 'Count', 'What it means'], m.commonMistakes.map((c) => [c.label, String(c.count), c.explanation]), [26, 10, 64]);
  else doc.text('No mistakes recorded.');
  doc.moveDown(1).fontSize(8.5).fillColor(GREY).text(`${m.disclaimer} ${m.passingNote} All questions are ${AI_QUESTION_LABEL}S.`);
  return toBuffer(doc);
}

export function renderAnswerReviewPdf(title: string, studentName: string, items: AnswerReviewItem[]): Promise<Buffer> {
  const doc = newDoc(title);
  header(doc, title, `Student: ${studentName}`);
  for (const it of items) {
    if (doc.y > doc.page.height - 160) doc.addPage();
    doc.font('bold').fontSize(8).fillColor(CYAN).text(`#${it.n} • ${SUBJECT_MAP[it.subject].shortName} • ${topicName(it.topic)} • ${AI_QUESTION_LABEL}`);
    doc.font('body').fontSize(10).fillColor('#111').text(richToPlain(it.stem)).moveDown(0.2);
    for (const c of it.choices) {
      const isKey = c.label === it.correct;
      const isSel = c.label === it.selected;
      doc.font(isKey || isSel ? 'bold' : 'body').fillColor(isKey ? '#13834A' : isSel ? '#B42318' : '#111').text(`${c.label}. ${richToPlain(c.text)}${isKey ? '  ✔' : isSel ? '  ✘' : ''}`, { indent: 8 });
    }
    doc.font('body').fillColor('#111').moveDown(0.2).text(`Your answer: ${it.selected ?? '— (unanswered)'}    Correct answer: ${it.correct}    ${it.isCorrect ? 'Correct' : 'Incorrect'}`);
    if (it.selectedRationale) doc.text(`Why your answer is wrong: ${richToPlain(it.selectedRationale)}`);
    if (it.formula) doc.text(`Formula: ${mathToPlain(it.formula)}`);
    doc.font('bold').text('Solution:');
    doc.font('body');
    it.steps.forEach((s, i) => doc.text(`${i + 1}. ${richToPlain(s)}`, { indent: 8 }));
    doc.text(`Explanation: ${richToPlain(it.explanation)}`).moveDown(0.8);
  }
  return toBuffer(doc);
}

/** Loads an examination with sessions, answers and questions for report generation. */
export async function loadExamBundle(db: Db, userId: string, examId: string) {
  const e = await db.query('select * from examinations where id = $1 and user_id = $2 and not deleted', [examId, userId]);
  if (!e.rowCount) throw notFound('Examination not found');
  const r = e.rows[0];
  const exam: ExamRecord = {
    id: r.id,
    kind: r.kind,
    title: r.title,
    subjects: r.subjects,
    questionsPerSession: r.questions_per_session,
    source: r.source,
    status: r.status,
    createdAt: new Date(r.created_at).toISOString(),
    updatedAt: new Date(r.updated_at).toISOString(),
    completedAt: r.completed_at ? new Date(r.completed_at).toISOString() : null,
    result: r.result,
  };
  const s = await db.query(
    `select s.*, er.total, er.correct, er.incorrect, er.unanswered, er.score_percent, er.average_time_seconds, er.topic_breakdown,
       (select array_agg(question_id order by position) from examination_questions where session_id = s.id) as qids
     from examination_sessions s left join examination_results er on er.session_id = s.id
     where s.examination_id = $1 and not s.deleted order by s.position`,
    [examId],
  );
  const sessions: ExamSessionRecord[] = s.rows.map((x) => ({
    id: x.id,
    examId: x.examination_id,
    subject: x.subject_code,
    position: x.position,
    durationSeconds: x.duration_seconds,
    status: x.status,
    questionIds: x.qids ?? [],
    startedAt: x.started_at?.toISOString?.() ?? null,
    endsAt: x.ends_at?.toISOString?.() ?? null,
    submittedAt: x.submitted_at?.toISOString?.() ?? null,
    currentIndex: x.current_index,
    result:
      x.total == null
        ? null
        : { total: x.total, correct: x.correct, incorrect: x.incorrect, unanswered: x.unanswered, scorePercent: x.score_percent, averageTimeSeconds: x.average_time_seconds, topicBreakdown: x.topic_breakdown },
    createdAt: new Date(x.created_at).toISOString(),
    updatedAt: new Date(x.updated_at).toISOString(),
  }));
  const ids = sessions.flatMap((x) => x.questionIds);
  const questions = await getQuestionsByIds(db, ids, userId);
  const a = await db.query('select * from student_answers where session_id = any($1::uuid[]) and not deleted', [sessions.map((x) => x.id)]);
  const answers: ExamAnswerRecord[] = a.rows.map((x) => ({
    id: x.id,
    sessionId: x.session_id,
    questionId: x.question_id,
    selected: x.selected_choice,
    marked: x.marked_for_review,
    timeSpentSeconds: Number(x.time_spent_seconds),
    updatedAt: new Date(x.updated_at).toISOString(),
  }));
  const p = await db.query("select coalesce(p.display_name, u.email) as name from users u left join user_profiles p on p.user_id = u.id where u.id = $1", [userId]);
  return { exam, sessions, answers, questionsById: new Map(questions.map((q) => [q.id, q] as [string, Question])), studentName: p.rows[0]?.name ?? 'Student' };
}

export async function examReportPdf(db: Db, userId: string, examId: string): Promise<Buffer> {
  const b = await loadExamBundle(db, userId, examId);
  return renderExamReportPdf(buildExamReport({ ...b, generatedAt: new Date().toISOString() }));
}

export async function answerReviewPdf(db: Db, userId: string, examId: string): Promise<Buffer> {
  const b = await loadExamBundle(db, userId, examId);
  const items = b.sessions.flatMap((s) => buildAnswerReview(s, b.questionsById, b.answers));
  items.forEach((it, i) => (it.n = i + 1));
  return renderAnswerReviewPdf(`${b.exam.title} — Detailed Answer Review`, b.studentName, items);
}
