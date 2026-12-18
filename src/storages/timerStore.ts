import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { ionicStorage } from "./ionicStorage";

export type TimerType = {
  id: string;
  durationMinutes: number;
  restAt: number;
  progression: number;
};

interface TimerState {
  timers: TimerType[];
  deletedIds: Record<string, string>;
  addTimer: (durationMinutes: number, restAt: number, progression: number) => void;
  removeTimer: (id: string) => void;
  updateTimer: (id: string, timer: Partial<TimerType>) => void;

  mergeRemote: (
    remoteTimers: TimerType[],
    remoteDeleted: Record<string, string>,
  ) => {
    added: number;
    removed: number;
  };
  pruneDeleted: (maxAgeDays: number) => void;
}

export const useTimerStore = create<TimerState>()(
  persist(
    (set, get) => ({
      timers: [],
      deletedIds: {},
      addTimer: (durationMinutes: number, restAt: number, progression: number) => {
        const duration = Math.floor(durationMinutes);
        const { newProgression, newRestAt } = getProgressedValues(
          duration,
          Math.floor(restAt),
          Math.floor(progression),
        );
        set((state) => ({
          timers: [
            ...state.timers,
            {
              id: crypto.randomUUID(),
              durationMinutes: duration,
              restAt: newRestAt,
              progression: newProgression,
            },
          ],
        }));
      },
      removeTimer: (id) => {
        set((state) => ({
          timers: state.timers.filter((timer) => timer.id !== id),
          deletedIds: { ...state.deletedIds, [id]: new Date().toISOString() },
        }));
      },
      updateTimer: (id, habit) => {
        set((state) => ({
          timers: state.timers.map((timer) => (timer.id === id ? { ...timer, ...habit } : timer)),
        }));
      },
      mergeRemote: (remoteTimers, remoteDeleted) => {
        const { timers, deletedIds } = get();
        const tombstones = { ...remoteDeleted, ...deletedIds };
        const kept = timers.filter((timer) => !(timer.id in remoteDeleted));
        const keptIds = new Set(kept.map((timer) => timer.id));
        const added = remoteTimers.filter((timer) => timer?.id && !keptIds.has(timer.id) && !(timer.id in tombstones));

        set({ timers: [...kept, ...added], deletedIds: tombstones });
        return { added: added.length, removed: timers.length - kept.length };
      },
      pruneDeleted: (maxAgeDays) => {
        const cutoff = Date.now() - maxAgeDays * 86_400_000;
        set((state) => ({
          deletedIds: Object.fromEntries(
            Object.entries(state.deletedIds).filter(([, at]) => new Date(at).getTime() >= cutoff),
          ),
        }));
      },
    }),
    {
      name: "ionic-timer-storage",
      storage: createJSONStorage(() => ionicStorage),
      partialize: (state) => ({ timers: state.timers, deletedIds: state.deletedIds }),
    },
  ),
);

export function getProgressedValues(durationMinutes: number, restAt: number, progression: number) {
  const newProgression = progression < durationMinutes ? progression : progression % durationMinutes;
  const newRestAt = Math.min(60, restAt + Math.floor(progression / durationMinutes));
  return { newProgression, newRestAt };
}
