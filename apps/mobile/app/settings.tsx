import { useCallback, useMemo, useRef, useState } from 'react';
import { AppState, Linking, Platform, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter, useFocusEffect } from 'expo-router';
import Constants from 'expo-constants';
import { addDays, diffDays, type Occurrence } from '@core';
import { AppDialog, DialogCopy, DialogSummary, type AppDialogContent } from '@/components/AppDialog';
import { Avatar, AvatarEditor } from '@/components/Avatar';
import { DecorativeBackdrop } from '@/components/DecorativeBackdrop';
import { useFeedback } from '@/components/Feedback';
import { HeroCard } from '@/components/HeroCard';
import { CircleIconButton, PanelList, PanelRow, PanelSection, type PanelIcon } from '@/components/Panel';
import { buildRhythmDays, RhythmPlot } from '@/components/RhythmPlot';
import { Sheet } from '@/components/Sheet';
import { TrialDialog } from '@/components/TrialDialog';
import { TrialStatus } from '@/components/TrialStatus';
import { useLocale, usesChineseHolidaysByDefault } from '@/i18n';
import { alarmUiCopy } from '@/i18n/alarmUi';
import { planningMessages } from '@/i18n/planning';
import { commonCopy, settingsCopy } from '@/i18n/settings';
import { huaweiPopupCopy } from '@/i18n/support';
import { clockLabel } from '@/lib/clock';
import { dateLabel } from '@/lib/labels';
import { scheduleMessage, useFutureSchedule } from '@/scheduler/future';
import { exportCalendar } from '@/services/calendarExport';
import { useGroups } from '@/stores/groups';
import { gateway } from '@/gateway';
import type { AlarmPermissionStatus } from '@/gateway/types';
import { syncAll, useScheduleState } from '@/scheduler/sync';
import { todayISO } from '@/scheduler/materialize';
import { exportBackup, getRecoveryBackup, pickBackup, restoreBackup, type BackupFile } from '@/services/backup';
import { holidayInfo, refreshHolidays } from '@/services/holidays';
import {
  needsHuaweiPopupCheck,
  openAlarmPermissionSettings,
  openAppNotificationSettings,
  requestNotificationPermission,
  supportsFullScreenPermissionCheck,
  supportsNotificationPermissionPrompt,
} from '@/services/permissions';
import { checkUpdate, downloadAndInstall } from '@/services/updater';
import { usePrefs } from '@/stores/prefs';
import { rgba, THEME_COLORS, useTheme } from '@/theme';
import { scheduleRefresher } from '../modules/zf-alarm/src';
import { isAlarmKitAvailable } from '../modules/zf-alarm-ios/src';
import { getVersion, isUpdateSupported } from '../modules/zf-update/src';

const appearances = ['system', 'light', 'dark'] as const;
const android = Platform.OS === 'android';
const canUpdate = isUpdateSupported();
const canChooseAppLanguage = Platform.OS === 'ios' || (android && Number(Platform.Version) >= 33);

type SettingsCategory = 'reliability' | 'appearance' | 'data' | 'app';

export default function SettingsScreen() {
  const router = useRouter();
  const t = useTheme();
  const { width } = useWindowDimensions();
  const isWideSettings = width >= 820;
  const locale = useLocale();
  const common = commonCopy[locale];
  const copy = settingsCopy[locale];
  const huaweiPopup = huaweiPopupCopy[locale];
  const trialCopy = alarmUiCopy[locale].trial;
  const { common: planCommon, home: homeCopy, avatar: avatarCopy } = planningMessages[locale];
  const notify = useFeedback();
  const { groups, now, calendar, upcoming, state: schedule } = useFutureSchedule();
  const next = upcoming[0];
  const today = todayISO(new Date(now));
  const readiness = scheduleMessage(next, now, schedule);
  const [hasRecovery, setHasRecovery] = useState(false);
  const { themeIdx, setThemeIdx, mode, setMode, avatarImage } = usePrefs();
  const [permissions, setPermissions] = useState<AlarmPermissionStatus | null>(null);
  const [attemptedPermission, setAttemptedPermission] = useState(false);
  const [dialog, setDialog] = useState<AppDialogContent | 'permissions' | 'avatar' | 'trial' | null>(null);
  const [busy, setBusy] = useState(false);
  const [repickAfterDismiss, setRepickAfterDismiss] = useState(false);
  const [category, setCategory] = useState<SettingsCategory>('reliability');
  const pending = useRef(false);
  const holiday = holidayInfo();
  const exactAvailable = android || isAlarmKitAvailable();
  const authorized = permissions?.notifications && (!exactAvailable || permissions.exactAlarms);
  const needsAutomaticPermissions = permissions !== null &&
    (!authorized || (supportsFullScreenPermissionCheck && !permissions.fullScreen));
  const [version] = useState(() => {
    try {
      return canUpdate ? getVersion().versionName : Constants.expoConfig?.version;
    } catch {
      return Constants.expoConfig?.version;
    }
  });
  const close = () => setDialog(null);

  useFocusEffect(useCallback(() => {
    let active = true;
    const refresh = () => {
      void gateway.status().then(
        (value) => { if (active) setPermissions(value); },
        () => { if (active) setPermissions(null); },
      );
    };
    refresh();
    void getRecoveryBackup().then((value) => { if (active) setHasRecovery(!!value); }).catch(() => {});
    const sub = AppState.addEventListener('change', (state) => { if (state === 'active') refresh(); });
    return () => { active = false; sub.remove(); };
  }, []));

  const registeredCount = useMemo(
    () =>
      Object.values(schedule.entries).filter(
        (entry) => entry.delivery === 'system' || entry.delivery === 'notification',
      ).length,
    [schedule.entries],
  );

  const groupNames = useMemo(() => new Map(groups.map((group) => [group.id, group.name])), [groups]);

  const showHolidays =
    usesChineseHolidaysByDefault() ||
    groups.some((group) => group.holidayMode !== 'raw' && group.rule.kind !== 'customDates');

  const previewDaysCount = width >= 1060 ? 14 : 7;

  const previewOccurrence = useMemo<Occurrence>(() => {
    if (next) return next;
    return {
      groupId: '__preview__',
      date: addDays(today, 1),
      timeId: '__preview__',
      hour: 6,
      minute: 40,
      shiftName: locale === 'zh-CN' ? '早班' : 'Early',
      label: locale === 'zh-CN' ? '起床' : 'Wake up',
      reason: 'rule',
    };
  }, [next, today, locale]);

  const previewGroupNames = useMemo(() => {
    if (next) return groupNames;
    return new Map([['__preview__', locale === 'zh-CN' ? '轮班' : 'Shifts']]);
  }, [next, groupNames, locale]);

  const previewStatus = useMemo(
    () =>
      next
        ? readiness
        : ({
            title: locale === 'zh-CN' ? '已登记系统闹钟' : 'System alarm scheduled',
            tone: 'success',
          } as const),
    [next, readiness, locale],
  );

  const previewRhythmDays = useMemo(() => {
    if (groups.some((g) => g.enabled)) {
      return buildRhythmDays({
        groups,
        calendar,
        start: today,
        daysCount: previewDaysCount,
        showHolidays,
        locale,
      });
    }
    const pattern = [
      { work: true, hour: 6 + 40 / 60, zh: '早', en: 'AM' },
      { work: true, hour: 6 + 40 / 60, zh: '早', en: 'AM' },
      { work: true, hour: 17, zh: '晚', en: 'PM' },
      { work: true, hour: 17, zh: '晚', en: 'PM' },
      { work: false, zh: '休', en: 'Off' },
      { work: false, zh: '休', en: 'Off' },
    ] as const;
    return Array.from({ length: previewDaysCount }, (_, idx) => {
      const slot = pattern[(idx + 5) % pattern.length]!;
      return {
        date: addDays(today, idx),
        firstHour: slot.work ? slot.hour : undefined,
        shortLabel: locale === 'zh-CN' ? slot.zh : slot.en,
        work: slot.work,
        count: slot.work ? 1 : 0,
      };
    });
  }, [groups, calendar, today, previewDaysCount, showHolidays, locale]);

  function showError(title: string, reason: unknown, retry?: () => void) {
    const message = reason instanceof Error ? reason.message : String(reason);
    setDialog({
      title, icon: 'alert-circle-outline', layout: 'center', tone: 'error',
      children: <DialogCopy centered>{message}</DialogCopy>,
      ...(retry ? { confirm: common.retry, onConfirm: retry, cancel: true } : {}),
    });
  }

  async function run(failureTitle: string, operation: () => Promise<void>, retry?: () => void) {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    try {
      await operation();
    } catch (error) {
      showError(failureTitle, error, retry);
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }

  function checkVersion() {
    void run(copy.checkForUpdatesFailed, async () => {
      const result = await checkUpdate();
      if (result.status === 'error') throw new Error(copy.versionUnavailable);
      const current = result.current.versionName;
      if (result.status === 'up-to-date') {
        setDialog({
          title: copy.upToDate, layout: 'center', tone: 'success', icon: 'checkmark',
          children: <DialogCopy centered>{copy.usingVersion(current)}</DialogCopy>,
        });
        return;
      }
      const info = result.info;
      const install = () => void run(copy.updateFailed, async () => {
        await downloadAndInstall(info);
        close();
        notify(copy.apkDownloaded, copy.apkInstallInstructions, 'success', 'download-outline');
      }, install);
      setDialog({
        title: copy.updateAvailable, confirm: copy.downloadAndInstall, cancel: true, onConfirm: install,
        children: <VersionDetails current={current} next={info.versionName} notes={info.notes} />,
      });
    }, checkVersion);
  }

  function openPermissions() {
    setAttemptedPermission(false);
    setDialog('permissions');
    void gateway.status().then(setPermissions).catch(() => setPermissions(null));
  }

  const canRequest = !!permissions && !attemptedPermission && (
    android
      ? supportsNotificationPermissionPrompt && !permissions.notifications
      : !permissions.notifications || (exactAvailable && !permissions.exactAlarms)
  );

  function changePermissions() {
    if (authorized) { close(); return; }
    void run(copy.openAlarmPermissionsFailed, async () => {
      if (!permissions) {
        setPermissions(await gateway.status());
        return;
      }
      if (canRequest) {
        setAttemptedPermission(true);
        if (android) await requestNotificationPermission();
        else await gateway.requestPermissions();
        setPermissions(await gateway.status());
        await syncAll();
        return;
      }
      if (android && !permissions.exactAlarms) await openAlarmPermissionSettings('exact');
      else if (android) await openAppNotificationSettings();
      else await Linking.openSettings();
      close();
    }, openPermissions);
  }

  function confirmResync() {
    const resync = () => void run(copy.resyncFailed, async () => {
      await syncAll();
      close();
      const entries = Object.values(useScheduleState.getState().entries);
      const count = entries.filter((entry) => entry.delivery === 'system' || entry.delivery === 'notification').length;
      notify(copy.resynced, count ? copy.registeredAlerts(count) : copy.checkNextAlarm);
    }, resync);
    setDialog({
      title: copy.confirmResync, layout: 'center', icon: 'refresh-outline', confirm: copy.resyncAlarms, cancel: true,
      children: <DialogCopy centered>{copy.resyncExplanation}</DialogCopy>,
      onConfirm: resync,
    });
  }

  function showHolidaysDialog() {
    const refresh = () => void run(copy.holidayUpdateFailed, async () => {
      const added = await refreshHolidays();
      if (added) await syncAll();
      close();
      if (added) notify(copy.holidaysUpdated, copy.holidaysUpdatedDetail);
      else notify(copy.noNewHolidays, copy.noNewHolidaysDetail, 'accent', 'calendar-outline');
    }, refresh);
    setDialog({
      title: copy.chinesePublicHolidays, confirm: copy.checkNewYears, cancel: true, onConfirm: refresh,
      children: <>
        <DialogSummary value={holiday.years.join(' · ')} detail={copy.holidayCount(holiday.days)} />
        <DialogCopy>{copy.holidayExplanation}</DialogCopy>
      </>,
    });
  }

  function showExport() {
    const share = () => void run(copy.exportBackupFailed, async () => {
      await exportBackup(version);
      close();
    }, share);
    setDialog({
      title: copy.exportBackup, confirm: copy.createAndShare, cancel: true, onConfirm: share,
      children: <>
        <PanelList inset><PanelRow icon="document-text-outline" title={copy.jsonBackup}
          detail={copy.jsonBackupDetail} /></PanelList>
        <DialogCopy>{copy.shareBackupInstructions}</DialogCopy>
      </>,
    });
  }

  function previewRestore(name: string, backup: BackupFile) {
    const current = useGroups.getState().groups;
    const count = backup.groups.length;
    setDialog({
      title: copy.confirmRestore, layout: 'sheet', tone: 'warning', icon: 'download-outline',
      confirm: copy.confirmRestoreAction, cancel: true,
      children: <>
        <DialogCopy>{copy.recoveryCopyExplanation}</DialogCopy>
        <PanelList inset>
          <PanelRow icon="document-text-outline" title={name}
            detail={count ? copy.groupNames(backup.groups.map((group) => group.name)) : copy.emptySchedule} tone="warning" />
          <PanelRow icon="swap-horizontal-outline" title={copy.replaceGroups(current.length)}
            detail={copy.groupNames(current.map((group) => group.name))} divider />
        </PanelList>
      </>,
      onConfirm: () => void run(copy.restoreScheduleFailed, async () => {
        await restoreBackup(backup, version);
        setHasRecovery(true);
        try {
          await syncAll();
        } catch (error) {
          showError(copy.restoredButSyncFailed, error, confirmResync);
          return;
        }
        close();
        notify(copy.scheduleRestored, copy.groupsRestored(count));
      }),
    });
  }

  function selectBackup() {
    if (pending.current) return;
    close();
    void run(copy.importBackupFailed, async () => {
      const selection = await pickBackup();
      if (selection) previewRestore(selection.name, selection.backup);
    }, () => {
      if (android) selectBackup();
      else setRepickAfterDismiss(true);
    });
  }

  const permissionsLabel = permissions === null ? copy.checkNotificationsAndAlarms
    : needsAutomaticPermissions ? copy.checkMissingPermissions
    : needsHuaweiPopupCheck ? huaweiPopup.summary
    : exactAvailable ? copy.notificationsAndAlarmsEnabled : copy.notificationsEnabled;

  const lastSync = schedule.syncedAt ? new Date(schedule.syncedAt) : null;
  const resyncDetail = lastSync
    ? copy.lastSynced(clockLabel({ hour: lastSync.getHours(), minute: lastSync.getMinutes() }, locale))
    : copy.resyncDetail;

  const nextDayLabel = next
    ? diffDays(next.date, today) === 0
      ? planCommon.today
      : diffDays(next.date, today) === 1
        ? homeCopy.tomorrow
        : dateLabel(next.date, locale)
    : '';

  const summarySubtitle = next
    ? [
        `${copy.nextPrefix} · ${nextDayLabel} ${clockLabel(next, locale)}`,
        registeredCount > 0 ? copy.registeredSummary(registeredCount) : readiness.title,
      ].join(' · ')
    : copy.noUpcomingAlarm;

  const selectedThemeName = copy.swatchNames[themeIdx] ?? t.themeName;
  const trialRowDetail =
    locale === 'zh-CN' ? '30 秒后试响一次，锁屏观察效果' : trialCopy.instructions;

  const permissionStatusValue =
    permissions === null ? (
      common.needsCheck
    ) : needsAutomaticPermissions ? (
      common.needsPermission
    ) : needsHuaweiPopupCheck ? (
      huaweiPopup.manualCheck
    ) : (
      <View style={styles.inlineStatus}>
        <Ionicons name="checkmark-circle-outline" size={15} color={t.deep} />
        <Text style={[styles.inlineStatusText, { color: t.deep }]}>{copy.normal}</Text>
      </View>
    );

  const summaryCard = (
    <View style={[styles.profileCard, { backgroundColor: t.surface, boxShadow: t.cardShadow }]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={copy.homeAvatar}
        onPress={() => setDialog('avatar')}
        style={({ pressed }) => [pressed && { opacity: 0.85 }]}
      >
        {avatarImage ? (
          <Avatar image={avatarImage} size={56} />
        ) : (
          <LinearGradient
            colors={[t.heroStart, t.heroMid, t.heroEnd]}
            locations={[0, 0.42, 1]}
            start={{ x: 0.14, y: 0 }}
            end={{ x: 0.86, y: 1 }}
            style={styles.profileBadge}
          >
            <Ionicons name="sunny-outline" size={26} color="#FFFFFF" />
          </LinearGradient>
        )}
      </Pressable>
      <View style={styles.profileCopy}>
        <Text style={[styles.profileTitle, { color: t.text }]}>{common.appName}</Text>
        <Text style={[styles.profileSubtitle, { color: t.text2 }]}>{summarySubtitle}</Text>
      </View>
    </View>
  );

  const reliabilityRows = (
    <>
      <PanelRow
        icon="shield-checkmark-outline"
        title={copy.permissionsStatus}
        detail={permissionsLabel}
        value={permissionStatusValue}
        tone={needsAutomaticPermissions || needsHuaweiPopupCheck ? 'warning' : undefined}
        onPress={openPermissions}
      />
      {android ? (
        <PanelRow
          icon="battery-half-outline"
          title={copy.alarmSetup}
          detail={copy.alarmSetupDetail}
          onPress={() => router.push('/guide')}
          divider
        />
      ) : null}
      <PanelRow
        icon="play-outline"
        title={trialCopy.title}
        detail={trialRowDetail}
        onPress={() => setDialog('trial')}
        divider
      />
      <PanelRow
        icon="refresh-outline"
        title={copy.resyncAlarms}
        detail={resyncDetail}
        onPress={confirmResync}
        divider
      />
      {android && __DEV__ ? (
        <PanelRow
          icon="construct-outline"
          title={copy.registerRefresher}
          divider
          onPress={() => {
            try {
              scheduleRefresher(3, 30);
              notify(copy.refresherRegistered);
            } catch (error) {
              showError(copy.refresherFailed, error);
            }
          }}
        />
      ) : null}
    </>
  );

  const appearanceRows = (
    <>
      <View style={styles.controlBlock}>
        <Text style={[styles.controlTitle, { color: t.text }]}>{copy.appearanceMode}</Text>
        <View style={[styles.segment, { backgroundColor: t.fill }]}>
          {appearances.map((item) => {
            const selected = item === mode;
            return (
              <Pressable
                key={item}
                accessibilityRole="button"
                accessibilityState={{ selected }}
                onPress={() => setMode(item)}
                style={[
                  styles.segmentItem,
                  selected && { backgroundColor: t.surface, boxShadow: t.cardShadow },
                ]}
              >
                <Text style={[styles.segmentText, { color: selected ? t.text : t.text2 }]}>
                  {copy.appearances[item]}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      <View style={[styles.controlBlock, { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: t.line }]}>
        <View style={styles.swatchHeader}>
          <Text style={[styles.controlTitle, { color: t.text }]}>{copy.themeColor}</Text>
          <Text style={[styles.swatchCurrent, { color: t.text2 }]}>{selectedThemeName}</Text>
        </View>
        <View style={[styles.swatchRow, isWideSettings && styles.swatchRowWide]}>
          {THEME_COLORS.map((swatch, i) => {
            const selected = themeIdx === i;
            const name = copy.swatchNames[i] ?? swatch.name;
            const color = swatch[t.scheme];
            return (
              <Pressable
                key={swatch.name}
                accessibilityRole="button"
                accessibilityState={{ selected }}
                accessibilityLabel={copy.themeColorLabel(name)}
                onPress={() => {
                  setThemeIdx(i);
                  void syncAll().catch(() => {});
                }}
                style={({ pressed }) => [
                  styles.swatchRing,
                  selected && { borderColor: color, backgroundColor: t.surface },
                  pressed && { opacity: 0.8 },
                ]}
              >
                <View style={[styles.swatchFill, { backgroundColor: color }]} />
              </Pressable>
            );
          })}
        </View>
      </View>

      <PanelRow
        icon="image-outline"
        title={copy.homeAvatar}
        detail={avatarImage ? avatarCopy.custom : avatarCopy.default}
        value={<Avatar image={avatarImage} size={30} />}
        onPress={() => setDialog('avatar')}
        divider
      />
      <PanelRow
        icon="grid-outline"
        title={copy.widgets}
        detail={copy.widgetsDetail}
        divider
        onPress={() =>
          setDialog({
            title: copy.addWidget,
            children: <DialogCopy>{android ? copy.addWidgetAndroid : copy.addWidgetIos}</DialogCopy>,
          })
        }
      />
    </>
  );

  const dataRows = (
    <>
      <PanelRow
        icon="flag-outline"
        title={copy.chinesePublicHolidays}
        detail={copy.holidayCatalog(holiday.years.join(' / '))}
        value={<Text style={[styles.actionHint, { color: t.deep }]}>{copy.checkNewYears}</Text>}
        onPress={showHolidaysDialog}
      />
      <PanelRow
        icon="calendar-outline"
        title={copy.exportSchedule}
        detail={copy.exportScheduleDetail}
        divider
        onPress={() =>
          void run(copy.exportScheduleFailed, () => exportCalendar(useGroups.getState().groups, todayISO(), 30))
        }
      />
      <PanelRow
        icon="download-outline"
        title={copy.exportBackup}
        detail={copy.exportBackupDetail}
        onPress={showExport}
        divider
      />
      <PanelRow
        icon="cloud-upload-outline"
        title={copy.restoreBackup}
        detail={copy.restoreBackupDetail}
        onPress={selectBackup}
        divider
      />
      {hasRecovery ? (
        <PanelRow
          icon="arrow-undo-outline"
          title={copy.recoveryCopy}
          detail={copy.recoveryCopyDetail}
          divider
          onPress={() =>
            void run(copy.recoveryCopyFailed, async () => {
              const recovery = await getRecoveryBackup();
              if (recovery) previewRestore(copy.recoveryCopy, recovery);
            })
          }
        />
      ) : null}
    </>
  );

  const appRows = (
    <>
      <PanelRow
        icon="globe-outline"
        title={copy.appLanguage}
        detail={canChooseAppLanguage ? copy.appLanguageDetail : copy.deviceLanguageDetail}
        value={locale === 'zh-CN' ? '简体中文' : 'English'}
        onPress={canChooseAppLanguage ? () => void run(copy.openAppSettingsFailed, Linking.openSettings) : undefined}
      />
      <PanelRow
        icon="arrow-down-circle-outline"
        title={canUpdate ? copy.checkForUpdates : copy.appUpdates}
        detail={canUpdate ? (version ? `${copy.currentVersion} v${version}` : 'GitHub Releases') : copy.appUpdatesDetail}
        value={!canUpdate && version ? 'v' + version : undefined}
        onPress={canUpdate ? checkVersion : undefined}
        divider
      />
      <PanelRow
        icon="information-circle-outline"
        title={copy.aboutApp}
        detail={copy.aboutAppDetail}
        onPress={() => router.push('/about')}
        divider
      />
    </>
  );

  const sidebarItems: ReadonlyArray<{
    key: SettingsCategory | 'about';
    icon: PanelIcon;
    label: string;
  }> = [
    { key: 'reliability', icon: 'shield-outline', label: copy.alarmsAndReliability },
    { key: 'appearance', icon: 'color-palette-outline', label: copy.appearanceAndProfile },
    { key: 'data', icon: 'download-outline', label: copy.dataAndBackups },
    { key: 'app', icon: 'globe-outline', label: copy.app },
    { key: 'about', icon: 'information-circle-outline', label: copy.aboutApp },
  ];

  const categoryTitle =
    category === 'reliability'
      ? copy.alarmsAndReliability
      : category === 'appearance'
        ? copy.appearanceAndProfile
        : category === 'data'
          ? copy.dataAndBackups
          : copy.app;

  const dialogs = (
    <>
      {dialog === 'avatar' ? <AvatarEditor onClose={close} /> : null}
      {dialog === 'trial' ? <TrialDialog onClose={close} /> : null}
      {dialog === 'permissions' ? (
        <AppDialog
          title={copy.alarmPermissions}
          onClose={close}
          busy={busy}
          onConfirm={changePermissions}
          confirm={
            authorized
              ? common.done
              : !permissions
                ? copy.recheck
                : canRequest
                  ? copy.grantPermissions
                  : copy.openSystemSettings
          }
        >
          <PanelList inset>
            <PanelRow
              icon="notifications-outline"
              title={common.notifications}
              detail={copy.alarmNotificationsDetail}
              value={<PermissionBadge enabled={permissions?.notifications} />}
            />
            {exactAvailable ? (
              <PanelRow
                icon="alarm-outline"
                title={android ? common.exactAlarms : copy.alarmPermission}
                detail={copy.alarmTimingDetail}
                value={<PermissionBadge enabled={permissions?.exactAlarms} />}
                divider
              />
            ) : null}
            {supportsFullScreenPermissionCheck ? (
              <PanelRow
                icon="expand-outline"
                title={copy.fullScreenAlerts}
                value={<PermissionBadge enabled={permissions?.fullScreen} />}
                divider
                onPress={
                  permissions?.fullScreen === false
                    ? () =>
                        void run(copy.openFullScreenSettingsFailed, async () => {
                          await openAlarmPermissionSettings('fullScreen');
                          close();
                        })
                    : undefined
                }
              />
            ) : null}
            {needsHuaweiPopupCheck ? (
              <PanelRow
                icon="browsers-outline"
                title={huaweiPopup.title}
                detail={huaweiPopup.detail}
                value={huaweiPopup.manualCheck}
                tone="warning"
                onPress={() => void Linking.openSettings().catch(() =>
                  showError(copy.openAlarmPermissionsFailed, huaweiPopup.instructions),
                )}
                divider
              />
            ) : null}
          </PanelList>
          {needsHuaweiPopupCheck ? <DialogCopy>{huaweiPopup.instructions}</DialogCopy> : null}
          {permissions && !authorized ? (
            <DialogCopy>{canRequest ? copy.testAfterGrant : copy.grantInSystemSettings}</DialogCopy>
          ) : null}
        </AppDialog>
      ) : null}
      {dialog && typeof dialog === 'object' ? (
        <AppDialog
          {...dialog}
          onClose={close}
          busy={busy}
          visible={!repickAfterDismiss}
          onDismiss={
            repickAfterDismiss
              ? () => {
                  setRepickAfterDismiss(false);
                  selectBackup();
                }
              : undefined
          }
        />
      ) : null}
    </>
  );

  if (isWideSettings) {
    return (
      <DecorativeBackdrop>
        <SafeAreaView edges={['top', 'bottom', 'left', 'right']} style={styles.host}>
          <View style={styles.splitRoot} pointerEvents={busy ? 'none' : 'auto'}>
            <View
              style={[
                styles.sidebar,
                {
                  backgroundColor: rgba(t.surface, 0.72),
                  borderRightColor: t.line,
                },
              ]}
            >
              <View style={styles.sidebarHeader}>
                <CircleIconButton
                  icon="chevron-back"
                  accessibilityLabel={common.closePage(common.settings)}
                  onPress={() => router.back()}
                />
                <Text accessibilityRole="header" style={[styles.sidebarTitle, { color: t.text }]}>
                  {common.settings}
                </Text>
              </View>

              <View style={styles.sidebarNav}>
                {sidebarItems.map((item) => {
                  const active = item.key === category;
                  return (
                    <Pressable
                      key={item.key}
                      accessibilityRole="button"
                      accessibilityState={{ selected: active }}
                      onPress={() => {
                        if (item.key === 'about') {
                          router.push('/about');
                        } else {
                          setCategory(item.key);
                        }
                      }}
                      style={({ pressed }) => [
                        styles.sidebarItem,
                        active && { backgroundColor: t.primary },
                        !active && pressed && { backgroundColor: t.fill },
                      ]}
                    >
                      <View
                        style={[
                          styles.sidebarTile,
                          {
                            backgroundColor: active ? 'rgba(255,255,255,0.22)' : t.accentSoft,
                          },
                        ]}
                      >
                        <Ionicons name={item.icon} size={16} color={active ? '#FFFFFF' : t.deep} />
                      </View>
                      <Text
                        numberOfLines={1}
                        style={[styles.sidebarLabel, { color: active ? '#FFFFFF' : t.text }]}
                      >
                        {item.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            <ScrollView
              style={styles.detailScroll}
              contentContainerStyle={styles.detailContent}
              showsVerticalScrollIndicator={false}
            >
              <Text accessibilityRole="header" style={[styles.detailHeading, { color: t.text }]}>
                {categoryTitle}
              </Text>

              {category === 'reliability' ? (
                <>
                  {summaryCard}
                  <PanelList>{reliabilityRows}</PanelList>
                  <TrialStatus />
                </>
              ) : null}

              {category === 'appearance' ? (
                <>
                  <PanelList>{appearanceRows}</PanelList>
                  <View style={styles.previewSection}>
                    <Text accessibilityRole="header" style={[styles.previewTitle, { color: t.text2 }]}>
                      {copy.preview}
                    </Text>
                    <View style={styles.previewGrid}>
                      <View style={styles.previewCol}>
                        <HeroCard
                          compact
                          timeSize={56}
                          dialSize={66}
                          first={previewOccurrence}
                          upcoming={[previewOccurrence]}
                          groupNames={previewGroupNames}
                          today={today}
                          now={now}
                          status={previewStatus}
                        />
                      </View>
                      <View
                        style={[
                          styles.previewCol,
                          styles.previewPlotCard,
                          { backgroundColor: t.surface, boxShadow: t.cardShadow },
                        ]}
                      >
                        <RhythmPlot
                          days={previewRhythmDays}
                          today={today}
                          nextDate={previewOccurrence.date}
                          withCard={false}
                        />
                      </View>
                    </View>
                  </View>
                </>
              ) : null}

              {category === 'data' ? <PanelList>{dataRows}</PanelList> : null}
              {category === 'app' ? <PanelList>{appRows}</PanelList> : null}
            </ScrollView>
          </View>
          {dialogs}
        </SafeAreaView>
      </DecorativeBackdrop>
    );
  }

  return (
    <Sheet title={common.settings} variant="page">
      <ScrollView
        contentContainerStyle={styles.container}
        showsVerticalScrollIndicator={false}
        pointerEvents={busy ? 'none' : 'auto'}
      >
        {summaryCard}

        <PanelSection title={copy.alarmsAndReliability}>{reliabilityRows}</PanelSection>

        <TrialStatus />

        <PanelSection title={copy.appearanceAndProfile}>{appearanceRows}</PanelSection>

        <PanelSection title={copy.dataAndBackups}>{dataRows}</PanelSection>

        <PanelSection title={copy.app}>{appRows}</PanelSection>
      </ScrollView>
      {dialogs}
    </Sheet>
  );
}

function PermissionBadge({ enabled }: { enabled?: boolean }) {
  const { panel: p } = useTheme();
  const common = commonCopy[useLocale()];
  return (
    <View style={[styles.permission, { backgroundColor: enabled ? p.successSoft : p.warningSoft }]}>
      <Ionicons name={enabled ? 'checkmark' : 'information-circle-outline'} size={13} color={enabled ? p.success : p.warning} />
      <Text style={[styles.permissionLabel, { color: enabled ? p.success : p.warning }]}>
        {enabled === undefined ? common.needsCheck : enabled ? common.enabled : common.needsPermission}
      </Text>
    </View>
  );
}

function VersionDetails({ current, next, notes }: { current: string; next: string; notes: string }) {
  const t = useTheme();
  const copy = settingsCopy[useLocale()];
  return (
    <>
      <LinearGradient
        colors={[t.panel.raised, t.accentSoft]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={[styles.versions, { borderColor: t.heroBorder }]}
      >
        <View style={styles.version}>
          <DialogCopy centered>{copy.currentVersion}</DialogCopy>
          <Text style={[styles.versionNumber, { color: t.text }]}>{'v' + current}</Text>
        </View>
        <Ionicons name="arrow-forward" color={t.panel.accent} size={18} />
        <View style={styles.version}>
          <DialogCopy centered>{copy.newVersion}</DialogCopy>
          <Text style={[styles.versionNumber, { color: t.panel.accent }]}>{'v' + next}</Text>
        </View>
      </LinearGradient>
      {notes.trim() ? (
        <PanelList inset>
          <PanelRow icon="list-outline" title={copy.releaseNotes} detail={notes.trim()} />
        </PanelList>
      ) : null}
      <DialogCopy>{copy.systemInstallerInstructions}</DialogCopy>
    </>
  );
}

const styles = StyleSheet.create({
  host: { flex: 1 },
  container: {
    width: '100%',
    maxWidth: 640,
    alignSelf: 'center',
    paddingHorizontal: 18,
    paddingTop: 6,
    paddingBottom: 30,
    gap: 14,
  },
  profileCard: {
    borderRadius: 24,
    padding: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  profileBadge: {
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
  },
  profileCopy: { flex: 1, minWidth: 0 },
  profileTitle: { fontSize: 18, fontWeight: '800', letterSpacing: -0.2 },
  profileSubtitle: { fontSize: 12.5, fontWeight: '600', marginTop: 3, lineHeight: 18 },
  inlineStatus: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  inlineStatusText: { fontSize: 13, fontWeight: '700' },
  actionHint: { fontSize: 13, fontWeight: '700' },
  controlBlock: {
    paddingHorizontal: 14,
    paddingVertical: 12,
    gap: 10,
  },
  controlTitle: { fontSize: 15, fontWeight: '700' },
  segment: {
    flexDirection: 'row',
    borderRadius: 14,
    padding: 3,
    gap: 3,
  },
  segmentItem: {
    flex: 1,
    minHeight: 36,
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: 8,
    paddingHorizontal: 6,
    borderRadius: 11,
  },
  segmentText: { textAlign: 'center', fontSize: 13, fontWeight: '700' },
  swatchHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  swatchCurrent: { fontSize: 13, fontWeight: '600' },
  swatchRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 8,
  },
  swatchRowWide: {
    gap: 12,
  },
  swatchRing: {
    width: 43,
    height: 43,
    borderRadius: 21.5,
    borderWidth: 2,
    borderColor: 'transparent',
    padding: 2.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  swatchFill: {
    width: 34,
    height: 34,
    borderRadius: 17,
  },
  splitRoot: {
    flex: 1,
    flexDirection: 'row',
  },
  sidebar: {
    width: 292,
    borderRightWidth: StyleSheet.hairlineWidth,
    padding: 16,
    gap: 12,
  },
  sidebarHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 2,
    paddingBottom: 4,
  },
  sidebarTitle: {
    fontSize: 24,
    fontWeight: '800',
    letterSpacing: -0.3,
  },
  sidebarNav: {
    gap: 4,
  },
  sidebarItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 11,
    paddingHorizontal: 12,
    borderRadius: 14,
  },
  sidebarTile: {
    width: 30,
    height: 30,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sidebarLabel: {
    flex: 1,
    fontSize: 14.5,
    fontWeight: '700',
  },
  detailScroll: {
    flex: 1,
  },
  detailContent: {
    paddingHorizontal: 28,
    paddingVertical: 18,
    paddingBottom: 32,
    gap: 16,
  },
  detailHeading: {
    fontSize: 22,
    fontWeight: '800',
    letterSpacing: -0.3,
  },
  previewSection: {
    gap: 8,
  },
  previewTitle: {
    fontSize: 13,
    fontWeight: '700',
    paddingHorizontal: 4,
  },
  previewGrid: {
    flexDirection: 'row',
    alignItems: 'stretch',
    gap: 16,
  },
  previewCol: {
    flex: 1,
    minWidth: 0,
  },
  previewPlotCard: {
    borderRadius: 24,
    padding: 16,
    justifyContent: 'center',
  },
  permission: {
    flexDirection: 'row',
    gap: 3,
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 18,
  },
  permissionLabel: { fontSize: 11.5, fontWeight: '700' },
  versions: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 18,
    borderWidth: 1,
    paddingVertical: 13,
    gap: 4,
  },
  version: { flex: 1, alignItems: 'center', gap: 2 },
  versionNumber: { fontSize: 21, fontWeight: '800', fontVariant: ['tabular-nums'] },
});
