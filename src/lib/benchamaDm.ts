import { useEffect, useState } from 'react';
import {
  formatClassLabel,
  type BenchamaAccount,
} from './benchamaAuth';
import {
  ATTENDANCE_META,
  getTodayAttendance,
  getTodayDateKey,
  type AttendanceStatus,
} from './benchamaData';
import { DATA_EVENTS } from './benchamaEvents';
import {
  getAccountSchedules,
  getActiveScheduleDisplay,
} from './benchamaSchedule';
import { getProfileStarCount } from './benchamaStars';
import {
  resolveCardFoil,
  resolveCardStyle,
  resolveCardTexture,
  type CardFoilId,
  type CardStyleId,
  type CardTextureId,
} from './benchamaTheme';
import {
  toggleEmojiInList,
  type EmojiReaction,
} from './benchamaReactions';
import {
  deleteDirectMessageFromCloud,
  expireDirectMessageImageInCloud,
  markDirectMessagesReadInCloud,
  pushDirectMessageToCloud,
  updateDirectMessageReactionsInCloud,
  updateDirectMessageTextInCloud,
} from './benchamaCloudSync';
import { isBlockedByMe, isBlockedByTarget } from './benchamaSocial';

export interface DmFileAttachment {
  name: string;
  mimeType: string;
  size: number;
  dataUrl: string;
}

export interface DmVoiceAttachment {
  mimeType: string;
  durationSec: number;
  dataUrl: string;
}

export interface DmAttendanceCard {
  kind: 'attendance';
  targetAccountId: string;
  displayName: string;
  handle: string;
  dateKey: string;
  status: AttendanceStatus | 'unmarked';
  reason: string;
  updatedAt: string | null;
}

export interface DmProfileCard {
  kind: 'profile';
  targetAccountId: string;
  displayName: string;
  handle: string;
  classroom: string;
  bio: string;
  starCount: number;
  cardFoil: CardFoilId;
  cardTexture: CardTextureId;
  cardStyle: CardStyleId;
}

export interface DmNextClassCard {
  kind: 'nextClass';
  targetAccountId: string;
  displayName: string;
  handle: string;
  state: 'ongoing' | 'upcoming' | 'dismissed' | 'empty';
  kindLabel: string;
  subject: string;
  startTime: string;
  endTime: string;
  room: string;
  teacher: string;
  period: number | null;
  dayLabel: string;
}

export interface DmStarsCard {
  kind: 'stars';
  targetAccountId: string;
  displayName: string;
  handle: string;
  classroom: string;
  starCount: number;
  cardFoil: CardFoilId;
}

export interface DmPostCard {
  kind: 'post';
  targetAccountId: string;
  displayName: string;
  handle: string;
  postId: string;
  text: string;
  hasImage: boolean;
  hasFile: boolean;
  createdAt: string;
}

export interface DmTaskCard {
  kind: 'task';
  targetAccountId: string;
  displayName: string;
  handle: string;
  taskId: string;
  title: string;
  subject: string;
  description: string;
  assignedDate: string;
  dueDate: string;
}

export interface DmMentionCard {
  kind: 'mention';
  targetAccountId: string;
  displayName: string;
  handle: string;
  sourceType: 'post' | 'task' | 'comment';
  sourceId: string;
  excerpt: string;
}

export interface DmNewsCard {
  kind: 'news';
  targetAccountId: string;
  newsId: string;
  source: 'council' | 'school' | 'pr';
  sourceLabel: string;
  title: string;
  summary: string;
  url: string;
  imageUrl: string | null;
  dateIso: string;
  isVideo: boolean;
}

export interface DmKnowledgeCard {
  kind: 'knowledge';
  targetAccountId: string;
  displayName: string;
  handle: string;
  knowledgeId: string;
  category: 'camp' | 'exam' | 'community';
  subType: 'camp' | 'exam';
  title: string;
  description: string;
  studyTrack: string;
  applyPeriod: string;
  createdAt: string;
}

export type DmSharedCard =
  | DmAttendanceCard
  | DmProfileCard
  | DmNextClassCard
  | DmStarsCard
  | DmPostCard
  | DmTaskCard
  | DmMentionCard
  | DmNewsCard
  | DmKnowledgeCard;

export type DmSendStatus = 'sending' | 'sent' | 'failed';

export interface DmReplyRef {
  id: string;
  senderAccountId: string;
  senderName: string;
  text: string;
  hasImage?: boolean;
  hasFile?: boolean;
  hasVoice?: boolean;
  sharedCardKind?: DmSharedCard['kind'] | null;
}

export interface DirectMessage {
  id: string;
  threadId: string;
  senderAccountId: string;
  recipientAccountId: string;
  text: string;
  imageDataUrl: string | null;
  imageExpired?: boolean;
  fileAttachment: DmFileAttachment | null;
  voiceAttachment: DmVoiceAttachment | null;
  sharedCard?: DmSharedCard | null;
  replyTo?: DmReplyRef | null;
  editedAt?: string | null;
  reactions?: EmojiReaction[];
  readAtMs?: number | null;
  sendStatus?: DmSendStatus;
  isSystem?: boolean;
  createdAt: string;
  createdAtMs: number;
}

export const DM_IMAGE_EXPIRE_MS = 3 * 24 * 60 * 60 * 1000; // 3 days
export const DM_DELETE_WINDOW_MS = 3 * 60 * 60 * 1000; // 3 hours
export const DM_MAX_PINNED_PEERS = 3;

export type DmThemeAnimationKey =
  | 'christmas'
  | 'aurora'
  | 'starry'
  | 'sakura'
  | 'grid'
  | 'bubbles';

export type DmThemePresetId =
  | 'default'
  | 'sky'
  | 'mint'
  | 'lavender'
  | 'peach'
  | 'butter'
  | 'night'
  | 'christmas'
  | 'aurora'
  | 'starry'
  | 'sakura'
  | 'grid'
  | 'bubbles'
  | 'custom';

export interface DmThemePreset {
  id: Exclude<DmThemePresetId, 'custom'>;
  label: string;
  accent: string;
  accentDark: string;
  bgCss: string;
  swatchCss: string;
  isDark?: boolean;
  animationKey?: DmThemeAnimationKey;
  badge?: string;
}

export const DM_THEME_PRESETS: DmThemePreset[] = [
  {
    id: 'default',
    label: 'ตามแอป',
    accent: '#1477ff',
    accentDark: '#0b5ed7',
    bgCss: '',
    swatchCss: 'linear-gradient(135deg, #e0f2fe 0%, #bae6fd 50%, #3b82f6 100%)',
  },
  {
    id: 'sky',
    label: 'ฟ้าใส',
    accent: '#0284c7',
    accentDark: '#0369a1',
    bgCss:
      'radial-gradient(circle at 18% 12%, rgba(255,255,255,0.92) 0%, transparent 45%), radial-gradient(circle at 86% 24%, rgba(125,211,252,0.48) 0%, transparent 50%), radial-gradient(circle at 22% 84%, rgba(147,197,253,0.42) 0%, transparent 48%), linear-gradient(160deg, #dff3ff 0%, #cbe8ff 46%, #e8f3ff 100%)',
    swatchCss: 'linear-gradient(135deg, #bae6fd 0%, #38bdf8 48%, #0284c7 100%)',
  },
  {
    id: 'mint',
    label: 'มิ้นต์',
    accent: '#0d9488',
    accentDark: '#0f766e',
    bgCss:
      'radial-gradient(circle at 82% 14%, rgba(255,255,255,0.85) 0%, transparent 42%), radial-gradient(circle at 16% 32%, rgba(94,234,212,0.42) 0%, transparent 48%), radial-gradient(circle at 76% 86%, rgba(110,231,183,0.38) 0%, transparent 50%), linear-gradient(160deg, #e6fffb 0%, #c6f7ee 52%, #e9fdf5 100%)',
    swatchCss: 'linear-gradient(135deg, #99f6e4 0%, #2dd4bf 50%, #0d9488 100%)',
  },
  {
    id: 'lavender',
    label: 'ลาเวนเดอร์',
    accent: '#7c3aed',
    accentDark: '#6d28d9',
    bgCss:
      'radial-gradient(circle at 20% 18%, rgba(255,255,255,0.88) 0%, transparent 42%), radial-gradient(circle at 84% 28%, rgba(216,180,254,0.5) 0%, transparent 48%), radial-gradient(circle at 28% 84%, rgba(165,180,252,0.45) 0%, transparent 50%), linear-gradient(160deg, #f5efff 0%, #e5dcff 52%, #dde7ff 100%)',
    swatchCss: 'linear-gradient(135deg, #e9d5ff 0%, #a78bfa 50%, #7c3aed 100%)',
  },
  {
    id: 'peach',
    label: 'พีช',
    accent: '#e11d48',
    accentDark: '#be123c',
    bgCss:
      'radial-gradient(circle at 80% 16%, rgba(255,255,255,0.88) 0%, transparent 42%), radial-gradient(circle at 18% 26%, rgba(253,186,116,0.45) 0%, transparent 48%), radial-gradient(circle at 72% 84%, rgba(251,164,185,0.46) 0%, transparent 52%), linear-gradient(160deg, #fff2e6 0%, #ffe0d6 48%, #ffdce8 100%)',
    swatchCss: 'linear-gradient(135deg, #fed7aa 0%, #fb7185 55%, #e11d48 100%)',
  },
  {
    id: 'butter',
    label: 'ครีมเหลือง',
    accent: '#ca8a04',
    accentDark: '#a16207',
    bgCss:
      'radial-gradient(circle at 18% 16%, rgba(255,255,255,0.92) 0%, transparent 42%), radial-gradient(circle at 82% 28%, rgba(253,224,71,0.38) 0%, transparent 48%), radial-gradient(circle at 30% 88%, rgba(251,191,36,0.28) 0%, transparent 50%), linear-gradient(160deg, #fffdf0 0%, #fef4be 52%, #ffedd5 100%)',
    swatchCss: 'linear-gradient(135deg, #fef08a 0%, #facc15 55%, #ca8a04 100%)',
  },
  {
    id: 'night',
    label: 'กลางคืน',
    accent: '#60a5fa',
    accentDark: '#2563eb',
    bgCss:
      'radial-gradient(circle at 22% 16%, rgba(56,189,248,0.22) 0%, transparent 45%), radial-gradient(circle at 80% 78%, rgba(99,102,241,0.24) 0%, transparent 48%), linear-gradient(160deg, #0b1224 0%, #16223d 52%, #0c1428 100%)',
    swatchCss: 'linear-gradient(135deg, #3b82f6 0%, #1e293b 55%, #090e1a 100%)',
    isDark: true,
  },
  {
    id: 'christmas',
    label: 'คริสต์มาส',
    accent: '#dc2626',
    accentDark: '#991b1b',
    bgCss:
      'radial-gradient(circle at 20% 10%, rgba(254,240,138,0.26) 0%, transparent 38%), radial-gradient(circle at 84% 20%, rgba(220,38,38,0.34) 0%, transparent 44%), radial-gradient(circle at 50% 96%, rgba(22,163,74,0.38) 0%, transparent 52%), linear-gradient(175deg, #102a2e 0%, #1b3f36 42%, #2a2130 78%, #3c1824 100%)',
    swatchCss: 'linear-gradient(135deg, #dc2626 0%, #166534 56%, #0f172a 100%)',
    isDark: true,
    animationKey: 'christmas',
    badge: '❄️',
  },
  {
    id: 'aurora',
    label: 'ออโรรา',
    accent: '#2dd4bf',
    accentDark: '#0f766e',
    bgCss:
      'linear-gradient(165deg, #071929 0%, #0e2e3d 48%, #1a2444 100%)',
    swatchCss: 'linear-gradient(135deg, #2dd4bf 0%, #818cf8 55%, #0f172a 100%)',
    isDark: true,
    animationKey: 'aurora',
    badge: '✨',
  },
  {
    id: 'starry',
    label: 'ดวงดาว',
    accent: '#818cf8',
    accentDark: '#4f46e5',
    bgCss:
      'radial-gradient(circle at 50% 18%, rgba(129,140,248,0.26) 0%, transparent 48%), linear-gradient(180deg, #090d24 0%, #171d45 55%, #0d1330 100%)',
    swatchCss: 'linear-gradient(135deg, #6366f1 0%, #1e1b4b 60%, #090d24 100%)',
    isDark: true,
    animationKey: 'starry',
    badge: '⭐',
  },
  {
    id: 'sakura',
    label: 'ซากุระ',
    accent: '#ec4899',
    accentDark: '#be185d',
    bgCss:
      'radial-gradient(circle at 18% 12%, rgba(255,255,255,0.92) 0%, transparent 45%), radial-gradient(circle at 82% 76%, rgba(249,168,212,0.45) 0%, transparent 52%), linear-gradient(165deg, #fff1f6 0%, #ffdbe9 52%, #ffeaf2 100%)',
    swatchCss: 'linear-gradient(135deg, #fbcfe8 0%, #f472b6 55%, #db2777 100%)',
    animationKey: 'sakura',
    badge: '🌸',
  },
  {
    id: 'grid',
    label: 'ตารางพาสเทล',
    accent: '#0ea5e9',
    accentDark: '#0369a1',
    bgCss:
      'linear-gradient(165deg, #f3f9ff 0%, #e6f1ff 54%, #f4f0ff 100%)',
    swatchCss: 'linear-gradient(135deg, #e0f2fe 0%, #7dd3fc 50%, #a5b4fc 100%)',
    animationKey: 'grid',
  },
  {
    id: 'bubbles',
    label: 'ฟองสบู่',
    accent: '#0891b2',
    accentDark: '#0e7490',
    bgCss:
      'linear-gradient(175deg, #e0f7fa 0%, #cceeff 52%, #e0e7ff 100%)',
    swatchCss: 'linear-gradient(135deg, #a5f3fc 0%, #38bdf8 55%, #0891b2 100%)',
    animationKey: 'bubbles',
    badge: '🫧',
  },
];

export interface DmThreadTheme {
  presetId: DmThemePresetId;
  accentColor: string | null;
  bgImageDataUrl: string | null;
}

const DM_NICKNAMES_PREFIX = 'benchamaid_dm_nicknames_v1_';

export function getDmNicknamesMap(ownerAccountId: string): Record<string, string> {
  if (!ownerAccountId) return {};
  try {
    const raw = localStorage.getItem(`${DM_NICKNAMES_PREFIX}${ownerAccountId}`);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object') return {};
    const out: Record<string, string> = {};
    for (const [k, v] of Object.entries(parsed as Record<string, unknown>)) {
      if (typeof v === 'string' && v.trim()) {
        out[k] = v.trim().slice(0, 40);
      }
    }
    return out;
  } catch {
    return {};
  }
}

export function getDmNickname(ownerAccountId: string, peerAccountId: string): string {
  return getDmNicknamesMap(ownerAccountId)[peerAccountId] ?? '';
}

export function setDmNickname(
  ownerAccountId: string,
  peerAccountId: string,
  nickname: string
): void {
  if (!ownerAccountId || !peerAccountId) return;
  const map = getDmNicknamesMap(ownerAccountId);
  const clean = nickname.trim().slice(0, 40);
  if (clean) {
    map[peerAccountId] = clean;
  } else {
    delete map[peerAccountId];
  }
  try {
    localStorage.setItem(`${DM_NICKNAMES_PREFIX}${ownerAccountId}`, JSON.stringify(map));
  } catch {
    // Ignore storage errors
  }
  emitDmUpdated();
}

const DM_THREAD_NICKNAMES_PREFIX = 'benchamaid_dm_thread_nicknames_v1_';

export function getDmThreadNicknamesMap(threadId: string): Record<string, string> {
  if (!threadId) return {};
  try {
    const raw = localStorage.getItem(`${DM_THREAD_NICKNAMES_PREFIX}${threadId}`);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object') return {};
    const out: Record<string, string> = {};
    for (const [k, v] of Object.entries(parsed as Record<string, unknown>)) {
      if (typeof v === 'string' && v.trim()) {
        out[k] = v.trim().slice(0, 40);
      }
    }
    return out;
  } catch {
    return {};
  }
}

export function getDmThreadNickname(threadId: string, targetAccountId: string): string {
  if (!threadId || !targetAccountId) return '';
  return getDmThreadNicknamesMap(threadId)[targetAccountId] ?? '';
}

export function setDmThreadNickname(
  threadId: string,
  targetAccountId: string,
  nickname: string
): void {
  if (!threadId || !targetAccountId) return;
  const map = getDmThreadNicknamesMap(threadId);
  const clean = nickname.trim().slice(0, 40);
  if (clean) {
    map[targetAccountId] = clean;
  } else {
    delete map[targetAccountId];
  }
  try {
    localStorage.setItem(`${DM_THREAD_NICKNAMES_PREFIX}${threadId}`, JSON.stringify(map));
  } catch {
    // Ignore storage errors
  }
  emitDmUpdated();
}

export function getDmDisplayName(
  ownerAccountId: string,
  peer: Pick<BenchamaAccount, 'id' | 'handle' | 'profile'> | null | undefined,
  threadIdOverride?: string
): string {
  if (!peer) return 'ผู้ใช้';
  const tid =
    threadIdOverride ??
    (ownerAccountId && peer.id && ownerAccountId !== peer.id
      ? getDmThreadId(ownerAccountId, peer.id)
      : '');
  if (tid) {
    const threadNick = getDmThreadNickname(tid, peer.id);
    if (threadNick) return threadNick;
  }
  const nick = getDmNickname(ownerAccountId, peer.id);
  if (nick) return nick;
  return peer.profile.displayName || peer.handle;
}

const DM_THEME_PREFIX = 'benchamaid_dm_theme_v1_';

export function getDmThreadTheme(threadId: string): DmThreadTheme {
  try {
    const raw = localStorage.getItem(`${DM_THEME_PREFIX}${threadId}`);
    if (!raw) return { presetId: 'default', accentColor: null, bgImageDataUrl: null };
    const parsed = JSON.parse(raw) as Partial<DmThreadTheme>;
    return {
      presetId: parsed.presetId ?? 'default',
      accentColor: typeof parsed.accentColor === 'string' ? parsed.accentColor : null,
      bgImageDataUrl:
        typeof parsed.bgImageDataUrl === 'string' &&
        parsed.bgImageDataUrl.startsWith('data:image/')
          ? parsed.bgImageDataUrl
          : null,
    };
  } catch {
    return { presetId: 'default', accentColor: null, bgImageDataUrl: null };
  }
}

export function saveDmThreadTheme(threadId: string, theme: DmThreadTheme): void {
  try {
    localStorage.setItem(`${DM_THEME_PREFIX}${threadId}`, JSON.stringify(theme));
  } catch {
    // Fallback without wallpaper if storage quota is tight
    try {
      localStorage.setItem(
        `${DM_THEME_PREFIX}${threadId}`,
        JSON.stringify({ ...theme, bgImageDataUrl: null })
      );
    } catch {
      // Ignore
    }
  }
}

export function isDmImageExpired(msg: DirectMessage, nowMs = Date.now()): boolean {
  if (msg.imageExpired) return true;
  if (!msg.imageDataUrl) return false;
  return nowMs - msg.createdAtMs >= DM_IMAGE_EXPIRE_MS;
}

const purgedImageIds = new Set<string>();

export function purgeExpiredDmImages(): void {
  const all = listAllDirectMessages();
  const nowMs = Date.now();
  let changed = false;

  const next = all.map((msg) => {
    if (msg.imageDataUrl && nowMs - msg.createdAtMs >= DM_IMAGE_EXPIRE_MS) {
      changed = true;
      if (!purgedImageIds.has(msg.id)) {
        purgedImageIds.add(msg.id);
        void expireDirectMessageImageInCloud(msg.id);
      }
      return { ...msg, imageDataUrl: null, imageExpired: true };
    }
    return msg;
  });

  if (changed) {
    writeDirectMessages(next);
  }
}

/**
 * Samples an uploaded chat background image to derive a rich, legible
 * bubble accent color matching the wallpaper's palette.
 */
export function extractDominantAccentColor(dataUrl: string): Promise<string> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        const size = 24;
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (!ctx) return resolve('#1477ff');
        ctx.drawImage(img, 0, 0, size, size);
        const { data } = ctx.getImageData(0, 0, size, size);

        let sumR = 0;
        let sumG = 0;
        let sumB = 0;
        let weightSum = 0;
        for (let i = 0; i < data.length; i += 4) {
          const r = data[i];
          const g = data[i + 1];
          const b = data[i + 2];
          const max = Math.max(r, g, b);
          const min = Math.min(r, g, b);
          const sat = max === 0 ? 0 : (max - min) / max;
          const w = 0.25 + sat * 1.75;
          sumR += r * w;
          sumG += g * w;
          sumB += b * w;
          weightSum += w;
        }
        if (weightSum <= 0) return resolve('#1477ff');
        let r = Math.round(sumR / weightSum);
        let g = Math.round(sumG / weightSum);
        let b = Math.round(sumB / weightSum);

        // Darken slightly if too bright so white bubble text always has crisp WCAG contrast
        const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
        if (lum > 0.55) {
          const scale = 0.52 / lum;
          r = Math.max(20, Math.round(r * scale));
          g = Math.max(20, Math.round(g * scale));
          b = Math.max(20, Math.round(b * scale));
        }

        const hex = `#${[r, g, b]
          .map((v) => Math.min(255, Math.max(0, v)).toString(16).padStart(2, '0'))
          .join('')}`;
        resolve(hex);
      } catch {
        resolve('#1477ff');
      }
    };
    img.onerror = () => resolve('#1477ff');
    img.src = dataUrl;
  });
}

/**
 * Saves an image into the user's Photos library via native Share Sheet on mobile
 * (iOS/Android), falling back to a direct image file download on desktop.
 */
export async function saveDmImageToPhotos(
  dataUrl: string,
  fileName = `benchamaid_${Date.now()}.jpg`
): Promise<'shared' | 'downloaded'> {
  const res = await fetch(dataUrl);
  const blob = await res.blob();
  const mime = blob.type || 'image/jpeg';
  const ext = mime.includes('png') ? 'png' : mime.includes('webp') ? 'webp' : 'jpg';
  const safeName = fileName.endsWith(`.${ext}`) ? fileName : `benchamaid_${Date.now()}.${ext}`;
  const file = new File([blob], safeName, { type: mime });

  if (
    typeof navigator !== 'undefined' &&
    typeof navigator.canShare === 'function' &&
    typeof navigator.share === 'function'
  ) {
    try {
      if (navigator.canShare({ files: [file] })) {
        await navigator.share({ files: [file], title: safeName });
        return 'shared';
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        return 'shared';
      }
      // Fall through to standard download
    }
  }

  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = safeName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  return 'downloaded';
}

export interface DmThreadSummary {
  threadId: string;
  peerAccountId: string;
  lastMessage: DirectMessage;
  unreadCount: number;
  isPinned: boolean;
}

export interface DmInboxPrefs {
  pinnedPeers: string[];
  hiddenThreads: Record<string, number>;
  archivedPeers: string[];
}

export const DM_MAX_FILE_BYTES = 500 * 1024; // 500 KB raw (~667 KB base64)
export const DM_MAX_VOICE_BASE64_LEN = 700_000;
export const DM_MAX_VOICE_SECONDS = 45;

const DM_STORAGE_KEY = 'benchamaid_direct_messages_v1';
const DM_READS_PREFIX = 'benchamaid_dm_reads_v1_';
const DM_INBOX_PREFS_PREFIX = 'benchamaid_dm_inbox_prefs_v1_';

let cachedDmRaw: string | null = null;
let cachedDmList: DirectMessage[] = [];

function emitDmUpdated(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(DATA_EVENTS.directMessages));
  }
}

export function getDmThreadId(accountA: string, accountB: string): string {
  return accountA < accountB ? `${accountA}__${accountB}` : `${accountB}__${accountA}`;
}

export function listAllDirectMessages(): DirectMessage[] {
  try {
    const raw = localStorage.getItem(DM_STORAGE_KEY);
    if (!raw) {
      if (cachedDmList.length > 0) {
        return cachedDmList;
      }
      return [];
    }
    if (raw === cachedDmRaw) {
      return cachedDmList;
    }
    const parsed = JSON.parse(raw) as unknown;
    const list = Array.isArray(parsed) ? (parsed as DirectMessage[]) : [];
    cachedDmRaw = raw;
    cachedDmList = list;
    return list;
  } catch {
    return cachedDmList;
  }
}

function writeDirectMessages(messages: DirectMessage[]): void {
  const raw = JSON.stringify(messages);
  try {
    localStorage.setItem(DM_STORAGE_KEY, raw);
  } catch {
    // Keep in-memory cache if localStorage is full
  }
  cachedDmRaw = raw;
  cachedDmList = messages;
  emitDmUpdated();
}

export function replaceDirectMessagesFromCloud(messages: DirectMessage[]): void {
  const currentList = listAllDirectMessages();
  const currentById = new Map(currentList.map((m) => [m.id, m]));

  const validCloud = messages
    .filter(
      (m) =>
        m &&
        typeof m.id === 'string' &&
        typeof m.threadId === 'string' &&
        typeof m.senderAccountId === 'string' &&
        typeof m.recipientAccountId === 'string' &&
        typeof m.createdAtMs === 'number'
    )
    .map((m) => {
      const local = currentById.get(m.id);
      let readAtMs = m.readAtMs;
      if (!readAtMs && local?.readAtMs) {
        readAtMs = local.readAtMs;
      }
      return {
        ...m,
        readAtMs: readAtMs ?? null,
        sendStatus: 'sent' as const,
      };
    });

  const cloudIds = new Set(validCloud.map((m) => m.id));
  const pendingLocal = currentList.filter(
    (m) =>
      (m.sendStatus === 'failed' || m.sendStatus === 'sending') &&
      !cloudIds.has(m.id)
  );

  const merged = [...validCloud, ...pendingLocal].sort(
    (a, b) => a.createdAtMs - b.createdAtMs
  );
  const raw = JSON.stringify(merged);
  if (raw === cachedDmRaw) return;
  try {
    localStorage.setItem(DM_STORAGE_KEY, raw);
  } catch {
    // Keep in-memory cache
  }
  cachedDmRaw = raw;
  cachedDmList = merged;
  emitDmUpdated();
}

const cachedLastReadByAccount = new Map<string, { raw: string; map: Record<string, number> }>();
const cachedInboxPrefsByAccount = new Map<string, { raw: string; prefs: DmInboxPrefs }>();

if (typeof window !== 'undefined') {
  window.addEventListener('storage', (e) => {
    if (!e.key) {
      cachedLastReadByAccount.clear();
      cachedInboxPrefsByAccount.clear();
      return;
    }
    if (e.key.startsWith(DM_READS_PREFIX)) {
      cachedLastReadByAccount.delete(e.key.slice(DM_READS_PREFIX.length));
    } else if (e.key.startsWith(DM_INBOX_PREFS_PREFIX)) {
      cachedInboxPrefsByAccount.delete(e.key.slice(DM_INBOX_PREFS_PREFIX.length));
    }
  });
}

export function readLastReadMap(accountId: string): Record<string, number> {
  try {
    const raw = localStorage.getItem(`${DM_READS_PREFIX}${accountId}`);
    if (!raw) return {};
    const cached = cachedLastReadByAccount.get(accountId);
    if (cached && cached.raw === raw) return cached.map;
    const parsed = JSON.parse(raw) as unknown;
    const map = parsed && typeof parsed === 'object' ? (parsed as Record<string, number>) : {};
    cachedLastReadByAccount.set(accountId, { raw, map });
    return map;
  } catch {
    return {};
  }
}

export function getDmInboxPrefs(accountId: string): DmInboxPrefs {
  if (!accountId) return { pinnedPeers: [], hiddenThreads: {}, archivedPeers: [] };
  try {
    const raw = localStorage.getItem(`${DM_INBOX_PREFS_PREFIX}${accountId}`);
    if (!raw) return { pinnedPeers: [], hiddenThreads: {}, archivedPeers: [] };
    const cached = cachedInboxPrefsByAccount.get(accountId);
    if (cached && cached.raw === raw) return cached.prefs;
    const parsed = JSON.parse(raw) as Partial<DmInboxPrefs>;
    const pinnedPeers = Array.isArray(parsed.pinnedPeers)
      ? parsed.pinnedPeers.filter((id): id is string => typeof id === 'string').slice(0, DM_MAX_PINNED_PEERS)
      : [];
    const archivedPeers = Array.isArray(parsed.archivedPeers)
      ? Array.from(
          new Set(parsed.archivedPeers.filter((id): id is string => typeof id === 'string'))
        )
      : [];
    const hiddenThreads: Record<string, number> = {};
    if (parsed.hiddenThreads && typeof parsed.hiddenThreads === 'object') {
      for (const [k, v] of Object.entries(parsed.hiddenThreads)) {
        if (typeof v === 'number' && Number.isFinite(v)) {
          hiddenThreads[k] = v;
        }
      }
    }
    const prefs = { pinnedPeers, hiddenThreads, archivedPeers };
    cachedInboxPrefsByAccount.set(accountId, { raw, prefs });
    return prefs;
  } catch {
    return { pinnedPeers: [], hiddenThreads: {}, archivedPeers: [] };
  }
}

function saveDmInboxPrefs(accountId: string, prefs: DmInboxPrefs): void {
  const raw = JSON.stringify(prefs);
  cachedInboxPrefsByAccount.set(accountId, { raw, prefs });
  try {
    localStorage.setItem(`${DM_INBOX_PREFS_PREFIX}${accountId}`, raw);
  } catch {
    // Ignore storage errors
  }
  emitDmUpdated();
}

export function isDmThreadArchived(accountId: string, peerAccountId: string): boolean {
  if (!accountId || !peerAccountId) return false;
  return getDmInboxPrefs(accountId).archivedPeers.includes(peerAccountId);
}

export function toggleArchiveDmPeer(
  accountId: string,
  peerAccountId: string
): { archived: boolean } {
  if (!accountId || !peerAccountId) return { archived: false };
  const prefs = getDmInboxPrefs(accountId);
  const exists = prefs.archivedPeers.includes(peerAccountId);
  if (exists) {
    saveDmInboxPrefs(accountId, {
      ...prefs,
      archivedPeers: prefs.archivedPeers.filter((id) => id !== peerAccountId),
    });
    return { archived: false };
  }
  saveDmInboxPrefs(accountId, {
    ...prefs,
    pinnedPeers: prefs.pinnedPeers.filter((id) => id !== peerAccountId),
    archivedPeers: [...prefs.archivedPeers, peerAccountId],
  });
  return { archived: true };
}

export function togglePinDmPeer(
  accountId: string,
  peerAccountId: string
): { ok: boolean; pinned: boolean; error?: string } {
  const prefs = getDmInboxPrefs(accountId);
  const exists = prefs.pinnedPeers.includes(peerAccountId);
  if (exists) {
    saveDmInboxPrefs(accountId, {
      ...prefs,
      pinnedPeers: prefs.pinnedPeers.filter((id) => id !== peerAccountId),
    });
    return { ok: true, pinned: false };
  }
  if (prefs.pinnedPeers.length >= DM_MAX_PINNED_PEERS) {
    return {
      ok: false,
      pinned: false,
      error: `ปักหมุดได้สูงสุด ${DM_MAX_PINNED_PEERS} คน กรุณาเลิกปักหมุดแชตอื่นก่อน`,
    };
  }
  saveDmInboxPrefs(accountId, {
    ...prefs,
    pinnedPeers: [...prefs.pinnedPeers, peerAccountId],
  });
  return { ok: true, pinned: true };
}

export function hideDmThread(accountId: string, peerAccountId: string): void {
  if (!accountId || !peerAccountId) return;
  const threadId = getDmThreadId(accountId, peerAccountId);
  const all = listAllDirectMessages();
  const next = all.filter((m) => m.threadId !== threadId);
  writeDirectMessages(next);
  const prefs = getDmInboxPrefs(accountId);
  const hideAt = Date.now();
  saveDmInboxPrefs(accountId, {
    pinnedPeers: prefs.pinnedPeers.filter((id) => id !== peerAccountId),
    archivedPeers: prefs.archivedPeers.filter((id) => id !== peerAccountId),
    hiddenThreads: {
      ...prefs.hiddenThreads,
      [threadId]: hideAt,
    },
  });
  // Also mark read so hidden history won't count as unread
  markDmThreadRead(accountId, peerAccountId);
  emitDmUpdated();
}

export function isDmMessageUnreadFor(
  msg: DirectMessage,
  accountId: string,
  readMap?: Record<string, number>
): boolean {
  if (!accountId) return false;
  if (msg.senderAccountId === accountId) return false;
  if (msg.recipientAccountId !== accountId) return false;
  if (msg.sendStatus === 'failed' || msg.sendStatus === 'sending') return false;
  if (typeof msg.readAtMs === 'number' && msg.readAtMs > 0) return false;
  const reads = readMap ?? readLastReadMap(accountId);
  const lastRead = reads[msg.threadId] ?? 0;
  return msg.createdAtMs > lastRead;
}

export function markDmThreadRead(accountId: string, peerAccountId: string): void {
  if (!accountId || !peerAccountId) return;
  const threadId = getDmThreadId(accountId, peerAccountId);
  const all = listAllDirectMessages();
  const maxThreadMs = all.reduce(
    (max, m) => (m.threadId === threadId && m.createdAtMs > max ? m.createdAtMs : max),
    0
  );
  const nextMap = { ...readLastReadMap(accountId) };
  const nowMs = Math.max(Date.now(), maxThreadMs, nextMap[threadId] ?? 0);
  nextMap[threadId] = nowMs;
  const raw = JSON.stringify(nextMap);
  cachedLastReadByAccount.set(accountId, { raw, map: nextMap });
  try {
    localStorage.setItem(`${DM_READS_PREFIX}${accountId}`, raw);
  } catch {
    // Ignore storage errors
  }

  const newlyReadIds: string[] = [];
  let updatedAny = false;
  const next = all.map((m) => {
    if (
      m.threadId === threadId &&
      m.recipientAccountId === accountId &&
      !m.readAtMs &&
      m.sendStatus !== 'failed' &&
      m.sendStatus !== 'sending'
    ) {
      newlyReadIds.push(m.id);
      updatedAny = true;
      return { ...m, readAtMs: nowMs };
    }
    return m;
  });

  if (updatedAny) {
    writeDirectMessages(next);
    void markDirectMessagesReadInCloud(newlyReadIds, nowMs);
  } else {
    emitDmUpdated();
  }
}

export function listThreadMessages(accountId: string, peerAccountId: string): DirectMessage[] {
  const threadId = getDmThreadId(accountId, peerAccountId);
  const prefs = getDmInboxPrefs(accountId);
  const hiddenAt = prefs.hiddenThreads[threadId] ?? 0;
  return listAllDirectMessages()
    .filter((m) => m.threadId === threadId && m.createdAtMs > hiddenAt)
    .sort((a, b) => a.createdAtMs - b.createdAtMs);
}

export function listDmThreads(
  accountId: string,
  options?: { includeArchived?: boolean }
): DmThreadSummary[] {
  const all = listAllDirectMessages();
  const readMap = readLastReadMap(accountId);
  const prefs = getDmInboxPrefs(accountId);
  const archivedSet = new Set(prefs.archivedPeers);
  const pinOrder = new Map<string, number>();
  prefs.pinnedPeers.forEach((id, idx) => pinOrder.set(id, idx));
  const byThread = new Map<string, DmThreadSummary>();

  for (const msg of all) {
    if (msg.senderAccountId !== accountId && msg.recipientAccountId !== accountId) {
      continue;
    }
    const hiddenAt = prefs.hiddenThreads[msg.threadId] ?? 0;
    if (msg.createdAtMs <= hiddenAt) {
      continue;
    }
    const peerAccountId =
      msg.senderAccountId === accountId ? msg.recipientAccountId : msg.senderAccountId;
    if (!options?.includeArchived && archivedSet.has(peerAccountId)) {
      continue;
    }
    const isUnread = isDmMessageUnreadFor(msg, accountId, readMap);

    const existing = byThread.get(msg.threadId);
    if (!existing) {
      byThread.set(msg.threadId, {
        threadId: msg.threadId,
        peerAccountId,
        lastMessage: msg,
        unreadCount: isUnread ? 1 : 0,
        isPinned: pinOrder.has(peerAccountId),
      });
    } else {
      if (msg.createdAtMs >= existing.lastMessage.createdAtMs) {
        existing.lastMessage = msg;
      }
      if (isUnread) {
        existing.unreadCount += 1;
      }
    }
  }

  return Array.from(byThread.values()).sort((a, b) => {
    const pinA = pinOrder.has(a.peerAccountId) ? pinOrder.get(a.peerAccountId)! : Infinity;
    const pinB = pinOrder.has(b.peerAccountId) ? pinOrder.get(b.peerAccountId)! : Infinity;
    if (pinA !== pinB) return pinA - pinB;
    return b.lastMessage.createdAtMs - a.lastMessage.createdAtMs;
  });
}

export function listArchivedDmThreads(accountId: string): DmThreadSummary[] {
  const archivedSet = new Set(getDmInboxPrefs(accountId).archivedPeers);
  if (archivedSet.size === 0) return [];
  return listDmThreads(accountId, { includeArchived: true }).filter((t) =>
    archivedSet.has(t.peerAccountId)
  );
}

export function getTotalUnreadDmCount(accountId: string): number {
  return listDmThreads(accountId).reduce((sum, t) => sum + t.unreadCount, 0);
}

export function buildProfileDmCard(targetAccount: BenchamaAccount): DmProfileCard {
  const displayName = (targetAccount.profile.displayName || targetAccount.handle).slice(0, 60);
  return {
    kind: 'profile',
    targetAccountId: targetAccount.id,
    displayName,
    handle: targetAccount.handle.slice(0, 40),
    classroom: formatClassLabel(targetAccount.profile, targetAccount.handle).slice(0, 40),
    bio: (targetAccount.profile.bio || '').slice(0, 180),
    starCount: getProfileStarCount(targetAccount.id),
    cardFoil: resolveCardFoil(targetAccount.profile.cardFoil),
    cardTexture: resolveCardTexture(targetAccount.profile.cardTexture),
    cardStyle: resolveCardStyle(targetAccount.profile.cardStyle),
  };
}

export function buildStarsDmCard(targetAccount: BenchamaAccount): DmStarsCard {
  const displayName = (targetAccount.profile.displayName || targetAccount.handle).slice(0, 60);
  return {
    kind: 'stars',
    targetAccountId: targetAccount.id,
    displayName,
    handle: targetAccount.handle.slice(0, 40),
    classroom: formatClassLabel(targetAccount.profile, targetAccount.handle).slice(0, 40),
    starCount: getProfileStarCount(targetAccount.id),
    cardFoil: resolveCardFoil(targetAccount.profile.cardFoil),
  };
}

export function buildAttendanceDmCard(account: BenchamaAccount): DmAttendanceCard {
  const today = getTodayAttendance(account.id);
  const displayName = (account.profile.displayName || account.handle).slice(0, 60);
  return {
    kind: 'attendance',
    targetAccountId: account.id,
    displayName,
    handle: account.handle.slice(0, 40),
    dateKey: today?.dateKey || getTodayDateKey(),
    status: today?.status ?? 'unmarked',
    reason: (today?.reason || '').slice(0, 200),
    updatedAt: today?.updatedAt ?? null,
  };
}

export function buildNextClassDmCard(account: BenchamaAccount): DmNextClassCard {
  const displayName = (account.profile.displayName || account.handle).slice(0, 60);
  const schedules = getAccountSchedules(account.id);
  const entries = schedules.classSchedule?.entries ?? [];
  const active = getActiveScheduleDisplay(entries);

  if (!active) {
    return {
      kind: 'nextClass',
      targetAccountId: account.id,
      displayName,
      handle: account.handle.slice(0, 40),
      state: 'empty',
      kindLabel: 'ตารางเรียน',
      subject: 'ยังไม่มีตารางเรียน',
      startTime: '',
      endTime: '',
      room: '',
      teacher: '',
      period: null,
      dayLabel: '',
    };
  }

  const slot =
    active.current.status === 'ongoing' &&
    active.current.kind === 'class' &&
    active.next &&
    active.next.kind === 'class'
      ? active.current
      : active.current.kind === 'lunch' && active.next
        ? active.next
        : active.current;

  const isDismissed = slot.kind === 'dismissed';
  const state: DmNextClassCard['state'] = isDismissed
    ? 'dismissed'
    : slot.status === 'ongoing'
      ? 'ongoing'
      : 'upcoming';

  const kindLabel = isDismissed
    ? 'สถานะเรียน'
    : slot.kind === 'homeroom'
      ? 'กิจกรรมเช้า'
      : slot.kind === 'lunch'
        ? 'พักเบรก'
        : state === 'ongoing'
          ? 'กำลังเรียนอยู่'
          : 'คาบถัดไป';

  return {
    kind: 'nextClass',
    targetAccountId: account.id,
    displayName,
    handle: account.handle.slice(0, 40),
    state,
    kindLabel,
    subject: slot.subject.slice(0, 120),
    startTime: (slot.startTime || '').slice(0, 10),
    endTime: (slot.endTime || '').slice(0, 10),
    room: (slot.room || '').slice(0, 60),
    teacher: (slot.teacher || '').slice(0, 80),
    period: typeof slot.period === 'number' ? slot.period : null,
    dayLabel: (active.dayLabel || '').slice(0, 40),
  };
}

export function buildPostDmCard(params: {
  postId: string;
  authorAccountId: string;
  authorName: string;
  authorHandle: string;
  text: string;
  hasImage: boolean;
  hasFile: boolean;
  createdAt: string;
}): DmPostCard {
  return {
    kind: 'post',
    targetAccountId: params.authorAccountId,
    displayName: (params.authorName || params.authorHandle).slice(0, 60),
    handle: params.authorHandle.slice(0, 40),
    postId: params.postId,
    text: params.text.slice(0, 400),
    hasImage: params.hasImage,
    hasFile: params.hasFile,
    createdAt: params.createdAt,
  };
}

export function buildTaskDmCard(params: {
  taskId: string;
  authorAccountId: string;
  authorName: string;
  authorHandle: string;
  title: string;
  subject: string;
  description: string;
  assignedDate: string;
  dueDate: string;
}): DmTaskCard {
  return {
    kind: 'task',
    targetAccountId: params.authorAccountId,
    displayName: (params.authorName || params.authorHandle).slice(0, 60),
    handle: params.authorHandle.slice(0, 40),
    taskId: params.taskId,
    title: params.title.slice(0, 120),
    subject: params.subject.slice(0, 80),
    description: params.description.slice(0, 300),
    assignedDate: params.assignedDate,
    dueDate: params.dueDate,
  };
}

export function buildKnowledgeDmCard(params: {
  knowledgeId: string;
  authorAccountId: string;
  authorName: string;
  authorHandle: string;
  category: 'camp' | 'exam' | 'community';
  subType: 'camp' | 'exam';
  title: string;
  description: string;
  studyTrack?: string;
  applyPeriod?: string;
  createdAt: string;
}): DmKnowledgeCard {
  const safeHandle = (params.authorHandle || 'camp').slice(0, 40);
  return {
    kind: 'knowledge',
    targetAccountId: params.authorAccountId || 'camp',
    displayName: (params.authorName || safeHandle).slice(0, 60),
    handle: safeHandle,
    knowledgeId: params.knowledgeId,
    category: params.category,
    subType: params.subType,
    title: params.title.slice(0, 200),
    description: params.description.slice(0, 300),
    studyTrack: (params.studyTrack || '').slice(0, 120),
    applyPeriod: (params.applyPeriod || '').slice(0, 120),
    createdAt: params.createdAt,
  };
}

export function buildDmReplyRef(msg: DirectMessage, senderName: string): DmReplyRef {
  return {
    id: msg.id,
    senderAccountId: msg.senderAccountId,
    senderName: (senderName || 'ผู้ใช้').slice(0, 60),
    text: (msg.text || getDmPreviewText(msg)).trim().slice(0, 240),
    ...(msg.imageDataUrl && !isDmImageExpired(msg) ? { hasImage: true } : {}),
    ...(msg.fileAttachment ? { hasFile: true } : {}),
    ...(msg.voiceAttachment ? { hasVoice: true } : {}),
    ...(msg.sharedCard ? { sharedCardKind: msg.sharedCard.kind } : {}),
  };
}

export async function sendDirectMessage(params: {
  senderAccountId: string;
  recipientAccountId: string;
  text: string;
  imageDataUrl?: string | null;
  fileAttachment?: DmFileAttachment | null;
  voiceAttachment?: DmVoiceAttachment | null;
  sharedCard?: DmSharedCard | null;
  replyTo?: DmReplyRef | null;
  isSystem?: boolean;
}): Promise<DirectMessage | null> {
  const { senderAccountId, recipientAccountId } = params;
  if (!senderAccountId || !recipientAccountId || senderAccountId === recipientAccountId) {
    return null;
  }
  if (
    !params.isSystem &&
    (isBlockedByMe(senderAccountId, recipientAccountId) ||
      isBlockedByTarget(senderAccountId, recipientAccountId))
  ) {
    return null;
  }
  const text = params.text.trim().slice(0, 2000);
  const imageDataUrl = params.imageDataUrl ?? null;
  const fileAttachment = params.fileAttachment ?? null;
  const voiceAttachment = params.voiceAttachment ?? null;
  const sharedCard = params.sharedCard ?? null;
  const replyTo = params.replyTo ?? null;

  if (!text && !imageDataUrl && !fileAttachment && !voiceAttachment && !sharedCard) {
    return null;
  }

  const nowMs = Date.now();
  const rand = Math.random().toString(36).slice(2, 8);
  const msg: DirectMessage = {
    id: `dm_${nowMs}_${rand}`,
    threadId: getDmThreadId(senderAccountId, recipientAccountId),
    senderAccountId,
    recipientAccountId,
    text,
    imageDataUrl,
    fileAttachment,
    voiceAttachment,
    sharedCard,
    ...(replyTo ? { replyTo } : {}),
    reactions: [],
    readAtMs: null,
    sendStatus: 'sending',
    ...(params.isSystem ? { isSystem: true } : {}),
    createdAt: new Date(nowMs).toISOString(),
    createdAtMs: nowMs,
  };

  const next = [...listAllDirectMessages(), msg];
  writeDirectMessages(next);
  markDmThreadRead(senderAccountId, recipientAccountId);

  void pushDirectMessageToCloud(msg).then((ok) => {
    const current = listAllDirectMessages();
    const idx = current.findIndex((m) => m.id === msg.id);
    if (idx === -1) return; // User canceled sending
    const updated = [...current];
    updated[idx] = {
      ...updated[idx],
      sendStatus: ok ? 'sent' : 'failed',
    };
    writeDirectMessages(updated);
  });

  return msg;
}

export function sendDmSystemMessage(
  senderAccountId: string,
  recipientAccountId: string,
  text: string
): Promise<DirectMessage | null> {
  return sendDirectMessage({
    senderAccountId,
    recipientAccountId,
    text,
    isSystem: true,
  });
}

export async function retryDirectMessage(messageId: string): Promise<boolean> {
  const all = listAllDirectMessages();
  const idx = all.findIndex((m) => m.id === messageId);
  if (idx === -1) return false;
  const target = all[idx];
  const sendingMsg: DirectMessage = { ...target, sendStatus: 'sending' };
  const next = [...all];
  next[idx] = sendingMsg;
  writeDirectMessages(next);

  const ok = await pushDirectMessageToCloud(sendingMsg);
  const latest = listAllDirectMessages();
  const latestIdx = latest.findIndex((m) => m.id === messageId);
  if (latestIdx === -1) return false;
  const finalized = [...latest];
  finalized[latestIdx] = {
    ...finalized[latestIdx],
    sendStatus: ok ? 'sent' : 'failed',
  };
  writeDirectMessages(finalized);
  return ok;
}

export function cancelDirectMessage(messageId: string): void {
  const all = listAllDirectMessages();
  const next = all.filter((m) => m.id !== messageId);
  if (next.length !== all.length) {
    writeDirectMessages(next);
  }
}

export function canEditDirectMessage(
  msg: DirectMessage,
  accountId: string,
  nowMs = Date.now()
): boolean {
  if (!accountId || msg.senderAccountId !== accountId) return false;
  if (msg.isSystem || msg.sharedCard || msg.voiceAttachment) return false;
  if (!msg.text.trim()) return false;
  if (msg.sendStatus === 'failed' || msg.sendStatus === 'sending') return false;
  return nowMs - msg.createdAtMs <= DM_DELETE_WINDOW_MS;
}

export async function editDirectMessage(
  messageId: string,
  accountId: string,
  newText: string
): Promise<{ ok: boolean; error?: string }> {
  const clean = newText.trim().slice(0, 2000);
  if (!clean) {
    return { ok: false, error: 'ข้อความต้องไม่ว่างเปล่า' };
  }
  const all = listAllDirectMessages();
  const idx = all.findIndex((m) => m.id === messageId);
  if (idx === -1) return { ok: false, error: 'ไม่พบข้อความนี้' };
  const target = all[idx];
  if (target.senderAccountId !== accountId) {
    return { ok: false, error: 'แก้ไขได้เฉพาะข้อความของตนเอง' };
  }
  if (!canEditDirectMessage(target, accountId)) {
    return { ok: false, error: 'เกินเวลา 3 ชั่วโมงแล้ว ไม่สามารถแก้ไขข้อความได้' };
  }
  if (clean === target.text.trim()) {
    return { ok: true };
  }
  const editedAt = new Date().toISOString();
  const next = [...all];
  next[idx] = { ...target, text: clean, editedAt };
  writeDirectMessages(next);
  const ok = await updateDirectMessageTextInCloud(
    messageId,
    target.threadId,
    clean,
    editedAt
  );
  if (!ok) {
    return { ok: false, error: 'แก้ไขข้อความไม่สำเร็จ กรุณาลองใหม่' };
  }
  return { ok: true };
}

export function canDeleteDirectMessage(
  msg: DirectMessage,
  accountId: string,
  nowMs = Date.now()
): boolean {
  if (!accountId || msg.senderAccountId !== accountId) return false;
  if (msg.sendStatus === 'failed' || msg.sendStatus === 'sending') return true;
  return nowMs - msg.createdAtMs <= DM_DELETE_WINDOW_MS;
}

export async function deleteDirectMessage(
  messageId: string,
  accountId: string
): Promise<{ ok: boolean; error?: string }> {
  const all = listAllDirectMessages();
  const target = all.find((m) => m.id === messageId);
  if (!target) return { ok: false, error: 'ไม่พบข้อความนี้' };
  if (target.senderAccountId !== accountId) {
    return { ok: false, error: 'ลบได้เฉพาะข้อความของตนเอง' };
  }
  if (!canDeleteDirectMessage(target, accountId)) {
    return { ok: false, error: 'เกินเวลา 3 ชั่วโมงแล้ว ไม่สามารถลบข้อความได้' };
  }

  const next = all.filter((m) => m.id !== messageId);
  writeDirectMessages(next);
  if (target.sendStatus === 'failed' || target.sendStatus === 'sending') {
    return { ok: true };
  }
  const ok = await deleteDirectMessageFromCloud(messageId);
  if (!ok) {
    return { ok: false, error: 'ลบจากระบบไม่สำเร็จ กรุณาลองใหม่' };
  }
  return { ok: true };
}

export function toggleDirectMessageReaction(
  messageId: string,
  accountId: string,
  emoji: string
): DirectMessage[] {
  const all = listAllDirectMessages();
  const idx = all.findIndex((m) => m.id === messageId);
  if (idx === -1) return all;

  const current = all[idx];
  const nextReactions = toggleEmojiInList(current.reactions, accountId, emoji).slice(0, 50);
  const updated: DirectMessage = {
    ...current,
    reactions: nextReactions,
  };
  const next = [...all];
  next[idx] = updated;
  writeDirectMessages(next);
  void updateDirectMessageReactionsInCloud(messageId, nextReactions);
  return next;
}

export function getDmPreviewText(msg: DirectMessage): string {
  if (msg.isSystem && msg.text.trim()) {
    return msg.text.trim();
  }
  if (msg.sharedCard) {
    const c = msg.sharedCard;
    if (c.kind === 'profile') {
      return `การ์ดโปรไฟล์ · ${c.displayName}`;
    }
    if (c.kind === 'stars') {
      return `การ์ดดาว · ${c.starCount} ดาว`;
    }
    if (c.kind === 'attendance') {
      return c.status === 'unmarked'
        ? 'วันนี้: ยังไม่เช็กชื่อ'
        : `วันนี้: ${ATTENDANCE_META[c.status].label}`;
    }
    if (c.kind === 'nextClass') {
      return c.state === 'empty'
        ? 'ยังไม่มีตารางเรียน'
        : `${c.kindLabel}: ${c.subject}`;
    }
    if (c.kind === 'post') {
      return `แชร์โพสต์: ${c.text.slice(0, 60) || 'โพสต์'}`;
    }
    if (c.kind === 'task') {
      return `แชร์งาน: ${c.title || 'รายการงาน'}`;
    }
    if (c.kind === 'mention') {
      const label =
        c.sourceType === 'task'
          ? 'งาน'
          : c.sourceType === 'comment'
            ? 'ความคิดเห็น'
            : 'โพสต์';
      return `แท็กคุณใน${label}: ${c.excerpt.slice(0, 50)}`;
    }
    if (c.kind === 'news') {
      return `แชร์ข่าว: ${c.title.slice(0, 60) || c.sourceLabel}`;
    }
    if (c.kind === 'knowledge') {
      const kindWord = c.category === 'exam' || c.subType === 'exam' ? 'คลังข้อสอบ' : 'ค่าย';
      return `แชร์${kindWord}: ${c.title.slice(0, 60) || 'ข้อมูลเรียนรู้'}`;
    }
  }
  if (msg.text.trim()) return msg.text.trim();
  if (msg.voiceAttachment) return 'คลิปเสียง';
  if (isDmImageExpired(msg)) return 'ไฟล์หมดอายุ';
  if (msg.imageDataUrl) return 'รูปภาพ';
  if (msg.fileAttachment) return `ไฟล์: ${msg.fileAttachment.name}`;
  return '';
}

export function formatDmFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function readDmFileAsDataUrl(file: File): Promise<DmFileAttachment> {
  if (file.size > DM_MAX_FILE_BYTES) {
    return Promise.reject(
      new Error('ไฟล์มีขนาดใหญ่เกิน 500 KB กรุณาเลือกไฟล์ที่เล็กลง')
    );
  }
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('ไม่สามารถอ่านไฟล์ได้'));
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      const head = dataUrl.slice(0, 64).toLowerCase();
      if (
        !dataUrl.startsWith('data:') ||
        head.startsWith('data:text/html') ||
        head.startsWith('data:application/xhtml') ||
        head.startsWith('data:image/svg') ||
        head.startsWith('data:text/javascript') ||
        head.startsWith('data:application/javascript')
      ) {
        reject(new Error('ไม่รองรับไฟล์ประเภทนี้อัพโหลดเพื่อความปลอดภัย'));
        return;
      }
      resolve({
        name: file.name.slice(0, 200),
        mimeType: (file.type || 'application/octet-stream').slice(0, 120),
        size: file.size,
        dataUrl,
      });
    };
    reader.readAsDataURL(file);
  });
}

export function useDmUnreadCount(accountId: string): number {
  const [count, setCount] = useState<number>(() =>
    getTotalUnreadDmCount(accountId)
  );
  useEffect(() => {
    setCount(getTotalUnreadDmCount(accountId));
    const sync = () => setCount(getTotalUnreadDmCount(accountId));
    window.addEventListener(DATA_EVENTS.directMessages, sync);
    return () => window.removeEventListener(DATA_EVENTS.directMessages, sync);
  }, [accountId]);
  return count;
}
