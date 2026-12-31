import { useState } from 'react';
import { Linking, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import Constants from 'expo-constants';
import { AppDialog, DialogCopy } from '@/components/AppDialog';
import { PanelRow, PanelSection } from '@/components/Panel';
import { Sheet } from '@/components/Sheet';
import { useLocale } from '@/i18n';
import { commonCopy } from '@/i18n/settings';
import { aboutCopy } from '@/i18n/support';
import { useTheme } from '@/theme';
import { getVersion } from '../modules/zf-update/src';

const REPO = 'https://github.com/TNT-Likely/tillmorn';
const ios = Platform.OS === 'ios';
const beta = ios ? 'https://testflight.apple.com/join/9vNcHgha' : REPO + '/issues/1';

export default function AboutScreen() {
  const t = useTheme();
  const locale = useLocale();
  const { appName } = commonCopy[locale];
  const copy = aboutCopy[locale];
  const [linkFailed, setLinkFailed] = useState(false);
  const version = ios
    ? Constants.expoConfig?.version
    : (() => {
        try {
          return getVersion().versionName;
        } catch {
          return Constants.expoConfig?.version;
        }
      })();
  const open = (url: string) => () => { void Linking.openURL(url).catch(() => setLinkFailed(true)); };

  const versionSubtitle = version ? `TillMorn · v${version}` : 'TillMorn';

  return (
    <Sheet title={copy.title} variant="page">
      <ScrollView contentContainerStyle={styles.container} showsVerticalScrollIndicator={false}>
        <View style={styles.hero}>
          <View style={[styles.iconOuter, { boxShadow: t.accentShadow }]}>
            <LinearGradient
              colors={[t.heroStart, t.heroMid, t.heroEnd]}
              locations={[0, 0.42, 1]}
              start={{ x: 0.14, y: 0 }}
              end={{ x: 0.86, y: 1 }}
              style={styles.iconTile}
            >
              <Ionicons name="notifications-outline" size={40} color="#FFFFFF" />
            </LinearGradient>
          </View>
          <Text style={[styles.name, { color: t.text }]}>{appName}</Text>
          <Text style={[styles.version, { color: t.text2 }]}>{versionSubtitle}</Text>
          <Text style={[styles.tagline, { color: t.text2 }]}>{copy.tagline}</Text>
        </View>

        <PanelSection title={copy.community}>
          <PanelRow
            icon="time-outline"
            title={copy.releases}
            detail={copy.releasesDetail}
            onPress={open(REPO + '/releases')}
            external
          />
          <PanelRow
            icon="chatbubble-ellipses-outline"
            title={copy.feedback}
            detail={copy.feedbackDetail}
            onPress={open(REPO + '/issues')}
            external
            divider
          />
          <PanelRow
            icon="flask-outline"
            title={copy.joinBeta}
            detail={ios ? copy.testFlight : copy.googlePlay}
            onPress={open(beta)}
            external
            divider
          />
          <PanelRow
            icon="code-slash-outline"
            title={copy.sourceCode}
            detail="GitHub · AGPL-3.0"
            onPress={open(REPO)}
            external
            divider
          />
        </PanelSection>

        <PanelSection title={copy.privacy}>
          <PanelRow
            icon="lock-closed-outline"
            title={copy.localSchedules}
            detail={copy.localSchedulesDetail}
          />
          <PanelRow
            icon="shield-checkmark-outline"
            title={copy.privacyPolicy}
            onPress={open(REPO + '/blob/main/docs/privacy.md' + (locale === 'en' ? '#privacy-policy-english' : ''))}
            external
            divider
          />
        </PanelSection>

        <PanelSection title={copy.technicalNotes}>
          <PanelRow title={copy.scheduleEngine} detail={copy.scheduleEngineDetail} />
          <PanelRow title={copy.localStorage} detail={copy.localStorageDetail} divider />
          <PanelRow title={copy.alarms} detail={copy.alarmsDetail} divider />
        </PanelSection>

        <Text style={[styles.footer, { color: t.text3 }]}>AGPL-3.0 License © 2026 {appName}</Text>
      </ScrollView>

      {linkFailed ? (
        <AppDialog
          title={copy.linkFailed}
          layout="center"
          tone="error"
          icon="alert-circle-outline"
          onClose={() => setLinkFailed(false)}
        >
          <DialogCopy centered>{copy.linkFailedDetail}</DialogCopy>
        </AppDialog>
      ) : null}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  container: {
    width: '100%',
    maxWidth: 640,
    alignSelf: 'center',
    paddingHorizontal: 18,
    paddingTop: 6,
    paddingBottom: 30,
    gap: 14,
  },
  hero: {
    alignItems: 'center',
    paddingTop: 12,
    paddingBottom: 6,
    gap: 8,
  },
  iconOuter: {
    width: 88,
    height: 88,
    borderRadius: 26,
  },
  iconTile: {
    width: 88,
    height: 88,
    borderRadius: 26,
    alignItems: 'center',
    justifyContent: 'center',
  },
  name: {
    marginTop: 6,
    fontSize: 24,
    fontWeight: '800',
    letterSpacing: -0.4,
  },
  version: {
    fontSize: 13,
    fontWeight: '700',
  },
  tagline: {
    fontSize: 13.5,
    fontWeight: '600',
    textAlign: 'center',
    lineHeight: 21,
    maxWidth: 270,
  },
  footer: {
    textAlign: 'center',
    fontSize: 11.5,
    fontWeight: '600',
    paddingVertical: 4,
  },
});
