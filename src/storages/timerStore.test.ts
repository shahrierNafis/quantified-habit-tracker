import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("./ionicStorage", () => ({
  ionicStorage: {
    getItem: vi.fn(async () => null),
    setItem: vi.fn(async () => undefined),
    removeItem: vi.fn(async () => undefined),
  },
}));

import { hashBackupData } from "../services/s3Backup";
import { getProgressedValues, TimerType, useTimerStore } from "./timerStore";

const timer: TimerType = {
  id: "timer-1",
  durationMinutes: 5,
  restAt: 20,
  progression: 1,
};

describe("timer storage and backups", () => {
  beforeEach(() => {
    useTimerStore.setState({ timers: [timer], deletedIds: {} });
  });

  it("adds timers with progression values normalized to their duration", () => {
    useTimerStore.getState().addTimer(5, 58, 12);

    expect(useTimerStore.getState().timers[1]).toMatchObject({
      durationMinutes: 5,
      restAt: 60,
      progression: 2,
    });
  });

  it("includes timers in the backup fingerprint", () => {
    const withTimer = hashBackupData([], {}, [timer], {});
    expect(hashBackupData([], {}, [], {})).not.toBe(withTimer);
  });

  it("normalizes progression values", () => {
    expect(getProgressedValues(5, 58, 12)).toEqual({ newProgression: 2, newRestAt: 60 });
  });

  it("merges remote timers without restoring remotely deleted timers", () => {
    useTimerStore.setState({ timers: [timer, { ...timer, id: "deleted" }] });

    const result = useTimerStore.getState().mergeRemote(
      [{ ...timer, id: "remote" }, { ...timer, id: "deleted" }],
      { deleted: new Date().toISOString() },
    );

    expect(result).toEqual({ added: 1, removed: 1 });
    expect(useTimerStore.getState().timers.map(({ id }) => id)).toEqual(["timer-1", "remote"]);
  });
});
