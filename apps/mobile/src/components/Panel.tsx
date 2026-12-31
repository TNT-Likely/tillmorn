import type { ComponentProps, ReactNode } from 'react';
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '@/theme';

export type PanelIcon = ComponentProps<typeof Ionicons>['name'];
export type PanelTone = 'accent' | 'warning' | 'danger' | 'error' | 'success';

export function PanelSection({ title, right, children }: { title: string; right?: ReactNode; children: ReactNode }) {
  const t = useTheme();
  return (
    <View style={styles.section}>
      <View style={styles.sectionHeader}>
        <Text accessibilityRole="header" style={[styles.sectionTitle, { color: t.text2 }]}>{title}</Text>
        {right}
      </View>
      <PanelList>{children}</PanelList>
    </View>
  );
}

export function PanelList({ children, inset = false }: { children: ReactNode; inset?: boolean }) {
  const t = useTheme();
  return (
    <View
      style={[
        styles.list,
        {
          backgroundColor: inset ? t.fill : t.surface,
          boxShadow: inset ? 'none' : t.cardShadow,
        },
      ]}
    >
      {children}
    </View>
  );
}

export function PanelIconTile({ icon, tone = 'accent' }: { icon: PanelIcon; tone?: PanelTone }) {
  const t = useTheme();
  const [ink, fill] = panelTone(t, tone);
  return (
    <View
      accessible={false}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[styles.icon, { backgroundColor: fill }]}
    >
      <Ionicons name={icon} size={17} color={ink} />
    </View>
  );
}

export function panelTone(t: ReturnType<typeof useTheme>, tone: PanelTone) {
  if (tone === 'danger' || tone === 'error') return [t.panel.danger, t.panel.dangerSoft] as const;
  if (tone === 'warning') return [t.panel.warning, t.panel.warningSoft] as const;
  if (tone === 'success') return [t.panel.success, t.panel.successSoft] as const;
  return [t.deep, t.accentSoft] as const;
}

export function PanelRow({
  icon,
  title,
  detail,
  value,
  onPress,
  divider = false,
  external = false,
  tone,
}: {
  icon?: PanelIcon;
  title: string;
  detail?: string;
  value?: string | ReactNode;
  onPress?: () => void;
  divider?: boolean;
  external?: boolean;
  tone?: PanelTone;
}) {
  const t = useTheme();
  const { width } = useWindowDimensions();
  const content = (
    <>
      {icon ? <PanelIconTile icon={icon} tone={tone} /> : null}
      <View style={styles.rowCopy}>
        <Text style={[styles.rowTitle, { color: t.text }]}>{title}</Text>
        {detail ? <Text style={[styles.rowDetail, { color: t.text2 }]}>{detail}</Text> : null}
      </View>
      {typeof value === 'string' ? (
        <Text
          style={[
            styles.rowValue,
            {
              color:
                tone === 'warning' || tone === 'danger' || tone === 'error'
                  ? t.panel.warning
                  : tone === 'success'
                    ? t.deep
                    : t.text2,
            },
          ]}
        >
          {value}
        </Text>
      ) : (
        value
      )}
      {onPress ? (
        <Ionicons
          name={external ? 'open-outline' : 'chevron-forward'}
          size={15}
          color={t.text3}
        />
      ) : null}
    </>
  );
  const style = [
    styles.row,
    width >= 768 && styles.rowWide,
    divider && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: t.line },
  ];
  return onPress ? (
    <Pressable
      accessibilityRole={external ? 'link' : 'button'}
      accessibilityLabel={title}
      accessibilityHint={detail}
      onPress={onPress}
      style={({ pressed }) => [...style, pressed && { backgroundColor: t.fill }]}
    >
      {content}
    </Pressable>
  ) : (
    <View style={style}>{content}</View>
  );
}

/**
 * v17 胶囊按钮:
 * - primary: 实心主题色 + 白字
 * - secondary: --fill 浅色块 + --deep 深色文字
 * - danger: 暖红浅底 + 暖红文字
 * - text: 透明底 + --deep 文字
 */
export function PanelButton({
  label,
  onPress,
  variant = 'secondary',
  icon,
  disabled = false,
  grow = false,
  compact = false,
}: {
  label: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary' | 'danger' | 'text';
  icon?: PanelIcon;
  disabled?: boolean;
  grow?: boolean;
  compact?: boolean;
}) {
  const t = useTheme();
  const primary = variant === 'primary';
  const danger = variant === 'danger';
  const textOnly = variant === 'text';

  const ink = primary
    ? '#FFFFFF'
    : danger
      ? t.panel.danger
      : t.deep;

  const fill = primary
    ? t.primary
    : danger
      ? t.panel.dangerSoft
      : textOnly
        ? 'transparent'
        : t.fill;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        compact && styles.buttonCompact,
        grow && styles.grow,
        {
          backgroundColor: fill,
          boxShadow: primary ? t.accentShadow : 'none',
        },
        (pressed || disabled) && { opacity: disabled ? 0.45 : 0.78 },
      ]}
    >
      {icon ? <Ionicons name={icon} size={compact ? 15 : 16} color={ink} /> : null}
      <Text style={[styles.buttonLabel, compact && styles.buttonLabelCompact, { color: ink }]}>
        {label}
      </Text>
    </Pressable>
  );
}

/** v17 圆形图标按钮(顶栏设置/返回/关闭 或 实心新建 + 号) */
export function CircleIconButton({
  icon,
  onPress,
  accessibilityLabel,
  solid = false,
  small = false,
}: {
  icon: PanelIcon;
  onPress: () => void;
  accessibilityLabel: string;
  solid?: boolean;
  small?: boolean;
}) {
  const t = useTheme();
  const size = small ? 36 : 42;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      onPress={onPress}
      style={({ pressed }) => [
        {
          width: size,
          height: size,
          borderRadius: size / 2,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: solid ? t.primary : t.surface,
          borderWidth: solid ? 0 : StyleSheet.hairlineWidth,
          borderColor: solid ? 'transparent' : t.line,
          boxShadow: solid ? t.accentShadow : t.cardShadow,
        },
        pressed && { opacity: 0.75, transform: [{ scale: 0.96 }] },
      ]}
    >
      <Ionicons name={icon} size={small ? 18 : 20} color={solid ? '#FFFFFF' : t.deep} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  section: { gap: 8 },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 4,
  },
  sectionTitle: { fontSize: 13, fontWeight: '700' },
  list: { borderRadius: 22, overflow: 'hidden' },
  icon: { width: 32, height: 32, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 56,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  rowWide: { minHeight: 60, paddingHorizontal: 16 },
  rowCopy: { flex: 1, minWidth: 0 },
  rowTitle: { fontSize: 15, fontWeight: '700' },
  rowDetail: { fontSize: 12, lineHeight: 17, marginTop: 2, fontWeight: '600' },
  rowValue: { flexShrink: 1, fontSize: 13, fontWeight: '700' },
  button: {
    minHeight: 46,
    gap: 6,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 23,
    paddingVertical: 10,
    paddingHorizontal: 18,
  },
  buttonCompact: {
    minHeight: 40,
    borderRadius: 20,
    paddingVertical: 8,
    paddingHorizontal: 14,
  },
  grow: { flex: 1, minWidth: 0 },
  buttonLabel: { flexShrink: 1, fontSize: 14, fontWeight: '800', textAlign: 'center' },
  buttonLabelCompact: { fontSize: 13 },
});
