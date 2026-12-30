const memoryCache = new Map<string, { value: unknown; updatedAt: number }>();

const PREFIX = "pg_swr_v1:";

export function readCached<T>(key: string, fallback: T): T {
  const mem = memoryCache.get(key);
  if (mem) return mem.value as T;
  if (typeof window === "undefined") return fallback;
  try {
    const raw = window.localStorage.getItem(PREFIX + key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    if (parsed && "value" in parsed) {
      memoryCache.set(key, parsed);
      return parsed.value as T;
    }
  } catch {}
  return fallback;
}

export function writeCached<T>(key: string, value: T): void {
  const entry = { value, updatedAt: Date.now() };
  memoryCache.set(key, entry);
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(PREFIX + key, JSON.stringify(entry));
  } catch {}
}

export function clearCached(key: string): void {
  memoryCache.delete(key);
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(PREFIX + key);
  } catch {}
}

export function clearAllUserCaches(): void {
  memoryCache.clear();
  if (typeof window === "undefined") return;
  try {
    const keysToRemove: string[] = [];
    for (let i = 0; i < window.localStorage.length; i++) {
      const k = window.localStorage.key(i);
      if (k && k.startsWith(PREFIX)) keysToRemove.push(k);
    }
    keysToRemove.forEach((k) => window.localStorage.removeItem(k));
  } catch {}
}
