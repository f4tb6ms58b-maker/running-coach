import { describe, expect, it } from "vitest";
import { checkPassword, displayNameProblem, loginEmail, normalizeUsername, passwordProblem, usernameProblem } from "./accountRules";

describe("usernames", () => {
  it("accepts simple English names and ignores case and spaces", () => {
    expect(usernameProblem("Dana")).toBeNull();
    expect(usernameProblem(" coach.avi_1 ")).toBeNull();
    expect(normalizeUsername(" Dana ")).toBe("dana");
  });

  it("rejects short, long, Hebrew and odd characters", () => {
    expect(usernameProblem("ab")).toMatch(/לפחות/);
    expect(usernameProblem("a".repeat(21))).toMatch(/עד/);
    expect(usernameProblem("דנה")).toMatch(/אנגלית/);
    expect(usernameProblem("dana smith")).toMatch(/אנגלית/);
    expect(usernameProblem(".dana")).toMatch(/אנגלית/);
  });

  it("builds a login address from the username", () => {
    expect(loginEmail(" Dana ")).toBe("dana@users.tsaad-running.app");
  });
});

describe("passwords: simple rules", () => {
  it("needs 6+ characters, a letter and a digit", () => {
    expect(passwordProblem("run123")).toBeNull();
    expect(passwordProblem("ריצה12")).toBeNull();
    expect(passwordProblem("ab1")).toMatch(/6/);
    expect(passwordProblem("123456")).toMatch(/אות/);
    expect(passwordProblem("abcdef")).toMatch(/ספרה/);
    expect(passwordProblem("a1".repeat(40))).toMatch(/עד/);
  });

  it("reports each rule separately for live hints", () => {
    expect(checkPassword("abc")).toEqual({ length: false, letter: true, digit: false });
    expect(checkPassword("abc123")).toEqual({ length: true, letter: true, digit: true });
  });
});

describe("display names", () => {
  it("needs something, up to 40 characters", () => {
    expect(displayNameProblem("דנה כהן")).toBeNull();
    expect(displayNameProblem("  ")).toMatch(/צריך/);
    expect(displayNameProblem("x".repeat(41))).toMatch(/40/);
  });
});
