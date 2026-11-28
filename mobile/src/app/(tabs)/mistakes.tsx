import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { View } from 'react-native';
import { MISTAKE_LABELS, getTopic, mistakeSummary, richToPlain, similarTemplateQuestion, topicName, type Question } from '@karylle/shared';
import { Badge, Banner, Button, Card, Col, EmptyState, Grid, Icon, Row, Screen, SectionTitle, StatTile, Txt } from '@/components/ui';
import { createPractice, useData } from '@/database/store';
import { useAnalytics } from '@/hooks/useAnalytics';
import { nowIso } from '@/services/clock';
import { useTheme } from '@/theme/ThemeProvider';
import { space } from '@/theme/tokens';

const TIPS: Record<string, string> = {
  conceptual: 'Revisit the theory and definitions before drilling more problems.',
  wrong_formula: 'Before substituting, write which case applies (supports, loading, flow regime) and its formula.',
  arithmetic: 'Re-check the last two steps and estimate the magnitude before choosing.',
  unit_conversion: 'Convert to one consistent system first: N–mm–MPa or kN–m–kPa.',
  assumption: 'Underline support conditions, given coefficients and code assumptions in the problem.',
  misinterpretation: 'Identify exactly which quantity is asked (reaction vs moment, strain vs elongation).',
};

export default function Mistakes() {
  const { colors } = useTheme();
  const a = useAnalytics();
  const questions = useData((s) => s.questions);
  const [showMastered, setShowMastered] = useState(false);
  const open = a.openMistakes;
  const mastered = a.mistakes.filter((m) => m.mastered);
  const summary = mistakeSummary(a.mistakes);
  const weakest = useMemo(() => {
    const practiced = a.topicStats.filter((t) => t.answered >= 2);
    return practiced.sort((x, y) => x.accuracy - y.accuracy)[0] ?? null;
  }, [a.topicStats]);
  const byTopic = useMemo(() => {
    const m = new Map<string, typeof open>();
    for (const x of open) {
      if (!m.has(x.topic)) m.set(x.topic, []);
      m.get(x.topic)!.push(x);
    }
    return [...m.entries()].sort((p, q) => q[1].length - p[1].length);
  }, [open]);

  const retry = async (qs: Question[], title = 'mistakes') => {
    if (!qs.length) return;
    const att = await createPractice({ subject: qs.every((q) => q.subject === qs[0].subject) ? qs[0].subject : null, difficulty: null, types: [], topics: [], count: qs.length, mode: title === 'mastery' ? 'mastery' : 'mistakes', questions: qs });
    router.navigate({ pathname: '/practice/[attemptId]', params: { attemptId: att.id } });
  };

  const similarSet = (qs: Question[]) => qs.map((q) => similarTemplateQuestion(q, Math.floor(Math.random() * 1e9), nowIso()) ?? q);

  return (
    <Screen testID="mistakes-screen" overline="Personalized learning" title="Learn From My Mistakes" subtitle="Every wrong answer is categorized so you can fix the cause, not just the symptom.">
      <Grid columns={3} gap={space.md} minItemWidth={160}>
        <StatTile label="Open mistakes" value={String(open.length)} icon="mistakes" />
        <StatTile label="Mastered" value={String(mastered.length)} icon="check" hint="2 correct in a row" />
        <StatTile label="Top cause" value={summary[0] ? summary[0].label.split(' ')[0] : '—'} hint={summary[0]?.label} icon="target" />
      </Grid>

      {open.length === 0 ? (
        <EmptyState icon="check" title="No open mistakes" message="Wrong answers from practice and examinations will appear here with their likely cause and a path to mastery." action={<Button title="Start practice" onPress={() => router.navigate('/practice')} />} />
      ) : null}

      {weakest && weakest.accuracy < 85 ? (
        <Card tone="navy" style={{ gap: space.sm }} testID="weakest-topic">
          <Txt variant="overline" style={{ color: '#7FE3F5' }}>Your weakest topic</Txt>
          <Txt variant="h2" style={{ color: '#fff' }}>{weakest.name} — {weakest.accuracy}%</Txt>
          <Txt variant="small" style={{ color: '#B9C9DE' }}>{getTopic(weakest.topic)?.scope}</Txt>
          <Txt variant="smallStrong" style={{ color: '#fff' }}>Recommended:</Txt>
          <Txt variant="small" style={{ color: '#E6EEF8' }}>1. Review the formulas and worked examples for {weakest.name}.</Txt>
          <Txt variant="small" style={{ color: '#E6EEF8' }}>2. Re-solve your missed {weakest.name} questions.</Txt>
          <Txt variant="small" style={{ color: '#E6EEF8' }}>3. Practice 10 targeted problems with new values.</Txt>
          <Txt variant="small" style={{ color: '#E6EEF8' }}>4. Complete a five-question mastery test.</Txt>
          <Row gap={space.sm} wrap>
            <Button title="Formulas" variant="secondary" size="sm" icon="formula" onPress={() => router.navigate({ pathname: '/formulas', params: { topic: weakest.topic } })} />
            <Button title="Practice 10" variant="secondary" size="sm" icon="practice" onPress={() => router.navigate({ pathname: '/practice', params: { subject: weakest.subject, topic: weakest.topic, count: '10' } })} />
            <Button testID="mastery-test" title="5-question mastery test" variant="accent" size="sm" icon="target" onPress={() => router.navigate({ pathname: '/practice', params: { subject: weakest.subject, topic: weakest.topic, count: '5', mode: 'mastery' } })} />
          </Row>
        </Card>
      ) : null}

      {summary.length ? (
        <Card style={{ gap: space.sm }}>
          <Txt variant="h3">Why you are missing questions</Txt>
          {summary.map((s) => (
            <Row key={s.category} align="flex-start" gap={10} style={{ paddingVertical: 4 }}>
              <Badge label={String(s.count)} tone="danger" />
              <View style={{ flex: 1 }}>
                <Txt variant="bodyStrong">{s.label}</Txt>
                <Txt variant="small" color="textMuted">{TIPS[s.category]}</Txt>
              </View>
            </Row>
          ))}
        </Card>
      ) : null}

      {open.length ? (
        <Row gap={space.sm} wrap>
          <Button testID="retry-all" title={`Re-try all ${open.length}`} icon="refresh" onPress={() => void retry(open.map((m) => questions[m.questionId]).filter(Boolean))} />
          <Button title="Similar questions (new values)" icon="calculator" variant="secondary" onPress={() => void retry(similarSet(open.map((m) => questions[m.questionId]).filter(Boolean)))} />
        </Row>
      ) : null}

      {byTopic.map(([topic, items]) => (
        <View key={topic} style={{ gap: space.sm }}>
          <SectionTitle title={`${topicName(topic)} (${items.length})`} action={<Button title="Practice topic" size="sm" variant="ghost" onPress={() => void retry(items.map((m) => questions[m.questionId]).filter(Boolean))} />} />
          {items.map((m) => {
            const q = questions[m.questionId];
            if (!q) return null;
            const chosen = q.choices.find((c) => c.label === m.lastSelected);
            return (
              <Card key={m.id} style={{ gap: 6 }} testID="mistake-item">
                <Row gap={6} wrap>
                  <Badge label={MISTAKE_LABELS[m.category]} tone="danger" icon="mistakes" />
                  <Badge label={`Missed ${m.occurrences}×`} />
                  {m.correctStreak ? <Badge label={`${m.correctStreak}/2 toward mastery`} tone="success" /> : null}
                </Row>
                <Txt numberOfLines={3}>{richToPlain(q.stem)}</Txt>
                <Txt variant="small" color="textMuted">
                  Your answer: {m.lastSelected ? `${m.lastSelected}. ${richToPlain(chosen?.text ?? '')}` : 'unanswered'} · Correct: {q.correct}
                </Txt>
                {chosen?.rationale && !chosen.isCorrect ? <Txt variant="small">{richToPlain(chosen.rationale)}</Txt> : null}
                <Row gap={space.sm} wrap>
                  <Button title="Re-try" size="sm" icon="refresh" onPress={() => void retry([q])} />
                  <Button title="Explain" size="sm" variant="secondary" icon="sparkles" onPress={() => router.navigate({ pathname: '/explain/[questionId]', params: { questionId: q.id, selected: m.lastSelected ?? '' } })} />
                  {q.templateId ? <Button title="Similar" size="sm" variant="ghost" icon="calculator" onPress={() => void retry(similarSet([q]))} /> : null}
                </Row>
              </Card>
            );
          })}
        </View>
      ))}

      {mastered.length ? (
        <Card style={{ gap: space.sm }}>
          <Row justify="space-between">
            <Row gap={8}>
              <Icon name="check" size={18} color={colors.success} />
              <Txt variant="h3">Mastered ({mastered.length})</Txt>
            </Row>
            <Button title={showMastered ? 'Hide' : 'Show'} size="sm" variant="ghost" onPress={() => setShowMastered(!showMastered)} />
          </Row>
          {showMastered ? mastered.map((m) => <Txt key={m.id} variant="small" numberOfLines={2}>• {richToPlain(questions[m.questionId]?.stem ?? m.questionId)}</Txt>) : null}
        </Card>
      ) : null}
      {open.length > 0 ? <Banner tone="info" message="A question counts as mastered after you answer it correctly twice in a row." /> : null}
    </Screen>
  );
}
