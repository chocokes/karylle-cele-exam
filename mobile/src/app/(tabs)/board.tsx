import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import {
  MAX_QUESTIONS_PER_SESSION,
  MIN_QUESTIONS_PER_SESSION,
  OFFICIAL_REFERENCE_URL,
  SIMULATOR_PRESETS,
  SUBJECTS,
  formatDuration,
  type Question,
  type SubjectCode,
} from '@karylle/shared';
import { DataTable } from '@/components/charts/Charts';
import { Badge, Banner, Button, Card, Chip, Col, Grid, Icon, ListRow, Row, Screen, SectionTitle, Segmented, TextField, Txt } from '@/components/ui';
import { createExam, liveValues, useData } from '@/database/store';
import { useLayout } from '@/hooks/useLayout';
import { useOnline } from '@/hooks/useOnline';
import { generateMany } from '@/services/ai';
import { ApiError } from '@/services/api';
import { useSession } from '@/services/session';
import { useTheme } from '@/theme/ThemeProvider';
import { space } from '@/theme/tokens';

export default function Board() {
  const l = useLayout();
  const { colors, subject } = useTheme();
  const profile = useData((s) => s.profile);
  const exams = useData((s) => s.exams);
  const status = useSession((s) => s.status);
  const { online } = useOnline();
  const [count, setCount] = useState(profile?.defaultQuestionsPerSession ?? 40);
  const [custom, setCustom] = useState('');
  const [source, setSource] = useState<'bank' | 'ai'>('bank');
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const ongoing = liveValues(exams).filter((e) => e.status !== 'completed').sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  const start = async (kind: 'full_board' | 'subject', code?: SubjectCode) => {
    setError(null);
    const n = custom ? Number(custom) : count;
    if (!Number.isInteger(n) || n < MIN_QUESTIONS_PER_SESSION || n > MAX_QUESTIONS_PER_SESSION) {
      setError(`Questions per session must be a whole number from ${MIN_QUESTIONS_PER_SESSION} to ${MAX_QUESTIONS_PER_SESSION}.`);
      return;
    }
    setBusy(kind === 'full_board' ? 'full' : code!);
    try {
      let extra: Question[] = [];
      if (source === 'ai') {
        const subjects: SubjectCode[] = kind === 'full_board' ? ['SAD', 'AMSTC', 'HGE'] : [code!];
        for (const s of subjects) {
          setBusy(`Generating ${s} questions with Groq…`);
          extra.push(...(await generateMany({ subject: s, difficulty: 'board', total: n })));
        }
        extra = extra.filter((q) => q.validation.status !== 'flagged' && q.validation.status !== 'rejected');
      }
      const exam = await createExam({ kind, subject: code, questionsPerSession: n, extraQuestions: extra });
      router.navigate({ pathname: '/exam/[examId]', params: { examId: exam.id } });
    } catch (e) {
      const err = e as ApiError;
      setError(err.isAiUnavailable || err.isNetwork ? `${err.message} You can still start a simulation from your offline question bank.` : (err as Error).message);
    } finally {
      setBusy(null);
    }
  };

  return (
    <Screen testID="board-screen" overline="PRC CELE 2026" title="Board Simulation" subtitle="Realistic, timed examination sessions following the official revised PRC program.">
      {ongoing.length ? (
        <Card style={{ gap: 4 }}>
          <Txt variant="h3">Continue an examination</Txt>
          {ongoing.map((e) => (
            <ListRow key={e.id} title={e.title} subtitle={`Created ${new Date(e.createdAt).toLocaleString()} · ${e.status.replace('_', ' ')}`} left={<Icon name="play" size={20} color={colors.accentText} />} onPress={() => router.navigate({ pathname: '/exam/[examId]', params: { examId: e.id } })} />
          ))}
        </Card>
      ) : null}

      <View style={{ flexDirection: l.isDesktop ? 'row' : 'column', gap: space.lg, alignItems: 'flex-start' }}>
        <Card style={{ flex: l.isDesktop ? 3 : undefined, width: l.isDesktop ? undefined : '100%', gap: space.md }}>
          <Row justify="space-between" wrap>
            <Txt variant="h3">Official examination schedule</Txt>
            <Badge label="OFFICIAL PRC REQUIREMENT" tone="success" icon="shield" />
          </Row>
          <DataTable
            testID="official-schedule"
            columns={[
              { key: 'day', label: 'Day', flex: 1 },
              { key: 'subject', label: 'Subject', flex: l.isPhone ? 2 : 3 },
              { key: 'time', label: 'Time', flex: 1.4 },
              { key: 'dur', label: 'Duration', flex: 1 },
              { key: 'w', label: 'Weight', flex: 0.8, align: 'right' },
            ]}
            rows={SUBJECTS.map((s) => ({ day: s.dayLabel, subject: l.width < 1200 ? s.shortName : s.name, time: s.timeWindowLabel, dur: formatDuration(s.durationMinutes), w: `${s.weightPercent}%` }))}
          />
          <Txt variant="caption" color="textMuted">Source: PRC revised examination program, March 2026 ({OFFICIAL_REFERENCE_URL.replace('https://', '')}). PRC does not set the item count in the program — see simulator configuration.</Txt>
        </Card>

        <Card style={{ flex: l.isDesktop ? 2 : undefined, width: l.isDesktop ? undefined : '100%', gap: space.md }}>
          <Row justify="space-between" wrap>
            <Txt variant="h3">Simulator configuration</Txt>
            <Badge label="NOT AN OFFICIAL PRC COUNT" tone="warning" />
          </Row>
          <Txt variant="smallStrong">Questions per session</Txt>
          <Row gap={space.sm} wrap>
            {SIMULATOR_PRESETS.map((p) => (
              <Chip key={p.id} testID={`preset-${p.id}`} label={`${p.questionsPerSession} · ${p.label}`} selected={!custom && count === p.questionsPerSession} onPress={() => { setCustom(''); setCount(p.questionsPerSession); }} />
            ))}
          </Row>
          <TextField testID="custom-count" label="Custom number" value={custom} onChangeText={(t) => setCustom(t.replace(/\D/g, ''))} keyboardType="number-pad" placeholder={`${MIN_QUESTIONS_PER_SESSION}–${MAX_QUESTIONS_PER_SESSION}`} />
          <Txt variant="smallStrong">Question source</Txt>
          <Segmented
            testID="source"
            value={source}
            onChange={setSource}
            options={[
              { value: 'bank', label: 'Question bank (offline)' },
              { value: 'ai', label: 'Fresh AI mock exam' },
            ]}
          />
          {source === 'ai' ? (
            <Txt variant="small" color="textMuted">
              {status !== 'signedIn' || !online ? 'Requires internet and a signed-in account. ' : ''}Groq writes new questions and Gemini independently verifies them; flagged items are excluded and any shortfall is filled from your bank.
            </Txt>
          ) : (
            <Txt variant="small" color="textMuted">Balanced across every coverage topic; unseen and verified questions first. Shortfalls are filled with freshly generated, calculator-verified problems.</Txt>
          )}
        </Card>
      </View>

      {error ? <Banner tone="danger" message={error} /> : null}
      {busy && busy.startsWith('Generating') ? <Banner tone="info" message={busy} icon="sparkles" /> : null}

      <Card tone="navy" style={{ gap: space.md }}>
        <Row justify="space-between" wrap gap={space.md}>
          <Col gap={4} style={{ flexShrink: 1 }}>
            <Txt variant="h2" style={{ color: '#fff' }}>Full two-day board simulation</Txt>
            <Txt variant="small" style={{ color: '#B9C9DE' }}>Day 1: 6 hours · Day 2: 5 hours + 4 hours. Take each session when you are ready; the weighted score appears after all three.</Txt>
          </Col>
          <Button testID="start-full" title="Create full simulation" variant="accent" icon="exam" loading={busy === 'full'} disabled={!!busy || (source === 'ai' && (!online || status !== 'signedIn'))} onPress={() => start('full_board')} />
        </Row>
      </Card>

      <SectionTitle title="Individual subject simulations" />
      <Grid minItemWidth={260} columns={3}>
        {SUBJECTS.map((s) => (
          <Card key={s.code} style={{ gap: space.sm, minHeight: 200 }}>
            <Row gap={8}>
              <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: subject[s.code] }} />
              <Txt variant="caption" color="textMuted">{s.dayLabel.toUpperCase()} · {s.timeWindowLabel}</Txt>
            </Row>
            <Txt variant="h3">{s.name}</Txt>
            <Txt variant="small" color="textMuted">{formatDuration(s.durationMinutes)} · weight {s.weightPercent}% · {s.topics.length} coverage topics</Txt>
            <View style={{ flex: 1 }} />
            <Button testID={`start-${s.code}`} title="Simulate this subject" variant="secondary" icon="play" loading={busy === s.code} disabled={!!busy || (source === 'ai' && (!online || status !== 'signedIn'))} onPress={() => start('subject', s.code)} full />
          </Card>
        ))}
      </Grid>
    </Screen>
  );
}
