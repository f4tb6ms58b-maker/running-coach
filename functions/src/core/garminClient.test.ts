import { describe, expect, it } from "vitest";
import { GARMIN_URLS, GarminHttpError, garminClient } from "./garminClient";

type Call = { url: string; init?: RequestInit };

/** A fetch that answers from a queue and records what it was asked. */
function fakeFetch(answers: Response[]) {
  const calls: Call[] = [];
  const f = (async (url: string, init?: RequestInit) => {
    calls.push({ url, init });
    const next = answers.shift();
    if (!next) throw new Error("unexpected request " + url);
    return next;
  }) as typeof fetch;
  return { f, calls };
}

const json = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json", ...headers } });

function client(answers: Response[]) {
  const { f, calls } = fakeFetch(answers);
  const waits: number[] = [];
  const c = garminClient({
    clientId: "cid",
    clientSecret: "csecret",
    redirectUri: "https://example.test/cb",
    fetch: f,
    sleep: async (ms) => void waits.push(ms),
    now: () => 1_000_000,
  });
  return { c, calls, waits };
}

describe("garminClient", () => {
  it("builds the PKCE consent URL", () => {
    const url = new URL(client([]).c.authorizeUrl("st", "ch"));
    expect(url.origin + url.pathname).toBe(GARMIN_URLS.authorize);
    expect(Object.fromEntries(url.searchParams)).toEqual({
      response_type: "code",
      client_id: "cid",
      code_challenge: "ch",
      code_challenge_method: "S256",
      redirect_uri: "https://example.test/cb",
      state: "st",
    });
  });

  it("exchanges a code for tokens with the verifier", async () => {
    const { c, calls } = client([json({ access_token: "a", refresh_token: "r", expires_in: 86400, refresh_token_expires_in: 7776000 })]);
    const t = await c.exchangeCode("code1", "ver1");
    expect(t).toEqual({ accessToken: "a", refreshToken: "r", accessExpiresAt: 1_000_000 + 86400_000, refreshExpiresAt: 1_000_000 + 7776000_000 });
    const form = new URLSearchParams(String(calls[0].init?.body));
    expect(calls[0].url).toBe(GARMIN_URLS.token);
    expect(form.get("grant_type")).toBe("authorization_code");
    expect(form.get("code_verifier")).toBe("ver1");
    expect(form.get("client_secret")).toBe("csecret");
  });

  it("retries rate limits and server errors, honouring Retry-After", async () => {
    const { c, calls, waits } = client([new Response("", { status: 429, headers: { "Retry-After": "2" } }), new Response("", { status: 503 }), json({ userId: "u1" })]);
    expect(await c.userId("tok")).toBe("u1");
    expect(calls).toHaveLength(3);
    expect(waits).toEqual([2000, 1000]);
    expect(new Headers(calls[0].init?.headers).get("Authorization")).toBe("Bearer tok");
  });

  it("gives up after three tries", async () => {
    const { c, calls } = client([new Response("", { status: 500 }), new Response("", { status: 500 }), new Response("busy", { status: 500 })]);
    await expect(c.userId("tok")).rejects.toMatchObject({ status: 500, detail: "busy" });
    expect(calls).toHaveLength(3);
  });

  it("does not retry a revoked grant, and marks it unauthorized", async () => {
    const { c, calls } = client([new Response("invalid_grant", { status: 400 })]);
    const err = await c.refresh("old").catch((e: unknown) => e);
    expect(err).toBeInstanceOf(GarminHttpError);
    expect((err as GarminHttpError).unauthorized).toBe(true);
    expect(calls).toHaveLength(1);
  });

  it("rejects a token answer without tokens", async () => {
    const { c } = client([json({ error: "x" })]);
    await expect(c.refresh("r")).rejects.toMatchObject({ status: 502 });
  });

  it("deletes the registration on disconnect", async () => {
    const { c, calls } = client([new Response(null, { status: 204 })]);
    await c.deleteRegistration("tok");
    expect(calls[0]).toMatchObject({ url: GARMIN_URLS.registration, init: { method: "DELETE" } });
  });

  it("keeps only string permissions", async () => {
    const { c } = client([json(["ACTIVITY_EXPORT", 3, "WORKOUT_IMPORT"])]);
    expect(await c.permissions("tok")).toEqual(["ACTIVITY_EXPORT", "WORKOUT_IMPORT"]);
  });
});
