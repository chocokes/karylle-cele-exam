import { IBMPlexMono_500Medium, IBMPlexMono_600SemiBold } from '@expo-google-fonts/ibm-plex-mono';
import { IBMPlexSans_400Regular, IBMPlexSans_500Medium, IBMPlexSans_600SemiBold, IBMPlexSans_700Bold, useFonts } from '@expo-google-fonts/ibm-plex-sans';
import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { autoSubmitExpired, initStore, useData } from '@/database/store';
import { registerServiceWorker } from '@/services/pwa';
import { loadSession, useSession } from '@/services/session';
import { startSyncLoop } from '@/services/sync';
import { AppThemeProvider, useTheme } from '@/theme/ThemeProvider';

SplashScreen.preventAutoHideAsync().catch(() => undefined);

function Navigator() {
  const { dark, colors } = useTheme();
  const navTheme = {
    ...(dark ? DarkTheme : DefaultTheme),
    colors: { ...(dark ? DarkTheme : DefaultTheme).colors, background: colors.background, card: colors.surface, text: colors.text, border: colors.border, primary: colors.accent },
  };
  return (
    <ThemeProvider value={navTheme}>
      <StatusBar style={dark ? 'light' : 'dark'} />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.background }, animation: 'fade' }}>
        <Stack.Screen name="index" />
        <Stack.Screen name="onboarding" />
        <Stack.Screen name="login" />
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="exam/session/[sessionId]" options={{ gestureEnabled: false }} />
      </Stack>
    </ThemeProvider>
  );
}

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    IBMPlexSans_400Regular,
    IBMPlexSans_500Medium,
    IBMPlexSans_600SemiBold,
    IBMPlexSans_700Bold,
    IBMPlexMono_500Medium,
    IBMPlexMono_600SemiBold,
  });
  const ready = useData((s) => s.ready);
  const status = useSession((s) => s.status);
  const theme = useData((s) => s.profile?.theme ?? 'system');
  const [booted, setBooted] = useState(false);

  useEffect(() => {
    registerServiceWorker();
    (async () => {
      await initStore();
      await loadSession();
      // Time may have run out while the app was closed: auto-submit those sessions.
      await autoSubmitExpired();
      setBooted(true);
    })();
  }, []);

  useEffect(() => {
    if ((fontsLoaded || fontError) && ready && booted) SplashScreen.hideAsync().catch(() => undefined);
  }, [fontsLoaded, fontError, ready, booted]);

  useEffect(() => {
    if (status !== 'signedIn') return;
    return startSyncLoop();
  }, [status]);

  if (!(fontsLoaded || fontError) || !ready || !booted) return null;
  return (
    <SafeAreaProvider>
      <AppThemeProvider preference={theme}>
        <Navigator />
      </AppThemeProvider>
    </SafeAreaProvider>
  );
}
