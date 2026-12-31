import { useWindowDimensions, View, type StyleProp, type ViewStyle } from 'react-native';
import type { ReactNode } from 'react';

export type AdaptiveSize = 'compact' | 'regular' | 'expanded';

/**
 * v17 多设备尺寸断点:
 * - compact (< 600pt): iPhone、iPad 分屏 1/2 / 1/3、侧拉、折叠屏外屏
 * - splitDual (600..959pt, 或折叠屏展开/双屏): 左右两栏(左首页、右月历,中间留安全沟槽避开折痕/铰链)
 * - tabletPortrait (width >= 768 && !isLandscape && height >= 950): iPad 竖屏(上排主卡+班组,下通栏大号月历)
 * - tabletLandscape (width >= 960 && isLandscape): iPad 横屏工作台(左 350pt 首页列 + 右整月大号月历)
 */
export function useAdaptiveLayout() {
  const { width, height } = useWindowDimensions();
  const isLandscape = width > height;
  const size: AdaptiveSize = width < 600 ? 'compact' : width < 960 ? 'regular' : 'expanded';
  const isCompact = width < 600;
  const isTabletLandscape = width >= 960 && isLandscape;
  const isTabletPortrait = width >= 740 && !isLandscape && height >= 920;
  const isDualPane = !isCompact && !isTabletLandscape && !isTabletPortrait;
  const isWorkbench = !isCompact;
  const isWideEditor = width >= 820;

  return {
    width,
    height,
    isCompact,
    isRegular: size === 'regular',
    isExpanded: size === 'expanded',
    isTablet: width >= 740,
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
