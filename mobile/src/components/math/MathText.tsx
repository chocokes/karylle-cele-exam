import { Fragment, memo, type ReactNode } from 'react';
import { Platform, Text, View, type TextStyle } from 'react-native';
import { nodesToPlain, parseMath, splitInlineMath, type MathNode } from '@karylle/shared';
import { useTheme } from '@/theme/ThemeProvider';
import { fonts, type as typeScale } from '@/theme/tokens';

const SUP: Record<string, string> = { '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹', '+': '⁺', '-': '⁻', '−': '⁻', '(': '⁽', ')': '⁾', n: 'ⁿ', i: 'ⁱ' };
const SUB: Record<string, string> = { '0': '₀', '1': '₁', '2': '₂', '3': '₃', '4': '₄', '5': '₅', '6': '₆', '7': '₇', '8': '₈', '9': '₉', '+': '₊', '-': '₋', a: 'ₐ', e: 'ₑ', h: 'ₕ', i: 'ᵢ', j: 'ⱼ', k: 'ₖ', l: 'ₗ', m: 'ₘ', n: 'ₙ', o: 'ₒ', p: 'ₚ', r: 'ᵣ', s: 'ₛ', t: 'ₜ', u: 'ᵤ', v: 'ᵥ', x: 'ₓ' };

function mapAll(s: string, table: Record<string, string>): string | null {
  let r = '';
  for (const ch of s) {
    if (table[ch] === undefined) return null;
    r += table[ch];
  }
  return r;
}

/** Inline math spans: Unicode scripts where possible, otherwise smaller raised/lowered text. */
function inlineSpans(nodes: MathNode[], size: number, key = 'm'): ReactNode[] {
  return nodes.map((n, i) => {
    const k = `${key}-${i}`;
    switch (n.k) {
      case 'text':
        return <Fragment key={k}>{n.v}</Fragment>;
      case 'sup':
      case 'sub': {
        const plain = nodesToPlain(n.c);
        const uni = mapAll(plain, n.k === 'sup' ? SUP : SUB);
        if (uni) return <Fragment key={k}>{uni}</Fragment>;
        const style: TextStyle = { fontSize: size * 0.72 };
        if (Platform.OS === 'web') (style as any).verticalAlign = n.k === 'sup' ? 'super' : 'sub';
        return (
          <Text key={k} style={style}>
            {plain}
          </Text>
        );
      }
      case 'frac': {
        const a = nodesToPlain(n.n);
        const b = nodesToPlain(n.d);
        const wrap = (s: string) => (/^[\w.²³]+$/u.test(s) ? s : `(${s})`);
        return <Fragment key={k}>{`${wrap(a)}/${wrap(b)}`}</Fragment>;
      }
      case 'sqrt':
        return <Fragment key={k}>{`√(${nodesToPlain(n.c)})`}</Fragment>;
    }
  });
}

export interface MathTextProps {
  children: string;
  variant?: keyof typeof typeScale;
  color?: string;
  style?: TextStyle;
  selectable?: boolean;
  testID?: string;
  numberOfLines?: number;
}

/** Prose with inline `$...$` math. Wraps naturally on every screen size. */
function MathTextBase({ children, variant = 'body', color, style, selectable = true, testID, numberOfLines }: MathTextProps) {
  const { colors } = useTheme();
  const base = typeScale[variant];
  const parts = splitInlineMath(children ?? '');
  return (
    <Text testID={testID} selectable={selectable} numberOfLines={numberOfLines} style={[base, { color: color ?? colors.text }, style]}>
      {parts.map((p, i) =>
        p.math ? (
          <Text key={i} style={{ fontFamily: fonts.medium }}>
            {inlineSpans(parseMath(p.v), base.fontSize, `p${i}`)}
          </Text>
        ) : (
          <Fragment key={i}>{p.v}</Fragment>
        ),
      )}
    </Text>
  );
}
export const MathText = memo(MathTextBase);

/* ---------------------------------------------------------------------------------------------- */
/* Block formulas (2-D layout of fractions, roots and scripts)                                     */
/* ---------------------------------------------------------------------------------------------- */

function Block({ nodes, size, color }: { nodes: MathNode[]; size: number; color: string }) {
  const out: ReactNode[] = [];
  nodes.forEach((n, i) => {
    switch (n.k) {
      case 'text': {
        // split on spaces so long formulas wrap between terms
        const words = n.v.split(/(\s+)/).filter((w) => w.length);
        words.forEach((w, j) =>
          out.push(
            <Text key={`${i}-${j}`} style={{ fontSize: size, color, fontFamily: fonts.medium, lineHeight: size * 1.35 }}>
              {w.replace(/ /g, ' ')}
            </Text>,
          ),
        );
        break;
      }
      case 'sup':
      case 'sub':
        out.push(
          <View key={i} style={{ transform: [{ translateY: n.k === 'sup' ? -size * 0.42 : size * 0.28 }] }}>
            <Block nodes={n.c} size={size * 0.68} color={color} />
          </View>,
        );
        break;
      case 'frac':
        out.push(
          <View key={i} style={{ alignItems: 'center', marginHorizontal: 3, paddingVertical: 2 }}>
            <Block nodes={n.n} size={size * 0.9} color={color} />
            <View style={{ alignSelf: 'stretch', height: Math.max(1.2, size / 14), backgroundColor: color, marginVertical: 2, minWidth: 10 }} />
            <Block nodes={n.d} size={size * 0.9} color={color} />
          </View>,
        );
        break;
      case 'sqrt':
        out.push(
          <View key={i} style={{ flexDirection: 'row', alignItems: 'flex-end' }}>
            <Text style={{ fontSize: size * 1.15, color, lineHeight: size * 1.4 }}>√</Text>
            <View style={{ borderTopWidth: Math.max(1.2, size / 14), borderTopColor: color, paddingHorizontal: 2, paddingTop: 2 }}>
              <Block nodes={n.c} size={size} color={color} />
            </View>
          </View>,
        );
        break;
    }
  });
  return <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center' }}>{out}</View>;
}

/** Display formula, e.g. `M_{max} = \frac{wL^2}{8}`. */
export function Formula({ tex, size = 20, color, testID }: { tex: string; size?: number; color?: string; testID?: string }) {
  const { colors } = useTheme();
  const plain = nodesToPlain(parseMath(tex));
  return (
    <View testID={testID} accessible accessibilityLabel={`Formula: ${plain}`} style={{ paddingVertical: 4 }}>
      <Block nodes={parseMath(tex)} size={size} color={color ?? colors.text} />
    </View>
  );
}
