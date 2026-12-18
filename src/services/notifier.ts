import { HabitType } from "../storages/zustandStore";
import { NotificationConfig, NotifyMode } from "../storages/backupStore";

export type BackupOutcome = {
  ok: boolean;
  changed: boolean;
  habits: HabitType[];
  error?: string;
};

const TELEGRAM_LIMIT = 4096;
const DISCORD_LIMIT = 2000;

type Channel = "telegram" | "discord";

// In-memory fallback in case localStorage is unavailable
const memoryLast: Partial<Record<Channel, string>> = {};

function lastKey(channel: Channel) {
  return `backup:lastNotification:${channel}`;
}

function getLastNotification(channel: Channel): string | null {
  try {
    return localStorage.getItem(lastKey(channel)) ?? memoryLast[channel] ?? null;
  } catch {
    return memoryLast[channel] ?? null;
  }
}

function setLastNotification(channel: Channel, text: string) {
  memoryLast[channel] = text;
  try {
    localStorage.setItem(lastKey(channel), text);
  } catch {
    // ignore persistence failures
  }
}

function truncate(text: string, limit: number) {
  return text.length > limit ? `${text.slice(0, limit - 1)}…` : text;
}

export function buildNotificationMessage(outcome: BackupOutcome): string {
  if (!outcome.ok) {
    return `❌ Backup failed\n${outcome.error ?? "Unknown error"}\n`;
  }

  const doneToday = outcome.habits.filter(
    (habit) => habit.today === new Date().toLocaleDateString() && habit.todaysNumber > 0,
  );
  return doneToday.map((habit) => `${habit.name}: ${habit.todaysNumber}/${habit.total}`).join("\n");
}

export async function sendTelegram(botToken: string, chatId: string, text: string): Promise<boolean> {
  const res = await fetch(`https://api.telegram.org/bot${botToken}/sendMessage`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      chat_id: chatId,
      text: truncate(text, TELEGRAM_LIMIT),
      disable_web_page_preview: true,
    }),
  });
  return res.ok;
}

export async function sendDiscord(webhookUrl: string, text: string): Promise<boolean> {
  const res = await fetch(webhookUrl, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ content: truncate(text, DISCORD_LIMIT) }),
  });
  return res.ok;
}

export function shouldNotify(mode: NotifyMode, outcome: BackupOutcome): boolean {
  if (mode === "always") return true;
  if (mode === "onChange") return outcome.ok && outcome.changed;
  if (mode === "onError") return !outcome.ok;
  return false;
}

export async function notifyBackup(cfg: NotificationConfig, outcome: BackupOutcome, force = false): Promise<boolean> {
  const text = buildNotificationMessage(outcome);
  const tasks: Promise<boolean>[] = [];

  const shouldSendTelegram =
    cfg.telegram.enabled &&
    !!cfg.telegram.botToken &&
    !!cfg.telegram.chatId &&
    (force || shouldNotify(cfg.telegram.mode, outcome));

  const shouldSendDiscord =
    cfg.discord.enabled && !!cfg.discord.webhookUrl && (force || shouldNotify(cfg.discord.mode, outcome));

  if (shouldSendTelegram && (force || getLastNotification("telegram") !== text)) {
    tasks.push(
      sendTelegram(cfg.telegram.botToken, cfg.telegram.chatId, text).then((ok) => {
        if (ok) setLastNotification("telegram", text);
        return ok;
      }),
    );
  }

  if (shouldSendDiscord && (force || getLastNotification("discord") !== text)) {
    tasks.push(
      sendDiscord(cfg.discord.webhookUrl, text).then((ok) => {
        if (ok) setLastNotification("discord", text);
        return ok;
      }),
    );
  }

  const results = await Promise.allSettled(tasks);
  return results.some((result) => result.status === "fulfilled" && result.value);
}
