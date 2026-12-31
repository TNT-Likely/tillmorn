import { useCallback, useState } from 'react';
import { AppState, Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useFocusEffect } from 'expo-router';
import { AppDialog, DialogCopy } from '@/components/AppDialog';
import { PanelList, PanelRow, PanelSection } from '@/components/Panel';
import { Sheet } from '@/components/Sheet';
import { TrialDialog } from '@/components/TrialDialog';
import { TrialStatus } from '@/components/TrialStatus';
import { useLocale } from '@/i18n';
import { commonCopy } from '@/i18n/settings';
import { guideCopy, huaweiPopupCopy } from '@/i18n/support';
import { useTheme } from '@/theme';
import { gateway } from '@/gateway';
import type { AlarmPermissionStatus } from '@/gateway/types';
import {
  needsHuaweiPopupCheck,
  openAlarmPermissionSettings,
  openAppNotificationSettings,
  requestNotificationPermission,
  supportsFullScreenPermissionCheck,
  supportsNotificationPermissionPrompt,
} from '@/services/permissions';
import { isIgnoringBatteryOptimizations, requestIgnoreBatteryOptimization } from '@/services/battery';

export default function GuideScreen() {
  const t = useTheme();
  const locale = useLocale();
  const common = commonCopy[locale];
  const copy = guideCopy[locale];
  const huaweiPopup = huaweiPopupCopy[locale];
  const p = t.panel;
  const [permissions, setPermissions] = useState<AlarmPermissionStatus | null>(null);
  const permission = permissions?.notifications;
  const [battery, setBattery] = useState(isIgnoringBatteryOptimizations);
  const [dialog, setDialog] = useState<'notifications' | 'test' | null>(null);
  const [error, setError] = useState('');
  const [attemptedPermission, setAttemptedPermission] = useState(false);
  const close = () => { setError(''); setDialog(null); };

  const refresh = useCallback(() => {
    setBattery(isIgnoringBatteryOptimizations());
    void gateway.status().then(setPermissions, () => setPermissions(null));
  }, []);

  useFocusEffect(useCallback(() => {
    refresh();
    const sub = AppState.addEventListener('change', (state) => { if (state === 'active') refresh(); });
    return () => sub.remove();
  }, [refresh]));

  async function openSettings() {
    try {
      await openAppNotificationSettings();
      close();
    } catch {
      setError(copy.openNotificationSettingsFailed);
    }
  }

  function requestPermission() {
    if (!supportsNotificationPermissionPrompt || attemptedPermission) {
      void openSettings();
      return;
    }
    setAttemptedPermission(true);
    void requestNotificationPermission().then(refresh);
  }

  const checks = [
    Boolean(permissions?.notifications),
    Boolean(permissions?.exactAlarms),
    ...(supportsFullScreenPermissionCheck ? [Boolean(permissions?.fullScreen)] : []),
    Boolean(battery),
  ];
  const readyCount = checks.filter(Boolean).length;
  const missingCount = checks.length - readyCount;

  const fullScreenDetail =
    locale === 'zh-CN' ? '锁屏时全屏显示响铃界面' : 'Show full-screen alarm UI on lock screen';

  return (
    <Sheet title={copy.title} variant="page">
      <ScrollView contentContainerStyle={styles.container} showsVerticalScrollIndicator={false}>
        <View style={[styles.heroOuter, { boxShadow: t.heroShadow }]}>
          <LinearGradient
            colors={[t.heroStart, t.heroMid, t.heroEnd]}
            locations={[0, 0.42, 1]}
            start={{ x: 0.14, y: 0 }}
            end={{ x: 0.86, y: 1 }}
            style={styles.hero}
          >
            <View
              pointerEvents="none"
              accessibilityElementsHidden
              importantForAccessibility="no-hide-descendants"
              style={[
                styles.heroGlow,
                {
                  backgroundImage:
                    'radial-gradient(circle, rgba(255,255,255,0.50) 0%, rgba(255,255,255,0.16) 34%, transparent 66%)',
                },
              ]}
            />
            <Text style={styles.heroKicker}>{copy.lockScreenCheck}</Text>
            <Text accessibilityRole="header" style={styles.heroTitle}>
              {copy.readinessSummary(readyCount, missingCount)}
            </Text>
            <Text style={styles.heroDetail}>{copy.lockScreenCheckDetail}</Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={copy.startTest}
              onPress={() => setDialog('test')}
              style={({ pressed }) => [styles.heroCta, pressed && { opacity: 0.85 }]}
            >
              <Ionicons name="play" size={14} color={t.deep} />
              <Text style={[styles.heroCtaLabel, { color: t.deep }]}>{copy.startTest}</Text>
            </Pressable>
          </LinearGradient>
        </View>

        <PanelList>
          <PanelRow
            icon="notifications-outline"
            title={common.notifications}
            detail={copy.allowAlarmNotifications}
            value={
              permission === true ? (
                <ReadyStatus label={common.enabled} />
              ) : permission === false ? (
                copy.goEnable
              ) : (
                common.needsCheck
              )
            }
            tone={permission === false ? 'warning' : undefined}
            onPress={permission ? undefined : requestPermission}
          />
          <PanelRow
            icon="alarm-outline"
            title={common.exactAlarms}
            detail={copy.allowExactAlarms}
            value={
              permissions ? (
                permissions.exactAlarms ? (
                  <ReadyStatus label={common.enabled} />
                ) : (
                  copy.goEnable
                )
              ) : (
                common.needsCheck
              )
            }
            tone={permissions?.exactAlarms === false ? 'warning' : undefined}
            onPress={
              permissions?.exactAlarms === false
                ? () =>
                    void openAlarmPermissionSettings('exact').catch(() =>
                      setError(copy.openExactAlarmSettingsFailed),
                    )
                : undefined
            }
            divider
          />
          {supportsFullScreenPermissionCheck ? (
            <PanelRow
              icon="lock-closed-outline"
              title={copy.fullScreen}
              detail={fullScreenDetail}
              value={
                permissions ? (
                  permissions.fullScreen ? (
                    <ReadyStatus label={common.enabled} />
                  ) : (
                    copy.goEnable
                  )
                ) : (
                  common.needsCheck
                )
              }
              tone={permissions?.fullScreen === false ? 'warning' : undefined}
              onPress={
                permissions?.fullScreen === false
                  ? () =>
                      void openAlarmPermissionSettings('fullScreen').catch(() =>
                        setError(copy.openFullScreenSettingsFailed),
                      )
                  : undefined
              }
              divider
            />
          ) : null}
          {needsHuaweiPopupCheck ? (
            <PanelRow
              icon="browsers-outline"
              title={huaweiPopup.title}
              detail={huaweiPopup.instructions}
              value={huaweiPopup.manualCheck}
              onPress={() => void Linking.openSettings().catch(() => setError(huaweiPopup.instructions))}
              divider
            />
          ) : null}
          <PanelRow
            icon="battery-half-outline"
            title={copy.batteryOptimization}
            detail={copy.batteryOptimizationDetail}
            value={battery ? <ReadyStatus label={copy.batteryExempt} /> : copy.goEnable}
            tone={battery ? undefined : 'warning'}
            onPress={
              battery
                ? undefined
                : () => {
                    try {
                      requestIgnoreBatteryOptimization();
                      setBattery(isIgnoringBatteryOptimizations());
                    } catch {
                      setError(copy.openBatterySettingsFailed);
                    }
                  }
            }
            divider
          />
        </PanelList>

        <TrialStatus />

        <PanelSection title={copy.vendorSettings}>
          {copy.vendors.map((item, index) => (
            <PanelRow
              key={item.name}
              icon="phone-portrait-outline"
              title={item.name}
              detail={item.detail}
              divider={index > 0}
            />
          ))}
          <PanelRow
            icon="notifications-outline"
            title={copy.alarmNotifications}
            detail={copy.alarmNotificationsDetail}
            onPress={() => setDialog('notifications')}
            divider
          />
        </PanelSection>
      </ScrollView>

      {dialog === 'test' ? <TrialDialog onClose={close} /> : null}
      {dialog === 'notifications' ? (
        <AppDialog
          title={copy.alarmNotifications}
          confirm={copy.openNotificationSettings}
          onClose={close}
          onConfirm={() => void openSettings()}
        >
          <DialogCopy>{copy.notificationInstructions}</DialogCopy>
          <PanelList inset>
            <PanelRow icon="notifications-outline" title={copy.allowNotifications} detail={copy.allowNotificationsDetail} />
            <PanelRow icon="lock-closed-outline" title={copy.lockScreenNotifications} detail={copy.lockScreenNotificationsDetail} divider />
            <PanelRow icon="browsers-outline" title={copy.banners} detail={copy.bannersDetail} divider />
          </PanelList>
          {error ? <Text accessibilityLiveRegion="polite" style={{ color: p.danger }}>{error}</Text> : null}
        </AppDialog>
      ) : null}
      {error && dialog !== 'notifications' ? (
        <AppDialog
          title={copy.openSettingsFailed}
          icon="alert-circle-outline"
          tone="error"
          layout="center"
          onClose={() => setError('')}
        >
          <DialogCopy centered>{error}</DialogCopy>
        </AppDialog>
      ) : null}
    </Sheet>
  );
}

function ReadyStatus({ label }: { label: string }) {
  const t = useTheme();
  return (
    <View style={styles.readyStatus}>
      <Ionicons name="checkmark-circle-outline" size={15} color={t.deep} />
      <Text style={[styles.readyStatusText, { color: t.deep }]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    width: '100%',
    maxWidth: 680,
    alignSelf: 'center',
    paddingHorizontal: 18,
    paddingTop: 6,
    paddingBottom: 34,
    gap: 14,
  },
  heroOuter: {
    borderRadius: 28,
  },
  hero: {
    borderRadius: 28,
    paddingHorizontal: 20,
    paddingVertical: 18,
    overflow: 'hidden',
  },
  heroGlow: {
    position: 'absolute',
    right: -80,
    bottom: -110,
    width: 280,
    height: 280,
    borderRadius: 140,
  },
  heroKicker: {
    color: 'rgba(255,255,255,0.85)',
    fontSize: 13,
    fontWeight: '700',
  },
  heroTitle: {
    color: '#FFFFFF',
    fontSize: 22,
    fontWeight: '800',
    marginTop: 8,
    lineHeight: 29,
    letterSpacing: -0.2,
  },
  heroDetail: {
    color: 'rgba(255,255,255,0.85)',
    fontSize: 13,
    fontWeight: '600',
    marginTop: 8,
    lineHeight: 20,
  },
  heroCta: {
    marginTop: 14,
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: 38,
    paddingHorizontal: 16,
    borderRadius: 20,
    backgroundColor: '#FFFFFF',
  },
  heroCtaLabel: {
    fontSize: 14,
    fontWeight: '800',
  },
  readyStatus: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  readyStatusText: {
    fontSize: 13,
    fontWeight: '700',
  },
});
