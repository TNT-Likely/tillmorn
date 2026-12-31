import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { diffDays, isoWeekday, occurrenceEpoch, type Occurrence } from '@core';
import { CountdownDial, HeroOrbitRings } from '@/components/ArcRing';
import { useLocale } from '@/i18n';
import { planningMessages } from '@/i18n/planning';
import { clockLabel } from '@/lib/clock';
import { dateLabel, weekdayNames } from '@/lib/labels';
import { alarmId } from '@/scheduler/materialize';
import { useTheme } from '@/theme';

export function HeroCard({
  first,
  upcoming,
  groupNames,
  today,
  now,
  status,
  timeSize = 74,
  dialSize = 80,
  onPressCard,
  onPressStatus,
  onSkip,
  compact = false,
}: {
  first: Occurrence | undefined;
  upcoming: Occurrence[];
  groupNames: Map<string, string>;
  today: string;
  now: number;
  status: { title: string; tone: 'success' | 'warning' | 'accent' | 'muted' };
  timeSize?: number;
  dialSize?: number;
  onPressCard?: () => void;
  onPressStatus?: () => void;
  onSkip?: (occurrence: Occurrence) => void;
  compact?: boolean;
}) {
  const t = useTheme();
  const locale = useLocale();
  const { common, home } = planningMessages[locale];
  const weekdays = weekdayNames(locale);
  const [showRest, setShowRest] = useState(false);

  const dayName = (date: string) =>
    diffDays(date, today) === 0
      ? common.today
      : diffDays(date, today) === 1
        ? home.tomorrow
        : dateLabel(date, locale);

  const primaryMeta = first
    ? [first.shiftName, first.label].filter(Boolean).join(' · ') || groupNames.get(first.groupId) || home.alarm
    : '';
  const secondaryMeta = first && (first.shiftName || first.label)
    ? groupNames.get(first.groupId)
    : undefined;

  const isWarn = status.tone === 'warning';

  return (
    <View style={[styles.outer, { boxShadow: t.heroShadow }]}>
      <LinearGradient
        colors={[t.heroStart, t.heroMid, t.heroEnd]}
        locations={[0, 0.42, 1]}
        start={{ x: 0.14, y: 0 }}
        end={{ x: 0.86, y: 1 }}
        style={[styles.hero, compact && styles.heroCompact]}
      >
        {/* Bottom-right soft sunrise radial glow */}
        <View
          pointerEvents="none"
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          style={[
            styles.glow,
            {
              backgroundImage:
                'radial-gradient(circle, rgba(255,255,255,0.50) 0%, rgba(255,255,255,0.16) 34%, transparent 66%)',
            },
          ]}
        />

        <Pressable
          disabled={!onPressCard}
          onPress={onPressCard}
          accessibilityRole={onPressCard ? 'button' : undefined}
          accessibilityLabel={
            first
              ? common.dateContext([home.nextAlarm, dayName(first.date), clockLabel(first, locale), primaryMeta])
              : home.noAlarms
          }
          style={({ pressed }) => [styles.topPressable, pressed && onPressCard && { opacity: 0.9 }]}
        >
          <View style={styles.topRow}>
            <Text accessibilityRole="header" style={styles.kicker}>
              {home.nextAlarm}
            </Text>
            {first ? (
              <Text style={styles.when}>
                {dayName(first.date)} · {common.weekday(weekdays[isoWeekday(first.date) - 1]!)}
              </Text>
            ) : null}
          </View>

          {first ? (
            <View style={styles.mainRow}>
              <View style={styles.timeCol}>
                <Text
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  minimumFontScale={0.7}
                  style={[
                    styles.bigTime,
                    { fontSize: timeSize, lineHeight: Math.round(timeSize * 1.05) },
                  ]}
                >
                  {clockLabel(first, locale)}
                </Text>
                <Text numberOfLines={1} style={styles.meta}>
                  {primaryMeta}
                  {secondaryMeta ? <Text style={styles.metaSecondary}> · {secondaryMeta}</Text> : null}
                </Text>
              </View>
              <View style={styles.dialSlot}>
                <HeroOrbitRings dialSize={dialSize} />
                <CountdownDial
                  nowMs={now}
                  targetMs={occurrenceEpoch(first)}
                  size={dialSize}
                  afterLabel={home.after}
                  dayUnit={home.dayUnit}
                />
              </View>
            </View>
          ) : (
            <Text style={styles.emptyTitle}>{home.noAlarms}</Text>
          )}
        </Pressable>

        {first && upcoming.length > 1 && !compact ? (
          <View style={styles.moreWrap}>
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ expanded: showRest }}
              onPress={() => setShowRest((open) => !open)}
              style={styles.moreBtn}
            >
              <Text style={styles.moreLabel}>
                {home.moreAlarms(dayName(first.date), upcoming.length - 1)}
              </Text>
              <Ionicons
                name={showRest ? 'chevron-up' : 'chevron-down'}
                size={15}
                color="rgba(255,255,255,0.85)"
              />
            </Pressable>
            {showRest
              ? upcoming.slice(1).map((item) => (
                  <View key={alarmId(item)} style={styles.moreRow}>
                    <Text style={styles.moreClock}>{clockLabel(item, locale)}</Text>
                    <Text numberOfLines={1} style={styles.moreTitle}>
                      {[groupNames.get(item.groupId), item.shiftName, item.label].filter(Boolean).join(' · ')}
                    </Text>
                  </View>
                ))
              : null}
          </View>
        ) : null}

        {first ? (
          <View style={[styles.foot, compact && styles.footCompact]}>
            <Pressable
              disabled={!onPressStatus}
              accessibilityRole="button"
              accessibilityLabel={home.alarmSettings(status.title)}
              onPress={onPressStatus}
              style={({ pressed }) => [
                styles.statusBtn,
                isWarn && styles.statusWarnPill,
                pressed && onPressStatus && { opacity: 0.78 },
              ]}
            >
              <Ionicons
                name={
                  isWarn
                    ? 'alert-circle-outline'
                    : status.tone === 'success'
                      ? 'checkmark-circle-outline'
                      : 'alarm-outline'
                }
                size={14}
                color={isWarn ? t.panel.warning : 'rgba(255,255,255,0.92)'}
              />
              <Text
                numberOfLines={1}
                style={[
                  styles.statusText,
                  isWarn && { color: t.panel.warning, fontWeight: '800' },
                ]}
              >
                {status.title}
              </Text>
            </Pressable>

            {onSkip ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={home.skip}
                onPress={() => onSkip(first)}
                style={({ pressed }) => [styles.skipBtn, pressed && { opacity: 0.7 }]}
              >
                <Ionicons name="play-skip-forward" size={13} color="#FFFFFF" />
                <Text style={styles.skipText}>{home.skipShort}</Text>
              </Pressable>
            ) : null}
          </View>
        ) : null}
      </LinearGradient>
    </View>
  );
}

/** v17 首次使用欢迎主卡 */
export function WelcomeHeroCard() {
  const t = useTheme();
  const locale = useLocale();
  const { home } = planningMessages[locale];
  return (
    <View style={[styles.outer, { boxShadow: t.heroShadow }]}>
      <LinearGradient
        colors={[t.heroStart, t.heroMid, t.heroEnd]}
        locations={[0, 0.42, 1]}
        start={{ x: 0.14, y: 0 }}
        end={{ x: 0.86, y: 1 }}
        style={styles.welcomeHero}
      >
        <View
          pointerEvents="none"
          style={[
            styles.glow,
            {
              backgroundImage:
                'radial-gradient(circle, rgba(255,255,255,0.46) 0%, rgba(255,255,255,0.14) 34%, transparent 66%)',
            },
          ]}
        />
        <Text style={styles.kicker}>{home.welcome}</Text>
        <Text accessibilityRole="header" style={styles.welcomeHeadline}>
          {home.welcomeHeadline}
        </Text>
        <Text style={styles.welcomeDetail}>{home.welcomeDetail}</Text>
      </LinearGradient>
    </View>
  );
}

const styles = StyleSheet.create({
  outer: {
    borderRadius: 30,
  },
  hero: {
    borderRadius: 30,
    paddingHorizontal: 20,
    paddingTop: 18,
    paddingBottom: 15,
    overflow: 'hidden',
  },
  heroCompact: {
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 12,
    borderRadius: 24,
  },
  welcomeHero: {
    borderRadius: 30,
    paddingHorizontal: 20,
    paddingVertical: 22,
    overflow: 'hidden',
    gap: 10,
  },
  glow: {
    position: 'absolute',
    right: -80,
    bottom: -110,
    width: 280,
    height: 280,
    borderRadius: 140,
  },
  topPressable: {
    gap: 4,
  },
  topRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  kicker: {
    color: 'rgba(255,255,255,0.85)',
    fontSize: 13,
    fontWeight: '700',
  },
  when: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },
  mainRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 8,
    gap: 8,
  },
  timeCol: {
    flex: 1,
    minWidth: 0,
  },
  bigTime: {
    color: '#FFFFFF',
    fontWeight: '200',
    letterSpacing: -3.2,
    fontVariant: ['tabular-nums'],
    marginLeft: -3,
  },
  meta: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '700',
    marginTop: 4,
  },
  metaSecondary: {
    color: 'rgba(255,255,255,0.72)',
    fontWeight: '600',
  },
  dialSlot: {
    flexShrink: 0,
    marginTop: -2,
  },
  emptyTitle: {
    color: '#FFFFFF',
    fontSize: 22,
    fontWeight: '800',
    marginVertical: 14,
  },
  moreWrap: {
    marginTop: 10,
    paddingTop: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: 'rgba(255,255,255,0.22)',
    gap: 6,
  },
  moreBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 2,
  },
  moreLabel: {
    color: 'rgba(255,255,255,0.88)',
    fontSize: 12.5,
    fontWeight: '700',
  },
  moreRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 2,
  },
  moreClock: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '300',
    fontVariant: ['tabular-nums'],
    width: 46,
  },
  moreTitle: {
    color: 'rgba(255,255,255,0.82)',
    fontSize: 12.5,
    fontWeight: '600',
    flex: 1,
  },
  foot: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    marginTop: 16,
    paddingTop: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: 'rgba(255,255,255,0.28)',
  },
  footCompact: {
    marginTop: 12,
    paddingTop: 10,
  },
  statusBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexShrink: 1,
    minHeight: 28,
  },
  statusWarnPill: {
    backgroundColor: 'rgba(255,255,255,0.95)',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 12,
  },
  statusText: {
    color: 'rgba(255,255,255,0.92)',
    fontSize: 13,
    fontWeight: '600',
    flexShrink: 1,
  },
  skipBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingVertical: 4,
    paddingLeft: 8,
    minHeight: 28,
  },
  skipText: {
    color: '#FFFFFF',
    fontSize: 13.5,
    fontWeight: '800',
  },
  welcomeHeadline: {
    color: '#FFFFFF',
    fontSize: 30,
    lineHeight: 38,
    fontWeight: '800',
    letterSpacing: -0.4,
  },
  welcomeDetail: {
    color: 'rgba(255,255,255,0.86)',
    fontSize: 13.5,
    lineHeight: 21,
    fontWeight: '600',
  },
});
