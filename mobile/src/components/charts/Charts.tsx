import { useState } from 'react';
import { Pressable, View, type LayoutChangeEvent } from 'react-native';
import Svg, { Circle, G, Line, Path, Rect, Text as SvgText } from 'react-native-svg';
import { useTheme } from '@/theme/ThemeProvider';
import { fonts, radius, space } from '@/theme/tokens';
import { Row, Txt } from '../ui';

/**
 * Chart primitives following the app's data-viz rules: thin marks (≤ 24 px bars with a 4 px rounded data end),
 * 2 px lines, ≥ 8 px markers with a 2 px surface ring, hairline recessive grid, text in text tokens (never the
 * series color), direct labels + legend, hover (web) / press (touch) tooltips, and a table view.
 */

export interface BarDatum {
  key: string;
  label: string;
  value: number | null;
  color: string;
  detail?: string;
}

/** Horizontal bars on a 0–100 scale with value labels at the tip. */
export function HBarChart({ data, max = 100, unit = '%', testID, emptyLabel = 'No data yet' }: { data: BarDatum[]; max?: number; unit?: string; testID?: string; emptyLabel?: string }) {
  const { colors } = useTheme();
  const [active, setActive] = useState<string | null>(null);
  const [w, setW] = useState(0);
  const labelW = Math.min(170, Math.max(96, w * 0.32));
  const valueW = 56;
  const track = Math.max(40, w - labelW - valueW);
  const barH = 20;
  const rowH = 40;
  return (
    <View testID={testID} onLayout={(e: LayoutChangeEvent) => setW(e.nativeEvent.layout.width)} accessibilityRole="summary">
      {w > 0 &&
        data.map((d) => {
          const pct = d.value == null ? 0 : Math.max(0, Math.min(1, d.value / max));
          const bw = Math.max(d.value ? 4 : 0, pct * track);
          return (
            <Pressable
              key={d.key}
              onHoverIn={() => setActive(d.key)}
              onHoverOut={() => setActive(null)}
              onPress={() => setActive((a) => (a === d.key ? null : d.key))}
              accessibilityLabel={`${d.label}: ${d.value == null ? emptyLabel : `${d.value}${unit}`}`}
              style={{ height: rowH, flexDirection: 'row', alignItems: 'center' }}
            >
              <View style={{ width: labelW, flexDirection: 'row', alignItems: 'center', gap: 6, paddingRight: 8 }}>
                <View style={{ width: 10, height: 10, borderRadius: 3, backgroundColor: d.color }} />
                <Txt variant="small" numberOfLines={2} style={{ flexShrink: 1 }}>
                  {d.label}
                </Txt>
              </View>
              <Svg width={track} height={rowH}>
                <Line x1={0} y1={rowH / 2 + barH / 2} x2={track} y2={rowH / 2 + barH / 2} stroke={colors.border} strokeWidth={1} />
                {[0.5, 0.7].map((g) => (
                  <Line key={g} x1={track * g} y1={4} x2={track * g} y2={rowH - 4} stroke={colors.border} strokeWidth={1} />
                ))}
                {bw > 0 ? <Path d={roundedRightBar(0, (rowH - barH) / 2, bw, barH, 4)} fill={d.color} opacity={active && active !== d.key ? 0.45 : 1} /> : null}
              </Svg>
              <Txt variant="smallStrong" style={{ width: valueW, textAlign: 'right' }}>
                {d.value == null ? '—' : `${d.value}${unit}`}
              </Txt>
              {active === d.key && d.detail ? (
                <View pointerEvents="none" style={{ position: 'absolute', left: labelW + Math.min(bw, track - 160), top: -30, backgroundColor: colors.text, borderRadius: radius.sm, paddingHorizontal: 8, paddingVertical: 4, zIndex: 10 }}>
                  <Txt variant="small" style={{ color: colors.surface }}>{d.detail}</Txt>
                </View>
              ) : null}
            </Pressable>
          );
        })}
      <Row gap={6} style={{ paddingLeft: labelW }}>
        <Txt variant="caption" color="textMuted">Gridlines at 50% and 70% (reference passing rule).</Txt>
      </Row>
    </View>
  );
}

function roundedRightBar(x: number, y: number, w: number, h: number, r: number) {
  const rr = Math.min(r, w, h / 2);
  return `M${x} ${y}H${x + w - rr}Q${x + w} ${y} ${x + w} ${y + rr}V${y + h - rr}Q${x + w} ${y + h} ${x + w - rr} ${y + h}H${x}Z`;
}

export interface LineSeries {
  key: string;
  label: string;
  color: string;
  points: { x: number; y: number; label: string }[];
}

/** Score trend over attempts (0–100). Crosshair + tooltip on hover/press, legend + end labels. */
export function LineChart({ series, height = 220, testID, xLabel = 'Attempt' }: { series: LineSeries[]; height?: number; testID?: string; xLabel?: string }) {
  const { colors } = useTheme();
  const [w, setW] = useState(0);
  const [hover, setHover] = useState<number | null>(null);
  const padL = 34;
  const padR = 44;
  const padT = 12;
  const padB = 26;
  const maxX = Math.max(1, ...series.flatMap((s) => s.points.map((p) => p.x)));
  const plotW = Math.max(10, w - padL - padR);
  const plotH = height - padT - padB;
  const sx = (x: number) => padL + (maxX <= 1 ? plotW / 2 : ((x - 1) / (maxX - 1)) * plotW);
  const sy = (y: number) => padT + plotH - (Math.max(0, Math.min(100, y)) / 100) * plotH;
  const onMove = (px: number) => {
    if (maxX <= 1) return setHover(1);
    const x = Math.round(((px - padL) / plotW) * (maxX - 1)) + 1;
    setHover(Math.max(1, Math.min(maxX, x)));
  };
  const hoverItems = hover == null ? [] : series.map((s) => ({ s, p: s.points.find((p) => p.x === hover) })).filter((x) => x.p);
  return (
    <View testID={testID} style={{ gap: space.sm }}>
      <Row gap={space.md} wrap>
        {series.map((s) => (
          <Row key={s.key} gap={6}>
            <View style={{ width: 14, height: 3, borderRadius: 2, backgroundColor: s.color }} />
            <Txt variant="small">{s.label}</Txt>
          </Row>
        ))}
      </Row>
      <View
        onLayout={(e) => setW(e.nativeEvent.layout.width)}
        style={{ height }}
        {...({
          onMouseMove: (e: any) => onMove(e.nativeEvent.offsetX ?? e.nativeEvent.locationX),
          onMouseLeave: () => setHover(null),
        } as any)}
        onStartShouldSetResponder={() => true}
        onResponderGrant={(e) => onMove(e.nativeEvent.locationX)}
        onResponderMove={(e) => onMove(e.nativeEvent.locationX)}
      >
        {w > 0 ? (
          <Svg width={w} height={height}>
            {[0, 50, 70, 100].map((g) => (
              <G key={g}>
                <Line x1={padL} x2={padL + plotW} y1={sy(g)} y2={sy(g)} stroke={colors.border} strokeWidth={1} />
                <SvgText x={padL - 6} y={sy(g) + 4} fontSize={10.5} fill={colors.textMuted} textAnchor="end" fontFamily={fonts.regular}>
                  {g}
                </SvgText>
              </G>
            ))}
            <SvgText x={padL + plotW / 2} y={height - 6} fontSize={10.5} fill={colors.textMuted} textAnchor="middle" fontFamily={fonts.regular}>
              {xLabel} (1 → {maxX})
            </SvgText>
            {hover != null ? <Line x1={sx(hover)} x2={sx(hover)} y1={padT} y2={padT + plotH} stroke={colors.borderStrong} strokeWidth={1} /> : null}
            {series.map((s) => {
              const pts = s.points.slice().sort((a, b) => a.x - b.x);
              if (!pts.length) return null;
              const d = pts.map((p, i) => `${i ? 'L' : 'M'}${sx(p.x)} ${sy(p.y)}`).join('');
              const last = pts[pts.length - 1];
              return (
                <G key={s.key}>
                  <Path d={d} stroke={s.color} strokeWidth={2} fill="none" strokeLinejoin="round" strokeLinecap="round" />
                  {pts.map((p) => (
                    <Circle key={p.x} cx={sx(p.x)} cy={sy(p.y)} r={hover === p.x ? 5.5 : 4} fill={s.color} stroke={colors.surface} strokeWidth={2} />
                  ))}
                  <SvgText x={sx(last.x) + 8} y={sy(last.y) + 4} fontSize={11} fill={colors.text} fontFamily={fonts.semibold}>
                    {Math.round(last.y)}%
                  </SvgText>
                </G>
              );
            })}
          </Svg>
        ) : null}
        {hover != null && hoverItems.length ? (
          <View pointerEvents="none" style={{ position: 'absolute', top: 0, left: Math.min(Math.max(0, sx(hover) + 10), Math.max(0, w - 190)), backgroundColor: colors.surfaceRaised, borderColor: colors.border, borderWidth: 1, borderRadius: radius.sm, padding: 8, minWidth: 150, gap: 2 }}>
            <Txt variant="caption" color="textMuted">{xLabel} {hover}</Txt>
            {hoverItems.map(({ s, p }) => (
              <Row key={s.key} gap={6}>
                <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: s.color }} />
                <Txt variant="small" style={{ flexShrink: 1 }}>{s.label}: {Math.round(p!.y)}%</Txt>
              </Row>
            ))}
            <Txt variant="caption" color="textMuted" numberOfLines={2}>{hoverItems[0].p!.label}</Txt>
          </View>
        ) : null}
      </View>
    </View>
  );
}

/** Compact 0–100 meter for a single headline value (no chart needed). */
export function Meter({ value, color, label }: { value: number; color?: string; label?: string }) {
  const { colors } = useTheme();
  return (
    <View style={{ gap: 4 }} accessibilityLabel={label ? `${label}: ${value}%` : `${value}%`}>
      <View style={{ height: 10, borderRadius: 5, backgroundColor: colors.surfaceAlt, overflow: 'hidden' }}>
        <View style={{ width: `${Math.max(0, Math.min(100, value))}%`, height: '100%', borderRadius: 5, backgroundColor: color ?? colors.accent }} />
      </View>
    </View>
  );
}

/** Simple responsive data table used as the accessible "table view" of a chart. */
export function DataTable({ columns, rows, testID }: { columns: { key: string; label: string; align?: 'left' | 'right'; flex?: number }[]; rows: Record<string, string | number>[]; testID?: string }) {
  const { colors } = useTheme();
  return (
    <View testID={testID} style={{ borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, overflow: 'hidden' }} accessibilityRole="list">
      <View style={{ flexDirection: 'row', backgroundColor: colors.surfaceAlt, paddingVertical: 8, paddingHorizontal: 10 }}>
        {columns.map((c, ci) => (
          <Txt key={c.key} variant="caption" color="textMuted" style={{ flex: c.flex ?? 1, textAlign: c.align ?? 'left', paddingRight: ci < columns.length - 1 ? 8 : 0 }}>
            {c.label.toUpperCase()}
          </Txt>
        ))}
      </View>
      {rows.map((r, i) => (
        <View key={i} style={{ flexDirection: 'row', paddingVertical: 8, paddingHorizontal: 10, borderTopWidth: 1, borderTopColor: colors.border }}>
          {columns.map((c, ci) => (
            <Txt key={c.key} variant="small" style={{ flex: c.flex ?? 1, textAlign: c.align ?? 'left', paddingRight: ci < columns.length - 1 ? 8 : 0 }}>
              {String(r[c.key] ?? '')}
            </Txt>
          ))}
        </View>
      ))}
    </View>
  );
}

export function RingProgress({ value, size = 120, stroke = 10, color, track, children }: { value: number; size?: number; stroke?: number; color?: string; track?: string; children?: React.ReactNode }) {
  const { colors } = useTheme();
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const v = Math.max(0, Math.min(100, value));
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={size} height={size} style={{ position: 'absolute' }}>
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={track ?? colors.surfaceAlt} strokeWidth={stroke} fill="none" />
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={color ?? colors.accent} strokeWidth={stroke} fill="none" strokeDasharray={`${(v / 100) * c} ${c}`} strokeLinecap="round" rotation={-90} origin={`${size / 2}, ${size / 2}`} />
      </Svg>
      {children}
    </View>
  );
}

export { Rect };
