import { Platform, useWindowDimensions, View, type StyleProp, type ViewStyle } from 'react-native';
import type { ReactNode } from 'react';
import { useWindowDivision } from './WindowGeometry';

export type AdaptiveSize = 'compact' | 'regular' | 'expanded';

/**
 * Use a reported hardware division first. Without one, a regular-width tablet
 * window has a workbench, and a wide, tall iPhone window has continuous columns.
 */
export function useAdaptiveLayout() {
  const { width, height } = useWindowDimensions();
  const division = useWindowDivision(width, height);
  const isLandscape = width > height;
  const size: AdaptiveSize = width < 600 ? 'compact' : width < 960 ? 'regular' : 'expanded';
  const tabletWindow = !division && width >= 600 && (
    Platform.OS === 'ios' ? Platform.isPad : Math.min(width, height) >= 600
  );
  const widePhoneWindow = Platform.OS === 'ios' && !Platform.isPad && width >= 600 && height >= 500;
  const isTabletLandscape = tabletWindow && width >= 960 && isLandscape;
  const isTabletPortrait = tabletWindow && !isLandscape;
  const isDualPane = Boolean(division) || widePhoneWindow || (tabletWindow && isLandscape && !isTabletLandscape);
  const isWorkbench = isDualPane || isTabletLandscape || isTabletPortrait;
  const isCompact = !isWorkbench;
  const isWideEditor = width >= 820 && height >= 500;

  return {
    width,
    height,
    division,
    isCompact,
    isRegular: size === 'regular',
    isExpanded: size === 'expanded',
    isTablet: tabletWindow,
    isTabletLandscape,
    isTabletPortrait,
    isDualPane,
    isWorkbench,
    isWideEditor,
    isLandscape,
    size,
  };
}

export function AdaptiveColumns({
  primary,
  secondary,
  gap = 18,
  secondaryWidth = 360,
  style,
}: {
  primary: ReactNode;
  secondary?: ReactNode;
  gap?: number;
  secondaryWidth?: number;
  style?: StyleProp<ViewStyle>;
}) {
  const { isWideEditor } = useAdaptiveLayout();
  if (!secondary) return <View style={style}>{primary}</View>;
  return (
    <View style={[{ flexDirection: isWideEditor ? 'row' : 'column', gap }, style]}>
      <View style={{ flex: isWideEditor ? 1 : undefined, minWidth: 0 }}>{primary}</View>
      <View style={isWideEditor ? { width: secondaryWidth, maxWidth: '46%' } : undefined}>{secondary}</View>
    </View>
  );
}
