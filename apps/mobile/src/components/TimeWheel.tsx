import { useLayoutEffect, useRef, type ComponentRef } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useLocale } from '@/i18n';
import { alarmUiCopy } from '@/i18n/alarmUi';
import { planningMessages } from '@/i18n/planning';
import { useTheme } from '@/theme';

export type DraftTime = { hour: number; minute: number; label: string };
const ROW_HEIGHT = 48;
const VISIBLE_ROWS = 5;
const pad = (value: number) => String(value).padStart(2, '0');

function Wheel({
  label,
  optionLabel,
  count,
  value,
  onChange,
}: {
  label: string;
  optionLabel: (value: string) => string;
  count: number;
  value: number;
  onChange: (value: number) => void;
}) {
  const t = useTheme();
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const initialOffset = useRef({ x: 0, y: value * ROW_HEIGHT }).current;
  const scrollValue = useRef(value);
  const userScrolling = useRef(false);

  useLayoutEffect(() => {
    // A scroll-derived selection must not reposition a wheel that is still moving.
    if (value === scrollValue.current) return;
    userScrolling.current = false;
    scrollValue.current = value;
    scroll.current?.scrollTo({ y: value * ROW_HEIGHT, animated: false });
  }, [value]);

  function choose(next: number) {
    userScrolling.current = false;
    scrollValue.current = next;
    scroll.current?.scrollTo({ y: next * ROW_HEIGHT, animated: true });
    onChange(next);
  }

  function updateFromScroll({ nativeEvent }: NativeSyntheticEvent<NativeScrollEvent>) {
    if (!userScrolling.current) return;
    const index = Math.max(0, Math.min(count - 1, Math.round(nativeEvent.contentOffset.y / ROW_HEIGHT)));
    if (index === scrollValue.current) return;
    scrollValue.current = index;
    onChange(index);
  }

  return (
    <View
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel={label}
      accessibilityValue={{ min: 0, max: count - 1, now: value, text: optionLabel(pad(value)) }}
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
      onAccessibilityAction={({ nativeEvent }) => {
        if (nativeEvent.actionName === 'increment') choose((value + 1) % count);
        if (nativeEvent.actionName === 'decrement') choose((value + count - 1) % count);
      }}
      style={styles.wheel}
    >
      <ScrollView
        ref={scroll}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        contentOffset={initialOffset}
        contentContainerStyle={styles.wheelRows}
        showsVerticalScrollIndicator={false}
        nestedScrollEnabled
        bounces={false}
        overScrollMode="never"
        automaticallyAdjustContentInsets={false}
        contentInsetAdjustmentBehavior="never"
        keyboardShouldPersistTaps="handled"
        decelerationRate="fast"
        snapToInterval={ROW_HEIGHT}
        snapToAlignment="start"
        scrollEventThrottle={16}
        onScrollBeginDrag={() => { userScrolling.current = true; }}
        onScroll={updateFromScroll}
        onScrollEndDrag={updateFromScroll}
        onMomentumScrollEnd={(event) => {
          updateFromScroll(event);
          userScrolling.current = false;
        }}
      >
        {Array.from({ length: count }, (_, item) => {
          const distance = Math.abs(item - value);
          return (
            <Pressable key={item} accessible={false} onPress={() => choose(item)} style={styles.option}>
              <Text
                numberOfLines={1}
                maxFontSizeMultiplier={1.12}
                style={[
                  styles.optionText,
                  distance === 0 ? [styles.selected, { color: t.text }]
                    : [distance > 1 && styles.faded, { color: t.text3 }],
                ]}
              >
                {pad(item)}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}

export function TimeWheel({
  value,
  onChange,
}: {
  value: DraftTime;
  onChange: (value: DraftTime) => void;
}) {
  const t = useTheme();
  const locale = useLocale();
  const copy = alarmUiCopy[locale].timePicker;
  const presets = planningMessages[locale].editor.presets;
  const { hour, minute, label } = value;
  const latest = useRef(value);
  latest.current = value;

  function update(patch: Partial<DraftTime>) {
    latest.current = { ...latest.current, ...patch };
    onChange(latest.current);
  }

  function step(delta: number) {
    const total = (latest.current.hour * 60 + latest.current.minute + delta + 1440) % 1440;
    update({ hour: Math.floor(total / 60), minute: total % 60 });
  }

  const labelChips = [presets.first, presets.second, presets.last, presets.nap];

  return (
    <View style={styles.container}>
      <View style={[styles.wheels, { backgroundColor: t.surface, boxShadow: t.cardShadow }]}>
        <View pointerEvents="none" style={[styles.highlightBand, { backgroundColor: t.fill }]} />
        <Wheel
          label={copy.hour}
          optionLabel={copy.hourOption}
          count={24}
          value={hour}
          onChange={(nextHour) => update({ hour: nextHour })}
        />
        <Text accessibilityElementsHidden importantForAccessibility="no" style={[styles.colon, { color: t.text2 }]}>:</Text>
        <Wheel
          label={copy.minute}
          optionLabel={copy.minuteOption}
          count={60}
          value={minute}
          onChange={(nextMinute) => update({ minute: nextMinute })}
        />
      </View>

      <View style={styles.stepRow}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={copy.minusMinute}
          onPress={() => step(-1)}
          style={({ pressed }) => [styles.chip, { backgroundColor: t.fill }, pressed && { opacity: 0.7 }]}
        >
          <Ionicons name="remove" size={14} color={t.deep} />
          <Text style={[styles.chipText, { color: t.deep }]}>1 {locale === 'zh-CN' ? '分钟' : 'min'}</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={copy.plusMinute}
          onPress={() => step(1)}
          style={({ pressed }) => [styles.chip, { backgroundColor: t.fill }, pressed && { opacity: 0.7 }]}
        >
          <Ionicons name="add" size={14} color={t.deep} />
          <Text style={[styles.chipText, { color: t.deep }]}>1 {locale === 'zh-CN' ? '分钟' : 'min'}</Text>
        </Pressable>
      </View>

      <View style={[styles.fieldCard, { backgroundColor: t.surface, boxShadow: t.cardShadow }]}>
        <TextInput
          accessibilityLabel={copy.alarmLabel}
          value={label}
          maxLength={24}
          onChangeText={(nextLabel) => update({ label: nextLabel })}
          placeholder={copy.labelExample}
          placeholderTextColor={t.text3}
          style={[styles.input, { color: t.text }]}
        />
        <Text style={[styles.fieldRight, { color: t.text2 }]}>{copy.optionalLabel}</Text>
      </View>

      <View style={styles.chipsWrap}>
        {labelChips.map((chip) => {
          const active = label.trim() === chip;
          return (
            <Pressable
              key={chip}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
              onPress={() => update({ label: active ? '' : chip })}
              style={[
                styles.chip,
                { backgroundColor: active ? t.primary : t.fill },
              ]}
            >
              <Text style={[styles.chipText, { color: active ? '#FFFFFF' : t.deep }]}>{chip}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

export { TimeWheel as TimeGridPicker };

const styles = StyleSheet.create({
  container: { gap: 12 },
  wheels: {
    borderRadius: 24,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 18,
    paddingVertical: 8,
  },
  highlightBand: {
    position: 'absolute',
    left: 12,
    right: 12,
    height: ROW_HEIGHT + 8,
    top: '50%',
    marginTop: -(ROW_HEIGHT + 8) / 2,
    borderRadius: 16,
  },
  wheel: {
    flex: 1,
    height: ROW_HEIGHT * VISIBLE_ROWS,
    minWidth: 0,
  },
  wheelRows: {
    paddingVertical: ROW_HEIGHT * (VISIBLE_ROWS - 1) / 2,
  },
  option: {
    height: ROW_HEIGHT,
    alignItems: 'center',
    justifyContent: 'center',
  },
  optionText: {
    fontSize: 26,
    fontWeight: '300',
    fontVariant: ['tabular-nums'],
    includeFontPadding: false,
  },
  selected: {
    fontSize: 42,
    letterSpacing: -1,
  },
  faded: {
    fontSize: 22,
    opacity: 0.6,
  },
  colon: {
    fontSize: 36,
    fontWeight: '200',
    includeFontPadding: false,
  },
  stepRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 10,
  },
  fieldCard: {
    borderRadius: 18,
    paddingHorizontal: 16,
    minHeight: 50,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  input: {
    flex: 1,
    fontSize: 15,
    fontWeight: '600',
    paddingVertical: 10,
  },
  fieldRight: {
    fontSize: 12.5,
    fontWeight: '700',
  },
  chipsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    height: 32,
    paddingHorizontal: 12,
    borderRadius: 16,
  },
  chipText: {
    fontSize: 13,
    fontWeight: '700',
  },
});
