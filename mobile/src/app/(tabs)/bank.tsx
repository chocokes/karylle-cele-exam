import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { View } from 'react-native';
import {
  DIFFICULTIES,
  DIFFICULTY_LABELS,
  QUESTION_TYPES,
  QUESTION_TYPE_LABELS,
  SUBJECTS,
  SUBJECT_MAP,
  richToPlain,
  type Difficulty,
  type Question,
  type QuestionType,
  type SubjectCode,
} from '@karylle/shared';
import { QuestionMeta } from '@/components/exam/QuestionParts';
import { Badge, Banner, Button, Card, Chip, Col, Grid, Icon, IconButton, Row, Screen, Segmented, StatTile, TextField, Txt } from '@/components/ui';
import { bookmarkRecordId } from '@karylle/shared';
import { putQuestions, toggleBookmark, useData } from '@/database/store';
import { useLayout } from '@/hooks/useLayout';
import { useOnline } from '@/hooks/useOnline';
import { generateQuestions, type GenerationSummary } from '@/services/ai';
import { api, ApiError } from '@/services/api';
import { useSession } from '@/services/session';
import { syncNow } from '@/services/sync';
import { useTheme } from '@/theme/ThemeProvider';
import { space } from '@/theme/tokens';

type StatusFilter = 'all' | 'verified' | 'pending' | 'flagged' | 'bookmarked';
const PAGE = 30;

export default function Bank() {
  const l = useLayout();
  const { colors } = useTheme();
  const questions = useData((s) => s.questions);
  const bookmarks = useData((s) => s.bookmarks);
  const userId = useData((s) => s.userId);
  const status = useSession((s) => s.status);
  const { online } = useOnline();
  const [search, setSearch] = useState('');
  const [subject, setSubject] = useState<SubjectCode | null>(null);
  const [difficulty, setDifficulty] = useState<Difficulty | null>(null);
  const [type, setType] = useState<QuestionType | null>(null);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [limit, setLimit] = useState(PAGE);
  const [showGen, setShowGen] = useState(false);
  const [gen, setGen] = useState({ subject: 'SAD' as SubjectCode, topic: '' as string, difficulty: 'board' as Difficulty, type: null as QuestionType | null, count: 5 });
  const [genBusy, setGenBusy] = useState(false);
  const [genResult, setGenResult] = useState<GenerationSummary | null>(null);
  const [genError, setGenError] = useState<string | null>(null);
  const [dlBusy, setDlBusy] = useState(false);
  const [dlMsg, setDlMsg] = useState<string | null>(null);
  const canAi = online && status === 'signedIn';

  const all = useMemo(() => Object.values(questions), [questions]);
  const isBm = (q: Question) => {
    const b = bookmarks[bookmarkRecordId(userId ?? 'local', q.id)];
    return !!b && !b._deleted;
  };
  const filtered = useMemo(() => {
    const tokens = search.trim().toLowerCase().split(/\s+/).filter(Boolean);
    return all
      .filter((q) => {
        if (subject && q.subject !== subject) return false;
        if (difficulty && q.difficulty !== difficulty) return false;
        if (type && q.type !== type) return false;
        const st = q.validation.status;
        if (statusFilter === 'verified' && st !== 'verified' && st !== 'verified_deterministic') return false;
        if (statusFilter === 'pending' && st !== 'pending' && st !== 'needs_review') return false;
        if (statusFilter === 'flagged' && st !== 'flagged' && st !== 'rejected') return false;
        if (statusFilter === 'bookmarked' && !isBm(q)) return false;
        if (tokens.length) {
          const hay = `${q.stem} ${q.subtopic} ${q.topic}`.toLowerCase();
          if (!tokens.every((t) => hay.includes(t))) return false;
        }
        return true;
      })
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt) || a.id.localeCompare(b.id));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [all, subject, difficulty, type, statusFilter, search, bookmarks]);

  const counts = useMemo(() => {
    const c = { verified: 0, pending: 0, flagged: 0, ai: 0 };
    for (const q of all) {
      const s = q.validation.status;
      if (s === 'verified' || s === 'verified_deterministic') c.verified++;
      else if (s === 'flagged' || s === 'rejected') c.flagged++;
      else c.pending++;
      if (q.origin === 'groq' || q.origin === 'gemini') c.ai++;
    }
    return c;
  }, [all]);

  const runGenerate = async () => {
    setGenBusy(true);
    setGenError(null);
    setGenResult(null);
    try {
      const r = await generateQuestions({ subject: gen.subject, topic: gen.topic || undefined, difficulty: gen.difficulty, types: gen.type ? [gen.type] : undefined, count: gen.count, verify: true });
      setGenResult(r.summary);
    } catch (e) {
      const err = e as ApiError;
      setGenError(err.code === 'ai_not_configured' ? 'AI is not configured on your server. Add GROQ_API_KEY and GEMINI_API_KEY to backend/.env and restart it.' : err.message);
    } finally {
      setGenBusy(false);
    }
  };

  const download = async () => {
    setDlBusy(true);
    setDlMsg(null);
    try {
      let offset: number | null = 0;
      let n = 0;
      while (offset !== null) {
        const page: { items: Question[]; total: number; nextOffset: number | null } = await api.request(`/api/questions/download?offset=${offset}`);
        await putQuestions(page.items);
        n += page.items.length;
        offset = page.nextOffset;
      }
      await syncNow();
      setDlMsg(`${n} questions are saved on this device for offline use.`);
    } catch (e) {
      setDlMsg(`Download failed: ${(e as Error).message}`);
    } finally {
      setDlBusy(false);
    }
  };

  const subjectDef = SUBJECT_MAP[gen.subject];
  return (
    <Screen testID="bank-screen" overline="Offline-ready" title="Question Bank" subtitle="Every item is an ORIGINAL AI-GENERATED PRACTICE QUESTION with its validation status." right={
      <>
        <Button testID="open-generator" title="Generate with AI" icon="sparkles" size="sm" onPress={() => setShowGen(!showGen)} />
        <Button testID="download-bank" title="Download for offline" icon="download" size="sm" variant="secondary" loading={dlBusy} disabled={!canAi} onPress={() => void download()} />
      </>
    }>
      {dlMsg ? <Banner tone={dlMsg.startsWith('Download failed') ? 'danger' : 'success'} message={dlMsg} /> : null}
      <Grid columns={l.isPhone ? 2 : 4} gap={space.md}>
        <StatTile label="On this device" value={String(all.length)} icon="bank" />
        <StatTile label="Verified" value={String(counts.verified)} icon="shield" hint="Gemini or calculator" />
        <StatTile label="Awaiting review" value={String(counts.pending)} icon="info" />
        <StatTile label="Flagged / rejected" value={String(counts.flagged)} icon="mistakes" hint="Excluded from exams" />
      </Grid>

      {showGen ? (
        <Card style={{ gap: space.md }} testID="generator">
          <Row justify="space-between" wrap>
            <Txt variant="h3">AI question generation</Txt>
            <Badge label="Groq generates · Gemini verifies" tone="accent" icon="sparkles" />
          </Row>
          {!canAi ? <Banner tone="warning" message="Generation needs internet and a signed-in account." /> : null}
          <Txt variant="smallStrong">Subject</Txt>
          <Row gap={space.sm} wrap>
            {SUBJECTS.map((s) => (
              <Chip key={s.code} label={s.shortName} selected={gen.subject === s.code} onPress={() => setGen({ ...gen, subject: s.code, topic: '' })} />
            ))}
          </Row>
          <Txt variant="smallStrong">Topic</Txt>
          <Row gap={space.sm} wrap>
            <Chip label="All topics" selected={!gen.topic} onPress={() => setGen({ ...gen, topic: '' })} />
            {subjectDef.topics.map((t) => (
              <Chip key={t.code} label={t.name} selected={gen.topic === t.code} onPress={() => setGen({ ...gen, topic: t.code })} />
            ))}
          </Row>
          <Txt variant="smallStrong">Difficulty and type</Txt>
          <Row gap={space.sm} wrap>
            {DIFFICULTIES.map((d) => (
              <Chip key={d} label={DIFFICULTY_LABELS[d]} selected={gen.difficulty === d} onPress={() => setGen({ ...gen, difficulty: d })} />
            ))}
          </Row>
          <Row gap={space.sm} wrap>
            <Chip label="Mixed types" selected={!gen.type} onPress={() => setGen({ ...gen, type: null })} />
            {QUESTION_TYPES.map((t) => (
              <Chip key={t} label={QUESTION_TYPE_LABELS[t]} selected={gen.type === t} onPress={() => setGen({ ...gen, type: t })} />
            ))}
          </Row>
          <Txt variant="smallStrong">How many (single or batch)</Txt>
          <Row gap={space.sm} wrap>
            {[1, 5, 10, 20].map((n) => (
              <Chip key={n} testID={`gen-count-${n}`} label={String(n)} selected={gen.count === n} onPress={() => setGen({ ...gen, count: n })} />
            ))}
          </Row>
          <Button testID="run-generate" title={`Generate ${gen.count} question${gen.count > 1 ? 's' : ''}`} icon="sparkles" loading={genBusy} disabled={!canAi} onPress={() => void runGenerate()} />
          {genError ? <Banner tone="danger" message={genError} /> : null}
          {genResult ? (
            <Banner
              tone={genResult.generated ? 'success' : 'warning'}
              title={`${genResult.generated} generated via ${genResult.provider ?? '—'}${genResult.fallbackUsed ? ' (fallback)' : ''}`}
              message={`${genResult.verified} verified · ${genResult.needsReview} need review · ${genResult.flagged} flagged (Groq/Gemini disagree) · ${genResult.pending} pending · ${genResult.duplicates} duplicates skipped · ${genResult.rejected} rejected${genResult.errors.length ? `. ${genResult.errors[0]}` : ''}`}
            />
          ) : null}
        </Card>
      ) : null}

      <Card style={{ gap: space.md }}>
        <TextField testID="bank-search" placeholder="Search questions (e.g. bearing capacity, Manning, depreciation)" value={search} onChangeText={(t) => { setSearch(t); setLimit(PAGE); }} />
        <Row gap={space.sm} wrap>
          <Chip label="All subjects" selected={!subject} onPress={() => setSubject(null)} />
          {SUBJECTS.map((s) => (
            <Chip key={s.code} label={s.shortName} selected={subject === s.code} onPress={() => setSubject(s.code)} />
          ))}
        </Row>
        <Row gap={space.sm} wrap>
          <Chip label="Any difficulty" selected={!difficulty} onPress={() => setDifficulty(null)} />
          {DIFFICULTIES.map((d) => (
            <Chip key={d} label={DIFFICULTY_LABELS[d]} selected={difficulty === d} onPress={() => setDifficulty(d)} />
          ))}
        </Row>
        <Row gap={space.sm} wrap>
          <Chip label="Any type" selected={!type} onPress={() => setType(null)} />
          {QUESTION_TYPES.map((t) => (
            <Chip key={t} label={QUESTION_TYPE_LABELS[t]} selected={type === t} onPress={() => setType(t)} />
          ))}
        </Row>
        <Segmented value={statusFilter} onChange={setStatusFilter} options={[{ value: 'all', label: 'All' }, { value: 'verified', label: 'Verified' }, { value: 'pending', label: 'Review' }, { value: 'flagged', label: 'Flagged' }, { value: 'bookmarked', label: 'Bookmarked' }]} />
        <Txt variant="small" color="textMuted" testID="bank-count">{filtered.length} question{filtered.length === 1 ? '' : 's'}</Txt>
      </Card>

      <Col gap={space.sm}>
        {filtered.slice(0, limit).map((q) => (
          <Card key={q.id} onPress={() => router.navigate({ pathname: '/question/[id]', params: { id: q.id } })} style={{ gap: 8 }} testID="bank-item" accessibilityLabel={`Open question: ${richToPlain(q.stem).slice(0, 80)}`}>
            <Row justify="space-between" align="flex-start" gap={space.sm}>
              <View style={{ flex: 1 }}>
                <QuestionMeta q={q} />
              </View>
              <IconButton icon="bookmark" label={isBm(q) ? 'Remove bookmark' : 'Bookmark'} active={isBm(q)} onPress={() => void toggleBookmark(q.id)} size={36} />
            </Row>
            <Txt numberOfLines={3}>{richToPlain(q.stem)}</Txt>
          </Card>
        ))}
        {filtered.length > limit ? <Button title={`Show more (${filtered.length - limit} left)`} variant="secondary" onPress={() => setLimit(limit + PAGE)} /> : null}
        {filtered.length === 0 ? (
          <Card style={{ alignItems: 'center', gap: 8, paddingVertical: space.xl }}>
            <Icon name="search" size={28} color={colors.textMuted} />
            <Txt color="textMuted">No questions match these filters.</Txt>
          </Card>
        ) : null}
      </Col>
    </Screen>
  );
}
