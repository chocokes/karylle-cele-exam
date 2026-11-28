import { memo } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Defs, Path, Pattern, Rect } from 'react-native-svg';
import { useTheme } from '@/theme/ThemeProvider';

/** Subtle drafting-paper grid (minor 24 px, major 120 px) drawn behind screens. */
function EngineeringGridBase() {
  const { colors } = useTheme();
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <Svg width="100%" height="100%">
        <Defs>
          <Pattern id="minor" width={24} height={24} patternUnits="userSpaceOnUse">
            <Path d="M24 0H0V24" fill="none" stroke={colors.grid} strokeWidth={1} />
          </Pattern>
          <Pattern id="major" width={120} height={120} patternUnits="userSpaceOnUse">
            <Rect width={120} height={120} fill="url(#minor)" />
            <Path d="M120 0H0V120" fill="none" stroke={colors.grid} strokeWidth={1.6} />
          </Pattern>
        </Defs>
        <Rect width="100%" height="100%" fill="url(#major)" />
      </Svg>
    </View>
  );
}

export const EngineeringGrid = memo(EngineeringGridBase);
