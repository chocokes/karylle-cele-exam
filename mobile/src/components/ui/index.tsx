import { forwardRef, type ReactNode } from 'react';
import {
  ActivityIndicator,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type PressableProps,
  type StyleProp,
  type TextInputProps,
  type TextProps,
  type TextStyle,
  type ViewProps,
  type ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useLayout } from '@/hooks/useLayout';
import { useTheme } from '@/theme/ThemeProvider';
import { fonts, radius, space, type as typeScale, type ThemeColors } from '@/theme/tokens';
import { EngineeringGrid } from '../illustrations/EngineeringGrid';
import { Icon, type IconName } from './Icon';

export { Icon, type IconName };

/* ---------------------------------------------------------------------------------------------- */
/* Text                                                                                             */
/* ---------------------------------------------------------------------------------------------- */

type Variant = keyof typeof typeScale;
type ColorKey = keyof ThemeColors;

export interface TxtProps extends TextProps {
  variant?: Variant;
  color?: ColorKey | (string & {});
  align?: TextStyle['textAlign'];
  weight?: 'regular' | 'medium' | 'semibold' | 'bold';
}

export function Txt({ variant = 'body', color = 'text', align, weight, style, ...rest }: TxtProps) {
  const { colors } = useTheme();
  const c = (colors as any)[color] ?? color;
  return (
    <Text
      {...rest}
      style={[typeScale[variant], { color: c, textAlign: align }, weight ? { fontFamily: fonts[weight] } : null, style]}
    />
  );
}

/* ---------------------------------------------------------------------------------------------- */
/* Layout                                                                                           */
/* ---------------------------------------------------------------------------------------------- */

export function Row({ gap = space.sm, align = 'center', justify, wrap, style, ...rest }: ViewProps & { gap?: number; align?: ViewStyle['alignItems']; justify?: ViewStyle['justifyContent']; wrap?: boolean }) {
  return <View {...rest} style={[{ flexDirection: 'row', alignItems: align, justifyContent: justify, gap, flexWrap: wrap ? 'wrap' : 'nowrap' }, style]} />;
}

export function Col({ gap = space.sm, style, ...rest }: ViewProps & { gap?: number }) {
  return <View {...rest} style={[{ gap }, style]} />;
}

/** Responsive grid: children wrap into `columns` equal columns (1 on phones). */
export function Grid({ columns, gap = space.lg, children, minItemWidth }: { columns?: number; gap?: number; children: ReactNode; minItemWidth?: number }) {
  const l = useLayout();
  let cols = columns ?? l.columns;
  if (minItemWidth) {
    const avail = Math.min(l.width, l.contentMaxWidth) - l.gutter * 2 - (l.nav === 'sidebar' ? 248 : l.nav === 'rail' ? 88 : 0);
    cols = Math.max(1, Math.min(cols, Math.floor((avail + gap) / (minItemWidth + gap))));
  }
  const items = Array.isArray(children) ? children.flat().filter(Boolean) : [children];
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -gap / 2 }}>
      {items.map((child, i) => (
        <View key={i} style={{ width: `${100 / cols}%`, paddingHorizontal: gap / 2, marginBottom: gap }}>
          {child}
        </View>
      ))}
    </View>
  );
}

export interface ScreenProps {
  title?: string;
  subtitle?: string;
  overline?: string;
  right?: ReactNode;
  children: ReactNode;
  scroll?: boolean;
  /** Extra bottom padding (e.g., above the mobile bottom navigation). */
  bottomInset?: boolean;
  maxWidth?: number;
  testID?: string;
  grid?: boolean;
  onBack?: () => void;
}

export function Screen({ title, subtitle, overline, right, children, scroll = true, bottomInset = true, maxWidth, testID, grid = true, onBack }: ScreenProps) {
  const { colors } = useTheme();
  const l = useLayout();
  const insets = useSafeAreaInsets();
  const inner = (
    <View style={{ width: '100%', maxWidth: maxWidth ?? l.contentMaxWidth, alignSelf: 'center', paddingHorizontal: l.gutter, paddingTop: (l.nav === 'bottom' ? insets.top : 0) + (l.isPhone ? space.lg : space.xl), paddingBottom: (bottomInset ? (l.nav === 'bottom' ? 96 : space.xxl) : space.lg) + insets.bottom, gap: space.lg }}>
      {(title || right || onBack) && (
        <View style={{ flexDirection: l.isPhone && right ? 'column' : 'row', alignItems: l.isPhone && right ? 'flex-start' : 'flex-end', justifyContent: 'space-between', gap: space.md }}>
          <View style={{ flexShrink: 1, gap: 2 }}>
            {onBack ? (
              <Pressable onPress={onBack} accessibilityRole="button" accessibilityLabel="Back" style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 4, alignSelf: 'flex-start' }} hitSlop={10}>
                <Icon name="chevronLeft" size={18} color={colors.accentText} />
                <Txt variant="smallStrong" color="accentText">Back</Txt>
              </Pressable>
            ) : null}
            {overline ? <Txt variant="overline" color="accentText">{overline}</Txt> : null}
            {title ? <Txt variant={l.isPhone ? 'h1' : 'display'} accessibilityRole="header">{title}</Txt> : null}
            {subtitle ? <Txt variant="body" color="textMuted">{subtitle}</Txt> : null}
          </View>
          {right ? <Row gap={space.sm} wrap>{right}</Row> : null}
        </View>
      )}
      {children}
    </View>
  );
  return (
    <View testID={testID} style={{ flex: 1, backgroundColor: colors.background }}>
      {grid ? <EngineeringGrid /> : null}
      {scroll ? (
        <ScrollView contentContainerStyle={{ flexGrow: 1 }} keyboardShouldPersistTaps="handled" style={{ flex: 1 }}>
          {inner}
        </ScrollView>
      ) : (
        <View style={{ flex: 1 }}>{inner}</View>
      )}
    </View>
  );
}

/* ---------------------------------------------------------------------------------------------- */
/* Surfaces                                                                                         */
/* ---------------------------------------------------------------------------------------------- */

export function Card({ children, style, padded = true, tone = 'surface', onPress, testID, accessibilityLabel }: { children: ReactNode; style?: StyleProp<ViewStyle>; padded?: boolean; tone?: 'surface' | 'alt' | 'navy' | 'accent'; onPress?: () => void; testID?: string; accessibilityLabel?: string }) {
  const { colors, dark } = useTheme();
  const bg = tone === 'alt' ? colors.surfaceAlt : tone === 'navy' ? (dark ? '#0A1A33' : '#0B1F3A') : tone === 'accent' ? colors.accentSoft : colors.surface;
  const base: ViewStyle = {
    backgroundColor: bg,
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth * 2,
    borderColor: tone === 'navy' ? 'rgba(0,184,217,0.25)' : colors.border,
    padding: padded ? space.lg : 0,
    ...(Platform.OS === 'web' ? ({ boxShadow: dark ? 'none' : '0 1px 2px rgba(11,31,58,0.06), 0 4px 16px rgba(11,31,58,0.04)' } as any) : { elevation: dark ? 0 : 1 }),
  };
  if (onPress) {
    return (
      <Pressable testID={testID} accessibilityRole="button" accessibilityLabel={accessibilityLabel} onPress={onPress} style={(s: any) => [base, (s.hovered || s.focused) && { borderColor: colors.accent }, s.pressed && { opacity: 0.85 }, style]}>
        {children}
      </Pressable>
    );
  }
  return (
    <View testID={testID} style={[base, style]}>
      {children}
    </View>
  );
}

export function Divider({ style }: { style?: StyleProp<ViewStyle> }) {
  const { colors } = useTheme();
  return <View style={[{ height: StyleSheet.hairlineWidth * 2, backgroundColor: colors.border }, style]} />;
}

/* ---------------------------------------------------------------------------------------------- */
/* Buttons                                                                                          */
/* ---------------------------------------------------------------------------------------------- */

export interface ButtonProps extends Omit<PressableProps, 'children' | 'style'> {
  title: string;
  variant?: 'primary' | 'accent' | 'secondary' | 'ghost' | 'danger';
  size?: 'sm' | 'md' | 'lg';
  icon?: IconName;
  iconRight?: IconName;
  loading?: boolean;
  full?: boolean;
  style?: StyleProp<ViewStyle>;
}

export const Button = forwardRef<any, ButtonProps>(function Button(
  { title, variant = 'primary', size = 'md', icon, iconRight, loading, full, disabled, style, ...rest },
  ref,
) {
  const { colors } = useTheme();
  const palette = {
    primary: { bg: colors.primary, fg: colors.primaryText, border: colors.primary },
    accent: { bg: colors.accent, fg: '#06223A', border: colors.accent },
    secondary: { bg: colors.surface, fg: colors.text, border: colors.borderStrong },
    ghost: { bg: 'transparent', fg: colors.accentText, border: 'transparent' },
    danger: { bg: colors.danger, fg: '#fff', border: colors.danger },
  }[variant];
  const h = size === 'sm' ? 36 : size === 'lg' ? 54 : 46;
  const isDisabled = disabled || loading;
  return (
    <Pressable
      ref={ref}
      accessibilityRole="button"
      accessibilityLabel={title}
      aria-disabled={!!isDisabled} aria-busy={!!loading}
      disabled={isDisabled}
      {...rest}
      style={(s: any) => [
        {
          minHeight: h,
          paddingHorizontal: size === 'sm' ? 12 : 18,
          borderRadius: radius.md,
          backgroundColor: palette.bg,
          borderWidth: 1.5,
          borderColor: palette.border,
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 8,
          alignSelf: full ? 'stretch' : 'flex-start',
          opacity: isDisabled ? 0.5 : 1,
        },
        s.hovered && !isDisabled && { opacity: 0.9, borderColor: variant === 'ghost' ? colors.border : palette.border },
        s.focused && { borderColor: colors.focus },
        s.pressed && { transform: [{ scale: 0.98 }] },
        style,
      ]}
    >
      {loading ? <ActivityIndicator size="small" color={palette.fg} /> : icon ? <Icon name={icon} size={size === 'sm' ? 16 : 19} color={palette.fg} /> : null}
      <Text numberOfLines={1} style={{ color: palette.fg, fontFamily: fonts.semibold, fontSize: size === 'sm' ? 13.5 : size === 'lg' ? 16.5 : 15 }}>
        {title}
      </Text>
      {iconRight ? <Icon name={iconRight} size={size === 'sm' ? 16 : 19} color={palette.fg} /> : null}
    </Pressable>
  );
});

export function IconButton({ icon, label, onPress, active, color, size = 40, testID, disabled }: { icon: IconName; label: string; onPress?: () => void; active?: boolean; color?: string; size?: number; testID?: string; disabled?: boolean }) {
  const { colors } = useTheme();
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={label}
      aria-selected={!!active} aria-disabled={!!disabled}
      disabled={disabled}
      onPress={onPress}
      hitSlop={6}
      style={(s: any) => ({
        width: size,
        height: size,
        borderRadius: radius.md,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: active ? colors.accentSoft : s.hovered ? colors.surfaceAlt : 'transparent',
        opacity: disabled ? 0.4 : s.pressed ? 0.7 : 1,
      })}
    >
      <Icon name={icon} size={Math.round(size * 0.52)} color={color ?? (active ? colors.accentText : colors.text)} />
    </Pressable>
  );
}

/* ---------------------------------------------------------------------------------------------- */
/* Small pieces                                                                                     */
/* ---------------------------------------------------------------------------------------------- */

export function Badge({ label, tone = 'neutral', icon }: { label: string; tone?: 'neutral' | 'accent' | 'success' | 'warning' | 'danger' | 'navy'; icon?: IconName }) {
  const { colors } = useTheme();
  const map = {
    neutral: [colors.surfaceAlt, colors.textMuted],
    accent: [colors.accentSoft, colors.accentText],
    success: [colors.successSoft, colors.success],
    warning: [colors.warningSoft, colors.warning],
    danger: [colors.dangerSoft, colors.danger],
    navy: ['#0B1F3A', '#7FE3F5'],
  }[tone];
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-start', backgroundColor: map[0], borderRadius: radius.pill, paddingHorizontal: 9, paddingVertical: 3 }}>
      {icon ? <Icon name={icon} size={12} color={map[1]} strokeWidth={2.2} /> : null}
      <Text style={{ color: map[1], fontFamily: fonts.semibold, fontSize: 11.5, letterSpacing: 0.3 }}>{label}</Text>
    </View>
  );
}

export function Chip({ label, selected, onPress, testID, icon }: { label: string; selected?: boolean; onPress?: () => void; testID?: string; icon?: IconName }) {
  const { colors } = useTheme();
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      aria-selected={!!selected}
      accessibilityLabel={label}
      onPress={onPress}
      style={(s: any) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        minHeight: 38,
        paddingHorizontal: 14,
        borderRadius: radius.pill,
        borderWidth: 1.5,
        borderColor: selected ? colors.accent : s.hovered ? colors.borderStrong : colors.border,
        backgroundColor: selected ? colors.accentSoft : colors.surface,
      })}
    >
      {selected ? <Icon name="check" size={14} color={colors.accentText} strokeWidth={2.5} /> : icon ? <Icon name={icon} size={14} color={colors.textMuted} /> : null}
      <Text style={{ fontFamily: fonts.medium, fontSize: 13.5, color: selected ? colors.accentText : colors.text }}>{label}</Text>
    </Pressable>
  );
}

export function ProgressBar({ value, color, height = 8, track }: { value: number; color?: string; height?: number; track?: string }) {
  const { colors } = useTheme();
  const pct = Math.max(0, Math.min(100, value));
  return (
    <View accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: 100, now: Math.round(pct) }} style={{ height, borderRadius: height, backgroundColor: track ?? colors.surfaceAlt, overflow: 'hidden' }}>
      <View style={{ width: `${pct}%`, height: '100%', borderRadius: height, backgroundColor: color ?? colors.accent }} />
    </View>
  );
}

export function Segmented<T extends string>({ options, value, onChange, testID }: { options: { value: T; label: string }[]; value: T; onChange: (v: T) => void; testID?: string }) {
  const { colors } = useTheme();
  return (
    <View testID={testID} accessibilityRole="tablist" style={{ flexDirection: 'row', backgroundColor: colors.surfaceAlt, borderRadius: radius.md, padding: 3, alignSelf: 'flex-start', flexWrap: 'wrap' }}>
      {options.map((o) => {
        const active = o.value === value;
        return (
          <Pressable key={o.value} accessibilityRole="tab" aria-selected={active} onPress={() => onChange(o.value)} style={{ paddingHorizontal: 14, minHeight: 34, justifyContent: 'center', borderRadius: radius.sm + 2, backgroundColor: active ? colors.surface : 'transparent' }}>
            <Text style={{ fontFamily: active ? fonts.semibold : fonts.medium, fontSize: 13.5, color: active ? colors.text : colors.textMuted }}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export const TextField = forwardRef<any, TextInputProps & { label?: string; error?: string | null; hint?: string }>(function TextField({ label, error, hint, style, ...rest }, ref) {
  const { colors } = useTheme();
  return (
    <View style={{ gap: 6 }}>
      {label ? <Txt variant="smallStrong">{label}</Txt> : null}
      <TextInput
        ref={ref}
        placeholderTextColor={colors.textMuted}
        {...rest}
        accessibilityLabel={rest.accessibilityLabel ?? label}
        style={[
          {
            minHeight: 48,
            borderWidth: 1.5,
            borderColor: error ? colors.danger : colors.borderStrong,
            borderRadius: radius.md,
            paddingHorizontal: 14,
            paddingVertical: 10,
            fontFamily: fonts.regular,
            fontSize: 15.5,
            color: colors.text,
            backgroundColor: colors.surface,
          },
          style,
        ]}
      />
      {error ? <Txt variant="small" color="danger">{error}</Txt> : hint ? <Txt variant="small" color="textMuted">{hint}</Txt> : null}
    </View>
  );
});

export function Banner({ tone = 'info', title, message, icon, action }: { tone?: 'info' | 'success' | 'warning' | 'danger'; title?: string; message: string; icon?: IconName; action?: ReactNode }) {
  const { colors } = useTheme();
  const [bg, fg] = {
    info: [colors.accentSoft, colors.accentText],
    success: [colors.successSoft, colors.success],
    warning: [colors.warningSoft, colors.warning],
    danger: [colors.dangerSoft, colors.danger],
  }[tone];
  return (
    <View accessibilityRole="alert" style={{ flexDirection: 'row', gap: 10, backgroundColor: bg, borderRadius: radius.md, padding: space.md, alignItems: 'flex-start' }}>
      <Icon name={icon ?? (tone === 'danger' || tone === 'warning' ? 'mistakes' : 'info')} size={20} color={fg} />
      <View style={{ flex: 1, gap: 2 }}>
        {title ? <Txt variant="smallStrong" color={fg}>{title}</Txt> : null}
        <Txt variant="small" color="text">{message}</Txt>
        {action ? <View style={{ marginTop: 6 }}>{action}</View> : null}
      </View>
    </View>
  );
}

export function EmptyState({ icon = 'info', title, message, action }: { icon?: IconName; title: string; message?: string; action?: ReactNode }) {
  const { colors } = useTheme();
  return (
    <Card style={{ alignItems: 'center', paddingVertical: space.xxl, gap: space.sm }}>
      <View style={{ width: 52, height: 52, borderRadius: 26, backgroundColor: colors.accentSoft, alignItems: 'center', justifyContent: 'center' }}>
        <Icon name={icon} size={26} color={colors.accentText} />
      </View>
      <Txt variant="h3" align="center">{title}</Txt>
      {message ? <Txt variant="small" color="textMuted" align="center" style={{ maxWidth: 420 }}>{message}</Txt> : null}
      {action ? <View style={{ marginTop: space.sm }}>{action}</View> : null}
    </Card>
  );
}

export function StatTile({ label, value, hint, icon, tone, testID }: { label: string; value: string; hint?: string; icon?: IconName; tone?: string; testID?: string }) {
  const { colors } = useTheme();
  return (
    <Card testID={testID} style={{ gap: 6, minHeight: 112 }}>
      <Row gap={8}>
        {icon ? (
          <View style={{ width: 30, height: 30, borderRadius: 8, backgroundColor: colors.accentSoft, alignItems: 'center', justifyContent: 'center' }}>
            <Icon name={icon} size={17} color={tone ?? colors.accentText} />
          </View>
        ) : null}
        <Txt variant="caption" color="textMuted" style={{ flexShrink: 1 }}>{label.toUpperCase()}</Txt>
      </Row>
      <Txt variant="h1" style={{ fontFamily: fonts.bold }} numberOfLines={1} adjustsFontSizeToFit>{value}</Txt>
      {hint ? <Txt variant="small" color="textMuted" numberOfLines={2}>{hint}</Txt> : null}
    </Card>
  );
}

export function ListRow({ title, subtitle, left, right, onPress, testID }: { title: string; subtitle?: string; left?: ReactNode; right?: ReactNode; onPress?: () => void; testID?: string }) {
  const { colors } = useTheme();
  return (
    <Pressable testID={testID} disabled={!onPress} onPress={onPress} accessibilityRole={onPress ? 'button' : undefined} style={(s: any) => ({ flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: space.md, paddingHorizontal: space.xs, borderRadius: radius.md, backgroundColor: s.hovered ? colors.surfaceAlt : 'transparent' })}>
      {left}
      <View style={{ flex: 1, gap: 2 }}>
        <Txt variant="bodyStrong" numberOfLines={2}>{title}</Txt>
        {subtitle ? <Txt variant="small" color="textMuted" numberOfLines={2}>{subtitle}</Txt> : null}
      </View>
      {right ?? (onPress ? <Icon name="chevronRight" size={18} color={colors.textMuted} /> : null)}
    </Pressable>
  );
}

export function SectionTitle({ title, action }: { title: string; action?: ReactNode }) {
  return (
    <Row justify="space-between" style={{ marginTop: space.sm }}>
      <Txt variant="h2" accessibilityRole="header">{title}</Txt>
      {action}
    </Row>
  );
}

export function Spinner({ label }: { label?: string }) {
  const { colors } = useTheme();
  return (
    <View style={{ padding: space.xl, alignItems: 'center', gap: space.sm }}>
      <ActivityIndicator color={colors.accent} />
      {label ? <Txt variant="small" color="textMuted">{label}</Txt> : null}
    </View>
  );
}

/** Centered modal dialog (confirmations, sheets). */
export function Dialog({ visible, onClose, title, children, actions, testID, wide }: { visible: boolean; onClose: () => void; title: string; children?: ReactNode; actions?: ReactNode; testID?: string; wide?: boolean }) {
  const { colors } = useTheme();
  const l = useLayout();
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent navigationBarTranslucent>
      <Pressable accessibilityLabel="Close dialog" onPress={onClose} style={{ flex: 1, backgroundColor: colors.overlay, justifyContent: l.isPhone ? 'flex-end' : 'center', alignItems: 'center', padding: l.isPhone ? 0 : space.xl }}>
        <Pressable testID={testID} onPress={() => undefined} style={{ width: '100%', maxWidth: wide ? 720 : 480, maxHeight: '90%', backgroundColor: colors.surface, borderRadius: radius.xl, borderBottomLeftRadius: l.isPhone ? 0 : radius.xl, borderBottomRightRadius: l.isPhone ? 0 : radius.xl, padding: space.xl, paddingBottom: space.xl + (l.isPhone ? insets.bottom : 0), gap: space.md }}>
          <Txt variant="h2" accessibilityRole="header">{title}</Txt>
          <ScrollView style={{ flexGrow: 0 }} contentContainerStyle={{ gap: space.md }}>{children}</ScrollView>
          {actions ? <Row gap={space.sm} justify="flex-end" wrap>{actions}</Row> : null}
        </Pressable>
      </Pressable>
    </Modal>
  );
}

export function KeyValue({ k, v }: { k: string; v: string }) {
  return (
    <Row justify="space-between" style={{ paddingVertical: 6 }}>
      <Txt variant="small" color="textMuted">{k}</Txt>
      <Txt variant="smallStrong" style={{ flexShrink: 1, textAlign: 'right' }}>{v}</Txt>
    </Row>
  );
}
