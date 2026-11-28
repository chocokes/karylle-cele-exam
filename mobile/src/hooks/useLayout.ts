import { Platform, useWindowDimensions } from 'react-native';

export type Breakpoint = 'xs' | 'sm' | 'md' | 'lg' | 'xl' | 'xxl';

/** Responsive breakpoints shared by every screen (phones → tablets → laptops → wide desktops). */
export function breakpointFor(width: number): Breakpoint {
  if (width < 360) return 'xs';
  if (width < 480) return 'sm';
  if (width < 768) return 'md';
  if (width < 1024) return 'lg';
  if (width < 1440) return 'xl';
  return 'xxl';
}

export interface LayoutInfo {
  width: number;
  height: number;
  bp: Breakpoint;
  isPhone: boolean;
  isTablet: boolean;
  isDesktop: boolean;
  landscape: boolean;
  /** Navigation pattern: bottom bar (phones), icon rail (tablets) or full sidebar (desktop). */
  nav: 'bottom' | 'rail' | 'sidebar';
  gutter: number;
  contentMaxWidth: number;
  /** Suggested number of columns for card grids. */
  columns: 1 | 2 | 3 | 4;
  isWeb: boolean;
}

export function useLayout(): LayoutInfo {
  const { width, height } = useWindowDimensions();
  const bp = breakpointFor(width);
  const isPhone = bp === 'xs' || bp === 'sm' || bp === 'md';
  const isTablet = bp === 'lg';
  const isDesktop = bp === 'xl' || bp === 'xxl';
  return {
    width,
    height,
    bp,
    isPhone,
    isTablet,
    isDesktop,
    landscape: width > height,
    nav: isPhone ? 'bottom' : isTablet ? 'rail' : 'sidebar',
    gutter: bp === 'xs' ? 12 : isPhone ? 16 : isTablet ? 24 : 32,
    contentMaxWidth: bp === 'xxl' ? 1320 : 1160,
    columns: bp === 'xs' || bp === 'sm' ? 1 : bp === 'md' ? 2 : bp === 'lg' ? 2 : bp === 'xl' ? 3 : 4,
    isWeb: Platform.OS === 'web',
  };
}
