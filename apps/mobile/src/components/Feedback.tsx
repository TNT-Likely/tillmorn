import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { AccessibilityInfo, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { getLocale } from '@/i18n';
import { useTheme } from '@/theme';
import type { PanelIcon, PanelTone } from './Panel';

type Action = { label: string; run: () => void };
type Feedback = (title: string, detail?: string, tone?: PanelTone, icon?: PanelIcon, action?: Action) => void;
const FeedbackContext = createContext<Feedback>(() => {});

export const useFeedback = () => useContext(FeedbackContext);

/**
 * v17 顶部浮层提示(深暖底 + 柔和主色图标与"撤销"操作)
 */
export function FeedbackProvider({ children }: { children: ReactNode }) {
  const t = useTheme();
  const { top, left, right } = useSafeAreaInsets();
  const [message, setMessage] = useState<{
    title: string;
    detail?: string;
    tone: PanelTone;
    icon: PanelIcon;
    action?: Action;
  }>();
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const show = useCallback<Feedback>((title, detail, tone = 'success', icon = 'checkmark-circle-outline', action) => {
    clearTimeout(timer.current);
    setMessage({ title, detail, tone, icon, action });
    if (Platform.OS === 'ios') {
      const pause = getLocale() === 'zh-CN' ? '。' : '. ';
      AccessibilityInfo.announceForAccessibility([title, detail].filter(Boolean).join(pause));
    }
    timer.current = setTimeout(() => setMessage(undefined), action ? 9000 : 4800);
  }, []);

  useEffect(() => () => clearTimeout(timer.current), []);

  const iconColor =
    message?.tone === 'warning' || message?.tone === 'danger' || message?.tone === 'error'
      ? '#F0937E'
      : t.toast.accent;

  return (
    <FeedbackContext.Provider value={show}>
      <View style={styles.root}>
        {children}
        {message ? (
          <View
            pointerEvents={message.action ? 'box-none' : 'none'}
            accessibilityLiveRegion="polite"
            style={[
              styles.wrap,
              { top: top + 8, left: left + 14, right: right + 14 },
            ]}
          >
            <View
              style={[
                styles.toast,
                {
                  backgroundColor: t.toast.bg,
                  boxShadow: '0px 18px 30px -12px rgba(0,0,0,0.42)',
                },
              ]}
            >
              <Ionicons
                name={message.icon === 'checkmark' ? 'checkmark-circle-outline' : message.icon}
                size={21}
                color={iconColor}
              />
              <View style={styles.copy}>
                <Text style={[styles.title, { color: t.toast.ink }]}>{message.title}</Text>
                {message.detail ? (
                  <Text style={[styles.detail, { color: t.toast.muted }]} numberOfLines={2}>
                    {message.detail}
                  </Text>
                ) : null}
              </View>
              {message.action ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={message.action.label}
                  onPress={() => {
                    clearTimeout(timer.current);
                    setMessage(undefined);
                    message.action?.run();
                  }}
                  style={({ pressed }) => [styles.undoBtn, pressed && { opacity: 0.7 }]}
                >
                  <Text style={[styles.undo, { color: t.toast.accent }]}>{message.action.label}</Text>
                </Pressable>
              ) : null}
            </View>
          </View>
        ) : null}
      </View>
    </FeedbackContext.Provider>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  wrap: {
    position: 'absolute',
    alignItems: 'center',
    zIndex: 60,
  },
  toast: {
    width: '100%',
    maxWidth: 440,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: 20,
  },
  copy: { flex: 1, minWidth: 0 },
  title: { fontSize: 14, fontWeight: '800' },
  detail: { marginTop: 2, fontSize: 12, lineHeight: 16, fontWeight: '600' },
  undoBtn: { paddingHorizontal: 8, paddingVertical: 6 },
  undo: { fontSize: 14, fontWeight: '800' },
});
