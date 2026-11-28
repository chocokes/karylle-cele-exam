import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  DIFFICULTIES,
  DIFFICULTY_LABELS,
  QUESTION_TYPES,
  QUESTION_TYPE_LABELS,
  SUBJECTS,
  SUBJECT_MAP,
  type Difficulty,
  type QuestionType,
  type SubjectCode,
} from '@karylle/shared';
import { Banner, Button, Card, Chip, Col, Icon, ListRow, Row, Screen, Segmented, TextField, Txt } from '@/components/ui';
import { createPractice, liveValues, useData } from '@/database/store';
import { useLayout } from '@/hooks/useLayout';
import { useOnline } from '@/hooks/useOnline';
import { generateMany } from '@/services/ai';
import { ApiError } from '@/services/api';
import { useSession } from '@/services/session';
import { useTheme } from '@/theme/ThemeProvider';
import { space } from '@/theme/tokens';

const COUNTS = [5, 10, 20, 30, 50];

export default function Practice() {
  const params = useLocalSearchParams<{ subject?: string; topic?: string; count?: string; mode?: string; quick?: string }>();
  const l = useLayout();
  const { colors, subject: subjectColors } = useTheme();
  const attempts = useData((s) => s.attempts);
  const questions = useData((s) => s.questions);
  const status = useSession((s) => s.status);
  const { online } = useOnline();
  const [subject, setSubject] = useState<SubjectCode | null>((params.subject as SubjectCode) ?? null);
  const [difficulty, setDifficulty] = useState<Difficulty | null>(null);
  const [types, setTypes] = useState<QuestionType[]>([]);
  const [count, setCount] = useState(Number(params.count) || 10);
  const [custom, setCustom] = useState('');
  const [mode, setMode] = useState<'random' | 'topic'>(params.topic ? 'topic' : 'random');
  const [topics, setTopics] = useState<string[]>(params.topic ? [params.topic] : []);
  const [source, setSource] = useState<'bank' | 'ai'>('bank');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const quickDone = useRef(false);

  useEffect(() => {
    if (params.subject) setSubject(params.subject as SubjectCode);
    if (params.topic) {
      setMode('topic');
      setTopics([params.topic]);
    }
    if (params.count) setCount(Number(params.count));
  }, [params.subject, params.topic, params.count]);

  const available = useMemo(
    () =>
      Object.values(questions).filter(
        (q) =>
          q.validation.status !== 'rejected' &&
          q.validation.status !== 'flagged' &&
          (!subject || q.subject === subject) &&
          (mode === 'random' || !topics.length || topics.includes(q.topic)) &&
          (!difficulty || q.difficulty === difficulty) &&
          (!types.length || types.includes(q.type)),
      ).length,
    [questions, subject, mode, topics, difficulty, types],
  );

  const start = async (override?: { count: number }) => {
    setError(null);
    const n = override?.count ?? (custom ? Number(custom) : count);
    if (!Number.isInteger(n) || n < 1 || n > 200) return setError('Choose between 1 and 200 questions.');
    setBusy(true);
    try {
      let generated;
      if (source === 'ai' && !override) {
        if (!subject) throw new Error('Choose a subject for AI-generated practice.');
        generated = await generateMany({ subject, topic: mode === 'topic' && topics.length === 1 ? topics[0] : undefined, difficulty: difficulty ?? 'board', types: types.length ? types : undefined, total: n });
        generated = generated.filter((q) => q.validation.status !== 'flagged' && q.validation.status !== 'rejected');
        if (!generated.length) throw new Error('The AI did not return usable questions. Try again or use the question bank.');
      }
      const att = await createPractice({
        subject,
        difficulty,
        types,
        topics: mode === 'topic' ? topics : [],
        count: n,
        mode: params.mode === 'mastery' ? 'mastery' : mode,
        questions: generated,
      });
      router.navigate({ pathname: '/practice/[attemptId]', params: { attemptId: att.id } });
    } catch (e) {
      const err = e as ApiError;
      setError(err.isNetwork || err.isAiUnavailable ? `${err.message} Switch to “Question bank” to practice offline.` : (e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    if (params.quick === '1' && !quickDone.current) {
      quickDone.current = true;
      void start({ count: 10 });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params.quick]);

  const recent = liveValues(attempts).sort((a, b) => b.startedAt.localeCompare(a.startedAt)).slice(0, 6);
  const subjectDef = subject ? SUBJECT_MAP[subject] : null;

  return (
    <Screen testID="practice-screen" overline="Learning mode" title={params.mode === 'mastery' ? 'Mastery test' : 'Practice'} subtitle="Untimed practice with instant feedback and AI explanations after every answer.">
      <View2 wide={l.isDesktop}>
        <Card style={{ gap: space.md, flex: 2 }}>
          <Txt variant="smallStrong">Subject</Txt>
          <Row gap={space.sm} wrap>
            <Chip testID="subj-all" label="All subjects" selected={!subject} onPress={() => { setSubject(null); setTopics([]); }} />
            {SUBJECTS.map((s) => (
              <Chip key={s.code} testID={`subj-${s.code}`} label={s.shortName} selected={subject === s.code} onPress={() => { setSubject(s.code); setTopics([]); }} />
            ))}
          </Row>
          <Txt variant="smallStrong">Difficulty</Txt>
          <Row gap={space.sm} wrap>
            <Chip label="Any" selected={!difficulty} onPress={() => setDifficulty(null)} />
            {DIFFICULTIES.map((d) => (
              <Chip key={d} label={DIFFICULTY_LABELS[d]} selected={difficulty === d} onPress={() => setDifficulty(d)} />
            ))}
          </Row>
          <Txt variant="smallStrong">Question types</Txt>
          <Row gap={space.sm} wrap>
            {QUESTION_TYPES.map((t) => (
              <Chip key={t} label={QUESTION_TYPE_LABELS[t]} selected={types.includes(t)} onPress={() => setTypes(types.includes(t) ? types.filter((x) => x !== t) : [...types, t])} />
            ))}
          </Row>
          <Txt variant="small" color="textMuted">{types.length ? `${types.length} selected` : 'All types'}</Txt>
          <Txt variant="smallStrong">Number of questions</Txt>
          <Row gap={space.sm} wrap>
            {COUNTS.map((c) => (
              <Chip key={c} testID={`count-${c}`} label={String(c)} selected={!custom && count === c} onPress={() => { setCustom(''); setCount(c); }} />
            ))}
          </Row>
          <TextField label="Custom number" value={custom} onChangeText={(t) => setCustom(t.replace(/\D/g, ''))} keyboardType="number-pad" placeholder="1–200" />
          <Txt variant="smallStrong">Selection</Txt>
          <Segmented value={mode} onChange={setMode} options={[{ value: 'random', label: 'Random questions' }, { value: 'topic', label: 'Topic-specific' }]} />
          {mode === 'topic' ? (
            subjectDef ? (
              <Row gap={space.sm} wrap>
                {subjectDef.topics.map((t) => (
                  <Chip key={t.code} testID={`topic-${t.code}`} label={t.name} selected={topics.includes(t.code)} onPress={() => setTopics(topics.includes(t.code) ? topics.filter((x) => x !== t.code) : [...topics, t.code])} />
                ))}
              </Row>
            ) : (
              <Txt variant="small" color="textMuted">Choose a subject to pick topics.</Txt>
            )
          ) : null}
          <Txt variant="smallStrong">Question source</Txt>
          <Segmented value={source} onChange={setSource} options={[{ value: 'bank', label: 'Question bank (offline)' }, { value: 'ai', label: 'Fresh AI questions' }]} />
          <Txt variant="small" color="textMuted">
            {source === 'bank'
              ? `${available} matching questions on this device. If you ask for more, fresh calculator-verified problems are generated offline.`
              : status === 'signedIn' && online
                ? 'Groq generates new questions; Gemini verifies them before you see them.'
                : 'Requires internet and a signed-in account.'}
          </Txt>
          {error ? <Banner tone="danger" message={error} /> : null}
          <Button testID="start-practice" title="Start practice" icon="play" size="lg" loading={busy} disabled={source === 'ai' && (!online || status !== 'signedIn')} onPress={() => void start()} full={l.isPhone} />
        </Card>
        <Card style={{ gap: 4, flex: 1 }}>
          <Txt variant="h3">Recent practice</Txt>
          {recent.length === 0 ? <Txt variant="small" color="textMuted">Your practice sessions will appear here.</Txt> : null}
          {recent.map((a) => {
            const correct = a.answers.filter((x) => x.correct).length;
            return (
              <ListRow
                key={a.id}
                title={`${a.subject ? SUBJECT_MAP[a.subject].shortName : 'Mixed subjects'} · ${a.questionIds.length} questions`}
                subtitle={`${new Date(a.startedAt).toLocaleDateString()} · ${a.status === 'completed' ? `${correct}/${a.answers.length} correct` : `${a.answers.length} answered — resume`}`}
                left={<Icon name={a.status === 'completed' ? 'check' : 'play'} size={18} color={a.subject ? subjectColors[a.subject] : colors.accentText} />}
                onPress={() => router.navigate({ pathname: '/practice/[attemptId]', params: { attemptId: a.id } })}
              />
            );
          })}
        </Card>
      </View2>
    </Screen>
  );
}

function View2({ wide, children }: { wide: boolean; children: React.ReactNode }) {
  return <Col gap={space.lg} style={wide ? { flexDirection: 'row', alignItems: 'flex-start' } : undefined}>{children}</Col>;
}
