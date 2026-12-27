import { DATA_EVENTS } from './benchamaEvents';
import type { BenchamaAccount } from './benchamaAuth';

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

function emit(eventName: string): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(eventName));
  }
}

export function listFollows(): FollowEdge[] {
  try {
    const raw = localStorage.getItem(FOLLOWS_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeFollows(list: FollowEdge[]): void {
  localStorage.setItem(FOLLOWS_KEY, JSON.stringify(list));
  emit(DATA_EVENTS.follows);
}

export function listBlocks(): BlockEdge[] {
  try {
    const raw = localStorage.getItem(BLOCKS_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeBlocks(list: BlockEdge[]): void {
  localStorage.setItem(BLOCKS_KEY, JSON.stringify(list));
  emit(DATA_EVENTS.blocks);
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
  edges.unshift({
    id: `flw_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    followerId,
    followingId,
    createdAt: new Date().toISOString(),
  });
  writeFollows(edges);
}

export function unfollowUser(followerId: string, followingId: string): void {
  const next = listFollows().filter(
    (e) => !(e.followerId === followerId && e.followingId === followingId)
  );
  writeFollows(next);
}

export function removeFollower(myId: string, followerId: string): void {
  unfollowUser(followerId, myId);
}

export function blockUser(blockerId: string, blockedId: string): void {
  if (!blockerId || !blockedId || blockerId === blockedId) return;
  const blocks = listBlocks();
  if (!blocks.some((b) => b.blockerId === blockerId && b.blockedId === blockedId)) {
    blocks.unshift({
      id: `blk_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      blockerId,
      blockedId,
      createdAt: new Date().toISOString(),
    });
    writeBlocks(blocks);
  }
  // Auto-unfollow both directions
  const nextFollows = listFollows().filter(
    (e) =>
      !(
        (e.followerId === blockerId && e.followingId === blockedId) ||
        (e.followerId === blockedId && e.followingId === blockerId)
      )
  );
  writeFollows(nextFollows);
}

export function unblockUser(blockerId: string, blockedId: string): void {
  const next = listBlocks().filter(
    (b) => !(b.blockerId === blockerId && b.blockedId === blockedId)
  );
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
