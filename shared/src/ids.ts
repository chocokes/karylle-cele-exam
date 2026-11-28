/**
 * ID and hashing helpers that work identically on Node, browsers and Hermes (React Native).
 */

/** cyrb128 — fast, well-distributed 128-bit non-cryptographic hash. */
export function hash128(input: string): [number, number, number, number] {
  let h1 = 1779033703,
    h2 = 3144134277,
    h3 = 1013904242,
    h4 = 2773480762;
  for (let i = 0, k; i < input.length; i++) {
    k = input.charCodeAt(i);
    h1 = h2 ^ Math.imul(h1 ^ k, 597399067);
    h2 = h3 ^ Math.imul(h2 ^ k, 2869860233);
    h3 = h4 ^ Math.imul(h3 ^ k, 951274213);
    h4 = h1 ^ Math.imul(h4 ^ k, 2716044179);
  }
  h1 = Math.imul(h3 ^ (h1 >>> 18), 597399067);
  h2 = Math.imul(h4 ^ (h2 >>> 22), 2869860233);
  h3 = Math.imul(h1 ^ (h3 >>> 17), 951274213);
  h4 = Math.imul(h2 ^ (h4 >>> 19), 2716044179);
  h1 ^= h2 ^ h3 ^ h4;
  h2 ^= h1;
  h3 ^= h1;
  h4 ^= h1;
  return [h1 >>> 0, h2 >>> 0, h3 >>> 0, h4 >>> 0];
}

export function hashHex(input: string): string {
  return hash128(input)
    .map((n) => n.toString(16).padStart(8, '0'))
    .join('');
}

function formatUuid(hex: string, version: string): string {
  const variant = ((parseInt(hex[16], 16) & 0x3) | 0x8).toString(16);
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${version}${hex.slice(13, 16)}-${variant}${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}

/** Deterministic, RFC-4122-shaped (version 8, "custom") UUID derived from a name. */
export function deterministicUuid(name: string): string {
  return formatUuid(hashHex(name), '8');
}

/** Random UUID v4. Uses crypto.randomUUID / getRandomValues when present. */
export function uuidv4(): string {
  const c: any = (globalThis as any).crypto;
  if (c?.randomUUID) return c.randomUUID();
  const bytes = new Uint8Array(16);
  if (c?.getRandomValues) c.getRandomValues(bytes);
  else for (let i = 0; i < 16; i++) bytes[i] = Math.floor(Math.random() * 256);
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return formatUuid(hex, '4');
}

/** Normalizes question text for duplicate detection. */
export function normalizeForHash(text: string): string {
  return text
    .toLowerCase()
    .replace(/\$|\\[a-z]+|[{}]/g, ' ')
    .replace(/[^a-z0-9.%]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function questionContentHash(stem: string, choices: string[]): string {
  return hashHex(normalizeForHash(stem) + '||' + choices.map(normalizeForHash).sort().join('|'));
}

/** Token-set Jaccard similarity (0..1) used to catch near-duplicate generated questions. */
export function textSimilarity(a: string, b: string): number {
  const ta = new Set(normalizeForHash(a).split(' ').filter((t) => t.length > 1));
  const tb = new Set(normalizeForHash(b).split(' ').filter((t) => t.length > 1));
  if (ta.size === 0 && tb.size === 0) return 1;
  let inter = 0;
  for (const t of ta) if (tb.has(t)) inter++;
  return inter / (ta.size + tb.size - inter);
}

/** Stable id for per-(scope, key) records such as bookmarks or exam answers. */
export function recordIdFor(scope: string, ...parts: string[]): string {
  return deterministicUuid(`${scope}:${parts.join(':')}`);
}
