import {
  findAccountByHandle,
  formatClassLabel,
  formatRoomSyncCode,
  getAccountGrantedBadges,
  isValidBadgeType,
  resolveAccountBadge,
  BENCHAMA_EMBLEM_URL,
  type AccountBadgeType,
  type BenchamaAccount,
} from './benchamaAuth';
import {
  ATTENDANCE_META,
  formatThaiTime,
  type AttendanceRecord,
  type AttendanceStatus,
} from './benchamaData';
import {
  getAppThemeMeta,
  resolveAppTheme,
  resolveCardFoil,
  resolveCardStyle,
  resolveCardTexture,
  type AppThemeId,
  type CardFoilId,
  type CardStyleId,
  type CardTextureId,
} from './benchamaTheme';
import {
  fetchSharedCardFromCloud,
  pushSharedCardToCloud,
  subscribeSharedCardFromCloud,
} from './benchamaCloudSync';
import { getProfileStarCount } from './benchamaStars';

export interface PublicCardSnapshot {
  handle: string;
  displayName: string;
  gradeLevel: string;
  room: string;
  classroom: string;
  birthday: string;
  studentId?: string;
  showStudentIdOnCard?: boolean;
  bio: string;
  avatarDataUrl: string | null;
  cardBgDataUrl: string | null;
  cardBackBgDataUrl: string | null;
  appTheme: AppThemeId;
  cardFoil: CardFoilId;
  cardTexture: CardTextureId;
  cardStyle: CardStyleId;
  shareBgMode?: ShareBgMode;
  shareBgDataUrl?: string | null;
  customSyncCode?: string;
  customButtonLabel?: string;
  customButtonUrl?: string;
  badgeType?: AccountBadgeType | 'none' | null;
  grantedBadges?: AccountBadgeType[];
  showBadge?: boolean;
  accountId?: string;
  starCount?: number;
  todayStatus: AttendanceStatus | null;
  todayUpdatedAt: string | null;
}

const VALID_SHARE_BG_MODES = new Set<ShareBgMode>([
  'gradient',
  'pastel',
  'dark',
  'transparent',
  'custom',
]);

export function resolveShareBgMode(value?: string | null): ShareBgMode {
  return value && VALID_SHARE_BG_MODES.has(value as ShareBgMode)
    ? (value as ShareBgMode)
    : 'gradient';
}

export interface FoilPalette {
  baseA: string;
  baseB: string;
  baseC: string;
  bgStops: [string, string, string, string];
  rimStops: [string, string, string, string];
  accent: string;
}

export const FOIL_PALETTES: Record<CardFoilId, FoilPalette> = {
  aurora: {
    baseA: '#d2e8ff',
    baseB: '#f4e6ff',
    baseC: '#e7fff8',
    bgStops: ['#6ec4ff', '#d6a4ff', '#ffe29a', '#8cf0d2'],
    rimStops: ['#6dc8ff', '#f49be6', '#ffe480', '#79f2cc'],
    accent: '#2d86f2',
  },
  ocean: {
    baseA: '#cceeff',
    baseB: '#e2efff',
    baseC: '#d9faff',
    bgStops: ['#38bdf8', '#60a5fa', '#bae6fd', '#22d3ee'],
    rimStops: ['#38bdf8', '#93c5fd', '#e0f2fe', '#22d3ee'],
    accent: '#0284c7',
  },
  sakura: {
    baseA: '#ffe0ec',
    baseB: '#f3e4ff',
    baseC: '#fff1f5',
    bgStops: ['#fb7185', '#f9a8d4', '#e9d5ff', '#fecdd3'],
    rimStops: ['#fb7185', '#f472b6', '#d8b4fe', '#fda4af'],
    accent: '#db2777',
  },
  gold: {
    baseA: '#fff0be',
    baseB: '#fff7dc',
    baseC: '#ffe8b0',
    bgStops: ['#f59e0b', '#fcd34d', '#fef3c7', '#fb923c'],
    rimStops: ['#f59e0b', '#fde68a', '#fff7ed', '#fbbf24'],
    accent: '#b45309',
  },
  emerald: {
    baseA: '#cbf7e6',
    baseB: '#dcfbf4',
    baseC: '#d0f4ff',
    bgStops: ['#10b981', '#6ee7b7', '#99f6e4', '#38bdf8'],
    rimStops: ['#10b981', '#6ee7b7', '#99f6e4', '#2dd4bf'],
    accent: '#059669',
  },
  lavender: {
    baseA: '#e7e0ff',
    baseB: '#f6e7ff',
    baseC: '#dff1ff',
    bgStops: ['#8b5cf6', '#c4b5fd', '#f5d0fe', '#93c5fd'],
    rimStops: ['#a78bfa', '#f0abfc', '#bae6fd', '#c4b5fd'],
    accent: '#6d28d9',
  },
  sunset: {
    baseA: '#ffedd5',
    baseB: '#ffe4ec',
    baseC: '#fff5cc',
    bgStops: ['#fb923c', '#fb7185', '#fde68a', '#f9a8d4'],
    rimStops: ['#fb923c', '#fb7185', '#fde68a', '#f9a8d4'],
    accent: '#ea580c',
  },
  silver: {
    baseA: '#e8eef5',
    baseB: '#f8fafc',
    baseC: '#e2ecf9',
    bgStops: ['#94a3b8', '#cbd5e1', '#dbeafe', '#f1f5f9'],
    rimStops: ['#94a3b8', '#f8fafc', '#bfdbfe', '#cbd5e1'],
    accent: '#475569',
  },
  teal: {
    baseA: '#cffaf5',
    baseB: '#dcf6ff',
    baseC: '#e0fff8',
    bgStops: ['#14b8a6', '#5eead4', '#7dd3fc', '#ccfbf1'],
    rimStops: ['#14b8a6', '#67e8f9', '#ccfbf1', '#38bdf8'],
    accent: '#0f766e',
  },
  coral: {
    baseA: '#ffe1e6',
    baseB: '#ffebde',
    baseC: '#ffe4f1',
    bgStops: ['#f43f5e', '#fdba74', '#fecdd3', '#ec4899'],
    rimStops: ['#f43f5e', '#fdba74', '#ffe4e6', '#ec4899'],
    accent: '#e11d48',
  },
  hologram: {
    baseA: '#dbeafe',
    baseB: '#fef9c3',
    baseC: '#fce7f3',
    bgStops: ['#1d4ed8', '#38bdf8', '#facc15', '#f472b6'],
    rimStops: ['#1d4ed8', '#38bdf8', '#facc15', '#818cf8'],
    accent: '#1d4ed8',
  },
  velvet: {
    baseA: '#e2e8f0',
    baseB: '#cbd5e1',
    baseC: '#f1f5f9',
    bgStops: ['#0f172a', '#1e293b', '#334155', '#64748b'],
    rimStops: ['#334155', '#475569', '#94a3b8', '#0f172a'],
    accent: '#0f172a',
  },
  prism: {
    baseA: '#fef3c7',
    baseB: '#ffedd5',
    baseC: '#ffe4e6',
    bgStops: ['#b45309', '#f59e0b', '#fef08a', '#fb7185'],
    rimStops: ['#b45309', '#f59e0b', '#fef08a', '#f97316'],
    accent: '#b45309',
  },
};

export function buildPublicCardSnapshot(
  account: BenchamaAccount,
  todayRecord?: AttendanceRecord | null,
  shareBg?: ShareBgOptions
): PublicCardSnapshot {
  const mode = resolveShareBgMode(shareBg?.mode);
  const customUrl =
    mode === 'custom' && shareBg?.customBgDataUrl ? shareBg.customBgDataUrl : null;
  return {
    handle: account.handle,
    displayName: account.profile.displayName || account.handle,
    gradeLevel: account.profile.gradeLevel ?? '',
    room: account.profile.room ?? '',
    classroom: account.profile.classroom ?? '',
    birthday: '',
    studentId: '',
    showStudentIdOnCard: false,
    bio: account.profile.bio ?? '',
    avatarDataUrl: account.profile.avatarDataUrl ?? null,
    cardBgDataUrl: account.profile.cardBgDataUrl ?? null,
    cardBackBgDataUrl: account.profile.cardBackBgDataUrl ?? null,
    appTheme: resolveAppTheme(account.profile.appTheme),
    cardFoil: resolveCardFoil(account.profile.cardFoil),
    cardTexture: resolveCardTexture(account.profile.cardTexture),
    cardStyle: resolveCardStyle(account.profile.cardStyle),
    shareBgMode: mode,
    shareBgDataUrl: customUrl,
    customSyncCode: account.profile.customSyncCode ?? '',
    customButtonLabel: account.profile.customButtonLabel ?? '',
    customButtonUrl: account.profile.customButtonUrl ?? '',
    badgeType: account.profile.badgeType ?? null,
    grantedBadges: getAccountGrantedBadges(account),
    showBadge: account.profile.showBadge ?? true,
    accountId: account.id,
    starCount: getProfileStarCount(account.id),
    todayStatus: todayRecord?.status ?? null,
    todayUpdatedAt: todayRecord?.updatedAt ?? null,
  };
}

export function snapshotToAccount(snapshot: PublicCardSnapshot): {
  account: BenchamaAccount;
  todayRecord: AttendanceRecord | null;
} {
  const now = new Date().toISOString();
  const realLocal = findAccountByHandle(snapshot.handle);
  const resolvedId =
    snapshot.accountId && /^[a-zA-Z0-9_-]{3,128}$/.test(snapshot.accountId)
      ? snapshot.accountId
      : realLocal?.id ?? `shared_${snapshot.handle.toLowerCase()}`;
  const account: BenchamaAccount = {
    id: resolvedId,
    username: snapshot.handle.toLowerCase(),
    handle: snapshot.handle,
    salt: '',
    passwordHash: '',
    resetKeyHash: '',
    profileCompleted: true,
    profile: {
      displayName: snapshot.displayName || snapshot.handle,
      gradeLevel: snapshot.gradeLevel,
      room: snapshot.room,
      classroom: snapshot.classroom,
      birthday: '',
      studentId: '',
      showStudentIdOnCard: false,
      bio: snapshot.bio,
      avatarDataUrl:
        snapshot.avatarDataUrl ||
        findAccountByHandle(snapshot.handle)?.profile.avatarDataUrl ||
        null,
      cardBgDataUrl: snapshot.cardBgDataUrl,
      cardBackBgDataUrl: snapshot.cardBackBgDataUrl,
      appTheme: resolveAppTheme(snapshot.appTheme),
      cardFoil: resolveCardFoil(snapshot.cardFoil),
      cardTexture: resolveCardTexture(snapshot.cardTexture),
      cardStyle: resolveCardStyle(snapshot.cardStyle),
      customSyncCode: snapshot.customSyncCode ?? '',
      customButtonLabel: snapshot.customButtonLabel ?? '',
      customButtonUrl: snapshot.customButtonUrl ?? '',
      badgeType: snapshot.badgeType ?? null,
      grantedBadges: Array.isArray(snapshot.grantedBadges) ? snapshot.grantedBadges : [],
      showBadge: snapshot.showBadge ?? true,
    },
    createdAt: now,
    updatedAt: now,
  };
  const todayRecord: AttendanceRecord | null =
    snapshot.todayStatus && snapshot.todayUpdatedAt
      ? {
          id: `shared_att_${snapshot.handle.toLowerCase()}`,
          accountId: account.id,
          dateKey: snapshot.todayUpdatedAt.slice(0, 10),
          status: snapshot.todayStatus,
          reason: '',
          updatedAt: snapshot.todayUpdatedAt,
        }
      : null;
  return { account, todayRecord };
}

function encodeBase64Url(input: string): string {
  const bytes = new TextEncoder().encode(input);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function decodeBase64Url(input: string): string {
  const padLen = (4 - (input.length % 4)) % 4;
  const normalized =
    input.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat(padLen);
  const binary = atob(normalized);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new TextDecoder().decode(bytes);
}

const VALID_STATUSES: AttendanceStatus[] = [
  'present',
  'absent',
  'late',
  'holiday',
  'other',
];

function sanitizeSnapshot(raw: unknown): PublicCardSnapshot | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const handle = typeof obj.handle === 'string' ? obj.handle.trim().slice(0, 40) : '';
  if (!handle) return null;

  const safeDataUrl = (val: unknown, maxLen: number): string | null => {
    if (typeof val !== 'string') return null;
    if (!val.startsWith('data:image/')) return null;
    if (val.length > maxLen) return null;
    return val;
  };

  const rawStatus =
    typeof obj.todayStatus === 'string' ? (obj.todayStatus as AttendanceStatus) : null;
  const todayStatus =
    rawStatus && VALID_STATUSES.includes(rawStatus) ? rawStatus : null;

  return {
    handle,
    displayName:
      typeof obj.displayName === 'string'
        ? obj.displayName.trim().slice(0, 60) || handle
        : handle,
    gradeLevel:
      typeof obj.gradeLevel === 'string' ? obj.gradeLevel.trim().slice(0, 12) : '',
    room: typeof obj.room === 'string' ? obj.room.trim().slice(0, 12) : '',
    classroom:
      typeof obj.classroom === 'string' ? obj.classroom.trim().slice(0, 24) : '',
    birthday: '',
    studentId: '',
    showStudentIdOnCard: false,
    bio: typeof obj.bio === 'string' ? obj.bio.trim().slice(0, 200) : '',
    avatarDataUrl: safeDataUrl(obj.avatarDataUrl, 450_000),
    cardBgDataUrl: safeDataUrl(obj.cardBgDataUrl, 950_000),
    cardBackBgDataUrl: safeDataUrl(obj.cardBackBgDataUrl, 950_000),
    appTheme: resolveAppTheme(typeof obj.appTheme === 'string' ? obj.appTheme : null),
    cardFoil: resolveCardFoil(typeof obj.cardFoil === 'string' ? obj.cardFoil : null),
    cardTexture: resolveCardTexture(
      typeof obj.cardTexture === 'string' ? obj.cardTexture : null
    ),
    cardStyle: resolveCardStyle(
      typeof obj.cardStyle === 'string' ? obj.cardStyle : null
    ),
    shareBgMode: resolveShareBgMode(
      typeof obj.shareBgMode === 'string' ? obj.shareBgMode : null
    ),
    shareBgDataUrl:
      obj.shareBgMode === 'custom' ? safeDataUrl(obj.shareBgDataUrl, 950_000) : null,
    customSyncCode:
      typeof obj.customSyncCode === 'string' ? obj.customSyncCode.trim().slice(0, 32) : '',
    badgeType:
      obj.badgeType === 'none' || isValidBadgeType(obj.badgeType)
        ? obj.badgeType
        : null,
    grantedBadges: Array.isArray(obj.grantedBadges)
      ? obj.grantedBadges.filter((b): b is AccountBadgeType => isValidBadgeType(b))
      : [],
    showBadge: typeof obj.showBadge === 'boolean' ? obj.showBadge : true,
    ...(typeof obj.accountId === 'string' && /^[a-zA-Z0-9_-]{3,128}$/.test(obj.accountId)
      ? { accountId: obj.accountId }
      : {}),
    ...(typeof obj.starCount === 'number' && Number.isFinite(obj.starCount)
      ? { starCount: Math.min(1_000_000, Math.max(0, Math.round(obj.starCount))) }
      : {}),
    todayStatus,
    todayUpdatedAt:
      todayStatus && typeof obj.todayUpdatedAt === 'string'
        ? obj.todayUpdatedAt.slice(0, 40)
        : null,
  };
}

export function getShareParamFromLocation(): {
  code: string | null;
  inlinePayload: string | null;
  handle?: string | null;
} {
  if (typeof window === 'undefined') {
    return { code: null, inlinePayload: null, handle: null };
  }
  const params = new URLSearchParams(window.location.search);
  const code = params.get('card');
  const shortHandle = params.get('p');
  const hash = window.location.hash || '';
  const hashMatch = /#card=([A-Za-z0-9_-]+)/.exec(hash);
  return {
    code: code && /^[A-Za-z0-9_-]{6,32}$/.test(code) ? code : null,
    inlinePayload: hashMatch ? hashMatch[1] : null,
    handle: shortHandle ? shortHandle.replace(/^@+/, '').trim().slice(0, 40) : null,
  };
}

export function getSharedContentParamFromLocation(): {
  postId: string | null;
  taskId: string | null;
} {
  if (typeof window === 'undefined') {
    return { postId: null, taskId: null };
  }
  const params = new URLSearchParams(window.location.search);
  const rawPost = (params.get('q') ?? params.get('post'))?.trim() ?? '';
  const rawTask = (params.get('t') ?? params.get('task'))?.trim() ?? '';
  return {
    postId: rawPost ? rawPost.slice(0, 120) : null,
    taskId: rawTask ? rawTask.slice(0, 120) : null,
  };
}

export function buildPostShareUrl(postId: string): string {
  const q = encodeURIComponent(postId);
  if (typeof window === 'undefined') return `?q=${q}`;
  return `${window.location.origin}${window.location.pathname}?q=${q}`;
}

export function buildTaskShareUrl(taskId: string): string {
  const t = encodeURIComponent(taskId);
  if (typeof window === 'undefined') return `?t=${t}`;
  return `${window.location.origin}${window.location.pathname}?t=${t}`;
}

export function decodeInlineCardPayload(payload: string): PublicCardSnapshot | null {
  try {
    const parsed = JSON.parse(decodeBase64Url(payload)) as unknown;
    return sanitizeSnapshot(parsed);
  } catch {
    return null;
  }
}

export async function deriveShareCode(handle: string): Promise<string> {
  const input = `benchamaid:${handle.toLowerCase()}`;
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const digest = await crypto.subtle.digest(
      'SHA-256',
      new TextEncoder().encode(input)
    );
    const bytes = new Uint8Array(digest);
    let binary = '';
    for (let i = 0; i < bytes.length; i += 1) {
      binary += String.fromCharCode(bytes[i]);
    }
    return btoa(binary)
      .replace(/\+/g, '-')
      .replace(/\//g, '_')
      .replace(/=+$/g, '')
      .slice(0, 10);
  }
  let hash = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return `bm${(hash >>> 0).toString(36).padStart(8, '0')}`.slice(0, 10);
}

async function compactDataUrlForCloud(
  dataUrl: string | null | undefined,
  maxChars = 190_000
): Promise<string | null> {
  if (!dataUrl || !dataUrl.startsWith('data:image/')) return null;
  if (dataUrl.length <= maxChars) return dataUrl;
  try {
    const img = await loadImage(dataUrl);
    if (!img) return null;
    for (const [maxDim, quality] of [
      [760, 0.72],
      [620, 0.64],
      [480, 0.56],
    ] as const) {
      const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(img.width * scale));
      canvas.height = Math.max(1, Math.round(img.height * scale));
      const ctx = canvas.getContext('2d');
      if (!ctx) return null;
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      const out = canvas.toDataURL('image/jpeg', quality);
      if (out.length <= maxChars) return out;
    }
    return null;
  } catch {
    return null;
  }
}

export async function createShareLink(
  account: BenchamaAccount,
  todayRecord?: AttendanceRecord | null,
  shareBg?: ShareBgOptions
): Promise<string> {
  const rawSnapshot = buildPublicCardSnapshot(account, todayRecord, shareBg);
  const [compactAvatar, compactCardBg, compactCardBackBg, compactShareBg] =
    await Promise.all([
      compactDataUrlForCloud(rawSnapshot.avatarDataUrl, 160_000),
      compactDataUrlForCloud(rawSnapshot.cardBgDataUrl, 220_000),
      compactDataUrlForCloud(rawSnapshot.cardBackBgDataUrl, 220_000),
      rawSnapshot.shareBgMode === 'custom' && rawSnapshot.shareBgDataUrl
        ? compactDataUrlForCloud(rawSnapshot.shareBgDataUrl, 200_000)
        : Promise.resolve(null),
    ]);
  const snapshot: PublicCardSnapshot = {
    ...rawSnapshot,
    avatarDataUrl: compactAvatar,
    cardBgDataUrl: compactCardBg,
    cardBackBgDataUrl: compactCardBackBg,
    shareBgDataUrl: compactShareBg,
  };
  const baseUrl = `${window.location.origin}${window.location.pathname}`;

  try {
    const code = await deriveShareCode(snapshot.handle);
    const savedCloud = await pushSharedCardToCloud(code, snapshot);
    if (savedCloud) {
      return `${baseUrl}?p=${encodeURIComponent(snapshot.handle)}`;
    }
  } catch {
    // Fall back to server API below
  }

  try {
    const res = await fetch('/api/shared-cards', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(snapshot),
    });
    if (res.ok) {
      const data = (await res.json()) as { code?: string };
      if (typeof data.code === 'string' && /^[A-Za-z0-9_-]{6,32}$/.test(data.code)) {
        return `${baseUrl}?card=${encodeURIComponent(data.code)}`;
      }
    }
  } catch {
    // Fallback to inline encoded URL hash below
  }

  const compactSnapshot: Omit<
    PublicCardSnapshot,
    'avatarDataUrl' | 'cardBgDataUrl' | 'cardBackBgDataUrl' | 'shareBgDataUrl'
  > = {
    handle: snapshot.handle,
    displayName: snapshot.displayName,
    gradeLevel: snapshot.gradeLevel,
    room: snapshot.room,
    classroom: snapshot.classroom,
    birthday: '',
    studentId: '',
    showStudentIdOnCard: false,
    bio: snapshot.bio,
    appTheme: snapshot.appTheme,
    cardFoil: snapshot.cardFoil,
    cardTexture: snapshot.cardTexture,
    cardStyle: snapshot.cardStyle,
    shareBgMode: snapshot.shareBgMode === 'custom' ? 'gradient' : snapshot.shareBgMode,
    customSyncCode: snapshot.customSyncCode ?? '',
    badgeType: snapshot.badgeType ?? null,
    grantedBadges: snapshot.grantedBadges ?? [],
    showBadge: snapshot.showBadge ?? true,
    ...(snapshot.accountId ? { accountId: snapshot.accountId } : {}),
    ...(typeof snapshot.starCount === 'number' ? { starCount: snapshot.starCount } : {}),
    todayStatus: snapshot.todayStatus,
    todayUpdatedAt: snapshot.todayUpdatedAt,
  };
  return `${baseUrl}#card=${encodeBase64Url(JSON.stringify(compactSnapshot))}`;
}

export async function fetchSharedCard(
  code: string
): Promise<PublicCardSnapshot | null> {
  try {
    const cloudCard = await fetchSharedCardFromCloud(code);
    if (cloudCard) {
      return sanitizeSnapshot(cloudCard);
    }
  } catch {
    // Fall back to server API below
  }

  try {
    const res = await fetch(`/api/shared-cards/${encodeURIComponent(code)}`);
    if (!res.ok) return null;
    const data = (await res.json()) as { card?: unknown };
    return sanitizeSnapshot(data.card);
  } catch {
    return null;
  }
}

export function subscribeSharedCard(
  code: string,
  onUpdate: (card: PublicCardSnapshot | null) => void
): () => void {
  let active = true;
  let fallbackTried = false;

  const unsub = subscribeSharedCardFromCloud(code, (cloudCard, exists) => {
    if (!active) return;
    if (exists && cloudCard) {
      onUpdate(sanitizeSnapshot(cloudCard));
      return;
    }
    if (fallbackTried) {
      onUpdate(null);
      return;
    }
    fallbackTried = true;
    void (async () => {
      try {
        const res = await fetch(`/api/shared-cards/${encodeURIComponent(code)}`);
        if (!active) return;
        if (!res.ok) {
          onUpdate(null);
          return;
        }
        const data = (await res.json()) as { card?: unknown };
        if (active) onUpdate(sanitizeSnapshot(data.card));
      } catch {
        if (active) onUpdate(null);
      }
    })();
  });

  return () => {
    active = false;
    unsub();
  };
}

export async function copyTextToClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fall through to legacy copy
  }

  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.top = '-9999px';
    ta.style.left = '-9999px';
    document.body.appendChild(ta);
    ta.focus();
    ta.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
}

/* -------------------- 9:16 VERTICAL IMAGE EXPORT (CANVAS) -------------------- */

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  rTopLeft: number,
  rTopRight = rTopLeft,
  rBottomRight = rTopLeft,
  rBottomLeft = rTopLeft
): void {
  ctx.beginPath();
  ctx.moveTo(x + rTopLeft, y);
  ctx.lineTo(x + w - rTopRight, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rTopRight);
  ctx.lineTo(x + w, y + h - rBottomRight);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rBottomRight, y + h);
  ctx.lineTo(x + rBottomLeft, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rBottomLeft);
  ctx.lineTo(x, y + rTopLeft);
  ctx.quadraticCurveTo(x, y, x + rTopLeft, y);
  ctx.closePath();
}

function buildCardShapePath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  style: CardStyleId
): void {
  if (style === 'ticket') {
    const toothDepth = 16;
    const toothH = 34;
    const count = Math.max(8, Math.round(h / toothH));
    const step = h / count;
    ctx.beginPath();
    ctx.moveTo(x + toothDepth, y);
    ctx.lineTo(x + w - toothDepth, y);
    // Right zigzag edge
    for (let i = 0; i < count; i += 1) {
      const yMid = y + i * step + step * 0.5;
      const yEnd = y + (i + 1) * step;
      ctx.lineTo(x + w, yMid);
      ctx.lineTo(x + w - toothDepth, yEnd);
    }
    ctx.lineTo(x + toothDepth, y + h);
    // Left zigzag edge (bottom to top)
    for (let i = count - 1; i >= 0; i -= 1) {
      const yMid = y + i * step + step * 0.5;
      const yStart = y + i * step;
      ctx.lineTo(x, yMid);
      ctx.lineTo(x + toothDepth, yStart);
    }
    ctx.closePath();
    return;
  }

  if (style === 'receipt') {
    const r = 46;
    const toothDepth = 16;
    const toothW = 34;
    const count = Math.max(12, Math.round(w / toothW));
    const step = w / count;
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - toothDepth);
    // Bottom zigzag edge (right to left)
    for (let i = count - 1; i >= 0; i -= 1) {
      const xMid = x + i * step + step * 0.5;
      const xStart = x + i * step;
      ctx.lineTo(xMid, y + h);
      ctx.lineTo(xStart, y + h - toothDepth);
    }
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
    return;
  }

  if (style === 'minimal') {
    // Stub Pass: rounded rectangle with semicircular tear notches on left & right at 68% height
    const r = 52;
    const nr = 30;
    const ny = y + h * 0.68;
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, ny - nr);
    ctx.arc(x + w, ny, nr, -Math.PI * 0.5, Math.PI * 0.5, true);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, ny + nr);
    ctx.arc(x, ny, nr, Math.PI * 0.5, -Math.PI * 0.5, true);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
    return;
  }

  if (style === 'frame') {
    // Postage Stamp: crisp scalloped semicircle cutouts on all 4 sides
    const nr = 13;
    const countX = Math.max(14, Math.round(w / 48));
    const stepX = w / countX;
    const countY = Math.max(9, Math.round(h / 48));
    const stepY = h / countY;
    ctx.beginPath();
    ctx.moveTo(x, y);
    for (let i = 0; i < countX; i += 1) {
      const cx = x + (i + 0.5) * stepX;
      ctx.lineTo(cx - nr, y);
      ctx.arc(cx, y, nr, Math.PI, 0, true);
    }
    ctx.lineTo(x + w, y);
    for (let i = 0; i < countY; i += 1) {
      const cy = y + (i + 0.5) * stepY;
      ctx.lineTo(x + w, cy - nr);
      ctx.arc(x + w, cy, nr, -Math.PI * 0.5, Math.PI * 0.5, true);
    }
    ctx.lineTo(x + w, y + h);
    for (let i = countX - 1; i >= 0; i -= 1) {
      const cx = x + (i + 0.5) * stepX;
      ctx.lineTo(cx + nr, y + h);
      ctx.arc(cx, y + h, nr, 0, Math.PI, true);
    }
    ctx.lineTo(x, y + h);
    for (let i = countY - 1; i >= 0; i -= 1) {
      const cy = y + (i + 0.5) * stepY;
      ctx.lineTo(x, cy + nr);
      ctx.arc(x, cy, nr, Math.PI * 0.5, -Math.PI * 0.5, true);
    }
    ctx.closePath();
    return;
  }

  drawRoundedRectPath(ctx, x, y, w, h, 68);
}

function drawImageCover(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  x: number,
  y: number,
  w: number,
  h: number
): void {
  const ir = img.width / img.height;
  const br = w / h;
  let sx = 0;
  let sy = 0;
  let sw = img.width;
  let sh = img.height;
  if (ir > br) {
    sw = img.height * br;
    sx = (img.width - sw) / 2;
  } else {
    sh = img.width / br;
    sy = (img.height - sh) / 2;
  }
  ctx.drawImage(img, sx, sy, sw, sh, x, y, w, h);
}

function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number
): string[] {
  const clean = text.trim();
  if (!clean) return [];
  const paragraphs = clean.split(/\r?\n/);
  const lines: string[] = [];

  for (const para of paragraphs) {
    const chars = Array.from(para);
    let current = '';
    for (const ch of chars) {
      const candidate = current + ch;
      if (ctx.measureText(candidate).width > maxWidth && current.length > 0) {
        lines.push(current.trimEnd());
        current = ch === ' ' ? '' : ch;
        if (lines.length >= maxLines) break;
      } else {
        current = candidate;
      }
    }
    if (current.trim().length > 0 && lines.length < maxLines) {
      lines.push(current.trimEnd());
    }
    if (lines.length >= maxLines) break;
  }

  return lines.slice(0, maxLines);
}

function drawCardTexture(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  texture: CardTextureId
): void {
  if (texture === 'smooth') return;
  ctx.save();
  if (texture === 'dots') {
    ctx.strokeStyle = 'rgba(255,255,255,0.20)';
    ctx.lineWidth = 2;
    const diag = 44;
    for (let i = -h; i < w + h; i += diag) {
      ctx.beginPath();
      ctx.moveTo(x + i, y);
      ctx.lineTo(x + i + h, y + h);
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(255,255,255,0.65)';
    for (let gx = x + 20; gx < x + w; gx += 52) {
      for (let gy = y + 20; gy < y + h; gy += 52) {
        ctx.beginPath();
        ctx.arc(gx, gy, 2.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  } else if (texture === 'grid') {
    ctx.strokeStyle = 'rgba(71,85,105,0.08)';
    ctx.lineWidth = 2;
    for (let gx = x; gx < x + w; gx += 42) {
      ctx.beginPath();
      ctx.moveTo(gx, y);
      ctx.lineTo(gx, y + h);
      ctx.stroke();
    }
    for (let gy = y; gy < y + h; gy += 42) {
      ctx.beginPath();
      ctx.moveTo(x, gy);
      ctx.lineTo(x + w, gy);
      ctx.stroke();
    }
  } else if (texture === 'waves') {
    ctx.strokeStyle = 'rgba(255,255,255,0.3)';
    ctx.lineWidth = 2.4;
    for (let r = 40; r < Math.max(w, h) * 1.1; r += 26) {
      ctx.beginPath();
      ctx.arc(x, y + h * 0.5, r, -Math.PI * 0.5, Math.PI * 0.5);
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(100,116,139,0.07)';
    for (let r = 50; r < Math.max(w, h) * 1.1; r += 34) {
      ctx.beginPath();
      ctx.arc(x + w, y + h * 0.5, r, Math.PI * 0.5, Math.PI * 1.5);
      ctx.stroke();
    }
  } else if (texture === 'hologram') {
    const holo = ctx.createLinearGradient(x, y, x + w, y + h);
    holo.addColorStop(0, 'rgba(125, 211, 252, 0.2)');
    holo.addColorStop(0.24, 'rgba(196, 181, 253, 0.22)');
    holo.addColorStop(0.48, 'rgba(253, 186, 212, 0.2)');
    holo.addColorStop(0.72, 'rgba(254, 240, 138, 0.18)');
    holo.addColorStop(1, 'rgba(153, 246, 228, 0.2)');
    ctx.fillStyle = holo;
    ctx.fillRect(x, y, w, h);
    const sheen = ctx.createLinearGradient(x + w * 0.15, y, x + w * 0.75, y + h);
    sheen.addColorStop(0, 'rgba(255,255,255,0)');
    sheen.addColorStop(0.46, 'rgba(255,255,255,0.34)');
    sheen.addColorStop(0.54, 'rgba(224,242,254,0.16)');
    sheen.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = sheen;
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = 'rgba(255,255,255,0.14)';
    ctx.lineWidth = 1;
    for (let i = -h; i < w + h; i += 10) {
      ctx.beginPath();
      ctx.moveTo(x + i, y);
      ctx.lineTo(x + i + h, y + h);
      ctx.stroke();
    }
  } else if (texture === 'linen') {
    ctx.strokeStyle = 'rgba(255,255,255,0.2)';
    ctx.lineWidth = 1;
    for (let lx = x; lx < x + w; lx += 8) {
      ctx.beginPath();
      ctx.moveTo(lx, y);
      ctx.lineTo(lx, y + h);
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(30,41,59,0.035)';
    for (let ly = y; ly < y + h; ly += 8) {
      ctx.beginPath();
      ctx.moveTo(x, ly);
      ctx.lineTo(x + w, ly);
      ctx.stroke();
    }
    const linenGlow = ctx.createLinearGradient(x, y, x + w, y + h);
    linenGlow.addColorStop(0, 'rgba(255,255,255,0.16)');
    linenGlow.addColorStop(0.5, 'rgba(255,252,240,0.04)');
    linenGlow.addColorStop(1, 'rgba(255,255,255,0.2)');
    ctx.fillStyle = linenGlow;
    ctx.fillRect(x, y, w, h);
  } else if (texture === 'diamond') {
    const size = 44;
    for (let gy = y - size; gy < y + h + size; gy += size) {
      for (let gx = x - size; gx < x + w + size; gx += size) {
        const cx = gx + size / 2;
        const cy = gy + size / 2;
        const half = size / 2;
        ctx.fillStyle = 'rgba(255,255,255,0.16)';
        ctx.beginPath();
        ctx.moveTo(cx, gy);
        ctx.lineTo(cx + half, cy);
        ctx.lineTo(cx, cy);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = 'rgba(186,230,253,0.1)';
        ctx.beginPath();
        ctx.moveTo(cx, gy);
        ctx.lineTo(gx, cy);
        ctx.lineTo(cx, cy);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = 'rgba(15,23,42,0.035)';
        ctx.beginPath();
        ctx.moveTo(cx, cy + half);
        ctx.lineTo(cx + half, cy);
        ctx.lineTo(cx, cy);
        ctx.closePath();
        ctx.fill();
      }
    }
    const sparkle = ctx.createLinearGradient(x, y, x + w, y + h);
    sparkle.addColorStop(0, 'rgba(255,255,255,0.04)');
    sparkle.addColorStop(0.48, 'rgba(255,255,255,0.28)');
    sparkle.addColorStop(0.65, 'rgba(224,242,254,0.16)');
    sparkle.addColorStop(1, 'rgba(255,255,255,0.22)');
    ctx.fillStyle = sparkle;
    ctx.fillRect(x, y, w, h);
  }
  ctx.restore();
}

const STATUS_HEX: Record<AttendanceStatus, string> = {
  present: '#166534',
  absent: '#9f1239',
  late: '#92400e',
  holiday: '#075985',
  other: '#5b21b6',
};

export type ShareBgMode =
  | 'gradient'
  | 'pastel'
  | 'dark'
  | 'transparent'
  | 'custom';

export interface ShareBgOptions {
  mode: ShareBgMode;
  customBgDataUrl?: string | null;
}

function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return `rgba(110,196,255,${alpha})`;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return `rgba(${r},${g},${b},${alpha})`;
}

export async function renderShareCardImage916(
  account: BenchamaAccount,
  todayRecord?: AttendanceRecord | null,
  bgOptions?: ShareBgOptions
): Promise<Blob> {
  if (document.fonts?.ready) {
    try {
      await document.fonts.ready;
    } catch {
      // Proceed even if fonts.ready fails
    }
  }

  const snapshot = buildPublicCardSnapshot(account, todayRecord);
  const foil = FOIL_PALETTES[snapshot.cardFoil];
  const theme = getAppThemeMeta(snapshot.appTheme);
  const style = snapshot.cardStyle;
  const texture = snapshot.cardTexture;
  const isTicket = style === 'ticket';
  const isReceipt = style === 'receipt';
  const bgMode: ShareBgMode = bgOptions?.mode ?? 'gradient';
  const customBgUrl =
    bgMode === 'custom' && bgOptions?.customBgDataUrl
      ? bgOptions.customBgDataUrl
      : null;

  const W = 1080;
  const H = 1920;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('ไม่สามารถสร้างรูปภาพได้');
  }

  const fontStack =
    '"Google Sans", "Noto Sans Thai", system-ui, -apple-system, sans-serif';

  // Preload images (including optional custom background)
  const [emblemImg, avatarImg, coverImg, customBgImg] = await Promise.all([
    loadImage(BENCHAMA_EMBLEM_URL),
    snapshot.avatarDataUrl ? loadImage(snapshot.avatarDataUrl) : Promise.resolve(null),
    snapshot.cardBgDataUrl ? loadImage(snapshot.cardBgDataUrl) : Promise.resolve(null),
    customBgUrl ? loadImage(customBgUrl) : Promise.resolve(null),
  ]);

  const effectiveBgMode: ShareBgMode =
    bgMode === 'custom' && !customBgImg ? 'gradient' : bgMode;

  // 1. Background layer based on selected mode
  if (effectiveBgMode === 'transparent') {
    ctx.clearRect(0, 0, W, H);
  } else if (effectiveBgMode === 'custom' && customBgImg) {
    drawImageCover(ctx, customBgImg, 0, 0, W, H);
    // Subtle dark scrim top/bottom so wordmark & footer stay legible
    const scrimTop = ctx.createLinearGradient(0, 0, 0, 480);
    scrimTop.addColorStop(0, 'rgba(15,23,42,0.42)');
    scrimTop.addColorStop(1, 'rgba(15,23,42,0)');
    ctx.fillStyle = scrimTop;
    ctx.fillRect(0, 0, W, 480);

    const scrimBottom = ctx.createLinearGradient(0, H - 460, 0, H);
    scrimBottom.addColorStop(0, 'rgba(15,23,42,0)');
    scrimBottom.addColorStop(1, 'rgba(15,23,42,0.44)');
    ctx.fillStyle = scrimBottom;
    ctx.fillRect(0, H - 460, W, 460);
  } else if (effectiveBgMode === 'pastel') {
    const pastelGrad = ctx.createLinearGradient(0, 0, W, H);
    pastelGrad.addColorStop(0, '#fffaf5');
    pastelGrad.addColorStop(0.35, hexToRgba(foil.bgStops[0], 0.22));
    pastelGrad.addColorStop(0.7, hexToRgba(foil.bgStops[1], 0.2));
    pastelGrad.addColorStop(1, hexToRgba(foil.bgStops[3], 0.24));
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = pastelGrad;
    ctx.fillRect(0, 0, W, H);

    const pOrb = ctx.createRadialGradient(W * 0.5, H * 0.44, 60, W * 0.5, H * 0.44, 680);
    pOrb.addColorStop(0, 'rgba(255,255,255,0.85)');
    pOrb.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = pOrb;
    ctx.fillRect(0, 0, W, H);
  } else if (effectiveBgMode === 'dark') {
    const darkGrad = ctx.createLinearGradient(0, 0, W * 0.85, H);
    darkGrad.addColorStop(0, '#0b1120');
    darkGrad.addColorStop(0.5, '#162033');
    darkGrad.addColorStop(1, '#0d1526');
    ctx.fillStyle = darkGrad;
    ctx.fillRect(0, 0, W, H);

    // Subtle foil-tinted spotlight behind the card
    const spot = ctx.createRadialGradient(W * 0.5, H * 0.46, 80, W * 0.5, H * 0.46, 760);
    spot.addColorStop(0, hexToRgba(foil.bgStops[0], 0.32));
    spot.addColorStop(0.45, hexToRgba(foil.bgStops[1], 0.14));
    spot.addColorStop(1, 'rgba(11,17,32,0)');
    ctx.fillStyle = spot;
    ctx.fillRect(0, 0, W, H);
  } else {
    // Rich multi-stop animated-inspired vertical gradient background
    const bgGrad = ctx.createLinearGradient(0, 0, W, H);
    bgGrad.addColorStop(0, foil.bgStops[0]);
    bgGrad.addColorStop(0.35, foil.bgStops[1]);
    bgGrad.addColorStop(0.7, foil.bgStops[2]);
    bgGrad.addColorStop(1, foil.bgStops[3]);
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, W, H);

    // Soft luminous orbs for depth
    const orb1 = ctx.createRadialGradient(W * 0.2, H * 0.22, 40, W * 0.2, H * 0.22, 560);
    orb1.addColorStop(0, 'rgba(255,255,255,0.52)');
    orb1.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = orb1;
    ctx.fillRect(0, 0, W, H);

    const orb2 = ctx.createRadialGradient(W * 0.85, H * 0.78, 40, W * 0.85, H * 0.78, 600);
    orb2.addColorStop(0, 'rgba(255,255,255,0.44)');
    orb2.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = orb2;
    ctx.fillRect(0, 0, W, H);
  }

  // Subtle top brand wordmark (omitted for transparent PNG so stickers stay crisp)
  if (effectiveBgMode !== 'transparent') {
    const isLightBg = effectiveBgMode === 'pastel';
    ctx.save();
    ctx.textAlign = 'center';
    if (!isLightBg) {
      ctx.shadowColor = 'rgba(15,23,42,0.28)';
      ctx.shadowBlur = 12;
      ctx.shadowOffsetY = 2;
    }
    ctx.fillStyle = isLightBg
      ? 'rgba(34,40,49,0.88)'
      : 'rgba(255,255,255,0.92)';
    ctx.font = `700 44px ${fontStack}`;
    ctx.fillText('BenchamaID', W / 2, 270);
    ctx.fillStyle = isLightBg
      ? 'rgba(71,85,105,0.72)'
      : 'rgba(255,255,255,0.8)';
    ctx.font = `500 28px ${fontStack}`;
    ctx.fillText('Benchamarachuthit Chanthaburi', W / 2, 316);
    ctx.restore();
  }

  // Card geometry centered cleanly inside 9:16 frame
  const cardW = 900;
  const padX = isTicket ? 78 : isReceipt ? 64 : 62;
  const padTop = 62;
  const padBottom = isReceipt ? 92 : 66;
  const syncCode = formatRoomSyncCode(account.profile, account.handle);
  const classroom = formatClassLabel(account.profile, account.handle);
  const bioText = snapshot.bio || 'ยังไม่ได้เพิ่มคำอธิบายโปรไฟล์';

  const contentRightReserve = syncCode ? (isTicket ? 66 : 54) : 0;
  const innerW = cardW - padX * 2 - contentRightReserve;

  ctx.font = `400 32px ${fontStack}`;
  const bioLines = wrapTextLines(ctx, bioText, innerW, 4);
  const bioHeight = bioLines.length * 46;
  const metaExtraH = snapshot.todayStatus ? 46 : 0;

  const cardH = Math.max(
    640,
    padTop + 98 + 48 + 206 + 48 + 34 + bioHeight + metaExtraH + padBottom
  );
  const cardX = (W - cardW) / 2;
  const cardY = (H - cardH) / 2 - 16;

  // Soft 2D ground shadow underneath card (same clean look as 3D view)
  ctx.save();
  const shadowGrad = ctx.createRadialGradient(
    W / 2,
    cardY + cardH + 22,
    40,
    W / 2,
    cardY + cardH + 22,
    cardW * 0.48
  );
  shadowGrad.addColorStop(0, 'rgba(30, 58, 95, 0.28)');
  shadowGrad.addColorStop(0.55, 'rgba(30, 58, 95, 0.11)');
  shadowGrad.addColorStop(1, 'rgba(30, 58, 95, 0)');
  ctx.fillStyle = shadowGrad;
  ctx.beginPath();
  ctx.ellipse(W / 2, cardY + cardH + 22, cardW * 0.48, 56, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Prismatic rim for classic card
  if (style === 'classic') {
    ctx.save();
    drawRoundedRectPath(ctx, cardX - 6, cardY - 6, cardW + 12, cardH + 12, 74);
    const rimGrad = ctx.createLinearGradient(cardX, cardY, cardX + cardW, cardY + cardH);
    rimGrad.addColorStop(0, 'rgba(255,255,255,0.98)');
    rimGrad.addColorStop(0.28, foil.rimStops[0]);
    rimGrad.addColorStop(0.55, foil.rimStops[1]);
    rimGrad.addColorStop(0.78, foil.rimStops[2]);
    rimGrad.addColorStop(1, foil.rimStops[3]);
    ctx.fillStyle = rimGrad;
    ctx.fill();
    ctx.restore();
  }

  // Clip to card shape
  ctx.save();
  buildCardShapePath(ctx, cardX, cardY, cardW, cardH, style);
  ctx.clip();

  // Base pearlescent surface
  const cardBase = ctx.createLinearGradient(cardX, cardY, cardX + cardW, cardY + cardH);
  cardBase.addColorStop(0, foil.baseA);
  cardBase.addColorStop(0.52, foil.baseB);
  cardBase.addColorStop(1, foil.baseC);
  ctx.fillStyle = cardBase;
  ctx.fillRect(cardX, cardY, cardW, cardH);

  // Soft white veil matching front face
  ctx.fillStyle = 'rgba(255,255,255,0.34)';
  ctx.fillRect(cardX, cardY, cardW, cardH);

  // Custom cover photo if set
  if (coverImg) {
    drawImageCover(ctx, coverImg, cardX, cardY, cardW, cardH);
    ctx.fillStyle = 'rgba(255,255,255,0.62)';
    ctx.fillRect(cardX, cardY, cardW, cardH);
  }

  // Holographic glow sheen
  const glareGrad = ctx.createRadialGradient(
    cardX + cardW * 0.45,
    cardY + cardH * 0.32,
    20,
    cardX + cardW * 0.45,
    cardY + cardH * 0.32,
    cardW * 0.72
  );
  glareGrad.addColorStop(0, 'rgba(255,255,255,0.65)');
  glareGrad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = glareGrad;
  ctx.fillRect(cardX, cardY, cardW, cardH);

  // Card texture
  drawCardTexture(ctx, cardX, cardY, cardW, cardH, texture);

  // Diagonal glossy beam highlight
  ctx.save();
  const beamGrad = ctx.createLinearGradient(
    cardX + cardW * 0.15,
    cardY,
    cardX + cardW * 0.65,
    cardY + cardH
  );
  beamGrad.addColorStop(0, 'rgba(255,255,255,0)');
  beamGrad.addColorStop(0.45, 'rgba(255,255,255,0.32)');
  beamGrad.addColorStop(0.55, 'rgba(255,255,255,0.12)');
  beamGrad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = beamGrad;
  ctx.fillRect(cardX, cardY, cardW, cardH);
  ctx.restore();

  // Stub Pass dashed tear-off perforation line between the side notches
  if (style === 'minimal') {
    ctx.save();
    ctx.strokeStyle = 'rgba(51,65,85,0.32)';
    ctx.lineWidth = 3;
    ctx.setLineDash([12, 10]);
    const ny = cardY + cardH * 0.68;
    ctx.beginPath();
    ctx.moveTo(cardX + 38, ny);
    ctx.lineTo(cardX + cardW - 38, ny);
    ctx.stroke();
    ctx.restore();
  }

  // Postage Stamp delicate inner dashed frame
  if (style === 'frame') {
    ctx.save();
    ctx.strokeStyle = 'rgba(15,23,42,0.16)';
    ctx.lineWidth = 2.5;
    ctx.setLineDash([10, 8]);
    drawRoundedRectPath(ctx, cardX + 26, cardY + 26, cardW - 52, cardH - 52, 8);
    ctx.stroke();
    ctx.restore();
  }

  // Vertical room sync code along right edge
  if (syncCode) {
    ctx.save();
    ctx.fillStyle = 'rgba(100,116,139,0.65)';
    ctx.font = `700 38px ${fontStack}`;
    ctx.textAlign = isTicket ? 'center' : 'left';
    ctx.textBaseline = 'middle';
    const rx = isTicket
      ? cardX + cardW - 42
      : isReceipt
        ? cardX + cardW - 36
        : cardX + cardW - 34;
    const ry = isTicket ? cardY + cardH / 2 : cardY + cardH - 46;
    ctx.translate(rx, ry);
    ctx.rotate(-Math.PI / 2);
    ctx.fillText(syncCode, 0, 0);
    ctx.restore();
  }

  // Content top header: emblem + brand + classroom
  const contentX = cardX + padX;
  let cursorY = cardY + padTop;

  if (emblemImg) {
    const embH = 88;
    const embW = (emblemImg.width / emblemImg.height) * embH;
    ctx.drawImage(emblemImg, contentX, cursorY, embW, embH);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillStyle = '#1f262e';
    ctx.font = `700 31px ${fontStack}`;
    ctx.fillText('BenchamaID', contentX + embW + 22, cursorY + 14);
    ctx.fillStyle = '#455a72';
    ctx.font = `500 25px ${fontStack}`;
    ctx.fillText('Benchamarachuthit Chanthaburi', contentX + embW + 22, cursorY + 52);
  } else {
    ctx.fillStyle = '#1f262e';
    ctx.font = `700 34px ${fontStack}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText('BenchamaID', contentX, cursorY + 14);
  }

  if (classroom) {
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#2b3c4f';
    ctx.font = `600 31px ${fontStack}`;
    ctx.fillText(classroom, contentX + innerW, cursorY + 46);
  }

  cursorY += 136;

  // Avatar circle
  const avatarR = 98;
  const avatarCx = contentX + avatarR;
  const avatarCy = cursorY + avatarR;
  ctx.save();
  ctx.beginPath();
  ctx.arc(avatarCx, avatarCy, avatarR + 8, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(0,0,0,0.30)';
  ctx.fill();
  ctx.beginPath();
  ctx.arc(avatarCx, avatarCy, avatarR + 4, 0, Math.PI * 2);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.beginPath();
  ctx.arc(avatarCx, avatarCy, avatarR, 0, Math.PI * 2);
  ctx.clip();
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(avatarCx - avatarR, avatarCy - avatarR, avatarR * 2, avatarR * 2);
  if (avatarImg) {
    drawImageCover(
      ctx,
      avatarImg,
      avatarCx - avatarR,
      avatarCy - avatarR,
      avatarR * 2,
      avatarR * 2
    );
  } else {
    // Minimal user silhouette
    ctx.strokeStyle = '#76b0ff';
    ctx.lineWidth = 10;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(avatarCx, avatarCy - 22, 30, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(avatarCx, avatarCy + 68, 56, Math.PI * 1.18, Math.PI * 1.82);
    ctx.stroke();
  }
  ctx.restore();

  // Name & handle
  const textX = avatarCx + avatarR + 42;
  const resolvedBadge = resolveAccountBadge(account);
  const hasBadge = resolvedBadge !== null;
  const badgeSize = 42;
  const badgeGap = 14;
  const textMaxW = Math.max(
    120,
    contentX + innerW - textX - (hasBadge ? badgeSize + badgeGap : 0)
  );
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#2b3036';
  ctx.font = `700 52px ${fontStack}`;
  let nameDraw = snapshot.displayName;
  while (
    nameDraw.length > 1 &&
    ctx.measureText(nameDraw).width > textMaxW
  ) {
    nameDraw = nameDraw.slice(0, -1);
  }
  if (nameDraw !== snapshot.displayName) {
    nameDraw = `${nameDraw.trimEnd()}…`;
  }
  ctx.fillText(nameDraw, textX, avatarCy - 20);

  if (resolvedBadge) {
    const nameWidth = ctx.measureText(nameDraw).width;
    const badgeCx = textX + nameWidth + badgeGap + badgeSize / 2;
    const badgeCy = avatarCy - 20;
    const scale = badgeSize / 100;
    ctx.save();
    ctx.translate(badgeCx - 50 * scale, badgeCy - 50 * scale);
    ctx.scale(scale, scale);
    if (resolvedBadge === 'admin') {
      ctx.beginPath();
      ctx.arc(50, 50, 46, 0, Math.PI * 2);
      ctx.fillStyle = '#f97316';
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(50, 25);
      ctx.lineTo(50, 75);
      ctx.moveTo(28.35, 37.5);
      ctx.lineTo(71.65, 62.5);
      ctx.moveTo(71.65, 37.5);
      ctx.lineTo(28.35, 62.5);
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 10;
      ctx.lineCap = 'round';
      ctx.stroke();
    } else if (resolvedBadge === 'test') {
      ctx.beginPath();
      ctx.arc(50, 50, 46, 0, Math.PI * 2);
      ctx.fillStyle = '#f97316';
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(27, 36);
      ctx.lineTo(41, 50);
      ctx.lineTo(27, 64);
      ctx.moveTo(49, 64);
      ctx.lineTo(73, 64);
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 9.5;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.stroke();
    } else if (resolvedBadge === 'president') {
      const pGrad = ctx.createLinearGradient(0, 0, 100, 100);
      pGrad.addColorStop(0, '#38bdf8');
      pGrad.addColorStop(1, '#facc15');
      ctx.beginPath();
      ctx.arc(50, 50, 46, 0, Math.PI * 2);
      ctx.fillStyle = pGrad;
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(31.5, 52.5);
      ctx.lineTo(44.5, 65.5);
      ctx.lineTo(70, 35);
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 11.5;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.stroke();
    } else if (resolvedBadge === 'council') {
      ctx.beginPath();
      ctx.arc(50, 50, 46, 0, Math.PI * 2);
      ctx.fillStyle = '#222831';
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(31.5, 52.5);
      ctx.lineTo(44.5, 65.5);
      ctx.lineTo(70, 35);
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 11.5;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.stroke();
    } else {
      const petalPath = new Path2D(
        'M39.44,10.59 A10.8,10.8 0 0,1 60.56,10.59 ' +
          'A10.8,10.8 0 0,1 78.85,21.15 ' +
          'A10.8,10.8 0 0,1 89.41,39.44 ' +
          'A10.8,10.8 0 0,1 89.41,60.56 ' +
          'A10.8,10.8 0 0,1 78.85,78.85 ' +
          'A10.8,10.8 0 0,1 60.56,89.41 ' +
          'A10.8,10.8 0 0,1 39.44,89.41 ' +
          'A10.8,10.8 0 0,1 21.15,78.85 ' +
          'A10.8,10.8 0 0,1 10.59,60.56 ' +
          'A10.8,10.8 0 0,1 10.59,39.44 ' +
          'A10.8,10.8 0 0,1 21.15,21.15 ' +
          'A10.8,10.8 0 0,1 39.44,10.59 Z'
      );
      ctx.fillStyle = resolvedBadge === 'teacher' ? '#2563eb' : '#f6c313';
      ctx.fill(petalPath);
      ctx.beginPath();
      ctx.moveTo(31.5, 52.5);
      ctx.lineTo(44.5, 65.5);
      ctx.lineTo(70, 35);
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 11.5;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.stroke();
    }
    ctx.restore();
  }

  ctx.fillStyle = '#5f7690';
  ctx.font = `500 32px ${fontStack}`;
  ctx.fillText(`@${snapshot.handle}`, textX, avatarCy + 32);

  cursorY += avatarR * 2 + 52;

  // Divider (dashed for receipt, solid soft line otherwise)
  ctx.save();
  ctx.beginPath();
  if (isReceipt) {
    ctx.setLineDash([14, 10]);
    ctx.strokeStyle = 'rgba(0,0,0,0.30)';
    ctx.lineWidth = 3.5;
  } else {
    ctx.strokeStyle = 'rgba(0,0,0,0.30)';
    ctx.lineWidth = 2.5;
  }
  ctx.moveTo(contentX, cursorY);
  ctx.lineTo(contentX + innerW, cursorY);
  ctx.stroke();
  ctx.restore();

  cursorY += 36;

  // Bio lines
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillStyle = '#3d4d5e';
  ctx.font = `400 32px ${fontStack}`;
  for (const line of bioLines) {
    ctx.fillText(line, contentX, cursorY);
    cursorY += 46;
  }

  if (snapshot.todayStatus && snapshot.todayUpdatedAt) {
    cursorY += 12;
    const prefix = 'สถานะวันนี้ · ';
    const statusLabel = ATTENDANCE_META[snapshot.todayStatus].label;
    const timePart = ` · ${formatThaiTime(snapshot.todayUpdatedAt)} น.`;
    ctx.font = `400 28px ${fontStack}`;
    ctx.fillStyle = '#5f7690';
    ctx.fillText(prefix, contentX, cursorY);
    const w1 = ctx.measureText(prefix).width;
    ctx.font = `600 28px ${fontStack}`;
    ctx.fillStyle = STATUS_HEX[snapshot.todayStatus];
    ctx.fillText(statusLabel, contentX + w1, cursorY);
    const w2 = ctx.measureText(statusLabel).width;
    ctx.font = `400 28px ${fontStack}`;
    ctx.fillStyle = '#5f7690';
    ctx.fillText(timePart, contentX + w1 + w2, cursorY);
  }

  ctx.restore();

  // Subtle footer handle badge (omitted for transparent PNG)
  if (effectiveBgMode !== 'transparent') {
    const isLightBg = effectiveBgMode === 'pastel';
    ctx.save();
    ctx.textAlign = 'center';
    if (!isLightBg) {
      ctx.shadowColor = 'rgba(15,23,42,0.28)';
      ctx.shadowBlur = 12;
      ctx.shadowOffsetY = 2;
    }
    ctx.fillStyle = isLightBg
      ? 'rgba(34,40,49,0.86)'
      : 'rgba(255,255,255,0.92)';
    ctx.font = `600 34px ${fontStack}`;
    ctx.fillText(`@${snapshot.handle}`, W / 2, H - 230);
    ctx.fillStyle = isLightBg
      ? 'rgba(71,85,105,0.68)'
      : 'rgba(255,255,255,0.74)';
    ctx.font = `400 24px ${fontStack}`;
    ctx.fillText('โรงเรียนเบญจมราชูทิศ จังหวัดจันทบุรี', W / 2, H - 184);
    ctx.restore();
  }

  return await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) {
        resolve(blob);
      } else {
        reject(new Error('ไม่สามารถส่งออกภาพได้'));
      }
    }, 'image/png');
  });
}

export async function downloadShareCardImage916(
  account: BenchamaAccount,
  todayRecord?: AttendanceRecord | null,
  bgOptions?: ShareBgOptions
): Promise<void> {
  const blob = await renderShareCardImage916(account, todayRecord, bgOptions);
  const url = URL.createObjectURL(blob);
  const safeHandle = account.handle.replace(/[^a-zA-Z0-9._-]/g, '_') || 'card';
  const link = document.createElement('a');
  link.href = url;
  link.download = `BenchamaID-${safeHandle}-9x16.png`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
}
