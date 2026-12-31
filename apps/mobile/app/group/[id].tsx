import { useMemo, useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import {
  addDays,
  diffDays,
  expandGroup,
  isoWeekday,
  isRuleDay,
  localDateISO,
  mod,
  nextUpcomingOccurrences,
  occurrenceEpoch,
  type AlarmGroup,
  type AlarmTime,
  type Occurrence,
  type RepeatRule,
  type Weekday,
} from '@core';
import { useAdaptiveLayout } from '@/components/AdaptiveLayout';
import { AlarmTimeRows } from '@/components/AlarmTimeRows';
import { AppDialog, DialogCopy, DialogSummary } from '@/components/AppDialog';
import { CycleRing } from '@/components/ArcRing';
import { useFeedback } from '@/components/Feedback';
import { DateDialog, daysInMonth, firstOfMonth, MonthGrid, type DayBadge } from '@/components/MonthGrid';
import { CircleIconButton, PanelButton, PanelList, PanelRow } from '@/components/Panel';
import { buildRhythmDays, RhythmPlot } from '@/components/RhythmPlot';
import { SafeAreaScrollView } from '@/components/SafeAreaScrollView';
import { TimeWheel, type DraftTime } from '@/components/TimeWheel';
import { useLocale, usesChineseHolidaysByDefault } from '@/i18n';
import { planningMessages } from '@/i18n/planning';
import { clockLabel, useClock } from '@/lib/clock';
import { dateLabel, ruleDesc, weekdayNames } from '@/lib/labels';
import { cycleRule, makeId, templateGroup } from '@/lib/templates';
import { syncAll, useScheduleState } from '@/scheduler/sync';
import { getHolidayCalendar } from '@/services/holidays';
import { requestAlarmPermissions } from '@/services/permissions';
import { useGroups } from '@/stores/groups';
import { useTheme } from '@/theme';

const RULES = [
  'weekly',
  'everyNWeeks',
  'everyNDays',
  'cycle',
  'customDates',
] as const satisfies readonly RepeatRule['kind'][];

const SHORT_RULE_LABELS: Record<'zh-CN' | 'en', Record<RepeatRule['kind'], string>> = {
  'zh-CN': {
    weekly: '每周',
    everyNWeeks: '大小周',
    everyNDays: '隔天',
    cycle: '轮班',
    customDates: '手动',
  },
  en: {
    weekly: 'Weekly',
    everyNWeeks: 'Alt wk',
    everyNDays: 'Days',
    cycle: 'Cycle',
    customDates: 'Manual',
  },
};

const WIDE_RULE_LABELS_EN: Record<RepeatRule['kind'], string> = {
  weekly: 'Weekly',
  everyNWeeks: 'Alternating',
  everyNDays: 'Interval',
  cycle: 'Rotation',
  customDates: 'Manual',
};

const PRESETS: ReadonlyArray<{
  hour: number;
  minute: number;
  label?: keyof typeof planningMessages.en.editor.presets;
}> = [
  { hour: 6, minute: 40, label: 'first' },
  { hour: 6, minute: 50, label: 'second' },
  { hour: 7, minute: 0, label: 'last' },
  { hour: 7, minute: 30 },
  { hour: 8, minute: 0 },
  { hour: 12, minute: 55, label: 'nap' },
];

type Editing = DraftTime & { id: string; shiftId?: string; creating?: boolean };
const newTime = (shiftId?: string): Editing => ({
  id: makeId('t'),
  hour: 7,
  minute: 0,
  label: '',
  shiftId,
  creating: true,
});

export default function GroupEditScreen() {
  const router = useRouter();
  const t = useTheme();
  const layout = useAdaptiveLayout();
  const wide = layout.isWideEditor;
  const locale = useLocale();
  const { common, editor, calendar: calCopy, badges } = planningMessages[locale];
  const weekdays = weekdayNames(locale);
  const notify = useFeedback();
  const { id, template, timeId } = useLocalSearchParams<{
    id: string;
    template?: string;
    timeId?: string;
  }>();
  const isNew = id === 'new';
  const existing = useGroups((s) => s.groups.find((group) => group.id === id));
  const [draft, setDraft] = useState(() => existing ?? templateGroup(template, locale));
  const original = useRef(draft);
  const [error, setError] = useState('');
  const [dialog, setDialog] = useState<
    'enable' | 'discard' | 'delete' | 'anchor' | 'dates' | 'changes' | null
  >(null);
  const [pending, setPending] = useState<Editing | null>(() => {
    const shift =
      existing?.rule.kind === 'cycle'
        ? existing.rule.shifts.find((item) => item.times.some((time) => time.id === timeId))
        : undefined;
    const time = (shift?.times ?? existing?.times)?.find((item) => item.id === timeId);
    return time ? { ...time, label: time.label ?? '', shiftId: shift?.id } : null;
  });
  const [timeError, setTimeError] = useState('');
  const [selectedShift, setSelectedShift] = useState<string>();
  const [cycleDay, setCycleDay] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const saving = useRef(false);

  const calendar = getHolidayCalendar();
  const now = useClock();
  const today = localDateISO(new Date(now));
  const [previewMonth, setPreviewMonth] = useState(() => firstOfMonth(today));
  const [previewSelected, setPreviewSelected] = useState<string | null>(null);

  const rule = draft.rule;
  const cycle = rule.kind === 'cycle' ? rule : undefined;
  const shift = cycle?.shifts.find((item) => item.id === selectedShift) ?? cycle?.shifts[0];
  const times = shift?.times ?? draft.times;
  const previewGroup = useMemo(() => ({ ...draft, enabled: true }), [draft]);
  const preview = useMemo(
    () => expandGroup(previewGroup, calendar, today, 14),
    [previewGroup, calendar, today],
  );
  const first = useMemo(
    () => nextUpcomingOccurrences([previewGroup], calendar, new Date(now))[0],
    [previewGroup, calendar, now],
  );
  const showHolidays =
    usesChineseHolidaysByDefault() ||
    (draft.holidayMode !== 'raw' && rule.kind !== 'customDates');

  const rhythmDays = useMemo(
    () =>
      buildRhythmDays({
        groups: [previewGroup],
        calendar,
        start: today,
        daysCount: 14,
        showHolidays,
        locale,
      }),
    [previewGroup, calendar, today, showHolidays, locale],
  );

  // Live monthly preview data for iPad editor
  const previewMonthTotal = daysInMonth(previewMonth);
  const previewMonthItems = useMemo(
    () => expandGroup(previewGroup, calendar, previewMonth, previewMonthTotal),
    [previewGroup, calendar, previewMonth, previewMonthTotal],
  );
  const previewMonthByDate = useMemo(() => {
    const map = new Map<string, Occurrence[]>();
    for (const item of previewMonthItems) {
      const list = map.get(item.date) ?? [];
      list.push(item);
      map.set(item.date, list);
    }
    return map;
  }, [previewMonthItems]);

  const activePreviewDate = previewSelected ?? first?.date ?? today;
  const activePreviewItems = useMemo(
    () =>
      previewMonthByDate.get(activePreviewDate) ??
      expandGroup(previewGroup, calendar, activePreviewDate, 1),
    [previewMonthByDate, activePreviewDate, previewGroup, calendar],
  );

  const [pmYear, pmMonth] = previewMonth.split('-').map(Number);
  const previewMonthTitle =
    locale === 'zh-CN'
      ? `${pmMonth}月`
      : new Intl.DateTimeFormat('en-US', { month: 'short', timeZone: 'UTC' }).format(
          new Date(Date.UTC(pmYear!, pmMonth! - 1, 1)),
        );

  const todayCycleIndex =
    cycle && cycle.days.length > 0 ? mod(diffDays(today, cycle.anchor), cycle.days.length) : 0;

  // 5-day upcoming list for review/enable confirmation sheets
  const reviewStart = first?.date ?? today;
  const reviewOccurrences = useMemo(
    () => expandGroup(previewGroup, calendar, reviewStart, 5).filter((item) => occurrenceEpoch(item) > now),
    [previewGroup, calendar, reviewStart, now],
  );
  const reviewDays = useMemo(
    () =>
      Array.from({ length: 5 }, (_, index) => {
        const date = addDays(reviewStart, index);
        const dayItems = reviewOccurrences.filter((item) => item.date === date);
        const dateText = `${dateLabel(date, locale)} ${common.weekday(weekdays[isoWeekday(date) - 1]!)}`;
        const shiftText =
          dayItems[0]?.shiftName ??
          (dayItems.length ? draft.name.trim() || editor.alarmTimes : editor.rest);
        const timesText = dayItems.length
          ? dayItems.map((item) => clockLabel(item, locale)).join(' · ')
          : '—';
        return { date, dateText, shiftText, timesText, hasAlarm: dayItems.length > 0 };
      }),
    [reviewStart, reviewOccurrences, locale, common, weekdays, draft.name, editor.alarmTimes, editor.rest],
  );

  const changedRule =
    JSON.stringify(rule) !== JSON.stringify(original.current.rule) ||
    draft.holidayMode !== original.current.holidayMode;
  const previousTimes = original.current.times;
  const changedFixedTimes = !cycle && (
    draft.times.length !== previousTimes.length ||
    draft.times.some((time) => !previousTimes.some(
      (previous) => time.id === previous.id && time.hour === previous.hour && time.minute === previous.minute,
    ))
  );
  const changedSchedule = changedRule || changedFixedTimes;
  const needsReview = isNew || changedSchedule;
  const editedDates = useMemo(() => {
    if (!changedSchedule) return [];
    const before = expandGroup({ ...original.current, enabled: true }, calendar, today, 14);
    const futureTimesOn = (items: Occurrence[], date: string) =>
      items
        .filter((item) => item.date === date && occurrenceEpoch(item) > now)
        .map((item) => item.hour * 60 + item.minute)
        .join(',');
    return Array.from({ length: 14 }, (_, index) => addDays(today, index)).filter(
      (date) => futureTimesOn(before, date) !== futureTimesOn(preview, date),
    );
  }, [changedSchedule, calendar, today, preview, now]);

  const dirty = JSON.stringify(draft) !== JSON.stringify(original.current);
  const patch = (next: Partial<AlarmGroup>) => {
    setError('');
    setDraft((value) => ({ ...value, ...next }));
  };
  const setRule = (next: RepeatRule) => patch({ rule: next });

  function choose(kind: RepeatRule['kind']) {
    if (kind === rule.kind) return;
    setSelectedShift(undefined);
    switch (kind) {
      case 'weekly':
        setRule({ kind, weekdays: [1, 2, 3, 4, 5] });
        break;
      case 'everyNWeeks':
        setRule(templateGroup('alternating', locale).rule);
        break;
      case 'everyNDays':
        setRule({ kind, n: 2, anchor: today });
        break;
      case 'cycle':
        patch({ rule: cycleRule('two', today, draft.times, locale), holidayMode: 'raw' });
        break;
      case 'customDates':
        setRule({ kind, dates: [] });
        break;
    }
  }

  function updateTimes(next: AlarmTime[], shiftId = shift?.id) {
    if (cycle && shiftId) {
      setRule({
        ...cycle,
        shifts: cycle.shifts.map((item) => (item.id === shiftId ? { ...item, times: next } : item)),
      });
    } else {
      patch({ times: next });
    }
  }

  const pendingTimes = cycle?.shifts.find((item) => item.id === pending?.shiftId)?.times ?? draft.times;

  function closeTimeEditor() {
    setPending(null);
    setTimeError('');
  }

  function removeTime() {
    if (!pending || pending.creating) return;
    const remaining = pendingTimes.filter((time) => time.id !== pending.id);
    if (!remaining.length) {
      setTimeError(editor.keepAlarm);
      return;
    }
    updateTimes(remaining, pending.shiftId);
    closeTimeEditor();
  }

  function confirmTime() {
    if (!pending) return;
    const list = pendingTimes.filter((time) => time.id !== pending.id);
    if (list.some((time) => time.hour === pending.hour && time.minute === pending.minute)) {
      setTimeError(editor.duplicateTime);
      return;
    }
    const { id: editingId, hour, minute, label } = pending;
    updateTimes(
      [...list, { id: editingId, hour, minute, label: label.trim() || undefined }].sort(
        (a, b) => a.hour * 60 + a.minute - (b.hour * 60 + b.minute),
      ),
      pending.shiftId,
    );
    closeTimeEditor();
  }

  function validate() {
    if (!draft.name.trim()) return editor.needName;
    if (!draft.times.length && !cycle) return editor.needAlarm;
    if ((rule.kind === 'weekly' || rule.kind === 'everyNWeeks') && !rule.weekdays.length) {
      return editor.needWeekdays;
    }
    if (isNew && rule.kind === 'customDates' && !rule.dates.length) return editor.needDates;
    if (
      cycle &&
      (!cycle.days.some(Boolean) ||
        cycle.shifts.some(
          (item) => cycle.days.includes(item.id) && (!item.name.trim() || !item.times.length),
        ))
    ) {
      return editor.needShifts;
    }
    return '';
  }

  async function save(confirmed = false) {
    if (saving.current) return;
    if (!isNew && !dirty) {
      router.back();
      return;
    }
    const problem = validate();
    if (problem) {
      setError(problem);
      return;
    }
    if (!confirmed && needsReview) {
      setDialog(isNew ? 'enable' : 'changes');
      return;
    }
    saving.current = true;
    setBusy(true);
    try {
      if (isNew) await requestAlarmPermissions();
      useGroups.getState().upsert({ ...draft, name: draft.name.trim() });
      setDialog(null);
      router.back();
      try {
        await syncAll();
        const next = useScheduleState.getState();
        const firstEntry = Object.entries(next.entries)
          .filter(([key]) => key.startsWith(draft.id + ':'))
          .some(([, item]) => item.delivery === 'system' || item.delivery === 'notification');
        notify(editor.saved, draft.enabled ? (firstEntry ? editor.synced : editor.checkStatus) : editor.pausedSaveHint);
      } catch {
        notify(editor.saved, editor.savedSyncFailed, 'warning', 'alert-circle-outline');
      }
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : editor.saveFailed);
      setDialog(null);
    } finally {
      saving.current = false;
      setBusy(false);
    }
  }

  function deleteGroup() {
    useGroups.getState().remove(draft.id);
    setDialog(null);
    router.back();
    void syncAll().then(
      () => notify(editor.deleted, draft.name),
      () => notify(editor.deleted, editor.savedSyncFailed, 'warning'),
    );
  }

  const previewBadge = (date: string): DayBadge => {
    const flag = showHolidays ? calendar.statusOf(date) : undefined;
    const dayItems = previewMonthByDate.get(date) ?? [];
    const count = dayItems.length;
    const firstItem = dayItems[0];
    const corner = flag === true ? badges.holiday : undefined;

    if (count > 0 && firstItem) {
      const timeStr = clockLabel(firstItem, locale);
      const shiftChar = firstItem.shiftName?.trim().slice(0, 1);
      let compactText = shiftChar ?? timeStr;
      if (
        !shiftChar &&
        rule.kind === 'everyNWeeks' &&
        rule.n === 2 &&
        isoWeekday(date) === 6 &&
        isoWeekday(rule.anchor) === 6 &&
        rule.weekdays.includes(6) &&
        flag === undefined
      ) {
        compactText = isRuleDay(rule, date) ? badges.longWeek : badges.shortWeek;
      } else if (flag === false && !shiftChar) {
        compactText = badges.makeup;
      }
      return {
        text: compactText,
        timeText: timeStr,
        shiftTag: shiftChar ?? (flag === false ? badges.makeup : undefined),
        corner,
        work: true,
        tone: flag === false ? 'success' : 'accent',
        accessibilityLabel: common.dateContext([
          flag === false ? badges.makeupLabel : undefined,
          common.alarmCount(count),
          timeStr,
        ]),
      };
    }

    return {
      text: '',
      timeText: flag === true ? calCopy.holidayWord : calCopy.rest,
      corner,
      work: false,
      tone: flag === true ? 'warning' : 'muted',
      accessibilityLabel: flag === true ? badges.holidayLabel : badges.restLabel,
    };
  };

  if (!isNew && !existing) {
    return (
      <SafeAreaScrollView contentMaxWidth={540} centered contentContainerStyle={styles.goneScreen}>
        <View style={[styles.card, { backgroundColor: t.surface, boxShadow: t.cardShadow }]}>
          <Text style={[styles.goneText, { color: t.text }]}>{editor.scheduleGone}</Text>
          <PanelButton label={editor.back} variant="primary" onPress={() => router.back()} />
        </View>
      </SafeAreaScrollView>
    );
  }

  const navTitle = wide
    ? isNew
      ? common.newSchedule
      : draft.name.trim()
        ? `${editor.editSchedule} · ${draft.name.trim()}`
        : editor.editSchedule
    : isNew
      ? common.newSchedule
      : editor.editSchedule;

  const phoneNavActionLabel =
    needsReview ? (locale === 'zh-CN' ? '核对' : editor.review) : editor.save;

  const anchorDateDisplay = (anchor: string) =>
    `${dateLabel(anchor, locale)} ${common.weekday(weekdays[isoWeekday(anchor) - 1]!)}`;

  const errorBanner = error ? (
    <View
      accessibilityLiveRegion="polite"
      style={[styles.errorBanner, { backgroundColor: t.panel.dangerSoft }]}
    >
      <Ionicons name="alert-circle-outline" size={16} color={t.panel.danger} />
      <Text style={[styles.errorText, { color: t.panel.danger }]}>{error}</Text>
    </View>
  ) : null;

  const deleteButton = !isNew ? (
    <PanelButton
      label={editor.deleteSchedule}
      variant="danger"
      icon="trash-outline"
      onPress={() => setDialog('delete')}
    />
  ) : null;

  const ruleSegmentLabel = (kind: RepeatRule['kind']) => {
    if (wide) {
      return locale === 'zh-CN' ? editor.rules[kind] : WIDE_RULE_LABELS_EN[kind];
    }
    return SHORT_RULE_LABELS[locale][kind];
  };

  const formSections = (
    <View style={styles.formStack}>
      {/* Name field card */}
      <View style={[styles.fieldCard, { backgroundColor: t.surface, boxShadow: t.cardShadow }]}>
        <TextInput
          accessibilityLabel={editor.scheduleName}
          value={draft.name}
          maxLength={36}
          onChangeText={(name) => patch({ name })}
          placeholder={editor.scheduleName}
          placeholderTextColor={t.text3}
          style={[styles.fieldInput, { color: t.text }]}
        />
        <Text style={[styles.fieldTag, { color: t.text2 }]}>
          {locale === 'zh-CN' ? '名称' : 'Name'}
        </Text>
      </View>

      {/* Repeat rule segmented control */}
      <View style={[styles.segs, { backgroundColor: t.fill }]}>
        {RULES.map((kind) => {
          const selected = kind === rule.kind;
          return (
            <Pressable
              key={kind}
              accessibilityRole="button"
              accessibilityLabel={editor.rules[kind]}
              accessibilityState={{ selected }}
              onPress={() => choose(kind)}
              style={({ pressed }) => [
                styles.segItem,
                selected && { backgroundColor: t.surface, boxShadow: t.cardShadow },
                pressed && !selected && { opacity: 0.7 },
              ]}
            >
              <Text
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.8}
                style={[styles.segText, { color: selected ? t.text : t.text2 }]}
              >
                {ruleSegmentLabel(kind)}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {/* Rule details: Cycle */}
      {cycle ? (
        <View style={styles.ruleStack}>
          {!wide ? (
            <View style={[styles.cycCard, { backgroundColor: t.surface, boxShadow: t.cardShadow }]}>
              <CycleRing
                days={cycle.days.map(Boolean)}
                currentIndex={todayCycleIndex}
                size={92}
                strokeWidth={10}
                centerLabel={editor.cycleDays(cycle.days.length)}
              />
              <View style={styles.cycCopy}>
                <Text style={[styles.cycTitle, { color: t.text }]}>
                  {editor.cycleTitle(cycle.days.length)}
                </Text>
                <Text style={[styles.cycSub, { color: t.text2 }]}>
                  {editor.cycleTodayPos(todayCycleIndex + 1)}
                </Text>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={editor.chooseStart}
                  onPress={() => setDialog('anchor')}
                  style={({ pressed }) => [styles.anchorLink, pressed && { opacity: 0.7 }]}
                >
                  <Text style={[styles.anchorLinkText, { color: t.deep }]}>
                    {editor.cycleDayOne(anchorDateDisplay(cycle.anchor))}
                  </Text>
                  <Ionicons name="chevron-forward" size={13} color={t.deep} />
                </Pressable>
              </View>
            </View>
          ) : null}

          {/* 6-column cycle day slots */}
          <View style={styles.slotsGrid}>
            {cycle.days.map((item, index) => {
              const matchedShift = cycle.shifts.find((entry) => entry.id === item);
              const isWork = Boolean(item);
              const isTodaySlot = index === todayCycleIndex;
              const shortChar = isWork
                ? matchedShift?.name.trim().slice(0, 1) || (locale === 'zh-CN' ? '班' : 'W')
                : badges.rest;

              return (
                <View key={index} style={styles.slotCol}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={editor.cycleDay(
                      index + 1,
                      matchedShift?.name || editor.rest,
                    )}
                    onPress={() => setCycleDay(index)}
                    style={({ pressed }) => [
                      styles.slotTile,
                      isWork
                        ? { backgroundColor: t.accentSoft }
                        : {
                            backgroundColor: 'transparent',
                            borderWidth: 1.5,
                            borderColor: t.line,
                          },
                      pressed && { opacity: 0.72 },
                    ]}
                  >
                    <Text
                      numberOfLines={1}
                      style={[
                        styles.slotDayIdx,
                        { color: isWork ? t.deep : t.text3 },
                      ]}
                    >
                      {editor.dayShort(index + 1)}
                    </Text>
                    <Text
                      numberOfLines={1}
                      adjustsFontSizeToFit
                      minimumFontScale={0.7}
                      style={[
                        styles.slotVal,
                        { color: isWork ? t.deep : t.text3 },
                      ]}
                    >
                      {shortChar}
                    </Text>
                  </Pressable>
                  <View style={styles.slotDotHolder}>
                    {isTodaySlot ? (
                      <View style={[styles.slotTodayDot, { backgroundColor: t.primary }]} />
                    ) : null}
                  </View>
                </View>
              );
            })}
          </View>

          {/* Quick cycle chips */}
          <View style={styles.chipsRow}>
            {cycle.days.length < 42 ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={editor.addDay}
                onPress={() => setRule({ ...cycle, days: [...cycle.days, null] })}
                style={({ pressed }) => [
                  styles.chip,
                  { backgroundColor: t.fill },
                  pressed && { opacity: 0.72 },
                ]}
              >
                <Ionicons name="add" size={14} color={t.deep} />
                <Text style={[styles.chipText, { color: t.deep }]}>{editor.addDay}</Text>
              </Pressable>
            ) : null}
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                setSelectedShift(undefined);
                setRule(cycleRule('two', cycle.anchor, draft.times, locale));
              }}
              style={({ pressed }) => [
                styles.chip,
                { backgroundColor: t.fill },
                pressed && { opacity: 0.72 },
              ]}
            >
              <Text style={[styles.chipText, { color: t.deep }]}>{editor.twoOnTwoOff}</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                setSelectedShift(undefined);
                setRule(cycleRule('shifts', cycle.anchor, draft.times, locale));
              }}
              style={({ pressed }) => [
                styles.chip,
                { backgroundColor: t.fill },
                pressed && { opacity: 0.72 },
              ]}
            >
              <Text style={[styles.chipText, { color: t.deep }]}>{editor.earlyLateOff}</Text>
            </Pressable>
          </View>
        </View>
      ) : null}

      {/* Rule details: Weekly / Alternating */}
      {rule.kind === 'weekly' || rule.kind === 'everyNWeeks' ? (
        <View style={[styles.card, { backgroundColor: t.surface, boxShadow: t.cardShadow }]}>
          <View style={styles.cardHeader}>
            <Text style={[styles.cardTitle, { color: t.text }]}>
              {locale === 'zh-CN' ? '哪几天响' : 'Ring days'}
            </Text>
            {rule.kind === 'everyNWeeks' ? (
              <View style={styles.stepper}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="-"
                  disabled={rule.n <= 2}
                  onPress={() => setRule({ ...rule, n: rule.n - 1 })}
                  style={({ pressed }) => [
                    styles.stepBtn,
                    { backgroundColor: t.fill, opacity: rule.n <= 2 ? 0.35 : pressed ? 0.7 : 1 },
                  ]}
                >
                  <Ionicons name="remove" size={15} color={t.deep} />
                </Pressable>
                <Text style={[styles.stepLabel, { color: t.text }]}>
                  {editor.everyNWeeks(rule.n)}
                </Text>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="+"
                  disabled={rule.n >= 30}
                  onPress={() => setRule({ ...rule, n: rule.n + 1 })}
                  style={({ pressed }) => [
                    styles.stepBtn,
                    { backgroundColor: t.fill, opacity: rule.n >= 30 ? 0.35 : pressed ? 0.7 : 1 },
                  ]}
                >
                  <Ionicons name="add" size={15} color={t.deep} />
                </Pressable>
              </View>
            ) : null}
          </View>

          <View style={styles.weekPickRow}>
            {weekdays.map((label, index) => {
              const day = (index + 1) as Weekday;
              const enabled = rule.weekdays.includes(day);
              const isAltAnchor = rule.kind === 'everyNWeeks' && isoWeekday(rule.anchor) === day;
              return (
                <View key={day} style={styles.weekPickCol}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={common.weekday(label)}
                    accessibilityState={{ selected: enabled }}
                    onPress={() =>
                      setRule({
                        ...rule,
                        weekdays: enabled
                          ? rule.weekdays.filter((item) => item !== day)
                          : [...rule.weekdays, day].sort(),
                      })
                    }
                    style={({ pressed }) => [
                      styles.weekDot,
                      enabled
                        ? { backgroundColor: t.accentSoft }
                        : {
                            backgroundColor: 'transparent',
                            borderWidth: 1.5,
                            borderColor: t.line,
                          },
                      pressed && { opacity: 0.72 },
                    ]}
                  >
                    <Text
                      numberOfLines={1}
                      adjustsFontSizeToFit
                      minimumFontScale={0.75}
                      style={[
                        styles.weekDotText,
                        locale === 'en' && styles.weekDotTextEn,
                        { color: enabled ? t.deep : t.text3 },
                      ]}
                    >
                      {label}
                    </Text>
                  </Pressable>
                  {rule.kind === 'everyNWeeks' ? (
                    <View style={styles.altBadgeSlot}>
                      {isAltAnchor ? (
                        <Text
                          numberOfLines={1}
                          style={[
                            styles.altBadgeText,
                            { color: enabled ? t.primary : t.text3 },
                          ]}
                        >
                          {editor.altBadge}
                        </Text>
                      ) : null}
                    </View>
                  ) : null}
                </View>
              );
            })}
          </View>

          {rule.kind === 'everyNWeeks' ? (
            <View style={styles.ruleFooter}>
              <Text style={[styles.ruleNote, { color: t.text2 }]}>
                {editor.alternatingDetail(weekdays[isoWeekday(rule.anchor) - 1]!, rule.n)}
              </Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={editor.chooseStart}
                onPress={() => setDialog('anchor')}
                style={({ pressed }) => [styles.anchorLink, pressed && { opacity: 0.7 }]}
              >
                <Text style={[styles.anchorLinkText, { color: t.deep }]}>
                  {editor.alternatingAnchor(anchorDateDisplay(rule.anchor))}
                </Text>
                <Ionicons name="chevron-forward" size={13} color={t.deep} />
              </Pressable>
            </View>
          ) : null}
        </View>
      ) : null}

      {/* Rule details: Every N Days */}
      {rule.kind === 'everyNDays' ? (
        <View style={[styles.card, { backgroundColor: t.surface, boxShadow: t.cardShadow }]}>
          <View style={styles.cardHeader}>
            <Text style={[styles.cardTitle, { color: t.text }]}>{editor.rules.everyNDays}</Text>
            <View style={styles.stepper}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="-"
                disabled={rule.n <= 2}
                onPress={() => setRule({ ...rule, n: rule.n - 1 })}
                style={({ pressed }) => [
                  styles.stepBtn,
                  { backgroundColor: t.fill, opacity: rule.n <= 2 ? 0.35 : pressed ? 0.7 : 1 },
                ]}
              >
                <Ionicons name="remove" size={15} color={t.deep} />
              </Pressable>
              <Text style={[styles.stepLabel, { color: t.text }]}>
                {editor.everyNDays(rule.n)}
              </Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="+"
                disabled={rule.n >= 30}
                onPress={() => setRule({ ...rule, n: rule.n + 1 })}
                style={({ pressed }) => [
                  styles.stepBtn,
                  { backgroundColor: t.fill, opacity: rule.n >= 30 ? 0.35 : pressed ? 0.7 : 1 },
                ]}
              >
                <Ionicons name="add" size={15} color={t.deep} />
              </Pressable>
            </View>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={editor.chooseStart}
            onPress={() => setDialog('anchor')}
            style={({ pressed }) => [styles.anchorLink, pressed && { opacity: 0.7 }]}
          >
            <Text style={[styles.anchorLinkText, { color: t.deep }]}>
              {editor.cycleAnchor(anchorDateDisplay(rule.anchor))}
            </Text>
            <Ionicons name="chevron-forward" size={13} color={t.deep} />
          </Pressable>
        </View>
      ) : null}

      {/* Rule details: Manual dates */}
      {rule.kind === 'customDates' ? (
        <PanelList>
          <PanelRow
            icon="calendar-outline"
            title={editor.chooseDates(rule.dates.length)}
            detail={
              rule.dates.length
                ? common.dateList(
                    rule.dates.slice(0, 4).map((d) => dateLabel(d, locale)),
                    rule.dates.length > 4,
                  )
                : calCopy.selectHint
            }
            onPress={() => setDialog('dates')}
          />
        </PanelList>
      ) : null}

      {/* Shifts & Alarm Times */}
      <View style={styles.sectionBlock}>
        <Text accessibilityRole="header" style={[styles.secTitle, { color: t.text2 }]}>
          {shift ? editor.shiftAndAlarmTimes : editor.alarmTimes}
        </Text>

        {cycle && shift ? (
          <>
            <View style={styles.chipsRow}>
              {cycle.shifts.map((item) => {
                const active = item.id === shift.id;
                return (
                  <Pressable
                    key={item.id}
                    accessibilityRole="button"
                    accessibilityState={{ selected: active }}
                    onPress={() => setSelectedShift(item.id)}
                    style={({ pressed }) => [
                      styles.chip,
                      { backgroundColor: active ? t.primary : t.fill },
                      pressed && { opacity: 0.76 },
                    ]}
                  >
                    <Text
                      style={[
                        styles.chipText,
                        { color: active ? '#FFFFFF' : t.deep },
                      ]}
                    >
                      {item.name || editor.unnamedShift}
                    </Text>
                  </Pressable>
                );
              })}
              {cycle.shifts.length < 12 ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={editor.addShift}
                  onPress={() => {
                    const nextShiftId = makeId('s');
                    setRule({
                      ...cycle,
                      shifts: [
                        ...cycle.shifts,
                        {
                          id: nextShiftId,
                          name: editor.shiftNumber(cycle.shifts.length + 1),
                          times: [{ id: makeId('t'), hour: 7, minute: 0 }],
                        },
                      ],
                    });
                    setSelectedShift(nextShiftId);
                  }}
                  style={({ pressed }) => [
                    styles.chip,
                    { backgroundColor: t.fill },
                    pressed && { opacity: 0.72 },
                  ]}
                >
                  <Ionicons name="add" size={14} color={t.deep} />
                  <Text style={[styles.chipText, { color: t.deep }]}>{editor.addShift}</Text>
                </Pressable>
              ) : null}
            </View>

            <View style={[styles.fieldCard, { backgroundColor: t.surface, boxShadow: t.cardShadow }]}>
              <TextInput
                accessibilityLabel={editor.shiftName}
                value={shift.name}
                maxLength={24}
                onChangeText={(name) => {
                  setRule({
                    ...cycle,
                    shifts: cycle.shifts.map((item) =>
                      item.id === shift.id ? { ...item, name } : item,
                    ),
                  });
                }}
                placeholder={editor.shiftName}
                placeholderTextColor={t.text3}
                style={[styles.fieldInput, { color: t.text }]}
              />
              <Text style={[styles.fieldTag, { color: t.text2 }]}>{editor.shiftName}</Text>
            </View>
          </>
        ) : null}

        {/* Quick time preset chips */}
        <View style={styles.chipsRow}>
          {PRESETS.map(({ hour, minute, label }) => {
            const used = times.some((time) => time.hour === hour && time.minute === minute);
            const clockText = clockLabel({ hour, minute }, locale);
            return (
              <Pressable
                key={hour * 60 + minute}
                accessibilityRole="button"
                accessibilityState={{ selected: used, disabled: used }}
                disabled={used}
                onPress={() =>
                  updateTimes(
                    [
                      ...times,
                      {
                        hour,
                        minute,
                        label: label ? editor.presets[label] : undefined,
                        id: makeId('t'),
                      },
                    ].sort((a, b) => a.hour * 60 + a.minute - (b.hour * 60 + b.minute)),
                  )
                }
                style={({ pressed }) => [
                  styles.chip,
                  { backgroundColor: used ? t.accentSoft : t.fill, opacity: used ? 0.55 : 1 },
                  pressed && !used && { opacity: 0.72 },
                ]}
              >
                <Text style={[styles.chipText, styles.tabular, { color: t.deep }]}>
                  {clockText}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <AlarmTimeRows
          times={times}
          tag={shift ? shift.name.trim().slice(0, 1) || undefined : undefined}
          onAdd={() => setPending(newTime(shift?.id))}
          onEdit={(time) => setPending({ ...time, label: time.label ?? '', shiftId: shift?.id })}
        />
      </View>

      {/* Holidays grouped toggle */}
      {rule.kind !== 'customDates' ? (
        <PanelList>
          <PanelRow
            icon="flag-outline"
            title={editor.followHolidays}
            detail={cycle ? editor.cycleHolidayDetail : editor.holidayDetail}
            value={
              <Switch
                accessibilityLabel={editor.followHolidays}
                value={draft.holidayMode !== 'raw'}
                onValueChange={(on) => patch({ holidayMode: on ? 'china-smart' : 'raw' })}
                trackColor={{ true: t.primary, false: t.fill }}
                ios_backgroundColor={t.fill}
                thumbColor="#FFFFFF"
              />
            }
          />
        </PanelList>
      ) : null}

      {wide ? deleteButton : null}
    </View>
  );

  const ipadRightColumn = (
    <View style={styles.rightStack}>
      {/* Top summary card */}
      {cycle ? (
        <View style={[styles.ipadCycCard, { backgroundColor: t.surface, boxShadow: t.cardShadow }]}>
          <CycleRing
            days={cycle.days.map(Boolean)}
            currentIndex={todayCycleIndex}
            size={136}
            strokeWidth={13}
            centerLabel={editor.cycleDays(cycle.days.length)}
          />
          <View style={styles.cycCopy}>
            <Text style={[styles.ipadCycTitle, { color: t.text }]}>
              {editor.cycleTitle(cycle.days.length)}
            </Text>
            <Text style={[styles.ipadCycMeta, { color: t.text2 }]}>
              {editor.cycleTodayPos(todayCycleIndex + 1)}
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={editor.chooseStart}
              onPress={() => setDialog('anchor')}
              style={({ pressed }) => [styles.anchorLink, pressed && { opacity: 0.7 }]}
            >
              <Text style={[styles.anchorLinkText, { color: t.deep }]}>
                {editor.cycleDayOne(anchorDateDisplay(cycle.anchor))}
              </Text>
              <Ionicons name="chevron-forward" size={14} color={t.deep} />
            </Pressable>
            <Text style={[styles.ipadFirstAlarm, { color: t.deep }]}>
              {first
                ? editor.firstAlarm(dateLabel(first.date, locale), clockLabel(first, locale))
                : editor.noUpcoming}
            </Text>
          </View>
        </View>
      ) : (
        <View
          style={[styles.ipadMiniSummary, { backgroundColor: t.surface, boxShadow: t.cardShadow }]}
        >
          <View style={styles.ipadMiniCopy}>
            <Text style={[styles.ipadMiniKicker, { color: t.text2 }]}>
              {first
                ? `${editor.firstRingShort} · ${anchorDateDisplay(first.date)}`
                : editor.firstRingShort}
            </Text>
            <Text style={[styles.ipadMiniDesc, { color: t.text }]}>{ruleDesc(draft, locale)}</Text>
            {!first ? (
              <Text style={[styles.ipadCycMeta, { color: t.text2 }]}>{editor.noUpcoming}</Text>
            ) : null}
          </View>
          <Text
            numberOfLines={1}
            adjustsFontSizeToFit
            style={[
              styles.ipadBigClock,
              { color: first ? t.primary : t.text3 },
            ]}
          >
            {first ? clockLabel(first, locale) : '—'}
          </Text>
        </View>
      )}

      {/* Live Calendar Preview card */}
      <View style={[styles.card, { backgroundColor: t.surface, boxShadow: t.cardShadow }]}>
        <View style={styles.cardHeader}>
          <Text accessibilityRole="header" style={[styles.cardTitle, { color: t.text }]}>
            {calCopy.livePreview(previewMonthTitle)}
          </Text>
          <Text style={[styles.liveHint, { color: t.text2 }]}>{calCopy.livePreviewHint}</Text>
        </View>

        <MonthGrid
          month={previewMonth}
          selected={activePreviewDate}
          onMonth={setPreviewMonth}
          onSelect={setPreviewSelected}
          badge={previewBadge}
          variant="compact"
          hideHeader={false}
        />

        <View style={[styles.selectedPreviewStrip, { backgroundColor: t.fill }]}>
          <Text numberOfLines={1} style={[styles.selectedPreviewDate, { color: t.text2 }]}>
            {anchorDateDisplay(activePreviewDate)}
            {activePreviewItems[0]?.shiftName ? ` · ${activePreviewItems[0].shiftName}` : ''}
          </Text>
          <Text
            numberOfLines={1}
            style={[
              styles.selectedPreviewTime,
              { color: activePreviewItems.length ? t.deep : t.text3 },
            ]}
          >
            {activePreviewItems.length
              ? activePreviewItems.map((item) => clockLabel(item, locale)).join(' · ')
              : editor.rest}
          </Text>
        </View>
      </View>
    </View>
  );

  const reviewDialogBody = (isChanges: boolean) => (
    <>
      <DialogSummary
        topLeft={draft.enabled ? editor.firstRingShort : editor.pausedFirstRing}
        topRight={first ? anchorDateDisplay(first.date) : ''}
        value={first ? clockLabel(first, locale) : '—'}
        detail={
          first
            ? [first.shiftName, first.label, draft.name.trim()].filter(Boolean).join(' · ')
            : editor.noFirst
        }
      />
      <PanelList>
        {reviewDays.map((day, index) => (
          <PanelRow
            key={day.date}
            title={day.dateText}
            detail={day.shiftText}
            divider={index !== 0}
            value={
              <Text
                style={[
                  styles.reviewTimes,
                  { color: day.hasAlarm ? t.text : t.text3 },
                ]}
              >
                {day.timesText}
              </Text>
            }
          />
        ))}
      </PanelList>
      {isChanges ? (
        <>
          <DialogCopy>
            {draft.enabled
              ? `${editor.changes(editedDates.length)} ${editor.saveHint}`
              : `${editor.pausedSaveHint} ${editor.pausedChanges(editedDates.length)}`}
          </DialogCopy>
          {editedDates.length ? (
            <DialogCopy>
              {common.dateList(
                editedDates.slice(0, 5).map((date) => dateLabel(date, locale)),
                editedDates.length > 5,
              )}
            </DialogCopy>
          ) : null}
        </>
      ) : (
        <DialogCopy>
          {ruleDesc(draft, locale)} · {editor.saveHint}
        </DialogCopy>
      )}
    </>
  );

  const content = (
    <SafeAreaScrollView
      contentMaxWidth={wide ? 1160 : 540}
      centered
      contentContainerStyle={[styles.screen, wide && styles.screenWide]}
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}
      footer={!wide ? (
        <View style={[styles.phoneFooter, { backgroundColor: t.bg }]}>
          {errorBanner}
          <PanelButton
            label={needsReview ? editor.reviewAndSave : editor.save}
            variant="primary"
            disabled={busy}
            onPress={() => void save()}
          />
        </View>
      ) : undefined}
    >
      {/* Top Navbar */}
      <View style={styles.navbar}>
        <CircleIconButton
          icon="chevron-back"
          accessibilityLabel={editor.back}
          onPress={() => (dirty ? setDialog('discard') : router.back())}
        />
        <Text
          accessibilityRole="header"
          numberOfLines={1}
          style={[styles.navTitle, wide && styles.navTitleWide, { color: t.text }]}
        >
          {navTitle}
        </Text>
        {wide ? (
          <PanelButton
            label={editor.reviewAndSave}
            variant="primary"
            compact
            disabled={busy}
            onPress={() => void save()}
          />
        ) : (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={needsReview ? editor.review : editor.save}
            accessibilityState={{ disabled: busy }}
            disabled={busy}
            onPress={() => void save()}
            style={({ pressed }) => [
              styles.navTextBtn,
              (pressed || busy) && { opacity: busy ? 0.45 : 0.65 },
            ]}
          >
            <Text style={[styles.navTextBtnLabel, { color: t.primary }]}>
              {phoneNavActionLabel}
            </Text>
          </Pressable>
        )}
      </View>

      {wide ? errorBanner : null}

      {wide ? (
        <View style={styles.wideColumns}>
          <View style={styles.wideCol}>{formSections}</View>
          <View style={styles.wideCol}>{ipadRightColumn}</View>
        </View>
      ) : (
        <View style={styles.phoneBody}>
          {formSections}
          <RhythmPlot
            days={rhythmDays}
            today={today}
            nextDate={first?.date}
            title={editor.preview}
            rightText={
              first
                ? editor.firstAlarm(dateLabel(first.date, locale), clockLabel(first, locale))
                : editor.noUpcoming
            }
          />
          {deleteButton}
        </View>
      )}

      {/* Dialogs */}
      {pending ? (
        <AppDialog
          title={pending.creating ? editor.addAlarm : editor.editAlarm}
          cancel={pending.creating}
          secondaryAction={!pending.creating ? {
            label: editor.removeTime,
            variant: 'danger',
            icon: 'trash-outline',
            onPress: removeTime,
          } : undefined}
          confirm={editor.saveTime}
          onConfirm={confirmTime}
          onClose={closeTimeEditor}
        >
          <TimeWheel
            value={pending}
            onChange={(value) => {
              setPending((current) => current && { ...current, ...value });
              setTimeError('');
            }}
          />
          {timeError ? (
            <Text accessibilityLiveRegion="polite" style={{ color: t.panel.danger, fontSize: 13, fontWeight: '600' }}>
              {timeError}
            </Text>
          ) : null}
        </AppDialog>
      ) : null}

      {dialog === 'anchor' && 'anchor' in rule ? (
        <DateDialog
          title={editor.chooseStart}
          date={rule.anchor}
          onSelect={(anchor) => {
            setRule({ ...rule, anchor });
            setDialog(null);
          }}
          onClose={() => setDialog(null)}
        />
      ) : null}

      {dialog === 'dates' && rule.kind === 'customDates' ? (
        <ManualDates
          dates={rule.dates}
          today={today}
          onSave={(dates) => {
            setRule({ kind: 'customDates', dates });
            setDialog(null);
          }}
          onClose={() => setDialog(null)}
        />
      ) : null}

      {cycleDay !== null && cycle ? (
        <AppDialog
          title={editor.pickShift(cycleDay + 1)}
          hideFooter
          onClose={() => setCycleDay(null)}
        >
          <PanelList>
            {[
              ...cycle.shifts.map((item) => ({
                id: item.id as string | null,
                name: item.name || editor.unnamedShift,
              })),
              { id: null, name: editor.rest },
            ].map((item, idx) => (
              <PanelRow
                key={item.id ?? 'rest'}
                icon={item.id ? 'alarm-outline' : 'moon-outline'}
                title={item.name}
                divider={idx !== 0}
                value={cycle.days[cycleDay] === item.id ? editor.current : undefined}
                tone={cycle.days[cycleDay] === item.id ? 'success' : 'accent'}
                onPress={() => {
                  setRule({
                    ...cycle,
                    days: cycle.days.map((day, index) => (index === cycleDay ? item.id : day)),
                  });
                  setCycleDay(null);
                }}
              />
            ))}
          </PanelList>
          {cycle.days.length > 1 ? (
            <PanelButton
              label={editor.removeDay}
              variant="danger"
              icon="trash-outline"
              onPress={() => {
                setRule({
                  ...cycle,
                  days: cycle.days.filter((_, index) => index !== cycleDay),
                });
                setCycleDay(null);
              }}
            />
          ) : null}
        </AppDialog>
      ) : null}

      {dialog === 'enable' ? (
        <AppDialog
          title={editor.confirmFirst}
          confirm={editor.enableSchedule}
          cancel
          cancelLabel={editor.backToEdit}
          busy={busy}
          onConfirm={() => void save(true)}
          onClose={() => setDialog(null)}
        >
          {reviewDialogBody(false)}
        </AppDialog>
      ) : null}

      {dialog === 'changes' ? (
        <AppDialog
          title={editor.reviewChanges}
          confirm={editor.saveChanges}
          cancel
          cancelLabel={editor.backToEdit}
          busy={busy}
          onConfirm={() => void save(true)}
          onClose={() => setDialog(null)}
        >
          {reviewDialogBody(true)}
        </AppDialog>
      ) : null}

      {dialog === 'discard' ? (
        <AppDialog
          title={editor.discardTitle}
          layout="center"
          tone="warning"
          icon="alert-circle-outline"
          cancel
          confirm={common.discard}
          onConfirm={() => {
            setDialog(null);
            router.back();
          }}
          onClose={() => setDialog(null)}
        >
          <DialogCopy centered>{editor.discardDetail}</DialogCopy>
        </AppDialog>
      ) : null}

      {dialog === 'delete' ? (
        <AppDialog
          title={editor.deleteTitle(draft.name)}
          layout="center"
          cancel
          tone="danger"
          icon="trash-outline"
          confirm={editor.deleteSchedule}
          onConfirm={deleteGroup}
          onClose={() => setDialog(null)}
        >
          <DialogCopy centered>{editor.deleteDetail}</DialogCopy>
        </AppDialog>
      ) : null}
    </SafeAreaScrollView>
  );
  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      enabled={!wide && Platform.OS === 'ios'}
      style={styles.fill}
    >
      {content}
    </KeyboardAvoidingView>
  );
}

function ManualDates({
  dates,
  today,
  onSave,
  onClose,
}: {
  dates: string[];
  today: string;
  onSave: (value: string[]) => void;
  onClose: () => void;
}) {
  const { editor, calendar } = planningMessages[useLocale()];
  const [selection, setSelection] = useState(() => new Set(dates));
  const [selected, setSelected] = useState(dates.find((date) => date >= today) ?? today);
  const [month, setMonth] = useState(firstOfMonth(selected));
  return (
    <AppDialog
      title={editor.manualTitle}
      cancel
      confirm={editor.useDates(selection.size)}
      onClose={onClose}
      onConfirm={() => onSave([...selection].sort())}
    >
      <DialogCopy>{calendar.selectHint}</DialogCopy>
      <MonthGrid
        month={month}
        selected={selected}
        isMarked={(date) => selection.has(date)}
        onMonth={setMonth}
        onSelect={(date) => {
          const next = new Set(selection);
          if (next.has(date)) next.delete(date);
          else next.add(date);
          setSelection(next);
          setSelected(date);
        }}
      />
    </AppDialog>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  screen: {
    paddingHorizontal: 18,
    paddingTop: 8,
    paddingBottom: 12,
    gap: 14,
  },
  screenWide: {
    paddingHorizontal: 26,
    paddingTop: 12,
    paddingBottom: 36,
    gap: 18,
  },
  goneScreen: {
    padding: 20,
    paddingTop: 48,
  },
  goneText: {
    fontSize: 16,
    fontWeight: '700',
    textAlign: 'center',
    marginBottom: 4,
  },
  navbar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  navTitle: {
    flex: 1,
    fontSize: 17,
    fontWeight: '800',
    textAlign: 'center',
  },
  navTitleWide: {
    fontSize: 18,
  },
  navTextBtn: {
    minWidth: 42,
    minHeight: 42,
    alignItems: 'flex-end',
    justifyContent: 'center',
    paddingLeft: 6,
  },
  navTextBtnLabel: {
    fontSize: 15,
    fontWeight: '800',
  },
  wideColumns: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 20,
  },
  wideCol: {
    flex: 1,
    minWidth: 0,
  },
  phoneBody: {
    gap: 14,
  },
  formStack: {
    gap: 14,
  },
  rightStack: {
    gap: 16,
  },
  ruleStack: {
    gap: 10,
  },
  sectionBlock: {
    gap: 10,
  },
  secTitle: {
    fontSize: 13,
    fontWeight: '700',
    paddingHorizontal: 4,
    marginTop: 2,
  },
  fieldCard: {
    borderRadius: 18,
    minHeight: 52,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  fieldInput: {
    flex: 1,
    minWidth: 0,
    fontSize: 15,
    fontWeight: '600',
    paddingVertical: 12,
  },
  fieldTag: {
    fontSize: 13,
    fontWeight: '700',
  },
  segs: {
    flexDirection: 'row',
    padding: 3,
    borderRadius: 14,
    gap: 2,
  },
  segItem: {
    flex: 1,
    minWidth: 0,
    minHeight: 36,
    borderRadius: 11,
    paddingVertical: 8,
    paddingHorizontal: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  segText: {
    fontSize: 13,
    fontWeight: '700',
    textAlign: 'center',
  },
  card: {
    borderRadius: 24,
    padding: 16,
    gap: 12,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  cardTitle: {
    fontSize: 15,
    fontWeight: '800',
  },
  liveHint: {
    fontSize: 12.5,
    fontWeight: '700',
  },
  cycCard: {
    borderRadius: 24,
    padding: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 18,
  },
  ipadCycCard: {
    borderRadius: 24,
    padding: 20,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 22,
  },
  cycCopy: {
    flex: 1,
    minWidth: 0,
    gap: 4,
  },
  cycTitle: {
    fontSize: 15,
    fontWeight: '800',
  },
  cycSub: {
    fontSize: 12.5,
    fontWeight: '600',
    lineHeight: 18,
  },
  ipadCycTitle: {
    fontSize: 19,
    fontWeight: '800',
  },
  ipadCycMeta: {
    fontSize: 13.5,
    fontWeight: '600',
    lineHeight: 20,
  },
  ipadFirstAlarm: {
    fontSize: 13.5,
    fontWeight: '800',
    marginTop: 2,
  },
  ipadMiniSummary: {
    borderRadius: 24,
    padding: 20,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 16,
  },
  ipadMiniCopy: {
    flex: 1,
    minWidth: 0,
    gap: 4,
  },
  ipadMiniKicker: {
    fontSize: 12.5,
    fontWeight: '700',
  },
  ipadMiniDesc: {
    fontSize: 15.5,
    fontWeight: '800',
    lineHeight: 22,
  },
  ipadBigClock: {
    fontSize: 44,
    lineHeight: 50,
    fontWeight: '200',
    letterSpacing: -1.6,
    fontVariant: ['tabular-nums'],
  },
  anchorLink: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    alignSelf: 'flex-start',
    paddingVertical: 2,
  },
  anchorLinkText: {
    fontSize: 13,
    fontWeight: '700',
  },
  slotsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    marginHorizontal: -3,
    rowGap: 4,
  },
  slotCol: {
    width: '16.666%',
    paddingHorizontal: 3,
    alignItems: 'center',
  },
  slotTile: {
    width: '100%',
    height: 56,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
    paddingHorizontal: 2,
  },
  slotDayIdx: {
    fontSize: 10,
    fontWeight: '700',
    opacity: 0.72,
  },
  slotVal: {
    fontSize: 16,
    fontWeight: '800',
  },
  slotDotHolder: {
    height: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  slotTodayDot: {
    width: 5,
    height: 5,
    borderRadius: 2.5,
  },
  chipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    height: 32,
    paddingHorizontal: 12,
    borderRadius: 16,
  },
  chipText: {
    fontSize: 13,
    fontWeight: '700',
  },
  tabular: {
    fontVariant: ['tabular-nums'],
  },
  stepper: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  stepBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepLabel: {
    fontSize: 14.5,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  weekPickRow: {
    flexDirection: 'row',
    gap: 6,
  },
  weekPickCol: {
    flex: 1,
    minWidth: 0,
    alignItems: 'center',
  },
  weekDot: {
    width: '100%',
    maxWidth: 46,
    aspectRatio: 1,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 2,
  },
  weekDotText: {
    fontSize: 15,
    fontWeight: '800',
  },
  weekDotTextEn: {
    fontSize: 12,
  },
  altBadgeSlot: {
    height: 16,
    marginTop: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  altBadgeText: {
    fontSize: 9.5,
    fontWeight: '700',
  },
  ruleFooter: {
    gap: 4,
    marginTop: 2,
  },
  ruleNote: {
    fontSize: 12.5,
    fontWeight: '600',
    lineHeight: 19,
  },
  selectedPreviewStrip: {
    borderRadius: 14,
    paddingHorizontal: 13,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  selectedPreviewDate: {
    flex: 1,
    minWidth: 0,
    fontSize: 12.5,
    fontWeight: '700',
  },
  selectedPreviewTime: {
    fontSize: 13.5,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  reviewTimes: {
    fontSize: 14.5,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  phoneFooter: {
    gap: 8,
    paddingHorizontal: 18,
    paddingTop: 8,
    paddingBottom: 12,
  },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 11,
  },
  errorText: {
    flex: 1,
    fontSize: 13,
    fontWeight: '700',
    lineHeight: 19,
  },
});
