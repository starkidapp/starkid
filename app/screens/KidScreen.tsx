import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { ReactNode, useCallback, useEffect, useRef, useState } from 'react';
import {
  Alert,
  FlatList,
  LayoutAnimation,
  Platform,
  Pressable,
  StyleSheet,
  UIManager,
  View,
} from 'react-native';
import {
  AppText,
  Badge,
  Card,
  Dialog,
  EmptyState,
  PlayfulBackground,
  ProgressBar,
  Screen,
  SectionHeader,
  StarBadge,
  TextField,
} from '@/components/ui';
import { colors, palette, radii, shadows, spacing } from '@/constants/theme';
import KidAvatar from '../components/KidAvatar';
import ScreenHeader from '../components/ScreenHeader';
import SpinWheel, { prizeLabel } from '../components/SpinWheel';
import StarCelebration, { type Celebration } from '../components/StarCelebration';
import { spinDaysFor, useKids, type Kid, type SpinProgress, type SpinWin, type Task } from '../context/KidContext';
import { t } from "@/lib/i18n";
import { useToast } from '../context/ToastContext';

// Each task gets its own colour so the list reads as a rainbow, not a grey stack.
const TASK_COLORS = [
  { main: palette.primary, soft: palette.primarySoft },
  { main: palette.accent, soft: palette.accentSoft },
  { main: palette.info, soft: palette.infoSoft },
  { main: palette.danger, soft: palette.dangerSoft },
  { main: palette.success, soft: palette.successSoft },
] as const;

export default function KidScreen() {
  const router = useRouter();
  const {
    kids,
    tasks,
    toggleCompletion,
    hasCompletedToday,
    getKidStars,
    getChallengeStars,
    getLeaderIds,
    completions,
    getAvailableSpins,
    getSpinProgress,
    isDailySpinOn,
    hasDailySpinToday,
    recordSpin,
    getWheel,
    spins,
  } = useKids();
  const leaderIds = getLeaderIds();
  const [selectedKid, setSelectedKid] = useState<Kid | null>(null);
  const [expandedTaskId, setExpandedTaskId] = useState<string | null>(null);
  const [pinModalVisible, setPinModalVisible] = useState(false);
  const [pinValue, setPinValue] = useState('');
  const [pinTargetId, setPinTargetId] = useState<string | null>(null);

  const [celebration, setCelebration] = useState<Celebration | null>(null);
  const clearCelebration = useCallback(() => setCelebration(null), []);
  const [spinOpen, setSpinOpen] = useState(false);
  // New key each time the wheel opens: a fresh Modal always shows, even if an earlier one
  // couldn't (iOS can't show a Modal while another popup, like the PIN box, is up).
  const [spinKey, setSpinKey] = useState(0);
  const spinTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pinOpenRef = useRef(false);
  useEffect(() => {
    pinOpenRef.current = pinModalVisible;
  }, [pinModalVisible]);
  const { showToast } = useToast();
  const openWheel = useCallback(() => {
    if (spinTimer.current) clearTimeout(spinTimer.current);
    spinTimer.current = null;
    setSpinKey((k) => k + 1);
    setSpinOpen(true);
  }, []);
  useEffect(() => () => {
    if (spinTimer.current) clearTimeout(spinTimer.current);
  }, []);

  // Spins are earned by finishing a spin-reward task (set by a parent for this kid) N days in a row.
  const spinTasks = selectedKid ? tasks.filter((tk) => spinDaysFor(tk, selectedKid.id) != null) : [];
  const spinsLeft = selectedKid ? getAvailableSpins(selectedKid.id).length : 0;
  // Daily spin: finishing every step of every task today (a parent can turn it off per kid).
  const allSteps = tasks.flatMap((tk) => tk.subtasks.map((st) => ({ taskId: tk.id, subtaskId: st.id })));
  const daily =
    selectedKid && isDailySpinOn(selectedKid.id) && allSteps.length > 0
      ? {
          done: allSteps.filter((st) => hasCompletedToday(selectedKid.id, st.taskId, st.subtaskId)).length,
          total: allSteps.length,
          earned: hasDailySpinToday(selectedKid.id),
        }
      : null;
  const wheelPrizes = selectedKid ? getWheel(selectedKid.id).filter((p) => p.on) : [];
  const canSpin = wheelPrizes.length > 0;
  const myPrizes = selectedKid
    ? spins.filter((w) => w.kidId === selectedKid.id).sort((a, b) => b.wonAt - a.wonAt)
    : [];

  useEffect(() => {
    if (Platform.OS === 'android' && UIManager.setLayoutAnimationEnabledExperimental) {
      UIManager.setLayoutAnimationEnabledExperimental(true);
    }
  }, []);

  function markSubtask(taskId: string, subtaskId: string) {
    if (!selectedKid) {
      Alert.alert(
        t('kidScreen.pick_first_title'),
        t('kidScreen.pick_first_msg'),
      );
      return;
    }
    try {
      const res = toggleCompletion(selectedKid.id, taskId, subtaskId);
      if (res && res.added) {
        LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
        const task = tasks.find((tk) => tk.id === taskId);
        const total = task?.subtasks.length || 0;
        const today = new Date().toISOString().slice(0, 10);
        const existing = completions.filter(
          (c) => c.kidId === selectedKid.id && c.taskId === taskId && c.date === today,
        ).length;
        const nowDone = existing + 1;
        const stars = task?.subtasks.find((st) => st.id === subtaskId)?.stars ?? 1;
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
        setCelebration({ id: Date.now(), stars, taskDone: total > 0 && nowDone >= total });
        // That step completed a streak: open the spin wheel once the celebration ends.
        if (res.spinEarned && canSpin) {
          if (spinTimer.current) clearTimeout(spinTimer.current);
          spinTimer.current = setTimeout(() => {
            spinTimer.current = null;
            // The spin stays saved; the kid can open it from the Spin button.
            if (!pinOpenRef.current) openWheel();
          }, 1900);
        }
      } else {
        // Already done today — the chip already shows "✓ Done", so no pop-up.
        Haptics.selectionAsync().catch(() => {});
      }
    } catch (err) {
      console.warn('toggleCompletion error', err);
      Alert.alert(t('kidScreen.error_title'), t('kidScreen.error_msg'));
    }
  }

  function tryOpenKid(kid: Kid) {
    if (spinTimer.current) clearTimeout(spinTimer.current);
    spinTimer.current = null;
    setSpinOpen(false);
    setPinTargetId(kid.id);
    setPinValue('');
    setPinModalVisible(true);
  }

  function verifyPin() {
    if (!pinTargetId) return;
    const kid = kids.find((k) => k.id === pinTargetId);
    if (!kid) return;
    if (kid.pin === pinValue) {
      setSelectedKid(kid);
      setPinModalVisible(false);
    } else {
      setPinValue('');
      Alert.alert(
        t('kidScreen.wrong_pin'),
        t('kidScreen.wrong_pin_msg'),
      );
    }
  }

  const bonuses = selectedKid
    ? completions.filter((c) => c.kidId === selectedKid.id && c.isBonus)
    : [];
  const penalties = selectedKid
    ? completions.filter((c) => c.kidId === selectedKid.id && c.isPenalty)
    : [];
  const penaltyTotal = penalties.reduce((s, n) => s + (n.stars || 0), 0);

  return (
    <View style={{ flex: 1 }}>
      <PlayfulBackground />
      <ScreenHeader
        title={selectedKid ? selectedKid.name : t('kidScreen.who_are_you')}
        onBackPress={() => router.back()}
        transparent
      />
      <Screen padded={false} topInset={false} background="transparent">
        <FlatList
          data={tasks}
          keyExtractor={(item) => item.id}
          contentContainerStyle={[styles.list, spinsLeft > 0 && canSpin && { paddingBottom: 120 }]}
          ListHeaderComponent={
            <View style={styles.header}>
              {!selectedKid ? (
                <BubbleBanner colors={[palette.primary, '#9B5CFF']}>
                  <AppText style={styles.bannerEmoji}>🌟</AppText>
                  <View style={{ flex: 1 }}>
                    <AppText variant="heading" color="#fff">
                      {t('kidScreen.hello')}
                    </AppText>
                    <AppText variant="caption" color="rgba(255,255,255,0.92)">
                      {t('kidScreen.hello_sub')}
                    </AppText>
                  </View>
                </BubbleBanner>
              ) : null}

              <FlatList
                horizontal
                showsHorizontalScrollIndicator={false}
                data={kids}
                keyExtractor={(item) => item.id}
                contentContainerStyle={styles.kidRow}
                renderItem={({ item, index }) => (
                  <KidAvatar
                    item={item}
                    tint={TASK_COLORS[index % TASK_COLORS.length]}
                    selected={selectedKid?.id === item.id}
                    onPress={() => tryOpenKid(item)}
                    challengeStars={getChallengeStars(item.id)}
                    crowned={leaderIds.includes(item.id)}
                  />
                )}
                ListEmptyComponent={
                  <AppText variant="body" color="textMuted">
                    {t('kidScreen.no_kids')}
                  </AppText>
                }
              />

              {selectedKid ? (
                <BubbleBanner colors={[palette.accent, palette.star]}>
                  <View style={styles.totals}>
                    <AppText variant="label" color="rgba(255,255,255,0.95)">
                      {t('kidScreen.total_stars')}
                    </AppText>
                    <AppText variant="display" color="#fff">
                      {getKidStars(selectedKid.id)} ⭐
                    </AppText>
                  </View>
                  <AppText style={styles.trophy}>🏆</AppText>
                </BubbleBanner>
              ) : null}

              {selectedKid && canSpin && (daily || spinTasks.length > 0 || spinsLeft > 0) ? (
                <SpinCard
                  spinsLeft={spinsLeft}
                  daily={daily}
                  goals={spinTasks.map((tk) => ({ task: tk, ...getSpinProgress(selectedKid.id, tk) }))}
                  onSpin={openWheel}
                />
              ) : null}

              {selectedKid && myPrizes.length > 0 ? <MyPrizes wins={myPrizes} /> : null}

              {selectedKid && bonuses.length > 0 ? (
                <View style={styles.section}>
                  <SectionHeader title={t('kidScreen.bonuses')} emoji="🎊" />
                  {bonuses.map((b) => (
                    <RewardRow
                      key={b.id}
                      tone="success"
                      amount={`+${b.stars}`}
                      title={b.reason || t('kidScreen.bonus')}
                      date={b.date}
                    />
                  ))}
                </View>
              ) : null}

              {selectedKid && penalties.length > 0 ? (
                <View style={styles.section}>
                  <SectionHeader title={t('kidScreen.penalties')} emoji="⚠️" />
                  {penalties.map((p) => (
                    <RewardRow
                      key={p.id}
                      tone="danger"
                      amount={`-${p.stars}`}
                      title={p.reason || t('kidScreen.penalty')}
                      date={p.date}
                    />
                  ))}
                </View>
              ) : null}

              <SectionHeader title={t('kidScreen.tasks')} emoji="✅" style={styles.tasksHeading} />
            </View>
          }
          renderItem={({ item, index }) => {
            const tint = TASK_COLORS[index % TASK_COLORS.length];
            const total = item.subtasks.length;
            const doneCount = item.subtasks.filter((s) =>
              hasCompletedToday(selectedKid?.id || '', item.id, s.id),
            ).length;
            const taskStars = item.subtasks.reduce((a, b) => a + b.stars, 0);
            const expanded = expandedTaskId === item.id;
            const allDone = total > 0 && doneCount === total;

            return (
              <Card style={{ ...styles.taskCard, borderLeftColor: tint.main }} padding="none">
                <Pressable
                  onPress={() => {
                    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
                    setExpandedTaskId(expanded ? null : item.id);
                  }}
                  style={({ pressed }) => [styles.taskRow, pressed && { opacity: 0.7 }]}
                >
                  <View
                    style={[
                      styles.taskStatusDot,
                      { backgroundColor: allDone ? palette.success : tint.soft },
                    ]}
                  >
                    {allDone ? (
                      <Ionicons name="checkmark" size={16} color="#fff" />
                    ) : (
                      <AppText variant="caption" color={tint.main} weight="700">
                        {doneCount}
                      </AppText>
                    )}
                  </View>
                  <AppText
                    variant="bodyStrong"
                    style={[styles.taskRowTitle, allDone && styles.strike]}
                    color={allDone ? 'textMuted' : 'text'}
                    numberOfLines={1}
                  >
                    {item.title || item.subtasks[0]?.title}
                  </AppText>
                  {selectedKid && spinDaysFor(item, selectedKid.id) != null ? (
                    <Badge tone="primary" size="sm" style={styles.centered}>
                      {`🎡 ${getSpinProgress(selectedKid.id, item).count}/${spinDaysFor(item, selectedKid.id)}`}
                    </Badge>
                  ) : null}
                  <StarBadge count={taskStars} size="sm" />
                  <Ionicons
                    name={expanded ? 'chevron-up' : 'chevron-down'}
                    size={18}
                    color={colors.textFaint}
                  />
                </Pressable>

                {expanded ? (
                  <View style={styles.taskDetail}>
                    <ProgressBar value={doneCount} total={total} label style={styles.progress} />
                    <View style={styles.subtasks}>
                      {item.subtasks.map((st) => {
                        const done = hasCompletedToday(selectedKid?.id || '', item.id, st.id);
                        return (
                          <Pressable
                            key={st.id}
                            onPress={() => markSubtask(item.id, st.id)}
                            style={({ pressed }) => [
                              styles.subtaskChip,
                              { backgroundColor: done ? palette.successSoft : colors.inputBg },
                              pressed && { opacity: 0.85 },
                            ]}
                          >
                            <View style={{ flex: 1 }}>
                              <AppText
                                variant="bodyStrong"
                                color={done ? 'success' : 'text'}
                                style={done && styles.strike}
                              >
                                {st.title}
                              </AppText>
                              <AppText variant="caption" color="textMuted">
                                {st.stars} ⭐
                              </AppText>
                            </View>
                            <Badge tone={done ? 'success' : 'primary'} size="sm">
                              {done ? t('kidScreen.done') : t('kidScreen.mark')}
                            </Badge>
                          </Pressable>
                        );
                      })}
                    </View>
                    {penaltyTotal > 0 ? (
                      <Badge tone="danger" size="sm" style={{ marginTop: spacing.sm }}>
                        {t('kidScreen.penalties_total', { stars: penaltyTotal })}
                      </Badge>
                    ) : null}
                  </View>
                ) : null}
              </Card>
            );
          }}
          ListEmptyComponent={
            <EmptyState
              emoji="🗒️"
              title={t('kidScreen.no_tasks')}
              message={t('kidScreen.no_tasks_msg')}
            />
          }
        />

      </Screen>

      <StarCelebration celebration={celebration} onDone={clearCelebration} />

      {selectedKid && canSpin && spinsLeft > 0 && !spinOpen ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('wheel.spin')}
          onPress={openWheel}
          style={({ pressed }) => [styles.spinFab, pressed && { transform: [{ scale: 0.95 }] }]}
        >
          <AppText style={styles.spinFabEmoji}>🎡</AppText>
          <AppText variant="bodyStrong" color="#fff">
            {t('wheel.spin_fab')}
          </AppText>
          {spinsLeft > 1 ? (
            <View style={styles.spinFabCount}>
              <AppText variant="caption" weight="800" color={palette.danger}>
                {spinsLeft}
              </AppText>
            </View>
          ) : null}
        </Pressable>
      ) : null}

      <SpinWheel
        key={spinKey}
        visible={spinOpen && !!selectedKid}
        kidName={selectedKid?.name || ''}
        prizes={wheelPrizes}
        onWin={(prize) => {
          if (selectedKid) recordSpin(selectedKid.id, prize, t('wheel.star_reason'));
        }}
        onClose={(prize) => {
          setSpinOpen(false);
          if (!prize) showToast(t('wheel.saved_for_later'));
          if (prize?.type === 'stars') {
            setCelebration({ id: Date.now(), stars: prize.stars || 1, taskDone: false });
          }
        }}
      />

      <Dialog
        visible={pinModalVisible}
        onClose={() => setPinModalVisible(false)}
        title={t('kidScreen.enter_pin')}
        actions={[
          { label: t('kidScreen.cancel'), variant: 'ghost', onPress: () => setPinModalVisible(false) },
          { label: t('kidScreen.unlock'), onPress: verifyPin },
        ]}
      >
        <TextField
          value={pinValue}
          onChangeText={(v) => setPinValue(v.replace(/[^0-9]/g, '').slice(0, 4))}
          keyboardType="number-pad"
          placeholder="1234"
          maxLength={4}
          secureToggle
          autoFocus
        />
      </Dialog>
    </View>
  );
}

/** Gradient banner with soft white circles floating inside it. */
function BubbleBanner({
  colors: gradient,
  children,
}: {
  colors: readonly [string, string];
  children: ReactNode;
}) {
  return (
    <LinearGradient
      colors={gradient}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={styles.banner}
    >
      <View pointerEvents="none" style={[styles.bannerCircle, styles.bannerCircleA]} />
      <View pointerEvents="none" style={[styles.bannerCircle, styles.bannerCircleB]} />
      <View pointerEvents="none" style={[styles.bannerRing, styles.bannerRingA]} />
      <View pointerEvents="none" style={[styles.bannerDot, { top: 14, left: '52%' }]} />
      <View pointerEvents="none" style={[styles.bannerDot, { bottom: 12, left: '30%' }]} />
      {children}
    </LinearGradient>
  );
}

/** Spins ready to use, and how far the kid is toward the next spin from each spin task. */
function SpinCard({
  spinsLeft,
  daily,
  goals,
  onSpin,
}: {
  spinsLeft: number;
  daily: { done: number; total: number; earned: boolean } | null;
  goals: ({ task: Task } & SpinProgress)[];
  onSpin: () => void;
}) {
  return (
    <View style={styles.section}>
      {spinsLeft > 0 ? (
        <Pressable onPress={onSpin} style={({ pressed }) => pressed && { opacity: 0.85 }}>
          <BubbleBanner colors={['#9B5CFF', palette.danger]}>
            <AppText style={styles.bannerEmoji}>🎡</AppText>
            <View style={{ flex: 1 }}>
              <AppText variant="heading" color="#fff">
                {t('wheel.ready_title')}
              </AppText>
              <AppText variant="caption" color="rgba(255,255,255,0.92)">
                {t('wheel.spins_ready', { count: spinsLeft })}
              </AppText>
            </View>
            <Ionicons name="chevron-forward" size={26} color="#fff" />
          </BubbleBanner>
        </Pressable>
      ) : null}
      {daily ? (
        <Card style={styles.spinCard} padding="md">
          <AppText style={styles.spinEmoji}>{daily.earned ? '🎉' : '☀️'}</AppText>
          <View style={{ flex: 1, gap: spacing.xs }}>
            <AppText variant="bodyStrong">{t('wheel.daily_title')}</AppText>
            <AppText variant="caption" color="textMuted">
              {daily.earned
                ? t('wheel.daily_earned')
                : t('wheel.locked_msg', { count: daily.total - daily.done })}
            </AppText>
            {daily.earned ? null : <ProgressBar value={daily.done} total={daily.total} />}
          </View>
          <Badge tone={daily.earned ? 'success' : 'neutral'} size="sm" style={styles.centered}>
            {daily.earned ? t('wheel.done_today') : `${daily.done}/${daily.total}`}
          </Badge>
        </Card>
      ) : null}
      {goals.map(({ task, count, days, doneToday }) => (
        <Card key={task.id} style={styles.spinCard} padding="md">
          <AppText style={styles.spinEmoji}>{doneToday ? '🔥' : '🎡'}</AppText>
          <View style={{ flex: 1, gap: spacing.xs }}>
            <AppText variant="bodyStrong" numberOfLines={1}>
              {task.title}
            </AppText>
            <AppText variant="caption" color="textMuted">
              {days === 1
                ? t('wheel.goal_one_day')
                : t('wheel.goal_days', { count: days - count, total: days })}
            </AppText>
            <ProgressBar value={count} total={days} />
          </View>
          <Badge tone={doneToday ? 'success' : 'neutral'} size="sm" style={styles.centered}>
            {doneToday ? t('wheel.done_today') : `${count}/${days}`}
          </Badge>
        </Card>
      ))}
    </View>
  );
}

/** Everything the kid won on the wheel: real-world prizes first while they wait for a parent. */
function MyPrizes({ wins }: { wins: SpinWin[] }) {
  const waiting = wins.filter((w) => w.status === 'waiting');
  const received = wins.filter((w) => w.status === 'given').slice(0, 5);
  return (
    <View style={styles.section}>
      <SectionHeader title={t('wheel.my_prizes')} emoji="🎁" />
      {[...waiting, ...received].map((w) => (
        <Card
          key={w.id}
          style={{ ...styles.spinCard, ...(w.status === 'waiting' ? styles.waitingCard : null) }}
          padding="md"
        >
          <View style={styles.prizeCircle}>
            <AppText style={styles.prizeEmoji}>{w.emoji}</AppText>
          </View>
          <View style={{ flex: 1, gap: 2 }}>
            <AppText variant="bodyStrong">{prizeLabel(w)}</AppText>
            <AppText variant="caption" color="textMuted">
              {w.date}
            </AppText>
          </View>
          <Badge tone={w.status === 'waiting' ? 'warning' : 'success'} size="sm" style={styles.centered}>
            {w.status === 'waiting' ? t('wheel.waiting') : t('wheel.received')}
          </Badge>
        </Card>
      ))}
    </View>
  );
}

function RewardRow({
  tone,
  amount,
  title,
  date,
}: {
  tone: 'success' | 'danger';
  amount: string;
  title: string;
  date: string;
}) {
  return (
    <Card tone={tone} accentBar style={styles.rewardRow} padding="md">
      <Badge tone={tone === 'success' ? 'success' : 'danger'}>{amount}</Badge>
      <View style={{ flex: 1 }}>
        <AppText variant="bodyStrong">{title}</AppText>
        <AppText variant="caption" color="textMuted">
          {date}
        </AppText>
      </View>
      <Badge tone="neutral" size="sm" style={styles.centered}>
        {t('kidScreen.view_only')}
      </Badge>
    </Card>
  );
}

const styles = StyleSheet.create({
  spinFab: {
    position: 'absolute',
    right: spacing.lg,
    bottom: spacing['3xl'],
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    paddingVertical: spacing.sm,
    paddingLeft: spacing.md,
    paddingRight: spacing.lg,
    borderRadius: radii.pill,
    backgroundColor: '#9B5CFF',
    borderWidth: 3,
    borderColor: '#fff',
    ...shadows.lg,
  },
  spinFabEmoji: { fontSize: 26, lineHeight: 32 },
  spinFabCount: {
    position: 'absolute',
    top: -8,
    right: -6,
    minWidth: 24,
    height: 24,
    paddingHorizontal: 4,
    borderRadius: 12,
    backgroundColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  list: { padding: spacing.xl, paddingBottom: spacing['4xl'] },
  header: { gap: spacing.lg },
  kidRow: { gap: spacing.md, paddingVertical: spacing.sm, paddingRight: spacing.lg },
  totals: { flex: 1, alignItems: 'flex-start', gap: spacing.xs },
  trophy: { fontSize: 44 },
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.xl,
    borderRadius: radii.xl,
    overflow: 'hidden',
    ...shadows.md,
  },
  bannerEmoji: { fontSize: 40 },
  bannerCircle: {
    position: 'absolute',
    borderRadius: radii.pill,
    backgroundColor: 'rgba(255,255,255,0.16)',
  },
  bannerCircleA: { width: 140, height: 140, top: -60, right: -30 },
  bannerCircleB: { width: 90, height: 90, bottom: -45, left: -20 },
  bannerRing: {
    position: 'absolute',
    borderRadius: radii.pill,
    borderWidth: 4,
    borderColor: 'rgba(255,255,255,0.28)',
  },
  bannerRingA: { width: 54, height: 54, bottom: 10, right: 70 },
  bannerDot: {
    position: 'absolute',
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: 'rgba(255,255,255,0.55)',
  },
  section: { gap: spacing.sm },
  tasksHeading: { marginTop: spacing.sm },
  taskCard: { marginBottom: spacing.md, overflow: 'hidden', borderLeftWidth: 5 },
  taskRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.lg,
  },
  taskStatusDot: {
    width: 30,
    height: 30,
    borderRadius: radii.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  taskRowTitle: { flex: 1 },
  taskDetail: {
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.lg,
    gap: spacing.md,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingTop: spacing.md,
  },
  progress: { marginTop: spacing.xs },
  subtasks: { gap: spacing.sm },
  subtaskChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.md,
    borderRadius: radii.md,
  },
  strike: { textDecorationLine: 'line-through' },
  spinCard: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  centered: { alignSelf: 'center' },
  spinEmoji: { fontSize: 34, lineHeight: 42 },
  waitingCard: { borderWidth: 2, borderColor: palette.star },
  prizeCircle: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: palette.starSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  prizeEmoji: { fontSize: 26, lineHeight: 32 },
  rewardRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
});
