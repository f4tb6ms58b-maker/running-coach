import { describe, expect, it } from "vitest";
import { accessTokenFor, disconnect, finishConnect, mayActFor, NotAllowed, startConnect, type Deps, type PendingHandshake, type Repo, type StatusDoc, type StoredConnection } from "./connection";
import type { Sealer } from "./crypto";
import { GarminHttpError, type GarminClient, type Tokens } from "./garminClient";
import { challengeFor } from "./pkce";

/** The Repo contract kept in memory. */
function memoryRepo() {
  const users = new Map<string, "athlete" | "coach">([["t1", "athlete"], ["t2", "athlete"], ["c1", "coach"]]);
  const coaches = new Map([["t1", "c1"]]);
  const handshakes = new Map<string, PendingHandshake>();
  const conns = new Map<string, StoredConnection>();
  const index = new Map<string, string>();
  const status = new Map<string, StatusDoc>();
  const repo: Repo = {
    role: async (uid) => users.get(uid) ?? null,
    coachOf: async (uid) => coaches.get(uid) ?? null,
    saveHandshake: async (s, h) => void handshakes.set(s, h),
    takeHandshake: async (s) => {
      const h = handshakes.get(s) ?? null;
      handshakes.delete(s);
      return h;
    },
    getConnection: async (uid) => (conns.has(uid) ? { ...conns.get(uid)! } : null),
    saveConnection: async (uid, c) => {
      conns.set(uid, { ...c });
      index.set(c.garminUserId, uid);
    },
    replaceTokens: async (uid, expected, next) => {
      const c = conns.get(uid);
      if (!c || c.refreshToken !== expected) return false;
      conns.set(uid, { ...c, ...next });
      return true;
    },
    deleteConnection: async (uid) => {
      const c = conns.get(uid);
      if (c) index.delete(c.garminUserId);
      conns.delete(uid);
    },
    traineeForGarminUser: async (g) => index.get(g) ?? null,
    setStatus: async (uid, s) => void status.set(uid, s),
  };
  return { repo, handshakes, conns, index, status };
}

/** Marks sealed values visibly so tests can see nothing is stored in the clear. */
const fakeSealer: Sealer = {
  seal: (p) => `sealed(${p})`,
  open: (s) => {
    const m = /^sealed\((.*)\)$/.exec(s);
    if (!m) throw new Error("not sealed");
    return m[1];
  },
};

const DAY = 86_400_000;

function setup(garminOverrides: Partial<GarminClient> = {}) {
  const mem = memoryRepo();
  let clock = 10 * DAY;
  const log: string[] = [];
  let n = 0;
  const tokens = (): Tokens => {
    n++;
    return { accessToken: `a${n}`, refreshToken: `r${n}`, accessExpiresAt: clock + DAY, refreshExpiresAt: clock + 90 * DAY };
  };
  const garmin = {
    authorizeUrl: (state: string, challenge: string) => `https://garmin.test/?state=${state}&challenge=${challenge}`,
    exchangeCode: async () => tokens(),
    refresh: async () => {
      log.push("refresh");
      return tokens();
    },
    userId: async () => "g-1",
    permissions: async () => ["WORKOUT_IMPORT"],
    deleteRegistration: async (t: string) => void log.push(`deregister ${t}`),
    ...garminOverrides,
  } as GarminClient;
  const d: Deps = { repo: mem.repo, garmin, sealer: fakeSealer, now: () => clock };
  return { d, mem, log, tick: (ms: number) => (clock += ms) };
}

async function connect(s: ReturnType<typeof setup>, uid = "t1") {
  const url = new URL(await startConnect(s.d, uid));
  return finishConnect(s.d, { code: "c", state: url.searchParams.get("state")! });
}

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
    expect(s.mem.status.get("t1")).toEqual({ status: "connected" });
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
