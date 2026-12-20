import { describe, expect, it } from "vitest";
import { ago, connectionLine, exportError, missingPermissions, sendState } from "./labels";

describe("garmin labels", () => {
  it("tells sent, edited since, in flight and failed apart", () => {
    expect(sendState(undefined, "h1")).toBe("none");
    expect(sendState({ status: "synced", hash: "h1", at: 0 }, "h1")).toBe("synced");
    expect(sendState({ status: "synced", hash: "h0", at: 0 }, "h1")).toBe("outdated");
    expect(sendState({ status: "pending", hash: "h0", at: 0 }, "h1")).toBe("pending");
    expect(sendState({ status: "failed", hash: "h1", at: 0 }, "h1")).toBe("failed");
  });

  it("explains failures, with a fallback for unknown codes", () => {
    expect(exportError({ status: "failed", hash: "", at: 0, error: "reconnect" })).toMatch(/להתחבר שוב/);
    expect(exportError({ status: "failed", hash: "", at: 0, error: "weird" })).toMatch(/לא ענתה/);
  });

  it("warns about permissions left unticked", () => {
    expect(missingPermissions({ status: "connected", permissions: ["ACTIVITY_EXPORT"] })).toHaveLength(1);
    expect(missingPermissions({ status: "connected", permissions: ["ACTIVITY_EXPORT", "WORKOUT_IMPORT"] })).toEqual([]);
    expect(missingPermissions({ status: "connected" })).toEqual([]);
  });

  it("describes the connection and the last sync", () => {
    expect(connectionLine({ status: "disconnected", message: "disconnected_in_garmin" })).toMatch(/Garmin Connect/);
    expect(connectionLine({ status: "token_expired" })).toMatch(/להתחבר שוב/);
    const now = Date.UTC(2026, 11, 20, 12);
    expect(ago(now - 20_000, now)).toBe("עכשיו");
    expect(ago(now - 5 * 60_000, now)).toBe("לפני 5 דק'");
    expect(ago(now - 3600_000, now)).toBe("לפני שעה");
    expect(ago(now - 2 * 86400_000, now)).toBe("לפני 2 ימים");
  });
});
