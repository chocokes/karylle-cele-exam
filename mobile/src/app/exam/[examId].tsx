import { router, useLocalSearchParams } from 'expo-router';
import { View } from 'react-native';
import { SUBJECT_MAP, formatClock, formatDuration, remainingSeconds } from '@karylle/shared';
import { Badge, Button, Card, Col, EmptyState, Grid, Row, Screen, Txt } from '@/components/ui';
import { deleteExam, liveValues, useData } from '@/database/store';
import { useNow } from '@/hooks/useNow';
import { useTheme } from '@/theme/ThemeProvider';
import { space } from '@/theme/tokens';

/** Examination overview: the sessions of a full board or subject simulation. */
export default function ExamOverview() {
  const { examId } = useLocalSearchParams<{ examId: string }>();
  const exam = useData((s) => s.exams[examId]);
  const sessionsMap = useData((s) => s.sessions);
  const { subject } = useTheme();
  const now = useNow(1000);
  if (!exam || exam._deleted) {
    return (
      <Screen title="Examination" onBack={() => router.dismissTo('/board')}>
        <EmptyState title="Examination not found" message="It may have been deleted on another device." />
      </Screen>
    );
  }
  const sessions = liveValues(sessionsMap).filter((x) => x.examId === examId).sort((a, b) => a.position - b.position);
  const allDone = sessions.every((x) => x.status === 'submitted' || x.status === 'auto_submitted');
  return (
    <Screen testID="exam-overview" overline={exam.kind === 'full_board' ? 'Full board simulation' : 'Subject simulation'} title={exam.title} subtitle={`${exam.questionsPerSession} questions per session (simulator configuration) · created ${new Date(exam.createdAt).toLocaleString()}`} onBack={() => router.dismissTo('/board')}>
      <Grid minItemWidth={280} columns={3}>
        {sessions.map((sess) => {
          const def = SUBJECT_MAP[sess.subject];
          const done = sess.status === 'submitted' || sess.status === 'auto_submitted';
          const rem = remainingSeconds(sess, now);
          return (
            <Card key={sess.id} style={{ gap: space.sm, minHeight: 230 }} testID={`session-card-${sess.subject}`}>
              <Row gap={8}>
                <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: subject[sess.subject] }} />
                <Txt variant="caption" color="textMuted">{def.dayLabel.toUpperCase()} · {def.timeWindowLabel}</Txt>
              </Row>
              <Txt variant="h3">{def.name}</Txt>
              <Txt variant="small" color="textMuted">{formatDuration(def.durationMinutes)} · {sess.questionIds.length} questions · weight {def.weightPercent}%</Txt>
              {done ? (
                <Badge label={`${sess.status === 'auto_submitted' ? 'Auto-submitted' : 'Submitted'} · ${sess.result?.scorePercent ?? 0}%`} tone="success" icon="check" />
              ) : sess.status === 'in_progress' ? (
                <Badge label={`In progress · ${formatClock(rem)} left`} tone="warning" icon="history" />
              ) : (
                <Badge label="Not started" />
              )}
              <View style={{ flex: 1 }} />
              {done ? (
                <Button title="View results" variant="secondary" onPress={() => router.navigate({ pathname: '/exam/results/[examId]', params: { examId } })} full />
              ) : sess.status === 'in_progress' ? (
                <Button testID={`resume-${sess.subject}`} title="Resume examination" icon="play" onPress={() => router.navigate({ pathname: '/exam/session/[sessionId]', params: { sessionId: sess.id } })} full />
              ) : (
                <Button testID={`instructions-${sess.subject}`} title="Read instructions & start" icon="play" onPress={() => router.navigate({ pathname: '/exam/instructions/[sessionId]', params: { sessionId: sess.id } })} full />
              )}
            </Card>
          );
        })}
      </Grid>
      <Col gap={space.sm}>
        {allDone ? <Button title="Open full results" variant="accent" onPress={() => router.navigate({ pathname: '/exam/results/[examId]', params: { examId } })} /> : null}
        <Row gap={space.sm}>
          <Button title="Delete this examination" variant="ghost" icon="trash" onPress={async () => { await deleteExam(examId); router.dismissTo('/board'); }} />
        </Row>
      </Col>
    </Screen>
  );
}
