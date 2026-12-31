import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { AlarmTime } from '@core';
import { useLocale } from '@/i18n';
import { planningMessages } from '@/i18n/planning';
import { clockLabel } from '@/lib/clock';
import { useTheme } from '@/theme';

/**
 * v17 响铃时间分组卡片列表:
 * - 单张白卡 + 细分割线
 * - 左侧柔和标签块 + 细体时间 + 标签说明
 * - 底部一体式「+ 添加响铃」行
 */
export function AlarmTimeRows({
  times,
  tag,
  onEdit,
  onAdd,
  onRemove,
}: {
  times: AlarmTime[];
  tag?: string;
  onEdit: (time: AlarmTime) => void;
  onAdd: () => void;
  onRemove?: (id: string) => void;
}) {
  const t = useTheme();
  const locale = useLocale();
  const { editor } = planningMessages[locale];

  return (
    <View style={[styles.list, { backgroundColor: t.surface, boxShadow: t.cardShadow }]}>
      {times.map((time, index) => {
        const label = clockLabel(time, locale);
        return (
          <View
            key={time.id}
            style={[
              styles.row,
              index > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: t.line },
            ]}
          >
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={editor.editTimeLabel(label, time.label)}
              onPress={() => onEdit(time)}
              style={({ pressed }) => [styles.content, pressed && { opacity: 0.72 }]}
            >
              <View style={[styles.tagBox, { backgroundColor: t.accentSoft }]}>
                {tag ? (
                  <Text style={[styles.tagText, { color: t.deep }]}>{tag}</Text>
                ) : (
                  <Ionicons name="notifications-outline" size={16} color={t.deep} />
                )}
              </View>
              <View style={styles.info}>
                <Text style={[styles.clock, { color: t.text }]}>{label}</Text>
                {time.label ? (
                  <Text numberOfLines={1} style={[styles.label, { color: t.text2 }]}>
                    {time.label}
                  </Text>
                ) : null}
              </View>
                {!onRemove ? <Ionicons name="chevron-forward" size={16} color={t.text3} /> : null}
            </Pressable>
            {onRemove ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={editor.removeTimeLabel(label)}
                onPress={() => onRemove(time.id)}
                style={({ pressed }) => [styles.remove, pressed && { opacity: 0.65 }]}
              >
                <Ionicons name="close" size={17} color={t.text3} />
              </Pressable>
            ) : null}
          </View>
        );
      })}

      <Pressable
        accessibilityRole="button"
        accessibilityLabel={editor.addAlarm}
        onPress={onAdd}
        style={({ pressed }) => [
          styles.addRow,
          times.length > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: t.line },
          pressed && { backgroundColor: t.fill },
        ]}
      >
        <Ionicons name="add" size={16} color={t.deep} />
        <Text style={[styles.addText, { color: t.deep }]}>{editor.addAlarm}</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  list: {
    borderRadius: 22,
    overflow: 'hidden',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  content: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 13,
    minHeight: 58,
  },
  tagBox: {
    width: 34,
    height: 34,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tagText: {
    fontSize: 14,
    fontWeight: '800',
  },
  info: {
    flex: 1,
    minWidth: 0,
  },
  clock: {
    fontSize: 22,
    fontWeight: '300',
    fontVariant: ['tabular-nums'],
    letterSpacing: -0.4,
  },
  label: {
    fontSize: 12,
    fontWeight: '600',
    marginTop: 2,
  },
  remove: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 4,
  },
  addRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    minHeight: 48,
    paddingHorizontal: 16,
  },
  addText: {
    fontSize: 14,
    fontWeight: '700',
  },
});
