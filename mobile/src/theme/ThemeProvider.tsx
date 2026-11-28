import { createContext, useContext, useMemo, type ReactNode } from 'react';
import { useColorScheme } from 'react-native';
import type { SubjectCode } from '@karylle/shared';
import { darkColors, lightColors, subjectColors, type ThemeColors } from './tokens';

export interface Theme {
  dark: boolean;
  colors: ThemeColors;
  subject: Record<SubjectCode, string>;
}

const ThemeContext = createContext<Theme>({ dark: false, colors: lightColors, subject: subjectColors.light });

export function AppThemeProvider({ preference, children }: { preference: 'system' | 'light' | 'dark'; children: ReactNode }) {
  const system = useColorScheme();
  const dark = preference === 'dark' || (preference === 'system' && system === 'dark');
  const value = useMemo(() => ({ dark, colors: dark ? darkColors : lightColors, subject: dark ? subjectColors.dark : subjectColors.light }), [dark]);
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): Theme {
  return useContext(ThemeContext);
}
