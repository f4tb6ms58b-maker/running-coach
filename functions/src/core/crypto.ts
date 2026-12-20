import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

/**
 * Seals tokens before they are stored (AES-256-GCM), so a copy of the database alone does not
 * give access to anyone's Garmin account. The key lives in Secret Manager (GARMIN_TOKEN_KEY,
 * 32 random bytes in base64); a sealed value is "v1.<iv>.<tag>.<ciphertext>", base64url.
 */
export interface Sealer {
  seal(plain: string): string;
  open(sealed: string): string;
}

const b64url = (b: Buffer) => b.toString("base64url");

export function sealer(keyBase64: string): Sealer {
  const key = Buffer.from(keyBase64, "base64");
  if (key.length !== 32) throw new Error("GARMIN_TOKEN_KEY must be 32 bytes, base64-encoded");
  return {
    seal(plain) {
      const iv = randomBytes(12);
      const cipher = createCipheriv("aes-256-gcm", key, iv);
      const body = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
      return ["v1", b64url(iv), b64url(cipher.getAuthTag()), b64url(body)].join(".");
    },
    open(sealed) {
      const [version, iv, tag, body] = sealed.split(".");
      if (version !== "v1" || !iv || !tag || body === undefined) throw new Error("Not a sealed value");
      const decipher = createDecipheriv("aes-256-gcm", key, Buffer.from(iv, "base64url"));
      decipher.setAuthTag(Buffer.from(tag, "base64url"));
      return Buffer.concat([decipher.update(Buffer.from(body, "base64url")), decipher.final()]).toString("utf8");
    },
  };
}
