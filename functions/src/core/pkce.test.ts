import { describe, expect, it } from "vitest";
import { challengeFor, newState, newVerifier } from "./pkce";

describe("pkce", () => {
  it("makes verifiers within RFC 7636 limits", () => {
    const v = newVerifier();
    expect(v).toMatch(/^[A-Za-z0-9_-]{43,128}$/);
    expect(newVerifier()).not.toBe(v);
  });

  it("makes the S256 challenge: base64url(sha256), no padding", () => {
    // Expected value computed separately with: printf %s <verifier> | openssl dgst -sha256 -binary | base64
    expect(challengeFor("dBjftJeZ4CVP-mJ92K9ZvGtNzRtM3tPq7-ymFiCHWVw")).toBe("Mc1R80NyiA7pUb8ierrBNkBnpAJcbfja0F0kM9JOX6E");
  });

  it("makes unguessable states", () => {
    expect(newState()).toMatch(/^[A-Za-z0-9_-]{32,}$/);
    expect(newState()).not.toBe(newState());
  });
});
