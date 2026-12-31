import { useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { ProgressRing } from '@/components/ArcRing';
import { useLocale } from '@/i18n';
import { alarmUiCopy } from '@/i18n/alarmUi';
import { commonCopy } from '@/i18n/settings';
import { clockLabel, useClock } from '@/lib/clock';
import { cancelTestRing, scheduleTestRing, useScheduleState } from '@/scheduler/sync';
import { requestAlarmPermissions } from '@/services/permissions';
import { useTheme } from '@/theme';
import { AppDialog, DialogCopy } from './AppDialog';
import { useFeedback } from './Feedback';

/**
 * v17 锁屏试响抽屉:
 * - 居中倒计时圆环(未开始显示 30 秒,启动后实时倒数)
 * - 胶囊按钮(安排试响 / 取消试响) + 底部文字链接「预览应用内响铃界面」
 */
export function TrialDialog({ onClose }: { onClose: () => void }) {
  const router = useRouter();
  const t = useTheme();
  const locale = useLocale();
  const copy = alarmUiCopy[locale].trial;
  const ringCopy = alarmUiCopy[locale].ring;
  const notify = useFeedback();
  const trial = useScheduleState((state) => state.trial);
  const now = useClock(trial ? 1000 : null);
  const [busy, setBusy] = useState(false);
  const scheduling = useRef(false);
  const [previewing, setPreviewing] = useState(false);
  const [error, setError] = useState<string>();

  const remaining = trial ? Math.max(0, Math.ceil((trial.epochMs - now) / 1000)) : 30;
  const activeTrial = Boolean(trial && remaining > 0);
  const progress = activeTrial ? remaining / 30 : 1;
  const scheduledClock = trial
    ? clockLabel({ hour: new Date(trial.epochMs).getHours(), minute: new Date(trial.epochMs).getMinutes() }, locale)
    : undefined;

  function openPreview() {
    onClose();
    router.push({ pathname: '/ring', params: { preview: '1' } });
  }

  async function schedule() {
    if (scheduling.current) return;
    scheduling.current = true;
    setBusy(true);
    setError(undefined);
    try {
      await requestAlarmPermissions();
      await scheduleTestRing();
      notify(copy.scheduled, copy.lockToCheck);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : copy.checkPermissions);
    } finally {
      scheduling.current = false;
      setBusy(false);
    }
  }

  async function cancelActive() {
    if (!trial || busy) return;
    setBusy(true);
    try {
      await cancelTestRing(trial.id);
      notify(copy.canceled);
      onClose();
    } catch {
      notify(copy.cancelFailed, copy.tryAgain, 'error', 'alert-circle-outline');
    } finally {
      setBusy(false);
    }
  }

  if (error) {
    return (
      <AppDialog
        title={copy.scheduleFailed}
        icon="alert-circle-outline"
        tone="error"
        layout="center"
        confirm={commonCopy[locale].retry}
        cancel
        onClose={onClose}
        onConfirm={() => void schedule()}
      >
        <DialogCopy centered>{error}</DialogCopy>
      </AppDialog>
    );
  }

  return (
    <AppDialog
      title={copy.title}
      confirm={activeTrial ? ringCopy.goLock : copy.schedule}
      cancel
      cancelLabel={activeTrial ? copy.cancel : commonCopy[locale].cancel}
      onClose={() => {
        if (activeTrial) void cancelActive();
        else onClose();
      }}
      busy={busy}
      visible={!previewing}
      onDismiss={previewing ? openPreview : undefined}
      onConfirm={() => {
        if (activeTrial) onClose();
        else void schedule();
      }}
    >
      <View style={styles.ringWrap}>
        <ProgressRing
          progress={progress}
          size={164}
          strokeWidth={10}
          valueText={String(remaining)}
          captionText={ringCopy.secondsUnit}
        />
        <Text style={[styles.heading, { color: t.text }]}>
          {activeTrial && scheduledClock ? copy.atTime(scheduledClock) : copy.countdownStarts}
        </Text>
        <DialogCopy centered>{copy.instructions}</DialogCopy>
      </View>

      <Pressable
        disabled={busy}
        accessibilityRole="button"
        onPress={() => {
          if (Platform.OS === 'ios') setPreviewing(true);
          else openPreview();
        }}
        style={({ pressed }) => [styles.previewBtn, pressed && { opacity: 0.65 }]}
      >
        <Text style={[styles.previewText, { color: t.deep }]}>{copy.preview}</Text>
      </Pressable>
    </AppDialog>
  );
}

const styles = StyleSheet.create({
  ringWrap: {
    alignItems: 'center',
    gap: 8,
    paddingVertical: 6,
  },
  heading: {
    fontSize: 16,
    fontWeight: '800',
    marginTop: 4,
  },
  previewBtn: {
    alignSelf: 'center',
    paddingVertical: 6,
    paddingHorizontal: 12,
  },
  previewText: {
    fontSize: 13.5,
    fontWeight: '700',
  },
});
