import { randomBytes } from "node:crypto";
import { describe, expect, it } from "vitest";
import { sealer } from "./crypto";

const key = randomBytes(32).toString("base64");

describe("sealer", () => {
  it("round-trips and never stores the plain text", () => {
    const s = sealer(key);
    const sealed = s.seal("access-token-123");
    expect(sealed).not.toContain("access-token-123");
    expect(sealed.startsWith("v1.")).toBe(true);
    expect(s.open(sealed)).toBe("access-token-123");
  });

  it("gives a different result each time (fresh IV)", () => {
    const s = sealer(key);
    expect(s.seal("x")).not.toBe(s.seal("x"));
  });

  it("refuses a tampered value or another key", () => {
    const s = sealer(key);
    const [v, iv, tag, body] = s.seal("secret").split(".");
    const flipped = body[0] === "A" ? "B" + body.slice(1) : "A" + body.slice(1);
    expect(() => s.open([v, iv, tag, flipped].join("."))).toThrow();
    expect(() => sealer(randomBytes(32).toString("base64")).open(s.seal("secret"))).toThrow();
    expect(() => s.open("plain")).toThrow();
  });

  it("refuses a key of the wrong size", () => {
    expect(() => sealer(randomBytes(16).toString("base64"))).toThrow(/32 bytes/);
  });
});
