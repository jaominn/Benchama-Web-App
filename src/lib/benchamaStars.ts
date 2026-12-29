import { useEffect, useState } from 'react';
import { DATA_EVENTS } from './benchamaEvents';
import { pushProfileStarToCloud } from './benchamaCloudSync';
import {
  listAllAccounts,
  isStarsHiddenAccount,
  subscribeAccountsUpdated,
} from './benchamaAuth';

export interface ProfileStarEvent {
  id: string;
  targetAccountId: string;
  fromAccountId: string;
  createdAt: string;
  createdAtMs: number;
}

export const STAR_COOLDOWN_MS = 6 * 60 * 60 * 1000; // 6 hours

const STARS_STORAGE_KEY = 'benchamaid_profile_stars_v1';

function emitStarsUpdated(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(DATA_EVENTS.profileStars));
  }
}

export function listAllProfileStars(): ProfileStarEvent[] {
  try {
    const raw = localStorage.getItem(STARS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is ProfileStarEvent =>
        Boolean(
          item &&
            typeof item === 'object' &&
            typeof (item as ProfileStarEvent).id === 'string' &&
            typeof (item as ProfileStarEvent).targetAccountId === 'string' &&
            typeof (item as ProfileStarEvent).fromAccountId === 'string' &&
            typeof (item as ProfileStarEvent).createdAtMs === 'number'
        )
    );
  } catch {
    return [];
  }
}

function saveAllProfileStars(list: ProfileStarEvent[]): void {
  try {
    localStorage.setItem(STARS_STORAGE_KEY, JSON.stringify(list));
  } catch {
    // Ignore storage quota errors
  }
}

export function replaceProfileStarsFromCloud(cloudStars: ProfileStarEvent[]): void {
  const map = new Map<string, ProfileStarEvent>();
  for (const ev of cloudStars) {
    if (
      ev &&
      typeof ev.id === 'string' &&
      typeof ev.targetAccountId === 'string' &&
      typeof ev.fromAccountId === 'string' &&
      typeof ev.createdAtMs === 'number'
    ) {
      map.set(ev.id, ev);
    }
  }
  saveAllProfileStars(Array.from(map.values()));
  emitStarsUpdated();
}

export function formatStarCount(count: number): string {
  const safe = Math.max(0, Math.floor(count));
  return String(safe);
}

const STAR_COUNT_OVERRIDES_BY_HANDLE: Record<string, number> = {
  min: 7,
};

export function getStarCountOverride(handle?: string | null): number | null {
  if (!handle) return null;
  const normalized = handle.trim().toLowerCase().replace(/^@+/, '');
  return Object.prototype.hasOwnProperty.call(STAR_COUNT_OVERRIDES_BY_HANDLE, normalized)
    ? STAR_COUNT_OVERRIDES_BY_HANDLE[normalized]
    : null;
}

export function getProfileStarCount(targetAccountId: string): number {
  if (!targetAccountId) return 0;
  const directOverride = getStarCountOverride(targetAccountId);
  if (directOverride !== null) return directOverride;
  const targetAcc = listAllAccounts().find((a) => a.id === targetAccountId);
  const handleOverride = getStarCountOverride(targetAcc?.handle);
  if (handleOverride !== null) return handleOverride;
  let total = 0;
  for (const ev of listAllProfileStars()) {
    if (ev.targetAccountId === targetAccountId) {
      total += 1;
    }
  }
  return total;
}

export function getLastStarGivenMs(
  fromAccountId: string,
  targetAccountId: string
): number | null {
  if (!fromAccountId || !targetAccountId) return null;
  let latest = 0;
  for (const ev of listAllProfileStars()) {
    if (
      ev.fromAccountId === fromAccountId &&
      ev.targetAccountId === targetAccountId &&
      ev.createdAtMs > latest
    ) {
      latest = ev.createdAtMs;
    }
  }
  return latest > 0 ? latest : null;
}

export function getStarCooldownRemainingMs(
  fromAccountId: string,
  targetAccountId: string,
  nowMs = Date.now()
): number {
  const lastMs = getLastStarGivenMs(fromAccountId, targetAccountId);
  if (lastMs === null) return 0;
  return Math.max(0, lastMs + STAR_COOLDOWN_MS - nowMs);
}

export function formatStarCooldown(remainingMs: number): string {
  const hours = Math.max(1, Math.ceil(remainingMs / (60 * 60 * 1000)));
  return `อีก ${hours} ชม.`;
}

export async function giveProfileStar(
  fromAccountId: string,
  targetAccountId: string
): Promise<{ ok: boolean; remainingMs: number; event?: ProfileStarEvent }> {
  if (!fromAccountId || !targetAccountId || fromAccountId === targetAccountId) {
    return { ok: false, remainingMs: 0 };
  }
  const targetAcc = listAllAccounts().find((a) => a.id === targetAccountId);
  if (targetAcc && isStarsHiddenAccount(targetAcc)) {
    return { ok: false, remainingMs: 0 };
  }
  const nowMs = Date.now();
  const remainingMs = getStarCooldownRemainingMs(fromAccountId, targetAccountId, nowMs);
  if (remainingMs > 0) {
    return { ok: false, remainingMs };
  }

  const rand = Math.random().toString(36).slice(2, 8);
  const event: ProfileStarEvent = {
    id: `star_${nowMs}_${rand}`,
    targetAccountId,
    fromAccountId,
    createdAt: new Date(nowMs).toISOString(),
    createdAtMs: nowMs,
  };

  const next = [...listAllProfileStars(), event];
  saveAllProfileStars(next);
  emitStarsUpdated();

  void pushProfileStarToCloud(event);

  return { ok: true, remainingMs: STAR_COOLDOWN_MS, event };
}

export function useProfileStarCount(targetAccountId: string): number {
  const [count, setCount] = useState<number>(() =>
    getProfileStarCount(targetAccountId)
  );

  useEffect(() => {
    setCount(getProfileStarCount(targetAccountId));
    const onUpdated = () => {
      setCount(getProfileStarCount(targetAccountId));
    };
    window.addEventListener(DATA_EVENTS.profileStars, onUpdated);
    const unsubAccounts = subscribeAccountsUpdated(onUpdated);
    return () => {
      window.removeEventListener(DATA_EVENTS.profileStars, onUpdated);
      unsubAccounts();
    };
  }, [targetAccountId]);

  return count;
}
