import { useCallback, useMemo, useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect, useLocalSearchParams, useNavigation, useRouter } from 'expo-router';
import { addDays, diffDays, expandGroups, isoWeekday, mod, nextUpcomingOccurrences, occurrenceEpoch, type AlarmGroup, type Occurrence } from '@core';
import { useAdaptiveLayout } from '@/components/AdaptiveLayout';
import { AppDialog, DialogCopy } from '@/components/AppDialog';
import { CycleRing } from '@/components/ArcRing';
import { Avatar } from '@/components/Avatar';
import { CalendarPanel } from '@/components/CalendarPanel';
import { DecorativeBackdrop } from '@/components/DecorativeBackdrop';
import { useFeedback } from '@/components/Feedback';
import { GroupListCard } from '@/components/GroupListCard';
import { HeroCard, WelcomeHeroCard } from '@/components/HeroCard';
import { daysInMonth, firstOfMonth } from '@/components/MonthGrid';
import { CircleIconButton, PanelList, PanelRow } from '@/components/Panel';
import { buildRhythmDays, RhythmPlot } from '@/components/RhythmPlot';
import { SafeAreaScrollView } from '@/components/SafeAreaScrollView';
import { TrialStatus } from '@/components/TrialStatus';
import { useLocale, usesChineseHolidaysByDefault } from '@/i18n';
import { planningMessages } from '@/i18n/planning';
import { clockLabel } from '@/lib/clock';
import { dateLabel, weekdayNames } from '@/lib/labels';
import { templates } from '@/lib/templates';
import { todayISO } from '@/scheduler/materialize';
import { scheduleMessage, useFutureSchedule } from '@/scheduler/future';
import { syncAll } from '@/scheduler/sync';
import { skipOccurrence } from '@/services/dayOverrides';
import { getHolidayCalendar, loadHolidayCache } from '@/services/holidays';
import { requestAlarmPermissions } from '@/services/permissions';
import { useGroups } from '@/stores/groups';
import { usePrefs } from '@/stores/prefs';
import { useTheme } from '@/theme';

type WidgetSkipParams = {
  widgetSkip?: string | string[];
  widgetGroup?: string | string[];
  widgetAction?: string | string[];
};

function currentNextAlarm(): Occurrence | undefined {
  return nextUpcomingOccurrences(useGroups.getState().groups, getHolidayCalendar(), new Date())[0];
}

function matchesWidgetAlarm(
  item: Occurrence | undefined, groupId: unknown, timeId: unknown, epochMs: number,
): item is Occurrence {
  return !!item && item.groupId === groupId && item.timeId === timeId && occurrenceEpoch(item) === epochMs;
}

export default function HomeScreen() {
  const router = useRouter();
  const navigation = useNavigation();
  const { widgetSkip, widgetGroup, widgetAction } = useLocalSearchParams<WidgetSkipParams>();
  const t = useTheme();
  const layout = useAdaptiveLayout();
  const insets = useSafeAreaInsets();
  const locale = useLocale();
  const { common, home, calendar: calCopy } = planningMessages[locale];
  const weekdays = weekdayNames(locale);
  const notify = useFeedback();
  const { groups, now, calendar, upcoming, state } = useFutureSchedule();
  const avatar = usePrefs((prefs) => prefs.avatarImage);

  const today = todayISO(new Date(now));
  const first = upcoming[0];
  const [selectedDate, setSelectedDate] = useState(() => first?.date ?? today);
  const [calMonth, setCalMonth] = useState(() => firstOfMonth(first?.date ?? today));
  const [skipTarget, setSkipTarget] = useState<{ item: Occurrence; fromWidget: boolean } | null>(null);
  const skip = skipTarget?.item;
  const [showTemplates, setShowTemplates] = useState(false);

  useFocusEffect(useCallback(() => {
    if (Platform.OS !== 'android' || widgetSkip === undefined) return;
    let active = true;
    void loadHolidayCache().then(() => {
      if (!active || !navigation.isFocused()) return;
      router.setParams({
        widgetSkip: undefined, widgetGroup: undefined, widgetAction: undefined,
      });

      const epochMs = typeof widgetSkip === 'string' && /^\d+$/.test(widgetSkip) ? Number(widgetSkip) : NaN;
      const item = currentNextAlarm();
      if (matchesWidgetAlarm(item, widgetGroup, widgetAction, epochMs)) {
        setShowTemplates(false);
        setSkipTarget({ item, fromWidget: true });
      } else {
        setSkipTarget(null);
        notify(home.skipFailed, common.checkCalendar, 'warning', 'alert-circle-outline');
      }
    });
    return () => { active = false; };
  }, [widgetSkip, widgetGroup, widgetAction, navigation, router, notify, home.skipFailed, common.checkCalendar]));

  const requestSkip = (item: Occurrence) => setSkipTarget({ item, fromWidget: false });
  const newGroup = (template?: string) =>
    router.push({ pathname: '/group/new', params: template ? { template } : {} });
  const openCalendar = (date: string, group?: string) => {
    if (layout.isWorkbench) {
      setSelectedDate(date);
      setCalMonth(firstOfMonth(date));
    } else {
      router.push({ pathname: '/calendar', params: { date, group } });
    }
  };

  const names = useMemo(() => new Map(groups.map((group) => [group.id, group.name])), [groups]);
  const dayName = (date: string) =>
    diffDays(date, today) === 0
      ? common.today
      : diffDays(date, today) === 1
        ? home.tomorrow
        : dateLabel(date, locale);
  const occurrenceName = (item: Occurrence) =>
    [names.get(item.groupId), item.shiftName, item.label].filter(Boolean).join(' · ');
  const status = scheduleMessage(first, now, state);
  const showHolidays =
    usesChineseHolidaysByDefault() ||
    groups.some((group) => group.holidayMode !== 'raw' && group.rule.kind !== 'customDates');

  const rhythmDays = useMemo(
    () =>
      buildRhythmDays({
        groups,
        calendar,
        start: today,
        daysCount: 14,
        showHolidays,
        locale,
      }),
    [groups, calendar, today, showHolidays, locale],
  );

  const todayItems = useMemo(
    () => expandGroups(groups, calendar, today, 1),
    [groups, calendar, today],
  );
  const todaySubtitle = `${dateLabel(today, locale)} ${common.weekday(weekdays[isoWeekday(today) - 1]!)}${
    groups.length
      ? ` · ${todayItems[0] ? home.todayAt(clockLabel(todayItems[0], locale)) : home.todayRest}`
      : ''
  }`;

  // Monthly summary + cycle ring for iPad portrait
  const monthSummary = useMemo(() => {
    const start = firstOfMonth(today);
    const total = daysInMonth(start);
    const items = expandGroups(groups, calendar, start, total);
    const datesWithAlarms = new Set(items.map((item) => item.date));
    const work = datesWithAlarms.size;
    const cycleGroup = groups.find((g) => g.enabled && g.rule.kind === 'cycle');
    let ringDays: boolean[];
    let ringIdx = 0;
    let ringLabel: string;
    if (cycleGroup && cycleGroup.rule.kind === 'cycle' && cycleGroup.rule.days.length > 0) {
      ringDays = cycleGroup.rule.days.map(Boolean);
      ringIdx = mod(diffDays(today, cycleGroup.rule.anchor), cycleGroup.rule.days.length);
      ringLabel = `${cycleGroup.rule.days.length}${home.dayUnit}`;
    } else {
      ringDays = Array.from({ length: 7 }, (_, i) => datesWithAlarms.has(addDays(today, i)));
      ringIdx = 0;
      ringLabel = `${work}${home.dayUnit}`;
    }
    return { work, rest: total - work, ringDays, ringIdx, ringLabel };
  }, [groups, calendar, today, home.dayUnit]);

  function confirmSkip() {
    if (!skipTarget) return;
    const { item, fromWidget } = skipTarget;
    setSkipTarget(null);
    if (fromWidget && !matchesWidgetAlarm(currentNextAlarm(), item.groupId, item.timeId, occurrenceEpoch(item))) {
      notify(home.skipFailed, common.checkCalendar, 'warning', 'alert-circle-outline');
      return;
    }
    try {
      const undo = skipOccurrence(item);
      notify(
        home.skipped,
        [dayName(item.date), clockLabel(item, locale), names.get(item.groupId)].filter(Boolean).join(' · '),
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
  }

  async function toggle(group: AlarmGroup, enabled: boolean) {
    try {
      useGroups.getState().setEnabled(group.id, enabled);
      if (enabled) await requestAlarmPermissions();
      await syncAll();
    } catch {
      notify(common.syncFailed, home.syncFailedDetail, 'warning', 'alert-circle-outline');
    }
  }

  const templateIcon = (key: string) => {
    switch (key) {
      case 'cycle':
        return 'repeat-outline' as const;
      case 'alternating':
        return 'calendar-outline' as const;
      case 'manual':
        return 'hand-left-outline' as const;
      default:
        return 'list-outline' as const;
    }
  };

  const renderTopBar = (brandSize = 24) => (
    <View style={styles.topBar}>
      <View style={styles.topTitles}>
        <Text numberOfLines={1} style={[styles.topDate, { color: t.text2 }]}>
          {todaySubtitle}
        </Text>
        <Text accessibilityRole="header" style={[styles.brand, { color: t.text, fontSize: brandSize }]}>
          {home.appName}
        </Text>
      </View>
      {avatar ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={home.profile}
          onPress={() => router.push('/settings')}
          style={({ pressed }) => [
            styles.avatarBtn,
            { borderColor: t.line, backgroundColor: t.surface, boxShadow: t.cardShadow },
            pressed && { opacity: 0.78 },
          ]}
        >
          <Avatar image={avatar} size={36} />
        </Pressable>
      ) : (
        <CircleIconButton
          icon="settings-outline"
          accessibilityLabel={home.profile}
          onPress={() => router.push('/settings')}
        />
      )}
      <CircleIconButton
        icon="add"
        solid
        accessibilityLabel={common.newSchedule}
        onPress={() => setShowTemplates(true)}
      />
    </View>
  );

  const renderEmptyBody = () => (
    <View style={styles.stack}>
      <WelcomeHeroCard />
      <Text accessibilityRole="header" style={[styles.secTitle, { color: t.text2 }]}>
        {home.pickSchedule}
      </Text>
      <PanelList>
        {templates(locale).map((item, index) => (
          <PanelRow
            key={item.key}
            title={item.title}
            detail={item.detail}
            icon={templateIcon(item.key)}
            divider={index !== 0}
            onPress={() => newGroup(item.key)}
          />
        ))}
      </PanelList>
      <Text style={[styles.footnote, { color: t.text3 }]}>{home.welcomeFootnote}</Text>
    </View>
  );

  const dialogs = (
    <>
      {showTemplates ? (
        <AppDialog title={common.newSchedule} hideFooter onClose={() => setShowTemplates(false)}>
          <PanelList>
            {templates(locale).map((item, index) => (
              <PanelRow
                key={item.key}
                title={item.title}
                detail={item.detail}
                icon={templateIcon(item.key)}
                divider={index !== 0}
                onPress={() => {
                  setShowTemplates(false);
                  newGroup(item.key);
                }}
              />
            ))}
          </PanelList>
        </AppDialog>
      ) : null}
      {skip ? (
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
            {dayName(skip.date)} {common.weekday(weekdays[isoWeekday(skip.date) - 1]!)}{' '}
            {clockLabel(skip, locale)} · {occurrenceName(skip)}
          </DialogCopy>
          <DialogCopy centered>{home.skipDetail}</DialogCopy>
        </AppDialog>
      ) : null}
    </>
  );

  /* ================= 1. iPad 横屏工作台 (左 350pt 首页列 + 右整月大号月历) ================= */
  if (layout.isTabletLandscape && groups.length > 0) {
    return (
      <DecorativeBackdrop>
        <SafeAreaView edges={['top', 'right', 'bottom', 'left']} style={styles.fill}>
          <View style={styles.ipadShell}>
            {renderTopBar(26)}
            <TrialStatus compact />
            <View style={styles.ipadLandBody}>
              <ScrollView
                style={styles.ipadLeftScroll}
                contentContainerStyle={styles.ipadColContent}
                showsVerticalScrollIndicator={false}
              >
                <HeroCard
                  first={first}
                  upcoming={upcoming}
                  groupNames={names}
                  today={today}
                  now={now}
                  status={status}
                  timeSize={78}
                  dialSize={80}
                  onPressCard={first ? () => openCalendar(first.date) : undefined}
                  onPressStatus={() => router.push('/settings')}
                  onSkip={requestSkip}
                />
                <RhythmPlot
                  days={rhythmDays}
                  today={today}
                  nextDate={first?.date}
                  selectedDate={selectedDate}
                  title={home.rhythmShort}
                  onSelectDate={openCalendar}
                />
                <GroupListCard
                  groups={groups}
                  first={first}
                  today={today}
                  onEdit={(g) => router.push('/group/' + g.id)}
                  onToggle={(g, on) => void toggle(g, on)}
                />
              </ScrollView>

              <ScrollView
                style={styles.ipadRightScroll}
                contentContainerStyle={styles.ipadRightContent}
                showsVerticalScrollIndicator={false}
              >
                <CalendarPanel
                  selected={selectedDate}
                  onSelectDate={setSelectedDate}
                  month={calMonth}
                  onChangeMonth={setCalMonth}
                  now={now}
                  today={today}
                  variant="large"
                  detailLayout="strip"
                  inCard
                />
              </ScrollView>
            </View>
          </View>
          {dialogs}
        </SafeAreaView>
      </DecorativeBackdrop>
    );
  }

  /* ================= 2. iPad 竖屏工作台 (上排主卡+班组,下通栏大号月历) ================= */
  if (layout.isTabletPortrait && groups.length > 0) {
    return (
      <SafeAreaScrollView contentContainerStyle={styles.ipadPortScreen} showsVerticalScrollIndicator={false}>
        {renderTopBar(26)}
        <TrialStatus compact />
        <View style={styles.ipadPortTopRow}>
          <View style={styles.ipadPortCol}>
            <HeroCard
              first={first}
              upcoming={upcoming}
              groupNames={names}
              today={today}
              now={now}
              status={status}
              timeSize={82}
              dialSize={82}
              onPressCard={first ? () => openCalendar(first.date) : undefined}
              onPressStatus={() => router.push('/settings')}
              onSkip={requestSkip}
            />
          </View>
          <View style={[styles.ipadPortCol, styles.ipadPortRightCol]}>
            <GroupListCard
              groups={groups}
              first={first}
              today={today}
              onEdit={(g) => router.push('/group/' + g.id)}
              onToggle={(g, on) => void toggle(g, on)}
            />
            <View style={[styles.monthCard, { backgroundColor: t.surface, boxShadow: t.cardShadow }]}>
              <View style={styles.monthCardCopy}>
                <Text style={[styles.monthCardKicker, { color: t.text2 }]}>{calCopy.thisMonth}</Text>
                <Text style={[styles.monthCardValue, { color: t.text }]}>
                  {calCopy.monthSummary(monthSummary.work, monthSummary.rest)}
                </Text>
              </View>
              <CycleRing
                days={monthSummary.ringDays}
                currentIndex={monthSummary.ringIdx}
                size={64}
                strokeWidth={7}
                centerLabel={monthSummary.ringLabel}
              />
            </View>
          </View>
        </View>

        <CalendarPanel
          selected={selectedDate}
          onSelectDate={setSelectedDate}
          month={calMonth}
          onChangeMonth={setCalMonth}
          now={now}
          today={today}
          variant="large"
          detailLayout="strip"
          inCard
        />
        {dialogs}
      </SafeAreaScrollView>
    );
  }

  /* ================= 3. 折叠屏 / 双屏 ================= */
  if (layout.isDualPane && groups.length > 0) {
    const { division } = layout;
    const stacked = division?.axis === 'horizontal';
    const leadingSize = division
      ? Math.max(0, division.start - (stacked ? insets.top : insets.left))
      : undefined;
    const gutter = division ? division.end - division.start : 0;
    return (
      <DecorativeBackdrop>
        <SafeAreaView edges={['top', 'right', 'bottom', 'left']} style={styles.fill}>
          <View style={[styles.dualGrid, stacked && styles.dualStack]}>
            <ScrollView
              style={[
                styles.dualPane,
                leadingSize !== undefined && (stacked
                  ? { flex: 0, flexGrow: 0, flexShrink: 0, height: leadingSize }
                  : { flex: 0, flexGrow: 0, flexShrink: 0, width: leadingSize }),
              ]}
              contentContainerStyle={styles.dualPaneContent}
              showsVerticalScrollIndicator={false}
            >
              {renderTopBar(24)}
              <TrialStatus compact />
              <HeroCard
                first={first}
                upcoming={upcoming}
                groupNames={names}
                today={today}
                now={now}
                status={status}
                timeSize={68}
                dialSize={74}
                onPressCard={first ? () => openCalendar(first.date) : undefined}
                onPressStatus={() => router.push('/settings')}
                onSkip={requestSkip}
              />
              <RhythmPlot
                days={rhythmDays}
                today={today}
                nextDate={first?.date}
                selectedDate={selectedDate}
                title={home.rhythmShort}
                onSelectDate={openCalendar}
              />
              <Text accessibilityRole="header" style={[styles.secTitle, { color: t.text2 }]}>
                {home.schedulesTitle}
              </Text>
              <GroupListCard
                groups={groups}
                first={first}
                today={today}
                onEdit={(g) => router.push('/group/' + g.id)}
                onToggle={(g, on) => void toggle(g, on)}
              />
            </ScrollView>

            {gutter > 0 ? (
              <View pointerEvents="none" style={stacked ? { height: gutter } : { width: gutter }} />
            ) : null}
            <ScrollView
              style={styles.dualPane}
              contentContainerStyle={[styles.dualPaneContent, styles.dualRightTop]}
              showsVerticalScrollIndicator={false}
            >
              <CalendarPanel
                selected={selectedDate}
                onSelectDate={setSelectedDate}
                month={calMonth}
                onChangeMonth={setCalMonth}
                now={now}
                today={today}
                variant="compact"
                detailLayout="card"
              />
            </ScrollView>
          </View>
          {dialogs}
        </SafeAreaView>
      </DecorativeBackdrop>
    );
  }

  /* ================= 4. iPhone / 分屏窄窗 / 空态 ================= */
  return (
    <SafeAreaScrollView
      contentMaxWidth={480}
      centered
      contentContainerStyle={styles.phoneScreen}
      showsVerticalScrollIndicator={false}
    >
      {renderTopBar(24)}
      <TrialStatus compact />
      {groups.length ? (
        <View style={styles.stack}>
          <HeroCard
            first={first}
            upcoming={upcoming}
            groupNames={names}
            today={today}
            now={now}
            status={status}
            timeSize={74}
            dialSize={80}
            onPressCard={first ? () => openCalendar(first.date) : undefined}
            onPressStatus={() => router.push('/settings')}
            onSkip={requestSkip}
          />
          <RhythmPlot
            days={rhythmDays}
            today={today}
            nextDate={first?.date}
            title={home.rhythmShort}
            rightText={home.calendarShort}
            onPressHeader={() => openCalendar(first?.date ?? today)}
            onSelectDate={openCalendar}
          />
          <Text accessibilityRole="header" style={[styles.secTitle, { color: t.text2 }]}>
            {home.schedulesTitle}
          </Text>
          <GroupListCard
            groups={groups}
            first={first}
            today={today}
            onEdit={(g) => router.push('/group/' + g.id)}
            onToggle={(g, on) => void toggle(g, on)}
          />
        </View>
      ) : (
        renderEmptyBody()
      )}
      {dialogs}
    </SafeAreaScrollView>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  phoneScreen: {
    paddingHorizontal: 18,
    paddingTop: 6,
    paddingBottom: 34,
    gap: 14,
  },
  stack: {
    gap: 14,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingTop: 4,
  },
  topTitles: {
    flex: 1,
    minWidth: 0,
  },
  topDate: {
    fontSize: 13,
    fontWeight: '600',
  },
  brand: {
    fontWeight: '800',
    letterSpacing: -0.3,
    marginTop: 1,
  },
  avatarBtn: {
    width: 42,
    height: 42,
    borderRadius: 21,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secTitle: {
    fontSize: 13,
    fontWeight: '700',
    paddingHorizontal: 4,
    marginTop: 2,
  },
  footnote: {
    fontSize: 12,
    fontWeight: '600',
    lineHeight: 19,
    paddingHorizontal: 6,
  },
  /* iPad Landscape */
  ipadShell: {
    flex: 1,
    paddingHorizontal: 24,
    paddingTop: 8,
    paddingBottom: 18,
    gap: 14,
  },
  ipadLandBody: {
    flex: 1,
    flexDirection: 'row',
    gap: 20,
    minHeight: 0,
  },
  ipadLeftScroll: {
    width: 356,
    flexGrow: 0,
    flexShrink: 0,
  },
  ipadColContent: {
    gap: 16,
    paddingBottom: 16,
  },
  ipadRightScroll: {
    flex: 1,
    minWidth: 0,
  },
  ipadRightContent: {
    flexGrow: 1,
    paddingBottom: 16,
  },
  /* iPad Portrait */
  ipadPortScreen: {
    paddingHorizontal: 24,
    paddingTop: 8,
    paddingBottom: 28,
    gap: 18,
  },
  ipadPortTopRow: {
    flexDirection: 'row',
    gap: 18,
    alignItems: 'stretch',
  },
  ipadPortCol: {
    flex: 1,
    minWidth: 0,
  },
  ipadPortRightCol: {
    gap: 14,
    justifyContent: 'space-between',
  },
  monthCard: {
    borderRadius: 22,
    padding: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    flexGrow: 1,
  },
  monthCardCopy: {
    flex: 1,
    minWidth: 0,
    gap: 4,
  },
  monthCardKicker: {
    fontSize: 12.5,
    fontWeight: '700',
  },
  monthCardValue: {
    fontSize: 19,
    fontWeight: '800',
  },
  /* Dual-screen / Foldable */
  dualGrid: {
    flex: 1,
    flexDirection: 'row',
  },
  dualStack: {
    flexDirection: 'column',
  },
  dualPane: {
    flex: 1,
    minWidth: 0,
    minHeight: 0,
  },
  dualPaneContent: {
    gap: 14,
    paddingHorizontal: 16,
    paddingTop: 6,
    paddingBottom: 28,
  },
  dualRightTop: {
    paddingTop: 10,
  },
});
