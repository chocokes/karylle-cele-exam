import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useState } from 'react';
import { ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { SUBJECTS, formatDuration } from '@karylle/shared';
import { AppMark, TrussIllustration } from '@/components/illustrations/Structures';
import { EngineeringGrid } from '@/components/illustrations/EngineeringGrid';
import { Badge, Button, Card, Icon, Row, Txt, type IconName } from '@/components/ui';
import { setOnboardingDone } from '@/database/store';
import { useLayout } from '@/hooks/useLayout';
import { useSession } from '@/services/session';
import { useTheme } from '@/theme/ThemeProvider';
import { palette, radius, space } from '@/theme/tokens';

const SLIDES: { title: string; body: string; icon: IconName }[] = [
  { title: 'The real PRC 2026 schedule', body: 'Three subjects, official time limits and weights: 6 h, 5 h and 4 h sessions over two days — or practice one subject at a time.', icon: 'exam' },
  { title: 'Learn the HOW and the WHY', body: 'Every question has the governing formula, a full solution and why each wrong choice is tempting. An AI Civil Engineering teacher explains your exact mistake.', icon: 'sparkles' },
  { title: 'Study anywhere, even offline', body: 'Questions, formulas, results and progress live on your device and sync across your phone, tablet and laptop when you are back online.', icon: 'cloud' },
];

export default function Onboarding() {
  const [i, setI] = useState(0);
  const l = useLayout();
  const insets = useSafeAreaInsets();
  const { colors } = useTheme();
  const status = useSession((s) => s.status);
  const finish = async () => {
    await setOnboardingDone();
    router.replace(status === 'signedOut' ? '/login' : '/home');
  };
  const slide = SLIDES[i];
  const wide = !l.isPhone;
  const dots = (
    <Row gap={6}>
      {SLIDES.map((_, k) => (
        <View key={k} style={{ width: k === i ? 22 : 8, height: 8, borderRadius: 4, backgroundColor: k === i ? colors.accent : wide ? colors.border : 'rgba(255,255,255,0.3)' }} />
      ))}
    </Row>
  );
  const buttons = (
    <Row gap={space.sm} justify="space-between">
      <Button title="Skip" variant="ghost" onPress={finish} testID="onboarding-skip" />
      {i < SLIDES.length - 1 ? (
        <Button title="Next" iconRight="chevronRight" onPress={() => setI(i + 1)} testID="onboarding-next" />
      ) : (
        <Button title="Get started" variant="accent" iconRight="chevronRight" onPress={finish} testID="onboarding-start" />
      )}
    </Row>
  );
  const actions = (
    <>
      {dots}
      {buttons}
    </>
  );
  return (
    <View testID="onboarding" style={{ flex: 1, backgroundColor: palette.navy900 }}>
      <StatusBar style="light" />
      <EngineeringGrid />
      <ScrollView contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', padding: l.gutter, paddingTop: insets.top + space.xl, paddingBottom: wide ? insets.bottom + space.xl : space.lg }}>
        <View style={{ width: '100%', maxWidth: 1040, alignSelf: 'center', flexDirection: wide ? 'row' : 'column', gap: space.xxl, alignItems: 'center' }}>
          <View style={{ flex: wide ? 1 : undefined, gap: space.lg, alignItems: wide ? 'flex-start' : 'center' }}>
            <Row gap={12}>
              <AppMark size={48} />
              <Txt variant="h2" style={{ color: '#fff' }}>Karylle CELE Exam</Txt>
            </Row>
            <TrussIllustration width={Math.min(420, l.width - l.gutter * 2)} />
            <Badge label="ORIGINAL AI-GENERATED PRACTICE QUESTIONS" tone="navy" />
          </View>
          <Card style={{ flex: wide ? 1 : undefined, width: wide ? undefined : '100%', maxWidth: 520, gap: space.lg, padding: space.xl }}>
            <View style={{ width: 52, height: 52, borderRadius: radius.lg, backgroundColor: colors.accentSoft, alignItems: 'center', justifyContent: 'center' }}>
              <Icon name={slide.icon} size={28} color={colors.accentText} />
            </View>
            <Txt variant="overline" color="accentText">Step {i + 1} of {SLIDES.length}</Txt>
            <Txt variant="h1" accessibilityRole="header">{slide.title}</Txt>
            <Txt color="textMuted">{slide.body}</Txt>
            {i === 0 ? (
              <View style={{ gap: 8 }}>
                {SUBJECTS.map((s) => (
                  <Row key={s.code} justify="space-between" style={{ borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 8 }}>
                    <Txt variant="smallStrong" style={{ flex: 1 }}>{s.dayLabel}: {s.shortName}</Txt>
                    <Txt variant="small" color="textMuted">{formatDuration(s.durationMinutes)} · {s.weightPercent}%</Txt>
                  </Row>
                ))}
              </View>
            ) : null}
            {wide ? actions : null}
          </Card>
        </View>
      </ScrollView>
      {wide ? null : (
        // Phones: keep Skip / Next always visible above the system navigation bar.
        <View style={{ paddingHorizontal: l.gutter, paddingTop: space.md, paddingBottom: insets.bottom + space.md, gap: space.md, backgroundColor: palette.navy900, borderTopWidth: 1, borderTopColor: 'rgba(0,184,217,0.2)' }}>
          <Row justify="center">{dots}</Row>
          <View style={{ backgroundColor: colors.surface, borderRadius: radius.lg, padding: 6 }}>{buttons}</View>
        </View>
      )}
    </View>
  );
}
