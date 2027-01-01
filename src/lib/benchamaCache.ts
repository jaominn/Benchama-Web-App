const APP_CACHE_CLEANUP_KEY = 'benchamaid_cache_cleanup_ver';
const APP_CACHE_CLEANUP_VERSION = '2026-12-29-perf-v1';

const MAX_NOTIF_ID_HISTORY = 300;

function trimNotifOverrideStorage(key: string): void {
  try {
    const raw = localStorage.getItem(key);
    if (!raw || raw.length < 4096) return;
    const parsed = JSON.parse(raw) as {
      readIds?: unknown;
      deletedIds?: unknown;
      seenIds?: unknown;
      lastSeenAtMs?: unknown;
    };
    if (!parsed || typeof parsed !== 'object') return;
    const readIds = Array.isArray(parsed.readIds)
      ? parsed.readIds.filter((x): x is string => typeof x === 'string').slice(-MAX_NOTIF_ID_HISTORY)
      : [];
    const deletedIds = Array.isArray(parsed.deletedIds)
      ? parsed.deletedIds.filter((x): x is string => typeof x === 'string').slice(-MAX_NOTIF_ID_HISTORY)
      : [];
    const next = {
      readIds,
      deletedIds,
      seenIds: [],
      ...(typeof parsed.lastSeenAtMs === 'number' ? { lastSeenAtMs: parsed.lastSeenAtMs } : {}),
    };
    localStorage.setItem(key, JSON.stringify(next));
  } catch {
    // Ignore corrupt or quota-limited entries
  }
}

export function clearStaleAppCachesOnce(): void {
  if (typeof window === 'undefined') return;

  try {
    if (localStorage.getItem(APP_CACHE_CLEANUP_KEY) === APP_CACHE_CLEANUP_VERSION) {
      return;
    }
  } catch {
    return;
  }

  // 1. Purge stale/legacy localStorage caches without touching auth session or user records
  try {
    const keysToRemove: string[] = [];
    const keysToTrim: string[] = [];
    for (let i = 0; i < localStorage.length; i += 1) {
      const k = localStorage.key(i);
      if (!k) continue;
      if (
        k.startsWith('benchamaid_fb_news_cache_') ||
        k.startsWith('benchamaid_notif_overrides_v1_')
      ) {
        keysToRemove.push(k);
      } else if (k.startsWith('benchamaid_notif_overrides_v2_')) {
        keysToTrim.push(k);
      }
    }
    for (const k of keysToRemove) {
      localStorage.removeItem(k);
    }
    for (const k of keysToTrim) {
      trimNotifOverrideStorage(k);
    }
    localStorage.setItem(APP_CACHE_CLEANUP_KEY, APP_CACHE_CLEANUP_VERSION);
  } catch {
    // Ignore storage quota errors
  }

  // 2. Clear browser CacheStorage entries asynchronously (never blocks initial render)
  if ('caches' in window && typeof window.caches?.keys === 'function') {
    void window.caches
      .keys()
      .then((names) => Promise.all(names.map((name) => window.caches.delete(name))))
      .catch(() => undefined);
  }

  // 3. Unregister any stale service workers if present
  if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
    void navigator.serviceWorker
      .getRegistrations()
      .then((regs) => Promise.all(regs.map((r) => r.unregister())))
      .catch(() => undefined);
  }
}
