import { ScrollView, StyleSheet, useWindowDimensions, type ScrollViewProps, type ViewStyle } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { DecorativeBackdrop } from './DecorativeBackdrop';

export function SafeAreaScrollView({
  backgroundColor,
  contentMaxWidth,
  centered = false,
  decorative = true,
  style,
  contentContainerStyle,
  ...props
}: ScrollViewProps & {
  backgroundColor?: string;
  contentMaxWidth?: number;
  centered?: boolean;
  decorative?: boolean;
}) {
  const { width } = useWindowDimensions();
  const isWide = width >= 600;
  const adaptiveContent: ViewStyle | undefined = contentMaxWidth && isWide
    ? { ...styles.contentColumn, maxWidth: contentMaxWidth, alignSelf: centered ? 'center' : 'stretch' }
    : undefined;

  return (
    <DecorativeBackdrop enabled={decorative} style={backgroundColor ? { backgroundColor } : undefined}>
      <SafeAreaView edges={['top', 'right', 'bottom', 'left']} style={styles.fill}>
        <ScrollView
          {...props}
          style={[styles.fill, style]}
          contentContainerStyle={[adaptiveContent, contentContainerStyle]}
          automaticallyAdjustContentInsets={false}
          contentInsetAdjustmentBehavior="never"
        />
      </SafeAreaView>
    </DecorativeBackdrop>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  contentColumn: { width: '100%' },
});
