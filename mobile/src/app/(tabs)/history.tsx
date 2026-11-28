import { router } from 'expo-router';
import { useState } from 'react';
import { SUBJECT_MAP } from '@karylle/shared';
import { Badge, Card, EmptyState, Icon, ListRow, Row, Screen, Segmented, Txt } from '@/components/ui';
import { liveValues, useData } from '@/database/store';
import { useTheme } from '@/theme/ThemeProvider';
import { space } from '@/theme/tokens';

export default function History() {
  const { colors } = useTheme();
  const exams = useData((s) => s.exams);
  const sessions = useData((s) => s.sessions);
  const attempts = useData((s) => s.attempts);
  const [tab, setTab] = useState<'exams' | 'practice'>('exams');
  const examList = liveValues(exams).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const practiceList = liveValues(attempts).sort((a, b) => b.startedAt.localeCompare(a.startedAt));
  return (
    <Screen testID="history-screen" overline="Synced across devices" title="Examination History" subtitle="Every board simulation and practice session, on all your devices.">
      <Segmented value={tab} onChange={setTab} options={[{ value: 'exams', label: `Simulations (${examList.length})` }, { value: 'practice', label: `Practice (${practiceList.length})` }]} />
      {tab === 'exams' ? (
        examList.length ? (
          <Card style={{ gap: 2 }}>
            {examList.map((e) => {
              const ss = liveValues(sessions).filter((s) => s.examId === e.id).sort((a, b) => a.position - b.position);
              const scores = ss.map((s) => `${s.subject} ${s.result ? `${s.result.scorePercent}%` : s.status === 'in_progress' ? '…' : '—'}`).join(' · ');
              return (
                <ListRow
                  key={e.id}
                  testID="history-exam"
                  title={e.title}
                  subtitle={`${new Date(e.createdAt).toLocaleString()} · ${scores}${e.result?.weightedScore != null ? ` · weighted ${e.result.weightedScore}%` : ''}`}
                  left={<Icon name="exam" size={20} color={colors.accentText} />}
                  right={<Badge label={e.status === 'completed' ? 'Completed' : e.status === 'in_progress' ? 'In progress' : 'Not started'} tone={e.status === 'completed' ? 'success' : e.status === 'in_progress' ? 'warning' : 'neutral'} />}
                  onPress={() => router.navigate({ pathname: e.status === 'completed' ? '/exam/results/[examId]' : '/exam/[examId]', params: { examId: e.id } })}
                />
              );
            })}
          </Card>
        ) : (
          <EmptyState icon="exam" title="No simulations yet" message="Start a full or subject simulation from Board Simulation." />
        )
      ) : practiceList.length ? (
        <Card style={{ gap: 2 }}>
          {practiceList.map((p) => {
            const correct = p.answers.filter((a) => a.correct).length;
            return (
              <ListRow
                key={p.id}
                title={`${p.mode === 'mastery' ? 'Mastery test' : p.mode === 'mistakes' ? 'Mistake review' : 'Practice'} · ${p.subject ? SUBJECT_MAP[p.subject].shortName : 'Mixed'}`}
                subtitle={`${new Date(p.startedAt).toLocaleString()} · ${correct}/${p.answers.length} correct of ${p.questionIds.length}`}
                left={<Icon name="practice" size={20} color={colors.accentText} />}
                right={<Txt variant="smallStrong">{p.answers.length ? `${Math.round((correct / p.answers.length) * 100)}%` : '—'}</Txt>}
                onPress={() => router.navigate({ pathname: '/practice/[attemptId]', params: { attemptId: p.id } })}
              />
            );
          })}
        </Card>
      ) : (
        <EmptyState icon="practice" title="No practice yet" />
      )}
      <Row gap={space.sm}>
        <Txt variant="caption" color="textMuted">Scores are simulator estimates, not official PRC ratings.</Txt>
      </Row>
    </Screen>
  );
}
