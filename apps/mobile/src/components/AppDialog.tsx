import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { useLocale } from '@/i18n';
import { commonCopy } from '@/i18n/settings';
import { useTheme } from '@/theme';
import { CircleIconButton, PanelButton, panelTone, type PanelIcon, type PanelTone } from './Panel';

export type AppDialogContent = {
  title: string;
  children?: ReactNode;
  layout?: 'sheet' | 'center';
  tone?: PanelTone;
  icon?: PanelIcon;
  confirm?: string;
  onConfirm?: () => void;
  cancel?: boolean;
  cancelLabel?: string;
  secondaryAction?: { label: string; onPress: () => void; variant?: 'danger'; icon?: PanelIcon };
  hideFooter?: boolean;
  afterFooter?: ReactNode;
};

export function AppDialog({
  title,
  children,
  layout = 'sheet',
  tone = 'accent',
  icon = 'information-circle-outline',
  confirm,
  onConfirm,
  cancel = false,
  cancelLabel,
  secondaryAction,
  hideFooter = false,
  afterFooter,
  onClose,
  busy = false,
  visible = true,
  onDismiss,
}: AppDialogContent & {
  onClose: () => void;
  busy?: boolean;
  visible?: boolean;
  onDismiss?: () => void;
}) {
  const t = useTheme();
  const copy = commonCopy[useLocale()];
  const centered = layout === 'center';
  const [ink, fill] = panelTone(t, tone);
  const dismiss = () => { if (!busy) onClose(); };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={dismiss}
      onDismiss={onDismiss}
    >
      <SafeAreaProvider style={styles.fill}>
        <Pressable
          accessible={false}
          importantForAccessibility="no"
          onPress={dismiss}
          style={[StyleSheet.absoluteFill, { backgroundColor: t.panel.scrim }]}
        />
        <KeyboardAvoidingView
          pointerEvents="box-none"
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={styles.fill}
        >
          <SafeAreaView pointerEvents="box-none" style={[styles.viewport, centered ? styles.center : styles.bottom]}>
            <View
              accessibilityViewIsModal
              style={[
                styles.dialog,
                {
                  backgroundColor: centered ? t.surface : t.bg,
                  boxShadow: centered ? '0px 30px 60px -20px rgba(0,0,0,0.42)' : '0px -12px 36px -14px rgba(0,0,0,0.28)',
                },
                centered ? styles.card : styles.sheet,
              ]}
            >
              {!centered ? (
                <View importantForAccessibility="no" style={[styles.grip, { backgroundColor: t.text3 }]} />
              ) : null}

              <View style={[styles.header, centered && styles.cardHeader]}>
                {centered ? (
                  <View style={[styles.mark, { backgroundColor: fill }]}>
                    <Ionicons name={icon} size={24} color={ink} />
                  </View>
                ) : null}
                <Text
                  accessibilityRole="header"
                  style={[
                    styles.title,
                    { color: t.text },
                    centered ? styles.centerTitle : styles.sheetTitle,
                  ]}
                >
                  {title}
                </Text>
                {!centered ? (
                  <CircleIconButton
                    icon="close"
                    small
                    accessibilityLabel={copy.closeDialog}
                    onPress={dismiss}
                  />
                ) : null}
              </View>

              {children ? (
                <ScrollView
                  style={styles.body}
                  contentContainerStyle={styles.bodyContent}
                  keyboardShouldPersistTaps="handled"
                  nestedScrollEnabled
                  automaticallyAdjustContentInsets={false}
                  contentInsetAdjustmentBehavior="never"
                  bounces={false}
                >
                  {children}
                </ScrollView>
              ) : null}

              {!hideFooter ? (
                <View style={[styles.footer, centered && styles.cardFooter]}>
                  {cancel || secondaryAction ? (
                    <PanelButton
                      label={secondaryAction?.label ?? cancelLabel ?? copy.cancel}
                      onPress={secondaryAction?.onPress ?? dismiss}
                      variant={secondaryAction?.variant}
                      icon={secondaryAction?.icon}
                      disabled={busy}
                      grow
                    />
                  ) : null}
                  <PanelButton
                    label={busy ? copy.pleaseWait : (confirm ?? copy.done)}
                    onPress={onConfirm ?? dismiss}
                    variant={tone === 'danger' ? 'danger' : 'primary'}
                    disabled={busy}
                    grow
                  />
                </View>
              ) : null}
              {afterFooter}
            </View>
          </SafeAreaView>
        </KeyboardAvoidingView>
      </SafeAreaProvider>
    </Modal>
  );
}

export function DialogCopy({ children, centered = false }: { children: ReactNode; centered?: boolean }) {
  const t = useTheme();
  return <Text style={[styles.copy, { color: t.text2 }, centered && styles.centerTitle]}>{children}</Text>;
}

export function DialogSummary({
  value,
  detail,
  topLeft,
  topRight,
}: {
  value: string;
  detail: string;
  topLeft?: string;
  topRight?: string;
}) {
  const t = useTheme();
  return (
    <LinearGradient
      colors={[t.heroStart, t.heroMid, t.heroEnd]}
      locations={[0, 0.42, 1]}
      start={{ x: 0.1, y: 0 }}
      end={{ x: 0.9, y: 1 }}
      style={[styles.summary, { boxShadow: t.heroShadow }]}
    >
      {topLeft || topRight ? (
        <View style={styles.summaryTop}>
          <Text style={styles.summaryCaption}>{topLeft}</Text>
          <Text style={styles.summaryCaption}>{topRight}</Text>
        </View>
      ) : null}
      <Text style={styles.summaryValue} numberOfLines={1} adjustsFontSizeToFit>
        {value}
      </Text>
      <Text style={styles.summaryDetail}>{detail}</Text>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  viewport: { flex: 1, alignItems: 'center', paddingTop: 12 },
  center: { justifyContent: 'center', paddingHorizontal: 26 },
  bottom: { justifyContent: 'flex-end', paddingHorizontal: 0 },
  dialog: { width: '100%', maxHeight: '92%', flexShrink: 1, overflow: 'hidden' },
  card: { maxWidth: 344, borderRadius: 28 },
  sheet: { maxWidth: 520, borderTopLeftRadius: 30, borderTopRightRadius: 30 },
  grip: { width: 38, height: 5, borderRadius: 3, alignSelf: 'center', marginTop: 10, opacity: 0.6 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 18,
    paddingTop: 10,
    paddingBottom: 12,
  },
  cardHeader: { flexDirection: 'column', gap: 12, paddingTop: 24, paddingBottom: 8 },
  title: { fontSize: 19, lineHeight: 26, fontWeight: '800', letterSpacing: -0.2 },
  centerTitle: { textAlign: 'center' },
  sheetTitle: { flex: 1, fontSize: 20 },
  mark: { width: 52, height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center' },
  body: { flexGrow: 0, flexShrink: 1 },
  bodyContent: { paddingHorizontal: 18, paddingBottom: 14, gap: 12 },
  footer: { flexDirection: 'row', gap: 10, paddingHorizontal: 18, paddingTop: 8, paddingBottom: 18 },
  cardFooter: { paddingTop: 6, paddingBottom: 18 },
  copy: { fontSize: 13.5, lineHeight: 21, fontWeight: '600' },
  summary: { borderRadius: 24, paddingHorizontal: 18, paddingVertical: 16, gap: 4, overflow: 'hidden' },
  summaryTop: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 4 },
  summaryCaption: { color: 'rgba(255,255,255,0.86)', fontSize: 12.5, fontWeight: '700' },
  summaryValue: {
    color: '#FFFFFF',
    fontVariant: ['tabular-nums'],
    fontSize: 52,
    lineHeight: 58,
    fontWeight: '200',
    letterSpacing: -2,
  },
  summaryDetail: { color: 'rgba(255,255,255,0.92)', fontSize: 14, fontWeight: '700' },
});
