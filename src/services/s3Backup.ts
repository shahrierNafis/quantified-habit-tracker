import { S3Client, PutObjectCommand, GetObjectCommand } from "@aws-sdk/client-s3";
import { BackupConfig, useBackupStore } from "../storages/backupStore";
import { HabitType, useHabitStore } from "../storages/zustandStore";
import { TimerType, useTimerStore } from "../storages/timerStore";
import { notifyBackup } from "./notifier";

type BackupFile = {
  version: 1 | 2;
  exportedAt: string;
  habits: HabitType[];
  /** id -> ISO deletion date. Optional so backups made before this field existed still load. */
  deleted?: Record<string, string>;
  timers?: TimerType[];
  deletedTimers?: Record<string, string>;
};

const TOMBSTONE_MAX_AGE_DAYS = 90;

function makeClient(c: BackupConfig) {
  return new S3Client({
    region: c.region || "auto",
    endpoint: c.endpoint || undefined,
    forcePathStyle: true, // works with R2, MinIO, Backblaze, etc.
    credentials: { accessKeyId: c.accessKeyId, secretAccessKey: c.secretAccessKey },
    // Newer SDK versions add CRC32 checksums by default, which some
    // S3-compatible providers reject. Only send them when required.
    requestChecksumCalculation: "WHEN_REQUIRED",
    responseChecksumValidation: "WHEN_REQUIRED",
  });
}

/** Cheap fingerprint of all synced data, used to detect changes since the last backup. */
export function hashBackupData(
  habits: HabitType[],
  deleted: Record<string, string>,
  timers: TimerType[],
  deletedTimers: Record<string, string>,
): string {
  const s = JSON.stringify({ habits, deleted, timers, deletedTimers });
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h) ^ s.charCodeAt(i);
  return `${(h >>> 0).toString(36)}:${s.length}`;
}

const errorMessage = (e: unknown) => (e instanceof Error ? e.message : String(e));

async function fetchRemote(config: BackupConfig): Promise<BackupFile | null> {
  try {
    const res = await makeClient(config).send(new GetObjectCommand({ Bucket: config.bucket, Key: config.objectKey }));
    const text = await res.Body?.transformToString();
    if (!text) return null;
    const parsed = JSON.parse(text) as BackupFile;
    if (!Array.isArray(parsed.habits)) throw new Error("Backup file has an unexpected format");
    if (parsed.timers !== undefined && !Array.isArray(parsed.timers)) {
      throw new Error("Backup file has an unexpected timer format");
    }
    return parsed;
  } catch (e) {
    const err = e as { name?: string; $metadata?: { httpStatusCode?: number } };
    if (err.name === "NoSuchKey" || err.$metadata?.httpStatusCode === 404) return null; // nothing backed up yet
    throw e;
  }
}

/**
 * Pulls the remote backup and merges habits and timers into this device.
 * Returns the counts, or null if the request failed.
 */
export async function syncFromRemote(): Promise<
  { added: number; removed: number; addedTimers: number; removedTimers: number } | null
> {
  const { config, setSyncing, recordPullSuccess, recordError } = useBackupStore.getState();
  if (!config) return { added: 0, removed: 0, addedTimers: 0, removedTimers: 0 };

  setSyncing();
  try {
    const remote = await fetchRemote(config);
    const habitResult = useHabitStore.getState().mergeRemote(remote?.habits ?? [], remote?.deleted ?? {});
    const timerResult = useTimerStore
      .getState()
      .mergeRemote(remote?.timers ?? [], remote?.deletedTimers ?? {});
    recordPullSuccess();
    return {
      added: habitResult.added,
      removed: habitResult.removed,
      addedTimers: timerResult.added,
      removedTimers: timerResult.removed,
    };
  } catch (e) {
    recordError(errorMessage(e));
    return null;
  }
}

let inFlight: Promise<boolean> | null = null;

/** Uploads habits and timers. With onlyIfChanged, skips an unchanged backup. */
export function runBackup(opts: { onlyIfChanged?: boolean } = {}): Promise<boolean> {
  if (inFlight) return inFlight;

  inFlight = (async () => {
    const { config, lastBackedUpHash, setSyncing, recordSuccess, recordError } = useBackupStore.getState();
    if (!config) return false;

    useHabitStore.getState().pruneDeleted(TOMBSTONE_MAX_AGE_DAYS);
    useTimerStore.getState().pruneDeleted(TOMBSTONE_MAX_AGE_DAYS);
    const { habits, deletedIds } = useHabitStore.getState();
    const { timers, deletedIds: deletedTimers } = useTimerStore.getState();
    const hash = hashBackupData(habits, deletedIds, timers, deletedTimers);
    if (opts.onlyIfChanged && hash === lastBackedUpHash) return true;

    setSyncing();
    try {
      const body: BackupFile = {
        version: 2,
        exportedAt: new Date().toISOString(),
        habits,
        deleted: deletedIds,
        timers,
        deletedTimers,
      };
      await makeClient(config).send(
        new PutObjectCommand({
          Bucket: config.bucket,
          Key: config.objectKey,
          Body: JSON.stringify(body),
          ContentType: "application/json",
        }),
      );
      recordSuccess(hash);
      return true;
    } catch (e) {
      recordError(errorMessage(e));
      return false;
    } finally {
      inFlight = null;
    }
  })();

  return inFlight;
}

/** Runs a backup and sends configured backup notifications for the resulting outcome. */
export async function runBackupAndNotify(opts: { onlyIfChanged?: boolean } = {}): Promise<boolean> {
  const { habits, deletedIds } = useHabitStore.getState();
  const { timers, deletedIds: deletedTimers } = useTimerStore.getState();
  const beforeHash = hashBackupData(habits, deletedIds, timers, deletedTimers);
  const lastHash = useBackupStore.getState().lastBackedUpHash;
  const changed = beforeHash !== lastHash;

  const ok = await runBackup(opts);
  await notifyBackup(useBackupStore.getState().notifications, {
    ok,
    changed,
    habits: useHabitStore.getState().habits,
    error: useBackupStore.getState().lastError ?? undefined,
  });
  return ok;
}

/** True when auto-backup is on, the interval has elapsed, and there are unsaved changes. */
export function isBackupDue(): boolean {
  const { config, intervalMinutes, lastBackupAt, lastBackedUpHash } = useBackupStore.getState();
  if (!config || intervalMinutes <= 0) return false;
  const { habits, deletedIds } = useHabitStore.getState();
  const { timers, deletedIds: deletedTimers } = useTimerStore.getState();
  if (hashBackupData(habits, deletedIds, timers, deletedTimers) === lastBackedUpHash) return false;
  if (!lastBackupAt) return true;
  return Date.now() - new Date(lastBackupAt).getTime() >= intervalMinutes * 60_000;
}
