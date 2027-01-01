import { DATA_EVENTS } from './benchamaEvents';
import type { BenchamaAccount } from './benchamaAuth';
import {
  deleteBlockFromCloud,
  deleteFollowFromCloud,
  pushBlockToCloud,
  pushFollowToCloud,
} from './benchamaCloudSync';

export interface FollowEdge {
  id: string;
  followerId: string;
  followingId: string;
  createdAt: string;
}

export interface BlockEdge {
  id: string;
  blockerId: string;
  blockedId: string;
  createdAt: string;
}

const FOLLOWS_KEY = 'benchamaid_follows_v1';
const BLOCKS_KEY = 'benchamaid_blocks_v1';
const ONLINE_THRESHOLD_MS = 3 * 60 * 1000;

// Guard optimistic local mutations against stale cloud snapshots mid-flight
const pendingFollowAdds = new Map<string, FollowEdge>();
const pendingFollowDeletes = new Set<string>();
const pendingBlockAdds = new Map<string, BlockEdge>();
const pendingBlockDeletes = new Set<string>();

function emit(eventName: string): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(eventName));
  }
}

let cachedFollowsRaw: string | null = null;
let cachedFollowsList: FollowEdge[] = [];
let cachedBlocksRaw: string | null = null;
let cachedBlocksList: BlockEdge[] = [];

if (typeof window !== 'undefined') {
  window.addEventListener('storage', (e) => {
    if (e.key === FOLLOWS_KEY || e.key === null) {
      cachedFollowsRaw = null;
      cachedFollowsList = [];
    }
    if (e.key === BLOCKS_KEY || e.key === null) {
      cachedBlocksRaw = null;
      cachedBlocksList = [];
    }
  });
}

export function listFollows(): FollowEdge[] {
  try {
    const raw = localStorage.getItem(FOLLOWS_KEY);
    if (!raw) return cachedFollowsList.length > 0 ? cachedFollowsList : [];
    if (raw === cachedFollowsRaw) return cachedFollowsList;
    const parsed = JSON.parse(raw);
    const list = Array.isArray(parsed) ? (parsed as FollowEdge[]) : [];
    cachedFollowsRaw = raw;
    cachedFollowsList = list;
    return list;
  } catch {
    return cachedFollowsList;
  }
}

function writeFollows(list: FollowEdge[]): void {
  const raw = JSON.stringify(list);
  if (raw === cachedFollowsRaw) return;
  cachedFollowsRaw = raw;
  cachedFollowsList = list;
  try {
    localStorage.setItem(FOLLOWS_KEY, raw);
  } catch {
    // Ignore storage quota errors
  }
  emit(DATA_EVENTS.follows);
}

export function listBlocks(): BlockEdge[] {
  try {
    const raw = localStorage.getItem(BLOCKS_KEY);
    if (!raw) return cachedBlocksList.length > 0 ? cachedBlocksList : [];
    if (raw === cachedBlocksRaw) return cachedBlocksList;
    const parsed = JSON.parse(raw);
    const list = Array.isArray(parsed) ? (parsed as BlockEdge[]) : [];
    cachedBlocksRaw = raw;
    cachedBlocksList = list;
    return list;
  } catch {
    return cachedBlocksList;
  }
}

function writeBlocks(list: BlockEdge[]): void {
  const raw = JSON.stringify(list);
  if (raw === cachedBlocksRaw) return;
  cachedBlocksRaw = raw;
  cachedBlocksList = list;
  try {
    localStorage.setItem(BLOCKS_KEY, raw);
  } catch {
    // Ignore storage quota errors
  }
  emit(DATA_EVENTS.blocks);
}

export function replaceFollowsFromCloud(cloudFollows: FollowEdge[]): void {
  const byId = new Map<string, FollowEdge>();
  for (const edge of cloudFollows) {
    if (!edge || typeof edge.id !== 'string') continue;
    if (pendingFollowDeletes.has(edge.id)) continue;
    byId.set(edge.id, edge);
  }
  for (const [id, edge] of pendingFollowAdds.entries()) {
    if (cloudFollows.some((c) => c.id === id)) {
      pendingFollowAdds.delete(id);
    } else {
      byId.set(id, edge);
    }
  }
  const merged = Array.from(byId.values()).sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  );
  writeFollows(merged);
}

export function replaceBlocksFromCloud(cloudBlocks: BlockEdge[]): void {
  const byId = new Map<string, BlockEdge>();
  for (const edge of cloudBlocks) {
    if (!edge || typeof edge.id !== 'string') continue;
    if (pendingBlockDeletes.has(edge.id)) continue;
    byId.set(edge.id, edge);
  }
  for (const [id, edge] of pendingBlockAdds.entries()) {
    if (cloudBlocks.some((c) => c.id === id)) {
      pendingBlockAdds.delete(id);
    } else {
      byId.set(id, edge);
    }
  }
  const merged = Array.from(byId.values()).sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  );
  writeBlocks(merged);
}

export function migrateLocalSocialToCloud(): void {
  for (const edge of listFollows()) {
    if (!edge?.id || !edge.followerId || !edge.followingId) continue;
    pendingFollowAdds.set(edge.id, edge);
    void pushFollowToCloud(edge).finally(() => {
      pendingFollowAdds.delete(edge.id);
    });
  }
  for (const edge of listBlocks()) {
    if (!edge?.id || !edge.blockerId || !edge.blockedId) continue;
    pendingBlockAdds.set(edge.id, edge);
    void pushBlockToCloud(edge).finally(() => {
      pendingBlockAdds.delete(edge.id);
    });
  }
}

export function isFollowing(followerId: string, followingId: string): boolean {
  if (!followerId || !followingId || followerId === followingId) return false;
  return listFollows().some(
    (e) => e.followerId === followerId && e.followingId === followingId
  );
}

export function areMutualFriends(accountA: string, accountB: string): boolean {
  if (!accountA || !accountB || accountA === accountB) return false;
  const edges = listFollows();
  return (
    edges.some((e) => e.followerId === accountA && e.followingId === accountB) &&
    edges.some((e) => e.followerId === accountB && e.followingId === accountA)
  );
}

export function getFollowersList(accountId: string): FollowEdge[] {
  return listFollows().filter((e) => e.followingId === accountId);
}

export function getFollowingList(accountId: string): FollowEdge[] {
  return listFollows().filter((e) => e.followerId === accountId);
}

export function getFollowCounts(accountId: string): {
  followers: number;
  following: number;
} {
  const edges = listFollows();
  let followers = 0;
  let following = 0;
  for (const e of edges) {
    if (e.followingId === accountId) followers += 1;
    if (e.followerId === accountId) following += 1;
  }
  return { followers, following };
}

export function isBlockedByMe(myId: string, targetId: string): boolean {
  if (!myId || !targetId || myId === targetId) return false;
  return listBlocks().some((b) => b.blockerId === myId && b.blockedId === targetId);
}

export function isBlockedByTarget(myId: string, targetId: string): boolean {
  if (!myId || !targetId || myId === targetId) return false;
  return listBlocks().some((b) => b.blockerId === targetId && b.blockedId === myId);
}

export function followUser(followerId: string, followingId: string): void {
  if (!followerId || !followingId || followerId === followingId) return;
  if (isBlockedByMe(followerId, followingId) || isBlockedByTarget(followerId, followingId)) {
    return;
  }
  const edges = listFollows();
  if (edges.some((e) => e.followerId === followerId && e.followingId === followingId)) {
    return;
  }
  const edge: FollowEdge = {
    id: `flw_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    followerId,
    followingId,
    createdAt: new Date().toISOString(),
  };
  pendingFollowDeletes.delete(edge.id);
  pendingFollowAdds.set(edge.id, edge);
  writeFollows([edge, ...edges]);
  void pushFollowToCloud(edge).then((ok) => {
    if (ok) {
      pendingFollowAdds.delete(edge.id);
    }
  });
}

export function unfollowUser(followerId: string, followingId: string): void {
  const current = listFollows();
  const removed = current.filter(
    (e) => e.followerId === followerId && e.followingId === followingId
  );
  const next = current.filter(
    (e) => !(e.followerId === followerId && e.followingId === followingId)
  );
  for (const edge of removed) {
    pendingFollowAdds.delete(edge.id);
    pendingFollowDeletes.add(edge.id);
    void deleteFollowFromCloud(edge.id).finally(() => {
      pendingFollowDeletes.delete(edge.id);
    });
  }
  writeFollows(next);
}

export function removeFollower(myId: string, followerId: string): void {
  unfollowUser(followerId, myId);
}

export function blockUser(blockerId: string, blockedId: string): void {
  if (!blockerId || !blockedId || blockerId === blockedId) return;
  const blocks = listBlocks();
  if (!blocks.some((b) => b.blockerId === blockerId && b.blockedId === blockedId)) {
    const edge: BlockEdge = {
      id: `blk_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      blockerId,
      blockedId,
      createdAt: new Date().toISOString(),
    };
    pendingBlockDeletes.delete(edge.id);
    pendingBlockAdds.set(edge.id, edge);
    writeBlocks([edge, ...blocks]);
    void pushBlockToCloud(edge).then((ok) => {
      if (ok) {
        pendingBlockAdds.delete(edge.id);
      }
    });
  }
  // Auto-unfollow both directions
  const currentFollows = listFollows();
  const removedFollows = currentFollows.filter(
    (e) =>
      (e.followerId === blockerId && e.followingId === blockedId) ||
      (e.followerId === blockedId && e.followingId === blockerId)
  );
  const nextFollows = currentFollows.filter(
    (e) =>
      !(
        (e.followerId === blockerId && e.followingId === blockedId) ||
        (e.followerId === blockedId && e.followingId === blockerId)
      )
  );
  for (const edge of removedFollows) {
    pendingFollowAdds.delete(edge.id);
    pendingFollowDeletes.add(edge.id);
    void deleteFollowFromCloud(edge.id).finally(() => {
      pendingFollowDeletes.delete(edge.id);
    });
  }
  writeFollows(nextFollows);
}

export function unblockUser(blockerId: string, blockedId: string): void {
  const current = listBlocks();
  const removed = current.filter(
    (b) => b.blockerId === blockerId && b.blockedId === blockedId
  );
  const next = current.filter(
    (b) => !(b.blockerId === blockerId && b.blockedId === blockedId)
  );
  for (const edge of removed) {
    pendingBlockAdds.delete(edge.id);
    pendingBlockDeletes.add(edge.id);
    void deleteBlockFromCloud(edge.id).finally(() => {
      pendingBlockDeletes.delete(edge.id);
    });
  }
  writeBlocks(next);
}

export function isAccountOnline(
  account?: Pick<BenchamaAccount, 'lastActiveAt'> | null
): boolean {
  if (!account?.lastActiveAt) return false;
  const ms = Date.parse(account.lastActiveAt);
  if (!Number.isFinite(ms)) return false;
  return Date.now() - ms <= ONLINE_THRESHOLD_MS;
}

export function canSeeOnlineDot(
  viewerId: string,
  target?: Pick<BenchamaAccount, 'id' | 'lastActiveAt'> | null,
  inDmContext = false
): boolean {
  if (!target || target.id === viewerId) return false;
  if (!isAccountOnline(target)) return false;
  if (inDmContext) return true;
  return areMutualFriends(viewerId, target.id);
}
