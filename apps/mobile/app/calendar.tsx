import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { localDateISO } from '@core';
import { CalendarPanel } from '@/components/CalendarPanel';
import { firstOfMonth } from '@/components/MonthGrid';
import { Sheet } from '@/components/Sheet';
import { useLocale } from '@/i18n';
import { planningMessages } from '@/i18n/planning';
import { useClock } from '@/lib/clock';
import { useScheduleState } from '@/scheduler/sync';

export default function CalendarScreen() {
  const locale = useLocale();
  const { calendar: copy } = planningMessages[locale];
  const params = useLocalSearchParams<{ date?: string; group?: string }>();
  const now = useClock();
  const today = localDateISO(new Date(now));
  const requestedDate =
    typeof params.date === 'string' &&
    /^\d{4}-\d{2}-\d{2}$/.test(params.date) &&
    Number.isFinite(Date.parse(params.date))
      ? params.date
      : undefined;
  const initialDate = requestedDate ?? today;

  const [selected, setSelected] = useState(initialDate);
  const [month, setMonth] = useState(firstOfMonth(initialDate));
  const [manualDraft, setManualDraft] = useState(false);

  useEffect(() => {
    if (requestedDate) {
      setSelected(requestedDate);
      setMonth(firstOfMonth(requestedDate));
    }
  }, [requestedDate]);

  // 节假日缓存更新后触发重绘
  useScheduleState((state) => state.syncedAt);

  return (
    <Sheet title={manualDraft ? copy.editDates : copy.title} variant="sheet">
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <CalendarPanel
          selected={selected}
          onSelectDate={setSelected}
          month={month}
          onChangeMonth={setMonth}
          initialGroupId={params.group ?? ''}
          now={now}
          today={today}
          variant="compact"
          detailLayout="card"
          onManualDraftChange={setManualDraft}
        />
      </ScrollView>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  scroll: { flex: 1 },
  content: {
    paddingHorizontal: 18,
    paddingTop: 4,
    paddingBottom: 32,
    maxWidth: 560,
    width: '100%',
    alignSelf: 'center',
  },
});
