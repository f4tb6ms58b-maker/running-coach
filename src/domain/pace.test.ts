import { describe, expect, it } from "vitest";
import { formatDuration, formatPace, formatPaceRange, maskDuration, paceSecPerKm, parseDuration } from "./pace";

describe("pace", () => {
  it("computes seconds per km", () => {
    expect(paceSecPerKm(5, 1500)).toBe(300);
    expect(paceSecPerKm(0, 1500)).toBe(0);
  });

  it("formats pace", () => {
    expect(formatPace(330)).toBe("5:30");
    expect(formatPace(299.6)).toBe("5:00");
    expect(formatPace(0)).toBe("–");
  });

  it("formats durations", () => {
    expect(formatDuration(1530)).toBe("25:30");
    expect(formatDuration(3930)).toBe("1:05:30");
    expect(formatDuration(5)).toBe("0:05");
  });

  it("parses durations", () => {
    expect(parseDuration("25:30")).toBe(1530);
    expect(parseDuration("1:05:30")).toBe(3930);
    expect(parseDuration("25")).toBe(1500);
    expect(parseDuration("25:75")).toBeNull();
    expect(parseDuration("abc")).toBeNull();
    expect(parseDuration("")).toBeNull();
    expect(parseDuration("0:00")).toBeNull();
  });

  it("adds colons to digits typed on a number pad", () => {
    const type = (keys: string) => [...keys].reduce((t, k) => maskDuration(t + k), "");
    expect(type("3215")).toBe("32:15");
    expect(type("15210")).toBe("1:52:10");
    expect(type("32:15")).toBe("32:15");
    expect(type("1:52:10")).toBe("1:52:10");
    expect(type("1:5:30")).toBe("1:5:30");
    expect(type("25")).toBe("25"); // minutes
    expect(maskDuration("32:1")).toBe("32:1"); // deleting a digit
    expect(maskDuration("abc")).toBe("abc");
  });

  it("formats a pace range fast-to-slow", () => {
    expect(formatPaceRange({ fastSecPerKm: 370, slowSecPerKm: 400 })).toBe("6:10–6:40");
  });
});
