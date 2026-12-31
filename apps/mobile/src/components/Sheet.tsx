import type { ReactNode } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { useLocale } from '@/i18n';
import { commonCopy } from '@/i18n/settings';
import { useTheme } from '@/theme';
import { DecorativeBackdrop } from './DecorativeBackdrop';
import { CircleIconButton } from './Panel';

/**
 * v17 统一二级页 / 抽屉容器:
 * - 共享 DecorativeBackdrop(顶部晨光渐变 + 右上轨道 + 左上点阵)
 * - 简洁顶栏:左侧圆形返回/关闭按钮,居中粗体标题,右侧可选操作
 * - 无生硬线框与外框线条
 */
export function Sheet({
  title,
  right,
  onClose,
  children,
  variant = 'page',
}: {
  title?: string;
  right?: ReactNode;
  onClose?: () => void;
  children: ReactNode;
  appearance?: 'default' | 'panel';
  variant?: 'page' | 'sheet';
}) {
  const router = useRouter();
  const t = useTheme();
  const copy = commonCopy[useLocale()];
  const close = onClose ?? (() => router.back());
  const isSheet = variant === 'sheet';

  return (
    <DecorativeBackdrop>
      <SafeAreaView edges={isSheet ? ['bottom', 'left', 'right'] : ['top', 'bottom', 'left', 'right']} style={styles.host}>
        {isSheet ? <View style={[styles.handle, { backgroundColor: t.text3 }]} /> : null}
        {title !== undefined ? (
          <View style={styles.head}>
            {isSheet ? (
              <>
                <Text accessibilityRole="header" style={[styles.sheetTitle, { color: t.text }]}>
                  {title}
                </Text>
                {right}
                <CircleIconButton
                  icon="close"
                  small
                  accessibilityLabel={copy.closePage(title)}
                  onPress={close}
                />
              </>
            ) : (
              <>
                <CircleIconButton
                  icon="chevron-back"
                  accessibilityLabel={copy.closePage(title)}
                  onPress={close}
                />
                <Text accessibilityRole="header" style={[styles.pageTitle, { color: t.text }]}>
                  {title}
                </Text>
                <View style={styles.rightSlot}>{right}</View>
              </>
            )}
          </View>
        ) : null}
        <View style={styles.body}>{children}</View>
      </SafeAreaView>
    </DecorativeBackdrop>
  );
}

const styles = StyleSheet.create({
  host: { flex: 1 },
  handle: {
    width: 38,
    height: 5,
    borderRadius: 3,
    alignSelf: 'center',
    marginTop: 8,
    marginBottom: 2,
    opacity: 0.7,
  },
  head: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    paddingHorizontal: 18,
    paddingTop: 6,
    paddingBottom: 8,
    minHeight: 54,
  },
  pageTitle: {
    flex: 1,
    fontSize: 17,
    fontWeight: '800',
    textAlign: 'center',
    letterSpacing: -0.2,
  },
  sheetTitle: {
    flex: 1,
    fontSize: 20,
    fontWeight: '800',
    letterSpacing: -0.3,
  },
  rightSlot: {
    minWidth: 42,
    alignItems: 'flex-end',
    justifyContent: 'center',
  },
  body: { flex: 1 },
});
