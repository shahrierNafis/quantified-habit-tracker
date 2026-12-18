import { describe, expect, it } from "vitest";
import { buildNotificationMessage, shouldNotify } from "./notifier";

describe("backup notifications", () => {
  it("uses the backup outcome mode", () => {
    expect(shouldNotify("always", { ok: true, changed: false, habits: [] })).toBe(true);
    expect(shouldNotify("onChange", { ok: true, changed: true, habits: [] })).toBe(true);
    expect(shouldNotify("onChange", { ok: true, changed: false, habits: [] })).toBe(false);
    expect(shouldNotify("onError", { ok: false, changed: true, habits: [], error: "offline" })).toBe(true);
  });

  it("includes success summary and failures", () => {
    expect(buildNotificationMessage({ ok: true, changed: true, habits: [] })).toContain("Backup complete");
    expect(buildNotificationMessage({ ok: false, changed: false, habits: [], error: "offline" })).toContain("offline");
  });
});
