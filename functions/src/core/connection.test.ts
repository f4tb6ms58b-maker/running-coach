import { describe, expect, it } from "vitest";
import { accessTokenFor, disconnect, finishConnect, mayActFor, NotAllowed, startConnect } from "./connection";
import { GarminHttpError } from "./garminClient";
import { challengeFor } from "./pkce";
import { connect, DAY, setup } from "./testing";

describe("startConnect", () => {
  it("keeps a verifier and sends its S256 challenge", async () => {
    const s = setup();
    const url = new URL(await startConnect(s.d, "t1"));
    const state = url.searchParams.get("state")!;
    const h = s.mem.handshakes.get(state)!;
    expect(h.uid).toBe("t1");
    expect(url.searchParams.get("challenge")).toBe(challengeFor(h.verifier));
  });

  it("is for trainees only", async () => {
    await expect(startConnect(setup().d, "c1")).rejects.toBeInstanceOf(NotAllowed);
  });
});

describe("finishConnect", () => {
  it("stores sealed tokens, the Garmin user and the status", async () => {
    const s = setup();
    expect(await connect(s)).toBe("connected");
    const c = s.mem.conns.get("t1")!;
    expect(c).toMatchObject({ garminUserId: "g-1", accessToken: "sealed(a1)", refreshToken: "sealed(r1)", permissions: ["WORKOUT_IMPORT"] });
    expect(s.mem.index.get("g-1")).toBe("t1");
    expect(s.mem.status.get("t1")).toEqual({ status: "connected", permissions: ["WORKOUT_IMPORT"] });
  });

  it("uses a state once (CSRF / replay)", async () => {
    const s = setup();
    const state = new URL(await startConnect(s.d, "t1")).searchParams.get("state")!;
    expect(await finishConnect(s.d, { code: "c", state })).toBe("connected");
    expect(await finishConnect(s.d, { code: "c", state })).toBe("expired");
    expect(await finishConnect(s.d, { code: "c", state: "made-up" })).toBe("expired");
    expect(await finishConnect(s.d, { code: "c" })).toBe("failed");
  });

  it("reports a declined consent, and an expired handshake", async () => {
    const s = setup();
    const st1 = new URL(await startConnect(s.d, "t1")).searchParams.get("state")!;
    expect(await finishConnect(s.d, { error: "access_denied", state: st1 })).toBe("denied");
    const st2 = new URL(await startConnect(s.d, "t1")).searchParams.get("state")!;
    s.tick(11 * 60_000);
    expect(await finishConnect(s.d, { code: "c", state: st2 })).toBe("expired");
    expect(s.mem.conns.size).toBe(0);
  });

  it("refuses a Garmin account that already feeds another trainee", async () => {
    const s = setup();
    await connect(s, "t1");
    expect(await connect(s, "t2")).toBe("taken");
    expect(s.mem.conns.has("t2")).toBe(false);
    expect(s.mem.index.get("g-1")).toBe("t1");
    expect(s.log).toContain("deregister a2");
  });

  it("reconnecting the same trainee keeps one mapping", async () => {
    const s = setup();
    await connect(s, "t1");
    expect(await connect(s, "t1")).toBe("connected");
    expect(s.mem.conns.get("t1")!.accessToken).toBe("sealed(a2)");
  });

  it("fails cleanly when Garmin errors", async () => {
    const s = setup({ exchangeCode: async () => Promise.reject(new GarminHttpError(500, "x")) });
    expect(await connect(s)).toBe("failed");
    expect(s.mem.status.has("t1")).toBe(false);
  });
});

describe("accessTokenFor", () => {
  it("uses the stored token while it is fresh", async () => {
    const s = setup();
    await connect(s);
    expect(await accessTokenFor(s.d, "t1")).toBe("a1");
    expect(s.log).not.toContain("refresh");
  });

  it("refreshes near expiry and stores the rotated refresh token", async () => {
    const s = setup();
    await connect(s);
    s.tick(DAY - 5 * 60_000); // inside the 10-minute margin
    expect(await accessTokenFor(s.d, "t1")).toBe("a2");
    expect(s.mem.conns.get("t1")).toMatchObject({ accessToken: "sealed(a2)", refreshToken: "sealed(r2)" });
  });

  it("reads again when another request refreshed first", async () => {
    const s = setup();
    await connect(s);
    s.tick(DAY);
    const realReplace = s.mem.repo.replaceTokens;
    let first = true;
    s.d.repo.replaceTokens = async (uid, expected, next) => {
      if (first) {
        first = false;
        // A parallel request wins the race with fresh tokens.
        await realReplace(uid, expected, { accessToken: "sealed(other)", refreshToken: "sealed(rOther)", accessExpiresAt: s.d.now() + DAY, refreshExpiresAt: s.d.now() + 90 * DAY });
        return false;
      }
      return realReplace(uid, expected, next);
    };
    expect(await accessTokenFor(s.d, "t1")).toBe("other");
  });

  it("marks the connection expired when Garmin refuses the refresh", async () => {
    const s = setup({ refresh: async () => Promise.reject(new GarminHttpError(400, "invalid_grant")) });
    await connect(s);
    s.tick(DAY);
    await expect(accessTokenFor(s.d, "t1")).rejects.toBeInstanceOf(GarminHttpError);
    expect(s.mem.status.get("t1")?.status).toBe("token_expired");
  });

  it("refuses when not connected", async () => {
    await expect(accessTokenFor(setup().d, "t1")).rejects.toBeInstanceOf(NotAllowed);
  });
});

describe("disconnect", () => {
  it("deregisters at Garmin and forgets the tokens", async () => {
    const s = setup();
    await connect(s);
    await disconnect(s.d, "t1");
    expect(s.log).toContain("deregister a1");
    expect(s.mem.conns.size).toBe(0);
    expect(s.mem.index.size).toBe(0);
    expect(s.mem.status.get("t1")).toEqual({ status: "disconnected" });
  });

  it("still forgets the tokens when Garmin cannot be reached", async () => {
    const s = setup({ deleteRegistration: async () => Promise.reject(new GarminHttpError(503, "down")) });
    await connect(s);
    await disconnect(s.d, "t1");
    expect(s.mem.conns.size).toBe(0);
  });

  it("is harmless when nothing is connected", async () => {
    const s = setup();
    await disconnect(s.d, "t1");
    expect(s.mem.status.get("t1")).toEqual({ status: "disconnected" });
  });
});

describe("mayActFor", () => {
  it("lets the trainee and their coach act, nobody else", async () => {
    const { d } = setup();
    expect(await mayActFor(d, "t1", "t1")).toBe(true);
    expect(await mayActFor(d, "c1", "t1")).toBe(true);
    expect(await mayActFor(d, "t2", "t1")).toBe(false);
    expect(await mayActFor(d, "c1", "t2")).toBe(false);
  });
});
