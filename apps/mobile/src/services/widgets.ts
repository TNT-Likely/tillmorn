import { Platform } from 'react-native';
import { requireOptionalNativeModule } from 'expo-modules-core';
import { expandGroups, isoWeekday, localDateISO, occurrenceEpoch, type AlarmGroup } from '@core';
import { getHolidayCalendar } from './holidays';
import { dateLabel, weekdayNames } from '../lib/labels';
import { clockLabel } from '../lib/clock';
import { getLocale } from '../i18n';
import { THEME_COLORS } from '../theme';
import { usePrefs } from '../stores/prefs';

type WidgetBridge = { updateWidgetPlan(json: string): void };

export type WidgetPlanItem = {
  epochMs: number;
  date: string;
  time: string;
  title: string;
  shiftName?: string;
  isoDate?: string;
  groupId?: string;
  timeId?: string;
};

export type WidgetPlanDay = {
  date: string;
  label: string;
  weekday: string;
  ring: boolean;
  count: number;
  times: string[];
  title: string;
  firstHour: number | null;
  shortLabel: string;
  dayNumber: number;
  isToday: boolean;
  isNext: boolean;
};

export type WidgetPlanPayload = {
  version: 2;
  generatedAtMs: number;
  accent: string;
  items: WidgetPlanItem[];
  days: WidgetPlanDay[];
};

function currentAccent(): string {
  const index = usePrefs.getState().themeIdx;
  return THEME_COLORS[index]?.light ?? THEME_COLORS[0]?.light ?? '#1677FF';
}

type SummaryOccurrence = ReturnType<typeof expandGroups>[number] & { title: string };

function dayShortLabel(
  items: SummaryOccurrence[],
  locale: ReturnType<typeof getLocale>,
): string {
  if (items.length === 0) return locale === 'zh-CN' ? '休' : 'Off';
  const shiftName = items.find((item) => item.shiftName?.trim())?.shiftName?.trim();
  if (shiftName) {
    const firstChar = Array.from(shiftName)[0];
    if (firstChar) return firstChar;
  }
  return locale === 'zh-CN' ? '班' : 'On';
}

function earliestHour(items: SummaryOccurrence[]): number | null {
  if (items.length === 0) return null;
  let minMinutes = items[0]!.hour * 60 + items[0]!.minute;
  for (let i = 1; i < items.length; i += 1) {
    const minutes = items[i]!.hour * 60 + items[i]!.minute;
    if (minutes < minMinutes) minMinutes = minutes;
  }
  return Math.round((minMinutes / 60) * 1000) / 1000;
}

function buildDaySummary(
  start: string,
  occurrences: SummaryOccurrence[],
  nextDate: string | null,
  locale: ReturnType<typeof getLocale>,
): WidgetPlanDay[] {
  const byDate = new Map<string, typeof occurrences>();
  for (const occurrence of occurrences) {
    const list = byDate.get(occurrence.date) ?? [];
    list.push(occurrence);
    byDate.set(occurrence.date, list);
  }

  const labels = weekdayNames(locale);
  const result: WidgetPlanDay[] = [];
  // Build the horizon from the ISO dates in the expanded occurrences. Since
  // an empty day has no occurrence, derive it with UTC date arithmetic here.
  const cursor = new Date(`${start}T12:00:00Z`);
  for (let offset = 0; offset < 14; offset += 1) {
    const utc = new Date(cursor.getTime() + offset * 86400000);
    const date = utc.toISOString().slice(0, 10);
    const items = byDate.get(date) ?? [];
    const times = items.map((item) => clockLabel(item, locale));
    result.push({
      date,
      label: dateLabel(date, locale),
      weekday: labels[isoWeekday(date) - 1] ?? '',
      ring: items.length > 0,
      count: items.length,
      times,
      title: items.map((item) => item.title).filter(Boolean).join(' · '),
      firstHour: earliestHour(items),
      shortLabel: dayShortLabel(items, locale),
      dayNumber: utc.getUTCDate(),
      isToday: offset === 0,
      isNext: nextDate !== null && date === nextDate,
    });
  }
  return result;
}

export function publishWidgetPlan(groups: AlarmGroup[]): void {
  if (Platform.OS !== 'ios' && Platform.OS !== 'android') return;
  try {
    const widget = requireOptionalNativeModule<WidgetBridge>(Platform.OS === 'ios' ? 'ZfAlarmIos' : 'ZfAlarm');
    const names = new Map(groups.map((group) => [group.id, group.name]));
    const now = new Date();
    const locale = getLocale();
    const start = localDateISO(now);
    const expanded = expandGroups(groups, getHolidayCalendar(), start, 14);
    const upcoming = expanded.filter((item) => occurrenceEpoch(item) > now.getTime());
    const items = upcoming.slice(0, 64).map((item) => ({
      epochMs: occurrenceEpoch(item),
      date: dateLabel(item.date, locale),
      time: clockLabel(item, locale),
      title: [names.get(item.groupId), item.shiftName, item.label].filter(Boolean).join(' · '),
      isoDate: item.date,
      ...(item.shiftName ? { shiftName: item.shiftName } : {}),
      ...(Platform.OS === 'android'
        ? { groupId: item.groupId, timeId: item.timeId }
        : {}),
    }));

    const payload: WidgetPlanPayload = {
      version: 2,
      generatedAtMs: now.getTime(),
      accent: currentAccent(),
      items,
      days: buildDaySummary(
        start,
        expanded.map((item) => ({
          ...item,
          title: [names.get(item.groupId), item.shiftName, item.label].filter(Boolean).join(' · '),
        })),
        upcoming[0]?.date ?? null,
        locale,
      ),
    };
    widget?.updateWidgetPlan(JSON.stringify(payload));
  } catch (error) {
    console.warn('桌面小组件更新失败', error);
  }
}
