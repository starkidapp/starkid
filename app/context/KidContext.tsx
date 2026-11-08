import { auth, db } from "@/lib/firebase/config";
import { onAuthStateChanged, User } from "firebase/auth";
import { doc, onSnapshot, runTransaction, setDoc } from "firebase/firestore";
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
export type Task = { id: string; title: string; subtasks: Subtask[] };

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

type KidContextType = {
  kids: Kid[];
  tasks: Task[];
  completions: Completion[];
  competitions: Competition[];
  addKid: (kid: Omit<Kid, "id">) => void;
  updateKid: (kid: Kid) => void;
  removeKid: (id: string) => void;
  getKidById: (id: string) => Kid | undefined;
  addTask: (task: { title: string; subtasks: NewSubtask[] }) => void;
  updateTask: (task: Task) => void;
  removeTask: (id: string) => void;
  toggleCompletion: (
    kidId: string,
    taskId: string,
    subtaskId: string,
  ) => { added: boolean; message?: string };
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
};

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
};
type ListName = keyof Lists;
/** Per-list update functions. Each is pure: it gets the current list and returns the next one. */
type Changes = { [K in ListName]?: (current: Lists[K]) => Lists[K] };

const EMPTY: Lists = { kids: [], tasks: [], completions: [], competitions: [] };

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
  };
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

export function KidProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [lists, setLists] = useState<Lists>(EMPTY);
  // Always-current copy of `lists`, so actions never work from a stale render.
  const latest = useRef<Lists>(EMPTY);
  const { kids, tasks, completions, competitions } = lists;

  const replaceLists = (next: Lists) => {
    latest.current = next;
    setLists(next);
  };

  // Live sync: every device signed in to the same parent account sees changes within a second.
  useEffect(() => {
    let unsubscribeDoc: (() => void) | null = null;
    const unsubscribeAuth = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      unsubscribeDoc?.();
      unsubscribeDoc = null;
      if (!currentUser) {
        replaceLists(EMPTY);
        return;
      }
      unsubscribeDoc = onSnapshot(
        doc(db, "parents", currentUser.uid),
        (snap) => replaceLists(toLists(snap.exists() ? snap.data() : {})),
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
   * overwritten. Offline (transactions need a connection), fall back to saving this device's copy.
   */
  function mutate(changes: Changes) {
    replaceLists(applyChanges(latest.current, changes));
    const uid = getActiveUserId();
    if (!uid) return Promise.resolve();
    const ref = doc(db, "parents", uid);
    const keys = Object.keys(changes) as ListName[];
    return runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      const server = applyChanges(toLists(snap.exists() ? snap.data() : {}), changes);
      tx.set(ref, cleanForFirestore(Object.fromEntries(keys.map((k) => [k, server[k]]))), { merge: true });
    }).catch((error) => {
      console.warn("Transaction failed, saving local copy instead:", error);
      const local = latest.current;
      return setDoc(ref, cleanForFirestore(Object.fromEntries(keys.map((k) => [k, local[k]]))), {
        merge: true,
      }).catch((err) => console.error("Error saving data:", err));
    });
  }

  const newId = () => Date.now().toString() + "-" + Math.random().toString(36).slice(2, 8);
  const today = () => new Date().toISOString().slice(0, 10);

  function addKid(k: Omit<Kid, "id">) {
    const newKid = { id: Date.now().toString(), ...k };
    mutate({ kids: (s) => [...s, newKid] });
  }

  function updateKid(updatedKid: Kid) {
    mutate({ kids: (s) => s.map((kid) => (kid.id === updatedKid.id ? updatedKid : kid)) });
  }

  function removeKid(id: string) {
    mutate({
      kids: (s) => s.filter((kid) => kid.id !== id),
      completions: (s) => s.filter((completion) => completion.kidId !== id),
    });
  }

  function getKidById(id: string) {
    return kids.find((k) => k.id === id);
  }

  function addTask(t: { title: string; subtasks: NewSubtask[] }) {
    const subtasks = t.subtasks.map((st) => ({
      ...st,
      id: Date.now().toString() + "-" + Math.random().toString(36).slice(2, 7),
    }));
    const newTask = { id: Date.now().toString(), title: t.title, subtasks };
    mutate({ tasks: (s) => [...s, newTask] });
  }

  function updateTask(updatedTask: Task) {
    mutate({ tasks: (s) => s.map((task) => (task.id === updatedTask.id ? updatedTask : task)) });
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
    // Re-check against the server copy too, so two devices can't award the same task twice.
    mutate({
      completions: (s) =>
        s.some((c) => isSameToday(c, kidId, taskId, subtaskId, day)) ? s : [...s, completion],
    });
    return { added: true };
  }

  function removeCompletion(kidId: string, taskId: string, subtaskId: string) {
    const day = today();
    mutate({ completions: (s) => s.filter((c) => !isSameToday(c, kidId, taskId, subtaskId, day)) });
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
    mutate({ completions: (s) => [...s, bonus] });
    return { id: subtaskId };
  }

  function addPenalty(kidId: string, stars: number, reason?: string, taskId?: string) {
    // stars should be positive number representing deduction
    const id = newId();
    const subtaskId = "penalty-" + id;
    const penalty: Completion = {
      id, kidId, taskId: taskId || "__penalty__", subtaskId, date: today(), stars, reason, isPenalty: true,
    };
    mutate({ completions: (s) => [...s, penalty] });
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
    const today = new Date().toISOString().split("T")[0];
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
      month: new Date().toISOString().slice(0, 7),
      startDate: start,
      endDate: today,
      rankings: rankedKids,
      winners,
      // Omit (not undefined): competitions are saved to Firestore as-is.
      ...(winners[0] && { winner: winners[0] }),
      ...(runnerUp && { secondPlace: { kidId: runnerUp.kidId, name: runnerUp.name } }),
    };

    mutate({
      competitions: (s) => [...s, competition],
      completions: () => [],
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
      }}
    >
      {children}
    </KidContext.Provider>
  );
}

export default KidContext;
