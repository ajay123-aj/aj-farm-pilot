import "server-only";

/**
 * Simple in-memory limiter (one server process): at most `max` hits per key in `windowMs`.
 * Returns true when this hit is allowed.
 */
const g = globalThis as unknown as { __ajfRate?: Map<string, number[]> };

export function allow(key: string, max: number, windowMs: number): boolean {
  const map: Map<string, number[]> = (g.__ajfRate ??= new Map<string, number[]>());
  const now = Date.now();
  const hits = (map.get(key) ?? []).filter((t) => t > now - windowMs);
  if (hits.length >= max) { map.set(key, hits); return false; }
  hits.push(now);
  map.set(key, hits);
  if (map.size > 5000) for (const [k, v] of map) if (!v.some((t) => t > now - windowMs)) map.delete(k);
  return true;
}
