import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useLocale } from '@/i18n';
import { alarmUiCopy } from '@/i18n/alarmUi';
import { planningMessages } from '@/i18n/planning';
import { useTheme } from '@/theme';

export type DraftTime = { hour: number; minute: number; label: string };
const HOURS = Array.from({ length: 24 }, (_, index) => index);
const MINUTES = Array.from({ length: 12 }, (_, index) => index * 5);
const pad = (value: number) => String(value).padStart(2, '0');

function TimeGrid({
  label,
  optionLabel,
  values,
  value,
  onChange,
}: {
  label: string;
  optionLabel: (value: string) => string;
  values: number[];
  value: number;
  onChange: (value: number) => void;
}) {
  const t = useTheme();
  return (
    <View style={styles.group}>
      <Text accessibilityRole="header" style={[styles.fieldLabel, { color: t.text2 }]}>
        {label}
      </Text>
      {Array.from({ length: values.length / 6 }, (_, row) => (
        <View key={row} style={styles.row}>
          {values.slice(row * 6, row * 6 + 6).map((item) => {
            const selected = value === item;
            return (
              <Pressable
                key={item}
                accessibilityRole="button"
                accessibilityLabel={optionLabel(pad(item))}
                accessibilityState={{ selected }}
                onPress={() => onChange(item)}
                style={({ pressed }) => [
                  styles.cell,
                  {
                    backgroundColor: selected ? t.primary : t.surface,
                    boxShadow: selected ? t.accentShadow : 'none',
                  },
                  pressed && { opacity: 0.72 },
                ]}
              >
                <Text
                  style={[
                    styles.cellText,
                    {
                      color: selected ? '#FFFFFF' : t.text,
                      fontWeight: selected ? '800' : '600',
                    },
                  ]}
                >
                  {pad(item)}
                </Text>
              </Pressable>
            );
          })}
        </View>
      ))}
    </View>
  );
}

/**
 * v17 编辑响铃时间选择器:
 * - 大号 200 细体数字居中展示 + ±1 分钟快捷胶囊
 * - 小时/分钟清晰网格选择
 * - 标签输入框 + 快捷标签胶囊(第一道、第二道、底线、午休)
 */
export function TimeGridPicker({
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

  function step(delta: number) {
    const total = (hour * 60 + minute + delta + 1440) % 1440;
    onChange({ ...value, hour: Math.floor(total / 60), minute: total % 60 });
  }

  const labelChips = [presets.first, presets.second, presets.last, presets.nap];

  return (
    <View style={styles.container}>
      <View style={[styles.displayCard, { backgroundColor: t.surface, boxShadow: t.cardShadow }]}>
        <View style={[styles.highlightBand, { backgroundColor: t.fill }]}>
          <Text accessibilityLiveRegion="polite" style={[styles.time, { color: t.text }]}>
            {pad(hour)}:{pad(minute)}
          </Text>
        </View>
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

      <TimeGrid
        label={copy.hour}
        optionLabel={copy.hourOption}
        values={HOURS}
        value={hour}
        onChange={(nextHour) => onChange({ ...value, hour: nextHour })}
      />
      <TimeGrid
        label={copy.minute}
        optionLabel={copy.minuteOption}
        values={MINUTES}
        value={minute}
        onChange={(nextMinute) => onChange({ ...value, minute: nextMinute })}
      />

      <View style={[styles.fieldCard, { backgroundColor: t.surface, boxShadow: t.cardShadow }]}>
        <TextInput
          accessibilityLabel={copy.alarmLabel}
          value={label}
          maxLength={24}
          onChangeText={(nextLabel) => onChange({ ...value, label: nextLabel })}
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
              onPress={() => onChange({ ...value, label: active ? '' : chip })}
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

const styles = StyleSheet.create({
  container: { gap: 12 },
  displayCard: {
    borderRadius: 24,
    padding: 12,
  },
  highlightBand: {
    borderRadius: 16,
    paddingVertical: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  time: {
    fontSize: 48,
    lineHeight: 54,
    fontWeight: '200',
    letterSpacing: -1.5,
    fontVariant: ['tabular-nums'],
  },
  stepRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 10,
  },
  group: { gap: 5 },
  fieldLabel: { fontSize: 12, fontWeight: '700', paddingHorizontal: 4 },
  row: { flexDirection: 'row', gap: 5 },
  cell: {
    flex: 1,
    minWidth: 0,
    height: 38,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cellText: {
    fontSize: 13.5,
    fontVariant: ['tabular-nums'],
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
