import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import {
  AppText,
  Badge,
  Button,
  Card,
  Dialog,
  EmptyState,
  SectionHeader,
  TextField,
} from '@/components/ui';
import { colors, palette, radii, shadows, spacing } from '@/constants/theme';
import { t } from '@/lib/i18n';
import ScreenHeader from '../components/ScreenHeader';
import SpinWheel, { buildSlices, prizeLabel, WheelFace } from '../components/SpinWheel';
import Toggle from '../components/Toggle';
import {
  CHANCE_WEIGHT,
  readyMadeWheel,
  spinDaysFor,
  taskIsForKid,
  useKids,
  type Prize,
  type PrizeChance,
  type PrizeType,
} from '../context/KidContext';

const TYPES: { type: PrizeType; emoji: string }[] = [
  { type: 'stars', emoji: '⭐' },
  { type: 'treat', emoji: '🍦' },
  { type: 'screen', emoji: '📺' },
  { type: 'privilege', emoji: '🍕' },
  { type: 'together', emoji: '📖' },
  { type: 'skip', emoji: '🎟️' },
];
const CHANCES: PrizeChance[] = ['common', 'uncommon', 'rare'];
const CHANCE_TONE: Record<PrizeChance, 'primary' | 'warning' | 'danger'> = {
  common: 'primary',
  uncommon: 'warning',
  rare: 'danger',
};
const EMOJIS = ['🍦', '🍫', '🍩', '📺', '🎮', '📖', '🍕', '🛝', '🎨', '🛌', '🎟️', '🧸', '🌟'];

export default function WheelEditorScreen() {
  const {
    kids, tasks, getWheel, saveWheel, spins, markPrizeGiven, isDailySpinOn, setDailySpin, setTaskSpinForKid,
  } = useKids();
  const [kidId, setKidId] = useState<string | null>(kids[0]?.id ?? null);
  const kid = kids.find((k) => k.id === kidId) ?? kids[0];
  const prizes = kid ? getWheel(kid.id) : [];
  const onPrizes = prizes.filter((p) => p.on);
  const previewSlices = buildSlices(onPrizes);
  const [editing, setEditing] = useState<Prize | null>(null);
  const [testOpen, setTestOpen] = useState(false);

  const waiting = spins
    .filter((w) => w.status === 'waiting' && kids.some((k) => k.id === w.kidId))
    .sort((a, b) => a.wonAt - b.wonAt);

  if (!kid) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.bg }}>
        <ScreenHeader title={t('wheel.editor_title')} />
        <EmptyState emoji="🎡" title={t('wheel.no_kids')} message={t('wheel.no_kids_msg')} />
      </View>
    );
  }

  const save = (next: Prize[]) => saveWheel(kid.id, next);

  function toggle(prize: Prize, on: boolean) {
    if (!on && onPrizes.length <= 2 && prize.on) {
      Alert.alert(t('wheel.min_title'), t('wheel.min_msg'));
      return;
    }
    save(prizes.map((p) => (p.id === prize.id ? { ...p, on } : p)));
  }

  function savePrize(prize: Prize) {
    const exists = prizes.some((p) => p.id === prize.id);
    save(exists ? prizes.map((p) => (p.id === prize.id ? prize : p)) : [...prizes, prize]);
    setEditing(null);
  }

  function removePrize(prize: Prize) {
    if (prize.on && onPrizes.length <= 2) {
      Alert.alert(t('wheel.min_title'), t('wheel.min_msg'));
      return;
    }
    save(prizes.filter((p) => p.id !== prize.id));
    setEditing(null);
  }

  function resetWheel() {
    Alert.alert(t('wheel.reset_title'), t('wheel.reset_msg', { name: kid.name }), [
      { text: t('common.cancel'), style: 'cancel' },
      { text: t('wheel.reset_confirm'), onPress: () => save(readyMadeWheel()) },
    ]);
  }

  /** "About 1 in N spins", for a prize as it is (or would be) on the wheel. */
  function oddsFor(prize: Prize) {
    const others = onPrizes.filter((p) => p.id !== prize.id);
    const total = others.reduce((a, p) => a + CHANCE_WEIGHT[p.chance], 0) + CHANCE_WEIGHT[prize.chance];
    return Math.max(1, Math.round(total / CHANCE_WEIGHT[prize.chance]));
  }

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScreenHeader title={t('wheel.editor_title')} />
      <ScrollView contentContainerStyle={styles.content}>
        {waiting.length > 0 ? (
          <View style={styles.section}>
            <SectionHeader title={t('wheel.to_give')} emoji="🎁" />
            {waiting.map((w) => {
              const owner = kids.find((k) => k.id === w.kidId);
              return (
                <Card key={w.id} padding="md" style={styles.giveCard}>
                  <View style={styles.giveRow}>
                    <View style={styles.prizeCircle}>
                      <AppText style={styles.prizeEmoji}>{w.emoji}</AppText>
                      <View style={styles.kidBadge}>
                        <AppText style={styles.kidBadgeEmoji}>{owner?.avatar}</AppText>
                      </View>
                    </View>
                    <View style={{ flex: 1 }}>
                      <AppText variant="bodyStrong">{prizeLabel(w)}</AppText>
                      <AppText variant="caption" color="textMuted">
                        {owner?.name} · {w.date}
                      </AppText>
                    </View>
                  </View>
                  <Button
                    title={t('wheel.mark_given')}
                    leftIcon="checkmark"
                    size="sm"
                    onPress={() => markPrizeGiven(w.id)}
                  />
                </Card>
              );
            })}
          </View>
        ) : null}

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.kidChips}>
          {kids.map((k) => {
            const selected = k.id === kid.id;
            return (
              <Pressable
                key={k.id}
                onPress={() => setKidId(k.id)}
                accessibilityRole="button"
                accessibilityState={{ selected }}
                style={[styles.kidChip, selected && styles.kidChipOn]}
              >
                <View style={styles.kidChipAvatar}>
                  <AppText style={{ fontSize: 18, lineHeight: 22 }}>{k.avatar}</AppText>
                </View>
                <AppText variant="bodyStrong" color={selected ? 'primaryDark' : 'text'}>
                  {k.name}
                </AppText>
              </Pressable>
            );
          })}
        </ScrollView>

        <Card padding="md" style={styles.previewCard}>
          <View style={styles.previewWheel}>
            <WheelFace slices={previewSlices} size={96} labels={false} />
          </View>
          <View style={{ flex: 1, gap: 4 }}>
            <AppText variant="bodyStrong">
              {t('wheel.prizes_on_wheel', { count: onPrizes.length, name: kid.name })}
            </AppText>
            <AppText variant="caption" color="textMuted">
              {t('wheel.every_slice_parent')}
            </AppText>
            <Button
              title={t('wheel.test_spin')}
              variant="subtle"
              size="sm"
              onPress={() => setTestOpen(true)}
              style={{ alignSelf: 'flex-start', marginTop: 4 }}
            />
          </View>
        </Card>

        <SectionHeader title={t('wheel.earn_title', { name: kid.name })} emoji="🔑" />
        <Card padding="none">
          <View style={[styles.prizeRow, styles.divider]}>
            <AppText style={styles.prizeEmojiSm}>☀️</AppText>
            <View style={{ flex: 1 }}>
              <AppText variant="bodyStrong">{t('wheel.daily_title')}</AppText>
              <AppText variant="caption" color="textMuted">
                {t('wheel.daily_sub')}
              </AppText>
            </View>
            <Toggle
              value={isDailySpinOn(kid.id)}
              onValueChange={(on) => setDailySpin(kid.id, on)}
              accessibilityLabel={t('wheel.daily_title')}
            />
          </View>
          {tasks.filter((tk) => taskIsForKid(tk, kid.id)).map((tk) => {
            const days = spinDaysFor(tk, kid.id);
            return (
              <View key={tk.id} style={[styles.prizeRow, styles.divider]}>
                <AppText style={styles.prizeEmojiSm}>{days != null ? '🔥' : '📝'}</AppText>
                <View style={{ flex: 1 }}>
                  <AppText variant="bodyStrong" numberOfLines={1}>
                    {tk.title || tk.subtasks[0]?.title}
                  </AppText>
                  <AppText variant="caption" color="textMuted">
                    {days == null
                      ? t('wheel.task_off', { name: kid.name })
                      : days === 1
                        ? t('wheel.rule_one_day')
                        : t('wheel.rule_days', { count: days })}
                  </AppText>
                </View>
                <Toggle
                  value={days != null}
                  onValueChange={(on) => setTaskSpinForKid(tk.id, kid.id, on)}
                  accessibilityLabel={tk.title}
                />
              </View>
            );
          })}
          <View style={styles.prizeRow}>
            <Ionicons name="information-circle-outline" size={20} color={palette.primary} />
            <AppText variant="caption" color="textMuted" style={{ flex: 1 }}>
              {t('wheel.task_hint', { name: kid.name })}
            </AppText>
          </View>
        </Card>

        <SectionHeader title={t('wheel.prizes')} emoji="🎡" />
        <Card padding="none">
          {prizes.map((p, i) => (
            <Pressable
              key={p.id}
              onPress={() => setEditing(p)}
              style={({ pressed }) => [
                styles.prizeRow,
                i < prizes.length - 1 && styles.divider,
                pressed && { opacity: 0.7 },
              ]}
            >
              <View style={[styles.prizeCircle, styles.prizeCircleSm]}>
                <AppText style={styles.prizeEmojiSm}>{p.emoji}</AppText>
              </View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <AppText variant="bodyStrong" numberOfLines={1}>
                  {prizeLabel(p)}
                </AppText>
                <AppText variant="caption" color="textMuted" numberOfLines={2}>
                  {p.on
                    ? `${t(`wheel.type.${p.type}`)} · ${
                        p.type === 'stars' ? t('wheel.added_auto') : t('wheel.needs_ok')
                      }`
                    : t('wheel.paused')}
                </AppText>
              </View>
              <Badge tone={CHANCE_TONE[p.chance]} size="sm" style={styles.centered}>
                {t(`wheel.chance.${p.chance}`)}
              </Badge>
              <Toggle
                value={p.on}
                onValueChange={(on) => toggle(p, on)}
                accessibilityLabel={prizeLabel(p)}
              />
            </Pressable>
          ))}
        </Card>

        <Button
          title={t('wheel.add_prize')}
          leftIcon="add"
          playful
          fullWidth
          onPress={() =>
            setEditing({
              id: Date.now().toString() + '-' + Math.random().toString(36).slice(2, 6),
              emoji: '🍦',
              name: '',
              type: 'treat',
              chance: 'uncommon',
              on: true,
            })
          }
        />
        <Button title={t('wheel.reset')} variant="ghost" fullWidth onPress={resetWheel} />

        <View style={styles.note}>
          <Ionicons name="shield-checkmark-outline" size={20} color={palette.success} />
          <AppText variant="caption" color="textMuted" style={{ flex: 1 }}>
            {t('wheel.how_kids_earn')}
          </AppText>
        </View>
      </ScrollView>

      {editing ? (
        <PrizeDialog
          prize={editing}
          isNew={!prizes.some((p) => p.id === editing.id)}
          kidName={kid.name}
          odds={oddsFor}
          onSave={savePrize}
          onRemove={removePrize}
          onClose={() => setEditing(null)}
        />
      ) : null}

      {/* Test spin: nothing is saved. */}
      <SpinWheel
        visible={testOpen}
        kidName={kid.name}
        prizes={onPrizes}
        onWin={() => {}}
        onClose={() => setTestOpen(false)}
      />
    </View>
  );
}

function PrizeDialog({
  prize,
  isNew,
  kidName,
  odds,
  onSave,
  onRemove,
  onClose,
}: {
  prize: Prize;
  isNew: boolean;
  kidName: string;
  odds: (p: Prize) => number;
  onSave: (p: Prize) => void;
  onRemove: (p: Prize) => void;
  onClose: () => void;
}) {
  const [draft, setDraft] = useState<Prize>(prize);
  const set = (changes: Partial<Prize>) => setDraft((d) => ({ ...d, ...changes }));
  const isStars = draft.type === 'stars';

  function submit() {
    const name = draft.name.trim();
    if (!isStars && !name) {
      Alert.alert(t('wheel.name_missing'), t('wheel.name_missing_msg'));
      return;
    }
    const { stars, ...rest } = draft;
    onSave(isStars ? { ...rest, name: name || t('wheel.type.stars'), stars: stars || 1 } : { ...rest, name });
  }

  return (
    <Dialog
      visible
      onClose={onClose}
      title={isNew ? t('wheel.new_prize') : t('wheel.edit_prize')}
      subtitle={t('wheel.on_wheel', { name: kidName })}
      actions={[
        ...(isNew
          ? [{ label: t('common.cancel'), variant: 'ghost' as const, onPress: onClose }]
          : [{ label: t('wheel.remove'), variant: 'danger' as const, onPress: () => onRemove(prize) }]),
        { label: t('wheel.save_prize'), onPress: submit },
      ]}
    >
      <View style={{ gap: spacing.md }}>
        <AppText variant="label" color="textMuted">
          {t('wheel.type_label')}
        </AppText>
        <View style={styles.chipGrid}>
          {TYPES.map(({ type, emoji }) => {
            const on = draft.type === type;
            return (
              <Pressable
                key={type}
                onPress={() =>
                  set({
                    type,
                    ...(type === 'stars' && { emoji: '⭐', stars: draft.stars || 2 }),
                    ...(type !== 'stars' && draft.type === 'stars' && { emoji }),
                  })
                }
                accessibilityRole="button"
                accessibilityState={{ selected: on }}
                style={[styles.typeChip, on && styles.typeChipOn]}
              >
                <AppText variant="caption" weight="800" color={on ? 'primaryDark' : 'text'}>
                  {emoji} {t(`wheel.type.${type}`)}
                </AppText>
              </Pressable>
            );
          })}
        </View>

        {isStars ? (
          <View style={styles.stepperRow}>
            <AppText variant="bodyStrong" style={{ flex: 1 }}>
              {t('wheel.how_many_stars')}
            </AppText>
            <Stepper
              value={draft.stars || 1}
              onChange={(v) => set({ stars: v })}
              min={1}
              max={20}
            />
          </View>
        ) : (
          <>
            <TextField
              label={t('wheel.prize_name')}
              value={draft.name}
              onChangeText={(name) => set({ name })}
              placeholder={t('wheel.prize_name_ph')}
              maxLength={30}
            />
            <AppText variant="label" color="textMuted">
              {t('wheel.picture')}
            </AppText>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
              {EMOJIS.map((e) => (
                <Pressable
                  key={e}
                  onPress={() => set({ emoji: e })}
                  accessibilityLabel={e}
                  style={[styles.emojiBtn, draft.emoji === e && styles.emojiBtnOn]}
                >
                  <AppText style={{ fontSize: 24, lineHeight: 30 }}>{e}</AppText>
                </Pressable>
              ))}
            </ScrollView>
          </>
        )}

        <AppText variant="label" color="textMuted">
          {t('wheel.how_often')}
        </AppText>
        <View style={styles.segment} accessibilityRole="radiogroup">
          {CHANCES.map((c) => {
            const on = draft.chance === c;
            return (
              <Pressable
                key={c}
                onPress={() => set({ chance: c })}
                accessibilityRole="radio"
                accessibilityState={{ checked: on }}
                style={[styles.segmentBtn, on && styles.segmentBtnOn]}
              >
                <AppText variant="caption" weight="800" color={on ? 'primaryDark' : 'textMuted'}>
                  {t(`wheel.chance.${c}`)}
                </AppText>
              </Pressable>
            );
          })}
        </View>
        <AppText variant="caption" color="textMuted">
          {t('wheel.odds', { n: odds(draft), name: kidName })}
        </AppText>
      </View>
    </Dialog>
  );
}

function Stepper({
  value,
  onChange,
  min,
  max,
}: {
  value: number;
  onChange: (v: number) => void;
  min: number;
  max: number;
}) {
  return (
    <View style={styles.stepper}>
      <Pressable
        accessibilityLabel="-"
        onPress={() => onChange(Math.max(min, value - 1))}
        style={styles.stepBtn}
      >
        <AppText variant="heading" color="primaryDark">−</AppText>
      </Pressable>
      <AppText variant="heading" style={{ minWidth: 30 }} align="center">
        {value}
      </AppText>
      <Pressable
        accessibilityLabel="+"
        onPress={() => onChange(Math.min(max, value + 1))}
        style={styles.stepBtn}
      >
        <AppText variant="heading" color="primaryDark">+</AppText>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  content: { padding: spacing.xl, gap: spacing.lg, paddingBottom: spacing['4xl'] },
  section: { gap: spacing.sm },
  giveCard: { gap: spacing.md },
  giveRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  kidChips: { gap: spacing.sm },
  kidChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    height: 44,
    paddingLeft: 6,
    paddingRight: spacing.lg,
    borderRadius: radii.pill,
    borderWidth: 2,
    borderColor: colors.border,
    backgroundColor: colors.card,
  },
  kidChipOn: { borderColor: palette.primary, backgroundColor: palette.primarySoft },
  kidChipAvatar: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: colors.card,
    alignItems: 'center',
    justifyContent: 'center',
  },
  previewCard: { flexDirection: 'row', alignItems: 'center', gap: spacing.lg },
  prizeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    minHeight: 68,
  },
  centered: { alignSelf: 'center' },
  previewWheel: {
    width: 104,
    height: 104,
    borderRadius: 52,
    padding: 4,
    backgroundColor: palette.white,
    ...shadows.md,
  },
  divider: { borderBottomWidth: 1, borderBottomColor: colors.border },
  prizeCircle: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: palette.starSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  prizeCircleSm: { width: 40, height: 40, borderRadius: 20, backgroundColor: palette.primarySoft },
  prizeEmoji: { fontSize: 28, lineHeight: 34 },
  prizeEmojiSm: { fontSize: 21, lineHeight: 26 },
  kidBadge: {
    position: 'absolute',
    right: -6,
    bottom: -6,
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: colors.card,
    borderWidth: 2,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  kidBadgeEmoji: { fontSize: 13, lineHeight: 16 },
  note: { flexDirection: 'row', gap: spacing.sm, alignItems: 'flex-start', paddingHorizontal: spacing.xs },
  chipGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  typeChip: {
    paddingHorizontal: spacing.md,
    height: 40,
    justifyContent: 'center',
    borderRadius: radii.md,
    borderWidth: 2,
    borderColor: colors.border,
    backgroundColor: colors.card,
  },
  typeChipOn: { borderColor: palette.primary, backgroundColor: palette.primarySoft },
  emojiBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.inputBg,
    borderWidth: 2,
    borderColor: 'transparent',
  },
  emojiBtnOn: { borderColor: palette.primary, backgroundColor: palette.primarySoft },
  segment: {
    flexDirection: 'row',
    gap: 4,
    padding: 4,
    borderRadius: radii.lg,
    backgroundColor: colors.inputBg,
  },
  segmentBtn: {
    flex: 1,
    height: 40,
    borderRadius: radii.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  segmentBtnOn: { backgroundColor: colors.card },
  stepperRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  stepper: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    padding: 3,
    borderRadius: radii.pill,
    backgroundColor: palette.primarySoft,
  },
  stepBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.card,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
