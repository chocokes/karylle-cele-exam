import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { View } from 'react-native';
import {
  AI_QUESTION_LABEL,
  CHOICE_LABELS,
  MISTAKE_LABELS,
  SUBJECT_MAP,
  classifyMistake,
  deterministicUuid,
  questionContentHash,
  similarTemplateQuestion,
  topicName,
  type ChoiceLabel,
  type Question,
} from '@karylle/shared';
import { DataTable } from '@/components/charts/Charts';
import { AiExplanationPanel } from '@/components/exam/AiExplanationPanel';
import { ChoiceButton, QuestionMeta, QuestionStem } from '@/components/exam/QuestionParts';
import { Badge, Banner, Button, Card, Col, EmptyState, IconButton, ProgressBar, Row, Screen, Txt } from '@/components/ui';
import { addQuestionToPractice, answerPractice, finishPractice, isBookmarked, toggleBookmark, useData } from '@/database/store';
import { useKeyboardShortcuts } from '@/hooks/useKeyboard';
import { useLayout } from '@/hooks/useLayout';
import { useOnline } from '@/hooks/useOnline';
import { similarQuestions } from '@/services/ai';
import { nowIso, nowMs } from '@/services/clock';
import { useSession } from '@/services/session';
import { useTheme } from '@/theme/ThemeProvider';
import { fonts, space } from '@/theme/tokens';

export default function PracticeSession() {
  const { attemptId } = useLocalSearchParams<{ attemptId: string }>();
  const att = useData((s) => s.attempts[attemptId]);
  const questions = useData((s) => s.questions);
  useData((s) => s.bookmarks);
  const { colors } = useTheme();
  const l = useLayout();
  const { online } = useOnline();
  const status = useSession((s) => s.status);
  const firstOpen = att ? Math.min(att.answers.length, att.questionIds.length - 1) : 0;
  const [index, setIndex] = useState(firstOpen);
  const [pending, setPending] = useState<ChoiceLabel | null>(null);
  const [similarBusy, setSimilarBusy] = useState(false);
  const [similarMsg, setSimilarMsg] = useState<string | null>(null);
  const startedAt = useRef(nowMs());

  const qid = att?.questionIds[index];
  const q = qid ? questions[qid] : undefined;
  const answered = att?.answers.find((a) => a.questionId === qid);
  const showSummary = !!att && att.status === 'completed' && index >= att.questionIds.length - 1 && !!answered;
  const [summaryMode, setSummaryMode] = useState(false);

  useEffect(() => {
    startedAt.current = nowMs();
    setPending(null);
    setSimilarMsg(null);
  }, [qid]);

  const submit = async (label: ChoiceLabel) => {
    if (!att || !qid || answered) return;
    setPending(label);
    await answerPractice(attemptId, qid, label, (nowMs() - startedAt.current) / 1000);
  };

  const next = () => {
    if (!att) return;
    if (index < att.questionIds.length - 1) setIndex(index + 1);
    else setSummaryMode(true);
  };

  const practiceSimilar = async () => {
    if (!q || !att) return;
    setSimilarBusy(true);
    setSimilarMsg(null);
    try {
      let sq: Question | null = null;
      if (q.templateId) sq = similarTemplateQuestion(q, Math.floor(nowMs() % 1_000_000_000), nowIso());
      else if (online && status === 'signedIn') sq = (await similarQuestions(q, 1)).questions[0] ?? null;
      if (!sq) throw new Error(online ? 'Could not create a similar question.' : 'Similar AI questions need internet. Template-based questions work offline.');
      await addQuestionToPractice(attemptId, sq);
      setIndex(att.questionIds.length);
    } catch (e) {
      setSimilarMsg((e as Error).message);
    } finally {
      setSimilarBusy(false);
    }
  };

  const addAiSimilar = async (s: { stem: string; choices: string[]; correct_index: number; brief_solution: string }) => {
    if (!q || !att) return;
    const correct = CHOICE_LABELS[s.correct_index];
    const ts = nowIso();
    const nq: Question = {
      ...q,
      id: deterministicUuid(`ai-similar:${q.id}:${s.stem}`),
      stem: s.stem,
      choices: s.choices.map((text, i) => ({ label: CHOICE_LABELS[i], text, isCorrect: i === s.correct_index, mistakeCategory: i === s.correct_index ? null : 'conceptual', rationale: i === s.correct_index ? 'Correct answer.' : null })),
      correct,
      solution: { steps: [s.brief_solution], finalAnswer: s.choices[s.correct_index] },
      explanation: s.brief_solution,
      commonMistakes: [],
      origin: 'groq',
      templateId: null,
      templateSeed: null,
      verificationExpression: null,
      validation: { status: 'pending', deterministic: 'not_run', gemini: 'not_run', notes: 'Similar question from an AI explanation (not independently verified).' },
      contentHash: questionContentHash(s.stem, s.choices),
      label: AI_QUESTION_LABEL,
      createdAt: ts,
      updatedAt: ts,
    };
    await addQuestionToPractice(attemptId, nq);
    setIndex(att.questionIds.length);
  };

  const shortcuts: Record<string, () => void> = { Enter: () => answered && next(), ArrowRight: () => answered && next() };
  CHOICE_LABELS.forEach((c, i) => {
    shortcuts[c.toLowerCase()] = () => void submit(c);
    shortcuts[String(i + 1)] = () => void submit(c);
  });
  useKeyboardShortcuts(shortcuts, !!att && !summaryMode);

  const summary = useMemo(() => {
    if (!att) return null;
    const correct = att.answers.filter((a) => a.correct).length;
    const time = att.answers.reduce((s, a) => s + a.timeSpentSeconds, 0);
    const byTopic = new Map<string, { c: number; t: number }>();
    const cats = new Map<string, number>();
    for (const a of att.answers) {
      const qq = questions[a.questionId];
      if (!qq) continue;
      const e = byTopic.get(qq.topic) ?? { c: 0, t: 0 };
      e.t++;
      if (a.correct) e.c++;
      else {
        const cat = classifyMistake(qq, a.selected);
        cats.set(cat, (cats.get(cat) ?? 0) + 1);
      }
      byTopic.set(qq.topic, e);
    }
    return { correct, total: att.answers.length, time, byTopic, cats };
  }, [att, questions]);

  if (!att) return <Screen title="Practice" onBack={() => router.dismissTo('/practice')}><EmptyState title="Practice session not found" /></Screen>;

  if (summaryMode || (showSummary && index === att.questionIds.length - 1 && summaryMode)) {
    const s = summary!;
    const pct = s.total ? Math.round((s.correct / s.total) * 100) : 0;
    return (
      <Screen testID="practice-summary" overline="Practice session summary" title={`${s.correct} / ${s.total} correct (${pct}%)`} subtitle={`${att.subject ? SUBJECT_MAP[att.subject].shortName : 'Mixed subjects'} · ${Math.round(s.time / 60)} min total · ${s.total ? Math.round(s.time / s.total) : 0}s per question`} onBack={() => router.dismissTo('/practice')}>
        <Card style={{ gap: space.md }}>
          <ProgressBar value={pct} color={pct >= 70 ? colors.success : pct >= 50 ? colors.warning : colors.danger} height={12} />
          <DataTable columns={[{ key: 't', label: 'Topic', flex: 3 }, { key: 'r', label: 'Correct', align: 'right' }]} rows={[...s.byTopic.entries()].map(([t, v]) => ({ t: topicName(t), r: `${v.c}/${v.t}` }))} />
          {[...s.cats.entries()].length ? (
            <Col gap={4}>
              <Txt variant="h3">Mistake patterns</Txt>
              {[...s.cats.entries()].map(([c, n]) => (
                <Txt key={c} variant="small">• {MISTAKE_LABELS[c as keyof typeof MISTAKE_LABELS]}: {n}</Txt>
              ))}
            </Col>
          ) : (
            <Banner tone="success" message="No mistakes in this session — excellent!" />
          )}
        </Card>
        <Row gap={space.sm} wrap>
          <Button testID="summary-review" title="Review answers" variant="secondary" onPress={() => { setSummaryMode(false); setIndex(0); }} />
          <Button title="Learn from my mistakes" icon="mistakes" variant="secondary" onPress={() => router.dismissTo('/mistakes')} />
          <Button testID="summary-new" title="New practice" icon="play" onPress={() => router.dismissTo('/practice')} />
        </Row>
      </Screen>
    );
  }

  if (!q) return <Screen title="Practice"><EmptyState title="Question unavailable" message="Sync this device to download the question." /></Screen>;
  const sel = answered ? answered.selected : pending;
  const done = att.answers.length;
  const bookmarked = isBookmarked(q.id);

  return (
    <Screen testID="practice-session" overline={`Practice · ${att.subject ? SUBJECT_MAP[att.subject].shortName : 'Mixed'}`} title={`Question ${index + 1} of ${att.questionIds.length}`} onBack={() => router.dismissTo('/practice')} maxWidth={l.isDesktop ? 1100 : 860}
      right={<IconButton testID="bookmark" icon="bookmark" label={bookmarked ? 'Remove bookmark' : 'Bookmark question'} active={bookmarked} onPress={() => void toggleBookmark(q.id)} />}>
      <ProgressBar value={(done / att.questionIds.length) * 100} />
      <View style={{ flexDirection: l.isDesktop && answered ? 'row' : 'column', gap: space.lg, alignItems: 'flex-start' }}>
        <Card style={{ gap: space.lg, flex: 1, width: l.isDesktop && answered ? undefined : '100%' }}>
          <QuestionMeta q={q} />
          <QuestionStem q={q} />
          <Col gap={space.sm}>
            {q.choices.map((c) => (
              <ChoiceButton
                key={c.label}
                testID={`choice-${c.label}`}
                label={c.label}
                text={c.text}
                disabled={!!answered}
                shortcut={!answered}
                onPress={() => void submit(c.label)}
                state={!answered ? (sel === c.label ? 'selected' : 'idle') : c.label === q.correct ? 'correct' : c.label === answered.selected ? 'wrong' : 'dim'}
              />
            ))}
          </Col>
          {answered ? (
            <Row gap={space.sm} wrap>
              <Badge label={answered.correct ? 'Correct' : 'Incorrect'} tone={answered.correct ? 'success' : 'danger'} icon={answered.correct ? 'check' : 'x'} />
              <Txt variant="caption" color="textMuted">{Math.round(answered.timeSpentSeconds)}s · est. {Math.round(q.estimatedTimeSeconds / 60) || 1} min</Txt>
            </Row>
          ) : (
            <Txt variant="small" color="textMuted">Choose an answer to see the explanation.</Txt>
          )}
          {answered ? (
            <Row gap={space.sm} wrap>
              {index > 0 ? <Button title="Previous" variant="secondary" icon="chevronLeft" onPress={() => setIndex(index - 1)} /> : null}
              <Button testID="practice-next" title={index < att.questionIds.length - 1 ? 'Next question' : 'Finish & see summary'} iconRight="chevronRight" onPress={() => { if (index >= att.questionIds.length - 1) void finishPractice(attemptId); next(); }} />
              <Button testID="practice-similar" title="Similar question" icon="refresh" variant="secondary" loading={similarBusy} onPress={() => void practiceSimilar()} />
            </Row>
          ) : null}
          {similarMsg ? <Txt variant="small" color="danger">{similarMsg}</Txt> : null}
        </Card>
        {answered ? (
          <View style={{ flex: l.isDesktop ? 1.1 : undefined, width: l.isDesktop ? undefined : '100%' }}>
            <AiExplanationPanel q={q} selected={answered.selected} onPracticeSimilar={(s) => void addAiSimilar(s)} />
          </View>
        ) : null}
      </View>
      {!answered && done > 0 && index === att.questionIds.length - 1 && att.answers.length === att.questionIds.length ? (
        <Button title="See summary" onPress={() => setSummaryMode(true)} />
      ) : null}
      <Txt variant="caption" color="textMuted" style={{ fontFamily: fonts.regular }}>Shortcuts: A–D / 1–4 to answer · Enter for next.</Txt>
    </Screen>
  );
}
