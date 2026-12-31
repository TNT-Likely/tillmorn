import type { ReactNode } from 'react';
import { ScrollView, StyleSheet, type ScrollViewProps, type ViewStyle } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { DecorativeBackdrop } from './DecorativeBackdrop';

export function SafeAreaScrollView({
  backgroundColor,
  contentMaxWidth,
  centered = false,
  decorative = true,
  footer,
  style,
  contentContainerStyle,
  ...props
}: ScrollViewProps & {
  backgroundColor?: string;
  contentMaxWidth?: number;
  centered?: boolean;
  decorative?: boolean;
  footer?: ReactNode;
}) {
  const adaptiveContent: ViewStyle | undefined = contentMaxWidth
    ? { ...styles.contentColumn, maxWidth: contentMaxWidth, alignSelf: centered ? 'center' : 'stretch' }
    : undefined;

  return (
    <DecorativeBackdrop enabled={decorative} style={backgroundColor ? { backgroundColor } : undefined}>
      <SafeAreaView edges={footer ? ['top', 'right', 'left'] : ['top', 'right', 'bottom', 'left']} style={styles.fill}>
        <ScrollView
          {...props}
          style={[styles.fill, style]}
          contentContainerStyle={[adaptiveContent, contentContainerStyle]}
          automaticallyAdjustContentInsets={false}
          contentInsetAdjustmentBehavior="never"
        />
        {footer ? <SafeAreaView edges={['bottom']} style={adaptiveContent}>{footer}</SafeAreaView> : null}
      </SafeAreaView>
    </DecorativeBackdrop>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  contentColumn: { width: '100%' },
});
