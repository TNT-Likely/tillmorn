import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { addDays, isoWeekday, localDateISO } from '@core';
import { getFirstWeekday, useLocale } from '@/i18n';
import { planningMessages } from '@/i18n/planning';
import { dateLabel, weekdayNames } from '@/lib/labels';
import { useTheme } from '@/theme';
import { AppDialog } from './AppDialog';
import { CircleIconButton } from './Panel';

export const firstOfMonth = (date: string) => date.slice(0, 7) + '-01';

export function shiftMonth(month: string, amount: number): string {
  const [year, index] = month.split('-').map(Number);
  const date = new Date(Date.UTC(year!, index! - 1 + amount, 1));
  return date.toISOString().slice(0, 10);
}

export function daysInMonth(month: string): number {
  const [year, index] = month.split('-').map(Number);
  return new Date(Date.UTC(year!, index!, 0)).getUTCDate();
}

export type DayBadge = {
  /** Compact cell sublabel (e.g. 早 / 晚 / 调) */
  text: string;
  /** Large iPad tile primary bottom text (e.g. 06:40 / 休息 / 假日) */
  timeText?: string;
  /** Corner badge (e.g. 假 or 调) */
  corner?: string;
  /** Top-right shift label on large tile */
  shiftTag?: string;
  work?: boolean;
  skipped?: boolean;
  accessibilityLabel: string;
  tone?: 'accent' | 'warning' | 'muted' | 'success';
};

/**
 * v17 月历网格:
 * - compact (手机 / 折叠屏): 34×34 圆形日期(上班浅块、休息留白、今天主题描边、选中实心主题色) + 班次/状态小字
 * - large (iPad 工作台): 圆角大格(左上日期、右上班次/假、左下具体响铃时间或"休息")
 * - selectMode (手动排班): 圈选日期
 */
export function MonthGrid({
  month,
  selected,
  onMonth,
  onSelect,
  badge,
  isMarked,
  variant = 'compact',
  hideHeader = false,
  extraHeaderAction,
  subHeader,
}: {
  month: string;
  selected: string;
  onMonth: (month: string) => void;
  onSelect: (date: string) => void;
  badge?: (date: string) => DayBadge | undefined;
  isMarked?: (date: string) => boolean;
  variant?: 'compact' | 'large';
  hideHeader?: boolean;
  extraHeaderAction?: React.ReactNode;
  subHeader?: React.ReactNode;
}) {
  const t = useTheme();
  const locale = useLocale();
  const { common, calendar } = planningMessages[locale];
  const today = localDateISO();
  const firstWeekday = getFirstWeekday();
  const offset = (isoWeekday(month) - firstWeekday + 7) % 7;
  const weekdays = weekdayNames(locale);
  const orderedWeekdays = [...weekdays.slice(firstWeekday - 1), ...weekdays.slice(0, firstWeekday - 1)];
  const [year, monthNumber] = month.split('-').map(Number);
  const isLarge = variant === 'large';
  const selectMode = Boolean(isMarked);

  const monthTitle =
    locale === 'zh-CN'
      ? `${monthNumber}月`
      : new Intl.DateTimeFormat('en-US', { month: 'short', timeZone: 'UTC' }).format(
          new Date(Date.UTC(year!, monthNumber! - 1, 1)),
        );

  return (
    <View style={styles.root}>
      {!hideHeader ? (
        <View style={styles.header}>
          <View style={styles.monthTitleRow}>
            <Text accessibilityRole="header" style={[styles.monthBold, { color: t.text }]}>
              {monthTitle}
            </Text>
            <Text style={[styles.yearLight, { color: t.text }]}>{year}</Text>
          </View>
          <View style={styles.navActions}>
            {extraHeaderAction}
            <CircleIconButton
              icon="chevron-back"
              small
              accessibilityLabel={calendar.previousMonth}
              onPress={() => onMonth(shiftMonth(month, -1))}
            />
            <CircleIconButton
              icon="chevron-forward"
              small
              accessibilityLabel={calendar.nextMonth}
              onPress={() => onMonth(shiftMonth(month, 1))}
            />
          </View>
        </View>
      ) : null}

      {subHeader}

      <View style={[styles.grid, isLarge && styles.gridLarge]}>
        {orderedWeekdays.map((day) => (
          <View key={day} style={styles.colSlot}>
            <Text style={[styles.weekday, { color: t.text3 }]}>{day}</Text>
          </View>
        ))}

        {Array.from({ length: offset }, (_, index) => (
          <View key={'spacer' + index} style={[styles.colSlot, isLarge && styles.colSlotLarge]} />
        ))}

        {Array.from({ length: daysInMonth(month) }, (_, index) => {
          const date = addDays(month, index);
          const item = badge?.(date);
          const active = !selectMode && date === selected;
          const checked = Boolean(isMarked?.(date));
          const isToday = date === today;
          const isPast = selectMode && date < today;
          const isWork = item?.work ?? false;

          const context = common.dateContext([
            dateLabel(date, locale),
            isToday ? common.today : undefined,
            checked ? calendar.selected : undefined,
            item?.accessibilityLabel,
          ]);

          if (isLarge && !selectMode) {
            return (
              <View key={date} style={[styles.colSlot, styles.colSlotLarge]}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={context}
                  accessibilityState={{ selected: active }}
                  onPress={() => onSelect(date)}
                  style={({ pressed }) => [
                    styles.lgCell,
                    {
                      backgroundColor: active
                        ? t.primary
                        : isWork
                          ? t.fill
                          : 'transparent',
                      borderWidth: isToday ? 2 : isWork || active ? 0 : StyleSheet.hairlineWidth,
                      borderColor: isToday ? t.primary : t.line,
                    },
                    pressed && { opacity: 0.78 },
                  ]}
                >
                  <View style={styles.lgTop}>
                    <Text
                      style={[
                        styles.lgNum,
                        {
                          color: active ? '#FFFFFF' : isWork ? t.deep : t.text3,
                          fontWeight: active || isToday ? '800' : '600',
                        },
                      ]}
                    >
                      {index + 1}
                    </Text>
                    {item?.shiftTag ? (
                      <Text
                        numberOfLines={1}
                        style={[
                          styles.lgShift,
                          { color: active ? '#FFFFFF' : t.deep },
                        ]}
                      >
                        {item.shiftTag}
                      </Text>
                    ) : item?.corner ? (
                      <Text
                        style={[
                          styles.lgCorner,
                          { color: active ? 'rgba(255,255,255,0.85)' : t.text3 },
                        ]}
                      >
                        {item.corner}
                      </Text>
                    ) : null}
                  </View>
                  <Text
                    numberOfLines={1}
                    style={[
                      styles.lgTime,
                      {
                        color: active ? '#FFFFFF' : isWork ? t.text2 : t.text3,
                        textDecorationLine: item?.skipped ? 'line-through' : 'none',
                      },
                    ]}
                  >
                    {item?.timeText ?? item?.text ?? ''}
                  </Text>
                </Pressable>
              </View>
            );
          }

          // Compact / Phone / Manual-select circular date cell
          const circleBg = active || checked
            ? t.primary
            : selectMode
              ? 'transparent'
              : isWork
                ? t.fill
                : 'transparent';
          const circleTextColor = active || checked
            ? '#FFFFFF'
            : selectMode
              ? t.text
              : isWork
                ? t.deep
                : t.text3;

          return (
            <View key={date} style={styles.colSlot}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={context}
                accessibilityState={{ selected: Boolean(checked || active) }}
                onPress={() => onSelect(date)}
                style={({ pressed }) => [styles.compactCell, pressed && { opacity: 0.72 }]}
              >
                {item?.corner && !selectMode ? (
                  <Text style={[styles.cornerTag, { color: t.text3 }]}>{item.corner}</Text>
                ) : null}
                <View
                  style={[
                    styles.circle,
                    {
                      backgroundColor: circleBg,
                      borderWidth: isToday && !active && !checked
                        ? 1.6
                        : selectMode && !checked
                          ? 1
                          : 0,
                      borderColor: isToday && !active && !checked ? t.primary : t.line,
                      opacity: isPast ? 0.42 : 1,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.compactNum,
                      {
                        color: circleTextColor,
                        fontWeight: active || checked || isToday ? '800' : '600',
                      },
                    ]}
                  >
                    {index + 1}
                  </Text>
                </View>
                <Text
                  numberOfLines={1}
                  style={[
                    styles.compactSub,
                    {
                      color: active
                        ? t.primary
                        : item?.skipped
                          ? t.text3
                          : item?.tone === 'warning'
                            ? t.panel.warning
                            : item?.tone === 'success'
                              ? t.panel.success
                              : t.text2,
                      textDecorationLine: item?.skipped ? 'line-through' : 'none',
                    },
                  ]}
                >
                  {selectMode ? (checked ? (locale === 'zh-CN' ? '响' : '•') : '') : (item?.text ?? '')}
                </Text>
              </Pressable>
            </View>
          );
        })}
      </View>
    </View>
  );
}

export function DateDialog({
  title,
  date,
  onSelect,
  onClose,
}: {
  title: string;
  date: string;
  onSelect: (date: string) => void;
  onClose: () => void;
}) {
  const locale = useLocale();
  const { calendar } = planningMessages[locale];
  const [selection, setSelection] = useState(date);
  const [month, setMonth] = useState(firstOfMonth(date));
  return (
    <AppDialog
      title={title}
      cancel
      confirm={calendar.chooseDate(dateLabel(selection, locale))}
      onClose={onClose}
      onConfirm={() => onSelect(selection)}
    >
      <MonthGrid month={month} selected={selection} onSelect={setSelection} onMonth={setMonth} />
    </AppDialog>
  );
}

const styles = StyleSheet.create({
  root: {
    gap: 10,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  monthTitleRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 8,
  },
  monthBold: {
    fontSize: 22,
    fontWeight: '800',
  },
  yearLight: {
    fontSize: 28,
    fontWeight: '300',
    letterSpacing: -0.6,
    fontVariant: ['tabular-nums'],
  },
  navActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    rowGap: 4,
  },
  gridLarge: {
    rowGap: 6,
    marginHorizontal: -3,
  },
  colSlot: {
    width: '14.2857%',
  },
  colSlotLarge: {
    paddingHorizontal: 3,
  },
  weekday: {
    textAlign: 'center',
    fontSize: 11,
    fontWeight: '700',
    paddingBottom: 4,
  },
  compactCell: {
    height: 50,
    alignItems: 'center',
    justifyContent: 'flex-start',
    gap: 3,
    position: 'relative',
  },
  circle: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  compactNum: {
    fontSize: 15,
    fontVariant: ['tabular-nums'],
  },
  compactSub: {
    fontSize: 10,
    fontWeight: '700',
    lineHeight: 12,
  },
  cornerTag: {
    position: 'absolute',
    top: -2,
    right: 4,
    fontSize: 8.5,
    fontWeight: '800',
  },
  lgCell: {
    minHeight: 82,
    borderRadius: 15,
    paddingHorizontal: 10,
    paddingVertical: 9,
    justifyContent: 'space-between',
    gap: 6,
  },
  lgTop: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    gap: 4,
  },
  lgNum: {
    fontSize: 16.5,
    fontVariant: ['tabular-nums'],
  },
  lgShift: {
    fontSize: 11.5,
    fontWeight: '800',
  },
  lgCorner: {
    fontSize: 10,
    fontWeight: '800',
  },
  lgTime: {
    fontSize: 11.5,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
});
