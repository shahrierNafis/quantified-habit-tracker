import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("./ionicStorage", () => ({
  ionicStorage: {
    getItem: vi.fn(async () => null),
    setItem: vi.fn(async () => undefined),
    removeItem: vi.fn(async () => undefined),
  },
}));

import { hashBackupData } from "../services/s3Backup";
import { durationSecondsFromTime, getRemainingSeconds, TimerType, useTimerStore } from "./timerStore";

const timer: TimerType = {
  id: "timer-1",
  name: "Focus",
  durationSeconds: 60,
  remainingSeconds: 60,
  endsAt: null,
};

describe("timer storage and backups", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(0);
    useTimerStore.setState({ timers: [timer], deletedIds: {} });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("counts down while running and saves the remaining time when paused", () => {
    useTimerStore.getState().startTimer(timer.id);
    vi.advanceTimersByTime(2500);

    expect(getRemainingSeconds(useTimerStore.getState().timers[0])).toBe(58);

    useTimerStore.getState().pauseTimer(timer.id);
    expect(useTimerStore.getState().timers[0]).toMatchObject({ remainingSeconds: 58, endsAt: null });
  });

  it("includes timers in the backup fingerprint", () => {
    const withTimer = hashBackupData([], {}, [timer], {});
    expect(hashBackupData([], {}, [], {})).not.toBe(withTimer);
  });

  it("converts the time picker value into a countdown duration", () => {
    expect(durationSecondsFromTime("2000-01-01T01:30:00")).toBe(5400);
    expect(durationSecondsFromTime("00:01")).toBe(60);
  });

  it("merges remote timers without restoring remotely deleted timers", () => {
    useTimerStore.setState({ timers: [timer, { ...timer, id: "deleted" }] });

    const result = useTimerStore.getState().mergeRemote(
      [{ ...timer, id: "remote", name: "Break" }, { ...timer, id: "deleted" }],
      { deleted: new Date().toISOString() },
    );

    expect(result).toEqual({ added: 1, removed: 1 });
    expect(useTimerStore.getState().timers.map(({ id }) => id)).toEqual(["timer-1", "remote"]);
  });
});
