import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useLocalSearchParams, useNavigation, usePreventRemove, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { localDateISO } from '@core';
import { AppDialog, DialogCopy } from '@/components/AppDialog';
import { CalendarPanel } from '@/components/CalendarPanel';
import { firstOfMonth } from '@/components/MonthGrid';
import { Sheet } from '@/components/Sheet';
import { useLocale } from '@/i18n';
import { planningMessages } from '@/i18n/planning';
import { commonCopy } from '@/i18n/settings';
import { useClock } from '@/lib/clock';
import { useScheduleState } from '@/scheduler/sync';

export default function CalendarScreen() {
  const locale = useLocale();
  const { calendar: copy, common } = planningMessages[locale];
  const router = useRouter();
  const navigation = useNavigation();
  const insets = useSafeAreaInsets();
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
  const [leave, setLeave] = useState<(() => void) | null>(null);
  usePreventRemove(manualDraft, ({ data }) => setLeave(() => () => navigation.dispatch(data.action)));

  useEffect(() => {
    if (requestedDate) {
      setSelected(requestedDate);
      setMonth(firstOfMonth(requestedDate));
    }
  }, [requestedDate]);

  // 节假日缓存更新后触发重绘
  useScheduleState((state) => state.syncedAt);

  return (
    <View accessibilityViewIsModal style={[styles.overlay, { paddingTop: Math.max(insets.top + 12, 54) }]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={commonCopy[locale].closePage(copy.title)}
        style={styles.scrim}
        onPress={() => router.back()}
      />
      <View style={styles.sheet}>
        <Sheet title={manualDraft ? copy.editDates : copy.title} variant="sheet">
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
            standalone
            onManualDraftChange={setManualDraft}
          />
        </Sheet>
      </View>
      {leave ? (
        <AppDialog
          title={copy.discardTitle}
          cancel
          layout="center"
          tone="warning"
          confirm={common.discard}
          onClose={() => setLeave(null)}
          onConfirm={() => { setLeave(null); leave(); }}
        >
          <DialogCopy centered>{copy.discardDetail}</DialogCopy>
        </AppDialog>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1 },
  scrim: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, backgroundColor: 'rgba(18, 15, 13, 0.38)' },
  sheet: {
    flex: 1,
    maxWidth: 620,
    width: '100%',
    alignSelf: 'center',
    borderTopLeftRadius: 30,
    borderTopRightRadius: 30,
    overflow: 'hidden',
  },
});
