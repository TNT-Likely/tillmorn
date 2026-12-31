import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { addDays, expandGroups, type AlarmGroup, type HolidayCalendar } from '@core';
import { useLocale, type AppLocale } from '@/i18n';
import { planningMessages } from '@/i18n/planning';
import { dateLabel } from '@/lib/labels';
import { useTheme } from '@/theme';

export type RhythmDay = {
  date: string;
  /** First alarm hour in [0, 24), undefined when rest day */
  firstHour?: number;
  /** Additional alarm hours on the same day */
  extraHours?: number[];
  /** Concise label below the track, e.g. 早 / 晚 / 休 / 假 */
  shortLabel: string;
  work: boolean;
  count: number;
  holiday?: boolean;
};

export function buildRhythmDays({
  groups,
  calendar,
  start,
  daysCount = 14,
  showHolidays,
  locale,
}: {
  groups: AlarmGroup[];
  calendar: HolidayCalendar;
  start: string;
  daysCount?: number;
  showHolidays: boolean;
  locale: AppLocale;
}): RhythmDay[] {
  const { badges } = planningMessages[locale];
  const expanded = expandGroups(groups, calendar, start, daysCount);
  const byDate = new Map<string, typeof expanded>();
  for (const item of expanded) {
    const list = byDate.get(item.date) ?? [];
    list.push(item);
    byDate.set(item.date, list);
  }
  return Array.from({ length: daysCount }, (_, index) => {
    const date = addDays(start, index);
    const items = byDate.get(date) ?? [];
    const holiday = showHolidays ? calendar.statusOf(date) : undefined;
    const first = items[0];
    if (first) {
      const firstHour = first.hour + first.minute / 60;
      const extraHours = items
        .slice(1)
        .map((item) => item.hour + item.minute / 60)
        .filter((h) => Math.abs(h - firstHour) >= 1.5);
      const shiftChar = first.shiftName?.trim().slice(0, 1);
      const shortLabel =
        shiftChar || (holiday === false ? badges.makeup : locale === 'zh-CN' ? '班' : 'On');
      return {
        date,
        firstHour,
        extraHours,
        shortLabel,
        work: true,
        count: items.length,
        holiday,
      };
    }
    return {
      date,
      shortLabel: holiday === true ? badges.holiday : badges.rest,
      work: false,
      count: 0,
      holiday,
    };
  });
}

const TRACK_HEIGHT = 72;
const GUIDE_HOURS = [6, 12, 18] as const;

function dotY(hour: number): number {
  const clamped = Math.max(0.5, Math.min(23.5, hour));
  return (clamped / 24) * TRACK_HEIGHT;
}

/**
 * v17 未来两周纵向时间散点节奏图:
 * - 不靠多色区分早晚班,改看点的高度:点越靠上响得越早(6时/12时/18时参考线)
 * - 下一次响铃日为实心主题色圆点 + 柔和光环;今天日期为实心主题色圆底
 * - 休息日留白,上班与休息规律一眼可见
 */
export function RhythmPlot({
  days,
  today,
  nextDate,
  selectedDate,
  title,
  rightText,
  onPressHeader,
  onSelectDate,
  withCard = true,
  showGuides = true,
}: {
  days: RhythmDay[];
  today: string;
  nextDate?: string;
  selectedDate?: string;
  title?: string;
  rightText?: string;
  onPressHeader?: () => void;
  onSelectDate?: (date: string) => void;
  withCard?: boolean;
  showGuides?: boolean;
}) {
  const t = useTheme();
  const locale = useLocale();
  const { common, home, badges } = planningMessages[locale];

  const plotBody = (
    <View style={[styles.plotWrap, showGuides && styles.plotWithGuides]}>
      {showGuides ? (
        <View pointerEvents="none" style={styles.guides}>
          {GUIDE_HOURS.map((hour) => (
            <View key={hour} style={[styles.guideRow, { top: (hour / 24) * TRACK_HEIGHT }]}>
              <View style={[styles.guideLine, { borderColor: t.line }]} />
              <Text style={[styles.guideText, { color: t.text3, backgroundColor: t.surface }]}>
                {home.hourTick(hour)}
              </Text>
            </View>
          ))}
        </View>
      ) : null}

      <View style={styles.columns}>
        {days.map((day) => {
          const isNext = day.work && day.date === nextDate;
          const isToday = day.date === today;
          const isSelected = Boolean(selectedDate && day.date === selectedDate && !isToday);
          const dayNum = Number(day.date.slice(8));
          const context = common.dateContext([
            dateLabel(day.date, locale),
            day.holiday === true ? badges.holidayLabel : day.holiday === false ? badges.makeupLabel : undefined,
            day.count ? common.alarmCount(day.count) : badges.restLabel,
          ]);

          return (
            <Pressable
              key={day.date}
              disabled={!onSelectDate}
              accessibilityRole={onSelectDate ? 'button' : undefined}
              accessibilityLabel={context}
              accessibilityState={{ selected: isNext || isSelected }}
              onPress={() => onSelectDate?.(day.date)}
              style={({ pressed }) => [styles.col, pressed && onSelectDate && { opacity: 0.7 }]}
            >
              <View style={styles.track}>
                <View style={[styles.rail, { backgroundColor: day.work ? t.fill : 'transparent' }]} />
                {day.work && day.firstHour !== undefined ? (
                  <>
                    {day.extraHours?.map((extra, idx) => (
                      <View
                        key={idx}
                        style={[
                          styles.extraDot,
                          {
                            top: dotY(extra) - 3,
                            backgroundColor: t.dotMuted,
                          },
                        ]}
                      />
                    ))}
                    {isNext ? (
                      <View
                        style={[
                          styles.nextHalo,
                          {
                            top: dotY(day.firstHour) - 10,
                            backgroundColor: t.accentSoft,
                          },
                        ]}
                      >
                        <View style={[styles.nextDot, { backgroundColor: t.primary }]} />
                      </View>
                    ) : (
                      <View
                        style={[
                          styles.dot,
                          {
                            top: dotY(day.firstHour) - 5,
                            backgroundColor: t.dotMuted,
                          },
                        ]}
                      />
                    )}
                  </>
                ) : null}
              </View>
              <Text
                numberOfLines={1}
                style={[styles.lbl, { color: day.work ? t.text2 : t.text3 }]}
              >
                {day.shortLabel}
              </Text>
              <View
                style={[
                  styles.dayBadge,
                  isToday && { backgroundColor: t.primary },
                  isSelected && { borderWidth: 1.5, borderColor: t.primary },
                ]}
              >
                <Text
                  numberOfLines={1}
                  style={[
                    styles.dayNum,
                    { color: isToday ? '#FFFFFF' : t.text },
                  ]}
                >
                  {dayNum}
                </Text>
              </View>
            </Pressable>
          );
        })}
      </View>
    </View>
  );

  if (!withCard) return plotBody;

  return (
    <View style={[styles.card, { backgroundColor: t.surface, boxShadow: t.cardShadow }]}>
      {title ? (
        <View style={styles.header}>
          <Text accessibilityRole="header" style={[styles.title, { color: t.text }]}>
            {title}
          </Text>
          {onPressHeader ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={rightText ?? home.calendar}
              onPress={onPressHeader}
              style={({ pressed }) => [styles.headerLink, pressed && { opacity: 0.7 }]}
            >
              <Text style={[styles.headerLinkText, { color: t.text2 }]}>
                {rightText ?? home.calendarShort}
              </Text>
              <Ionicons name="chevron-forward" size={14} color={t.text2} />
            </Pressable>
          ) : rightText ? (
            <Text style={[styles.headerMeta, { color: t.deep }]}>{rightText}</Text>
          ) : null}
        </View>
      ) : null}
      {plotBody}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 24,
    padding: 16,
    gap: 10,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  title: {
    fontSize: 15,
    fontWeight: '800',
  },
  headerLink: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    paddingVertical: 2,
    paddingLeft: 8,
  },
  headerLinkText: {
    fontSize: 13,
    fontWeight: '700',
  },
  headerMeta: {
    fontSize: 12.5,
    fontWeight: '700',
  },
  plotWrap: {
    position: 'relative',
  },
  plotWithGuides: {
    paddingRight: 26,
  },
  guides: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    height: TRACK_HEIGHT,
  },
  guideRow: {
    position: 'absolute',
    left: 0,
    right: 0,
    flexDirection: 'row',
    alignItems: 'center',
  },
  guideLine: {
    flex: 1,
    borderTopWidth: 1,
    borderStyle: 'dashed',
  },
  guideText: {
    fontSize: 9.5,
    fontWeight: '700',
    paddingLeft: 4,
    marginTop: -6,
    fontVariant: ['tabular-nums'],
  },
  columns: {
    flexDirection: 'row',
  },
  col: {
    flex: 1,
    minWidth: 0,
    alignItems: 'center',
    gap: 6,
  },
  track: {
    position: 'relative',
    width: '100%',
    height: TRACK_HEIGHT,
    alignItems: 'center',
  },
  rail: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    width: 2,
    borderRadius: 1,
  },
  dot: {
    position: 'absolute',
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  extraDot: {
    position: 'absolute',
    width: 6,
    height: 6,
    borderRadius: 3,
    opacity: 0.7,
  },
  nextHalo: {
    position: 'absolute',
    width: 20,
    height: 20,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  nextDot: {
    width: 12,
    height: 12,
    borderRadius: 6,
  },
  lbl: {
    fontSize: 10.5,
    fontWeight: '700',
    lineHeight: 12,
  },
  dayBadge: {
    width: 20,
    height: 20,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dayNum: {
    fontSize: 11.5,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
});
