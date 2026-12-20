import type { Sealer } from "./crypto";
import { GarminHttpError, type GarminClient, REFRESH_MARGIN_MS } from "./garminClient";
import { STATE_TTL_MS, challengeFor, newState, newVerifier } from "./pkce";

/** A connection as stored server-side: tokens sealed, never sent to the browser. */
export interface StoredConnection {
  garminUserId: string;
  accessToken: string;
  refreshToken: string;
  accessExpiresAt: number;
  refreshExpiresAt: number;
  permissions: string[];
  connectedAt: number;
}

/** What the trainee and their coach see (trainees/{uid}/garmin/connection). */
export interface StatusDoc {
  status: "connected" | "disconnected" | "token_expired" | "error";
  lastSyncAt?: number;
  message?: string;
  /** What the trainee allowed at Garmin (e.g. WORKOUT_IMPORT, ACTIVITY_EXPORT). */
  permissions?: string[];
}

export interface PendingHandshake {
  uid: string;
  verifier: string;
  expiresAt: number;
}

/** Storage the server logic needs; Firestore in production, memory in tests. */
export interface Repo {
  role(uid: string): Promise<"athlete" | "coach" | null>;
  coachOf(traineeUid: string): Promise<string | null>;
  saveHandshake(state: string, h: PendingHandshake): Promise<void>;
  /** Reads and deletes in one step: a state works once. */
  takeHandshake(state: string): Promise<PendingHandshake | null>;
  getConnection(uid: string): Promise<StoredConnection | null>;
  /** Saves the connection and points the Garmin user at this trainee. */
  saveConnection(uid: string, c: StoredConnection): Promise<void>;
  /** Swaps tokens only if nobody refreshed in between (Garmin rotates refresh tokens). */
  replaceTokens(uid: string, expectedRefreshToken: string, next: Pick<StoredConnection, "accessToken" | "refreshToken" | "accessExpiresAt" | "refreshExpiresAt">): Promise<boolean>;
  /** Removes the tokens and the Garmin-user index. */
  deleteConnection(uid: string): Promise<void>;
  traineeForGarminUser(garminUserId: string): Promise<string | null>;
  setStatus(uid: string, s: StatusDoc): Promise<void>;
}

export interface Deps {
  repo: Repo;
  garmin: GarminClient;
  sealer: Sealer;
  now: () => number;
}

/** Why a connect attempt came back without a connection; the app shows a sentence for each. */
export type ConnectOutcome = "connected" | "denied" | "expired" | "taken" | "failed";

export class NotAllowed extends Error {}

/** A trainee starts connecting: we keep the PKCE verifier and send them to Garmin. */
export async function startConnect(d: Deps, uid: string): Promise<string> {
  if ((await d.repo.role(uid)) !== "athlete") throw new NotAllowed("Only a trainee connects their own Garmin account");
  const state = newState();
  const verifier = newVerifier();
  await d.repo.saveHandshake(state, { uid, verifier, expiresAt: d.now() + STATE_TTL_MS });
  return d.garmin.authorizeUrl(state, challengeFor(verifier));
}

/** Garmin sends the user back here, with a code (consent given) or an error (declined). */
export async function finishConnect(d: Deps, q: { code?: string; state?: string; error?: string }): Promise<ConnectOutcome> {
  if (!q.state) return "failed";
  const h = await d.repo.takeHandshake(q.state);
  if (!h) return "expired"; // unknown, or already used
  if (q.error || !q.code) return "denied";
  if (h.expiresAt < d.now()) return "expired";
  try {
    const t = await d.garmin.exchangeCode(q.code, h.verifier);
    const garminUserId = await d.garmin.userId(t.accessToken);
    const owner = await d.repo.traineeForGarminUser(garminUserId);
    if (owner && owner !== h.uid) {
      // That Garmin account already feeds another trainee: hand the grant back.
      await d.garmin.deleteRegistration(t.accessToken).catch(() => {});
      return "taken";
    }
    const permissions = await d.garmin.permissions(t.accessToken).catch(() => []);
    await d.repo.saveConnection(h.uid, {
      garminUserId,
      accessToken: d.sealer.seal(t.accessToken),
      refreshToken: d.sealer.seal(t.refreshToken),
      accessExpiresAt: t.accessExpiresAt,
      refreshExpiresAt: t.refreshExpiresAt,
      permissions,
      connectedAt: d.now(),
    });
    await d.repo.setStatus(h.uid, { status: "connected", permissions });
    return "connected";
  } catch (e) {
    console.error("garmin connect failed", e instanceof GarminHttpError ? `${e.status} ${e.detail}` : e);
    return "failed";
  }
}

/**
 * A valid access token for this trainee, refreshed when it is about to run out. If Garmin no
 * longer accepts the refresh token, the status turns to token_expired (the trainee reconnects).
 */
export async function accessTokenFor(d: Deps, uid: string): Promise<string> {
  for (let attempt = 0; attempt < 2; attempt++) {
    const c = await d.repo.getConnection(uid);
    if (!c) throw new NotAllowed("Garmin is not connected");
    if (c.accessExpiresAt - REFRESH_MARGIN_MS > d.now()) return d.sealer.open(c.accessToken);
    let next;
    try {
      next = await d.garmin.refresh(d.sealer.open(c.refreshToken));
    } catch (e) {
      if (e instanceof GarminHttpError && e.unauthorized) {
        await d.repo.setStatus(uid, { status: "token_expired", message: "Garmin asked to sign in again" });
      }
      throw e;
    }
    const swapped = await d.repo.replaceTokens(uid, c.refreshToken, {
      accessToken: d.sealer.seal(next.accessToken),
      refreshToken: d.sealer.seal(next.refreshToken),
      accessExpiresAt: next.accessExpiresAt,
      refreshExpiresAt: next.refreshExpiresAt,
    });
    if (swapped) return next.accessToken;
    // Another request refreshed first; its tokens are the current ones. Read again.
  }
  throw new Error("Could not refresh the Garmin token");
}

/**
 * Disconnect from inside the app: tell Garmin (its terms require it), then forget the tokens.
 * Imported runs stay. Works even when Garmin cannot be reached or the grant is already gone.
 */
export async function disconnect(d: Deps, uid: string): Promise<void> {
  if (await d.repo.getConnection(uid)) {
    try {
      await d.garmin.deleteRegistration(await accessTokenFor(d, uid));
    } catch (e) {
      console.warn("garmin deregistration failed; removing locally anyway", e instanceof GarminHttpError ? e.status : e);
    }
    await d.repo.deleteConnection(uid);
  }
  await d.repo.setStatus(uid, { status: "disconnected" });
}

/** The trainee, or their coach, may act on the trainee's Garmin (e.g. send a workout). */
export async function mayActFor(d: Deps, caller: string, traineeUid: string): Promise<boolean> {
  return caller === traineeUid || (await d.repo.coachOf(traineeUid)) === caller;
}
