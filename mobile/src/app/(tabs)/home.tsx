import { router } from 'expo-router';
import { View } from 'react-native';
import { SIMULATOR_DISCLAIMER, SUBJECT_MAP, SUBJECTS } from '@karylle/shared';
import { HBarChart } from '@/components/charts/Charts';
import { TrussIllustration } from '@/components/illustrations/Structures';
import { Badge, Banner, Button, Card, Col, Grid, Icon, ListRow, Row, Screen, SectionTitle, StatTile, Txt } from '@/components/ui';
import { useData } from '@/database/store';
import { useAnalytics } from '@/hooks/useAnalytics';
import { useLayout } from '@/hooks/useLayout';
import { useOnline } from '@/hooks/useOnline';
import { useSession } from '@/services/session';
import { openRecommendation } from '@/services/navigation';
import { useTheme } from '@/theme/ThemeProvider';
import { fonts, radius, space } from '@/theme/tokens';

function greeting() {
  const h = new Date().getHours();
  return h < 12 ? 'Magandang umaga' : h < 18 ? 'Magandang hapon' : 'Magandang gabi';
}

export default function Home() {
  const l = useLayout();
  const { colors, subject } = useTheme();
  const a = useAnalytics();
  const profile = useData((s) => s.profile);
  const status = useSession((s) => s.status);
  const user = useSession((s) => s.user);
  const { online } = useOnline();
  const sessions = useData((s) => s.sessions);
  const inProgress = Object.values(sessions).find((x) => !x._deleted && x.status === 'in_progress');
  const name = profile?.displayName ?? user?.displayName ?? 'Engineer';
  const goal = profile?.dailyGoal ?? 20;
  const wide = l.isDesktop || (l.isTablet && l.landscape);

  const hero = (
    <Card tone="navy" style={{ padding: l.isPhone ? space.lg : space.xl, overflow: 'hidden' }} testID="readiness-card">
      <View style={{ flexDirection: l.isPhone ? 'column' : 'row', gap: space.lg, alignItems: l.isPhone ? 'flex-start' : 'center' }}>
        <View style={{ flex: 1, gap: 6 }}>
          <Txt variant="overline" style={{ color: '#7FE3F5' }}>Overall CELE readiness</Txt>
          <Row align="flex-end" gap={8}>
            <Txt style={{ color: '#fff', fontFamily: fonts.bold, fontSize: l.isPhone ? 48 : 60, lineHeight: l.isPhone ? 54 : 66 }} testID="readiness-score">
              {a.readiness.score.toFixed(0)}
            </Txt>
            <Txt style={{ color: '#B9C9DE', fontFamily: fonts.semibold, fontSize: 18, marginBottom: 10 }}>/ 100</Txt>
          </Row>
          <Badge label={a.readiness.label} tone="accent" />
          <Txt variant="small" style={{ color: '#B9C9DE', maxWidth: 520 }}>
            Weighted by the official subject weights (35/35/30) and topic coverage ({a.readiness.coverage}%). {SIMULATOR_DISCLAIMER}
          </Txt>
        </View>
        {!l.isPhone ? <TrussIllustration width={Math.min(340, l.width * 0.28)} /> : null}
      </View>
    </Card>
  );

  const stats = (
    <Grid minItemWidth={170} columns={l.isDesktop ? 3 : 2} gap={space.md}>
      <StatTile testID="stat-answered" icon="check" label="Questions answered" value={String(a.totalAnswered)} hint={`${a.answeredToday} today · goal ${goal}`} />
      <StatTile testID="stat-average" icon="target" label="Overall average" value={a.overallAverage == null ? '—' : `${a.overallAverage}%`} hint={a.averageTimeSeconds ? `${a.averageTimeSeconds}s avg per item` : 'Answer questions to begin'} />
      <StatTile testID="stat-streak" icon="history" label="Study streak" value={`${a.streak} day${a.streak === 1 ? '' : 's'}`} hint={a.streak ? 'Keep it going today!' : 'Study today to start a streak'} />
      <StatTile icon="star" label="Strongest subject" value={a.strongest ? `${a.strongest.accuracy}%` : '—'} hint={a.strongest ? SUBJECT_MAP[a.strongest.subject].shortName : 'Not enough data'} />
      <StatTile icon="mistakes" label="Weakest subject" value={a.weakest ? `${a.weakest.accuracy}%` : '—'} hint={a.weakest ? SUBJECT_MAP[a.weakest.subject].shortName : 'Practice 2+ subjects'} />
      <StatTile icon="flag" label="Open mistakes" value={String(a.openMistakes.length)} hint="Re-try them to master the topic" />
    </Grid>
  );

  const subjectsCard = (
    <Card style={{ gap: space.md }}>
      <Row justify="space-between">
        <Txt variant="h3">Subject accuracy</Txt>
        <Button title="Analytics" size="sm" variant="ghost" iconRight="chevronRight" onPress={() => router.navigate('/analytics')} />
      </Row>
      <HBarChart
        testID="subject-bars"
        data={SUBJECTS.map((s) => {
          const st = a.subjectStats.find((x) => x.subject === s.code)!;
          return { key: s.code, label: s.shortName, value: st.accuracy, color: subject[s.code], detail: `${st.correct}/${st.answered} correct · ${st.topicsPracticed}/${st.topicsTotal} topics` };
        })}
      />
    </Card>
  );

  const recent = (
    <Card style={{ gap: 4 }}>
      <Row justify="space-between">
        <Txt variant="h3">Recent examination attempts</Txt>
        <Button title="History" size="sm" variant="ghost" iconRight="chevronRight" onPress={() => router.navigate('/history')} />
      </Row>
      {a.exams.length === 0 ? (
        <Txt variant="small" color="textMuted">No simulations yet. Your first full or subject simulation will appear here.</Txt>
      ) : (
        a.exams.slice(0, 5).map((e) => (
          <ListRow
            key={e.id}
            title={e.title}
            subtitle={`${new Date(e.createdAt).toLocaleDateString()} · ${e.status === 'completed' ? (e.result?.weightedScore != null ? `Weighted ${e.result.weightedScore}%` : `Score ${Object.values(e.result?.subjectScores ?? {}).join('% / ')}%`) : e.status.replace('_', ' ')}`}
            left={<Icon name="exam" size={20} color={colors.accentText} />}
            onPress={() => router.navigate({ pathname: e.status === 'completed' ? '/exam/results/[examId]' : '/exam/[examId]', params: { examId: e.id } })}
          />
        ))
      )}
    </Card>
  );

  const recs = (
    <Card style={{ gap: space.sm }} testID="recommendations">
      <Txt variant="h3">Recommended for you</Txt>
      {a.recommendations.slice(0, 4).map((r) => (
        <Card key={r.id} tone="alt" onPress={() => openRecommendation(r)} style={{ gap: 4, padding: space.md }}>
          <Row justify="space-between" align="flex-start">
            <Txt variant="bodyStrong" style={{ flex: 1 }}>{r.title}</Txt>
            <Icon name="chevronRight" size={18} color={colors.textMuted} />
          </Row>
          <Txt variant="small" color="textMuted">{r.detail}</Txt>
        </Card>
      ))}
      {a.recommendations.length === 0 ? <Txt variant="small" color="textMuted">Great work — keep a mixed daily practice and a weekly full simulation.</Txt> : null}
    </Card>
  );

  const quick = (
    <Card style={{ gap: space.sm }}>
      <Txt variant="h3">Quick start</Txt>
      <Button testID="quick-board" title="Full board simulation" icon="exam" onPress={() => router.navigate('/board')} full />
      <Button testID="quick-practice" title="10-question practice" icon="practice" variant="secondary" onPress={() => router.navigate({ pathname: '/practice', params: { quick: '1' } })} full />
      <Button title="Ask the AI Tutor" icon="tutor" variant="secondary" onPress={() => router.navigate('/tutor')} full />
      <Button title="Formula library" icon="formula" variant="secondary" onPress={() => router.navigate('/formulas')} full />
    </Card>
  );

  return (
    <Screen
      testID="home-screen"
      overline={greeting()}
      title={`Welcome, ${name.split(' ')[0]}`}
      subtitle={status === 'guest' ? 'Offline guest mode — sign in from Settings to sync across devices.' : `Signed in as ${user?.email ?? ''}`}
      right={<Button title="Profile" icon="profile" size="sm" variant="secondary" onPress={() => router.navigate('/profile')} />}
    >
      {!online ? <Banner tone="warning" title="You are offline" message="Exams, practice, the question bank and formulas work offline. AI generation, explanations and the tutor need internet; your progress syncs when you reconnect." icon="wifiOff" /> : null}
      {inProgress ? (
        <Banner
          tone="info"
          title="Examination in progress"
          message={`${SUBJECT_MAP[inProgress.subject].shortName} — your timer is still running.`}
          action={<Button title="Resume examination" size="sm" onPress={() => router.navigate({ pathname: '/exam/session/[sessionId]', params: { sessionId: inProgress.id } })} />}
        />
      ) : null}
      {wide ? (
        <View style={{ flexDirection: 'row', gap: space.lg, alignItems: 'flex-start' }}>
          <Col gap={space.lg} style={{ flex: 2 }}>
            {hero}
            {stats}
            {subjectsCard}
            {recent}
          </Col>
          <Col gap={space.lg} style={{ flex: 1, minWidth: 280 }}>
            {quick}
            {recs}
          </Col>
        </View>
      ) : (
        <>
          {hero}
          {stats}
          {quick}
          {recs}
          {subjectsCard}
          {recent}
        </>
      )}
      <SectionTitle title="" />
      <View style={{ borderRadius: radius.md }}>
        <Txt variant="caption" color="textMuted" align="center">
          All questions are ORIGINAL AI-GENERATED PRACTICE QUESTIONS. Scores are simulator estimates, not official PRC ratings.
        </Txt>
      </View>
    </Screen>
  );
}
