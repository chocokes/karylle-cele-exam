import { useMemo, useState } from 'react';
import { View } from 'react-native';
import { MASTERY_LABELS, SIMULATOR_DISCLAIMER, SUBJECTS, SUBJECT_MAP, weightedScore, type SubjectCode } from '@karylle/shared';
import { DataTable, HBarChart, LineChart, type LineSeries } from '@/components/charts/Charts';
import { Badge, Button, Card, Col, EmptyState, Grid, ProgressBar, Row, Screen, Segmented, StatTile, Txt } from '@/components/ui';
import { liveValues, useData } from '@/database/store';
import { useAnalytics } from '@/hooks/useAnalytics';
import { useLayout } from '@/hooks/useLayout';
import { openRecommendation } from '@/services/navigation';
import { useTheme } from '@/theme/ThemeProvider';
import { space } from '@/theme/tokens';

export default function Analytics() {
  const a = useAnalytics();
  const l = useLayout();
  const { colors, subject } = useTheme();
  const sessions = useData((s) => s.sessions);
  const attempts = useData((s) => s.attempts);
  const questions = useData((s) => s.questions);
  const [trendView, setTrendView] = useState<'chart' | 'table'>('chart');
  const [topicSubject, setTopicSubject] = useState<SubjectCode>('SAD');

  const totals = useMemo(() => {
    const correct = a.events.filter((e) => e.correct).length;
    const unanswered = a.events.filter((e) => e.unanswered).length;
    return { correct, incorrect: a.events.length - correct - unanswered, unanswered };
  }, [a.events]);

  // Score trend: one point per completed exam session or practice attempt, per subject (chronological).
  const trend = useMemo(() => {
    const pts: Record<SubjectCode, { at: string; y: number; label: string }[]> = { SAD: [], AMSTC: [], HGE: [] };
    for (const s of liveValues(sessions)) {
      if (s.result && (s.status === 'submitted' || s.status === 'auto_submitted')) pts[s.subject].push({ at: s.submittedAt ?? s.updatedAt, y: s.result.scorePercent, label: `Simulation · ${new Date(s.submittedAt ?? s.updatedAt).toLocaleDateString()}` });
    }
    for (const at of liveValues(attempts)) {
      if (at.status !== 'completed' || !at.answers.length) continue;
      const bySubj = new Map<SubjectCode, { c: number; t: number }>();
      for (const ans of at.answers) {
        const q = questions[ans.questionId];
        if (!q) continue;
        const e = bySubj.get(q.subject) ?? { c: 0, t: 0 };
        e.t++;
        if (ans.correct) e.c++;
        bySubj.set(q.subject, e);
      }
      for (const [code, v] of bySubj) pts[code].push({ at: at.completedAt ?? at.updatedAt, y: (v.c / v.t) * 100, label: `Practice · ${new Date(at.completedAt ?? at.updatedAt).toLocaleDateString()}` });
    }
    const series: LineSeries[] = SUBJECTS.map((s) => ({
      key: s.code,
      label: s.shortName,
      color: subject[s.code],
      points: pts[s.code].sort((x, y) => x.at.localeCompare(y.at)).slice(-20).map((p, i) => ({ x: i + 1, y: p.y, label: p.label })),
    })).filter((s) => s.points.length);
    return series;
  }, [sessions, attempts, questions, subject]);

  const latestFull = a.exams.find((e) => e.kind === 'full_board' && e.status === 'completed');
  const practiceWeighted = weightedScore(Object.fromEntries(a.subjectStats.map((s) => [s.subject, s.accuracy])) as any);
  const topics = a.topicStats.filter((t) => t.subject === topicSubject);
  const weakest = a.topicStats.filter((t) => t.answered > 0).sort((x, y) => x.accuracy - y.accuracy).slice(0, 5);

  return (
    <Screen testID="analytics-screen" overline="Performance" title="Analytics" subtitle={SIMULATOR_DISCLAIMER}>
      <Grid columns={l.isPhone ? 2 : 4} gap={space.md}>
        <StatTile label="Readiness" value={`${a.readiness.score.toFixed(0)}`} hint={a.readiness.label} icon="target" />
        <StatTile label="Weighted score" value={latestFull?.result?.weightedScore != null ? `${latestFull.result.weightedScore}%` : practiceWeighted != null ? `${practiceWeighted}%` : '—'} hint={latestFull ? 'Latest full simulation' : practiceWeighted != null ? 'All answers, weighted 35/35/30' : 'Needs all three subjects'} icon="analytics" />
        <StatTile label="Correct / incorrect" value={`${totals.correct} / ${totals.incorrect}`} hint={`${totals.unanswered} unanswered`} icon="check" />
        <StatTile label="Avg solving time" value={a.averageTimeSeconds ? `${a.averageTimeSeconds}s` : '—'} hint="per question" icon="history" />
      </Grid>

      {a.events.length === 0 ? <EmptyState icon="analytics" title="No data yet" message="Complete a practice session or a board simulation to see your analytics." /> : null}

      <View style={{ flexDirection: l.isDesktop ? 'row' : 'column', gap: space.lg }}>
        <Card style={{ flex: 1, gap: space.md }}>
          <Txt variant="h3">Subject comparison</Txt>
          <HBarChart testID="analytics-subject-bars" data={a.subjectStats.map((s) => ({ key: s.subject, label: SUBJECT_MAP[s.subject].shortName, value: s.accuracy, color: subject[s.subject], detail: `${s.correct}/${s.answered} correct` }))} />
          <DataTable
            columns={[{ key: 's', label: 'Subject', flex: 2 }, { key: 'w', label: 'Weight', align: 'right' }, { key: 'n', label: 'Answered', align: 'right' }, { key: 'a', label: 'Accuracy', align: 'right' }, { key: 'c', label: 'Coverage', align: 'right' }]}
            rows={a.subjectStats.map((s) => ({ s: SUBJECT_MAP[s.subject].shortName, w: `${SUBJECT_MAP[s.subject].weightPercent}%`, n: s.answered, a: s.accuracy == null ? '—' : `${s.accuracy}%`, c: `${s.topicsPracticed}/${s.topicsTotal}` }))}
          />
        </Card>
        <Card style={{ flex: 1.3, gap: space.md }}>
          <Row justify="space-between" wrap>
            <Txt variant="h3">Improvement over time</Txt>
            <Segmented value={trendView} onChange={setTrendView} options={[{ value: 'chart', label: 'Chart' }, { value: 'table', label: 'Table' }]} />
          </Row>
          {trend.length === 0 ? (
            <Txt variant="small" color="textMuted">Finish practice sessions or simulations to see your trend.</Txt>
          ) : trendView === 'chart' ? (
            <LineChart testID="trend-chart" series={trend} xLabel="Session" />
          ) : (
            <DataTable columns={[{ key: 's', label: 'Subject', flex: 2 }, { key: 'x', label: '#', align: 'right' }, { key: 'y', label: 'Score', align: 'right' }, { key: 'l', label: 'Source', flex: 2 }]} rows={trend.flatMap((s) => s.points.map((p) => ({ s: s.label, x: p.x, y: `${Math.round(p.y)}%`, l: p.label })))} />
          )}
        </Card>
      </View>

      <Card style={{ gap: space.md }}>
        <Row justify="space-between" wrap>
          <Txt variant="h3">Topic mastery</Txt>
          <Segmented value={topicSubject} onChange={setTopicSubject} options={SUBJECTS.map((s) => ({ value: s.code, label: l.isPhone ? s.code : s.shortName }))} />
        </Row>
        <Col gap={space.sm}>
          {topics.map((t) => (
            <View key={t.topic} style={{ gap: 4 }} testID={`mastery-${t.topic}`}>
              <Row justify="space-between" gap={space.sm}>
                <Txt variant="smallStrong" style={{ flex: 1 }} numberOfLines={2}>{t.name}</Txt>
                <Badge label={MASTERY_LABELS[t.mastery]} tone={t.mastery === 'mastered' ? 'success' : t.mastery === 'proficient' ? 'accent' : t.mastery === 'not_started' ? 'neutral' : 'warning'} />
                <Txt variant="small" color="textMuted" style={{ width: 92, textAlign: 'right' }}>{t.answered ? `${t.accuracy}% · ${t.answered}` : '—'}</Txt>
              </Row>
              <ProgressBar value={t.accuracy} color={colors.accent} height={6} />
            </View>
          ))}
        </Col>
      </Card>

      <View style={{ flexDirection: l.isDesktop ? 'row' : 'column', gap: space.lg }}>
        <Card style={{ flex: 1, gap: space.sm }}>
          <Txt variant="h3">Weakness analysis</Txt>
          {weakest.length === 0 ? <Txt variant="small" color="textMuted">No weak topics yet.</Txt> : null}
          {weakest.map((t) => (
            <Row key={t.topic} justify="space-between">
              <Txt variant="small" style={{ flex: 1 }}>{t.name} <Txt variant="caption" color="textMuted">({SUBJECT_MAP[t.subject].shortName})</Txt></Txt>
              <Txt variant="smallStrong" color={t.accuracy < 50 ? 'danger' : 'warning'}>{t.accuracy}%</Txt>
            </Row>
          ))}
        </Card>
        <Card style={{ flex: 1, gap: space.sm }}>
          <Txt variant="h3">Study recommendations</Txt>
          {a.recommendations.slice(0, 5).map((r) => (
            <Row key={r.id} justify="space-between" gap={space.sm}>
              <Txt variant="small" style={{ flex: 1 }}>{r.title}</Txt>
              <Button title="Go" size="sm" variant="secondary" onPress={() => openRecommendation(r)} />
            </Row>
          ))}
        </Card>
      </View>
    </Screen>
  );
}
