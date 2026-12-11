import { Pressable, StyleSheet, View } from 'react-native';
import { AppText } from '@/components/ui';
import { colors, palette, radii, spacing } from '@/constants/theme';
import { t } from '@/lib/i18n';
import type { Kid } from '../context/KidContext';

/**
 * Task form setting: which kids the task is for. `value` null = all kids (also the default,
 * and what a selection of every kid is saved as). Hidden when there is only one kid.
 */
export default function KidPickerField({
  value,
  onChange,
  kids,
}: {
  value: string[] | null;
  onChange: (value: string[] | null) => void;
  kids: Kid[];
}) {
  if (kids.length < 2) return null;
  const all = value == null;
  const chosen = (kidId: string) => !all && value.includes(kidId);

  function toggleKid(kidId: string) {
    const current = value ?? [];
    const next = chosen(kidId) ? current.filter((id) => id !== kidId) : [...current, kidId];
    // No kid left, or every kid picked: that's "All kids".
    if (next.length === 0 || kids.every((k) => next.includes(k.id))) onChange(null);
    else onChange(kids.map((k) => k.id).filter((id) => next.includes(id)));
  }

  return (
    <View style={styles.box}>
      <AppText variant="bodyStrong">{t('dash.task_for')}</AppText>
      <View style={styles.chips}>
        <Pressable
          accessibilityRole="radio"
          accessibilityState={{ checked: all }}
          onPress={() => onChange(null)}
          style={[styles.chip, all && styles.chipOn]}
        >
          <AppText variant="bodyStrong" color={all ? '#fff' : 'primaryDark'}>
            {`${all ? '✓ ' : ''}${t('dash.all_kids')}`}
          </AppText>
        </Pressable>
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
      <AppText variant="caption" color="textMuted">
        {all ? t('dash.task_for_all_hint') : t('dash.task_for_some_hint')}
      </AppText>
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
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
  chip: {
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
    minHeight: 36,
    justifyContent: 'center',
    borderRadius: radii.pill,
    backgroundColor: colors.card,
    borderWidth: 1.5,
    borderColor: palette.primary,
  },
  chipOn: { backgroundColor: palette.primary },
});
