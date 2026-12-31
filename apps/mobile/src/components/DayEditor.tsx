import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { isoWeekday, localDateISO, occurrenceEpoch, planDay, type AlarmGroup, type AlarmTime } from '@core';
import { getHolidayCalendar } from '@/services/holidays';
import { changeDay } from '@/services/dayOverrides';
import { useLocale } from '@/i18n';
import { planningMessages } from '@/i18n/planning';
import { clockLabel } from '@/lib/clock';
import { dateLabel, weekdayNames } from '@/lib/labels';
import { makeId } from '@/lib/templates';
import { useTheme } from '@/theme';
import { AppDialog, DialogCopy } from './AppDialog';
import { AlarmTimeRows } from './AlarmTimeRows';
import { PanelButton } from './Panel';
import { TimeGridPicker } from './TimeWheel';
import { useFeedback } from './Feedback';

type PendingTime = { id: string; hour: number; minute: number; label: string };

export function suggestTime(date: string): PendingTime {
  const soon = new Date(Date.now() + 120_000);
  const sameDay = localDateISO(soon) === date;
  return {
    id: makeId('t'),
    hour: sameDay ? soon.getHours() : 7,
    minute: sameDay ? soon.getMinutes() : 0,
    label: '',
  };
}

/**
 * v17 调整这天抽屉:
 * - 分段开关「照常上班 | 这天休息」
 * - 统一增删改当天响铃(原「补一次」已并入此页)
 * - 底部「恢复当天规则」+ 实心「保存当天」
 */
export function DayEditor({
  group,
  date,
  mode,
  onClose,
}: {
  group: AlarmGroup;
  date: string;
  mode: 'replace' | 'extra';
  onClose: () => void;
}) {
  const t = useTheme();
  const locale = useLocale();
  const { common, calendar: calCopy, dayEditor: copy } = planningMessages[locale];
  const weekdays = weekdayNames(locale);
  const notify = useFeedback();
  const extra = mode === 'extra';
  const planned = planDay(group, getHolidayCalendar(), date);
  const [times, setTimes] = useState<AlarmTime[]>(() => planned.times);
  const [savedWorkTimes, setSavedWorkTimes] = useState<AlarmTime[]>(() =>
    planned.times.length ? planned.times : group.times,
  );
  const [restDay, setRestDay] = useState(() => !extra && planned.times.length === 0);
  const [pending, setPending] = useState<PendingTime | null>(() => (extra ? suggestTime(date) : null));
  const [error, setError] = useState('');
  const list = times.filter((time) => time.id !== pending?.id);

  const dateHeading = `${dateLabel(date, locale)} ${common.weekday(weekdays[isoWeekday(date) - 1]!)}`;

  function toggleRest(off: boolean) {
    setError('');
    setRestDay(off);
    if (off) {
      if (times.length) setSavedWorkTimes(times);
      setTimes([]);
    } else {
      setTimes(savedWorkTimes.length ? savedWorkTimes : [{ id: makeId('t'), hour: 7, minute: 0 }]);
    }
  }

  function save(next: AlarmTime | null) {
    try {
      const effectiveTimes = restDay ? [] : times;
      const undo = changeDay(group.id, date, (previous) =>
        next
          ? { ...previous, extraTimes: [...(previous?.extraTimes ?? []), next] }
          : { times: effectiveTimes },
      );
      onClose();
      notify(
        next ? copy.extraAdded : copy.daySaved,
        [
          dateLabel(date, locale),
          group.name,
          next ? clockLabel(next, locale) : effectiveTimes.length ? common.alarmCount(effectiveTimes.length) : calCopy.rest,
        ].join(' · '),
        'success',
        'checkmark-circle-outline',
        {
          label: common.undo,
          run: () => {
            if (undo()) notify(copy.undone);
            else notify(common.dayChanged, common.checkCalendar, 'warning');
          },
        },
      );
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : copy.saveFailed);
    }
  }

  function restoreRule() {
    const undo = changeDay(group.id, date, () => undefined);
    onClose();
    notify(
      calCopy.ruleRestored,
      `${dateLabel(date, locale)} · ${group.name}`,
      'success',
      'checkmark-circle-outline',
      {
        label: common.undo,
        run: () => {
          if (undo()) notify(calCopy.restoreUndone);
        },
      },
    );
  }

  function confirmTime() {
    if (!pending) return;
    if (list.some((time) => time.hour === pending.hour && time.minute === pending.minute)) {
      setError(copy.duplicateTime);
      return;
    }
    if (occurrenceEpoch({ ...pending, date }) <= Date.now()) {
      setError(copy.needFutureTime);
      return;
    }
    const time: AlarmTime = { ...pending, label: pending.label.trim() || undefined };
    if (extra) save(time);
    else {
      const updated = [...list, time].sort((a, b) => a.hour * 60 + a.minute - (b.hour * 60 + b.minute));
      setTimes(updated);
      setSavedWorkTimes(updated);
      setRestDay(false);
      setPending(null);
      setError('');
    }
  }

  return (
    <AppDialog
      title={extra ? copy.extraTitle : pending ? copy.selectTitle : `${calCopy.editDay} · ${dateHeading}`}
      cancel
      confirm={extra ? copy.addOnce : pending ? copy.chooseTime : copy.saveDay}
      onConfirm={pending ? confirmTime : () => save(null)}
      onClose={() => {
        if (pending && !extra) {
          setPending(null);
          setError('');
        } else onClose();
      }}
    >
      {pending ? (
        <TimeGridPicker
          value={pending}
          onChange={(value) => {
            setPending({ ...pending, ...value });
            setError('');
          }}
        />
      ) : (
        <>
          <View style={[styles.segs, { backgroundColor: t.fill }]}>
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ selected: !restDay }}
              onPress={() => toggleRest(false)}
              style={[
                styles.seg,
                !restDay && { backgroundColor: t.surface, boxShadow: t.cardShadow },
              ]}
            >
              <Text style={[styles.segText, { color: !restDay ? t.text : t.text2 }]}>
                {calCopy.workToday}
              </Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ selected: restDay }}
              onPress={() => toggleRest(true)}
              style={[
                styles.seg,
                restDay && { backgroundColor: t.surface, boxShadow: t.cardShadow },
              ]}
            >
              <Text style={[styles.segText, { color: restDay ? t.text : t.text2 }]}>
                {calCopy.restToday}
              </Text>
            </Pressable>
          </View>

          {!restDay ? (
            <AlarmTimeRows
              times={times}
              tag={planned.shiftName?.slice(0, 1)}
              onAdd={() => setPending(suggestTime(date))}
              onEdit={(time) => setPending({ ...time, label: time.label ?? '' })}
              onRemove={(id) => {
                const next = times.filter((item) => item.id !== id);
                setTimes(next);
                if (next.length === 0) setRestDay(true);
              }}
            />
          ) : (
            <DialogCopy>{copy.restDetail}</DialogCopy>
          )}

          <DialogCopy>{calCopy.dayEditNote(dateLabel(date, locale))}</DialogCopy>

          {group.overrides?.[date] ? (
            <PanelButton label={calCopy.restoreRule} variant="text" compact onPress={restoreRule} />
          ) : null}
        </>
      )}
      {error ? (
        <Text accessibilityLiveRegion="polite" style={{ color: t.panel.danger, fontSize: 13, fontWeight: '600' }}>
          {error}
        </Text>
      ) : null}
    </AppDialog>
  );
}

const styles = StyleSheet.create({
  segs: {
    flexDirection: 'row',
    padding: 3,
    borderRadius: 14,
  },
  seg: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 9,
    borderRadius: 11,
  },
  segText: {
    fontSize: 13.5,
    fontWeight: '700',
  },
});
