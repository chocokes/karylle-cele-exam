import type { SubjectCode } from '@karylle/shared';

export const palette = {
  navy950: '#061226',
  navy900: '#0B1F3A',
  navy800: '#102A4C',
  navy700: '#17375F',
  navy600: '#1F4A7A',
  navy500: '#2C5F96',
  cyan600: '#0095B3',
  cyan500: '#00B8D9',
  cyan400: '#38CCE8',
  cyan100: '#D7F6FC',
  white: '#FFFFFF',
  slate50: '#F4F7FB',
  slate100: '#EAF0F7',
  slate200: '#D6E0EC',
  slate300: '#B9C7D8',
  slate400: '#8A9BB2',
  slate500: '#64788F',
  slate600: '#4A5D78',
  green600: '#13834A',
  green500: '#16A34A',
  green100: '#DCF5E5',
  amber600: '#B45309',
  amber500: '#D97706',
  amber100: '#FDF0D5',
  red600: '#B42318',
  red500: '#DC2626',
  red100: '#FDE4E2',
  blue500: '#5B8DEF',
};

export interface ThemeColors {
  background: string;
  surface: string;
  surfaceAlt: string;
  surfaceRaised: string;
  text: string;
  textMuted: string;
  textInverse: string;
  border: string;
  borderStrong: string;
  primary: string;
  primaryText: string;
  accent: string;
  accentText: string;
  accentSoft: string;
  success: string;
  successSoft: string;
  warning: string;
  warningSoft: string;
  danger: string;
  dangerSoft: string;
  nav: string;
  navText: string;
  navActive: string;
  grid: string;
  overlay: string;
  focus: string;
}

export const lightColors: ThemeColors = {
  background: palette.slate50,
  surface: palette.white,
  surfaceAlt: palette.slate100,
  surfaceRaised: palette.white,
  text: palette.navy900,
  textMuted: palette.slate600,
  textInverse: palette.white,
  border: palette.slate200,
  borderStrong: palette.slate300,
  primary: palette.navy900,
  primaryText: palette.white,
  accent: palette.cyan500,
  accentText: '#00768C',
  accentSoft: palette.cyan100,
  success: palette.green600,
  successSoft: palette.green100,
  warning: palette.amber600,
  warningSoft: palette.amber100,
  danger: palette.red600,
  dangerSoft: palette.red100,
  nav: palette.navy900,
  navText: '#B9C9DE',
  navActive: palette.cyan500,
  grid: 'rgba(11,31,58,0.06)',
  overlay: 'rgba(6,18,38,0.55)',
  focus: palette.cyan500,
};

export const darkColors: ThemeColors = {
  background: palette.navy950,
  surface: '#0D1F3A',
  surfaceAlt: '#132B4D',
  surfaceRaised: '#163259',
  text: '#EAF2FB',
  textMuted: '#9FB3CC',
  textInverse: palette.navy900,
  border: '#1F3B63',
  borderStrong: '#2C4E7D',
  primary: palette.cyan500,
  primaryText: palette.navy950,
  accent: palette.cyan500,
  accentText: palette.cyan400,
  accentSoft: 'rgba(0,184,217,0.16)',
  success: '#34D07A',
  successSoft: 'rgba(52,208,122,0.15)',
  warning: '#F5B544',
  warningSoft: 'rgba(245,181,68,0.15)',
  danger: '#FF7A6E',
  dangerSoft: 'rgba(255,122,110,0.15)',
  nav: '#081833',
  navText: '#9FB3CC',
  navActive: palette.cyan500,
  grid: 'rgba(0,184,217,0.07)',
  overlay: 'rgba(0,0,0,0.6)',
  focus: palette.cyan400,
};

/**
 * Subject identity colors for charts — validated categorical slots (CVD + normal-vision separation,
 * all pairs) in both modes. Light-mode orange/aqua are < 3:1 on white, so charts always pair them
 * with visible text labels and a table view.
 */
export const subjectColors: Record<'light' | 'dark', Record<SubjectCode, string>> = {
  light: { SAD: '#257de0', AMSTC: '#f47230', HGE: '#00b894' },
  dark: { SAD: '#338ced', AMSTC: '#e76624', HGE: '#00a888' },
};
/** Back-compat accessor (light). Prefer useTheme().subject. */
export const subjectColor = subjectColors.light;

export const fonts = {
  regular: 'IBMPlexSans_400Regular',
  medium: 'IBMPlexSans_500Medium',
  semibold: 'IBMPlexSans_600SemiBold',
  bold: 'IBMPlexSans_700Bold',
  mono: 'IBMPlexMono_500Medium',
  monoBold: 'IBMPlexMono_600SemiBold',
};

export const space = { xxs: 2, xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32, xxxl: 48 };
export const radius = { sm: 6, md: 10, lg: 14, xl: 20, pill: 999 };

export const type = {
  display: { fontSize: 30, lineHeight: 38, fontFamily: fonts.bold },
  h1: { fontSize: 24, lineHeight: 31, fontFamily: fonts.bold },
  h2: { fontSize: 19, lineHeight: 26, fontFamily: fonts.semibold },
  h3: { fontSize: 16, lineHeight: 22, fontFamily: fonts.semibold },
  body: { fontSize: 15, lineHeight: 23, fontFamily: fonts.regular },
  bodyStrong: { fontSize: 15, lineHeight: 23, fontFamily: fonts.semibold },
  question: { fontSize: 17, lineHeight: 27, fontFamily: fonts.regular },
  small: { fontSize: 13, lineHeight: 19, fontFamily: fonts.regular },
  smallStrong: { fontSize: 13, lineHeight: 19, fontFamily: fonts.semibold },
  caption: { fontSize: 11.5, lineHeight: 16, fontFamily: fonts.medium, letterSpacing: 0.4 },
  overline: { fontSize: 11, lineHeight: 15, fontFamily: fonts.semibold, letterSpacing: 1.4, textTransform: 'uppercase' as const },
  mono: { fontSize: 15, lineHeight: 22, fontFamily: fonts.mono },
};
