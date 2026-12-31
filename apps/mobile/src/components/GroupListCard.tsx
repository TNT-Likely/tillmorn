import { Pressable, StyleSheet, Switch, Text, View } from 'react-native';
import { diffDays, mod, type AlarmGroup, type Occurrence } from '@core';
import { useLocale } from '@/i18n';
import { planningMessages } from '@/i18n/planning';
import { clockLabel } from '@/lib/clock';
import { ruleDesc } from '@/lib/labels';
import { useTheme } from '@/theme';

function shortTag(text: string | undefined): string | undefined {
  if (!text) return undefined;
  const trimmed = text.trim();
  if (!trimmed) return undefined;
  return trimmed.slice(0, 1);
}

/**
 * v17 班组列表卡片:
 * - 单张白色圆角卡片 + 细分割线(取消外框与独立时间方块)
 * - 整行点击进入编辑,右侧开关切换启停
 * - 时间用 20pt 细体横向排布,下一次响铃的时间高亮主题色
 * - 暂停的班组文字自动降低不透明度
 */
export function GroupListCard({
  groups,
  first,
  today,
  onEdit,
  onToggle,
}: {
  groups: AlarmGroup[];
  first?: Occurrence;
  today: string;
  onEdit: (group: AlarmGroup) => void;
  onToggle: (group: AlarmGroup, enabled: boolean) => void;
}) {
  const t = useTheme();
  const locale = useLocale();
  const { home } = planningMessages[locale];

  return (
    <View style={[styles.list, { backgroundColor: t.surface, boxShadow: t.cardShadow }]}>
      {groups.map((group, index) => {
        const cycle = group.rule.kind === 'cycle' ? group.rule : undefined;
        const times = cycle
          ? cycle.shifts.flatMap((shift) =>
              shift.times.map((time) => ({ ...time, shift: shift.name })),
            )
          : group.times.map((time) => ({ ...time, shift: undefined }));

        let subtitle = ruleDesc(group, locale);
        if (cycle && cycle.days.length > 0) {
          const dayIdx = mod(diffDays(today, cycle.anchor), cycle.days.length) + 1;
          const pattern = cycle.days
            .map((id) => shortTag(cycle.shifts.find((s) => s.id === id)?.name) ?? (locale === 'zh-CN' ? '休' : '·'))
            .join('');
          subtitle = `${pattern} · ${home.cycleToday(dayIdx, cycle.days.length)}`;
        }
        if (!group.enabled) {
          subtitle = `${home.paused} · ${subtitle}`;
        }

        return (
          <View
            key={group.id}
            style={[
              styles.row,
              index > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: t.line },
            ]}
          >
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={home.editSchedule(group.name)}
              onPress={() => onEdit(group)}
              style={({ pressed }) => [styles.main, pressed && { opacity: 0.7 }]}
            >
              <Text
                numberOfLines={1}
                style={[styles.name, { color: t.text, opacity: group.enabled ? 1 : 0.42 }]}
              >
                {group.name}
              </Text>
              <Text numberOfLines={1} style={[styles.desc, { color: t.text2 }]}>
                {subtitle}
              </Text>
              <View style={[styles.times, !group.enabled && { opacity: 0.42 }]}>
                {times.map((time) => {
                  const isNext = group.enabled && group.id === first?.groupId && first.timeId === time.id;
                  const tag = shortTag(time.shift);
                  return (
                    <View key={(time.shift ?? '') + time.id} style={styles.timeItem}>
                      <Text
                        style={[
                          styles.clock,
                          {
                            color: isNext ? t.primary : t.text,
                            fontWeight: isNext ? '500' : '300',
                          },
                        ]}
                      >
                        {clockLabel(time, locale)}
                      </Text>
                      {tag ? (
                        <Text style={[styles.shiftTag, { color: isNext ? t.deep : t.text2 }]}>
                          {tag}
                        </Text>
                      ) : null}
                    </View>
                  );
                })}
              </View>
            </Pressable>
            <Switch
              accessibilityLabel={home.enableSchedule(group.name)}
              value={group.enabled}
              trackColor={{ true: t.primary, false: t.fill }}
              thumbColor="#FFFFFF"
              ios_backgroundColor={t.fill}
              onValueChange={(on) => onToggle(group, on)}
            />
          </View>
        );
      })}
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
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  main: {
    flex: 1,
    minWidth: 0,
  },
  name: {
    fontSize: 16,
    fontWeight: '800',
  },
  desc: {
    fontSize: 12.5,
    fontWeight: '600',
    marginTop: 3,
  },
  times: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 14,
    marginTop: 8,
  },
  timeItem: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 4,
  },
  clock: {
    fontSize: 20,
    letterSpacing: -0.3,
    fontVariant: ['tabular-nums'],
  },
  shiftTag: {
    fontSize: 11.5,
    fontWeight: '700',
  },
});
