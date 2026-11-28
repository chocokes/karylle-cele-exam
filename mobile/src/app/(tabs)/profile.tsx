import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { Banner, Button, Card, KeyValue, Row, Screen, TextField, Txt } from '@/components/ui';
import { updateProfile, useData } from '@/database/store';
import { useAnalytics } from '@/hooks/useAnalytics';
import { useSession } from '@/services/session';
import { useTheme } from '@/theme/ThemeProvider';
import { fonts, space } from '@/theme/tokens';

export default function Profile() {
  const profile = useData((s) => s.profile);
  const user = useSession((s) => s.user);
  const status = useSession((s) => s.status);
  const a = useAnalytics();
  const { colors } = useTheme();
  const [name, setName] = useState(profile?.displayName ?? '');
  const [school, setSchool] = useState(profile?.school ?? '');
  const [target, setTarget] = useState(profile?.targetExam ?? '');
  const [goal, setGoal] = useState(String(profile?.dailyGoal ?? 20));
  const [saved, setSaved] = useState(false);
  useEffect(() => {
    setName(profile?.displayName ?? '');
    setSchool(profile?.school ?? '');
    setTarget(profile?.targetExam ?? '');
    setGoal(String(profile?.dailyGoal ?? 20));
  }, [profile?.updatedAt]);

  const save = async () => {
    const g = Math.max(1, Math.min(500, Number(goal) || 20));
    await updateProfile({ displayName: name.trim() || 'Engineer', school: school.trim() || null, targetExam: target.trim() || null, dailyGoal: g });
    setSaved(true);
    setTimeout(() => setSaved(false), 2500);
  };
  const initials = (profile?.displayName ?? 'E').split(/\s+/).map((p) => p[0]).slice(0, 2).join('').toUpperCase();

  return (
    <Screen testID="profile-screen" title="Profile" subtitle="Your profile syncs to every device you sign in on." maxWidth={820}>
      <Card style={{ flexDirection: 'row', alignItems: 'center', gap: space.lg }}>
        <View style={{ width: 64, height: 64, borderRadius: 32, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' }}>
          <Txt style={{ color: colors.primaryText, fontFamily: fonts.bold, fontSize: 24 }}>{initials}</Txt>
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <Txt variant="h2">{profile?.displayName ?? 'Engineer'}</Txt>
          <Txt variant="small" color="textMuted">{status === 'signedIn' ? user?.email : 'Offline guest (not synced)'}</Txt>
          {user?.isOwner ? <Txt variant="caption" color="accentText">Owner account</Txt> : null}
        </View>
      </Card>
      {saved ? <Banner tone="success" message="Profile saved." /> : null}
      <Card style={{ gap: space.md }}>
        <TextField testID="profile-name" label="Display name" value={name} onChangeText={setName} />
        <TextField label="School / review center" value={school} onChangeText={setSchool} placeholder="optional" />
        <TextField label="Target examination" value={target} onChangeText={setTarget} placeholder="e.g. CELE May 2027" />
        <TextField label="Daily goal (questions)" value={goal} onChangeText={(t) => setGoal(t.replace(/\D/g, ''))} keyboardType="number-pad" />
        <Button testID="profile-save" title="Save profile" onPress={() => void save()} />
      </Card>
      <Card style={{ gap: 0 }}>
        <Txt variant="h3" style={{ marginBottom: 6 }}>Study summary</Txt>
        <KeyValue k="Questions answered" v={String(a.totalAnswered)} />
        <KeyValue k="Overall average" v={a.overallAverage == null ? '—' : `${a.overallAverage}%`} />
        <KeyValue k="Readiness (simulator estimate)" v={`${a.readiness.score.toFixed(0)} / 100`} />
        <KeyValue k="Study streak" v={`${a.streak} days`} />
        <KeyValue k="Simulations" v={String(a.exams.length)} />
      </Card>
      <Row gap={space.sm}>
        <Button title="Settings" icon="settings" variant="secondary" onPress={() => router.navigate('/settings')} />
        <Button title="Device sync" icon="sync" variant="secondary" onPress={() => router.navigate('/sync')} />
      </Row>
    </Screen>
  );
}
