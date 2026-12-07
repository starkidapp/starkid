import AsyncStorage from '@react-native-async-storage/async-storage';
import { LinearGradient } from 'expo-linear-gradient';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, Modal, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppText, Button } from '@/components/ui';
import { colors, palette, radii, shadows, spacing } from '@/constants/theme';
import { readyMadeWheel } from '../context/KidContext';
import { useLocale } from '../context/LocaleContext';
import { buildSlices, WheelFace } from './SpinWheel';

/**
 * The release these notes describe. Bump it (and rewrite the notes) only when a
 * release has something worth announcing; otherwise nobody is shown the page again.
 */
export const WHATS_NEW_VERSION = '1.0.5';

const SEEN_KEY = 'app.whatsNewSeen';
const HERO = ['#2A1580', '#3B1F8F', '#5A3CD3'] as const;
const WHEEL_SIZE = 168;

const HIGHLIGHTS = [
  { key: 'wheel', emoji: '🎡', bg: palette.primarySoft },
  { key: 'sync', emoji: '🔄', bg: palette.successSoft },
  { key: 'lang', emoji: '🌐', bg: palette.infoSoft },
  { key: 'safe', emoji: '🔒', bg: palette.accentSoft },
] as const;

const STEPS = [
  { key: 's1', emoji: '🎁' },
  { key: 's2', emoji: '✅' },
  { key: 's3', emoji: '🎡' },
  { key: 's4', emoji: '🤝' },
] as const;

/**
 * True once per release, the first time a signed-in parent opens the app after
 * updating. Closing the page records it, so it never opens by itself again.
 */
export function useWhatsNewPrompt(enabled: boolean) {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    AsyncStorage.getItem(SEEN_KEY)
      .then((seen) => {
        if (!cancelled && seen !== WHATS_NEW_VERSION) setVisible(true);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [enabled]);

  const close = () => {
    setVisible(false);
    AsyncStorage.setItem(SEEN_KEY, WHATS_NEW_VERSION).catch(() => {});
  };

  return { visible, close };
}

/** Full-screen "What's new" page: release highlights and how the spin wheel works. */
export default function WhatsNew({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const { t } = useLocale();
  const insets = useSafeAreaInsets();
  const slices = useMemo(() => buildSlices(readyMadeWheel()), []);

  const turn = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!visible) return;
    const loop = Animated.loop(
      Animated.timing(turn, {
        toValue: 1,
        duration: 16000,
        easing: Easing.linear,
        useNativeDriver: true,
      }),
    );
    loop.start();
    return () => loop.stop();
  }, [visible, turn]);
  const rotate = turn.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] });

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <StatusBar style="light" />
      <View style={styles.page}>
        <ScrollView
          contentContainerStyle={{ paddingBottom: spacing['2xl'] }}
          showsVerticalScrollIndicator={false}
          bounces={false}
        >
          <LinearGradient
            colors={HERO}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={[styles.hero, { paddingTop: insets.top + spacing['2xl'] }]}
          >
            <View style={[styles.glow, styles.glowA]} />
            <View style={[styles.glow, styles.glowB]} />
            <AppText style={[styles.spark, { top: insets.top + 54, left: '12%' }]}>✨</AppText>
            <AppText style={[styles.spark, { top: insets.top + 150, right: '10%' }]}>⭐</AppText>
            <AppText style={[styles.spark, styles.sparkSmall, { top: insets.top + 196, left: '18%' }]}>
              🌟
            </AppText>

            <View style={styles.badge}>
              <AppText variant="label" color={palette.ink} weight="800">
                {t('whatsNew.badge', { version: WHATS_NEW_VERSION })}
              </AppText>
            </View>

            <View style={styles.wheelWrap}>
              <View style={styles.pointer} />
              <View style={styles.wheelRim}>
                <Animated.View style={{ transform: [{ rotate }] }}>
                  <WheelFace slices={slices} size={WHEEL_SIZE} labels={false} />
                </Animated.View>
                <View style={styles.hub}>
                  <AppText style={styles.hubStar}>⭐</AppText>
                </View>
              </View>
            </View>

            <AppText variant="display" color="#fff" align="center">
              {t('whatsNew.title')}
            </AppText>
            <AppText variant="body" color="rgba(255,255,255,0.88)" align="center" style={styles.heroSub}>
              {t('whatsNew.subtitle')}
            </AppText>
          </LinearGradient>

          <View style={styles.body}>
            <AppText variant="heading" style={styles.sectionTitle}>
              {t('whatsNew.highlights')}
            </AppText>
            <View style={styles.card}>
              {HIGHLIGHTS.map((h, i) => (
                <View key={h.key} style={[styles.row, i > 0 && styles.rowDivider]}>
                  <View style={[styles.rowIcon, { backgroundColor: h.bg }]}>
                    <AppText style={styles.rowEmoji}>{h.emoji}</AppText>
                  </View>
                  <View style={styles.rowText}>
                    <AppText variant="bodyStrong" weight="700">
                      {t(`whatsNew.h_${h.key}_title`)}
                    </AppText>
                    <AppText variant="caption" color="textMuted" style={styles.rowBody}>
                      {t(`whatsNew.h_${h.key}_body`)}
                    </AppText>
                  </View>
                </View>
              ))}
            </View>

            <AppText variant="heading" style={styles.sectionTitle}>
              {t('whatsNew.how_title')}
            </AppText>
            <View style={styles.card}>
              {STEPS.map((s, i) => (
                <View key={s.key} style={styles.step}>
                  <View style={styles.stepRail}>
                    <View style={styles.stepDot}>
                      <AppText variant="bodyStrong" color="#fff" weight="800">
                        {i + 1}
                      </AppText>
                    </View>
                    {i < STEPS.length - 1 ? <View style={styles.stepLine} /> : null}
                  </View>
                  <View style={[styles.rowText, i < STEPS.length - 1 && styles.stepGap]}>
                    <AppText variant="bodyStrong" weight="700">
                      {s.emoji} {t(`whatsNew.${s.key}_title`)}
                    </AppText>
                    <AppText variant="caption" color="textMuted" style={styles.rowBody}>
                      {t(`whatsNew.${s.key}_body`)}
                    </AppText>
                  </View>
                </View>
              ))}
            </View>

            <View style={[styles.tip, styles.note]}>
              <AppText style={styles.tipEmoji}>✏️</AppText>
              <AppText variant="caption" color={palette.ink} style={styles.rowText}>
                {t('whatsNew.task_note')}
              </AppText>
            </View>

            <View style={styles.tip}>
              <AppText style={styles.tipEmoji}>💡</AppText>
              <AppText variant="caption" color={palette.ink} style={styles.rowText}>
                {t('wheel.how_kids_earn')}
              </AppText>
            </View>
          </View>
        </ScrollView>

        <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, spacing.lg) }]}>
          <Button title={t('whatsNew.cta')} size="lg" fullWidth onPress={onClose} />
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.bg },
  hero: {
    alignItems: 'center',
    paddingHorizontal: spacing['2xl'],
    paddingBottom: spacing['3xl'],
    borderBottomLeftRadius: 36,
    borderBottomRightRadius: 36,
    overflow: 'hidden',
  },
  glow: { position: 'absolute', borderRadius: radii.pill },
  glowA: { width: 260, height: 260, top: -90, right: -80, backgroundColor: 'rgba(255,255,255,0.08)' },
  glowB: { width: 200, height: 200, bottom: -70, left: -70, backgroundColor: 'rgba(255,201,60,0.12)' },
  spark: { position: 'absolute', fontSize: 22, lineHeight: 28 },
  sparkSmall: { fontSize: 15, lineHeight: 20 },
  badge: {
    backgroundColor: palette.star,
    borderRadius: radii.pill,
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
  },
  wheelWrap: { alignItems: 'center', marginTop: spacing.xl, marginBottom: spacing.xl },
  pointer: {
    width: 0,
    height: 0,
    borderLeftWidth: 11,
    borderRightWidth: 11,
    borderTopWidth: 18,
    borderLeftColor: 'transparent',
    borderRightColor: 'transparent',
    borderTopColor: palette.star,
    marginBottom: -8,
    zIndex: 2,
  },
  wheelRim: {
    padding: 7,
    borderRadius: radii.pill,
    backgroundColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
    ...shadows.lg,
  },
  hub: {
    position: 'absolute',
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
    ...shadows.sm,
  },
  hubStar: { fontSize: 20, lineHeight: 26 },
  heroSub: { marginTop: spacing.sm, maxWidth: 320 },
  body: { paddingHorizontal: spacing.xl },
  sectionTitle: { marginTop: spacing['2xl'], marginBottom: spacing.md },
  card: {
    backgroundColor: colors.card,
    borderRadius: radii.xl,
    padding: spacing.lg,
    ...shadows.sm,
  },
  row: { flexDirection: 'row', alignItems: 'center', paddingVertical: spacing.md },
  rowDivider: { borderTopWidth: 1, borderTopColor: colors.border },
  rowIcon: {
    width: 46,
    height: 46,
    borderRadius: radii.md,
    alignItems: 'center',
    justifyContent: 'center',
    marginEnd: spacing.md,
  },
  rowEmoji: { fontSize: 22, lineHeight: 28 },
  rowText: { flex: 1 },
  rowBody: { marginTop: 2, lineHeight: 19 },
  step: { flexDirection: 'row' },
  stepRail: { alignItems: 'center', marginEnd: spacing.md },
  stepDot: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepLine: { flex: 1, width: 2, backgroundColor: palette.primarySoft, marginVertical: 4 },
  stepGap: { paddingBottom: spacing.xl },
  tip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: palette.starSoft,
    borderRadius: radii.lg,
    padding: spacing.lg,
    marginTop: spacing.lg,
  },
  note: { backgroundColor: palette.infoSoft },
  tipEmoji: { fontSize: 20, lineHeight: 26, marginEnd: spacing.md },
  footer: {
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.md,
    backgroundColor: colors.bg,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
});
