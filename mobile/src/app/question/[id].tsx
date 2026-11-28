import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { similarTemplateQuestion, type ChoiceLabel } from '@karylle/shared';
import { ChoiceButton, QuestionMeta, QuestionStem, SolutionPanel } from '@/components/exam/QuestionParts';
import { Banner, Button, Card, Col, EmptyState, IconButton, Row, Screen, Txt } from '@/components/ui';
import { createPractice, isBookmarked, putQuestions, toggleBookmark, useData } from '@/database/store';
import { useOnline } from '@/hooks/useOnline';
import { reviewQuestion, verifyQuestion } from '@/services/ai';
import { ApiError } from '@/services/api';
import { nowIso } from '@/services/clock';
import { useSession } from '@/services/session';
import { space } from '@/theme/tokens';

/** Question detail from the bank: try it, reveal the solution, verify with Gemini, or review it. */
export default function QuestionDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const q = useData((s) => s.questions[id]);
  useData((s) => s.bookmarks);
  const { online } = useOnline();
  const status = useSession((s) => s.status);
  const [picked, setPicked] = useState<ChoiceLabel | null>(null);
  const [reveal, setReveal] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ tone: 'success' | 'danger' | 'info'; text: string } | null>(null);
  if (!q) return <Screen title="Question" onBack={() => router.back()}><EmptyState title="Question not found" /></Screen>;
  const canAi = online && status === 'signedIn';
  const shown = reveal || picked != null;

  const verify = async () => {
    setBusy('verify');
    setMsg(null);
    try {
      const r = await verifyQuestion(q.id);
      setMsg({ tone: r.validation.status === 'verified' ? 'success' : 'info', text: `Gemini result: ${r.validation.status}. ${r.validation.notes ?? ''}` });
    } catch (e) {
      setMsg({ tone: 'danger', text: (e as ApiError).message });
    } finally {
      setBusy(null);
    }
  };

  const review = async (decision: 'verified' | 'rejected' | 'needs_review') => {
    setBusy(decision);
    try {
      await reviewQuestion(q.id, decision);
      setMsg({ tone: 'success', text: q.ownerId ? `Marked as ${decision.replace('_', ' ')}.` : 'Review recorded (shared questions keep their server status).' });
    } catch (e) {
      setMsg({ tone: 'danger', text: (e as ApiError).message });
    } finally {
      setBusy(null);
    }
  };

  const practice = async () => {
    const att = await createPractice({ subject: q.subject, difficulty: null, types: [], topics: [], count: 1, mode: 'topic', questions: [q] });
    router.navigate({ pathname: '/practice/[attemptId]', params: { attemptId: att.id } });
  };

  const similar = async () => {
    const s = similarTemplateQuestion(q, Math.floor(Date.now() % 1e9), nowIso());
    if (!s) return setMsg({ tone: 'info', text: 'Similar questions for AI items are available from Practice (needs internet).' });
    await putQuestions([s]);
    router.replace({ pathname: '/question/[id]', params: { id: s.id } });
  };

  return (
    <Screen testID="question-detail" overline="Question bank" title={q.subtopic} onBack={() => router.back()} maxWidth={900} right={<IconButton icon="bookmark" label="Bookmark" active={isBookmarked(q.id)} onPress={() => void toggleBookmark(q.id)} />}>
      <Card style={{ gap: space.lg }}>
        <QuestionMeta q={q} />
        <QuestionStem q={q} />
        <Col gap={space.sm}>
          {q.choices.map((c) => (
            <ChoiceButton key={c.label} testID={`choice-${c.label}`} label={c.label} text={c.text} disabled={shown} onPress={() => setPicked(c.label)} state={!shown ? 'idle' : c.label === q.correct ? 'correct' : c.label === picked ? 'wrong' : 'dim'} />
          ))}
        </Col>
        <Row gap={space.sm} wrap>
          {!shown ? <Button testID="reveal" title="Reveal answer & solution" variant="secondary" icon="eye" onPress={() => setReveal(true)} /> : null}
          <Button title="Practice this question" icon="practice" variant="secondary" onPress={() => void practice()} />
          {q.templateId ? <Button title="Similar question (new values)" icon="refresh" variant="secondary" onPress={() => void similar()} /> : null}
          {shown ? <Button title="AI explanation" icon="sparkles" onPress={() => router.navigate({ pathname: '/explain/[questionId]', params: { questionId: q.id, selected: picked ?? '' } })} /> : null}
        </Row>
      </Card>
      {shown ? (
        <Card>
          <SolutionPanel q={q} selected={picked} />
        </Card>
      ) : null}
      <Card style={{ gap: space.sm }}>
        <Txt variant="h3">Verification</Txt>
        <Txt variant="small" color="textMuted">
          Status: {q.validation.status} · deterministic check: {q.validation.deterministic} · Gemini: {q.validation.gemini}
        </Txt>
        {q.validation.notes ? <Txt variant="small">{q.validation.notes}</Txt> : null}
        {msg ? <Banner tone={msg.tone} message={msg.text} /> : null}
        <Row gap={space.sm} wrap>
          <Button title="Verify with Gemini" icon="shield" size="sm" loading={busy === 'verify'} disabled={!canAi || q.origin === 'template'} onPress={() => void verify()} />
          {q.validation.status !== 'verified' && q.validation.status !== 'verified_deterministic' ? (
            <>
              <Button title="Mark verified" size="sm" variant="secondary" loading={busy === 'verified'} disabled={!canAi} onPress={() => void review('verified')} />
              <Button title="Reject" size="sm" variant="secondary" loading={busy === 'rejected'} disabled={!canAi} onPress={() => void review('rejected')} />
            </>
          ) : null}
        </Row>
        {q.origin === 'template' ? <Txt variant="caption" color="textMuted">Template questions are verified by the app’s deterministic calculator.</Txt> : null}
      </Card>
    </Screen>
  );
}
