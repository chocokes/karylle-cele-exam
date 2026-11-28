import { Redirect, router, usePathname } from 'expo-router';
import { TabList, TabSlot, TabTrigger, Tabs, type TabTriggerSlotProps } from 'expo-router/ui';
import { forwardRef, useState, type ReactNode } from 'react';
import { Pressable, ScrollView, Text, View, type ViewProps } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppMark } from '@/components/illustrations/Structures';
import { Dialog, Icon, Txt, type IconName } from '@/components/ui';
import { useData } from '@/database/store';
import { useLayout } from '@/hooks/useLayout';
import { useOnline } from '@/hooks/useOnline';
import { useSession } from '@/services/session';
import { useTheme } from '@/theme/ThemeProvider';
import { fonts, radius, space } from '@/theme/tokens';

interface NavDef {
  name: string;
  href: string;
  label: string;
  icon: IconName;
  primary?: boolean;
}

/** Main navigation (spec order) followed by secondary destinations. */
const NAV: NavDef[] = [
  { name: 'home', href: '/home', label: 'Home', icon: 'home', primary: true },
  { name: 'board', href: '/board', label: 'Board Simulation', icon: 'exam', primary: true },
  { name: 'practice', href: '/practice', label: 'Practice', icon: 'practice', primary: true },
  { name: 'tutor', href: '/tutor', label: 'AI Tutor', icon: 'tutor', primary: true },
  { name: 'bank', href: '/bank', label: 'Question Bank', icon: 'bank' },
  { name: 'formulas', href: '/formulas', label: 'Formula Library', icon: 'formula' },
  { name: 'analytics', href: '/analytics', label: 'Analytics', icon: 'analytics' },
  { name: 'settings', href: '/settings', label: 'Settings', icon: 'settings' },
  { name: 'mistakes', href: '/mistakes', label: 'Learn From My Mistakes', icon: 'mistakes' },
  { name: 'history', href: '/history', label: 'Examination History', icon: 'history' },
  { name: 'profile', href: '/profile', label: 'Profile', icon: 'profile' },
  { name: 'sync', href: '/sync', label: 'Device Sync', icon: 'sync' },
];

const SHORT: Record<string, string> = { board: 'Board Exam', bank: 'Bank', formulas: 'Formulas', mistakes: 'Mistakes', history: 'History', sync: 'Sync' };

const NavItem = forwardRef<any, TabTriggerSlotProps & { def: NavDef; mode: 'bottom' | 'rail' | 'sidebar'; hiddenInBottom?: boolean }>(function NavItem(
  { def, mode, hiddenInBottom, isFocused, ...props },
  ref,
) {
  const { colors } = useTheme();
  if (mode === 'bottom' && hiddenInBottom) return <View ref={ref} style={{ display: 'none' }} />;
  const color = isFocused ? colors.navActive : colors.navText;
  if (mode === 'sidebar') {
    return (
      <Pressable
        ref={ref}
        {...props}
        testID={`nav-${def.name}`}
        accessibilityRole="link"
        accessibilityLabel={def.label}
        aria-selected={!!isFocused}
        style={(s: any) => ({
          flexDirection: 'row',
          alignItems: 'center',
          gap: 12,
          paddingHorizontal: 12,
          minHeight: 42,
          borderRadius: radius.md,
          backgroundColor: isFocused ? 'rgba(0,184,217,0.14)' : s.hovered ? 'rgba(255,255,255,0.06)' : 'transparent',
        })}
      >
        <Icon name={def.icon} size={20} color={color} />
        <Text numberOfLines={1} style={{ color: isFocused ? '#FFFFFF' : colors.navText, fontFamily: isFocused ? fonts.semibold : fonts.medium, fontSize: 14.5, flexShrink: 1 }}>
          {def.label}
        </Text>
      </Pressable>
    );
  }
  return (
    <Pressable
      ref={ref}
      {...props}
      testID={`nav-${def.name}`}
      accessibilityRole="link"
      accessibilityLabel={def.label}
      aria-selected={!!isFocused}
      style={(s: any) => ({
        flex: mode === 'bottom' ? 1 : undefined,
        alignItems: 'center',
        justifyContent: 'center',
        gap: 3,
        minHeight: mode === 'bottom' ? 56 : 60,
        width: mode === 'rail' ? 76 : undefined,
        borderRadius: radius.md,
        backgroundColor: mode === 'rail' && isFocused ? 'rgba(0,184,217,0.14)' : s.hovered ? 'rgba(255,255,255,0.06)' : 'transparent',
      })}
    >
      <Icon name={def.icon} size={22} color={color} />
      <Text numberOfLines={1} style={{ color, fontFamily: isFocused ? fonts.semibold : fonts.medium, fontSize: 11 }}>
        {SHORT[def.name] ?? def.label.replace('AI ', 'AI ')}
      </Text>
    </Pressable>
  );
});

function NavContainer({ mode, children, onMore, ...props }: ViewProps & { mode: 'bottom' | 'rail' | 'sidebar'; onMore: () => void; children: ReactNode }) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { online, serverReachable } = useOnline();
  const status = useSession((s) => s.status);
  const syncStatus = useData((s) => s.meta.status);
  const pending = useData((s) => s.outbox.length);
  const name = useData((s) => s.profile?.displayName ?? 'Engineer');
  if (mode === 'bottom') {
    return (
      <View {...props} style={{ flexDirection: 'row', backgroundColor: colors.nav, paddingBottom: Math.max(insets.bottom, 6), paddingTop: 6, paddingHorizontal: 4, borderTopWidth: 1, borderTopColor: 'rgba(0,184,217,0.25)' }}>
        {children}
        <Pressable testID="nav-more" accessibilityRole="button" accessibilityLabel="More destinations" onPress={onMore} style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 3, minHeight: 56 }}>
          <Icon name="grid" size={22} color={colors.navText} />
          <Text style={{ color: colors.navText, fontFamily: fonts.medium, fontSize: 11 }}>More</Text>
        </Pressable>
      </View>
    );
  }
  const rail = mode === 'rail';
  const statusText = !online ? 'Offline' : status !== 'signedIn' ? 'Local only' : syncStatus === 'syncing' ? 'Syncing…' : !serverReachable ? 'Server unreachable' : pending ? `${pending} pending` : 'Synced';
  return (
    <View {...props} style={{ width: rail ? 92 : 252, backgroundColor: colors.nav, paddingTop: insets.top + space.lg, paddingBottom: insets.bottom + space.md, paddingHorizontal: rail ? 8 : 14, borderRightWidth: 1, borderRightColor: 'rgba(0,184,217,0.2)' }}>
      <ScrollView contentContainerStyle={{ gap: rail ? 4 : 2, alignItems: rail ? 'center' : 'stretch', flexGrow: 1 }} showsVerticalScrollIndicator={false}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: space.lg, paddingHorizontal: rail ? 0 : 6 }}>
          <AppMark size={rail ? 40 : 38} />
          {!rail ? (
            <View>
              <Text style={{ color: '#FFFFFF', fontFamily: fonts.bold, fontSize: 15.5 }}>Karylle CELE Exam</Text>
              <Text style={{ color: '#7FE3F5', fontFamily: fonts.medium, fontSize: 11, letterSpacing: 1 }}>PRC 2026 PROGRAM</Text>
            </View>
          ) : null}
        </View>
        {children}
      </ScrollView>
      <Pressable testID="nav-sync-status" onPress={() => router.navigate('/sync')} accessibilityRole="button" accessibilityLabel={`Sync status: ${statusText}`} style={{ marginTop: space.md, flexDirection: rail ? 'column' : 'row', alignItems: 'center', gap: 8, padding: 10, borderRadius: radius.md, backgroundColor: 'rgba(255,255,255,0.05)' }}>
        <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: !online || !serverReachable ? '#F5B544' : '#34D07A' }} />
        <View style={{ flexShrink: 1 }}>
          {!rail ? <Text numberOfLines={1} style={{ color: '#FFFFFF', fontFamily: fonts.medium, fontSize: 13 }}>{name}</Text> : null}
          <Text numberOfLines={1} style={{ color: colors.navText, fontFamily: fonts.regular, fontSize: rail ? 10 : 12 }}>{statusText}</Text>
        </View>
      </Pressable>
    </View>
  );
}

function SectionLabel({ mode, label }: { mode: 'bottom' | 'rail' | 'sidebar'; label: string }) {
  const { colors } = useTheme();
  if (mode !== 'sidebar') return mode === 'rail' ? <View style={{ height: 1, alignSelf: 'stretch', backgroundColor: 'rgba(255,255,255,0.08)', marginVertical: 8 }} /> : null;
  return <Text style={{ color: colors.navText, opacity: 0.7, fontFamily: fonts.semibold, fontSize: 10.5, letterSpacing: 1.4, marginTop: 14, marginBottom: 4, paddingHorizontal: 12 }}>{label}</Text>;
}

export default function TabsLayout() {
  const l = useLayout();
  const status = useSession((s) => s.status);
  const [moreOpen, setMoreOpen] = useState(false);
  const pathname = usePathname();
  const { colors } = useTheme();
  if (status === 'signedOut') return <Redirect href="/login" />;
  const mode = l.nav;
  const bottomVisible = new Set(['home', 'board', 'practice', 'tutor']);
  return (
    <>
      <Tabs style={{ flex: 1, flexDirection: mode === 'bottom' ? 'column' : 'row-reverse' }}>
        <TabSlot style={{ flex: 1 }} />
        <TabList asChild>
          <NavContainer mode={mode} onMore={() => setMoreOpen(true)}>
            <SectionLabel mode={mode} label="MAIN" />
            {NAV.slice(0, 8).map((d) => (
              <TabTrigger key={d.name} name={d.name} href={d.href as any} asChild>
                <NavItem def={d} mode={mode} hiddenInBottom={!bottomVisible.has(d.name)} />
              </TabTrigger>
            ))}
            <SectionLabel mode={mode} label="STUDY TOOLS" />
            {NAV.slice(8).map((d) => (
              <TabTrigger key={d.name} name={d.name} href={d.href as any} asChild>
                <NavItem def={d} mode={mode} hiddenInBottom />
              </TabTrigger>
            ))}
          </NavContainer>
        </TabList>
      </Tabs>
      <Dialog visible={moreOpen} onClose={() => setMoreOpen(false)} title="More" testID="more-sheet">
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
          {NAV.filter((d) => !bottomVisible.has(d.name)).map((d) => {
            const active = pathname === d.href;
            return (
              <Pressable
                key={d.name}
                testID={`more-${d.name}`}
                accessibilityRole="link"
                onPress={() => {
                  setMoreOpen(false);
                  router.navigate(d.href as any);
                }}
                style={{ width: '48%', flexGrow: 1, flexDirection: 'row', alignItems: 'center', gap: 10, padding: 14, borderRadius: radius.md, borderWidth: 1.5, borderColor: active ? colors.accent : colors.border, backgroundColor: active ? colors.accentSoft : colors.surface }}
              >
                <Icon name={d.icon} size={20} color={colors.accentText} />
                <Txt variant="smallStrong" style={{ flexShrink: 1 }}>{d.label}</Txt>
              </Pressable>
            );
          })}
        </View>
      </Dialog>
    </>
  );
}
