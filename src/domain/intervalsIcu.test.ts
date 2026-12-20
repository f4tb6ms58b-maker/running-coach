import { describe, expect, it } from "vitest";
import { intervalsEvent, toBase64 } from "./intervalsIcu";

describe("toBase64", () => {
  it("matches the standard encoding, with padding", () => {
    const enc = (s: string) => toBase64(new TextEncoder().encode(s));
    expect(enc("Man")).toBe("TWFu");
    expect(enc("Ma")).toBe("TWE=");
    expect(enc("M")).toBe("TQ==");
    expect(toBase64(new Uint8Array([0, 255, 128, 7]))).toBe(Buffer.from([0, 255, 128, 7]).toString("base64"));
  });
});

describe("intervalsEvent", () => {
  it("builds an upsertable workout event", () => {
    const e = intervalsEvent({ id: "w1-r2", date: "2026-12-22", type: "quality", session: "tempo", distanceKm: 8, time: "06:30" }, "Tempo 8km", new Uint8Array([1, 2, 3]));
    expect(e).toMatchObject({ category: "WORKOUT", type: "Run", start_date_local: "2026-12-22T06:30:00", external_id: "tsaad-w1-r2", file_contents_base64: "AQID" });
  });
});
