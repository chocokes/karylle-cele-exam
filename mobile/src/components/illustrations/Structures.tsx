import Svg, { Circle, G, Line, Path, Polygon } from 'react-native-svg';

/** Pratt truss bridge line drawing used on the dashboard hero and splash. */
export function TrussIllustration({ width = 320, color = '#00B8D9', muted = 'rgba(255,255,255,0.35)' }: { width?: number; color?: string; muted?: string }) {
  const h = width * 0.34;
  const panels = 6;
  const pw = (width - 40) / panels;
  const top = 18;
  const bottom = h - 22;
  const xs = Array.from({ length: panels + 1 }, (_, i) => 20 + i * pw);
  return (
    <Svg width={width} height={h} viewBox={`0 0 ${width} ${h}`}>
      <G stroke={muted} strokeWidth={1.4}>
        {xs.slice(1, -1).map((x, i) => (
          <Line key={`v${i}`} x1={x} y1={top} x2={x} y2={bottom} />
        ))}
        {xs.slice(0, -1).map((x, i) => {
          const mid = panels / 2;
          return i < mid ? <Line key={`d${i}`} x1={x} y1={bottom} x2={x + pw} y2={top} /> : <Line key={`d${i}`} x1={x} y1={top} x2={x + pw} y2={bottom} />;
        })}
      </G>
      <Line x1={xs[0]} y1={bottom} x2={xs[panels]} y2={bottom} stroke={color} strokeWidth={3} />
      <Path d={`M${xs[0]} ${bottom} L${xs[1]} ${top} L${xs[panels - 1]} ${top} L${xs[panels]} ${bottom}`} fill="none" stroke={color} strokeWidth={3} />
      {xs.map((x, i) => (
        <Circle key={`n${i}`} cx={x} cy={bottom} r={2.6} fill={color} />
      ))}
      <Polygon points={`${xs[0]},${bottom + 2} ${xs[0] - 9},${bottom + 16} ${xs[0] + 9},${bottom + 16}`} fill="none" stroke={color} strokeWidth={1.6} />
      <Circle cx={xs[panels]} cy={bottom + 9} r={6} fill="none" stroke={color} strokeWidth={1.6} />
      <Line x1={xs[panels] - 12} y1={bottom + 17} x2={xs[panels] + 12} y2={bottom + 17} stroke={color} strokeWidth={1.6} />
      {[2, 3, 4].map((p) => (
        <G key={`l${p}`}>
          <Line x1={xs[p]} y1={top - 16} x2={xs[p]} y2={top - 3} stroke={muted} strokeWidth={1.4} />
          <Path d={`M${xs[p] - 4} ${top - 8} L${xs[p]} ${top - 2} L${xs[p] + 4} ${top - 8}`} fill="none" stroke={muted} strokeWidth={1.4} />
        </G>
      ))}
    </Svg>
  );
}

/** Small app mark: an I-beam section inside a ring. */
export function AppMark({ size = 44, color = '#00B8D9', bg = '#0B1F3A' }: { size?: number; color?: string; bg?: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 48 48">
      <Circle cx={24} cy={24} r={23} fill={bg} />
      <Circle cx={24} cy={24} r={19} fill="none" stroke={color} strokeWidth={1.5} strokeDasharray="3 3" />
      <Path d="M14 13h20v5h-7.5v12H34v5H14v-5h7.5V18H14z" fill={color} />
    </Svg>
  );
}
