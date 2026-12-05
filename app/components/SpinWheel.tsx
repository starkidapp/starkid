import * as Haptics from 'expo-haptics';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, Modal, StyleSheet, View } from 'react-native';
import { AppText, Button, ModalBackdrop } from '@/components/ui';
import { colors, palette, radii, shadows, spacing } from '@/constants/theme';
import { t } from '@/lib/i18n';
import { CHANCE_WEIGHT, type Prize } from '../context/KidContext';

/** Slice colours (fill + readable text), reused round the wheel. */
const SLICE_COLORS = [
  { bg: '#6C63FF', fg: '#FFFFFF' },
  { bg: '#FFC83D', fg: '#3A2A00' },
  { bg: '#2468D1', fg: '#FFFFFF' },
  { bg: '#FFA23A', fg: '#2B1600' },
  { bg: '#0F7F6C', fg: '#FFFFFF' },
  { bg: '#FF9FBF', fg: '#4A0F24' },
  { bg: '#4B3FD6', fg: '#FFFFFF' },
  { bg: '#7FE0C3', fg: '#063B30' },
];

const SIZE = 290;
const R = SIZE / 2;
const FULL_TURNS = 5;
const DURATION = 4200;
/** Widest triangle used to draw a slice; bigger slices are drawn from several. */
const MAX_PIECE = 30;
/** Label box: widest it gets, and its rough distance from the centre (used to fit small slices). */
const LABEL_W = 84;
const LABEL_R = R - 50;

type Slice = Prize & { from: number; span: number; color: (typeof SLICE_COLORS)[number] };

export function buildSlices(prizes: Prize[]): Slice[] {
  const total = prizes.reduce((a, p) => a + CHANCE_WEIGHT[p.chance], 0) || 1;
  let at = 0;
  return prizes.map((p, i) => {
    const span = (CHANCE_WEIGHT[p.chance] / total) * 360;
    const from = at;
    at += span;
    return { ...p, from, span, color: SLICE_COLORS[i % SLICE_COLORS.length] };
  });
}

function pickSlice(slices: Slice[]) {
  let roll = Math.random() * 360;
  for (let i = 0; i < slices.length; i++) {
    roll -= slices[i].span;
    if (roll < 0) return i;
  }
  return slices.length - 1;
}

export function prizeLabel(p: Pick<Prize, 'type' | 'stars' | 'name'>) {
  return p.type === 'stars' ? t('wheel.stars_prize', { count: p.stars || 1 }) : p.name;
}

/** A wedge of the wheel: one or more triangles with their apex at the centre. */
function Wedge({ from, span, color }: { from: number; span: number; color: string }) {
  const pieces = Math.max(1, Math.ceil(span / MAX_PIECE));
  const piece = span / pieces;
  // Slight overlap hides the hairline seam between neighbouring triangles.
  const half = Math.ceil((R + 2) * Math.tan(((piece / 2 + 0.6) * Math.PI) / 180)) + 1;
  return (
    <>
      {Array.from({ length: pieces }, (_, k) => (
        <View
          key={k}
          pointerEvents="none"
          style={[styles.holder, { transform: [{ rotate: `${from + piece * (k + 0.5)}deg` }] }]}
        >
          <View
            style={{
              position: 'absolute',
              left: R - half,
              top: -2,
              width: 0,
              height: 0,
              borderLeftWidth: half,
              borderRightWidth: half,
              borderTopWidth: R + 2,
              borderLeftColor: 'transparent',
              borderRightColor: 'transparent',
              borderTopColor: color,
            }}
          />
        </View>
      ))}
    </>
  );
}

export function WheelFace({
  slices,
  size = SIZE,
  labels = true,
}: {
  slices: Slice[];
  size?: number;
  /** Prize names on the slices; off for small previews, where they'd be too tiny to read. */
  labels?: boolean;
}) {
  const scale = size / SIZE;
  return (
    <View style={{ width: size, height: size }}>
      <View style={[styles.wheel, { transform: [{ scale }], left: (size - SIZE) / 2, top: (size - SIZE) / 2 }]}>
        {slices.map((s) => (
          <Wedge key={s.id} from={s.from} span={s.span} color={s.color.bg} />
        ))}
        {slices.map((s) => {
          const mid = s.from + s.span / 2;
          // Labels on the lower half would read upside down: turn them the right way up.
          const flip = mid > 90 && mid < 270;
          // As wide as the slice is at the label's distance from the centre, so small slices fit too.
          const width = Math.min(LABEL_W, Math.floor(2 * LABEL_R * Math.tan(((s.span / 2) * Math.PI) / 180)) - 4);
          return (
            <View
              key={'l' + s.id}
              pointerEvents="none"
              style={[styles.holder, { transform: [{ rotate: `${mid}deg` }] }]}
            >
              <View
                style={[
                  styles.label,
                  { left: R - width / 2, width },
                  flip && { flexDirection: 'column-reverse', transform: [{ rotate: '180deg' }] },
                ]}
              >
                <AppText style={styles.labelEmoji}>{s.emoji}</AppText>
                {labels && s.span >= 18 ? (
                  <AppText
                    style={styles.labelText}
                    color={s.color.fg}
                    weight="800"
                    numberOfLines={2}
                    align="center"
                    adjustsFontSizeToFit
                    minimumFontScale={0.8}
                  >
                    {prizeLabel(s)}
                  </AppText>
                ) : null}
              </View>
            </View>
          );
        })}
      </View>
    </View>
  );
}

export default function SpinWheel({
  visible,
  kidName,
  prizes,
  onWin,
  onClose,
}: {
  visible: boolean;
  kidName: string;
  /** Prizes that are switched on. */
  prizes: Prize[];
  /** Called as soon as the prize is chosen, so closing mid-spin can't give a second spin. */
  onWin: (prize: Prize) => void;
  /** Called with the prize won, or null if the kid closed it without spinning. */
  onClose: (prize: Prize | null) => void;
}) {
  const slices = useMemo(() => buildSlices(prizes), [prizes]);
  const spin = useRef(new Animated.Value(0)).current;
  const pop = useRef(new Animated.Value(0)).current;
  const [endAngle, setEndAngle] = useState(0);
  const [phase, setPhase] = useState<'ready' | 'spinning' | 'won'>('ready');
  const [won, setWon] = useState<Slice | null>(null);
  const ticks = useRef<ReturnType<typeof setTimeout>[]>([]);

  const clearTicks = () => {
    ticks.current.forEach(clearTimeout);
    ticks.current = [];
  };

  useEffect(() => {
    if (!visible) return;
    spin.setValue(0);
    pop.setValue(0);
    setEndAngle(0);
    setPhase('ready');
    setWon(null);
    return clearTicks;
  }, [visible, spin, pop]);

  function start() {
    if (phase !== 'ready' || slices.length === 0) return;
    const slice = slices[pickSlice(slices)];
    // Land somewhere inside the slice (not on an edge) under the top pointer.
    const inside = slice.from + slice.span * (0.2 + Math.random() * 0.6);
    const target = FULL_TURNS * 360 + ((360 - inside) % 360);
    setEndAngle(target);
    setPhase('spinning');
    setWon(slice);
    onWin(slice);

    // A haptic "click" each time a slice edge passes the pointer.
    // Easing.out(cubic) covers p = 1 - (1 - t)^3, so an edge at angle a passes at t = 1 - cbrt(1 - a / target).
    clearTicks();
    const edges = slices.map((s) => s.from);
    for (let turn = 0; turn <= FULL_TURNS + 1; turn++) {
      for (const e of edges) {
        // Wheel rotation at which this edge reaches the pointer.
        const a = turn * 360 + ((360 - e) % 360);
        if (a <= 0 || a >= target) continue;
        const at = (1 - Math.cbrt(1 - a / target)) * DURATION;
        ticks.current.push(setTimeout(() => Haptics.selectionAsync().catch(() => {}), at));
      }
    }

    Animated.timing(spin, {
      toValue: 1,
      duration: DURATION,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start(() => {
      setPhase('won');
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      Animated.spring(pop, { toValue: 1, friction: 4, tension: 110, useNativeDriver: true }).start();
    });
  }

  const rotate = spin.interpolate({ inputRange: [0, 1], outputRange: ['0deg', `${endAngle}deg`] });
  const popScale = pop.interpolate({ inputRange: [0, 1], outputRange: [0.4, 1] });

  // While spinning the kid can't close it; the prize is already saved anyway.
  // Closing before spinning keeps the spin: the kid opens it again from the Spin button.
  const close = () => {
    if (phase === 'spinning') return;
    onClose(phase === 'won' ? won : null);
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={close}>
      <ModalBackdrop>
        {phase === 'won' && won ? (
          <Animated.View style={[styles.card, styles.wonCard, { transform: [{ scale: popScale }] }]}>
            <View style={styles.wonBadge}>
              <AppText style={styles.wonEmoji}>{won.emoji}</AppText>
            </View>
            <AppText variant="label" color="primary" align="center">
              {t('wheel.you_won')}
            </AppText>
            <AppText variant="display" align="center">
              {prizeLabel(won)}
            </AppText>
            <AppText variant="body" color="textMuted" align="center">
              {won.type === 'stars' ? t('wheel.won_stars_msg') : t('wheel.won_waiting_msg')}
            </AppText>
            <Button title={t('wheel.yay')} onPress={close} playful fullWidth />
          </Animated.View>
        ) : (
          <View style={styles.card}>
            <AppText variant="heading" align="center">
              {t('wheel.title', { name: kidName })}
            </AppText>
            <AppText variant="body" color="textMuted" align="center">
              {t('wheel.every_slice')}
            </AppText>

            <View style={styles.wheelArea}>
              <View style={styles.wheelBack} />
              <Animated.View style={[styles.spinner, { transform: [{ rotate }] }]}>
                <WheelFace slices={slices} />
              </Animated.View>
              <View pointerEvents="none" style={styles.hub}>
                <AppText style={styles.hubStar}>⭐</AppText>
              </View>
              <View pointerEvents="none" style={styles.pointerOutline} />
              <View pointerEvents="none" style={styles.pointer} />
            </View>

            <Button
              title={phase === 'spinning' ? t('wheel.spinning') : t('wheel.spin')}
              onPress={start}
              disabled={phase === 'spinning'}
              variant="secondary"
              size="lg"
              playful
              fullWidth
            />
            {phase === 'ready' ? (
              <Button title={t('wheel.spin_later')} variant="ghost" size="sm" haptic={false} onPress={close} />
            ) : (
              <AppText variant="caption" color="textMuted" align="center">
                {t('wheel.bigger_slices')}
              </AppText>
            )}
          </View>
        )}
      </ModalBackdrop>
    </Modal>
  );
}

const RIM = 8;

const styles = StyleSheet.create({
  card: {
    width: SIZE + RIM * 2 + spacing.xl * 2,
    maxWidth: '94%',
    alignSelf: 'center',
    backgroundColor: colors.card,
    borderRadius: radii.xl,
    padding: spacing.xl,
    gap: spacing.md,
    ...shadows.lg,
  },
  wonCard: { alignItems: 'center', paddingTop: spacing['3xl'], marginTop: 60 },
  wonBadge: {
    width: 120,
    height: 120,
    borderRadius: 60,
    marginTop: -100,
    backgroundColor: palette.starSoft,
    borderWidth: 6,
    borderColor: palette.star,
    alignItems: 'center',
    justifyContent: 'center',
  },
  wonEmoji: { fontSize: 60, lineHeight: 72 },
  wheelArea: {
    width: SIZE + RIM * 2,
    height: SIZE + RIM * 2 + 14,
    alignSelf: 'center',
  },
  wheelBack: {
    position: 'absolute',
    top: 14,
    left: 0,
    width: SIZE + RIM * 2,
    height: SIZE + RIM * 2,
    borderRadius: R + RIM,
    backgroundColor: '#fff',
    ...shadows.lg,
  },
  spinner: { position: 'absolute', top: 14 + RIM, left: RIM, width: SIZE, height: SIZE },
  wheel: {
    position: 'absolute',
    width: SIZE,
    height: SIZE,
    borderRadius: R,
    overflow: 'hidden',
    backgroundColor: palette.primary,
  },
  holder: { ...StyleSheet.absoluteFillObject },
  label: {
    position: 'absolute',
    top: 14,
    height: 74,
    alignItems: 'center',
    gap: 2,
  },
  labelEmoji: { fontSize: 26, lineHeight: 32 },
  labelText: { fontSize: 11, lineHeight: 13 },
  hub: {
    position: 'absolute',
    top: 14 + RIM + R - 32,
    left: RIM + R - 32,
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
    ...shadows.md,
  },
  hubStar: { fontSize: 34, lineHeight: 40 },
  pointerOutline: {
    position: 'absolute',
    top: 0,
    left: RIM + R - 20,
    width: 0,
    height: 0,
    borderLeftWidth: 20,
    borderRightWidth: 20,
    borderTopWidth: 40,
    borderLeftColor: 'transparent',
    borderRightColor: 'transparent',
    borderTopColor: '#fff',
  },
  pointer: {
    position: 'absolute',
    top: 4,
    left: RIM + R - 14,
    width: 0,
    height: 0,
    borderLeftWidth: 14,
    borderRightWidth: 14,
    borderTopWidth: 28,
    borderLeftColor: 'transparent',
    borderRightColor: 'transparent',
    borderTopColor: '#FF5C8A',
  },
});
