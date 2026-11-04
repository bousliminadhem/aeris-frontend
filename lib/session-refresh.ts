import { createHash } from "node:crypto";
import { apiBase } from "@/lib/auth-server";

export type TokenPair = { accessToken: string; refreshToken: string; expiresIn: number; user: { role: string } };

// The API treats a reused refresh token as theft and ends every session. Several
// browser requests can carry the same expired cookie at once, so concurrent
// refreshes for one token share a single rotation, and the result is kept
// briefly for requests that were already in flight with the old cookie.
const GRACE_MS = 30_000;
const rotations = new Map<string, { result: Promise<TokenPair | null>; until: number }>();

function key(token: string) { return createHash("sha256").update(token).digest("hex"); }

export function rotateOnce(refreshToken: string): Promise<TokenPair | null> {
  const now = Date.now();
  for (const [k, entry] of rotations) if (entry.until < now) rotations.delete(k);
  const id = key(refreshToken);
  const cached = rotations.get(id);
  if (cached) return cached.result;
  const result = fetch(`${apiBase}/api/v1/auth/refresh`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ refreshToken }),
    cache: "no-store",
  }).then(async response => (response.ok ? ((await response.json()) as TokenPair) : null)).catch(() => null);
  rotations.set(id, { result, until: now + GRACE_MS });
  return result;
}
