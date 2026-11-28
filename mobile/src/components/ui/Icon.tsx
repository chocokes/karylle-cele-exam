import { memo } from 'react';
import Svg, { Circle, Path, Rect } from 'react-native-svg';

/** Stroke icons drawn for this app (24×24 grid). */
const ICONS = {
  home: ['M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z'],
  exam: ['M9 3h6a1 1 0 0 1 1 1v2H8V4a1 1 0 0 1 1-1z', 'M8 5H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2', 'm9 14 2 2 4-4'],
  practice: ['c:12,12,9', 'c:12,12,5', 'c:12,12,1'],
  tutor: ['M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z', 'M8.5 11h7', 'M8.5 14.5h4'],
  bank: ['m12 3 9 5-9 5-9-5 9-5z', 'm3 13 9 5 9-5', 'm3 17.5 9 4.5 9-4.5'],
  formula: ['M18 5H6l6 7-6 7h12'],
  analytics: ['M3 20h18', 'M6 20v-8', 'M11 20V5', 'M16 20v-11', 'M21 20v-5'],
  settings: ['c:12,12,3.2', 'M12 2.5v3', 'M12 18.5v3', 'M4.9 4.9l2.1 2.1', 'M17 17l2.1 2.1', 'M2.5 12h3', 'M18.5 12h3', 'M4.9 19.1 7 17', 'M17 7l2.1-2.1'],
  mistakes: ['M12 3.5 2.5 20h19L12 3.5z', 'M12 10v4.5', 'M12 17.2v.3'],
  history: ['c:12,12,9', 'M12 7v5l3.5 2'],
  profile: ['c:12,8,4', 'M4 21a8 8 0 0 1 16 0'],
  sync: ['M20 12a8 8 0 0 1-14.3 4.9', 'M4 12A8 8 0 0 1 18.3 7.1', 'M18.5 3v4.3h-4.3', 'M5.5 21v-4.3h4.3'],
  bookmark: ['M6 3h12v18l-6-4-6 4z'],
  check: ['m5 12.5 4.5 4.5L19 7.5'],
  x: ['M6 6l12 12', 'M18 6 6 18'],
  chevronLeft: ['m15 6-6 6 6 6'],
  chevronRight: ['m9 6 6 6-6 6'],
  chevronDown: ['m6 9 6 6 6-6'],
  chevronUp: ['m6 15 6-6 6 6'],
  flag: ['M5 21V4', 'M5 4h11l-2 4 2 4H5'],
  menu: ['M4 6h16', 'M4 12h16', 'M4 18h16'],
  more: ['c:5,12,1.4', 'c:12,12,1.4', 'c:19,12,1.4'],
  search: ['c:11,11,7', 'm20 20-3.8-3.8'],
  download: ['M12 4v11', 'm7 10 5 5 5-5', 'M5 20h14'],
  file: ['M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z', 'M14 3v5h5', 'M9 13h6', 'M9 17h4'],
  wifiOff: ['M3 3l18 18', 'M8.5 16.5a5 5 0 0 1 7 0', 'M5 12.8a10 10 0 0 1 4.6-2.6', 'M19 12.8a10 10 0 0 0-2.7-1.9', 'M2 9a15 15 0 0 1 4.2-2.6', 'M22 9a15 15 0 0 0-8.5-3.4', 'M12 20v.2'],
  sparkles: ['M12 3l1.8 4.7 4.7 1.8-4.7 1.8L12 16l-1.8-4.7L5.5 9.5l4.7-1.8z', 'M19 15l.7 1.8 1.8.7-1.8.7-.7 1.8-.7-1.8-1.8-.7 1.8-.7z'],
  lock: ['r:5,11,14,10,2', 'M8 11V7a4 4 0 0 1 8 0v4'],
  play: ['M7 4.5v15l12.5-7.5z'],
  star: ['m12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2L12 17.3 6.4 20.2l1.1-6.2L3 9.6l6.2-.9z'],
  trash: ['M4 7h16', 'M9 7V4h6v3', 'M6 7l1 13h10l1-13'],
  send: ['M3.5 11.5 21 3l-8.5 17.5-2-7z', 'M10.5 13.5 21 3'],
  grid: ['r:4,4,7,7,1.5', 'r:13,4,7,7,1.5', 'r:4,13,7,7,1.5', 'r:13,13,7,7,1.5'],
  logout: ['M15 4h4v16h-4', 'M10 8l-4 4 4 4', 'M6 12h10'],
  plus: ['M12 5v14', 'M5 12h14'],
  book: ['M4 5a2 2 0 0 1 2-2h13v15H6a2 2 0 0 0-2 2z', 'M4 20a2 2 0 0 1 2-2h13v3H6a2 2 0 0 1-2-1z'],
  cloud: ['M7 18a4 4 0 0 1-.6-8A6 6 0 0 1 18 9.2 4.5 4.5 0 0 1 17.5 18z'],
  info: ['c:12,12,9', 'M12 11v5', 'M12 7.8v.2'],
  shield: ['M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z', 'm9 12 2 2 4-4'],
  globe: ['c:12,12,9', 'M3 12h18', 'M12 3a14 14 0 0 1 0 18', 'M12 3a14 14 0 0 0 0 18'],
  calculator: ['r:5,3,14,18,2', 'M8 7h8', 'M8 12h.01', 'M12 12h.01', 'M16 12h.01', 'M8 16h.01', 'M12 16h.01', 'M16 16h.01'],
  target: ['c:12,12,9', 'c:12,12,4.5', 'M12 3v3', 'M12 18v3', 'M3 12h3', 'M18 12h3'],
  refresh: ['M20 11a8 8 0 1 0-2.3 5.7', 'M20 4v7h-7'],
  eye: ['M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z', 'c:12,12,3'],
  keyboard: ['r:2,6,20,12,2', 'M6 10h.01', 'M10 10h.01', 'M14 10h.01', 'M18 10h.01', 'M7 14h10'],
} as const;

export type IconName = keyof typeof ICONS;

function IconBase({ name, size = 22, color = '#000', strokeWidth = 1.9 }: { name: IconName; size?: number; color?: string; strokeWidth?: number }) {
  const parts = ICONS[name];
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round">
      {parts.map((d, i) => {
        if (d.startsWith('c:')) {
          const [cx, cy, r] = d.slice(2).split(',').map(Number);
          const filled = name === 'more';
          return <Circle key={i} cx={cx} cy={cy} r={r} fill={filled ? color : 'none'} />;
        }
        if (d.startsWith('r:')) {
          const [x, y, w, h, rx] = d.slice(2).split(',').map(Number);
          return <Rect key={i} x={x} y={y} width={w} height={h} rx={rx} />;
        }
        return <Path key={i} d={d} />;
      })}
    </Svg>
  );
}

export const Icon = memo(IconBase);
