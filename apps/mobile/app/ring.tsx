import { useRef, useState } from 'react';
import {
  Animated,
  PanResponder,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { expandGroups, occurrenceEpoch } from '@core';
import { useFeedback } from '@/components/Feedback';
import { formattingLocale, useLocale } from '@/i18n';
import { alarmUiCopy } from '@/i18n/alarmUi';
import { clockLabel } from '@/lib/clock';
import { alarmId } from '@/scheduler/materialize';
import { snooze } from '@/scheduler/sync';
import { getHolidayCalendar } from '@/services/holidays';
import { gateway } from '@/gateway';
import { useGroups } from '@/stores/groups';
import { useTheme } from '@/theme';

const SNOOZE_MINUTES = 9;
const TRACK_PADDING = 6;
const TRACK_BORDER = 1;
const KNOB_SIZE = 56;
const STOP_THRESHOLD = 0.72;

function SlideToStop({
  label,
  accessibilityLabel,
  iconColor,
  disabled,
  onStop,
}: {
  label: string;
  accessibilityLabel: string;
  iconColor: string;
  disabled: boolean;
  onStop: () => Promise<boolean>;
}) {
  const [trackWidth, setTrackWidth] = useState(0);
  const maxTravel = Math.max(0, trackWidth - KNOB_SIZE - TRACK_PADDING * 2 - TRACK_BORDER * 2);

  const dragX = useRef(new Animated.Value(0)).current;
  const maxTravelRef = useRef(maxTravel);
  const disabledRef = useRef(disabled);
  const onStopRef = useRef(onStop);
  const completedRef = useRef(false);

  maxTravelRef.current = maxTravel;
  disabledRef.current = disabled;
  onStopRef.current = onStop;

  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => !disabledRef.current && !completedRef.current,
      onMoveShouldSetPanResponder: (_, gesture) =>
        !disabledRef.current && !completedRef.current && Math.abs(gesture.dx) > 2,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: () => {
        dragX.stopAnimation();
      },
      onPanResponderMove: (_, gesture) => {
        if (disabledRef.current || completedRef.current) return;
        const limit = maxTravelRef.current;
        if (limit <= 0) return;
        dragX.setValue(Math.max(0, Math.min(gesture.dx, limit)));
      },
      onPanResponderRelease: (_, gesture) => {
        if (disabledRef.current || completedRef.current) return;
        const limit = maxTravelRef.current;
        const clamped = limit > 0 ? Math.max(0, Math.min(gesture.dx, limit)) : 0;

        if (limit > 0 && clamped >= limit * STOP_THRESHOLD) {
          completedRef.current = true;
          Animated.timing(dragX, {
            toValue: limit,
            duration: 120,
            useNativeDriver: true,
          }).start();
          void onStopRef.current().then((ok) => {
            if (!ok) {
              completedRef.current = false;
              Animated.spring(dragX, {
                toValue: 0,
                bounciness: 5,
                speed: 14,
                useNativeDriver: true,
              }).start();
            }
          });
          return;
        }

        if (limit > 0 && Math.abs(gesture.dx) < 6 && Math.abs(gesture.dy) < 6) {
          Animated.sequence([
            Animated.timing(dragX, {
              toValue: Math.min(26, limit * 0.14),
              duration: 130,
              useNativeDriver: true,
            }),
            Animated.spring(dragX, {
              toValue: 0,
              bounciness: 7,
              speed: 12,
              useNativeDriver: true,
            }),
          ]).start();
          return;
        }

        Animated.spring(dragX, {
          toValue: 0,
          bounciness: 5,
          speed: 14,
          useNativeDriver: true,
        }).start();
      },
      onPanResponderTerminate: () => {
        if (completedRef.current) return;
        Animated.spring(dragX, {
          toValue: 0,
          bounciness: 5,
          speed: 14,
          useNativeDriver: true,
        }).start();
      },
    }),
  ).current;

  const safeTravel = Math.max(1, maxTravel);
  const labelOpacity = dragX.interpolate({
    inputRange: [0, safeTravel * 0.55],
    outputRange: [1, 0],
    extrapolate: 'clamp',
  });

  const triggerAccessibleStop = () => {
    if (disabledRef.current || completedRef.current) return;
    void onStopRef.current();
  };

  return (
    <View
      accessible
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityHint={label}
      accessibilityState={{ disabled }}
      onAccessibilityTap={triggerAccessibleStop}
      accessibilityActions={[{ name: 'activate', label: accessibilityLabel }]}
      onAccessibilityAction={(event) => {
        if (event.nativeEvent.actionName === 'activate') triggerAccessibleStop();
      }}
      onLayout={(event) => setTrackWidth(event.nativeEvent.layout.width)}
      style={[styles.sliderTrack, disabled && styles.disabled]}
      {...panResponder.panHandlers}
    >
      <View
        pointerEvents="none"
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        style={styles.sliderLabelWrap}
      >
        <Animated.Text numberOfLines={1} style={[styles.sliderLabel, { opacity: labelOpacity }]}>
          {label}
        </Animated.Text>
      </View>
      <Animated.View
        pointerEvents="none"
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        style={[styles.sliderKnob, { transform: [{ translateX: dragX }] }]}
      >
        <Ionicons name="sunny-outline" size={22} color={iconColor} />
      </Animated.View>
    </View>
  );
}

export default function RingScreen() {
  const router = useRouter();
  const t = useTheme();
  const locale = useLocale();
  const copy = alarmUiCopy[locale].ring;
  const notify = useFeedback();
  const { top, bottom, left, right } = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const params = useLocalSearchParams<{ timeLabel?: string; title?: string; alarmId?: string; preview?: string }>();
  const preview = params.preview === '1';
  const [state, setState] = useState<'ringing' | 'snoozed' | 'closed'>('ringing');
  const [initial] = useState(() => new Date());
  const [delay, setDelay] = useState(0);
  const [busy, setBusy] = useState(false);

  const groups = useGroups((snapshot) => snapshot.groups);
  const alarmDate = typeof params.alarmId === 'string' ? params.alarmId.slice(-10) : '';
  const dayAlarms = /^\d{4}-\d{2}-\d{2}$/.test(alarmDate) && Number.isFinite(Date.parse(alarmDate))
    ? expandGroups(groups, getHolidayCalendar(), alarmDate, 1)
    : [];
  const occurrence = dayAlarms.find((item) => alarmId(item) === params.alarmId);
  const groupName = groups.find((group) => group.id === occurrence?.groupId)?.name;
  const followUp = occurrence && dayAlarms.find((item) =>
    item.groupId === occurrence.groupId &&
    occurrenceEpoch(item) > Math.max(occurrenceEpoch(occurrence), initial.getTime()),
  );

  const scheduledEpoch = occurrence && occurrenceEpoch(occurrence);
  const demoTime = new Date(initial);
  demoTime.setHours(6, 40, 0, 0);
  const displayDate = new Date(
    state === 'ringing'
      ? scheduledEpoch ?? (preview ? demoTime.getTime() : initial.getTime())
      : initial.getTime() + delay * 60_000,
  );
  // Notification payloads retain the wall time as HH:mm, even when the device uses AM/PM.
  const storedTime = /^([01]?\d|2[0-3]):([0-5]\d)$/.exec(params.timeLabel ?? '');
  const time = storedTime && !preview && state === 'ringing'
    ? clockLabel({ hour: Number(storedTime[1]), minute: Number(storedTime[2]) }, locale)
    : clockLabel({ hour: displayDate.getHours(), minute: displayDate.getMinutes() }, locale);
  const alarmTitle = params.title || groupName || copy.alarm;
  const alarmLabel = [occurrence?.shiftName, occurrence?.label].filter(Boolean).join(' · ')
    || (preview && !occurrence ? copy.previewSample : alarmTitle);
  const nextTime = followUp
    ? clockLabel(followUp, locale)
    : preview && !occurrence ? clockLabel({ hour: 6, minute: 50 }, locale) : undefined;
  const dateText = displayDate.toLocaleDateString(formattingLocale(locale), {
    month: 'long',
    day: 'numeric',
    weekday: 'short',
    calendar: 'gregory',
  });
  const caption = state === 'snoozed' ? copy.snoozed(SNOOZE_MINUTES) : [
    preview ? copy.previewDetail : undefined,
    groupName && groupName !== alarmLabel ? groupName : preview && !occurrence ? copy.previewSchedule : undefined,
    nextTime ? copy.ringsAgain(nextTime) : undefined,
  ].filter(Boolean).join(' · ') || copy.notification;

  const close = () => {
    if (preview) router.back();
    else router.dismissAll();
  };

  const respond = async (later: boolean): Promise<boolean> => {
    if (busy) return false;
    setBusy(true);
    try {
      if (later && !preview) await snooze(SNOOZE_MINUTES, alarmTitle);
      if (!preview && params.alarmId) await gateway.cancel([params.alarmId]);
      if (later) setDelay(SNOOZE_MINUTES);
      setState(later ? 'snoozed' : 'closed');
      return true;
    } catch {
      notify(later ? copy.snoozeFailed : copy.stopFailed, copy.checkPermissions, 'error', 'alert-circle-outline');
      return false;
    } finally {
      setBusy(false);
    }
  };

  const compactHeight = height < 520;
  const paddingTop = compactHeight
    ? top + 12
    : Math.max(top + 24, Math.min(Math.round(height * 0.13), 180));
  const paddingBottom = compactHeight ? Math.max(bottom + 12, 16) : Math.max(bottom + 20, 40);

  return (
    <LinearGradient
      colors={[...t.ringGradient]}
      locations={[0, 0.42, 0.68, 1]}
      start={{ x: 0.5, y: 0 }}
      end={{ x: 0.5, y: 1 }}
      style={[styles.screen, { backgroundColor: t.ringGradient[0] }]}
    >
      <StatusBar style="light" />
      <View
        pointerEvents="none"
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        style={styles.sunGlow}
      />

      <View
        style={[
          styles.root,
          {
            paddingTop,
            paddingBottom,
            paddingLeft: left + 22,
            paddingRight: right + 22,
          },
        ]}
      >
        <View style={[styles.heroArea, state === 'closed' && styles.heroAreaCentered]}>
          {state === 'closed' ? (
            <>
              <View style={styles.closedMark}>
                <Ionicons name="checkmark" size={32} color="#FFFFFF" />
              </View>
              <Text style={styles.closedTitle}>{copy.stopped}</Text>
              <Text style={styles.caption}>{preview ? copy.previewTitle : alarmLabel}</Text>
            </>
          ) : (
            <>
              <Text style={styles.date}>{dateText}</Text>
              <Text
                style={[styles.clock, compactHeight && styles.clockCompact]}
                adjustsFontSizeToFit
                minimumFontScale={0.55}
                numberOfLines={1}
              >
                {time}
              </Text>
              <Text style={styles.label}>{alarmLabel}</Text>
              <Text style={styles.caption}>{caption}</Text>
            </>
          )}
        </View>

        {state === 'ringing' ? (
          <View style={styles.ringingControls}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={copy.snooze(SNOOZE_MINUTES)}
              accessibilityState={{ disabled: busy }}
              disabled={busy}
              onPress={() => void respond(true)}
              style={({ pressed }) => [
                styles.snoozePill,
                pressed && styles.glassPressed,
                busy && styles.disabled,
              ]}
            >
              <Ionicons name="moon-outline" size={17} color="#FFFFFF" />
              <Text style={styles.snoozeText}>{copy.snooze(SNOOZE_MINUTES)}</Text>
            </Pressable>

            <SlideToStop
              label={copy.slideToStop}
              accessibilityLabel={copy.stop}
              iconColor={t.primary}
              disabled={busy}
              onStop={() => respond(false)}
            />
          </View>
        ) : (
          <View style={styles.doneControls}>
            {preview ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={copy.previewAgain}
                onPress={() => {
                  setDelay(0);
                  setState('ringing');
                }}
                style={({ pressed }) => [
                  styles.glassPillButton,
                  pressed && styles.glassPressed,
                ]}
              >
                <Ionicons name="refresh-outline" size={17} color="#FFFFFF" />
                <Text style={styles.glassPillText}>{copy.previewAgain}</Text>
              </Pressable>
            ) : null}

            <Pressable
              accessibilityRole="button"
              accessibilityLabel={preview ? copy.back : copy.backHome}
              onPress={close}
              style={({ pressed }) => [
                styles.glassPillButton,
                styles.glassPillPrimary,
                pressed && styles.glassPrimaryPressed,
              ]}
            >
              <Text style={[styles.glassPillPrimaryText, { color: t.themeLight }]}>
                {preview ? copy.back : copy.backHome}
              </Text>
            </Pressable>
          </View>
        )}
      </View>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    overflow: 'hidden',
  },
  sunGlow: {
    position: 'absolute',
    width: 520,
    height: 520,
    borderRadius: 260,
    bottom: 130,
    alignSelf: 'center',
    backgroundImage:
      'radial-gradient(circle, rgba(255,250,240,0.96) 0%, rgba(255,240,220,0.56) 20%, rgba(255,255,255,0.16) 34%, transparent 62%)',
  },
  root: {
    flex: 1,
    justifyContent: 'space-between',
  },
  heroArea: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'flex-start',
    paddingHorizontal: 4,
  },
  heroAreaCentered: {
    justifyContent: 'center',
    paddingBottom: 40,
  },
  date: {
    fontSize: 15,
    fontWeight: '700',
    color: 'rgba(255,255,255,0.85)',
    textAlign: 'center',
  },
  clock: {
    maxWidth: '100%',
    marginTop: 8,
    fontSize: 108,
    lineHeight: 114,
    fontWeight: '200',
    letterSpacing: -5,
    color: '#FFFFFF',
    fontVariant: ['tabular-nums'],
    textAlign: 'center',
  },
  clockCompact: {
    fontSize: 80,
    lineHeight: 86,
    letterSpacing: -3,
  },
  label: {
    fontSize: 19,
    fontWeight: '800',
    color: '#FFFFFF',
    marginTop: 10,
    textAlign: 'center',
    maxWidth: '100%',
  },
  caption: {
    fontSize: 13.5,
    fontWeight: '600',
    color: 'rgba(255,255,255,0.78)',
    marginTop: 4,
    textAlign: 'center',
    maxWidth: '100%',
  },
  closedMark: {
    width: 68,
    height: 68,
    borderRadius: 34,
    backgroundColor: 'rgba(255,255,255,0.20)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.34)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  closedTitle: {
    fontSize: 26,
    fontWeight: '800',
    color: '#FFFFFF',
    marginTop: 16,
    textAlign: 'center',
  },
  ringingControls: {
    maxWidth: 420,
    width: '100%',
    alignSelf: 'center',
    alignItems: 'center',
    gap: 16,
  },
  snoozePill: {
    height: 50,
    paddingHorizontal: 26,
    borderRadius: 25,
    backgroundColor: 'rgba(255,255,255,0.18)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.28)',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  snoozeText: {
    fontSize: 15,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  sliderTrack: {
    width: '100%',
    height: 68,
    borderRadius: 34,
    padding: TRACK_PADDING,
    backgroundColor: 'rgba(255,255,255,0.18)',
    borderWidth: TRACK_BORDER,
    borderColor: 'rgba(255,255,255,0.28)',
    justifyContent: 'center',
  },
  sliderLabelWrap: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: KNOB_SIZE + 12,
  },
  sliderLabel: {
    fontSize: 15,
    fontWeight: '700',
    letterSpacing: 1.2,
    color: '#FFFFFF',
    textAlign: 'center',
  },
  sliderKnob: {
    width: KNOB_SIZE,
    height: KNOB_SIZE,
    borderRadius: KNOB_SIZE / 2,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    boxShadow: '0px 4px 14px rgba(0,0,0,0.16)',
  },
  doneControls: {
    maxWidth: 420,
    width: '100%',
    alignSelf: 'center',
    gap: 12,
  },
  glassPillButton: {
    width: '100%',
    height: 54,
    borderRadius: 27,
    paddingHorizontal: 24,
    backgroundColor: 'rgba(255,255,255,0.18)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.28)',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  glassPillPrimary: {
    backgroundColor: 'rgba(255,255,255,0.92)',
    borderColor: 'rgba(255,255,255,0.96)',
    boxShadow: '0px 8px 24px rgba(0,0,0,0.14)',
  },
  glassPillText: {
    fontSize: 15,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  glassPillPrimaryText: {
    fontSize: 15,
    fontWeight: '800',
  },
  glassPressed: {
    backgroundColor: 'rgba(255,255,255,0.28)',
    transform: [{ scale: 0.985 }],
  },
  glassPrimaryPressed: {
    opacity: 0.88,
    transform: [{ scale: 0.985 }],
  },
  disabled: {
    opacity: 0.5,
  },
});
