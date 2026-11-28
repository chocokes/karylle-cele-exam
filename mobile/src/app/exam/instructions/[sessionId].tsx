import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { SUBJECT_MAP, formatDuration } from '@karylle/shared';
import { Badge, Button, Card, Col, Dialog, EmptyState, Icon, Row, Screen, Txt } from '@/components/ui';
import { startSession, useData } from '@/database/store';
import { useLayout } from '@/hooks/useLayout';
import { useTheme } from '@/theme/ThemeProvider';
import { space } from '@/theme/tokens';

const RULES = [
  'The timer starts when you press Start and keeps running even if you minimize or close the app, refresh the browser or restart the device.',
  'When time expires, the session is submitted automatically.',
  'No AI assistance, solutions, hints, answer checking or formula explanations are available during the examination.',
  'Each question has four choices. Answers are saved automatically on this device and synced when online.',
  'You may move between questions, use the navigator and mark questions for review before submitting.',
  'Results, correct answers, explanations and AI tutoring unlock after you submit.',
];

export default function Instructions() {
  const { sessionId } = useLocalSearchParams<{ sessionId: string }>();
  const sess = useData((s) => s.sessions[sessionId]);
  const { colors } = useTheme();
  const l = useLayout();
  const [confirm, setConfirm] = useState(false);
  if (!sess) return <Screen title="Instructions"><EmptyState title="Session not found" /></Screen>;
  const def = SUBJECT_MAP[sess.subject];
  const begin = async () => {
    setConfirm(false);
    await startSession(sessionId); // status changes → <Redirect> below opens the timed session
  };
  if (sess.status !== 'not_started') return <Redirect href={{ pathname: '/exam/session/[sessionId]', params: { sessionId } }} />;
  return (
    <Screen testID="instructions-screen" overline={`${def.dayLabel} · ${def.timeWindowLabel}`} title={def.name} subtitle={`${formatDuration(def.durationMinutes)} · ${sess.questionIds.length} questions · subject weight ${def.weightPercent}%`} onBack={() => router.back()} maxWidth={860}>
      <Card style={{ gap: space.md }}>
        <Row justify="space-between" wrap>
          <Txt variant="h3">Examination instructions</Txt>
          <Badge label="NO AI DURING THE EXAM" tone="warning" icon="lock" />
        </Row>
        <Col gap={10}>
          {RULES.map((r, i) => (
            <Row key={i} align="flex-start" gap={10}>
              <Icon name="check" size={18} color={colors.accentText} strokeWidth={2.4} />
              <Txt style={{ flex: 1 }}>{r}</Txt>
            </Row>
          ))}
        </Col>
        {!l.isPhone ? (
          <Card tone="alt" style={{ gap: 4 }}>
            <Row gap={8}>
              <Icon name="keyboard" size={18} color={colors.textMuted} />
              <Txt variant="smallStrong">Keyboard shortcuts</Txt>
            </Row>
            <Txt variant="small" color="textMuted">A–D or 1–4 select a choice · ← → previous/next · M mark for review · N toggle navigator · Ctrl/⌘+Enter submit</Txt>
          </Card>
        ) : null}
        <Txt variant="caption" color="textMuted">All items are ORIGINAL AI-GENERATED PRACTICE QUESTIONS. The score is a simulator estimate, not an official PRC rating.</Txt>
        <Button testID="start-exam" title="Start examination" size="lg" variant="accent" icon="play" onPress={() => setConfirm(true)} full={l.isPhone} />
      </Card>
      <Dialog
        visible={confirm}
        onClose={() => setConfirm(false)}
        title="Start the timer?"
        testID="confirm-start"
        actions={
          <>
            <Button title="Not yet" variant="secondary" onPress={() => setConfirm(false)} />
            <Button testID="confirm-start-yes" title={`Start ${formatDuration(def.durationMinutes)}`} variant="accent" onPress={begin} />
          </>
        }
      >
        <Txt>Once started, the {formatDuration(def.durationMinutes)} countdown cannot be paused.</Txt>
      </Dialog>
    </Screen>
  );
}
