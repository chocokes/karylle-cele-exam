import { router } from 'expo-router';
import { useEffect, useRef } from 'react';
import { Animated, Easing, Text, View } from 'react-native';
import { AppMark, TrussIllustration } from '@/components/illustrations/Structures';
import { EngineeringGrid } from '@/components/illustrations/EngineeringGrid';
import { useData } from '@/database/store';
import { useLayout } from '@/hooks/useLayout';
import { useSession } from '@/services/session';
import { fonts, palette } from '@/theme/tokens';

/** Splash screen: brand animation, then route to onboarding, login or the dashboard. */
export default function Splash() {
  const status = useSession((s) => s.status);
  const onboardingDone = useData((s) => s.onboardingDone);
  const l = useLayout();
  const fade = useRef(new Animated.Value(0)).current;
  const draw = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.timing(fade, { toValue: 1, duration: 450, useNativeDriver: true }),
      Animated.timing(draw, { toValue: 1, duration: 900, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
    ]).start();
  }, [fade, draw]);

  useEffect(() => {
    if (status === 'loading') return;
    const t = setTimeout(() => {
      if (!onboardingDone) router.replace('/onboarding');
      else if (status === 'signedOut') router.replace('/login');
      else router.replace('/home');
    }, 1100);
    return () => clearTimeout(t);
  }, [status, onboardingDone]);

  return (
    <View testID="splash" style={{ flex: 1, backgroundColor: palette.navy900, alignItems: 'center', justifyContent: 'center' }}>
      <View style={{ position: 'absolute', inset: 0, opacity: 0.6 } as any}>
        <EngineeringGrid />
      </View>
      <Animated.View style={{ opacity: fade, alignItems: 'center', gap: 18, paddingHorizontal: 24 }}>
        <AppMark size={84} />
        <Text accessibilityRole="header" style={{ color: '#FFFFFF', fontFamily: fonts.bold, fontSize: l.isPhone ? 28 : 36, textAlign: 'center' }}>
          Karylle CELE Exam
        </Text>
        <Text style={{ color: '#7FE3F5', fontFamily: fonts.medium, fontSize: 13, letterSpacing: 2, textAlign: 'center' }}>CIVIL ENGINEER LICENSURE EXAM SIMULATOR · PRC 2026</Text>
        <Animated.View style={{ transform: [{ scaleX: draw }], marginTop: 12 }}>
          <TrussIllustration width={Math.min(360, l.width - 48)} />
        </Animated.View>
      </Animated.View>
    </View>
  );
}
