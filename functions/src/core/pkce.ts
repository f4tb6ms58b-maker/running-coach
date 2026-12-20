import { createHash, randomBytes } from "node:crypto";

/**
 * OAuth 2.0 PKCE pieces, as Garmin's spec asks: a verifier of 43–128 characters from
 * A–Z a–z 0–9 - . _ ~, and the challenge base64url(sha256(verifier)) with method S256.
 */
export const newVerifier = (): string => randomBytes(48).toString("base64url"); // 64 characters
export const challengeFor = (verifier: string): string => createHash("sha256").update(verifier).digest("base64url");
/** Ties Garmin's redirect back to the handshake we started (CSRF). Single use. */
export const newState = (): string => randomBytes(32).toString("base64url");

/** How long a started handshake may wait for the user at Garmin's consent screen. */
export const STATE_TTL_MS = 10 * 60 * 1000;
