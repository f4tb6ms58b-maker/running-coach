import type { GarminWorkout } from "../../../src/domain/garminWorkout";

/**
 * Garmin's endpoints. The OAuth and user endpoints are from Garmin's "OAuth2.0 PKCE
 * Specification" (developer portal). The Training API paths are TO VERIFY against the Training
 * API spec in the portal once access is granted: they are kept here, in one place, for that.
 */
export const GARMIN_URLS = {
  authorize: "https://connect.garmin.com/oauth2Confirm",
  token: "https://diauth.garmin.com/di-oauth2-service/oauth/token",
  userId: "https://apis.garmin.com/wellness-api/rest/user/id",
  permissions: "https://apis.garmin.com/wellness-api/rest/user/permissions",
  registration: "https://apis.garmin.com/wellness-api/rest/user/registration",
  // TO VERIFY (Training API spec):
  workout: "https://apis.garmin.com/training-api/workout",
  schedule: "https://apis.garmin.com/training-api/schedule",
} as const;

/** Refresh this long before the access token runs out (Garmin recommends at least 600 s). */
export const REFRESH_MARGIN_MS = 10 * 60 * 1000;

export interface Tokens {
  accessToken: string;
  refreshToken: string;
  /** ms since epoch. */
  accessExpiresAt: number;
  refreshExpiresAt: number;
}

export class GarminHttpError extends Error {
  constructor(
    readonly status: number,
    readonly detail: string,
  ) {
    super(`Garmin answered ${status}`);
  }
  /** The user's grant is gone (revoked in Garmin Connect, or the refresh token expired). */
  get unauthorized() {
    return this.status === 400 || this.status === 401;
  }
}

export interface ClientConfig {
  clientId: string;
  clientSecret: string;
  redirectUri: string;
  /** Injected for tests; defaults to the global fetch. */
  fetch?: typeof fetch;
  /** Injected for tests; waits between retries. */
  sleep?: (ms: number) => Promise<void>;
  now?: () => number;
}

const RETRIES = 3;

export function garminClient(cfg: ClientConfig) {
  const doFetch = cfg.fetch ?? fetch;
  const sleep = cfg.sleep ?? ((ms: number) => new Promise((r) => setTimeout(r, ms)));
  const now = cfg.now ?? Date.now;

  /** One request, retried on rate limits and server errors with growing waits. */
  async function call(url: string, init: RequestInit): Promise<Response> {
    for (let attempt = 0; ; attempt++) {
      const res = await doFetch(url, init);
      if (res.ok) return res;
      const retryable = res.status === 429 || res.status >= 500;
      if (!retryable || attempt >= RETRIES - 1) {
        // Keep a short, token-free snippet for the log.
        const text = (await res.text().catch(() => "")).slice(0, 200);
        throw new GarminHttpError(res.status, text);
      }
      const after = Number(res.headers.get("retry-after"));
      await sleep(Number.isFinite(after) && after > 0 ? after * 1000 : 500 * 2 ** attempt);
    }
  }

  async function tokenRequest(form: Record<string, string>): Promise<Tokens> {
    const res = await call(GARMIN_URLS.token, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ ...form, client_id: cfg.clientId, client_secret: cfg.clientSecret }),
    });
    const j = (await res.json()) as { access_token?: string; refresh_token?: string; expires_in?: number; refresh_token_expires_in?: number };
    if (!j.access_token || !j.refresh_token || !j.expires_in) throw new GarminHttpError(502, "token response without tokens");
    const t = now();
    return {
      accessToken: j.access_token,
      refreshToken: j.refresh_token,
      accessExpiresAt: t + j.expires_in * 1000,
      refreshExpiresAt: t + (j.refresh_token_expires_in ?? 90 * 86400) * 1000,
    };
  }

  const bearer = (token: string, extra: Record<string, string> = {}) => ({ Authorization: `Bearer ${token}`, ...extra });

  return {
    authorizeUrl(state: string, challenge: string): string {
      const q = new URLSearchParams({
        response_type: "code",
        client_id: cfg.clientId,
        code_challenge: challenge,
        code_challenge_method: "S256",
        redirect_uri: cfg.redirectUri,
        state,
      });
      return `${GARMIN_URLS.authorize}?${q}`;
    },
    exchangeCode: (code: string, verifier: string) =>
      tokenRequest({ grant_type: "authorization_code", code, code_verifier: verifier, redirect_uri: cfg.redirectUri }),
    /** Garmin returns a new refresh token every time: the old one must be replaced. */
    refresh: (refreshToken: string) => tokenRequest({ grant_type: "refresh_token", refresh_token: refreshToken }),
    async userId(accessToken: string): Promise<string> {
      const j = (await (await call(GARMIN_URLS.userId, { headers: bearer(accessToken) })).json()) as { userId?: string };
      if (!j.userId) throw new GarminHttpError(502, "user id missing");
      return j.userId;
    },
    async permissions(accessToken: string): Promise<string[]> {
      const j = (await (await call(GARMIN_URLS.permissions, { headers: bearer(accessToken) })).json()) as unknown;
      return Array.isArray(j) ? j.filter((p): p is string => typeof p === "string") : [];
    },
    /** Must be called when the user disconnects from inside the app (Garmin's terms). */
    async deleteRegistration(accessToken: string): Promise<void> {
      await call(GARMIN_URLS.registration, { method: "DELETE", headers: bearer(accessToken) });
    },
    /** Creates the workout, or replaces the one with this id. Returns Garmin's workout id. TO VERIFY. */
    async putWorkout(accessToken: string, workout: GarminWorkout, workoutId?: string): Promise<string> {
      const res = await call(workoutId ? `${GARMIN_URLS.workout}/${encodeURIComponent(workoutId)}` : GARMIN_URLS.workout, {
        method: workoutId ? "PUT" : "POST",
        headers: bearer(accessToken, { "Content-Type": "application/json" }),
        body: JSON.stringify(workout),
      });
      if (workoutId) return workoutId;
      const j = (await res.json()) as { workoutId?: number | string };
      if (j.workoutId === undefined) throw new GarminHttpError(502, "workout id missing");
      return String(j.workoutId);
    },
    /** Puts a workout on a day of the user's Garmin calendar. Returns the schedule id. TO VERIFY. */
    async schedule(accessToken: string, workoutId: string, date: string): Promise<string> {
      const res = await call(GARMIN_URLS.schedule, {
        method: "POST",
        headers: bearer(accessToken, { "Content-Type": "application/json" }),
        body: JSON.stringify({ workoutId: Number(workoutId) || workoutId, date }),
      });
      const j = (await res.json().catch(() => ({}))) as { scheduleId?: number | string };
      return j.scheduleId === undefined ? "" : String(j.scheduleId);
    },
    /** Removes a workout from the user's Garmin library. TO VERIFY. */
    async deleteWorkout(accessToken: string, workoutId: string): Promise<void> {
      await call(`${GARMIN_URLS.workout}/${encodeURIComponent(workoutId)}`, { method: "DELETE", headers: bearer(accessToken) });
    },
    /** Takes a scheduled workout off its day (before moving it to another). TO VERIFY. */
    async unschedule(accessToken: string, scheduleId: string): Promise<void> {
      await call(`${GARMIN_URLS.schedule}/${encodeURIComponent(scheduleId)}`, { method: "DELETE", headers: bearer(accessToken) });
    },
  };
}

export type GarminClient = ReturnType<typeof garminClient>;
