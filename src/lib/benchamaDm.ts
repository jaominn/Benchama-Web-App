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
  expireDirectMessageImageInCloud,
  markDirectMessagesReadInCloud,
  pushDirectMessageToCloud,
  updateDirectMessageReactionsInCloud,
} from './benchamaCloudSync';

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

export type DmSharedCard =
  | DmAttendanceCard
  | DmProfileCard
  | DmNextClassCard
  | DmStarsCard;

export type DmSendStatus = 'sending' | 'sent' | 'failed';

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
  reactions?: EmojiReaction[];
  readAtMs?: number | null;
  sendStatus?: DmSendStatus;
  createdAt: string;
  createdAtMs: number;
}

export const DM_IMAGE_EXPIRE_MS = 3 * 24 * 60 * 60 * 1000; // 3 days

export type DmThemePresetId =
  | 'default'
  | 'sky'
  | 'mint'
  | 'lavender'
  | 'peach'
  | 'butter'
  | 'night'
  | 'custom';

export interface DmThemePreset {
  id: Exclude<DmThemePresetId, 'custom'>;
  label: string;
  accent: string;
  accentDark: string;
  bgCss: string;
  swatchCss: string;
  isDark?: boolean;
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
    bgCss: 'linear-gradient(160deg, #eff8ff 0%, #e0f2fe 52%, #dbeafe 100%)',
    swatchCss: 'linear-gradient(135deg, #7dd3fc 0%, #0284c7 100%)',
  },
  {
    id: 'mint',
    label: 'มิ้นต์',
    accent: '#0d9488',
    accentDark: '#0f766e',
    bgCss: 'linear-gradient(160deg, #f0fdfa 0%, #ccfbf1 55%, #ecfdf5 100%)',
    swatchCss: 'linear-gradient(135deg, #5eead4 0%, #0d9488 100%)',
  },
  {
    id: 'lavender',
    label: 'ลาเวนเดอร์',
    accent: '#7c3aed',
    accentDark: '#6d28d9',
    bgCss: 'linear-gradient(160deg, #faf5ff 0%, #ede9fe 55%, #e0e7ff 100%)',
    swatchCss: 'linear-gradient(135deg, #c4b5fd 0%, #7c3aed 100%)',
  },
  {
    id: 'peach',
    label: 'พีช',
    accent: '#ea580c',
    accentDark: '#c2410c',
    bgCss: 'linear-gradient(160deg, #fff7ed 0%, #ffedd5 55%, #ffe4e6 100%)',
    swatchCss: 'linear-gradient(135deg, #fdba74 0%, #f43f5e 100%)',
  },
  {
    id: 'butter',
    label: 'ครีมเหลือง',
    accent: '#ca8a04',
    accentDark: '#a16207',
    bgCss: 'linear-gradient(160deg, #fefce8 0%, #fef9c3 55%, #fffbeb 100%)',
    swatchCss: 'linear-gradient(135deg, #fde047 0%, #ca8a04 100%)',
  },
  {
    id: 'night',
    label: 'กลางคืน',
    accent: '#3b82f6',
    accentDark: '#2563eb',
    bgCss: 'linear-gradient(160deg, #0f172a 0%, #1e293b 55%, #0f172a 100%)',
    swatchCss: 'linear-gradient(135deg, #334155 0%, #0f172a 100%)',
    isDark: true,
  },
];

export interface DmThreadTheme {
  presetId: DmThemePresetId;
  accentColor: string | null;
  bgImageDataUrl: string | null;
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
}

export const DM_MAX_FILE_BYTES = 500 * 1024; // 500 KB raw (~667 KB base64)
export const DM_MAX_VOICE_BASE64_LEN = 700_000;
export const DM_MAX_VOICE_SECONDS = 45;

const DM_STORAGE_KEY = 'benchamaid_direct_messages_v1';
const DM_READS_PREFIX = 'benchamaid_dm_reads_v1_';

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
      cachedDmRaw = null;
      cachedDmList = [];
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
    return [];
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
    .map((m) => ({ ...m, sendStatus: 'sent' as const }));

  const cloudIds = new Set(validCloud.map((m) => m.id));
  const pendingLocal = listAllDirectMessages().filter(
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

function readLastReadMap(accountId: string): Record<string, number> {
  try {
    const raw = localStorage.getItem(`${DM_READS_PREFIX}${accountId}`);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, number>) : {};
  } catch {
    return {};
  }
}

export function markDmThreadRead(accountId: string, peerAccountId: string): void {
  if (!accountId || !peerAccountId) return;
  const threadId = getDmThreadId(accountId, peerAccountId);
  const nowMs = Date.now();
  const map = readLastReadMap(accountId);
  map[threadId] = nowMs;
  try {
    localStorage.setItem(`${DM_READS_PREFIX}${accountId}`, JSON.stringify(map));
  } catch {
    // Ignore storage errors
  }

  const all = listAllDirectMessages();
  const newlyReadIds: string[] = [];
  let updatedAny = false;
  const next = all.map((m) => {
    if (
      m.threadId === threadId &&
      m.recipientAccountId === accountId &&
      m.senderAccountId === peerAccountId &&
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
  return listAllDirectMessages()
    .filter((m) => m.threadId === threadId)
    .sort((a, b) => a.createdAtMs - b.createdAtMs);
}

export function listDmThreads(accountId: string): DmThreadSummary[] {
  const all = listAllDirectMessages();
  const readMap = readLastReadMap(accountId);
  const byThread = new Map<string, DmThreadSummary>();

  for (const msg of all) {
    if (msg.senderAccountId !== accountId && msg.recipientAccountId !== accountId) {
      continue;
    }
    const peerAccountId =
      msg.senderAccountId === accountId ? msg.recipientAccountId : msg.senderAccountId;
    const isUnread =
      msg.recipientAccountId === accountId &&
      msg.createdAtMs > (readMap[msg.threadId] ?? 0);

    const existing = byThread.get(msg.threadId);
    if (!existing) {
      byThread.set(msg.threadId, {
        threadId: msg.threadId,
        peerAccountId,
        lastMessage: msg,
        unreadCount: isUnread ? 1 : 0,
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

  return Array.from(byThread.values()).sort(
    (a, b) => b.lastMessage.createdAtMs - a.lastMessage.createdAtMs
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

export async function sendDirectMessage(params: {
  senderAccountId: string;
  recipientAccountId: string;
  text: string;
  imageDataUrl?: string | null;
  fileAttachment?: DmFileAttachment | null;
  voiceAttachment?: DmVoiceAttachment | null;
  sharedCard?: DmSharedCard | null;
}): Promise<DirectMessage | null> {
  const { senderAccountId, recipientAccountId } = params;
  if (!senderAccountId || !recipientAccountId || senderAccountId === recipientAccountId) {
    return null;
  }
  const text = params.text.trim().slice(0, 2000);
  const imageDataUrl = params.imageDataUrl ?? null;
  const fileAttachment = params.fileAttachment ?? null;
  const voiceAttachment = params.voiceAttachment ?? null;
  const sharedCard = params.sharedCard ?? null;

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
    reactions: [],
    readAtMs: null,
    sendStatus: 'sending',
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
      if (!dataUrl.startsWith('data:')) {
        reject(new Error('ไม่สามารถอ่านไฟล์ได้'));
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
