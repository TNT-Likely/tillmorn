import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import {
  addDays,
  expandGroups,
  isoWeekday,
  isRuleDay,
  occurrenceEpoch,
  type AlarmGroup,
  type Occurrence,
} from '@core';
import { AppDialog, DialogCopy } from '@/components/AppDialog';
import { DayEditor } from '@/components/DayEditor';
import { useFeedback } from '@/components/Feedback';
import { daysInMonth, firstOfMonth, MonthGrid, type DayBadge } from '@/components/MonthGrid';
import { PanelButton } from '@/components/Panel';
import { useLocale, usesChineseHolidaysByDefault } from '@/i18n';
import { planningMessages } from '@/i18n/planning';
import { clockLabel } from '@/lib/clock';
import { dateLabel, weekdayNames } from '@/lib/labels';
import { alarmId } from '@/scheduler/materialize';
import { syncAll } from '@/scheduler/sync';
import { exportCalendar } from '@/services/calendarExport';
import { changeDay, skipOccurrence } from '@/services/dayOverrides';
import { getHolidayCalendar } from '@/services/holidays';
import { useGroups } from '@/stores/groups';
import { useTheme } from '@/theme';

type Draft = { original: string[]; dates: string[] };

function shortShiftChar(name: string | undefined): string | undefined {
  if (!name) return undefined;
  const trimmed = name.trim();
  if (!trimmed) return undefined;
  return trimmed.slice(0, 1);
}

/**
 * v17 共享排班月历面板:
 * - 同时服务手机独立月历页、iPad 横竖屏工作台、折叠屏/双屏右侧栏
 * - 支持 compact(圆形日期+下方单日卡)与 large(iPad 大方格+底部横条)
 * - 单日操作统一为「跳过」和「调整这天」(补一次已并入调整这天)
 */
export function CalendarPanel({
  selected,
  onSelectDate,
  month,
  onChangeMonth,
  initialGroupId = '',
  now,
  today,
  variant = 'compact',
  detailLayout = 'card',
  inCard = false,
  allowManualDraft = true,
  standalone = false,
  onManualDraftChange,
}: {
  selected: string;
  onSelectDate: (date: string) => void;
  month: string;
  onChangeMonth: (month: string) => void;
  initialGroupId?: string;
  now: number;
  today: string;
  variant?: 'compact' | 'large';
  detailLayout?: 'card' | 'strip';
  inCard?: boolean;
  allowManualDraft?: boolean;
  standalone?: boolean;
  onManualDraftChange?: (active: boolean) => void;
}) {
  const router = useRouter();
  const t = useTheme();
  const locale = useLocale();
  const { common, calendar: copy, home, badges } = planningMessages[locale];
  const weekdays = weekdayNames(locale);
  const notify = useFeedback();

  const [filter, setFilter] = useState(initialGroupId);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [confirm, setConfirm] = useState<'save' | 'discard' | null>(null);
  const [editingDay, setEditingDay] = useState(false);
  const [skipTarget, setSkipTarget] = useState<Occurrence | null>(null);
  const [exporting, setExporting] = useState(false);

  const groups = useGroups((state) => state.groups);
  const calendar = getHolidayCalendar();
  const active = groups.find((group) => group.id === filter);
  const target = active ?? (groups.length === 1 ? groups[0] : undefined);
  const shown = useMemo(() => (active ? [active] : groups), [active, groups]);
  const showHolidays =
    usesChineseHolidaysByDefault() ||
    shown.some((group) => group.holidayMode !== 'raw' && group.rule.kind !== 'customDates');
  const names = useMemo(() => new Map(groups.map((group) => [group.id, group.name])), [groups]);

  const totalDays = daysInMonth(month);
  const monthItems = useMemo(
    () => expandGroups(shown, calendar, month, totalDays),
    [shown, calendar, month, totalDays],
  );
  const byDate = useMemo(() => {
    const map = new Map<string, Occurrence[]>();
    for (const item of monthItems) {
      const list = map.get(item.date) ?? [];
      list.push(item);
      map.set(item.date, list);
    }
    return map;
  }, [monthItems]);

  const workDaysCount = useMemo(() => {
    let work = 0;
    for (let i = 0; i < totalDays; i += 1) {
      if ((byDate.get(addDays(month, i))?.length ?? 0) > 0) work += 1;
    }
    return work;
  }, [byDate, month, totalDays]);
  const restDaysCount = totalDays - workDaysCount;

  const items = byDate.get(selected) ?? [];
  const nextFutureItem = items.find((item) => occurrenceEpoch(item) > now);
  const primaryItem = nextFutureItem ?? items[0];
  const originally = new Set(draft?.original);
  const selectedDates = new Set(draft?.dates);
  const added = draft?.dates.filter((date) => !originally.has(date)) ?? [];
  const removed = draft?.original.filter((date) => !selectedDates.has(date)) ?? [];
  const changed = added.length + removed.length;
  const adjusted = shown.some((group) => group.overrides?.[selected]);
  const isPastDay = selected < today;

  function setDraftState(next: Draft | null) {
    setDraft(next);
    onManualDraftChange?.(Boolean(next));
  }

  function handleSelectDate(date: string) {
    onSelectDate(date);
    if (!draft) return;
    const dates = new Set(draft.dates);
    if (dates.has(date)) dates.delete(date);
    else dates.add(date);
    setDraftState({ ...draft, dates: [...dates].sort() });
  }

  function editManual(group: AlarmGroup) {
    if (!allowManualDraft || group.rule.kind !== 'customDates') return;
    setFilter(group.id);
    setDraftState({ original: group.rule.dates, dates: group.rule.dates });
  }

  function saveManual() {
    if (!draft || !target) return;
    const current = useGroups.getState().groups.find((group) => group.id === target.id);
    if (!current || current.rule.kind !== 'customDates' || current.rule.dates !== draft.original) {
      notify(copy.datesUpdated, copy.datesUpdatedDetail, 'warning');
      setDraftState(null);
      setConfirm(null);
      return;
    }
    useGroups.getState().upsert({ ...current, rule: { kind: 'customDates', dates: draft.dates } });
    setConfirm(null);
    setDraftState(null);
    notify(copy.datesSaved, copy.datesChanged(added.length, removed.length));
    void syncAll().catch(() => notify(common.syncFailed, common.settingsRetry, 'warning'));
  }

  function clearOverride(group: AlarmGroup) {
    const undo = changeDay(group.id, selected, () => undefined);
    notify(
      copy.ruleRestored,
      `${dateLabel(selected, locale)} · ${group.name}`,
      'success',
      'checkmark-circle-outline',
      {
        label: common.undo,
        run: () => {
          if (undo()) notify(copy.restoreUndone);
        },
      },
    );
  }

  function confirmSkip() {
    if (!skipTarget) return;
    try {
      const undo = skipOccurrence(skipTarget);
      notify(
        home.skipped,
        [dateLabel(skipTarget.date, locale), clockLabel(skipTarget, locale), names.get(skipTarget.groupId)]
          .filter(Boolean)
          .join(' · '),
        'success',
        'checkmark-circle-outline',
        {
          label: common.undo,
          run: () => {
            if (undo()) notify(home.skipUndone);
            else notify(common.dayChanged, common.checkCalendar, 'warning');
          },
        },
      );
    } catch (error) {
      notify(home.skipFailed, error instanceof Error ? error.message : undefined, 'warning', 'alert-circle-outline');
    }
    setSkipTarget(null);
  }

  async function shareMonth() {
    if (exporting) return;
    setExporting(true);
    try {
      await exportCalendar(shown, month, totalDays);
    } catch (error) {
      notify(copy.exportFailed, error instanceof Error ? error.message : undefined, 'error', 'alert-circle-outline');
    } finally {
      setExporting(false);
    }
  }

  const badgeForDate = (date: string): DayBadge | undefined => {
    const flag = showHolidays ? calendar.statusOf(date) : undefined;
    const dayItems = byDate.get(date) ?? [];
    const count = dayItems.length;
    const first = dayItems[0];
    const hasOverride = shown.some((group) => group.overrides?.[date]);
    const hasSkippedOnly =
      hasOverride &&
      count === 0 &&
      shown.some((group) => (group.overrides?.[date]?.skippedTimeIds?.length ?? 0) > 0);
    const corner = hasOverride ? (locale === 'zh-CN' ? '调' : '*') : flag === true ? badges.holiday : undefined;

    if (draft) {
      return flag === true
        ? { text: badges.holiday, accessibilityLabel: badges.holidayLabel, tone: 'warning', corner: badges.holiday }
        : flag === false
          ? { text: badges.makeup, accessibilityLabel: badges.makeupLabel, tone: 'success' }
          : undefined;
    }

    if (count > 0 && first) {
      const timeStr = clockLabel(first, locale);
      const shiftChar = shortShiftChar(first.shiftName);
      const rule = target?.rule;
      let compactText = shiftChar ?? timeStr;
      if (
        !shiftChar &&
        rule?.kind === 'everyNWeeks' &&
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
          flag === false ? badges.makeupLabel : flag === true ? badges.holidayLabel : undefined,
          common.alarmCount(count),
          timeStr,
          hasOverride ? copy.adjusted : undefined,
        ]),
      };
    }

    return {
      text: hasSkippedOnly ? badges.rest : flag === true ? '' : '',
      timeText: flag === true ? copy.holidayWord : copy.rest,
      corner,
      work: false,
      skipped: hasSkippedOnly,
      tone: flag === true ? 'warning' : 'muted',
      accessibilityLabel: common.dateContext([
        flag === true ? badges.holidayLabel : badges.restLabel,
        hasOverride ? copy.adjusted : undefined,
      ]),
    };
  };

  const todayPill = (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={copy.goToToday}
      onPress={() => {
        onChangeMonth(firstOfMonth(today));
        onSelectDate(today);
      }}
      style={({ pressed }) => [
        styles.ghostPill,
        { backgroundColor: t.surface, borderColor: t.line, boxShadow: t.cardShadow },
        pressed && { opacity: 0.72 },
      ]}
    >
      <Text style={[styles.ghostPillText, { color: t.deep }]}>{copy.goToToday}</Text>
    </Pressable>
  );

  const selectedHeading = `${dateLabel(selected, locale)} ${common.weekday(weekdays[isoWeekday(selected) - 1]!)}${
    target ? ` · ${target.name}` : ''
  }`;
  const selectedPrimaryName = primaryItem
    ? [primaryItem.shiftName, primaryItem.label].filter(Boolean).join(' · ') ||
      names.get(primaryItem.groupId) ||
      home.alarm
    : copy.rest;

  const manualActions = draft ? (
    <View style={styles.btnRow}>
      <PanelButton
        label={copy.cancelEditing}
        onPress={() => (changed ? setConfirm('discard') : setDraftState(null))}
        grow
      />
      <PanelButton
        label={copy.reviewAndSave}
        variant="primary"
        disabled={!changed}
        onPress={() => setConfirm('save')}
        grow
      />
    </View>
  ) : null;

  const content = (
    <View style={[styles.wrapper, inCard && styles.wrapperInCard]}>
      <MonthGrid
        month={month}
        selected={selected}
        onMonth={(nextMonth) => {
          onChangeMonth(nextMonth);
          onSelectDate(nextMonth);
        }}
        onSelect={handleSelectDate}
        isMarked={draft ? (date) => selectedDates.has(date) : undefined}
        badge={badgeForDate}
        variant={variant}
        extraHeaderAction={variant === 'large' ? todayPill : undefined}
        subHeader={
          !draft && groups.length > 0 ? (
            <View style={styles.filterRow}>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.filterChips}
                style={styles.filterScroll}
              >
                <Pressable
                  accessibilityRole="button"
                  accessibilityState={{ selected: !active }}
                  onPress={() => setFilter('')}
                  style={[
                    styles.filterChip,
                    { backgroundColor: !active ? t.primary : t.fill },
                  ]}
                >
                  <Text style={[styles.filterChipText, { color: !active ? '#FFFFFF' : t.deep }]}>
                    {copy.allSchedules}
                  </Text>
                </Pressable>
                {groups.map((group) => {
                  const on = active?.id === group.id;
                  return (
                    <Pressable
                      key={group.id}
                      accessibilityRole="button"
                      accessibilityState={{ selected: on }}
                      onPress={() => setFilter(group.id)}
                      style={[
                        styles.filterChip,
                        { backgroundColor: on ? t.primary : t.fill },
                      ]}
                    >
                      <Text style={[styles.filterChipText, { color: on ? '#FFFFFF' : t.deep }]}>
                        {group.name}
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>
              <Text style={[styles.monthStats, { color: t.text2 }]}>
                {copy.monthSummary(workDaysCount, restDaysCount)}
              </Text>
            </View>
          ) : null
        }
      />

      {draft ? (
        <View style={[styles.dayCard, { backgroundColor: t.surface, boxShadow: t.cardShadow }]}>
          <Text style={[styles.dayTitle, { color: t.text }]}>
            {target?.name} · {copy.selectedCount(draft.dates.length)}
          </Text>
          <Text style={[styles.dayMeta, { color: t.text2 }]}>
            {changed ? copy.datesChanged(added.length, removed.length) : copy.selectHint}
          </Text>
          {!standalone ? manualActions : null}
        </View>
      ) : detailLayout === 'strip' ? (
        /* iPad 底部横条 */
        <View style={[styles.dayStrip, { backgroundColor: t.fill }]}>
          <View style={styles.stripInfo}>
            <Text numberOfLines={1} style={[styles.dayMeta, { color: t.text2 }]}>
              {selectedHeading}
              {adjusted ? ` · ${copy.adjusted}` : ''}
            </Text>
            <Text numberOfLines={1} style={[styles.dayTitle, { color: t.text }]}>
              {selectedPrimaryName}
              {items.length > 1
                ? ` · ${common.alarmCount(items.length)}`
                : ''}
            </Text>
          </View>
          {primaryItem ? (
            <Text style={[styles.bigClock, { color: t.text }]}>
              {clockLabel(primaryItem, locale)}
            </Text>
          ) : null}
          <View style={styles.stripActions}>
            {nextFutureItem ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={copy.skipDay}
                onPress={() => setSkipTarget(nextFutureItem)}
                style={({ pressed }) => [
                  styles.stripSecondaryBtn,
                  { backgroundColor: t.surface },
                  pressed && { opacity: 0.75 },
                ]}
              >
                <Ionicons name="play-skip-forward" size={14} color={t.deep} />
                <Text style={[styles.stripBtnLabel, { color: t.deep }]}>{copy.skipDay}</Text>
              </Pressable>
            ) : null}
            {target && !isPastDay ? (
              <PanelButton
                label={copy.editDay}
                icon="create-outline"
                variant="primary"
                compact
                onPress={() => setEditingDay(true)}
              />
            ) : null}
            {target?.overrides?.[selected] ? (
              <PanelButton
                label={copy.restoreRule}
                variant="text"
                compact
                onPress={() => clearOverride(target)}
              />
            ) : null}
          </View>
        </View>
      ) : (
        /* 手机 / 折叠屏单日卡片 */
        <View style={[styles.dayCard, { backgroundColor: t.surface, boxShadow: t.cardShadow }]}>
          <Text style={[styles.dayMeta, { color: t.text2 }]}>
            {selectedHeading}
            {adjusted ? ` · ${copy.adjusted}` : ''}
          </Text>
          <View style={styles.dayHeroRow}>
            <Text numberOfLines={1} style={[styles.dayTitle, styles.flexOne, { color: t.text }]}>
              {selectedPrimaryName}
            </Text>
            {primaryItem ? (
              <Text style={[styles.bigClock, { color: t.text }]}>
                {clockLabel(primaryItem, locale)}
              </Text>
            ) : null}
          </View>

          {items.length > 1 ? (
            <View style={[styles.timeline, { borderTopColor: t.line }]}>
              {items.map((item) => {
                const past = occurrenceEpoch(item) <= now;
                return (
                  <View
                    key={alarmId(item)}
                    style={[styles.timelineRow, { borderBottomColor: t.line }]}
                  >
                    <Text
                      style={[
                        styles.timelineClock,
                        { color: past ? t.text3 : t.text },
                      ]}
                    >
                      {clockLabel(item, locale)}
                    </Text>
                    <Text numberOfLines={1} style={[styles.timelineSource, { color: t.text2 }]}>
                      {[item.shiftName, item.label, names.get(item.groupId)].filter(Boolean).join(' · ')}
                    </Text>
                    {past ? <Text style={[styles.pastTag, { color: t.text3 }]}>{copy.passed}</Text> : null}
                  </View>
                );
              })}
            </View>
          ) : null}

          {target && !isPastDay ? (
            <View style={styles.btnRow}>
              {nextFutureItem ? (
                <PanelButton
                  label={copy.skipDay}
                  icon="play-skip-forward"
                  onPress={() => setSkipTarget(nextFutureItem)}
                  grow
                />
              ) : null}
              <PanelButton
                label={copy.editDay}
                icon="create-outline"
                variant="primary"
                onPress={() => setEditingDay(true)}
                grow
              />
            </View>
          ) : shown.length > 1 && !isPastDay ? (
            <Text style={[styles.dayMeta, { color: t.text2 }]}>{copy.chooseSchedule}</Text>
          ) : null}

          {target?.overrides?.[selected] ? (
            <PanelButton
              label={copy.restoreRule}
              variant="text"
              compact
              onPress={() => clearOverride(target)}
            />
          ) : null}
          {allowManualDraft && target?.rule.kind === 'customDates' ? (
            <PanelButton
              label={copy.editDates}
              variant="text"
              compact
              onPress={() => editManual(target)}
            />
          ) : null}
          {target && !target.enabled ? (
            <Text style={[styles.dayMeta, { color: t.text2 }]}>{copy.paused}</Text>
          ) : null}
          {!groups.length ? (
            <PanelButton
              label={common.newSchedule}
              variant="primary"
              onPress={() => router.push('/group/new')}
            />
          ) : null}
        </View>
      )}

      {!draft && variant !== 'large' ? (
        <View style={styles.bottomLinks}>
          <Pressable
            accessibilityRole="button"
            onPress={() => {
              onChangeMonth(firstOfMonth(today));
              onSelectDate(today);
            }}
            style={({ pressed }) => [styles.linkBtn, pressed && { opacity: 0.65 }]}
          >
            <Text style={[styles.linkText, { color: t.deep }]}>{copy.goToToday}</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            disabled={exporting}
            onPress={() => void shareMonth()}
            style={({ pressed }) => [styles.linkBtn, pressed && { opacity: 0.65 }]}
          >
            <Ionicons name="share-outline" size={14} color={t.deep} />
            <Text style={[styles.linkText, { color: t.deep }]}>{copy.exportMonth}</Text>
          </Pressable>
        </View>
      ) : null}

      {editingDay && target ? (
        <DayEditor group={target} date={selected} mode="replace" onClose={() => setEditingDay(false)} />
      ) : null}

      {skipTarget ? (
        <AppDialog
          title={home.skipTitle}
          layout="center"
          tone="accent"
          icon="play-skip-forward"
          confirm={home.skip}
          cancel
          onClose={() => setSkipTarget(null)}
          onConfirm={confirmSkip}
        >
          <DialogCopy centered>
            {dateLabel(skipTarget.date, locale)} {clockLabel(skipTarget, locale)} ·{' '}
            {[names.get(skipTarget.groupId), skipTarget.shiftName, skipTarget.label].filter(Boolean).join(' · ')}
          </DialogCopy>
          <DialogCopy centered>{home.skipDetail}</DialogCopy>
        </AppDialog>
      ) : null}

      {confirm ? (
        <AppDialog
          title={confirm === 'save' ? copy.saveDatesTitle : copy.discardTitle}
          cancel
          layout="center"
          tone="warning"
          confirm={confirm === 'save' ? copy.saveDates : common.discard}
          onClose={() => setConfirm(null)}
          onConfirm={
            confirm === 'save'
              ? saveManual
              : () => {
                  setConfirm(null);
                  setDraftState(null);
                }
          }
        >
          {confirm === 'save' ? (
            <>
              <DialogCopy centered>{copy.datesChanged(added.length, removed.length)}</DialogCopy>
              {added.length ? (
                <DialogCopy>
                  {copy.addedDates(
                    common.dateList(
                      added.slice(0, 4).map((date) => dateLabel(date, locale)),
                      added.length > 4,
                    ),
                  )}
                </DialogCopy>
              ) : null}
              {removed.length ? (
                <DialogCopy>
                  {copy.removedDates(
                    common.dateList(
                      removed.slice(0, 4).map((date) => dateLabel(date, locale)),
                      removed.length > 4,
                    ),
                  )}
                </DialogCopy>
              ) : null}
            </>
          ) : (
            <DialogCopy centered>{copy.discardDetail}</DialogCopy>
          )}
        </AppDialog>
      ) : null}
    </View>
  );

  if (standalone) {
    return (
      <>
        <ScrollView
          style={styles.standaloneScroll}
          contentContainerStyle={styles.standaloneContent}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {content}
        </ScrollView>
        {manualActions ? (
          <View style={[styles.standaloneFooter, { backgroundColor: t.bg, borderColor: t.line }]}>
            {manualActions}
          </View>
        ) : null}
      </>
    );
  }

  if (inCard) {
    return (
      <View style={[styles.cardShell, { backgroundColor: t.surface, boxShadow: t.cardShadow }]}>
        {content}
      </View>
    );
  }
  return content;
}

const styles = StyleSheet.create({
  standaloneScroll: { flex: 1 },
  standaloneContent: { paddingHorizontal: 18, paddingTop: 4, paddingBottom: 24 },
  standaloneFooter: { paddingHorizontal: 18, paddingVertical: 10, borderTopWidth: StyleSheet.hairlineWidth },
  cardShell: {
    borderRadius: 24,
    padding: 18,
    flex: 1,
  },
  wrapper: {
    gap: 14,
  },
  wrapperInCard: {
    flex: 1,
    justifyContent: 'space-between',
  },
  filterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  filterScroll: {
    flexGrow: 0,
    flexShrink: 1,
  },
  filterChips: {
    flexDirection: 'row',
    gap: 6,
    alignItems: 'center',
  },
  filterChip: {
    height: 32,
    paddingHorizontal: 12,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  filterChipText: {
    fontSize: 12.5,
    fontWeight: '700',
  },
  monthStats: {
    fontSize: 12.5,
    fontWeight: '700',
    flexShrink: 0,
  },
  ghostPill: {
    height: 34,
    paddingHorizontal: 12,
    borderRadius: 17,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 4,
  },
  ghostPillText: {
    fontSize: 12.5,
    fontWeight: '700',
  },
  dayCard: {
    borderRadius: 24,
    padding: 16,
    gap: 10,
  },
  dayMeta: {
    fontSize: 13,
    fontWeight: '700',
  },
  dayHeroRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    gap: 12,
  },
  flexOne: {
    flex: 1,
    minWidth: 0,
  },
  dayTitle: {
    fontSize: 18,
    fontWeight: '800',
  },
  bigClock: {
    fontSize: 40,
    lineHeight: 44,
    fontWeight: '200',
    letterSpacing: -1.4,
    fontVariant: ['tabular-nums'],
  },
  timeline: {
    borderTopWidth: StyleSheet.hairlineWidth,
    marginTop: 2,
  },
  timelineRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  timelineClock: {
    fontSize: 16,
    fontWeight: '400',
    fontVariant: ['tabular-nums'],
  },
  timelineSource: {
    fontSize: 13.5,
    fontWeight: '600',
    flex: 1,
    textAlign: 'right',
  },
  pastTag: {
    fontSize: 11.5,
    fontWeight: '700',
  },
  btnRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 4,
  },
  dayStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: 20,
    marginTop: 'auto',
    flexWrap: 'wrap',
  },
  stripInfo: {
    flex: 1,
    minWidth: 160,
    gap: 3,
  },
  stripActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  stripSecondaryBtn: {
    height: 40,
    paddingHorizontal: 14,
    borderRadius: 20,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  stripBtnLabel: {
    fontSize: 13,
    fontWeight: '800',
  },
  bottomLinks: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 4,
  },
  linkBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingVertical: 6,
    paddingHorizontal: 4,
  },
  linkText: {
    fontSize: 13,
    fontWeight: '700',
  },
});
