import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { View } from 'react-native';
import {
  REFERENCE_PASSING_RULE,
  SIMULATOR_DISCLAIMER,
  SUBJECT_MAP,
  answerRecordId,
  answerReviewToHtml,
  buildAnswerReview,
  buildExamReport,
  reportToHtml,
  topicName,
  type Question,
} from '@karylle/shared';
import { DataTable, HBarChart } from '@/components/charts/Charts';
import { ChoiceButton, QuestionMeta, QuestionStem, SolutionPanel } from '@/components/exam/QuestionParts';
import { Badge, Banner, Button, Card, Chip, Col, EmptyState, Icon, Row, Screen, SectionTitle, Segmented, Txt } from '@/components/ui';
import { liveValues, useData } from '@/database/store';
import { useLayout } from '@/hooks/useLayout';
import { exportPdf } from '@/services/pdf';
import { useTheme } from '@/theme/ThemeProvider';
import { fonts, space } from '@/theme/tokens';

type Filter = 'all' | 'incorrect' | 'unanswered' | 'marked' | 'correct';

export default function Results() {
  const { examId, auto } = useLocalSearchParams<{ examId: string; auto?: string }>();
  const exam = useData((s) => s.exams[examId]);
  const sessionsMap = useData((s) => s.sessions);
  const questions = useData((s) => s.questions);
  const answers = useData((s) => s.answers);
  const profile = useData((s) => s.profile);
  const { colors, subject } = useTheme();
  const l = useLayout();
  const sessions = useMemo(() => liveValues(sessionsMap).filter((x) => x.examId === examId).sort((a, b) => a.position - b.position), [sessionsMap, examId]);
  const done = sessions.filter((x) => x.status === 'submitted' || x.status === 'auto_submitted');
  const [tab, setTab] = useState<string>(done[0]?.id ?? '');
  const [filter, setFilter] = useState<Filter>('incorrect');
  const [open, setOpen] = useState<string | null>(null);
  const [pdfBusy, setPdfBusy] = useState<string | null>(null);
  const [pdfMsg, setPdfMsg] = useState<string | null>(null);

  if (!exam) return <Screen title="Results"><EmptyState title="Examination not found" /></Screen>;
  const qmap = new Map(Object.entries(questions)) as Map<string, Question>;
  const allAnswers = liveValues(answers).filter((a) => sessions.some((x) => x.id === a.sessionId));
  const report = buildExamReport({ studentName: profile?.displayName ?? 'Student', exam, sessions, questionsById: qmap, answers: allAnswers, generatedAt: new Date().toISOString() });
  const pending = sessions.filter((x) => x.status === 'not_started' || x.status === 'in_progress');
  const active = done.find((x) => x.id === tab) ?? done[0];

  const pdf = async (kind: 'summary' | 'answers') => {
    setPdfBusy(kind);
    setPdfMsg(null);
    try {
      const html =
        kind === 'summary'
          ? reportToHtml(report)
          : answerReviewToHtml(`${exam.title} — Detailed Answer Review`, report.studentName, done.flatMap((x) => buildAnswerReview(x, qmap, allAnswers)).map((it, i) => ({ ...it, n: i + 1 })));
      const r = await exportPdf(html, kind === 'summary' ? 'Karylle CELE report' : 'Karylle CELE answer review', `/api/reports/exams/${examId}/${kind === 'summary' ? 'summary' : 'answers'}.pdf`);
      setPdfMsg(r === 'downloaded' ? 'PDF downloaded.' : r === 'print-dialog' ? 'Choose “Save as PDF” in the print dialog.' : 'PDF created.');
    } catch (e) {
      setPdfMsg(`Could not create the PDF: ${(e as Error).message}`);
    } finally {
      setPdfBusy(null);
    }
  };

  const reviewItems = active
    ? active.questionIds
        .map((qid, i) => ({ i, q: questions[qid], a: answers[answerRecordId(active.id, qid)] }))
        .filter(({ q }) => !!q)
        .filter(({ q, a }) => {
          const sel = a?.selected ?? null;
          if (filter === 'incorrect') return sel != null && sel !== q.correct;
          if (filter === 'unanswered') return sel == null;
          if (filter === 'marked') return !!a?.marked;
          if (filter === 'correct') return sel === q.correct;
          return true;
        })
    : [];

  return (
    <Screen testID="results-screen" overline="Examination results" title={exam.title} subtitle={SIMULATOR_DISCLAIMER} onBack={() => router.dismissTo('/history')}>
      {auto === '1' ? <Banner tone="warning" title="Time expired" message="The session was submitted automatically when the timer reached zero." icon="history" /> : null}
      {pending.length ? (
        <Banner
          tone="info"
          title={`${pending.length} session${pending.length > 1 ? 's' : ''} remaining`}
          message={`Take ${pending.map((x) => SUBJECT_MAP[x.subject].shortName).join(', ')} to get your weighted score.`}
          action={<Button title="Go to next session" size="sm" onPress={() => router.navigate({ pathname: '/exam/[examId]', params: { examId } })} />}
        />
      ) : null}

      <View style={{ flexDirection: l.isPhone ? 'column' : 'row', gap: space.lg }}>
        <Card tone="navy" style={{ flex: 1, gap: 6 }} testID="weighted-score">
          <Txt variant="overline" style={{ color: '#7FE3F5' }}>Overall weighted score</Txt>
          {report.weightedScore == null ? (
            <>
              <Txt style={{ color: '#fff', fontFamily: fonts.bold, fontSize: 34 }}>—</Txt>
              <Txt variant="small" style={{ color: '#B9C9DE' }}>Available after all three subjects are scored (35% / 35% / 30%).</Txt>
            </>
          ) : (
            <>
              <Txt style={{ color: '#fff', fontFamily: fonts.bold, fontSize: 48 }}>{report.weightedScore.toFixed(1)}%</Txt>
              <Badge label={report.passedReference ? 'Meets reference passing rule' : 'Below reference passing rule'} tone={report.passedReference ? 'success' : 'danger'} icon={report.passedReference ? 'check' : 'mistakes'} />
            </>
          )}
          <Txt variant="caption" style={{ color: '#9FB3CC' }}>
            Reference: GWA ≥ {REFERENCE_PASSING_RULE.generalAverage}% and no subject below {REFERENCE_PASSING_RULE.minimumSubject}%. {REFERENCE_PASSING_RULE.note}
          </Txt>
        </Card>
        <Card style={{ flex: 1.4, gap: space.sm }}>
          <Txt variant="h3">Subject scores</Txt>
          <HBarChart
            testID="result-bars"
            data={report.subjects.map((s) => ({ key: s.subject, label: SUBJECT_MAP[s.subject].shortName, value: s.status.startsWith('Not') || s.status === 'In progress' ? null : s.score, color: subject[s.subject], detail: `${s.correct} correct · ${s.incorrect} incorrect · ${s.unanswered} unanswered` }))}
          />
          <DataTable
            columns={[
              { key: 's', label: 'Subject', flex: 2 },
              { key: 'c', label: 'Correct', align: 'right' },
              { key: 'i', label: 'Wrong', align: 'right' },
              { key: 'u', label: 'Blank', align: 'right' },
              { key: 'p', label: 'Score', align: 'right' },
            ]}
            rows={report.subjects.map((s) => ({ s: SUBJECT_MAP[s.subject].shortName, c: s.correct, i: s.incorrect, u: s.unanswered, p: s.status === 'Not taken' ? '—' : `${s.score.toFixed(1)}%` }))}
          />
        </Card>
      </View>

      <Card style={{ gap: space.sm }}>
        <Row justify="space-between" wrap>
          <Txt variant="h3">Reports</Txt>
          <Row gap={space.sm} wrap>
            <Button testID="pdf-summary" title="Examination report (PDF)" icon="file" size="sm" loading={pdfBusy === 'summary'} onPress={() => void pdf('summary')} />
            <Button testID="pdf-answers" title="Answer review (PDF)" icon="download" size="sm" variant="secondary" loading={pdfBusy === 'answers'} onPress={() => void pdf('answers')} />
          </Row>
        </Row>
        {pdfMsg ? <Txt variant="small" color="textMuted">{pdfMsg}</Txt> : null}
        <Txt variant="small" color="textMuted">Includes subject scores, weighted score, topic performance, a study plan and explanations of your most common mistakes.</Txt>
      </Card>

      {report.topics.length ? (
        <Card style={{ gap: space.sm }}>
          <Txt variant="h3">Topic performance & study plan</Txt>
          <DataTable columns={[{ key: 't', label: 'Topic', flex: 3 }, { key: 'c', label: 'Correct', align: 'right' }, { key: 'p', label: 'Score', align: 'right' }]} rows={report.topics.map((t) => ({ t: t.name, c: `${t.correct}/${t.total}`, p: `${t.pct.toFixed(0)}%` }))} />
          {report.studyPlan.map((s, i) => (
            <Txt key={i} variant="small">{s}</Txt>
          ))}
          {report.commonMistakes.slice(0, 3).map((m) => (
            <Row key={m.category} align="flex-start" gap={8}>
              <Icon name="mistakes" size={16} color={colors.warning} />
              <Txt variant="small" style={{ flex: 1 }}><Txt variant="smallStrong">{m.label} ({m.count}): </Txt>{m.explanation}</Txt>
            </Row>
          ))}
        </Card>
      ) : null}

      {done.length ? (
        <>
          <SectionTitle title="Answer review" />
          <Txt variant="small" color="textMuted">Correct answers and complete solutions are now unlocked. Use “Explain my answer” for a personalized AI teacher explanation.</Txt>
          {done.length > 1 ? <Segmented value={active?.id ?? ''} onChange={setTab} options={done.map((x) => ({ value: x.id, label: SUBJECT_MAP[x.subject].shortName }))} /> : null}
          <Row gap={space.sm} wrap>
            {(['incorrect', 'unanswered', 'marked', 'correct', 'all'] as Filter[]).map((f) => (
              <Chip key={f} testID={`filter-${f}`} label={f[0].toUpperCase() + f.slice(1)} selected={filter === f} onPress={() => setFilter(f)} />
            ))}
          </Row>
          {reviewItems.length === 0 ? <EmptyState icon="check" title="Nothing here" message="No questions match this filter." /> : null}
          {reviewItems.map(({ i, q, a }) => {
            const sel = a?.selected ?? null;
            const isOpen = open === q.id;
            return (
              <Card key={q.id} style={{ gap: space.md }} testID={`review-${i + 1}`}>
                <Row justify="space-between" align="flex-start">
                  <Badge label={sel == null ? 'Unanswered' : sel === q.correct ? 'Correct' : 'Incorrect'} tone={sel == null ? 'warning' : sel === q.correct ? 'success' : 'danger'} />
                  <Txt variant="caption" color="textMuted">{topicName(q.topic)}</Txt>
                </Row>
                <QuestionStem q={q} number={i + 1} />
                <Col gap={6}>
                  {q.choices.map((c) => (
                    <ChoiceButton key={c.label} label={c.label} text={c.text} disabled state={c.label === q.correct ? 'correct' : c.label === sel ? 'wrong' : 'dim'} />
                  ))}
                </Col>
                <Row gap={space.sm} wrap>
                  <Button title={isOpen ? 'Hide solution' : 'Show solution'} size="sm" variant="secondary" icon="book" onPress={() => setOpen(isOpen ? null : q.id)} />
                  <Button testID={`explain-${i + 1}`} title="Explain my answer (AI)" size="sm" icon="sparkles" onPress={() => router.navigate({ pathname: '/explain/[questionId]', params: { questionId: q.id, selected: sel ?? '' } })} />
                  <Button title="Ask the tutor" size="sm" variant="ghost" icon="tutor" onPress={() => router.dismissTo({ pathname: '/tutor', params: { questionId: q.id } })} />
                </Row>
                {isOpen ? (
                  <>
                    <QuestionMeta q={q} />
                    <SolutionPanel q={q} selected={sel} />
                  </>
                ) : null}
              </Card>
            );
          })}
        </>
      ) : null}
    </Screen>
  );
}
