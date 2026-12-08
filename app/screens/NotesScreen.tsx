import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { AppText, Button, Card, EmptyState, TextField } from '@/components/ui';
import { colors, palette, radii, spacing } from '@/constants/theme';
import { currentLocale, t } from '@/lib/i18n';
import ScreenHeader from '../components/ScreenHeader';
import { noteIsDue, useKids, type Kid, type Note, type NoteAnswer } from '../context/KidContext';
import { capitalizeWords } from '../utils/textUtils';

const ANSWERS: NoteAnswer[] = ['got_it', 'done', 'ok'];
const REPEATS: Note['repeat'][] = ['once', 'daily', 'days'];
const MAX_LENGTH = 200;
const WEEK = [0, 1, 2, 3, 4, 5, 6];

const todayKey = () => new Date().toISOString().slice(0, 10);
function addDays(day: string, n: number) {
  const d = new Date(day + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** Short weekday name (0 = Sunday) in the app's language. */
function weekdayName(day: number) {
  // 2023-01-01 was a Sunday.
  const d = new Date(Date.UTC(2023, 0, 1 + day));
  try {
    return d.toLocaleDateString(currentLocale(), { weekday: 'short', timeZone: 'UTC' });
  } catch {
    return ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][day];
  }
}

function timeLabel(at: number) {
  try {
    return new Date(at).toLocaleTimeString(currentLocale(), { hour: 'numeric', minute: '2-digit' });
  } catch {
    return '';
  }
}

function dateLabel(day: string) {
  try {
    return new Date(day + 'T00:00:00Z').toLocaleDateString(currentLocale(), {
      day: 'numeric',
      month: 'short',
      timeZone: 'UTC',
    });
  } catch {
    return day;
  }
}

function Chip({ label, selected, onPress }: { label: string; selected: boolean; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      style={({ pressed }) => [styles.chip, selected && styles.chipOn, pressed && { opacity: 0.8 }]}
    >
      <AppText variant="bodyStrong" color={selected ? '#fff' : 'text'} numberOfLines={1}>
        {label}
      </AppText>
    </Pressable>
  );
}

export default function NotesScreen() {
  const { kids, notes, noteReplies, addNote, stopNote, deleteNote, getNoteReply } = useKids();
  const [composing, setComposing] = useState(false);
  const [tab, setTab] = useState<'active' | 'history'>('active');

  // New-note form. `toKids` empty = all kids.
  const [text, setText] = useState('');
  const [toKids, setToKids] = useState<string[]>([]);
  const [repeat, setRepeat] = useState<Note['repeat']>('once');
  const [days, setDays] = useState<number[]>([]);
  const [answer, setAnswer] = useState<NoteAnswer>('got_it');

  const today = todayKey();
  const targets = (note: Note): Kid[] => kids.filter((k) => !note.kidIds || note.kidIds.includes(k.id));
  /** A one-time note is finished once every kid it was for has answered. */
  const isFinished = (note: Note) =>
    !!note.stoppedAt ||
    (note.repeat === 'once' && targets(note).every((k) => getNoteReply(note, k.id, today)));

  const sorted = [...notes].sort((a, b) => b.createdAt - a.createdAt);
  const active = sorted.filter((n) => !isFinished(n));
  const history = sorted.filter(isFinished);
  const shown = tab === 'active' ? active : history;

  const canSend = text.trim().length > 0 && (repeat !== 'days' || days.length > 0);

  function openComposer() {
    setText('');
    setToKids([]);
    setRepeat('once');
    setDays([]);
    setAnswer('got_it');
    setComposing(true);
  }

  function send() {
    if (!canSend) return;
    addNote({
      text: text.trim(),
      kidIds: toKids.length > 0 ? toKids : undefined,
      repeat,
      days: repeat === 'days' ? [...days].sort() : undefined,
      answer,
    });
    setComposing(false);
    setTab('active');
  }

  function toggleKid(id: string) {
    setToKids((cur) => {
      const next = cur.includes(id) ? cur.filter((k) => k !== id) : [...cur, id];
      // Picking every kid one by one is the same as "All kids".
      return next.length === kids.length ? [] : next;
    });
  }

  function repeatLabel(note: Note) {
    if (note.repeat === 'once') return t('notes.repeat_once');
    if (note.repeat === 'daily') return t('notes.repeat_daily');
    return (note.days || []).map(weekdayName).join(', ');
  }

  function audienceLabel(note: Note) {
    if (!note.kidIds) return t('notes.to_all');
    return t('notes.to_names', { names: targets(note).map((k) => capitalizeWords(k.name)).join(', ') });
  }

  function confirmStop(note: Note) {
    Alert.alert(t('notes.stop_title'), t('notes.stop_msg'), [
      { text: t('notes.cancel'), style: 'cancel' },
      { text: t('notes.stop'), style: 'destructive', onPress: () => stopNote(note.id) },
    ]);
  }

  function confirmDelete(note: Note) {
    Alert.alert(t('notes.delete_title'), t('notes.delete_msg'), [
      { text: t('notes.cancel'), style: 'cancel' },
      { text: t('notes.delete'), style: 'destructive', onPress: () => deleteNote(note.id) },
    ]);
  }

  function kidStatus(note: Note, kid: Kid) {
    const reply = getNoteReply(note, kid.id, today);
    if (reply) {
      const when = reply.date === today ? timeLabel(reply.at) : dateLabel(reply.date);
      return { done: true, label: `${t(`notes.answer_${note.answer}`)} · ${when}` };
    }
    if (note.stoppedAt) return { done: false, label: t('notes.no_answer') };
    if (!noteIsDue(note, kid.id, today)) return { done: false, label: t('notes.not_today') };
    return { done: false, label: t('notes.not_yet') };
  }

  /** Last 7 days for a repeating note: answered, missed, waiting (today) or not a day for it. */
  function weekDots(note: Note, kid: Kid) {
    const end = note.stoppedAt ? new Date(note.stoppedAt).toISOString().slice(0, 10) : today;
    return WEEK.map((i) => {
      const day = addDays(today, i - 6);
      if (day > end || !noteIsDue(note, kid.id, day)) return 'off';
      if (noteReplies.some((r) => r.noteId === note.id && r.kidId === kid.id && r.date === day)) return 'done';
      return day === today && !note.stoppedAt ? 'waiting' : 'missed';
    });
  }

  if (composing) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.bg }}>
        <ScreenHeader title={t('notes.new_title')} onBackPress={() => setComposing(false)} />
        <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
            <View style={styles.field}>
              <AppText variant="label" color="textMuted">
                {t('notes.to')}
              </AppText>
              <View style={styles.chips}>
                <Chip label={t('notes.all_kids')} selected={toKids.length === 0} onPress={() => setToKids([])} />
                {kids.map((k) => (
                  <Chip
                    key={k.id}
                    label={`${k.avatar} ${capitalizeWords(k.name)}`}
                    selected={toKids.includes(k.id)}
                    onPress={() => toggleKid(k.id)}
                  />
                ))}
              </View>
            </View>

            <View style={styles.field}>
              <TextField
                label={t('notes.your_note')}
                value={text}
                onChangeText={setText}
                placeholder={t('notes.placeholder')}
                multiline
                maxLength={MAX_LENGTH}
                helper={`${text.length} / ${MAX_LENGTH}`}
                style={styles.input}
                autoFocus
              />
            </View>

            <View style={styles.field}>
              <AppText variant="label" color="textMuted">
                {t('notes.how_often')}
              </AppText>
              <View style={styles.chips}>
                {REPEATS.map((r) => (
                  <Chip key={r} label={t(`notes.repeat_${r}`)} selected={repeat === r} onPress={() => setRepeat(r)} />
                ))}
              </View>
              {repeat === 'days' ? (
                <View style={styles.chips}>
                  {WEEK.map((d) => (
                    <Chip
                      key={d}
                      label={weekdayName(d)}
                      selected={days.includes(d)}
                      onPress={() => setDays((cur) => (cur.includes(d) ? cur.filter((x) => x !== d) : [...cur, d]))}
                    />
                  ))}
                </View>
              ) : null}
              <AppText variant="caption" color="textMuted">
                {t(repeat === 'once' ? 'notes.once_hint' : 'notes.repeat_hint')}
              </AppText>
            </View>

            <View style={styles.field}>
              <AppText variant="label" color="textMuted">
                {t('notes.answers_with')}
              </AppText>
              <View style={styles.chips}>
                {ANSWERS.map((a) => (
                  <Chip key={a} label={t(`notes.answer_${a}`)} selected={answer === a} onPress={() => setAnswer(a)} />
                ))}
              </View>
            </View>

            <Button title={t('notes.send')} leftIcon="send" size="lg" onPress={send} disabled={!canSend} />
          </ScrollView>
        </KeyboardAvoidingView>
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScreenHeader title={t('notes.title')} />
      <ScrollView contentContainerStyle={styles.content}>
        <Button title={t('notes.new')} leftIcon="add" onPress={openComposer} disabled={kids.length === 0} />

        <View style={styles.chips}>
          <Chip
            label={`${t('notes.tab_active')} (${active.length})`}
            selected={tab === 'active'}
            onPress={() => setTab('active')}
          />
          <Chip
            label={`${t('notes.tab_history')} (${history.length})`}
            selected={tab === 'history'}
            onPress={() => setTab('history')}
          />
        </View>

        {shown.length === 0 ? (
          <EmptyState
            emoji="📝"
            title={t(tab === 'active' ? 'notes.empty_title' : 'notes.empty_history')}
            message={tab === 'active' ? t(kids.length === 0 ? 'notes.no_kids' : 'notes.empty_msg') : undefined}
          />
        ) : (
          shown.map((note) => (
            <Card key={note.id} padding="md" style={styles.noteCard}>
              <AppText variant="bodyStrong">{note.text}</AppText>
              <AppText variant="caption" color="textMuted">
                {`${repeatLabel(note)} · ${audienceLabel(note)}`}
              </AppText>
              <View style={styles.divider} />
              {targets(note).map((kid) => {
                const status = kidStatus(note, kid);
                return (
                  <View key={kid.id} style={styles.kidRow}>
                    <AppText style={styles.kidEmoji}>{kid.avatar}</AppText>
                    <View style={{ flex: 1, gap: 4 }}>
                      <AppText variant="bodyStrong" numberOfLines={1}>
                        {capitalizeWords(kid.name)}
                      </AppText>
                      {note.repeat !== 'once' ? (
                        <View style={styles.dots}>
                          {weekDots(note, kid).map((state, i) => (
                            <View
                              key={i}
                              style={[
                                styles.dot,
                                state === 'done' && styles.dotDone,
                                state === 'missed' && styles.dotMissed,
                                state === 'waiting' && styles.dotWaiting,
                              ]}
                            />
                          ))}
                        </View>
                      ) : null}
                    </View>
                    <View style={[styles.status, status.done && styles.statusDone]}>
                      {status.done ? <Ionicons name="checkmark" size={14} color="#02795B" /> : null}
                      <AppText variant="caption" style={{ fontWeight: '700', color: status.done ? '#02795B' : colors.textMuted }}>
                        {status.label}
                      </AppText>
                    </View>
                  </View>
                );
              })}
              {note.repeat !== 'once' ? (
                <AppText variant="caption" color="textMuted">
                  {t('notes.dots_hint')}
                </AppText>
              ) : null}
              <View style={styles.actions}>
                {!isFinished(note) ? (
                  <Button title={t('notes.stop')} variant="subtle" size="sm" leftIcon="pause" onPress={() => confirmStop(note)} />
                ) : null}
                <Button title={t('notes.delete')} variant="ghost" size="sm" leftIcon="trash-outline" onPress={() => confirmDelete(note)} />
              </View>
            </Card>
          ))
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  content: { padding: spacing.xl, gap: spacing.lg, paddingBottom: spacing['4xl'] },
  field: { gap: spacing.sm },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  chip: {
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    borderRadius: radii.pill,
    borderWidth: 1.5,
    borderColor: colors.border,
    backgroundColor: colors.card,
  },
  chipOn: { backgroundColor: palette.primary, borderColor: palette.primary },
  input: { minHeight: 96, textAlignVertical: 'top' },
  noteCard: { gap: spacing.sm, borderLeftWidth: 5, borderLeftColor: palette.star },
  divider: { height: 1, backgroundColor: colors.border },
  kidRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  kidEmoji: { fontSize: 24, lineHeight: 30 },
  dots: { flexDirection: 'row', gap: 4 },
  dot: { width: 10, height: 10, borderRadius: 5, backgroundColor: palette.cloud },
  dotDone: { backgroundColor: palette.success },
  dotMissed: { backgroundColor: palette.danger },
  dotWaiting: { backgroundColor: colors.card, borderWidth: 2, borderColor: palette.star },
  status: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingVertical: 5,
    paddingHorizontal: spacing.sm,
    borderRadius: radii.pill,
    backgroundColor: palette.cloud,
  },
  statusDone: { backgroundColor: palette.successSoft },
  actions: { flexDirection: 'row', justifyContent: 'flex-end', gap: spacing.sm },
});
