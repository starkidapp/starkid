import { localDayKey } from '@/lib/dates';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import * as Haptics from 'expo-haptics';
import { ReactNode, useCallback, useEffect, useRef, useState } from 'react';
import {
  Alert,
  Animated,
  FlatList,
  LayoutAnimation,
  Modal,
  Platform,
  Pressable,
  ScrollView,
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
import { spinDaysFor, taskIsForKid, useKids, type Kid, type Note, type SpinProgress, type SpinWin, type Task } from '../context/KidContext';
import { currentLocale, isRTL, t } from "@/lib/i18n";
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
  const {
    kids,
    tasks,
    toggleCompletion,
    hasCompletedToday,
    getChallengeStars,
    getLeaderIds,
    completions,
    getAvailableSpins,
    getSpinProgress,
    getPendingNotes,
    answerNote,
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
  // Which full list (bonuses or penalties) is open in the bottom sheet.
  const [rewardSheet, setRewardSheet] = useState<RewardTone | null>(null);
  const [notesOpen, setNotesOpen] = useState(false);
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

  // Each kid sees only their own tasks (plus the "all kids" ones).
  const myTasks = selectedKid ? tasks.filter((tk) => taskIsForKid(tk, selectedKid.id)) : tasks;
  // Spins are earned by finishing a spin-reward task (set by a parent for this kid) N days in a row.
  const spinTasks = selectedKid ? tasks.filter((tk) => spinDaysFor(tk, selectedKid.id) != null) : [];
  const spinsLeft = selectedKid ? getAvailableSpins(selectedKid.id).length : 0;
  // Daily spin: finishing every step of every task today (a parent can turn it off per kid).
  const allSteps = myTasks.flatMap((tk) => tk.subtasks.map((st) => ({ taskId: tk.id, subtaskId: st.id })));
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
        const today = localDayKey();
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
  const bonusTotal = bonuses.reduce((s, n) => s + (n.stars || 0), 0);
  const waitingPrizes = myPrizes.filter((w) => w.status === 'waiting').length;
  const pendingNotes = selectedKid ? getPendingNotes(selectedKid.id) : [];
  const pillCount = [bonuses, penalties, myPrizes].filter((l) => l.length > 0).length;

  return (
    <View style={{ flex: 1 }}>
      <PlayfulBackground />
      <ScreenHeader
        title={selectedKid ? selectedKid.name : t('kidScreen.who_are_you')}
        transparent
      />
      <Screen padded={false} topInset={false} background="transparent">
        <FlatList
          data={myTasks}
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

              {selectedKid && canSpin && (daily || spinTasks.length > 0 || spinsLeft > 0) ? (
                <SpinCard
                  spinsLeft={spinsLeft}
                  daily={daily}
                  goals={spinTasks.map((tk) => ({ task: tk, ...getSpinProgress(selectedKid.id, tk) }))}
                  onSpin={openWheel}
                />
              ) : null}

              {selectedKid && pendingNotes.length > 0 ? (
                <NotesLine notes={pendingNotes} onPress={() => setNotesOpen(true)} />
              ) : null}

              {selectedKid && pillCount > 0 ? (
                <View style={styles.rewardPills}>
                  {bonuses.length > 0 ? (
                    <RewardPill
                      tone="success"
                      label={t('kidScreen.bonuses')}
                      count={bonuses.length}
                      total={`+${bonusTotal} ⭐`}
                      compact={pillCount > 2}
                      onPress={() => setRewardSheet('success')}
                    />
                  ) : null}
                  {penalties.length > 0 ? (
                    <RewardPill
                      tone="danger"
                      label={t('kidScreen.penalties_short')}
                      count={penalties.length}
                      total={`-${penaltyTotal} ⭐`}
                      compact={pillCount > 2}
                      onPress={() => setRewardSheet('danger')}
                    />
                  ) : null}
                  {myPrizes.length > 0 ? (
                    <RewardPill
                      tone="prize"
                      label={t('wheel.my_prizes')}
                      count={waitingPrizes}
                      total={`${myPrizes.length} 🎁`}
                      compact={pillCount > 2}
                      onPress={() => setRewardSheet('prize')}
                    />
                  ) : null}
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
            // Only penalties the parent attached to this task; the overall total lives in the summary pill.
            const taskPenaltyTotal = penalties
              .filter((p) => p.taskId === item.id)
              .reduce((s, p) => s + (p.stars || 0), 0);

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
                    {taskPenaltyTotal > 0 ? (
                      <Badge tone="danger" size="sm" style={{ marginTop: spacing.sm }}>
                        {t('kidScreen.penalties_total', { stars: taskPenaltyTotal })}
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

      <NotesSheet
        visible={notesOpen && pendingNotes.length > 0}
        notes={pendingNotes}
        onAnswer={(note) => {
          if (!selectedKid) return;
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
          answerNote(note.id, selectedKid.id);
          // The last answer empties the list, which closes the sheet.
          if (pendingNotes.length <= 1) setNotesOpen(false);
        }}
        onClose={() => setNotesOpen(false)}
      />

      <RewardSheet
        tone={rewardSheet}
        items={rewardSheet === 'danger' ? penalties : bonuses}
        wins={myPrizes}
        total={
          rewardSheet === 'prize'
            ? `${myPrizes.length} 🎁`
            : rewardSheet === 'danger'
              ? `-${penaltyTotal} ⭐`
              : `+${bonusTotal} ⭐`
        }
        onClose={() => setRewardSheet(null)}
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

const NOTE_INK = '#7A5600';
const NOTE_SOFT = '#FFF6CC';

/**
 * One slim line for every note the kid still has to answer: the count and the start of the
 * newest one. Always one row tall, so notes never push the tasks down; opens the full list.
 */
function NotesLine({ notes, onPress }: { notes: Note[]; onPress: () => void }) {
  // A gentle pulse so a new note isn't missed.
  const pulse = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1, duration: 700, useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 0, duration: 700, useNativeDriver: true }),
        Animated.delay(1200),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [pulse]);
  const scale = pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 1.18] });
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={t('notes.kid_count', { count: notes.length })}
      style={({ pressed }) => [styles.notesLine, pressed && { opacity: 0.85 }]}
    >
      <Animated.View style={[styles.notesIcon, { transform: [{ scale }] }]}>
        <Ionicons name="mail-unread" size={18} color={NOTE_INK} />
      </Animated.View>
      <View style={{ flex: 1 }}>
        <AppText variant="caption" style={{ color: NOTE_INK, fontWeight: '800' }} numberOfLines={1}>
          {t('notes.kid_title')}
        </AppText>
        <AppText variant="bodyStrong" numberOfLines={1}>
          {notes[0].text}
        </AppText>
      </View>
      <View style={[styles.rewardPillCount, { backgroundColor: NOTE_INK }]}>
        <AppText style={styles.rewardPillCountText}>{notes.length}</AppText>
      </View>
      <Ionicons name={isRTL() ? 'chevron-back' : 'chevron-forward'} size={16} color={NOTE_INK} />
    </Pressable>
  );
}

/** Bottom sheet with every note waiting for this kid; each has one button to answer it. */
function NotesSheet({
  visible,
  notes,
  onAnswer,
  onClose,
}: {
  visible: boolean;
  notes: Note[];
  onAnswer: (note: Note) => void;
  onClose: () => void;
}) {
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <View style={styles.sheetBackdrop}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel={t('kidScreen.close')} />
        <View style={styles.sheet}>
          <View style={styles.sheetHandle} />
          <View style={styles.sheetHeader}>
            <View style={[styles.sheetIcon, { backgroundColor: NOTE_SOFT }]}>
              <Ionicons name="mail-unread" size={22} color={NOTE_INK} />
            </View>
            <AppText variant="title" style={{ flex: 1 }} numberOfLines={1}>
              {t('notes.kid_title')}
            </AppText>
            <View style={[styles.sheetTotal, { backgroundColor: NOTE_SOFT }]}>
              <AppText style={{ color: NOTE_INK, fontWeight: '800' }}>{notes.length}</AppText>
            </View>
            <Pressable onPress={onClose} hitSlop={10} style={styles.sheetClose} accessibilityRole="button" accessibilityLabel={t('kidScreen.close')}>
              <Ionicons name="close" size={20} color={colors.textMuted} />
            </Pressable>
          </View>
          <ScrollView contentContainerStyle={styles.sheetList} showsVerticalScrollIndicator={false}>
            {notes.map((note) => (
              <View key={note.id} style={styles.noteItem}>
                <AppText variant="body" style={styles.noteText}>
                  {note.text}
                </AppText>
                <View style={styles.noteFooter}>
                  <AppText variant="caption" style={{ flex: 1, color: NOTE_INK, fontWeight: '700' }}>
                    {note.repeat === 'daily' ? t('notes.kid_every_day') : note.repeat === 'days' ? t('notes.kid_today') : ''}
                  </AppText>
                  <Pressable
                    onPress={() => onAnswer(note)}
                    accessibilityRole="button"
                    style={({ pressed }) => [styles.noteAnswer, pressed && { opacity: 0.85, transform: [{ scale: 0.97 }] }]}
                  >
                    <Ionicons name="checkmark" size={18} color="#fff" />
                    <AppText style={styles.noteAnswerText}>{t(`notes.answer_${note.answer}`)}</AppText>
                  </Pressable>
                </View>
              </View>
            ))}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

type RewardTone = 'success' | 'danger' | 'prize';
type RewardItem = { id: string; stars?: number; reason?: string; date: string };

const REWARD_TONES = {
  success: { soft: palette.successSoft, main: palette.success, ink: '#02795B', icon: 'star' },
  danger: { soft: palette.dangerSoft, main: palette.danger, ink: '#C22E51', icon: 'warning' },
  prize: { soft: palette.primarySoft, main: palette.primary, ink: '#4B3FD6', icon: 'gift' },
} as const;

/**
 * One-line summary of all bonuses, penalties or wheel prizes; opens the full list.
 * Stays the same height however many there are. `compact` stacks it for three in a row.
 */
function RewardPill({
  tone,
  label,
  count,
  total,
  compact = false,
  onPress,
}: {
  tone: RewardTone;
  label: string;
  /** Number in the dark bubble; hidden when 0. */
  count: number;
  total: string;
  compact?: boolean;
  onPress: () => void;
}) {
  const c = REWARD_TONES[tone];
  const bubble =
    count > 0 ? (
      <View style={[styles.rewardPillCount, { backgroundColor: c.ink }]}>
        <AppText style={styles.rewardPillCountText}>{count}</AppText>
      </View>
    ) : null;
  const chevron = <Ionicons name={isRTL() ? 'chevron-back' : 'chevron-forward'} size={16} color={c.ink} />;
  const totalText = (
    <AppText style={[styles.rewardPillTotal, compact && { fontSize: 16 }, { color: c.ink }]} numberOfLines={1}>
      {total}
    </AppText>
  );
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${label}: ${total}`}
      style={({ pressed }) => [
        styles.rewardPill,
        compact && styles.rewardPillCompact,
        { backgroundColor: c.soft, borderColor: c.main },
        pressed && { opacity: 0.8 },
      ]}
    >
      {compact ? (
        <>
          <View style={styles.rewardPillLine}>
            <Ionicons name={c.icon} size={14} color={c.main} />
            <AppText variant="caption" style={{ flex: 1, color: c.ink, fontWeight: '700' }} numberOfLines={1}>
              {label}
            </AppText>
          </View>
          <View style={styles.rewardPillLine}>
            <View style={{ flex: 1 }}>{totalText}</View>
            {/* Three in a row leaves no room for both; the bubble already reads as tappable. */}
            {bubble ?? chevron}
          </View>
        </>
      ) : (
        <>
          <View style={styles.rewardPillIcon}>
            <Ionicons name={c.icon} size={18} color={c.main} />
          </View>
          <View style={{ flex: 1 }}>
            <AppText variant="caption" style={{ color: c.ink, fontWeight: '700' }} numberOfLines={1}>
              {label}
            </AppText>
            {totalText}
          </View>
          <View style={styles.rewardPillEnd}>
            {bubble}
            {chevron}
          </View>
        </>
      )}
    </Pressable>
  );
}

const pad = (n: number) => String(n).padStart(2, '0');
const dayKey = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

function dayLabel(date: string) {
  const now = new Date();
  if (date === dayKey(now)) return t('kidScreen.day_today');
  const y = new Date(now);
  y.setDate(now.getDate() - 1);
  if (date === dayKey(y)) return t('kidScreen.day_yesterday');
  const d = new Date(`${date}T00:00:00`);
  if (isNaN(d.getTime())) return date;
  try {
    return d.toLocaleDateString(currentLocale(), { weekday: 'short', day: 'numeric', month: 'short' });
  } catch {
    return date;
  }
}

/** Bottom sheet with every bonus or penalty (newest day first), or every wheel prize (waiting ones first). */
function RewardSheet({
  tone,
  items,
  wins,
  total,
  onClose,
}: {
  tone: RewardTone | null;
  items: RewardItem[];
  wins: SpinWin[];
  total: string;
  onClose: () => void;
}) {
  // Keep the last tone while the sheet slides away, so it doesn't flip colour on close.
  const lastTone = useRef<RewardTone>('success');
  if (tone) lastTone.current = tone;
  const shown = lastTone.current;
  const c = REWARD_TONES[shown];
  const days = [...new Set(items.map((i) => i.date))].sort().reverse();
  const title =
    shown === 'prize'
      ? t('wheel.my_prizes')
      : shown === 'success'
        ? t('kidScreen.bonuses')
        : t('kidScreen.penalties_short');
  const prizeGroups = (['waiting', 'given'] as const)
    .map((status) => ({ status, list: wins.filter((w) => w.status === status) }))
    .filter((g) => g.list.length > 0);
  return (
    <Modal visible={tone !== null} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <View style={styles.sheetBackdrop}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel={t('kidScreen.close')} />
        <View style={styles.sheet}>
          <View style={styles.sheetHandle} />
          <View style={styles.sheetHeader}>
            <View style={[styles.sheetIcon, { backgroundColor: c.soft }]}>
              <Ionicons name={c.icon} size={22} color={c.main} />
            </View>
            <AppText variant="title" style={{ flex: 1 }} numberOfLines={1}>
              {title}
            </AppText>
            <View style={[styles.sheetTotal, { backgroundColor: c.soft }]}>
              <AppText style={{ color: c.ink, fontWeight: '800' }}>{total}</AppText>
            </View>
            <Pressable onPress={onClose} hitSlop={10} style={styles.sheetClose} accessibilityRole="button" accessibilityLabel={t('kidScreen.close')}>
              <Ionicons name="close" size={20} color={colors.textMuted} />
            </Pressable>
          </View>
          <ScrollView contentContainerStyle={styles.sheetList} showsVerticalScrollIndicator={false}>
            {shown === 'prize'
              ? prizeGroups.map((g) => (
                  <View key={g.status} style={{ gap: spacing.sm }}>
                    <AppText variant="caption" color="textMuted" style={{ fontWeight: '800' }}>
                      {g.status === 'waiting' ? t('wheel.waiting') : t('wheel.received')}
                    </AppText>
                    {g.list.map((w) => (
                      <View
                        key={w.id}
                        style={[
                          styles.sheetRow,
                          { backgroundColor: g.status === 'waiting' ? palette.accentSoft : c.soft },
                        ]}
                      >
                        <View style={styles.prizeCircle}>
                          <AppText style={styles.prizeEmoji}>{w.emoji}</AppText>
                        </View>
                        <View style={{ flex: 1 }}>
                          <AppText variant="bodyStrong">{prizeLabel(w)}</AppText>
                          <AppText variant="caption" color="textMuted">
                            {dayLabel(w.date)}
                          </AppText>
                        </View>
                        <Ionicons
                          name={g.status === 'waiting' ? 'time' : 'checkmark-circle'}
                          size={22}
                          color={g.status === 'waiting' ? palette.accent : palette.success}
                        />
                      </View>
                    ))}
                  </View>
                ))
              : days.map((day) => (
                  <View key={day} style={{ gap: spacing.sm }}>
                    <AppText variant="caption" color="textMuted" style={{ fontWeight: '800' }}>
                      {dayLabel(day)}
                    </AppText>
                    {items
                      .filter((i) => i.date === day)
                      .map((i) => (
                        <View key={i.id} style={[styles.sheetRow, { backgroundColor: c.soft }]}>
                          <AppText variant="bodyStrong" style={{ flex: 1 }}>
                            {i.reason || t(shown === 'success' ? 'kidScreen.bonus' : 'kidScreen.penalty')}
                          </AppText>
                          <AppText style={{ color: c.ink, fontWeight: '800' }}>
                            {shown === 'success' ? '+' : '-'}
                            {i.stars ?? 0} ⭐
                          </AppText>
                        </View>
                      ))}
                  </View>
                ))}
          </ScrollView>
        </View>
      </View>
    </Modal>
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
  list: { padding: spacing.xl, paddingTop: spacing.xs, paddingBottom: spacing['4xl'] },
  header: { gap: spacing.lg },
  // Centred while every kid fits; with more kids it scrolls from the start edge as usual.
  kidRow: { flexGrow: 1, justifyContent: 'center', gap: spacing.sm, paddingVertical: spacing.xs },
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
  prizeCircle: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: palette.starSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  prizeEmoji: { fontSize: 26, lineHeight: 32 },
  notesLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: NOTE_SOFT,
    borderWidth: 1.5,
    borderColor: palette.star,
    borderRadius: radii.lg,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
  },
  notesIcon: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  noteItem: {
    gap: spacing.md,
    backgroundColor: NOTE_SOFT,
    borderRadius: radii.md,
    borderLeftWidth: 5,
    borderLeftColor: palette.star,
    padding: spacing.md,
  },
  noteText: { fontSize: 17, lineHeight: 25, color: colors.text },
  noteFooter: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  noteAnswer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#16A34A',
    borderRadius: radii.pill,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.lg,
  },
  noteAnswerText: { color: '#fff', fontSize: 16, fontWeight: '800' },
  rewardPills: { flexDirection: 'row', gap: spacing.sm },
  rewardPill: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    borderWidth: 1.5,
    borderRadius: radii.lg,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
  },
  rewardPillIcon: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  rewardPillTotal: { fontSize: 18, fontWeight: '800' },
  rewardPillCompact: { flexDirection: 'column', alignItems: 'stretch', gap: 2, paddingHorizontal: spacing.sm },
  rewardPillLine: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  rewardPillEnd: { alignItems: 'center', gap: 4 },
  rewardPillCount: { minWidth: 26, paddingHorizontal: 7, paddingVertical: 1, borderRadius: 13, alignItems: 'center' },
  rewardPillCountText: { color: '#fff', fontSize: 13, fontWeight: '800' },
  sheetBackdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: colors.overlay },
  sheet: {
    maxHeight: '75%',
    backgroundColor: '#fff',
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingTop: spacing.sm,
  },
  sheetHandle: { alignSelf: 'center', width: 44, height: 5, borderRadius: 3, backgroundColor: palette.cloud },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
  },
  sheetIcon: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  sheetTotal: { paddingHorizontal: spacing.md, paddingVertical: 6, borderRadius: 999 },
  sheetClose: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: palette.cloud,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sheetList: { paddingHorizontal: spacing.lg, paddingBottom: spacing.xl * 2, gap: spacing.lg },
  sheetRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    borderRadius: radii.md,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.md,
  },
});
