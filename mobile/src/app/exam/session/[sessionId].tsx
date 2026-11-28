import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BackHandler, Platform, Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CHOICE_LABELS, SUBJECT_MAP, answerRecordId, formatClock, remainingSeconds, type ChoiceLabel } from '@karylle/shared';
import { ChoiceButton, QuestionMeta, QuestionStem } from '@/components/exam/QuestionParts';
import { EngineeringGrid } from '@/components/illustrations/EngineeringGrid';
import { Button, Card, Col, Dialog, Icon, IconButton, Row, Txt } from '@/components/ui';
import { saveAnswer, setSessionIndex, submitSession, useData } from '@/database/store';
import { useKeyboardShortcuts } from '@/hooks/useKeyboard';
import { useLayout } from '@/hooks/useLayout';
import { useNow } from '@/hooks/useNow';
import { nowMs } from '@/services/clock';
import { useTheme } from '@/theme/ThemeProvider';
import { fonts, radius, space } from '@/theme/tokens';

/** Keeps the screen on during long sessions (best effort: browsers may refuse the wake lock). */
function KeepAwake() {
  useEffect(() => {
    let active = false;
    activateKeepAwakeAsync('cele-exam')
      .then(() => {
        active = true;
      })
      .catch(() => undefined);
    return () => {
      if (active) Promise.resolve(deactivateKeepAwake('cele-exam')).catch(() => undefined);
    };
  }, []);
  return null;
}

export default function ExamSession() {
  const { sessionId } = useLocalSearchParams<{ sessionId: string }>();
  const sess = useData((s) => s.sessions[sessionId]);
  const questions = useData((s) => s.questions);
  const answers = useData((s) => s.answers);
  const { colors, subject } = useTheme();
  const l = useLayout();
  const insets = useSafeAreaInsets();
  const now = useNow(500);
  const [index, setIndex] = useState(sess?.currentIndex ?? 0);
  const [navOpen, setNavOpen] = useState(false);
  const [infoOpen, setInfoOpen] = useState(false);
  const [confirmSubmit, setConfirmSubmit] = useState(false);
  const [leaveOpen, setLeaveOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const enteredAt = useRef(nowMs());
  const scrollRef = useRef<any>(null);

  const total = sess?.questionIds.length ?? 0;
  const qid = sess?.questionIds[index];
  const q = qid ? questions[qid] : undefined;
  const answerFor = useCallback((id: string) => answers[answerRecordId(sessionId, id)], [answers, sessionId]);
  const current = qid ? answerFor(qid) : undefined;
  const remaining = sess ? remainingSeconds(sess, now) : 0;
  const answeredCount = useMemo(() => (sess ? sess.questionIds.filter((id) => answerFor(id)?.selected != null).length : 0), [sess, answerFor]);
  const markedCount = useMemo(() => (sess ? sess.questionIds.filter((id) => answerFor(id)?.marked).length : 0), [sess, answerFor]);

  /** Adds the time spent on the current question before moving away. */
  const flushTime = useCallback(async () => {
    if (!qid) return;
    const spent = (nowMs() - enteredAt.current) / 1000;
    enteredAt.current = nowMs();
    if (spent > 0.5) await saveAnswer(sessionId, qid, { addTime: Math.min(spent, 3600) });
  }, [qid, sessionId]);

  const go = useCallback(
    async (i: number) => {
      if (!sess || i < 0 || i >= total || i === index) return;
      await flushTime();
      setIndex(i);
      setNavOpen(false);
      void setSessionIndex(sessionId, i);
      scrollRef.current?.scrollTo({ y: 0, animated: false });
    },
    [sess, total, index, flushTime, sessionId],
  );

  const choose = useCallback(
    async (label: ChoiceLabel) => {
      if (!qid) return;
      const spent = (nowMs() - enteredAt.current) / 1000;
      enteredAt.current = nowMs();
      await saveAnswer(sessionId, qid, { selected: current?.selected === label ? null : label, addTime: Math.min(spent, 3600) });
    },
    [qid, sessionId, current?.selected],
  );

  const toggleMark = useCallback(async () => {
    if (qid) await saveAnswer(sessionId, qid, { marked: !current?.marked });
  }, [qid, sessionId, current?.marked]);

  const doSubmit = useCallback(
    async (auto: boolean) => {
      if (submitting) return;
      setSubmitting(true);
      await flushTime();
      await submitSession(sessionId, auto);
      router.replace({ pathname: '/exam/results/[examId]', params: { examId: sess!.examId, fromSession: sessionId, auto: auto ? '1' : '0' } });
    },
    [submitting, flushTime, sessionId, sess],
  );

  // Automatic submission when the persisted end time is reached (also covers time that passed while the app was closed).
  useEffect(() => {
    if (sess?.status === 'in_progress' && remaining <= 0) void doSubmit(true);
  }, [remaining, sess?.status, doSubmit]);

  // Android back button: confirm leaving (the timer keeps running).
  useEffect(() => {
    if (Platform.OS !== 'android') return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      setLeaveOpen(true);
      return true;
    });
    return () => sub.remove();
  }, []);

  // Browser: warn before closing the tab (answers are saved, but the clock keeps running).
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return;
    const h = (e: BeforeUnloadEvent) => {
      e.preventDefault();
    };
    window.addEventListener('beforeunload', h);
    return () => window.removeEventListener('beforeunload', h);
  }, []);

  const shortcuts: Record<string, () => void> = {
    ArrowRight: () => void go(index + 1),
    ArrowLeft: () => void go(index - 1),
    m: () => void toggleMark(),
    n: () => setNavOpen((v) => !v),
    'mod+Enter': () => setConfirmSubmit(true),
  };
  CHOICE_LABELS.forEach((c, i) => {
    shortcuts[c.toLowerCase()] = () => void choose(c);
    shortcuts[String(i + 1)] = () => void choose(c);
  });
  useKeyboardShortcuts(shortcuts, !!sess && sess.status === 'in_progress' && !confirmSubmit);

  if (!sess) return <Redirect href="/board" />;
  if (sess.status === 'not_started') return <Redirect href={{ pathname: '/exam/instructions/[sessionId]', params: { sessionId } }} />;
  if (sess.status !== 'in_progress') return <Redirect href={{ pathname: '/exam/results/[examId]', params: { examId: sess.examId } }} />;

  const def = SUBJECT_MAP[sess.subject];
  const lowTime = remaining <= 600;
  const criticalTime = remaining <= 60;
  const persistentNav = l.isDesktop || (l.isTablet && l.landscape);
  const showInfoPanel = l.width >= 1280 && infoOpen;

  const navigatorGrid = (
    <View testID="question-navigator" style={{ gap: space.md }}>
      <Row gap={space.md} wrap>
        <Legend color={colors.accent} label={`Answered ${answeredCount}`} />
        <Legend color={colors.surfaceAlt} border={colors.borderStrong} label={`Unanswered ${total - answeredCount}`} />
        <Legend color={colors.warning} label={`Marked ${markedCount}`} />
      </Row>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
        {sess.questionIds.map((id, i) => {
          const a = answerFor(id);
          const answered = a?.selected != null;
          const marked = !!a?.marked;
          const isCurrent = i === index;
          return (
            <Pressable
              key={id}
              testID={`nav-q-${i + 1}`}
              onPress={() => void go(i)}
              accessibilityRole="button"
              accessibilityLabel={`Question ${i + 1}${answered ? ', answered' : ', unanswered'}${marked ? ', marked for review' : ''}`}
              style={{
                width: 40,
                height: 40,
                borderRadius: radius.sm + 2,
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: answered ? colors.accent : colors.surfaceAlt,
                borderWidth: isCurrent ? 2.5 : 1,
                borderColor: isCurrent ? colors.text : answered ? colors.accent : colors.borderStrong,
              }}
            >
              <Txt variant="smallStrong" style={{ color: answered ? '#06223A' : colors.text }}>{i + 1}</Txt>
              {marked ? <View style={{ position: 'absolute', top: 3, right: 3, width: 8, height: 8, borderRadius: 4, backgroundColor: colors.warning }} /> : null}
            </Pressable>
          );
        })}
      </View>
    </View>
  );

  const header = (
    <View style={{ backgroundColor: colors.nav, paddingTop: insets.top + 8, paddingBottom: 8, paddingHorizontal: l.gutter, flexDirection: 'row', alignItems: 'center', gap: space.md }}>
      <StatusBar style="light" />
      <IconButton icon="chevronLeft" label="Leave examination (timer keeps running)" color="#fff" onPress={() => setLeaveOpen(true)} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <Txt numberOfLines={1} style={{ color: '#fff', fontFamily: fonts.semibold, fontSize: l.isPhone ? 14 : 16 }}>{l.isPhone ? def.shortName : def.name}</Txt>
        <Txt numberOfLines={1} variant="caption" style={{ color: '#9FB3CC' }}>
          {answeredCount}/{total} answered{markedCount ? ` · ${markedCount} marked` : ''} · autosaved
        </Txt>
      </View>
      <View testID="exam-timer" accessibilityRole="timer" accessibilityLabel={`Time remaining ${formatClock(remaining)}`} style={{ paddingHorizontal: 12, paddingVertical: 6, borderRadius: radius.md, backgroundColor: criticalTime ? '#B42318' : lowTime ? '#B45309' : 'rgba(0,184,217,0.16)', flexDirection: 'row', alignItems: 'center', gap: 6 }}>
        <Icon name="history" size={16} color="#fff" />
        <Txt style={{ color: '#fff', fontFamily: fonts.monoBold, fontSize: l.isPhone ? 15 : 17 }}>{formatClock(remaining)}</Txt>
      </View>
      {!persistentNav ? <IconButton testID="toggle-navigator" icon="grid" label="Question navigator" color="#fff" onPress={() => setNavOpen(true)} /> : null}
      {l.width >= 1280 ? <IconButton icon="info" label="Instructions panel" color="#fff" active={infoOpen} onPress={() => setInfoOpen((v) => !v)} /> : null}
      {!l.isPhone ? <Button testID="submit-exam" title="Submit" variant="accent" size="sm" onPress={() => setConfirmSubmit(true)} /> : null}
    </View>
  );

  const progressBar = (
    <View style={{ height: 3, backgroundColor: colors.surfaceAlt }}>
      <View style={{ width: `${(answeredCount / Math.max(1, total)) * 100}%`, height: 3, backgroundColor: colors.accent }} />
    </View>
  );

  const questionPanel = q ? (
    <Col gap={space.lg}>
      <QuestionMeta q={q} compact />
      <QuestionStem q={q} number={index + 1} total={total} />
      <Col gap={space.sm} accessibilityRole="radiogroup">
        {q.choices.map((c) => (
          <ChoiceButton key={c.label} testID={`choice-${c.label}`} label={c.label} text={c.text} state={current?.selected === c.label ? 'selected' : 'idle'} onPress={() => void choose(c.label)} shortcut />
        ))}
      </Col>
    </Col>
  ) : (
    <Card>
      <Txt>This question is not available on this device yet. Sync to download it.</Txt>
    </Card>
  );

  const actions = (
    <View style={{ flexDirection: 'row', gap: space.sm, alignItems: 'center' }}>
      <Button testID="prev-q" title={l.isPhone ? '' : 'Previous'} icon="chevronLeft" variant="secondary" onPress={() => void go(index - 1)} disabled={index === 0} style={l.isPhone ? { paddingHorizontal: 14 } : undefined} />
      <Button testID="mark-q" title={current?.marked ? 'Marked' : l.isPhone ? 'Mark' : 'Mark for review'} icon="flag" variant={current?.marked ? 'accent' : 'secondary'} onPress={() => void toggleMark()} style={{ flexGrow: 1 }} />
      {index < total - 1 ? (
        <Button testID="next-q" title={l.isPhone ? 'Next' : 'Next'} iconRight="chevronRight" onPress={() => void go(index + 1)} style={{ flexGrow: 1 }} />
      ) : (
        <Button testID="finish-q" title="Review & submit" variant="accent" onPress={() => setConfirmSubmit(true)} style={{ flexGrow: 1 }} />
      )}
    </View>
  );

  return (
    <View testID="exam-session" style={{ flex: 1, backgroundColor: colors.background }}>
      <KeepAwake />
      {header}
      {progressBar}
      <View style={{ flex: 1, flexDirection: 'row' }}>
        <EngineeringGrid />
        {persistentNav ? (
          <ScrollView style={{ width: l.isDesktop ? 320 : 280, flexGrow: 0, borderRightWidth: 1, borderRightColor: colors.border, backgroundColor: colors.surface }} contentContainerStyle={{ padding: space.lg, gap: space.md }}>
            <Txt variant="h3">Question navigator</Txt>
            {navigatorGrid}
            <Button title="Submit examination" variant="accent" onPress={() => setConfirmSubmit(true)} full />
          </ScrollView>
        ) : null}
        <View style={{ flex: 1 }}>
          <ScrollView ref={scrollRef} contentContainerStyle={{ padding: l.gutter, paddingBottom: space.xxl, width: '100%', maxWidth: 860, alignSelf: 'center' }}>
            {questionPanel}
            {!l.isPhone ? <View style={{ marginTop: space.xl }}>{actions}</View> : null}
            <Row gap={6} style={{ marginTop: space.lg, opacity: 0.8 }}>
              <Icon name="lock" size={14} color={colors.textMuted} />
              <Txt variant="caption" color="textMuted">Solutions, hints and AI help are locked until you submit.</Txt>
            </Row>
          </ScrollView>
          {l.isPhone ? (
            <View style={{ paddingHorizontal: l.gutter, paddingTop: 10, paddingBottom: insets.bottom + 10, backgroundColor: colors.surface, borderTopWidth: 1, borderTopColor: colors.border, gap: 8 }}>
              {actions}
              <Button title="Submit examination" size="sm" variant="ghost" onPress={() => setConfirmSubmit(true)} full testID="submit-exam-mobile" />
            </View>
          ) : null}
        </View>
        {showInfoPanel ? (
          <ScrollView style={{ width: 300, flexGrow: 0, borderLeftWidth: 1, borderLeftColor: colors.border, backgroundColor: colors.surface }} contentContainerStyle={{ padding: space.lg, gap: space.sm }}>
            <Txt variant="h3">Instructions</Txt>
            <Txt variant="small" color="textMuted">{def.dayLabel} · {def.timeWindowLabel} · {def.durationMinutes / 60} hours</Txt>
            <Txt variant="small">• Select one answer per question; selecting it again clears it.</Txt>
            <Txt variant="small">• Use “Mark for review” for items to revisit.</Txt>
            <Txt variant="small">• The session auto-submits when time runs out.</Txt>
            <Txt variant="small">• Shortcuts: A–D/1–4, ←/→, M, N, Ctrl/⌘+Enter.</Txt>
          </ScrollView>
        ) : null}
      </View>

      <Dialog visible={navOpen && !persistentNav} onClose={() => setNavOpen(false)} title="Question navigator" testID="navigator-sheet">
        {navigatorGrid}
      </Dialog>

      <Dialog
        visible={confirmSubmit}
        onClose={() => setConfirmSubmit(false)}
        title="Submit examination?"
        testID="confirm-submit"
        actions={
          <>
            <Button title="Keep answering" variant="secondary" onPress={() => setConfirmSubmit(false)} />
            <Button testID="confirm-submit-yes" title="Submit now" variant="accent" loading={submitting} onPress={() => void doSubmit(false)} />
          </>
        }
      >
        <Txt>
          You answered {answeredCount} of {total} questions{total - answeredCount ? ` — ${total - answeredCount} unanswered` : ''}
          {markedCount ? `, ${markedCount} marked for review` : ''}. Time left: {formatClock(remaining)}.
        </Txt>
        <Txt color="textMuted">After submitting you cannot change answers. Results, solutions and AI explanations will unlock.</Txt>
      </Dialog>

      <Dialog
        visible={leaveOpen}
        onClose={() => setLeaveOpen(false)}
        title="Leave the examination?"
        actions={
          <>
            <Button title="Stay" variant="secondary" onPress={() => setLeaveOpen(false)} />
            <Button
              title="Leave (timer keeps running)"
              onPress={async () => {
                setLeaveOpen(false);
                await flushTime();
                router.replace({ pathname: '/exam/[examId]', params: { examId: sess.examId } });
              }}
            />
          </>
        }
      >
        <Txt>Your answers are saved. The countdown continues while you are away, just like the real examination.</Txt>
      </Dialog>
    </View>
  );
}

function Legend({ color, label, border }: { color: string; label: string; border?: string }) {
  return (
    <Row gap={6}>
      <View style={{ width: 12, height: 12, borderRadius: 3, backgroundColor: color, borderWidth: border ? 1 : 0, borderColor: border }} />
      <Txt variant="caption" color="textMuted">{label}</Txt>
    </Row>
  );
}
