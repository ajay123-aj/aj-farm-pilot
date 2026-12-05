import "server-only";
import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
import { env } from "./env";

/**
 * Encrypts values the dashboard must read back later (board MQTT passwords), with ENCRYPTION_KEY.
 * Format: "v1.<iv>.<tag>.<ciphertext>" (base64url), AES-256-GCM.
 * Changing ENCRYPTION_KEY makes saved board passwords unreadable: enter them again on the Boards page.
 */
const key = () => createHash("sha256").update(env.encryptionKey).digest();

export function seal(plain: string): string {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", key(), iv);
  const data = Buffer.concat([c.update(plain, "utf8"), c.final()]);
  return ["v1", iv, c.getAuthTag(), data].map((p) => (typeof p === "string" ? p : p.toString("base64url"))).join(".");
}

/** Throws if the value was not sealed with the current ENCRYPTION_KEY. */
export function open(sealed: string): string {
  const [v, iv, tag, data] = sealed.split(".");
  if (v !== "v1" || !iv || !tag || data === undefined) throw new Error("Unknown encrypted value format");
  const d = createDecipheriv("aes-256-gcm", key(), Buffer.from(iv, "base64url"));
  d.setAuthTag(Buffer.from(tag, "base64url"));
  return Buffer.concat([d.update(Buffer.from(data, "base64url")), d.final()]).toString("utf8");
}
