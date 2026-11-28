import { Fragment, memo } from 'react';
import { Text, View } from 'react-native';
import { mathToPlain, normalizeMathDelimiters } from '@karylle/shared';
import { useTheme } from '@/theme/ThemeProvider';
import { fonts, radius, space, type as typeScale } from '@/theme/tokens';
import { Formula } from './math/MathText';

/** Inline: **bold**, `code`, $math$. */
function Inline({ text, color }: { text: string; color: string }) {
  const { colors } = useTheme();
  const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`|\$[^$]+\$)/g).filter(Boolean);
  return (
    <>
      {parts.map((p, i) => {
        if (p.startsWith('**') && p.endsWith('**')) return <Text key={i} style={{ fontFamily: fonts.semibold, color }}>{p.slice(2, -2)}</Text>;
        if (p.startsWith('`') && p.endsWith('`')) return <Text key={i} style={{ fontFamily: fonts.mono, backgroundColor: colors.surfaceAlt, color }}>{p.slice(1, -1)}</Text>;
        if (p.startsWith('$') && p.endsWith('$') && p.length > 2) return <Text key={i} style={{ fontFamily: fonts.medium, color }}>{mathToPlain(p.slice(1, -1))}</Text>;
        return <Fragment key={i}>{p}</Fragment>;
      })}
    </>
  );
}

/** Minimal Markdown renderer for tutor answers (headings, lists, code, display math, paragraphs). */
function MarkdownBase({ source, color }: { source: string; color?: string }) {
  const { colors } = useTheme();
  const c = color ?? colors.text;
  const lines = normalizeMathDelimiters(source).replace(/\r/g, '').split('\n');
  const blocks: React.ReactNode[] = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (line.trim().startsWith('```')) {
      const code: string[] = [];
      i++;
      while (i < lines.length && !lines[i].trim().startsWith('```')) code.push(lines[i++]);
      i++;
      blocks.push(
        <View key={blocks.length} style={{ backgroundColor: colors.surfaceAlt, borderRadius: radius.sm, padding: space.sm }}>
          <Text selectable style={{ fontFamily: fonts.mono, fontSize: 13.5, color: c }}>{code.join('\n')}</Text>
        </View>,
      );
      continue;
    }
    if (/^\s*\$\$/.test(line)) {
      const tex: string[] = [line.replace(/^\s*\$\$/, '')];
      while (!tex[tex.length - 1].includes('$$') && i + 1 < lines.length) tex.push(lines[++i]);
      i++;
      blocks.push(<Formula key={blocks.length} tex={tex.join(' ').replace(/\$\$/g, '')} size={18} color={c} />);
      continue;
    }
    const h = /^(#{1,4})\s+(.*)$/.exec(line);
    if (h) {
      const style = h[1].length <= 2 ? typeScale.h2 : typeScale.h3;
      blocks.push(<Text key={blocks.length} accessibilityRole="header" style={[style, { color: c, marginTop: 4 }]}><Inline text={h[2]} color={c} /></Text>);
      i++;
      continue;
    }
    const li = /^\s*([-*•]|\d+[.)])\s+(.*)$/.exec(line);
    if (li) {
      blocks.push(
        <View key={blocks.length} style={{ flexDirection: 'row', gap: 8, paddingLeft: /^\s{2,}/.test(line) ? 16 : 0 }}>
          <Text style={[typeScale.body, { color: colors.accentText, minWidth: 16 }]}>{/\d/.test(li[1]) ? li[1] : '•'}</Text>
          <Text selectable style={[typeScale.body, { color: c, flex: 1 }]}><Inline text={li[2]} color={c} /></Text>
        </View>,
      );
      i++;
      continue;
    }
    if (!line.trim()) {
      i++;
      continue;
    }
    const para: string[] = [line];
    while (i + 1 < lines.length && lines[i + 1].trim() && !/^(#{1,4}\s|\s*([-*•]|\d+[.)])\s|```|\s*\$\$)/.test(lines[i + 1])) para.push(lines[++i]);
    i++;
    blocks.push(<Text key={blocks.length} selectable style={[typeScale.body, { color: c }]}><Inline text={para.join(' ')} color={c} /></Text>);
  }
  return <View style={{ gap: 8 }}>{blocks}</View>;
}

export const Markdown = memo(MarkdownBase);
