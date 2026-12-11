import { localDayKey, localMonthKey } from "@/lib/dates";
import { auth, db } from "@/lib/firebase/config";
import { t } from "@/lib/i18n";
import { onAuthStateChanged, User } from "firebase/auth";
import { arrayUnion, doc, onSnapshot, runTransaction, setDoc } from "firebase/firestore";
import { deviceCountry } from "@/lib/deviceCountry";
import {
  createContext,
  ReactNode,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";

export type Kid = { id: string; name: string; avatar: string; pin: string };

export type Subtask = { id: string; title: string; stars: number };
export type NewSubtask = { title: string; stars: number };
export type Task = {
  id: string;
  title: string;
  subtasks: Subtask[];
  /** Spin-wheel reward: finishing every step on `days` days in a row earns one spin. */
  spin?: TaskSpin;
  /** Kids this task is for. Missing = every kid (all tasks made before this existed). */
  kidIds?: string[];
};

/** Is this task on this kid's list? */
export function taskIsForKid(task: Task, kidId: string) {
  return !task.kidIds || task.kidIds.includes(kidId);
}

/** The task with a removed kid taken off its kid list and its spin reward. */
function withoutKid(task: Task, kidId: string): Task {
  let next = task;
  if (next.kidIds) next = { ...next, kidIds: next.kidIds.filter((k) => k !== kidId) };
  if (next.spin?.kidIds) {
    const spinKids = next.spin.kidIds.filter((k) => k !== kidId);
    const { spin: _old, ...rest } = next;
    next = spinKids.length > 0 ? { ...rest, spin: { ...next.spin, kidIds: spinKids } } : rest;
  }
  return next;
}

/** Spin reward on a task. `kidIds` missing = every kid; otherwise only those kids earn spins. */
export type TaskSpin = { days: number; kidIds?: string[] };

/** Days in a row this kid needs on this task to earn a spin, or null when it gives them none. */
export function spinDaysFor(task: Task, kidId: string): number | null {
  if (!task.spin || !taskIsForKid(task, kidId)) return null;
  if (task.spin.kidIds && !task.spin.kidIds.includes(kidId)) return null;
  return task.spin.days;
}

export type Completion = {
  id: string;
  kidId: string;
  taskId: string;
  subtaskId: string;
  date: string;
  stars?: number;
  reason?: string;
  isBonus?: boolean;
  isPenalty?: boolean;
};

export type Competition = {
  id: string;
  month: string; // YYYY-MM
  startDate: string;
  endDate: string;
  rankings: { kidId: string; name: string; stars: number; rank: number }[];
  winner?: { kidId: string; name: string };
  /** Every kid tied for first place (older records only have `winner`). */
  winners?: { kidId: string; name: string }[];
  secondPlace?: { kidId: string; name: string };
};

/** How the kid answers a note. */
export type NoteAnswer = "got_it" | "done" | "ok";
/**
 * A message from a parent that the kid answers with one tap.
 * `kidIds` missing = every kid. `once` stays until answered; `daily` and `days` (weekdays, 0 = Sunday)
 * come back fresh on each of their days and are gone at the end of that day.
 */
export type Note = {
  id: string;
  text: string;
  kidIds?: string[];
  repeat: "once" | "daily" | "days";
  days?: number[];
  answer: NoteAnswer;
  /** First day the note shows (YYYY-MM-DD). */
  startDate: string;
  createdAt: number;
  /** Set when a parent stops the note: kids no longer see it, the answers stay as history. */
  stoppedAt?: number;
};
/** One kid's answer to a note; for repeating notes, one per day. */
export type NoteReply = { id: string; noteId: string; kidId: string; date: string; at: number };

/** Is this note meant for this kid on this day (whether or not it was answered)? */
export function noteIsDue(note: Note, kidId: string, day: string) {
  if (note.kidIds && !note.kidIds.includes(kidId)) return false;
  if (day < note.startDate) return false;
  if (note.repeat === "days") return (note.days || []).includes(new Date(day + "T00:00:00Z").getUTCDay());
  return true;
}

type KidContextType = {
  kids: Kid[];
  tasks: Task[];
  completions: Completion[];
  competitions: Competition[];
  addKid: (kid: Omit<Kid, "id">) => void;
  updateKid: (kid: Kid) => void;
  removeKid: (id: string) => void;
  getKidById: (id: string) => Kid | undefined;
  addTask: (task: { title: string; subtasks: NewSubtask[]; spin?: TaskSpin; kidIds?: string[] }) => void;
  /** Turn one task's spin reward on or off for one kid (on = 1 day unless the task has a rule). */
  setTaskSpinForKid: (taskId: string, kidId: string, on: boolean) => void;
  updateTask: (task: Task) => void;
  removeTask: (id: string) => void;
  toggleCompletion: (
    kidId: string,
    taskId: string,
    subtaskId: string,
  ) => { added: boolean; message?: string; spinEarned?: boolean };
  getKidStars: (kidId: string) => number;
  removeCompletion: (kidId: string, taskId: string, subtaskId: string) => void;
  updateCompletion: (completionId: string, updates: Partial<Completion>) => Promise<void>;
  getChallengeStars: (kidId: string) => number;
  /** Ids of every kid tied for the most stars in the current challenge (empty if nobody has stars). */
  getLeaderIds: () => string[];
  addBonus: (kidId: string, stars: number, reason?: string) => { id: string };
  addPenalty: (
    kidId: string,
    stars: number,
    reason?: string,
    taskId?: string,
  ) => { id: string };
  hasCompletedToday: (
    kidId: string,
    taskId: string,
    subtaskId: string,
  ) => boolean;
  resetCompetition: () => void;
  notes: Note[];
  noteReplies: NoteReply[];
  addNote: (note: Pick<Note, "text" | "kidIds" | "repeat" | "days" | "answer">) => void;
  /** Stop showing a note to kids; it moves to the parent's history. */
  stopNote: (noteId: string) => void;
  deleteNote: (noteId: string) => void;
  /** Notes this kid still has to answer today, newest first. */
  getPendingNotes: (kidId: string) => Note[];
  answerNote: (noteId: string, kidId: string) => void;
  /** The kid's answer to a note on `day` (for a one-time note, their answer on any day). */
  getNoteReply: (note: Note, kidId: string, day: string) => NoteReply | undefined;
  /** Every prize won on the spin wheel, oldest first. */
  spins: SpinWin[];
  /** The prizes on this kid's wheel (the ready-made wheel until a parent edits it). */
  getWheel: (kidId: string) => Prize[];
  saveWheel: (kidId: string, prizes: Prize[]) => void;
  isDailySpinOn: (kidId: string) => boolean;
  setDailySpin: (kidId: string, on: boolean) => void;
  /** The kid already earned today's daily spin (used or not). */
  hasDailySpinToday: (kidId: string) => boolean;
  /** Spins this kid has earned but not used yet, oldest first. */
  getAvailableSpins: (kidId: string) => SpinCredit[];
  /** How far the kid is toward the next spin from this task (tasks with a spin reward only). */
  getSpinProgress: (kidId: string, task: Task) => SpinProgress;
  /**
   * Use one earned spin and save the prize. Star prizes are added to the kid's stars right
   * away; other prizes wait for a parent to mark them given.
   */
  recordSpin: (kidId: string, prize: Prize, starReason: string) => void;
  markPrizeGiven: (spinId: string) => void;
};

export const SPIN_TASK_ID = "__spin__";

export type PrizeType = "stars" | "treat" | "screen" | "privilege" | "together" | "skip";
export type PrizeChance = "common" | "uncommon" | "rare";
export type Prize = {
  id: string;
  emoji: string;
  name: string;
  type: PrizeType;
  /** Only for `stars` prizes. */
  stars?: number;
  chance: PrizeChance;
  /** Paused prizes stay in the list but are left off the wheel. */
  on: boolean;
};
export type Wheel = {
  kidId: string;
  prizes: Prize[];
  /** Daily spin for finishing all of today's tasks (on unless a parent turns it off). */
  dailySpin?: boolean;
};
/** `taskId` of the spin earned by finishing all of the day's tasks. */
export const DAILY_SPIN_ID = "__daily__";
/** One spin a kid earned from a task streak. Kept until the kid uses it. */
export type SpinCredit = {
  id: string;
  kidId: string;
  taskId: string;
  taskTitle: string;
  /** The day the streak was completed (YYYY-MM-DD). The next streak counts from the day after. */
  earnedDate: string;
  usedAt?: number;
};
export type SpinProgress = {
  /** Days in a row so far toward the next spin. */
  count: number;
  days: number;
  /** Every step of the task is done today. */
  doneToday: boolean;
};
export type SpinWin = {
  id: string;
  kidId: string;
  prizeId: string;
  emoji: string;
  name: string;
  type: PrizeType;
  stars?: number;
  date: string; // YYYY-MM-DD
  wonAt: number;
  /** Star prizes are given at once; other prizes wait for a parent. */
  status: "waiting" | "given";
  creditId?: string;
  givenAt?: number;
};

/** How big a slice is, and so how often it comes up. */
export const CHANCE_WEIGHT: Record<PrizeChance, number> = { common: 3, uncommon: 2, rare: 1 };

/** The wheel every kid starts with, in the app's current language. */
export function readyMadeWheel(): Prize[] {
  const p = (id: string, emoji: string, type: PrizeType, chance: PrizeChance, stars?: number): Prize => ({
    id: "ready-" + id,
    emoji,
    name: t(`wheel.ready.${id}`),
    type,
    chance,
    on: true,
    ...(stars ? { stars } : {}),
  });
  return [
    p("star2", "⭐", "stars", "common", 2),
    p("icecream", "🍦", "treat", "uncommon"),
    p("tv", "📺", "screen", "uncommon"),
    p("star1", "⭐", "stars", "common", 1),
    p("story", "📖", "together", "common"),
    p("dinner", "🍕", "privilege", "uncommon"),
    p("star5", "🌟", "stars", "rare", 5),
  ];
}

/** Ready-made prizes that were removed from the app; dropped from wheels saved before that. */
const RETIRED_PRIZE_IDS = ["ready-dance"];

function withoutRetiredPrizes(wheel: Wheel): Wheel {
  if (!Array.isArray(wheel?.prizes)) return wheel;
  const prizes = wheel.prizes.filter((p) => !RETIRED_PRIZE_IDS.includes(p.id));
  // A wheel needs at least 2 prizes switched on, so leave it alone if this would break it.
  if (prizes.length === wheel.prizes.length || prizes.filter((p) => p.on).length < 2) return wheel;
  return { ...wheel, prizes };
}

const KidContext = createContext<KidContextType | undefined>(undefined);

export function useKids() {
  const ctx = useContext(KidContext);
  if (!ctx) throw new Error("useKids must be used within KidProvider");
  return ctx;
}

type Lists = {
  kids: Kid[];
  tasks: Task[];
  completions: Completion[];
  competitions: Competition[];
  wheels: Wheel[];
  spins: SpinWin[];
  spinCredits: SpinCredit[];
  notes: Note[];
  noteReplies: NoteReply[];
};
type ListName = keyof Lists;
/** Per-list update functions. Each is pure: it gets the current list and returns the next one. */
type Changes = { [K in ListName]?: (current: Lists[K]) => Lists[K] };

const EMPTY: Lists = { kids: [], tasks: [], completions: [], competitions: [], wheels: [], spins: [], spinCredits: [], notes: [], noteReplies: [] };

/** Normalise a Firestore `parents/{uid}` document into the four lists. */
function toLists(data: any): Lists {
  const kids = (data?.kids || []).map((kid: any, idx: number) => {
    const id = kid?.id || `kid-${idx}`;
    const name =
      typeof kid?.name === "string" && kid.name.trim().length > 0
        ? kid.name.trim()
        : `Kid ${idx + 1}`;
    if (!kid?.name) {
      console.warn(`Missing kid name for record ${id}; using fallback '${name}'`);
    }
    return {
      id,
      name,
      avatar:
        typeof kid?.avatar === "string" && kid.avatar.trim().length > 0
          ? kid.avatar
          : "🧒",
      pin: typeof kid?.pin === "string" ? kid.pin : "",
    };
  });
  return {
    kids,
    tasks: data?.tasks || [],
    completions: data?.completions || [],
    competitions: data?.competitions || [],
    wheels: (data?.wheels || []).map(withoutRetiredPrizes),
    spins: data?.spins || [],
    spinCredits: data?.spinCredits || [],
    notes: data?.notes || [],
    noteReplies: data?.noteReplies || [],
  };
}

/** Firestore errors a retry won't fix. */
const NOT_RETRYABLE = new Set(["permission-denied", "invalid-argument", "unauthenticated", "not-found"]);
/** Wait between save retries: quick at first, then every 30 s until the connection is back. */
const RETRY_DELAYS_MS = [1000, 3000, 10000, 30000];

/** How long a saved change is kept on screen while waiting for the server copy to show it. */
const SAVED_GRACE_MS = 10000;

/** A change made on this device, and when its save landed (unset while still saving). */
type PendingChange = { changes: Changes; savedAt?: number };

/** True when `changes` would change nothing in `base`, i.e. `base` already includes them. */
function alreadyIn(base: Lists, changes: Changes): boolean {
  return (Object.keys(changes) as ListName[]).every(
    (k) => JSON.stringify((changes[k] as (current: any) => any)(base[k])) === JSON.stringify(base[k]),
  );
}

/** Add `item` unless an item with its id is already there (changes can be applied more than once). */
function appendOnce<T extends { id: string }>(list: T[], item: T): T[] {
  return list.some((x) => x.id === item.id) ? list : [...list, item];
}

function applyChanges(base: Lists, changes: Changes): Lists {
  const next = { ...base } as any;
  for (const key of Object.keys(changes) as ListName[]) {
    next[key] = (changes[key] as (current: any) => any)(base[key]);
  }
  return next;
}

/** Firestore rejects `undefined`, so drop undefined keys from every list item. */
function cleanForFirestore(partial: Partial<Lists>) {
  const out: any = {};
  for (const [key, list] of Object.entries(partial)) {
    out[key] = (list as any[]).map((item) => {
      const cleaned: any = { ...item };
      Object.keys(cleaned).forEach((k) => cleaned[k] === undefined && delete cleaned[k]);
      return cleaned;
    });
  }
  return out;
}

function addDays(day: string, n: number) {
  const d = new Date(day + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** Days in a row (ending today, or yesterday if today isn't done yet) the kid finished every step of `task`. */
function spinProgress(
  completions: Completion[],
  credits: SpinCredit[],
  kidId: string,
  task: Task,
  day: string,
): SpinProgress {
  const days = task.spin?.days || 1;
  const stepIds = task.subtasks.map((st) => st.id);
  const doneOn = new Map<string, Set<string>>();
  for (const c of completions) {
    if (c.kidId !== kidId || c.taskId !== task.id) continue;
    if (!doneOn.has(c.date)) doneOn.set(c.date, new Set());
    doneOn.get(c.date)!.add(c.subtaskId);
  }
  const isFull = (d: string) => stepIds.length > 0 && stepIds.every((id) => doneOn.get(d)?.has(id));
  // The next streak starts the day after the last spin this task earned.
  const lastEarned = credits
    .filter((c) => c.kidId === kidId && c.taskId === task.id)
    .reduce((max, c) => (c.earnedDate > max ? c.earnedDate : max), "");
  const doneToday = isFull(day);
  let count = 0;
  for (let d = doneToday ? day : addDays(day, -1); isFull(d) && d > lastEarned; d = addDays(d, -1)) {
    count++;
  }
  return { count, days, doneToday };
}

export function KidProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [lists, setLists] = useState<Lists>(EMPTY);
  // Always-current copy of `lists`, so actions never work from a stale render.
  const latest = useRef<Lists>(EMPTY);
  const { kids, tasks, completions, competitions, wheels, spins, spinCredits, notes, noteReplies } = lists;

  const countrySavedFor = useRef<string | null>(null);
  // Last copy received from the server, and changes made here that it may not include yet.
  const serverLists = useRef<Lists>(EMPTY);
  const pending = useRef<PendingChange[]>([]);
  // Saves run one at a time, in order: two at once could each work from a server copy
  // without the other (e.g. using a spin before the save that earned it has landed).
  const saveQueue = useRef<Promise<unknown>>(Promise.resolve());
  // Days a kid marked a task (for the admin site's "last used"); kept apart from completions,
  // which are cleared when a challenge ends.
  const activeDays = useRef<string[]>([]);

  const replaceLists = (next: Lists) => {
    latest.current = next;
    setLists(next);
  };

  /** Show the server copy with this device's unsaved changes on top, so they don't flicker away. */
  const showServer = (server: Lists) => {
    serverLists.current = server;
    // A saved change stays on screen until a server copy includes it: a copy sent just before
    // the save landed can arrive after it, and would briefly undo it (a done task turning back
    // to "not done"). The grace period keeps a later edit from another device from being hidden.
    const now = Date.now();
    pending.current = pending.current.filter(
      (p) => !p.savedAt || (now - p.savedAt < SAVED_GRACE_MS && !alreadyIn(server, p.changes)),
    );
    replaceLists(pending.current.reduce((acc, p) => applyChanges(acc, p.changes), server));
  };

  // Live sync: every device signed in to the same parent account sees changes within a second.
  useEffect(() => {
    let unsubscribeDoc: (() => void) | null = null;
    const unsubscribeAuth = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      unsubscribeDoc?.();
      unsubscribeDoc = null;
      pending.current = [];
      if (!currentUser) {
        showServer(EMPTY);
        return;
      }
      unsubscribeDoc = onSnapshot(
        doc(db, "parents", currentUser.uid),
        (snap) => {
          showServer(toLists(snap.exists() ? snap.data() : {}));
          activeDays.current = (snap.exists() && snap.data().activeDays) || [];
          // Save the phone's country once per account (for downloads per country). Accounts made
          // before this existed, or through WhatsApp sign-up, get it the first time they open.
          if (snap.exists() && !snap.data().country && countrySavedFor.current !== currentUser.uid) {
            const country = deviceCountry();
            if (country) {
              countrySavedFor.current = currentUser.uid;
              setDoc(snap.ref, { country }, { merge: true }).catch(() => {
                countrySavedFor.current = null;
              });
            }
          }
        },
        (error) => console.error("Error syncing data:", error),
      );
    });
    return () => {
      unsubscribeDoc?.();
      unsubscribeAuth();
    };
  }, []);

  const getActiveUserId = () => user?.uid || auth.currentUser?.uid || null;

  /**
   * Apply `changes` locally right away, then save them. Online, the same changes are re-applied
   * inside a transaction to the latest server copy, so another device's edits are never
   * overwritten. If that fails (offline, weak signal), the same changes are retried until they
   * land; this device's whole list is never written over the server's, because it may be missing
   * what other devices saved meanwhile (a kid's done tasks would turn back to "not done").
   */
  function mutate(changes: Changes) {
    replaceLists(applyChanges(latest.current, changes));
    const uid = getActiveUserId();
    if (!uid) return Promise.resolve();
    const entry: PendingChange = { changes };
    pending.current = [...pending.current, entry];
    const ref = doc(db, "parents", uid);
    const keys = Object.keys(changes) as ListName[];
    const save = saveQueue.current
      .then(async () => {
        for (let attempt = 0; ; attempt++) {
          try {
            await runTransaction(db, async (tx) => {
              const snap = await tx.get(ref);
              const server = applyChanges(toLists(snap.exists() ? snap.data() : {}), changes);
              tx.set(ref, cleanForFirestore(Object.fromEntries(keys.map((k) => [k, server[k]]))), { merge: true });
            });
            entry.savedAt = Date.now();
            return;
          } catch (error: any) {
            // Retrying can't fix these, and a different account is signed in now.
            if (NOT_RETRYABLE.has(error?.code) || getActiveUserId() !== uid) {
              console.error("Error saving data:", error);
              // It will never be saved: stop showing it.
              pending.current = pending.current.filter((p) => p !== entry);
              showServer(serverLists.current);
              return;
            }
            console.warn("Save failed, retrying:", error?.code || error);
            await new Promise((r) => setTimeout(r, RETRY_DELAYS_MS[Math.min(attempt, RETRY_DELAYS_MS.length - 1)]));
          }
        }
      })
      .finally(() => {
        // Usually the server copy with this change arrived already; if so, stop keeping it now.
        if (alreadyIn(serverLists.current, changes)) {
          pending.current = pending.current.filter((p) => p !== entry);
        }
      });
    saveQueue.current = save;
    return save;
  }

  const newId = () => Date.now().toString() + "-" + Math.random().toString(36).slice(2, 8);
  const today = () => localDayKey();

  function addKid(k: Omit<Kid, "id">) {
    const newKid = { id: Date.now().toString(), ...k };
    mutate({ kids: (s) => appendOnce(s, newKid) });
  }

  function updateKid(updatedKid: Kid) {
    mutate({ kids: (s) => s.map((kid) => (kid.id === updatedKid.id ? updatedKid : kid)) });
  }

  function removeKid(id: string) {
    mutate({
      kids: (s) => s.filter((kid) => kid.id !== id),
      completions: (s) => s.filter((completion) => completion.kidId !== id),
      wheels: (s) => s.filter((wheel) => wheel.kidId !== id),
      spins: (s) => s.filter((spin) => spin.kidId !== id),
      spinCredits: (s) => s.filter((credit) => credit.kidId !== id),
      noteReplies: (s) => s.filter((reply) => reply.kidId !== id),
      // Tasks only for this kid go too; tasks shared with other kids just lose them.
      tasks: (s) =>
        s
          .map((task) => withoutKid(task, id))
          .filter((task) => !task.kidIds || task.kidIds.length > 0),
      // Notes written only for this kid go too; notes shared with other kids just lose them.
      notes: (s) =>
        s
          .map((note) => (note.kidIds ? { ...note, kidIds: note.kidIds.filter((k) => k !== id) } : note))
          .filter((note) => !note.kidIds || note.kidIds.length > 0),
    });
  }

  function getKidById(id: string) {
    return kids.find((k) => k.id === id);
  }

  function addTask(t: { title: string; subtasks: NewSubtask[]; spin?: TaskSpin; kidIds?: string[] }) {
    const subtasks = t.subtasks.map((st) => ({
      ...st,
      id: Date.now().toString() + "-" + Math.random().toString(36).slice(2, 7),
    }));
    const newTask: Task = {
      id: Date.now().toString(),
      title: t.title,
      subtasks,
      ...(t.spin && { spin: t.spin }),
      ...(t.kidIds && { kidIds: t.kidIds }),
    };
    mutate({ tasks: (s) => appendOnce(s, newTask) });
  }

  function updateTask(updatedTask: Task) {
    mutate({ tasks: (s) => s.map((task) => (task.id === updatedTask.id ? updatedTask : task)) });
  }

  function setTaskSpinForKid(taskId: string, kidId: string, on: boolean) {
    mutate({
      tasks: (s) =>
        s.map((task) => {
          if (task.id !== taskId) return task;
          if (on && !taskIsForKid(task, kidId)) return task;
          // "Every kid" for a spin means every kid the task is for.
          const allKidIds = latest.current.kids.map((k) => k.id).filter((k) => taskIsForKid(task, k));
          const current = task.spin?.kidIds ?? (task.spin ? allKidIds : []);
          const kidIds = on
            ? [...current.filter((id) => id !== kidId), kidId]
            : current.filter((id) => id !== kidId);
          const { spin: _old, ...rest } = task;
          if (kidIds.length === 0) return rest;
          const everyone = allKidIds.every((id) => kidIds.includes(id));
          return { ...rest, spin: { days: task.spin?.days ?? 1, ...(!everyone && { kidIds }) } };
        }),
    });
  }

  function removeTask(id: string) {
    mutate({
      tasks: (s) => s.filter((task) => task.id !== id),
      completions: (s) => s.filter((completion) => completion.taskId !== id),
    });
  }

  const isSameToday = (c: Completion, kidId: string, taskId: string, subtaskId: string, day: string) =>
    c.kidId === kidId && c.taskId === taskId && c.subtaskId === subtaskId && c.date === day;

  function hasCompletedToday(kidId: string, taskId: string, subtaskId: string) {
    const day = today();
    return completions.some((c) => isSameToday(c, kidId, taskId, subtaskId, day));
  }

  function toggleCompletion(kidId: string, taskId: string, subtaskId: string) {
    const day = today();
    if (latest.current.completions.some((c) => isSameToday(c, kidId, taskId, subtaskId, day))) {
      return { added: false, message: "Already completed today" };
    }
    const completion = { id: newId(), kidId, taskId, subtaskId, date: day };

    // Did this step finish a streak that earns a spin?
    const task = latest.current.tasks.find((tk) => tk.id === taskId);
    let credit: SpinCredit | null = null;
    const needDays = task ? spinDaysFor(task, kidId) : null;
    if (task && needDays != null) {
      const progress = spinProgress(
        [...latest.current.completions, completion], latest.current.spinCredits, kidId, task, day,
      );
      if (progress.doneToday && progress.count >= needDays) {
        credit = { id: newId(), kidId, taskId, taskTitle: task.title, earnedDate: day };
      }
    }
    // Daily spin: that step finished every step of every task today.
    const cur = latest.current;
    const withNew = [...cur.completions, completion];
    const dailyOn = cur.wheels.find((w) => w.kidId === kidId)?.dailySpin !== false;
    const kidTasks = cur.tasks.filter((tk) => taskIsForKid(tk, kidId));
    const allDoneToday =
      kidTasks.some((tk) => tk.subtasks.length > 0) &&
      kidTasks.every((tk) =>
        tk.subtasks.every((st) => withNew.some((c) => isSameToday(c, kidId, tk.id, st.id, day))),
      );
    const daily: SpinCredit | null =
      dailyOn &&
      allDoneToday &&
      !cur.spinCredits.some((c) => c.kidId === kidId && c.taskId === DAILY_SPIN_ID && c.earnedDate === day)
        ? { id: newId(), kidId, taskId: DAILY_SPIN_ID, taskTitle: "", earnedDate: day }
        : null;
    const earned = [credit, daily].filter((c): c is SpinCredit => !!c);

    // Re-check against the server copy too, so two devices can't award the same task (or spin) twice.
    mutate({
      completions: (s) =>
        s.some((c) => isSameToday(c, kidId, taskId, subtaskId, day)) ? s : [...s, completion],
      ...(earned.length > 0 && {
        spinCredits: (s: SpinCredit[]) => [
          ...s,
          ...earned.filter(
            (e) => !s.some((c) => c.kidId === kidId && c.taskId === e.taskId && c.earnedDate === day),
          ),
        ],
      }),
    });
    markActiveDay(day);
    return { added: true, spinEarned: earned.length > 0 };
  }

  /** Record that a kid marked a task today (once per day). */
  function markActiveDay(day: string) {
    const uid = getActiveUserId();
    if (!uid || activeDays.current.includes(day)) return;
    activeDays.current = [...activeDays.current, day];
    setDoc(doc(db, "parents", uid), { activeDays: arrayUnion(day) }, { merge: true }).catch((err) =>
      console.warn("Could not save active day:", err),
    );
  }

  function removeCompletion(kidId: string, taskId: string, subtaskId: string) {
    const day = today();
    // Bonuses and penalties are removed here too; only a real task step can undo a spin.
    const isTaskStep = latest.current.tasks.some((tk) => tk.id === taskId);
    mutate({
      completions: (s) => s.filter((c) => !isSameToday(c, kidId, taskId, subtaskId, day)),
      // Undoing a step also takes back a spin it earned today (from this task's streak, or the
      // daily spin for finishing everything), if the kid hasn't used it yet.
      spinCredits: (s) =>
        s.filter(
          (c) =>
            !(
              isTaskStep &&
              c.kidId === kidId &&
              (c.taskId === taskId || c.taskId === DAILY_SPIN_ID) &&
              c.earnedDate === day &&
              !c.usedAt
            ),
        ),
    });
  }

  async function updateCompletion(completionId: string, updates: Partial<Completion>) {
    await mutate({
      completions: (s) => s.map((c) => (c.id === completionId ? { ...c, ...updates } : c)),
    });
  }

  function addBonus(kidId: string, stars: number, reason?: string) {
    const id = newId();
    const subtaskId = "bonus-" + id;
    const bonus: Completion = { id, kidId, taskId: "__bonus__", subtaskId, date: today(), stars, reason, isBonus: true };
    mutate({ completions: (s) => appendOnce(s, bonus) });
    return { id: subtaskId };
  }

  function getWheel(kidId: string) {
    return wheels.find((w) => w.kidId === kidId)?.prizes ?? readyMadeWheel();
  }

  function saveWheel(kidId: string, prizes: Prize[]) {
    mutate({
      wheels: (s) => {
        const current = s.find((w) => w.kidId === kidId);
        return [...s.filter((w) => w.kidId !== kidId), { ...current, kidId, prizes }];
      },
    });
  }

  function isDailySpinOn(kidId: string) {
    return wheels.find((w) => w.kidId === kidId)?.dailySpin !== false;
  }

  function setDailySpin(kidId: string, on: boolean) {
    mutate({
      wheels: (s) => {
        const current = s.find((w) => w.kidId === kidId);
        const prizes = current?.prizes ?? readyMadeWheel();
        return [...s.filter((w) => w.kidId !== kidId), { ...current, kidId, prizes, dailySpin: on }];
      },
    });
  }

  function hasDailySpinToday(kidId: string) {
    const day = today();
    return spinCredits.some((c) => c.kidId === kidId && c.taskId === DAILY_SPIN_ID && c.earnedDate === day);
  }

  function getAvailableSpins(kidId: string) {
    return spinCredits.filter((c) => c.kidId === kidId && !c.usedAt);
  }

  function getSpinProgress(kidId: string, task: Task) {
    return spinProgress(completions, spinCredits, kidId, task, today());
  }

  function recordSpin(kidId: string, prize: Prize, starReason: string) {
    const credit = latest.current.spinCredits.find((c) => c.kidId === kidId && !c.usedAt);
    if (!credit) return;
    const day = today();
    const id = newId();
    const isStars = prize.type === "stars";
    const win: SpinWin = {
      id, kidId, prizeId: prize.id, emoji: prize.emoji, name: prize.name, type: prize.type,
      ...(isStars ? { stars: prize.stars || 1, givenAt: Date.now() } : {}),
      date: day, wonAt: Date.now(), status: isStars ? "given" : "waiting", creditId: credit.id,
    };
    const bonus: Completion = {
      id, kidId, taskId: SPIN_TASK_ID, subtaskId: "spin-" + id, date: day,
      stars: prize.stars || 1, reason: starReason, isBonus: true,
    };
    // spinCredits runs first: the prize is only saved if the spin wasn't already used,
    // re-checked against the server copy so two devices can't use the same spin.
    let ok = false;
    mutate({
      spinCredits: (s) => {
        ok = s.some((c) => c.id === credit.id && !c.usedAt);
        return ok ? s.map((c) => (c.id === credit.id ? { ...c, usedAt: Date.now() } : c)) : s;
      },
      spins: (s) => (ok && !s.some((w) => w.id === id) ? [...s, win] : s),
      ...(isStars && {
        completions: (s: Completion[]) => (ok && !s.some((c) => c.id === id) ? [...s, bonus] : s),
      }),
    });
  }

  function markPrizeGiven(spinId: string) {
    mutate({
      spins: (s) => s.map((w) => (w.id === spinId ? { ...w, status: "given", givenAt: Date.now() } : w)),
    });
  }

  function addPenalty(kidId: string, stars: number, reason?: string, taskId?: string) {
    // stars should be positive number representing deduction
    const id = newId();
    const subtaskId = "penalty-" + id;
    const penalty: Completion = {
      id, kidId, taskId: taskId || "__penalty__", subtaskId, date: today(), stars, reason, isPenalty: true,
    };
    mutate({ completions: (s) => appendOnce(s, penalty) });
    return { id: subtaskId };
  }

  function getKidStars(kidId: string) {
    // sum stars for completions (includes bonuses and subtracts penalties)
    return completions.reduce((acc, c) => {
      if (c.kidId !== kidId) return acc;
      if (c.isBonus) return acc + (c.stars || 0);
      if (c.isPenalty) return acc - (c.stars || 0);
      const task = tasks.find((t) => t.id === c.taskId);
      const sub = task?.subtasks.find((s) => s.id === c.subtaskId);
      return acc + (sub?.stars || 0);
    }, 0);
  }

  /** ISO date (YYYY-MM-DD) the current challenge started, or null if none has ended yet. */
  function getChallengeStart(): string | null {
    if (competitions.length === 0) return null;
    // The previous challenge's end date is when the current one began.
    return competitions[competitions.length - 1].endDate || null;
  }

  /** Stars a kid has earned in the CURRENT challenge (everything since the last reset). */
  function getChallengeStars(kidId: string) {
    const start = getChallengeStart();
    return completions.reduce((acc, c) => {
      if (c.kidId !== kidId) return acc;
      if (start && c.date < start) return acc;
      if (c.isBonus) return acc + (c.stars || 0);
      if (c.isPenalty) return acc - (c.stars || 0);
      const task = tasks.find((t) => t.id === c.taskId);
      const sub = task?.subtasks.find((s) => s.id === c.subtaskId);
      return acc + (sub?.stars || 0);
    }, 0);
  }

  function getLeaderIds() {
    const stars = kids.map((kid) => ({ id: kid.id, stars: getChallengeStars(kid.id) }));
    const top = Math.max(0, ...stars.map((k) => k.stars));
    if (top <= 0) return [];
    return stars.filter((k) => k.stars === top).map((k) => k.id);
  }

  function resetCompetition() {
    const today = localDayKey();
    const start =
      getChallengeStart() ??
      [...completions].map((c) => c.date).sort()[0] ??
      today;
    const kidRankings = kids
      .map((kid) => ({
        kidId: kid.id,
        name: kid.name,
        stars: getChallengeStars(kid.id),
      }))
      .sort((a, b) => b.stars - a.stars);
    // Kids with the same stars share a rank, so a tie for first gives several winners.
    const rankedKids = kidRankings.map((ranking) => ({
      ...ranking,
      rank: 1 + kidRankings.filter((other) => other.stars > ranking.stars).length,
    }));
    const winners = rankedKids
      .filter((r) => r.rank === 1 && r.stars > 0)
      .map((r) => ({ kidId: r.kidId, name: r.name }));
    const runnerUp = rankedKids.find((r) => r.rank > 1);

    const competition: Competition = {
      id: Date.now().toString(),
      month: localMonthKey(),
      startDate: start,
      endDate: today,
      rankings: rankedKids,
      winners,
      // Omit (not undefined): competitions are saved to Firestore as-is.
      ...(winners[0] && { winner: winners[0] }),
      ...(runnerUp && { secondPlace: { kidId: runnerUp.kidId, name: runnerUp.name } }),
    };

    mutate({
      competitions: (s) => appendOnce(s, competition),
      completions: () => [],
      // Prizes the kid already got (stars, or ones a parent marked as given) start fresh too.
      // Prizes still waiting for a parent stay, so the kid doesn't lose them.
      spins: (s) => s.filter((w) => w.status === "waiting"),
    });
  }

  function addNote(input: Pick<Note, "text" | "kidIds" | "repeat" | "days" | "answer">) {
    const note: Note = { ...input, id: newId(), startDate: today(), createdAt: Date.now() };
    mutate({ notes: (s) => appendOnce(s, note) });
  }

  function stopNote(noteId: string) {
    mutate({ notes: (s) => s.map((n) => (n.id === noteId ? { ...n, stoppedAt: Date.now() } : n)) });
  }

  function deleteNote(noteId: string) {
    mutate({
      notes: (s) => s.filter((n) => n.id !== noteId),
      noteReplies: (s) => s.filter((r) => r.noteId !== noteId),
    });
  }

  function getNoteReply(note: Note, kidId: string, day: string) {
    return noteReplies.find(
      (r) => r.noteId === note.id && r.kidId === kidId && (note.repeat === "once" || r.date === day),
    );
  }

  function getPendingNotes(kidId: string) {
    const day = today();
    return notes
      .filter((n) => !n.stoppedAt && noteIsDue(n, kidId, day) && !getNoteReply(n, kidId, day))
      .sort((a, b) => b.createdAt - a.createdAt);
  }

  function answerNote(noteId: string, kidId: string) {
    const day = today();
    const reply: NoteReply = { id: newId(), noteId, kidId, date: day, at: Date.now() };
    // Daily notes add an answer every day, so answers older than a month are dropped
    // (one-time notes keep theirs: that answer is what stops them showing again).
    const oldest = addDays(day, -30);
    mutate({
      noteReplies: (s) => {
        if (s.some((r) => r.noteId === noteId && r.kidId === kidId && r.date === day)) return s;
        const onceIds = new Set(latest.current.notes.filter((n) => n.repeat === "once").map((n) => n.id));
        return [...s.filter((r) => r.date >= oldest || onceIds.has(r.noteId)), reply];
      },
    });
  }

  return (
    <KidContext.Provider
      value={{
        kids,
        tasks,
        completions,
        competitions,
        addKid,
        updateKid,
        removeKid,
        getKidById,
        addTask,
        updateTask,
        setTaskSpinForKid,
        removeTask,
        toggleCompletion,
        removeCompletion,
        updateCompletion,
        addBonus,
        addPenalty,
        getKidStars,
        getChallengeStars,
        getLeaderIds,
        hasCompletedToday,
        resetCompetition,
        notes,
        noteReplies,
        addNote,
        stopNote,
        deleteNote,
        getPendingNotes,
        answerNote,
        getNoteReply,
        spins,
        getWheel,
        saveWheel,
        getAvailableSpins,
        isDailySpinOn,
        setDailySpin,
        hasDailySpinToday,
        getSpinProgress,
        recordSpin,
        markPrizeGiven,
      }}
    >
      {children}
    </KidContext.Provider>
  );
}

export default KidContext;
