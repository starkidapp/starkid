import { Pressable, StyleSheet, View } from 'react-native';
import { AppText } from '@/components/ui';
import { colors, palette, radii, spacing } from '@/constants/theme';
import { t } from '@/lib/i18n';
import type { Kid, TaskSpin } from '../context/KidContext';
import Toggle from './Toggle';

export const MAX_SPIN_DAYS = 30;

/**
 * Task form setting: turn the spin-wheel reward on, choose which kids it is for, and how many
 * days in a row the kid must finish every step of the task to earn a spin. `value` null = off.
 */
export default function SpinRuleField({
  value,
  onChange,
  kids,
}: {
  value: TaskSpin | null;
  onChange: (value: TaskSpin | null) => void;
  kids: Kid[];
}) {
  const on = value != null;
  const days = value?.days ?? 1;
  const chosen = (kidId: string) => !value?.kidIds || value.kidIds.includes(kidId);
  const setDays = (d: number) => value && onChange({ ...value, days: d });
  function toggleKid(kidId: string) {
    if (!value) return;
    const ids = kids.map((k) => k.id).filter((id) => (id === kidId ? !chosen(id) : chosen(id)));
    if (ids.length === 0) return; // keep at least one kid; turn the reward off instead
    onChange({ days: value.days, ...(ids.length < kids.length && { kidIds: ids }) });
  }
  return (
    <View style={styles.box}>
      <View style={styles.row}>
        <AppText style={styles.emoji}>🎡</AppText>
        <View style={{ flex: 1 }}>
          <AppText variant="bodyStrong">{t('wheel.task_reward')}</AppText>
          <AppText variant="caption" color="textMuted">
            {t('wheel.task_reward_sub')}
          </AppText>
        </View>
        <Toggle
          value={on}
          onValueChange={(v) => onChange(v ? { days: 1 } : null)}
          accessibilityLabel={t('wheel.task_reward')}
        />
      </View>
      {on ? (
        <>
          {kids.length > 1 ? (
            <View style={{ gap: spacing.xs }}>
              <AppText variant="bodyStrong">{t('wheel.which_kids')}</AppText>
              <View style={styles.chips}>
                {kids.map((k) => {
                  const sel = chosen(k.id);
                  return (
                    <Pressable
                      key={k.id}
                      accessibilityRole="checkbox"
                      accessibilityState={{ checked: sel }}
                      onPress={() => toggleKid(k.id)}
                      style={[styles.chip, sel && styles.chipOn]}
                    >
                      <AppText variant="bodyStrong" color={sel ? '#fff' : 'primaryDark'}>
                        {`${sel ? '✓ ' : ''}${k.avatar ?? ''} ${k.name}`.trim()}
                      </AppText>
                    </Pressable>
                  );
                })}
              </View>
            </View>
          ) : null}
          <View style={styles.row}>
            <AppText variant="bodyStrong" style={{ flex: 1 }}>
              {t('wheel.days_in_row')}
            </AppText>
            <View style={styles.stepper}>
              <Pressable
                accessibilityLabel={t('wheel.fewer_days')}
                onPress={() => setDays(Math.max(1, days - 1))}
                style={styles.stepBtn}
              >
                <AppText variant="heading" color="primaryDark">−</AppText>
              </Pressable>
              <AppText variant="heading" style={styles.value} align="center">
                {days}
              </AppText>
              <Pressable
                accessibilityLabel={t('wheel.more_days')}
                onPress={() => setDays(Math.min(MAX_SPIN_DAYS, days + 1))}
                style={styles.stepBtn}
              >
                <AppText variant="heading" color="primaryDark">+</AppText>
              </Pressable>
            </View>
          </View>
          <AppText variant="caption" color="primaryDark">
            {days === 1 ? t('wheel.rule_one_day') : t('wheel.rule_days', { count: days })}
          </AppText>
        </>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    gap: spacing.sm,
    padding: spacing.md,
    borderRadius: radii.md,
    backgroundColor: palette.primarySoft,
    marginBottom: spacing.sm,
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  emoji: { fontSize: 26, lineHeight: 32 },
  stepper: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    padding: 3,
    borderRadius: radii.pill,
    backgroundColor: colors.card,
  },
  stepBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: palette.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  value: { minWidth: 32 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
  chip: {
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
    borderRadius: radii.pill,
    backgroundColor: colors.card,
    borderWidth: 1.5,
    borderColor: palette.primary,
  },
  chipOn: { backgroundColor: palette.primary },
});
