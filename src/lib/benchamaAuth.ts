import type {
  AppBgTextureId,
  AppLanguage,
  AppThemeId,
  CardFoilId,
  CardStyleId,
  CardTextureId,
} from './benchamaTheme';
import {
  deleteAccountFromCloud,
  fetchCloudAccountById,
  fetchCloudAccountByUsername,
  pushAccountToCloud,
} from './benchamaCloudSync';
import {
  clearAuthFailures,
  deriveSecretHash,
  generateCryptoSalt,
  getAuthCooldownRemainingSec,
  isLegacyHash,
  recordAuthFailure,
  verifySecretHash,
} from './benchamaCrypto';

export interface ProfileDataVisibility {
  showAttendance: boolean;
  showCompletedTasks: boolean;
  showCreatedTasks: boolean;
  showPosts: boolean;
  showFollowCounts?: boolean;
  showBadgeListOnProfile?: boolean;
}

export const DEFAULT_DATA_VISIBILITY: ProfileDataVisibility = {
  showAttendance: false,
  showCompletedTasks: true,
  showCreatedTasks: true,
  showPosts: true,
  showFollowCounts: true,
  showBadgeListOnProfile: true,
};

export function resolveDataVisibility(
  raw?: Partial<ProfileDataVisibility> | null
): ProfileDataVisibility {
  return {
    showAttendance:
      typeof raw?.showAttendance === 'boolean'
        ? raw.showAttendance
        : DEFAULT_DATA_VISIBILITY.showAttendance,
    showCompletedTasks:
      typeof raw?.showCompletedTasks === 'boolean'
        ? raw.showCompletedTasks
        : DEFAULT_DATA_VISIBILITY.showCompletedTasks,
    showCreatedTasks:
      typeof raw?.showCreatedTasks === 'boolean'
        ? raw.showCreatedTasks
        : DEFAULT_DATA_VISIBILITY.showCreatedTasks,
    showPosts:
      typeof raw?.showPosts === 'boolean'
        ? raw.showPosts
        : DEFAULT_DATA_VISIBILITY.showPosts,
    showFollowCounts:
      typeof raw?.showFollowCounts === 'boolean'
        ? raw.showFollowCounts
        : DEFAULT_DATA_VISIBILITY.showFollowCounts,
    showBadgeListOnProfile:
      typeof raw?.showBadgeListOnProfile === 'boolean'
        ? raw.showBadgeListOnProfile
        : DEFAULT_DATA_VISIBILITY.showBadgeListOnProfile,
  };
}

export type AccountBadgeType =
  | 'teacher'
  | 'official'
  | 'test'
  | 'council'
  | 'president'
  | 'admin';

export interface BadgeNotificationEntry {
  id: string;
  badgeType: AccountBadgeType;
  grantedByAccountId: string;
  grantedAt: string;
}

export interface WarningEntry {
  id: string;
  message: string;
  givenByHandle: string;
  givenAt: string;
  appealReason?: string;
  appealSubmittedAt?: string;
  appealStatus?: 'pending' | 'reviewed';
}

export interface AccountAppeal {
  reason: string;
  submittedAt: string;
  status: 'pending' | 'reviewed';
}

export interface BenchamaProfile {
  displayName: string;
  gradeLevel?: string;
  room?: string;
  classroom?: string;
  birthday?: string;
  bio: string;
  avatarDataUrl: string | null;
  cardBgDataUrl?: string | null;
  cardBackBgDataUrl?: string | null;
  appTheme?: AppThemeId;
  appBgTexture?: AppBgTextureId;
  appLanguage?: AppLanguage;
  cardFoil?: CardFoilId;
  cardTexture?: CardTextureId;
  cardStyle?: CardStyleId;
  studentId?: string;
  showStudentIdOnCard?: boolean;
  customSyncCode?: string;
  customButtonLabel?: string;
  customButtonUrl?: string;
  teacherRoleTitle?: 'ครูประจำชั้น' | 'ครูที่ปรึกษา';
  badgeType?: AccountBadgeType | 'none' | null;
  grantedBadges?: AccountBadgeType[];
  showBadge?: boolean;
  badgeNotifications?: BadgeNotificationEntry[];
  warnings?: WarningEntry[];
  appeal?: AccountAppeal | null;
  dataVisibility?: ProfileDataVisibility;
}

export const GRADE_OPTIONS = ['ม.1', 'ม.2', 'ม.3', 'ม.4', 'ม.5', 'ม.6'] as const;
export const ROOM_OPTIONS = Array.from({ length: 16 }, (_, i) => String(i + 1));

export const DEPRECATED_SYSTEM_HANDLES = new Set([
  'guide',
  'feedback',
  'report',
]);

export function isDeprecatedSystemAccount(handle?: string): boolean {
  return DEPRECATED_SYSTEM_HANDLES.has(normalizeHandleKey(handle));
}

export const OFFICIAL_SYSTEM_HANDLES = new Set([
  'guide',
  'camp',
  'feedback',
  'report',
  'benchamarachuthit',
  'studentcouncil',
]);

export function isOfficialSystemAccount(handle?: string): boolean {
  const normalized = (handle ?? '').trim().toLowerCase().replace(/^@+/, '');
  return OFFICIAL_SYSTEM_HANDLES.has(normalized);
}

const SPECIAL_NA_EXTRA_HANDLES = new Set(['test']);

export function isSpecialNaAccount(handle?: string): boolean {
  return (
    isOfficialSystemAccount(handle) ||
    SPECIAL_NA_EXTRA_HANDLES.has(normalizeHandleKey(handle))
  );
}

const VERIFIED_HANDLES = new Set([
  'guide',
  'camp',
  'report',
  'feedback',
  'benchamarachuthit',
  'publicrelations',
]);

const BADGE_MANAGER_HANDLES = new Set(['benchamarachuthit', 'studentcouncil']);

export function normalizeHandleKey(handle?: string): string {
  return (handle ?? '').trim().toLowerCase().replace(/^@+/, '');
}

export function isBadgeManagerAccount(handle?: string): boolean {
  return BADGE_MANAGER_HANDLES.has(normalizeHandleKey(handle));
}

export function findAccountById(id: string): BenchamaAccount | undefined {
  return readAccounts().find((a) => a.id === id);
}

export function findAccountByHandle(handle: string): BenchamaAccount | undefined {
  const normalized = normalizeHandleKey(handle);
  return readAccounts().find((a) => normalizeHandleKey(a.handle) === normalized);
}

export function isModeratorAccount(handle?: string): boolean {
  return isBadgeManagerAccount(handle) || normalizeHandleKey(handle) === 'report';
}

export function isValidBadgeType(val: unknown): val is AccountBadgeType {
  return (
    val === 'teacher' ||
    val === 'official' ||
    val === 'test' ||
    val === 'council' ||
    val === 'president' ||
    val === 'admin'
  );
}

export function isGoldBadgeType(val: unknown): boolean {
  return val === 'official' || val === 'president';
}

export const ALL_SYSTEM_BADGES: AccountBadgeType[] = [
  'official',
  'president',
  'council',
  'teacher',
  'admin',
  'test',
];

export const BADGE_META: Record<
  AccountBadgeType,
  { label: string; description: string; detail: string }
> = {
  official: {
    label: 'บัญชีทางการ',
    description: 'บัญชีทางการ',
    detail: 'ตราหยักสีทอง เครื่องหมายติ๊กถูกสีขาว สำหรับบัญชีทางการของโรงเรียนและองค์กร (เงื่อนไข: บัญชีทางการจะไม่มีระบบดาว ไม่แสดงจำนวนดาว และไม่สามารถรับดาวจากผู้อื่นได้ พร้อมรับสิทธิ์เพิ่มปุ่มลิงก์บนโปรไฟล์)',
  },
  president: {
    label: 'ประธานนักเรียน',
    description: 'ประธานนักเรียน',
    detail: 'ตราวงกลมสีฟ้าเหลืองไล่สี เครื่องหมายติ๊กถูกสีขาว สำหรับบัญชีประธานนักเรียน',
  },
  council: {
    label: 'สภานักเรียน',
    description: 'สภานักเรียน',
    detail: 'ตราวงกลมสีเดียวกับชื่อ เครื่องหมายติ๊กถูกสีขาว สำหรับคณะกรรมการสภานักเรียน',
  },
  teacher: {
    label: 'ครู',
    description: 'บัญชีครู',
    detail: 'ตราหยักสีน้ำเงิน เครื่องหมายติ๊กถูกสีขาว สำหรับคุณครูและบุคลากรทางการศึกษา',
  },
  admin: {
    label: 'ผู้ดูแลระบบ',
    description: 'ผู้ดูแลระบบ',
    detail: 'ตราวงกลมสีส้ม สัญลักษณ์ดอกจัน (*) สำหรับผู้ดูแลระบบ BenchamaID',
  },
  test: {
    label: 'บัญชีทดสอบ',
    description: 'บัญชีทดสอบระบบ',
    detail: 'ตราวงกลมสีส้ม สัญลักษณ์เทอร์มินัล (> _) สำหรับบัญชีทดสอบฟังก์ชันระบบ',
  },
};

export function getDefaultBadgesForHandle(handle?: string): AccountBadgeType[] {
  const normalized = normalizeHandleKey(handle);
  if (!normalized) return [];
  if (normalized === 'benchamarachuthit' || normalized === 'studentcouncil') {
    return [...ALL_SYSTEM_BADGES];
  }
  if (VERIFIED_HANDLES.has(normalized)) return ['official'];
  if (normalized === 'jaomin') return ['admin', 'test'];
  if (normalized === 'test') return ['test'];
  return [];
}

export function getDefaultBadgeForHandle(handle?: string): AccountBadgeType | null {
  return getDefaultBadgesForHandle(handle)[0] ?? null;
}

export function getAccountGrantedBadges(
  accountOrHandle?:
    | Pick<BenchamaAccount, 'handle' | 'profile'>
    | string
    | null,
  explicitProfile?: Partial<
    Pick<BenchamaProfile, 'badgeType' | 'grantedBadges'>
  > | null
): AccountBadgeType[] {
  const handle =
    typeof accountOrHandle === 'string'
      ? accountOrHandle
      : accountOrHandle?.handle;
  const profile =
    explicitProfile ??
    (typeof accountOrHandle === 'object' && accountOrHandle !== null
      ? accountOrHandle.profile
      : undefined);

  const norm = normalizeHandleKey(handle);
  if (norm === 'benchamarachuthit' || norm === 'studentcouncil') {
    const out: AccountBadgeType[] = [];
    if (profile && Array.isArray(profile.grantedBadges)) {
      for (const item of profile.grantedBadges) {
        if (isValidBadgeType(item) && !out.includes(item)) out.push(item);
      }
    }
    for (const b of ALL_SYSTEM_BADGES) {
      if (!out.includes(b)) out.push(b);
    }
    return out;
  }

  // When grantedBadges array is explicitly saved on the profile, it is authoritative
  // so admins can cleanly grant AND revoke any badge (including default ones).
  if (profile && Array.isArray(profile.grantedBadges)) {
    const unique: AccountBadgeType[] = [];
    for (const item of profile.grantedBadges) {
      if (isValidBadgeType(item) && !unique.includes(item)) {
        unique.push(item);
      }
    }
    return unique;
  }

  if (profile?.badgeType === 'none') {
    return [];
  }

  const out: AccountBadgeType[] = [];
  if (
    isValidBadgeType(profile?.badgeType) &&
    !(norm === 'jaomin' && profile?.badgeType === 'official')
  ) {
    out.push(profile.badgeType);
  }
  for (const def of getDefaultBadgesForHandle(handle)) {
    if (!out.includes(def)) {
      out.push(def);
    }
  }
  return out;
}

export function resolveAccountBadge(
  accountOrHandle?:
    | Pick<BenchamaAccount, 'handle' | 'profile'>
    | string
    | null,
  explicitBadge?: AccountBadgeType | 'none' | null,
  explicitShowBadge?: boolean
): AccountBadgeType | null {
  const profile =
    typeof accountOrHandle === 'object' && accountOrHandle !== null
      ? accountOrHandle.profile
      : undefined;

  const showFlag =
    explicitShowBadge !== undefined ? explicitShowBadge : profile?.showBadge;
  if (showFlag === false) {
    return null;
  }

  const granted = getAccountGrantedBadges(accountOrHandle, {
    badgeType: explicitBadge !== undefined ? explicitBadge : profile?.badgeType,
    grantedBadges: profile?.grantedBadges,
  });
  if (granted.length === 0) {
    return null;
  }

  const activeChoice =
    explicitBadge !== undefined ? explicitBadge : profile?.badgeType;
  if (activeChoice === 'none') {
    return null;
  }
  if (isValidBadgeType(activeChoice) && granted.includes(activeChoice)) {
    return activeChoice;
  }
  return granted[0];
}

export function hasAnyBadge(
  accountOrHandle?:
    | Pick<BenchamaAccount, 'handle' | 'profile'>
    | string
    | null,
  explicitBadge?: AccountBadgeType | 'none' | null
): boolean {
  const granted = getAccountGrantedBadges(
    accountOrHandle,
    explicitBadge !== undefined
      ? { badgeType: explicitBadge }
      : undefined
  );
  return granted.length > 0;
}

export function hasGoldBadge(
  accountOrHandle?:
    | Pick<BenchamaAccount, 'handle' | 'profile'>
    | string
    | null,
  explicitBadge?: AccountBadgeType | 'none' | null
): boolean {
  const granted = getAccountGrantedBadges(
    accountOrHandle,
    explicitBadge !== undefined
      ? { badgeType: explicitBadge }
      : undefined
  );
  return granted.some((b) => isGoldBadgeType(b));
}

export function isStarsHiddenAccount(
  accountOrHandle?:
    | Pick<BenchamaAccount, 'handle' | 'profile'>
    | string
    | null,
  explicitBadge?: AccountBadgeType | 'none' | null
): boolean {
  const handle =
    typeof accountOrHandle === 'string'
      ? accountOrHandle
      : accountOrHandle?.handle;
  return (
    isOfficialSystemAccount(handle) ||
    resolveAccountBadge(accountOrHandle, explicitBadge) === 'official'
  );
}

export function hasGoldPrivileges(
  accountOrHandle?:
    | Pick<BenchamaAccount, 'handle' | 'profile'>
    | string
    | null,
  explicitBadge?: AccountBadgeType | 'none' | null
): boolean {
  const handle =
    typeof accountOrHandle === 'string'
      ? accountOrHandle
      : accountOrHandle?.handle;
  if (isBadgeManagerAccount(handle)) return true;
  const granted = getAccountGrantedBadges(
    accountOrHandle,
    explicitBadge !== undefined
      ? { badgeType: explicitBadge }
      : undefined
  );
  return granted.includes('official');
}

export function isVerifiedAccount(handle?: string): boolean {
  return VERIFIED_HANDLES.has(normalizeHandleKey(handle));
}

export function hasVerifiedCheckmarkBadge(
  accountOrHandle?:
    | Pick<BenchamaAccount, 'handle' | 'profile'>
    | string
    | null,
  explicitBadge?: AccountBadgeType | 'none' | null
): boolean {
  if (!accountOrHandle) return false;
  const badge = resolveAccountBadge(accountOrHandle, explicitBadge);
  if (badge) return true;
  const handle =
    typeof accountOrHandle === 'string'
      ? accountOrHandle
      : accountOrHandle.handle;
  return isVerifiedAccount(handle);
}

export function isTestBadgeAccount(handle?: string): boolean {
  return normalizeHandleKey(handle) === 'test';
}

const MODERATOR_DELETE_HANDLES = new Set([
  'benchamarachuthit',
  'studentcouncil',
  'report',
]);

export function isModeratorDeleteAccount(handle?: string): boolean {
  return MODERATOR_DELETE_HANDLES.has(normalizeHandleKey(handle));
}

export function normalizeGradeChoice(raw?: string, handle?: string): string {
  if (isSpecialNaAccount(handle)) return 'N';
  const value = (raw ?? '').trim();
  if (value.toUpperCase() === 'N') return 'N';
  const match = /[1-6]/.exec(value);
  return match ? `ม.${match[0]}` : '';
}

export function normalizeRoomChoice(raw?: string, handle?: string): string {
  if (isSpecialNaAccount(handle)) return 'A';
  const value = (raw ?? '').trim();
  if (value.toUpperCase() === 'A') return 'A';
  const match = /\d{1,2}/.exec(value);
  if (!match) return '';
  const num = Number(match[0]);
  if (!Number.isInteger(num) || num < 1 || num > 16) return '';
  return String(num);
}

const SPECIAL_SYNC_CODES: Record<string, string> = {
  report: 'BJ-REPORT',
  camp: 'BJ-CAMP',
  test: 'BJ-TEST',
  feedback: 'BJ-FEEDBACK',
  guide: 'BJ-GUIDE',
  benchamarachuthit: 'CHANTHABURI',
};

export function getSpecialSyncCode(handle?: string): string | null {
  const normalized = (handle ?? '').trim().toLowerCase().replace(/^@+/, '');
  return SPECIAL_SYNC_CODES[normalized] ?? null;
}

export function cleanCustomSyncCode(raw?: string | null): string {
  return (raw ?? '')
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/\s{2,}/g, ' ')
    .replace(/[\u0000-\u001f\u007f]/g, '')
    .trim()
    .slice(0, 28);
}

/**
 * Underlying room sync code strictly computed from gradeLevel & room (or special system handle).
 * Always used for room-scoped tasks and schedule/attendance data syncing even when a badge holder
 * customizes the display code shown on their card.
 */
export function formatBaseRoomSyncCode(
  profile: Pick<BenchamaProfile, 'gradeLevel' | 'room' | 'classroom'>,
  handle?: string
): string {
  const special = getSpecialSyncCode(handle);
  if (special) return special;

  let gradeNum = '';
  let roomNum = '';

  const gRaw = (profile.gradeLevel ?? '').trim();
  const rRaw = (profile.room ?? '').trim();
  const gMatch = /[1-6]/.exec(gRaw);
  const rMatch = /\d{1,2}/.exec(rRaw);
  if (gMatch) gradeNum = gMatch[0];
  if (rMatch) roomNum = rMatch[0];

  if (!gradeNum || !roomNum) {
    const legacy = (profile.classroom ?? '').trim();
    const pairMatch = /([1-6])\s*\/\s*(\d{1,2})/.exec(legacy);
    if (pairMatch) {
      if (!gradeNum) gradeNum = pairMatch[1];
      if (!roomNum) roomNum = pairMatch[2];
    }
  }

  const parsedRoom = Number(roomNum);
  if (!gradeNum || !Number.isInteger(parsedRoom) || parsedRoom < 1 || parsedRoom > 99) {
    return '';
  }

  return `BJM${gradeNum}R${String(parsedRoom).padStart(2, '0')}C`;
}

/**
 * Generates the display BenchamaID room sync code on the card:
 * Accounts holding any badge may set a custom display code without changing underlying room data sync.
 */
export function formatRoomSyncCode(
  profile: Pick<
    BenchamaProfile,
    'gradeLevel' | 'room' | 'classroom' | 'customSyncCode' | 'badgeType' | 'grantedBadges'
  >,
  handle?: string
): string {
  const custom = cleanCustomSyncCode(profile.customSyncCode);
  if (
    custom &&
    hasAnyBadge({ handle: handle ?? '', profile: profile as BenchamaProfile })
  ) {
    return custom;
  }

  return formatBaseRoomSyncCode(profile, handle);
}

export function formatClassLabel(
  profile: BenchamaProfile,
  handle?: string
): string {
  if (getSpecialSyncCode(handle) || isSpecialNaAccount(handle)) {
    return '';
  }
  const badge = resolveAccountBadge({ handle: handle ?? '', profile });
  if (badge === 'official') {
    return '';
  }

  const grade = (profile.gradeLevel ?? '').trim();
  const room = (profile.room ?? '').trim();

  if (badge === 'teacher') {
    const roleTitle = profile.teacherRoleTitle || 'ครูประจำชั้น';
    if (grade && room) {
      return `${roleTitle} ${grade}/${room}`;
    }
    if (grade) {
      return `${roleTitle} ${grade}`;
    }
    if (room) {
      return `${roleTitle} ห้อง ${room}`;
    }
    const rawClass = (profile.classroom ?? '').trim();
    if (rawClass && rawClass.toUpperCase() !== 'N/A') {
      if (rawClass.startsWith('ครู')) return rawClass;
      return `${roleTitle} ${rawClass}`;
    }
    return roleTitle;
  }

  if (
    (grade.toUpperCase() === 'N' && room.toUpperCase() === 'A') ||
    (profile.classroom ?? '').trim().toUpperCase() === 'N/A'
  ) {
    return '';
  }
  if (grade && room) {
    return `${grade}/${room}`;
  }
  if (grade) return grade;
  if (room) return `ห้อง ${room}`;
  return (profile.classroom ?? '').trim();
}

export function formatThaiBirthday(dateKey?: string): string {
  if (!dateKey) return '';
  const parts = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateKey.trim());
  if (!parts) return '';
  const d = new Date(Number(parts[1]), Number(parts[2]) - 1, Number(parts[3]));
  if (Number.isNaN(d.getTime())) return '';
  return new Intl.DateTimeFormat('th-TH', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(d);
}

export interface BenchamaAccount {
  id: string;
  username: string; // normalized lowercase for lookup
  handle: string; // original casing typed by user
  salt: string;
  passwordHash: string;
  resetKeyHash: string;
  profileCompleted: boolean;
  profile: BenchamaProfile;
  createdAt: string;
  updatedAt: string;
  deletedAt?: string | null;
  lastActiveAt?: string | null;
}

export const ACCOUNT_ACTIVE_WINDOW_MS = 2 * 60 * 1000;

export function isAccountActiveNow(
  account: Pick<BenchamaAccount, 'lastActiveAt'> | null | undefined,
  nowMs = Date.now()
): boolean {
  if (!account?.lastActiveAt) return false;
  const ms = Date.parse(account.lastActiveAt);
  if (!Number.isFinite(ms)) return false;
  return nowMs - ms <= ACCOUNT_ACTIVE_WINDOW_MS && nowMs - ms >= -60_000;
}

const ACCOUNTS_STORAGE_KEY = 'benchamaid_accounts_v1';
const SESSION_STORAGE_KEY = 'benchamaid_session_v1';
const SESSION_ACCOUNT_STORAGE_KEY = 'benchamaid_session_account_v1';
const SESSION_COOKIE_NAME = 'benchamaid_session_uid';
const SESSION_COOKIE_MAX_AGE_SEC = 365 * 24 * 60 * 60;
const SESSION_IDB_NAME = 'benchamaid_persist_db';
const SESSION_IDB_STORE = 'session';
const SESSION_IDB_KEY = 'active_session';
const SCHEDULE_STORAGE_PREFIX = 'benchamaid_schedules_v1_';
const ACCOUNTS_RESET_KEY = 'benchamaid_accounts_reset_v1';
const ACCOUNTS_RESET_TOKEN = '2026-12-23-clear-all-accounts-1';

export const ACCOUNT_RECOVERY_DAYS = 15;
const ACCOUNT_RECOVERY_MS = ACCOUNT_RECOVERY_DAYS * 24 * 60 * 60 * 1000;

export const BENCHAMA_EMBLEM_URL = '/assets/aistudio/IMG_9418_00397fe5.png';

export function resolveDisplayName(account: BenchamaAccount | null | undefined): string {
  if (!account) return '';
  if (account.deletedAt) {
    return 'ผู้ใช้ BenchamaID';
  }
  return account.profile.displayName || account.handle;
}

export function sendAccountWarning(
  managerHandle: string,
  targetAccountId: string,
  message: string
): { ok: true; account: BenchamaAccount } | { ok: false; error: string } {
  const accounts = readAccounts();
  const idx = accounts.findIndex((a) => a.id === targetAccountId);
  if (idx === -1) {
    return { ok: false, error: 'ไม่พบบัญชีผู้ใช้' };
  }
  const target = accounts[idx];
  const nowIso = new Date().toISOString();
  const warning: WarningEntry = {
    id: `warn_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    message: message.trim().slice(0, 300),
    givenByHandle: cleanHandle(managerHandle) || 'benchamarachuthit',
    givenAt: nowIso,
  };
  const existingWarnings = Array.isArray(target.profile.warnings)
    ? target.profile.warnings
    : [];
  const updated: BenchamaAccount = {
    ...target,
    updatedAt: nowIso,
    profile: {
      ...target.profile,
      warnings: [warning, ...existingWarnings],
    },
  };
  accounts[idx] = updated;
  try {
    writeAccounts(accounts);
    notifyAccountsUpdated();
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'ไม่สามารถส่งคำเตือนได้',
    };
  }
  void pushAccountToCloud(updated);
  if (getStoredSessionId() === updated.id) {
    setSessionAccountId(updated.id, updated);
  }
  return { ok: true, account: updated };
}

export function submitWarningAppeal(
  accountId: string,
  warningId: string,
  reason: string
): { ok: true; account: BenchamaAccount } | { ok: false; error: string } {
  const trimmed = reason.trim().slice(0, 500);
  if (!trimmed) {
    return { ok: false, error: 'กรุณาระบุเหตุผลในการยื่นอุทธรณ์' };
  }
  const accounts = readAccounts();
  const idx = accounts.findIndex((a) => a.id === accountId);
  if (idx === -1) return { ok: false, error: 'ไม่พบบัญชีผู้ใช้' };
  const target = accounts[idx];
  const nowIso = new Date().toISOString();
  const warnings = (target.profile.warnings ?? []).map((w) =>
    w.id === warningId
      ? {
          ...w,
          appealReason: trimmed,
          appealSubmittedAt: nowIso,
          appealStatus: 'pending' as const,
        }
      : w
  );
  const updated: BenchamaAccount = {
    ...target,
    updatedAt: nowIso,
    profile: {
      ...target.profile,
      warnings,
      appeal: {
        reason: trimmed,
        submittedAt: nowIso,
        status: 'pending',
      },
    },
  };
  accounts[idx] = updated;
  try {
    writeAccounts(accounts);
    notifyAccountsUpdated();
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'ไม่สามารถส่งคำอุทธรณ์ได้',
    };
  }
  void pushAccountToCloud(updated);
  if (getStoredSessionId() === updated.id) {
    setSessionAccountId(updated.id, updated);
  }
  return { ok: true, account: updated };
}

export function isWarningVisibleOnCard(w: WarningEntry, nowMs = Date.now()): boolean {
  if (!w) return false;
  if (w.appealSubmittedAt || w.appealStatus === 'pending' || w.appealStatus === 'reviewed') {
    return false;
  }
  const givenMs = Date.parse(w.givenAt);
  if (!Number.isFinite(givenMs)) return true;
  return nowMs - givenMs < 24 * 60 * 60 * 1000;
}

export function revokeAccountWarning(
  managerHandle: string,
  targetAccountId: string,
  warningId?: string
): { ok: true; account: BenchamaAccount } | { ok: false; error: string } {
  if (!isBadgeManagerAccount(managerHandle) && normalizeHandleKey(managerHandle) !== 'report') {
    return { ok: false, error: 'ไม่มีสิทธิ์เพิกถอนคำเตือน' };
  }
  const accounts = readAccounts();
  const idx = accounts.findIndex((a) => a.id === targetAccountId);
  if (idx === -1) {
    return { ok: false, error: 'ไม่พบบัญชีผู้ใช้' };
  }
  const target = accounts[idx];
  const existingWarnings = Array.isArray(target.profile.warnings)
    ? target.profile.warnings
    : [];
  const nextWarnings = warningId
    ? existingWarnings.filter((w) => w.id !== warningId)
    : [];
  const nowIso = new Date().toISOString();
  const hasPendingAppeal = nextWarnings.some((w) => w.appealStatus === 'pending');
  const updated: BenchamaAccount = {
    ...target,
    updatedAt: nowIso,
    profile: {
      ...target.profile,
      warnings: nextWarnings,
      appeal: hasPendingAppeal ? target.profile.appeal ?? null : null,
    },
  };
  accounts[idx] = updated;
  try {
    writeAccounts(accounts);
    notifyAccountsUpdated();
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'ไม่สามารถเพิกถอนคำเตือนได้',
    };
  }
  void pushAccountToCloud(updated);
  if (getStoredSessionId() === updated.id) {
    setSessionAccountId(updated.id, updated);
  }
  return { ok: true, account: updated };
}

export function submitAccountAppeal(
  accountId: string,
  reason: string
): { ok: true; account: BenchamaAccount } | { ok: false; error: string } {
  const accounts = readAccounts();
  const idx = accounts.findIndex((a) => a.id === accountId);
  if (idx === -1) {
    return { ok: false, error: 'ไม่พบบัญชีผู้ใช้' };
  }
  const target = accounts[idx];
  const nowIso = new Date().toISOString();
  const appeal: AccountAppeal = {
    reason: reason.trim().slice(0, 400),
    submittedAt: nowIso,
    status: 'pending',
  };
  const updated: BenchamaAccount = {
    ...target,
    updatedAt: nowIso,
    profile: {
      ...target.profile,
      appeal,
    },
  };
  accounts[idx] = updated;
  try {
    writeAccounts(accounts);
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'ไม่สามารถส่งคำอุทธรณ์ได้',
    };
  }
  void pushAccountToCloud(updated);
  return { ok: true, account: updated };
}

function readSessionCookie(): string | null {
  if (typeof document === 'undefined') return null;
  try {
    const prefix = `${SESSION_COOKIE_NAME}=`;
    const parts = document.cookie.split(';');
    for (const part of parts) {
      const trimmed = part.trim();
      if (trimmed.startsWith(prefix)) {
        const val = decodeURIComponent(trimmed.slice(prefix.length)).trim();
        return val || null;
      }
    }
    return null;
  } catch {
    return null;
  }
}

function writeSessionCookie(id: string | null): void {
  if (typeof document === 'undefined') return;
  try {
    const secureFlag =
      typeof window !== 'undefined' && window.location?.protocol === 'https:'
        ? '; Secure'
        : '';
    if (id) {
      document.cookie = `${SESSION_COOKIE_NAME}=${encodeURIComponent(
        id
      )}; Max-Age=${SESSION_COOKIE_MAX_AGE_SEC}; Path=/; SameSite=Lax${secureFlag}`;
    } else {
      document.cookie = `${SESSION_COOKIE_NAME}=; Max-Age=0; Path=/; SameSite=Lax${secureFlag}`;
    }
  } catch {
    // Ignore cookie errors in restricted contexts
  }
}

function readSessionAccountBackup(): BenchamaAccount | null {
  try {
    const raw = localStorage.getItem(SESSION_ACCOUNT_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as unknown;
    if (
      parsed &&
      typeof parsed === 'object' &&
      typeof (parsed as BenchamaAccount).id === 'string' &&
      typeof (parsed as BenchamaAccount).username === 'string'
    ) {
      return parsed as BenchamaAccount;
    }
    return null;
  } catch {
    return null;
  }
}

function writeSessionAccountBackup(account: BenchamaAccount | null): void {
  try {
    if (!account) {
      localStorage.removeItem(SESSION_ACCOUNT_STORAGE_KEY);
      return;
    }
    try {
      localStorage.setItem(SESSION_ACCOUNT_STORAGE_KEY, JSON.stringify(account));
    } catch {
      const compact: BenchamaAccount = {
        ...account,
        profile: {
          ...account.profile,
          cardBgDataUrl: null,
          cardBackBgDataUrl: null,
        },
      };
      try {
        localStorage.setItem(SESSION_ACCOUNT_STORAGE_KEY, JSON.stringify(compact));
      } catch {
        const tiny: BenchamaAccount = {
          ...compact,
          profile: {
            ...compact.profile,
            avatarDataUrl: null,
          },
        };
        localStorage.setItem(SESSION_ACCOUNT_STORAGE_KEY, JSON.stringify(tiny));
      }
    }
  } catch {
    // Ignore storage errors for backup snapshot
  }
}

function openSessionIdb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(SESSION_IDB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(SESSION_IDB_STORE)) {
          db.createObjectStore(SESSION_IDB_STORE);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function writeSessionToIdb(
  id: string | null,
  account: BenchamaAccount | null
): Promise<void> {
  const db = await openSessionIdb();
  if (!db) return;
  try {
    await new Promise<void>((resolve) => {
      const tx = db.transaction(SESSION_IDB_STORE, 'readwrite');
      const store = tx.objectStore(SESSION_IDB_STORE);
      if (id) {
        store.put({ id, account: account ?? null, savedAt: Date.now() }, SESSION_IDB_KEY);
      } else {
        store.delete(SESSION_IDB_KEY);
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
      tx.onabort = () => resolve();
    });
  } catch {
    // Ignore IndexedDB write failures
  } finally {
    db.close();
  }
}

async function readSessionFromIdb(): Promise<{
  id: string;
  account: BenchamaAccount | null;
} | null> {
  const db = await openSessionIdb();
  if (!db) return null;
  try {
    return await new Promise((resolve) => {
      const tx = db.transaction(SESSION_IDB_STORE, 'readonly');
      const store = tx.objectStore(SESSION_IDB_STORE);
      const req = store.get(SESSION_IDB_KEY);
      req.onsuccess = () => {
        const val = req.result as
          | { id?: string; account?: BenchamaAccount | null }
          | undefined;
        if (val && typeof val.id === 'string' && val.id) {
          resolve({ id: val.id, account: val.account ?? null });
        } else {
          resolve(null);
        }
      };
      req.onerror = () => resolve(null);
    });
  } catch {
    return null;
  } finally {
    db.close();
  }
}

function getStoredSessionId(): string | null {
  try {
    const fromLs = localStorage.getItem(SESSION_STORAGE_KEY);
    if (fromLs) return fromLs;
  } catch {
    // Ignore localStorage error
  }
  try {
    const fromSs = sessionStorage.getItem(SESSION_STORAGE_KEY);
    if (fromSs) {
      try {
        localStorage.setItem(SESSION_STORAGE_KEY, fromSs);
      } catch {
        // Ignore
      }
      return fromSs;
    }
  } catch {
    // Ignore sessionStorage error
  }
  const fromCookie = readSessionCookie();
  if (fromCookie) {
    try {
      localStorage.setItem(SESSION_STORAGE_KEY, fromCookie);
    } catch {
      // Ignore
    }
    return fromCookie;
  }
  const fromBackup = readSessionAccountBackup();
  if (fromBackup && !fromBackup.deletedAt) {
    try {
      localStorage.setItem(SESSION_STORAGE_KEY, fromBackup.id);
    } catch {
      // Ignore
    }
    return fromBackup.id;
  }
  return null;
}

function compactAccountsForStorage(
  accounts: BenchamaAccount[],
  keepFullId: string | null
): BenchamaAccount[] {
  return accounts.map((acc) => {
    if (acc.id === keepFullId) return acc;
    if (!acc.profile.cardBgDataUrl && !acc.profile.cardBackBgDataUrl) return acc;
    return {
      ...acc,
      profile: {
        ...acc.profile,
        cardBgDataUrl: null,
        cardBackBgDataUrl: null,
      },
    };
  });
}

function persistAccountsToLocalStorage(
  accounts: BenchamaAccount[],
  keepFullId: string | null
): boolean {
  try {
    localStorage.setItem(ACCOUNTS_STORAGE_KEY, JSON.stringify(accounts));
    return true;
  } catch {
    try {
      const compacted = compactAccountsForStorage(accounts, keepFullId);
      localStorage.setItem(ACCOUNTS_STORAGE_KEY, JSON.stringify(compacted));
      return true;
    } catch {
      return false;
    }
  }
}

export function clearAllAccounts(): void {
  try {
    localStorage.removeItem(ACCOUNTS_STORAGE_KEY);
    localStorage.removeItem(SESSION_STORAGE_KEY);
    localStorage.removeItem(SESSION_ACCOUNT_STORAGE_KEY);
    try {
      sessionStorage.removeItem(SESSION_STORAGE_KEY);
    } catch {
      // Ignore
    }
    writeSessionCookie(null);
    void writeSessionToIdb(null, null);
    const keysToRemove: string[] = [];
    for (let i = 0; i < localStorage.length; i += 1) {
      const key = localStorage.key(i);
      if (key && key.startsWith(SCHEDULE_STORAGE_PREFIX)) {
        keysToRemove.push(key);
      }
    }
    for (const key of keysToRemove) {
      localStorage.removeItem(key);
    }
  } catch {
    // Ignore storage errors when clearing accounts
  }
}

function ensureAccountsReset(): void {
  try {
    if (localStorage.getItem(ACCOUNTS_RESET_KEY) === ACCOUNTS_RESET_TOKEN) {
      return;
    }
    const hasLegacyAccounts = Boolean(localStorage.getItem(ACCOUNTS_STORAGE_KEY));
    const hasActiveSession = Boolean(
      localStorage.getItem(SESSION_STORAGE_KEY) ||
        localStorage.getItem(SESSION_ACCOUNT_STORAGE_KEY) ||
        readSessionCookie()
    );
    if (hasLegacyAccounts && !hasActiveSession) {
      clearAllAccounts();
    }
    localStorage.setItem(ACCOUNTS_RESET_KEY, ACCOUNTS_RESET_TOKEN);
  } catch {
    // Ignore storage errors during one-time reset
  }
}

function generateSalt(): string {
  return generateCryptoSalt();
}

async function hashSecret(secret: string, salt: string): Promise<string> {
  return deriveSecretHash(secret, salt);
}

async function verifySecret(
  secret: string,
  salt: string,
  storedHash: string
): Promise<boolean> {
  return verifySecretHash(secret, salt, storedHash);
}

export function normalizeUsername(raw: string): string {
  return raw.trim().replace(/^@+/, '').replace(/\s+/g, '').toLowerCase();
}

export function cleanHandle(raw: string): string {
  return raw.trim().replace(/^@+/, '').replace(/\s+/g, '');
}

function applySpecialAccountDefaults(account: BenchamaAccount): BenchamaAccount {
  const key = normalizeHandleKey(account.handle);
  if (key === 'benchamarachuthit' || key === 'studentcouncil') {
    const p = account.profile;
    const hasAll =
      Array.isArray(p.grantedBadges) &&
      ALL_SYSTEM_BADGES.every((b) => p.grantedBadges?.includes(b));
    if (!hasAll) {
      account = {
        ...account,
        profile: {
          ...p,
          grantedBadges: [...ALL_SYSTEM_BADGES],
          badgeType:
            p.badgeType && isValidBadgeType(p.badgeType)
              ? p.badgeType
              : key === 'studentcouncil'
                ? 'council'
                : 'official',
          showBadge: p.showBadge ?? true,
        },
      };
    }
  }
  if (key === 'jaomin') {
    const p = account.profile;
    const hadStaleOfficialOnly =
      (!Array.isArray(p.grantedBadges) && p.badgeType === 'official') ||
      (Array.isArray(p.grantedBadges) &&
        p.grantedBadges.length === 1 &&
        p.grantedBadges[0] === 'official');
    if (hadStaleOfficialOnly) {
      return {
        ...account,
        profile: {
          ...p,
          badgeType: 'admin',
          grantedBadges: ['admin', 'test'],
          showBadge: p.showBadge ?? true,
        },
      };
    }
    return account;
  }
  if (!isSpecialNaAccount(account.handle)) return account;
  const p = account.profile;
  if (p.gradeLevel === 'N' && p.room === 'A' && p.classroom === 'N/A') {
    return account;
  }
  return {
    ...account,
    profile: {
      ...p,
      gradeLevel: 'N',
      room: 'A',
      classroom: 'N/A',
    },
  };
}

let cachedAccountsRaw: string | null = null;
let cachedAccountsList: BenchamaAccount[] = [];

function readAccounts(): BenchamaAccount[] {
  ensureAccountsReset();
  try {
    const raw = localStorage.getItem(ACCOUNTS_STORAGE_KEY);
    if (!raw) {
      // Preserve in-memory cloud list when localStorage is unavailable or quota-limited
      if (cachedAccountsList.length > 0) {
        return cachedAccountsList;
      }
      return [];
    }

    const now = Date.now();
    let baseList: BenchamaAccount[];
    if (raw === cachedAccountsRaw && cachedAccountsList.length > 0) {
      baseList = cachedAccountsList;
    } else {
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) {
        cachedAccountsRaw = raw;
        cachedAccountsList = [];
        return [];
      }
      baseList = (parsed as BenchamaAccount[]).map(applySpecialAccountDefaults);
    }

    // Automatically purge accounts whose 3-day recovery window has expired
    let needsPurge = false;
    for (let i = 0; i < baseList.length; i += 1) {
      const del = baseList[i].deletedAt;
      if (!del) continue;
      const deletedMs = new Date(del).getTime();
      if (!Number.isNaN(deletedMs) && now - deletedMs >= ACCOUNT_RECOVERY_MS) {
        needsPurge = true;
        break;
      }
    }

    if (!needsPurge) {
      cachedAccountsRaw = raw;
      cachedAccountsList = baseList;
      return baseList;
    }

    const kept = baseList.filter((acc) => {
      if (!acc.deletedAt) return true;
      const deletedMs = new Date(acc.deletedAt).getTime();
      if (Number.isNaN(deletedMs)) return true;
      return now - deletedMs < ACCOUNT_RECOVERY_MS;
    });

    const nextRaw = JSON.stringify(kept);
    cachedAccountsRaw = nextRaw;
    cachedAccountsList = kept;
    const sessionId = getStoredSessionId();
    persistAccountsToLocalStorage(kept, sessionId);

    if (
      sessionId &&
      baseList.some((acc) => acc.id === sessionId && Boolean(acc.deletedAt)) &&
      !kept.some((acc) => acc.id === sessionId)
    ) {
      setSessionAccountId(null);
    }

    return kept;
  } catch {
    return cachedAccountsList;
  }
}

const ACCOUNTS_UPDATED_EVENT = 'benchamaid:accounts-updated';

function notifyAccountsUpdated(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(ACCOUNTS_UPDATED_EVENT));
  }
}

export function subscribeAccountsUpdated(callback: () => void): () => void {
  const onLocal = () => callback();
  const onStorage = (e: StorageEvent) => {
    if (
      !e.key ||
      e.key === ACCOUNTS_STORAGE_KEY ||
      e.key === SESSION_STORAGE_KEY ||
      e.key === SESSION_ACCOUNT_STORAGE_KEY
    ) {
      callback();
    }
  };
  window.addEventListener(ACCOUNTS_UPDATED_EVENT, onLocal);
  window.addEventListener('storage', onStorage);
  return () => {
    window.removeEventListener(ACCOUNTS_UPDATED_EVENT, onLocal);
    window.removeEventListener('storage', onStorage);
  };
}

function writeAccounts(accounts: BenchamaAccount[]): void {
  const sessionId = getStoredSessionId();
  const raw = JSON.stringify(accounts);
  const ok = persistAccountsToLocalStorage(accounts, sessionId);
  if (!ok) {
    throw new Error('พื้นที่จัดเก็บในเบราว์เซอร์เต็ม กรุณาลองใช้รูปภาพที่มีขนาดเล็กลง');
  }
  cachedAccountsRaw = raw;
  cachedAccountsList = accounts;
  if (sessionId) {
    const activeAcc = accounts.find((acc) => acc.id === sessionId && !acc.deletedAt);
    if (activeAcc) {
      writeSessionAccountBackup(activeAcc);
      void writeSessionToIdb(activeAcc.id, activeAcc);
    }
  }
  notifyAccountsUpdated();
}

function parseIsoMs(iso: string | undefined | null): number {
  if (!iso) return 0;
  const ms = Date.parse(iso);
  return Number.isFinite(ms) ? ms : 0;
}

export function replaceAccountsFromCloud(cloudAccounts: BenchamaAccount[]): void {
  ensureAccountsReset();
  const now = Date.now();
  const sessionId = getStoredSessionId();
  const existingLocalSession = sessionId
    ? cachedAccountsList.find((acc) => acc.id === sessionId) ?? readSessionAccountBackup()
    : null;

  const kept: BenchamaAccount[] = [];
  let seenSessionInCloud = false;

  for (const acc of cloudAccounts) {
    if (!acc || typeof acc.id !== 'string' || typeof acc.username !== 'string') continue;
    if (acc.deletedAt) {
      const deletedMs = new Date(acc.deletedAt).getTime();
      if (!Number.isNaN(deletedMs) && now - deletedMs >= ACCOUNT_RECOVERY_MS) {
        void deleteAccountFromCloud(acc.id);
        continue;
      }
    }
    if (sessionId && acc.id === sessionId) {
      seenSessionInCloud = true;
      if (
        existingLocalSession &&
        !existingLocalSession.deletedAt &&
        parseIsoMs(existingLocalSession.updatedAt) > parseIsoMs(acc.updatedAt)
      ) {
        kept.push(existingLocalSession);
        continue;
      }
    }
    kept.push(applySpecialAccountDefaults(acc));
  }

  // Never drop the active signed-in user just because global list is bounded to 200 docs
  if (sessionId && !seenSessionInCloud && existingLocalSession && !existingLocalSession.deletedAt) {
    kept.unshift(applySpecialAccountDefaults(existingLocalSession));
  }

  const raw = JSON.stringify(kept);
  if (raw === cachedAccountsRaw) return;
  cachedAccountsRaw = raw;
  cachedAccountsList = kept;
  persistAccountsToLocalStorage(kept, sessionId);

  if (sessionId) {
    const activeAcc = kept.find((acc) => acc.id === sessionId && !acc.deletedAt);
    if (activeAcc) {
      writeSessionAccountBackup(activeAcc);
      void writeSessionToIdb(activeAcc.id, activeAcc);
    }
  }
  notifyAccountsUpdated();
}

export function upsertAccountFromCloud(cloudAccount: BenchamaAccount): void {
  ensureAccountsReset();
  if (!cloudAccount || typeof cloudAccount.id !== 'string' || typeof cloudAccount.username !== 'string') {
    return;
  }
  const normalizedCloud = applySpecialAccountDefaults(cloudAccount);
  const sessionId = getStoredSessionId();
  const current = readAccounts();
  const idx = current.findIndex((acc) => acc.id === normalizedCloud.id);
  const existing = idx >= 0 ? current[idx] : null;
  const resolved =
    existing &&
    parseIsoMs(existing.updatedAt) > parseIsoMs(normalizedCloud.updatedAt) &&
    !normalizedCloud.deletedAt
      ? existing
      : normalizedCloud;

  const next =
    idx >= 0
      ? current.map((acc, i) => (i === idx ? resolved : acc))
      : [resolved, ...current];

  const raw = JSON.stringify(next);
  if (raw === cachedAccountsRaw) return;
  cachedAccountsRaw = raw;
  cachedAccountsList = next;
  persistAccountsToLocalStorage(next, sessionId);

  if (sessionId && resolved.id === sessionId && !resolved.deletedAt) {
    writeSessionAccountBackup(resolved);
    void writeSessionToIdb(resolved.id, resolved);
  }
  notifyAccountsUpdated();
}

export function listAllAccounts(): BenchamaAccount[] {
  return readAccounts().filter(
    (acc) => !acc.deletedAt && !isDeprecatedSystemAccount(acc.handle)
  );
}

export function getSessionAccount(): BenchamaAccount | null {
  ensureAccountsReset();
  try {
    const id = getStoredSessionId();
    if (!id) return null;
    const accounts = readAccounts();
    const found = accounts.find((acc) => acc.id === id) ?? null;
    if (found) {
      if (found.deletedAt) return null;
      return found;
    }
    const backup = readSessionAccountBackup();
    if (backup && backup.id === id && !backup.deletedAt) {
      return applySpecialAccountDefaults(backup);
    }
    return null;
  } catch {
    const backup = readSessionAccountBackup();
    if (backup && !backup.deletedAt) return applySpecialAccountDefaults(backup);
    return null;
  }
}

export function setSessionAccountId(
  id: string | null,
  accountHint?: BenchamaAccount | null
): void {
  try {
    if (id) {
      localStorage.setItem(SESSION_STORAGE_KEY, id);
      try {
        sessionStorage.setItem(SESSION_STORAGE_KEY, id);
      } catch {
        // Ignore
      }
      writeSessionCookie(id);
      const resolved =
        accountHint ??
        cachedAccountsList.find((acc) => acc.id === id && !acc.deletedAt) ??
        readAccounts().find((acc) => acc.id === id && !acc.deletedAt) ??
        null;
      if (resolved) {
        writeSessionAccountBackup(resolved);
        void writeSessionToIdb(id, resolved);
      } else {
        void writeSessionToIdb(id, null);
      }
    } else {
      localStorage.removeItem(SESSION_STORAGE_KEY);
      localStorage.removeItem(SESSION_ACCOUNT_STORAGE_KEY);
      try {
        sessionStorage.removeItem(SESSION_STORAGE_KEY);
      } catch {
        // Ignore
      }
      writeSessionCookie(null);
      void writeSessionToIdb(null, null);
    }
  } catch {
    // Ignore storage error on session update
  }
}

export function persistCurrentSession(account: BenchamaAccount): void {
  if (!account || account.deletedAt) return;
  setSessionAccountId(account.id, account);
}

export async function restorePersistedSessionAccount(): Promise<BenchamaAccount | null> {
  const syncExisting = getSessionAccount();
  if (syncExisting) {
    setSessionAccountId(syncExisting.id, syncExisting);
    return syncExisting;
  }

  const fromIdb = await readSessionFromIdb();
  const candidateId = fromIdb?.id ?? readSessionCookie() ?? null;
  const cachedFromIdb = fromIdb?.account && !fromIdb.account.deletedAt ? fromIdb.account : null;

  if (!candidateId && !cachedFromIdb) {
    return null;
  }

  const targetId = candidateId ?? cachedFromIdb!.id;
  let restored = cachedFromIdb;

  try {
    const cloudAcc = await fetchCloudAccountById(targetId);
    if (cloudAcc) {
      if (cloudAcc.deletedAt) {
        setSessionAccountId(null);
        return null;
      }
      restored = cloudAcc;
    }
  } catch {
    // Keep IndexedDB / backup account when offline
  }

  if (!restored || restored.deletedAt) {
    return null;
  }

  const normalizedRestored = applySpecialAccountDefaults(restored);
  setSessionAccountId(normalizedRestored.id, normalizedRestored);
  upsertAccountFromCloud(normalizedRestored);
  return normalizedRestored;
}

export function getRecoveryDeadlineIso(deletedAtIso: string): string {
  return new Date(
    new Date(deletedAtIso).getTime() + ACCOUNT_RECOVERY_MS
  ).toISOString();
}

export function formatThaiRecoveryDeadline(iso: string): string {
  try {
    return new Date(iso).toLocaleString('th-TH', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
}

export function softDeleteAccount(
  accountId: string
): { ok: true; recoverUntil: string } | { ok: false; error: string } {
  const accounts = readAccounts();
  const idx = accounts.findIndex((acc) => acc.id === accountId);
  if (idx === -1) {
    return { ok: false, error: 'ไม่พบบัญชีผู้ใช้' };
  }
  const nowIso = new Date().toISOString();
  accounts[idx] = {
    ...accounts[idx],
    deletedAt: nowIso,
    updatedAt: nowIso,
  };
  const updated = accounts[idx];
  try {
    writeAccounts(accounts);
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'ไม่สามารถลบบัญชีได้',
    };
  }
  void pushAccountToCloud(updated);
  setSessionAccountId(null);
  return { ok: true, recoverUntil: getRecoveryDeadlineIso(nowIso) };
}

export function restoreAccount(
  accountId: string
): { ok: true; account: BenchamaAccount } | { ok: false; error: string } {
  const accounts = readAccounts();
  const idx = accounts.findIndex((acc) => acc.id === accountId);
  if (idx === -1) {
    return {
      ok: false,
      error: 'บัญชีนี้หมดเวลาการกู้คืนและถูกลบถาวรแล้ว',
    };
  }
  const updated: BenchamaAccount = {
    ...accounts[idx],
    deletedAt: null,
    updatedAt: new Date().toISOString(),
  };
  accounts[idx] = updated;
  try {
    writeAccounts(accounts);
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'ไม่สามารถกู้คืนบัญชีได้',
    };
  }
  void pushAccountToCloud(updated);
  setSessionAccountId(updated.id, updated);
  return { ok: true, account: updated };
}

export async function preparePendingAccount(params: {
  username: string;
  password: string;
  confirmPassword: string;
  resetKey: string;
}): Promise<{ ok: true; account: BenchamaAccount } | { ok: false; error: string }> {
  const rawUsername = params.username;
  if (!rawUsername) {
    return { ok: false, error: 'กรุณาสร้างชื่อผู้ใช้' };
  }
  if (!/^[a-zA-Z0-9_.-]+$/.test(rawUsername)) {
    return {
      ok: false,
      error: 'ชื่อผู้ใช้ใช้ได้เฉพาะตัวอักษรภาษาอังกฤษ ตัวเลข _ ขีด - และ . จุด เท่านั้น',
    };
  }
  const username = rawUsername.toLowerCase();
  const handle = username;

  if (username.length < 3) {
    return { ok: false, error: 'ชื่อผู้ใช้ต้องมีอย่างน้อย 3 ตัวอักษร' };
  }
  if (!params.password) {
    return { ok: false, error: 'กรุณาสร้างรหัสผ่าน' };
  }
  if (params.password.length < 4) {
    return { ok: false, error: 'รหัสผ่านต้องมีอย่างน้อย 4 ตัวอักษร' };
  }
  if (params.password !== params.confirmPassword) {
    return { ok: false, error: 'รหัสผ่านและการยืนยันรหัสผ่านไม่ตรงกัน' };
  }
  const trimmedResetKey = params.resetKey.trim();
  if (!trimmedResetKey) {
    return { ok: false, error: 'กรุณากรอกคีย์สำหรับรีเซ็ตรหัส' };
  }
  if (trimmedResetKey.length < 4) {
    return { ok: false, error: 'คีย์สำหรับรีเซ็ตรหัสควรมีอย่างน้อย 4 ตัวอักษร' };
  }

  const accounts = readAccounts();
  if (accounts.some((acc) => acc.username === username)) {
    return { ok: false, error: 'ชื่อผู้ใช้นี้มีในระบบแล้ว กรุณาใช้ชื่ออื่น' };
  }
  const existingCloud = await fetchCloudAccountByUsername(username);
  if (existingCloud) {
    if (!accounts.some((acc) => acc.id === existingCloud.id)) {
      writeAccounts([...accounts, existingCloud]);
    }
    return { ok: false, error: 'ชื่อผู้ใช้นี้มีในระบบแล้ว กรุณาใช้ชื่ออื่น' };
  }

  const salt = generateSalt();
  const [passwordHash, resetKeyHash] = await Promise.all([
    hashSecret(params.password, salt),
    hashSecret(trimmedResetKey, salt),
  ]);

  const now = new Date().toISOString();
  const isSpecialNa = isSpecialNaAccount(handle);
  const pendingAccount: BenchamaAccount = {
    id: `bid_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    username,
    handle,
    salt,
    passwordHash,
    resetKeyHash,
    profileCompleted: false,
    profile: {
      displayName: '',
      gradeLevel: isSpecialNa ? 'N' : '',
      room: isSpecialNa ? 'A' : '',
      classroom: isSpecialNa ? 'N/A' : '',
      bio: '',
      avatarDataUrl: null,
    },
    createdAt: now,
    updatedAt: now,
  };

  return { ok: true, account: pendingAccount };
}

export async function finalizePendingAccount(
  pendingAccount: BenchamaAccount,
  profile: BenchamaProfile
): Promise<{ ok: true; account: BenchamaAccount } | { ok: false; error: string }> {
  const accounts = readAccounts();
  if (accounts.some((acc) => acc.username === pendingAccount.username)) {
    return { ok: false, error: 'ชื่อผู้ใช้นี้มีในระบบแล้ว กรุณาย้อนกลับเพื่อเปลี่ยนชื่อผู้ใช้' };
  }
  const existingCloud = await fetchCloudAccountByUsername(pendingAccount.username);
  if (existingCloud) {
    if (!accounts.some((acc) => acc.id === existingCloud.id)) {
      writeAccounts([...accounts, existingCloud]);
    }
    return { ok: false, error: 'ชื่อผู้ใช้นี้มีในระบบแล้ว กรุณาย้อนกลับเพื่อเปลี่ยนชื่อผู้ใช้' };
  }

  const trimmedName = (profile.displayName.trim() || pendingAccount.handle).slice(0, 60);
  const trimmedBio = profile.bio.trim().slice(0, 160);
  const isSpecialNa = isSpecialNaAccount(pendingAccount.handle);
  const gradeLevel = isSpecialNa
    ? 'N'
    : (profile.gradeLevel ?? '').trim().slice(0, 20);
  const room = isSpecialNa
    ? 'A'
    : (profile.room ?? '').trim().slice(0, 16);
  const classroom = isSpecialNa
    ? 'N/A'
    : gradeLevel && room
      ? `${gradeLevel}/${room}`
      : gradeLevel || (room ? `ห้อง ${room}` : '');

  const now = new Date().toISOString();
  const createdAccount: BenchamaAccount = {
    ...pendingAccount,
    profileCompleted: true,
    profile: {
      displayName: trimmedName,
      gradeLevel,
      room,
      classroom,
      birthday: '',
      studentId: '',
      showStudentIdOnCard: false,
      bio: trimmedBio,
      avatarDataUrl: profile.avatarDataUrl ?? null,
      cardBgDataUrl: profile.cardBgDataUrl ?? null,
      cardBackBgDataUrl: profile.cardBackBgDataUrl ?? null,
      appTheme: profile.appTheme ?? 'sky',
      appBgTexture: profile.appBgTexture ?? 'none',
      appLanguage: profile.appLanguage ?? 'th',
      cardFoil: profile.cardFoil ?? 'aurora',
      cardTexture: profile.cardTexture ?? 'dots',
      cardStyle: profile.cardStyle ?? 'classic',
      dataVisibility: resolveDataVisibility(profile.dataVisibility),
    },
    createdAt: now,
    updatedAt: now,
  };

  try {
    writeAccounts([...accounts, createdAccount]);
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'ไม่สามารถสร้างบัญชีได้',
    };
  }
  void pushAccountToCloud(createdAccount);
  setSessionAccountId(createdAccount.id, createdAccount);
  return { ok: true, account: createdAccount };
}

export async function registerAccount(params: {
  username: string;
  password: string;
  confirmPassword: string;
  resetKey: string;
}): Promise<{ ok: true; account: BenchamaAccount } | { ok: false; error: string }> {
  const prepared = await preparePendingAccount(params);
  if (!prepared.ok) return prepared;
  const accounts = readAccounts();
  writeAccounts([...accounts, prepared.account]);
  void pushAccountToCloud(prepared.account);
  setSessionAccountId(prepared.account.id, prepared.account);
  return { ok: true, account: prepared.account };
}

export async function loginAccount(params: {
  username: string;
  password: string;
}): Promise<
  | { ok: true; account: BenchamaAccount }
  | {
      ok: false;
      error: string;
      pendingDeletion?: true;
      accountId?: string;
      recoverUntil?: string;
    }
> {
  const username = normalizeUsername(params.username);
  if (!username) {
    return { ok: false, error: 'กรุณากรอกชื่อผู้ใช้' };
  }
  if (!params.password) {
    return { ok: false, error: 'กรุณากรอกรหัสผ่าน' };
  }

  const lockoutKey = `login:${username}`;
  const cooldown = getAuthCooldownRemainingSec(lockoutKey);
  if (cooldown > 0) {
    return {
      ok: false,
      error: `ลองเข้าสู่ระบบผิดหลายครั้ง กรุณารอ ${cooldown} วินาทีแล้วลองใหม่`,
    };
  }

  const accounts = readAccounts();
  let account = accounts.find((acc) => acc.username === username);
  if (!account) {
    const cloudAccount = await fetchCloudAccountByUsername(username);
    if (cloudAccount) {
      account = applySpecialAccountDefaults(cloudAccount);
      writeAccounts([...accounts.filter((a) => a.id !== cloudAccount.id), account]);
    }
  }
  if (!account) {
    const fail = recordAuthFailure(lockoutKey);
    return {
      ok: false,
      error:
        fail.lockedSeconds > 0
          ? `ไม่พบบัญชีผู้ใช้หรือรหัสผ่านไม่ถูกต้อง กรุณารอ ${fail.lockedSeconds} วินาที`
          : 'ไม่พบบัญชีผู้ใช้หรือรหัสผ่านไม่ถูกต้อง',
    };
  }

  const passwordValid = await verifySecret(params.password, account.salt, account.passwordHash);
  if (!passwordValid) {
    const fail = recordAuthFailure(lockoutKey);
    return {
      ok: false,
      error:
        fail.lockedSeconds > 0
          ? `ไม่พบบัญชีผู้ใช้หรือรหัสผ่านไม่ถูกต้อง กรุณารอ ${fail.lockedSeconds} วินาที`
          : 'ไม่พบบัญชีผู้ใช้หรือรหัสผ่านไม่ถูกต้อง',
    };
  }

  clearAuthFailures(lockoutKey);

  // Transparently upgrade legacy SHA-256 password hash to PBKDF2-HMAC-SHA256
  if (isLegacyHash(account.passwordHash)) {
    try {
      const upgradedHash = await hashSecret(params.password, account.salt);
      const upgradedAccount: BenchamaAccount = {
        ...account,
        passwordHash: upgradedHash,
        updatedAt: new Date().toISOString(),
      };
      const latestAccounts = readAccounts();
      const idx = latestAccounts.findIndex((a) => a.id === account!.id);
      if (idx >= 0) {
        latestAccounts[idx] = upgradedAccount;
        writeAccounts(latestAccounts);
      }
      account = upgradedAccount;
      void pushAccountToCloud(upgradedAccount);
    } catch {
      // Non-fatal: keep existing account session working
    }
  }

  if (account.deletedAt) {
    const recoverUntil = getRecoveryDeadlineIso(account.deletedAt);
    return {
      ok: false,
      pendingDeletion: true,
      accountId: account.id,
      recoverUntil,
      error: `บัญชีนี้อยู่ระหว่างรอลบถาวร สามารถกู้คืนได้ถึง ${formatThaiRecoveryDeadline(recoverUntil)} น.`,
    };
  }

  setSessionAccountId(account.id, account);
  return { ok: true, account };
}

export async function verifyAccountPassword(
  accountId: string,
  password: string
): Promise<{ ok: true } | { ok: false; error: string }> {
  if (!password) {
    return { ok: false, error: 'กรุณากรอกรหัสผ่าน' };
  }
  const lockoutKey = `verifypw:${accountId}`;
  const cooldown = getAuthCooldownRemainingSec(lockoutKey);
  if (cooldown > 0) {
    return { ok: false, error: `กรอกผิดหลายครั้ง กรุณารอ ${cooldown} วินาที` };
  }
  const accounts = readAccounts();
  const account = accounts.find((acc) => acc.id === accountId);
  if (!account) {
    return { ok: false, error: 'ไม่พบบัญชีผู้ใช้ กรุณาเข้าสู่ระบบใหม่' };
  }
  const valid = await verifySecret(password, account.salt, account.passwordHash);
  if (!valid) {
    recordAuthFailure(lockoutKey);
    return { ok: false, error: 'รหัสผ่านไม่ถูกต้อง' };
  }
  clearAuthFailures(lockoutKey);
  return { ok: true };
}

export async function verifyAccountResetKey(
  accountId: string,
  resetKey: string
): Promise<{ ok: true } | { ok: false; error: string }> {
  const trimmedKey = resetKey.trim();
  if (!trimmedKey) {
    return { ok: false, error: 'กรุณากรอกคีย์สำหรับรีเซ็ตรหัสที่ตั้งไว้' };
  }
  const lockoutKey = `verifykey:${accountId}`;
  const cooldown = getAuthCooldownRemainingSec(lockoutKey);
  if (cooldown > 0) {
    return { ok: false, error: `กรอกผิดหลายครั้ง กรุณารอ ${cooldown} วินาที` };
  }
  const accounts = readAccounts();
  const account = accounts.find((acc) => acc.id === accountId);
  if (!account) {
    return { ok: false, error: 'ไม่พบบัญชีผู้ใช้ กรุณาเข้าสู่ระบบใหม่' };
  }
  const valid = await verifySecret(trimmedKey, account.salt, account.resetKeyHash);
  if (!valid) {
    recordAuthFailure(lockoutKey);
    return { ok: false, error: 'คีย์สำหรับรีเซ็ตรหัสไม่ถูกต้อง' };
  }
  clearAuthFailures(lockoutKey);
  return { ok: true };
}

export async function resetPasswordWithKey(params: {
  username: string;
  resetKey: string;
  newPassword: string;
  confirmPassword: string;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const username = normalizeUsername(params.username);
  const trimmedKey = params.resetKey.trim();

  if (!username) {
    return { ok: false, error: 'กรุณากรอกชื่อผู้ใช้' };
  }
  if (!trimmedKey) {
    return { ok: false, error: 'กรุณากรอกคีย์สำหรับรีเซ็ตรหัส' };
  }
  if (!params.newPassword || params.newPassword.length < 4) {
    return { ok: false, error: 'รหัสผ่านใหม่ต้องมีอย่างน้อย 4 ตัวอักษร' };
  }
  if (params.newPassword !== params.confirmPassword) {
    return { ok: false, error: 'รหัสผ่านใหม่และการยืนยันไม่ตรงกัน' };
  }

  const accounts = readAccounts();
  let idx = accounts.findIndex((acc) => acc.username === username);
  if (idx === -1) {
    const cloudAccount = await fetchCloudAccountByUsername(username);
    if (cloudAccount) {
      accounts.push(cloudAccount);
      idx = accounts.length - 1;
    }
  }
  if (idx === -1) {
    return { ok: false, error: 'ข้อมูลชื่อผู้ใช้หรือคีย์สำหรับรีเซ็ตรหัสไม่ถูกต้อง' };
  }

  const lockoutKey = `reset:${username}`;
  const cooldown = getAuthCooldownRemainingSec(lockoutKey);
  if (cooldown > 0) {
    return { ok: false, error: `ลองรีเซ็ตผิดหลายครั้ง กรุณารอ ${cooldown} วินาที` };
  }
  const account = accounts[idx];
  const validKey = await verifySecret(trimmedKey, account.salt, account.resetKeyHash);
  if (!validKey) {
    recordAuthFailure(lockoutKey);
    return { ok: false, error: 'ข้อมูลชื่อผู้ใช้หรือคีย์สำหรับรีเซ็ตรหัสไม่ถูกต้อง' };
  }
  clearAuthFailures(lockoutKey);

  const newSalt = generateSalt();
  const [newPasswordHash, newResetKeyHash] = await Promise.all([
    hashSecret(params.newPassword, newSalt),
    hashSecret(trimmedKey, newSalt),
  ]);

  const updatedAccount: BenchamaAccount = {
    ...account,
    salt: newSalt,
    passwordHash: newPasswordHash,
    resetKeyHash: newResetKeyHash,
    updatedAt: new Date().toISOString(),
  };
  accounts[idx] = updatedAccount;

  writeAccounts(accounts);
  void pushAccountToCloud(updatedAccount);
  return { ok: true };
}

export async function verifyAccountPasswordAndResetKey(params: {
  accountId: string;
  currentPassword: string;
  confirmPassword: string;
  resetKey: string;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  if (!params.currentPassword) {
    return { ok: false, error: 'กรุณากรอกรหัสผ่านเดิม' };
  }
  if (!params.confirmPassword) {
    return { ok: false, error: 'กรุณากรอกยืนยันรหัสผ่าน' };
  }
  if (params.currentPassword !== params.confirmPassword) {
    return { ok: false, error: 'รหัสผ่านเดิมและการยืนยันรหัสผ่านไม่ตรงกัน' };
  }
  const trimmedKey = params.resetKey.trim();
  if (!trimmedKey) {
    return { ok: false, error: 'กรุณากรอกคีย์รักษาความปลอดภัย' };
  }

  const accounts = readAccounts();
  const account = accounts.find((acc) => acc.id === params.accountId);
  if (!account) {
    return { ok: false, error: 'ไม่พบบัญชีผู้ใช้ กรุณาเข้าสู่ระบบใหม่' };
  }

  const lockoutKey = `secverify:${params.accountId}`;
  const cooldown = getAuthCooldownRemainingSec(lockoutKey);
  if (cooldown > 0) {
    return { ok: false, error: `ยืนยันตัวตนผิดหลายครั้ง กรุณารอ ${cooldown} วินาที` };
  }
  const passOk = await verifySecret(params.currentPassword, account.salt, account.passwordHash);
  if (!passOk) {
    recordAuthFailure(lockoutKey);
    return { ok: false, error: 'รหัสผ่านเดิมไม่ถูกต้อง' };
  }

  const keyOk = await verifySecret(trimmedKey, account.salt, account.resetKeyHash);
  if (!keyOk) {
    recordAuthFailure(lockoutKey);
    return { ok: false, error: 'คีย์รักษาความปลอดภัยไม่ถูกต้อง' };
  }
  clearAuthFailures(lockoutKey);

  return { ok: true };
}

export async function changeAccountPassword(params: {
  accountId: string;
  currentPassword: string;
  resetKey?: string;
  newPassword: string;
  confirmPassword: string;
}): Promise<{ ok: true; account: BenchamaAccount } | { ok: false; error: string }> {
  if (!params.currentPassword) {
    return { ok: false, error: 'กรุณากรอกรหัสผ่านเดิม' };
  }
  if (!params.newPassword || params.newPassword.length < 4) {
    return { ok: false, error: 'รหัสผ่านใหม่ต้องมีอย่างน้อย 4 ตัวอักษร' };
  }
  if (params.newPassword !== params.confirmPassword) {
    return { ok: false, error: 'รหัสผ่านใหม่และการยืนยันไม่ตรงกัน' };
  }
  if (params.currentPassword === params.newPassword) {
    return { ok: false, error: 'รหัสผ่านใหม่ควรแตกต่างจากรหัสผ่านปัจจุบัน' };
  }

  const accounts = readAccounts();
  const idx = accounts.findIndex((acc) => acc.id === params.accountId);
  if (idx === -1) {
    return { ok: false, error: 'ไม่พบบัญชีผู้ใช้ กรุณาเข้าสู่ระบบใหม่' };
  }

  const account = accounts[idx];
  const lockoutKey = `chpw:${params.accountId}`;
  const cooldown = getAuthCooldownRemainingSec(lockoutKey);
  if (cooldown > 0) {
    return { ok: false, error: `กรอกผิดหลายครั้ง กรุณารอ ${cooldown} วินาที` };
  }
  const passOk = await verifySecret(params.currentPassword, account.salt, account.passwordHash);
  if (!passOk) {
    recordAuthFailure(lockoutKey);
    return { ok: false, error: 'รหัสผ่านเดิมไม่ถูกต้อง' };
  }

  if (params.resetKey !== undefined) {
    const trimmedKey = params.resetKey.trim();
    if (!trimmedKey) {
      return { ok: false, error: 'กรุณากรอกคีย์รักษาความปลอดภัย' };
    }
    const keyOk = await verifySecret(trimmedKey, account.salt, account.resetKeyHash);
    if (!keyOk) {
      recordAuthFailure(lockoutKey);
      return { ok: false, error: 'คีย์รักษาความปลอดภัยไม่ถูกต้อง' };
    }
  }
  clearAuthFailures(lockoutKey);

  // Keep resetKeyHash valid under the existing salt so reset key continues to work seamlessly
  const newPasswordHash = await hashSecret(params.newPassword, account.salt);
  const updatedAccount: BenchamaAccount = {
    ...account,
    passwordHash: newPasswordHash,
    updatedAt: new Date().toISOString(),
  };
  accounts[idx] = updatedAccount;
  writeAccounts(accounts);
  void pushAccountToCloud(updatedAccount);
  return { ok: true, account: updatedAccount };
}

export async function adminResetAccountPassword(params: {
  adminAccountId: string;
  adminHandle: string;
  targetAccountId: string;
  newPassword: string;
  confirmPassword: string;
}): Promise<{ ok: true; account: BenchamaAccount } | { ok: false; error: string }> {
  if (!isBadgeManagerAccount(params.adminHandle)) {
    return { ok: false, error: 'เฉพาะผู้ดูแลระบบเท่านั้นที่สามารถเปลี่ยนรหัสผ่านได้' };
  }
  if (!params.newPassword || params.newPassword.length < 4) {
    return { ok: false, error: 'รหัสผ่านใหม่ต้องมีอย่างน้อย 4 ตัวอักษร' };
  }
  if (params.newPassword !== params.confirmPassword) {
    return { ok: false, error: 'รหัสผ่านใหม่และการยืนยันไม่ตรงกัน' };
  }

  const accounts = readAccounts();
  const idx = accounts.findIndex((acc) => acc.id === params.targetAccountId);
  if (idx < 0) {
    return { ok: false, error: 'ไม่พบบัญชีผู้ใช้' };
  }
  const target = accounts[idx];
  const newPasswordHash = await hashSecret(params.newPassword, target.salt);
  const updatedAccount: BenchamaAccount = {
    ...target,
    passwordHash: newPasswordHash,
    updatedAt: new Date().toISOString(),
  };
  accounts[idx] = updatedAccount;
  writeAccounts(accounts);
  notifyAccountsUpdated();
  void pushAccountToCloud(updatedAccount);
  return { ok: true, account: updatedAccount };
}

export async function verifyAdminConfirmationKey(
  adminAccountId: string,
  key: string
): Promise<{ ok: true } | { ok: false; error: string }> {
  const trimmed = key.trim();
  if (!trimmed) {
    return { ok: false, error: 'กรุณากรอกคีย์ยืนยันตัวตนของผู้ดูแลระบบ' };
  }
  const lockoutKey = `adminkey:${adminAccountId}`;
  const cooldown = getAuthCooldownRemainingSec(lockoutKey);
  if (cooldown > 0) {
    return { ok: false, error: `กรอกคีย์ผิดหลายครั้ง กรุณารอ ${cooldown} วินาที` };
  }
  const accounts = readAccounts();
  const account = accounts.find((acc) => acc.id === adminAccountId);
  if (!account) {
    return { ok: false, error: 'ไม่พบบัญชีผู้ดูแลระบบ' };
  }
  const [keyValid, passValid] = await Promise.all([
    verifySecret(trimmed, account.salt, account.resetKeyHash),
    verifySecret(trimmed, account.salt, account.passwordHash),
  ]);
  if (keyValid || passValid) {
    clearAuthFailures(lockoutKey);
    return { ok: true };
  }
  recordAuthFailure(lockoutKey);
  return { ok: false, error: 'คีย์ยืนยันไม่ถูกต้อง (กรุณากรอกคีย์กู้คืนหรือรหัสผ่านของคุณ)' };
}

export async function changeAccountResetKey(params: {
  accountId: string;
  currentPassword: string;
  confirmPassword: string;
  currentResetKey: string;
  newResetKey: string;
}): Promise<{ ok: true; account: BenchamaAccount } | { ok: false; error: string }> {
  const trimmedOldKey = params.currentResetKey.trim();
  const trimmedNewKey = params.newResetKey.trim();
  if (!params.currentPassword) {
    return { ok: false, error: 'กรุณากรอกรหัสผ่าน' };
  }
  if (!params.confirmPassword) {
    return { ok: false, error: 'กรุณากรอกยืนยันรหัสผ่าน' };
  }
  if (params.currentPassword !== params.confirmPassword) {
    return { ok: false, error: 'รหัสผ่านและการยืนยันรหัสผ่านไม่ตรงกัน' };
  }
  if (!trimmedOldKey) {
    return { ok: false, error: 'กรุณากรอกคีย์เดิม' };
  }
  if (trimmedNewKey.length < 4) {
    return { ok: false, error: 'คีย์ใหม่ต้องมีอย่างน้อย 4 ตัวอักษร' };
  }
  if (trimmedOldKey === trimmedNewKey) {
    return { ok: false, error: 'คีย์ใหม่ควรแตกต่างจากคีย์เดิม' };
  }

  const accounts = readAccounts();
  const idx = accounts.findIndex((acc) => acc.id === params.accountId);
  if (idx === -1) {
    return { ok: false, error: 'ไม่พบบัญชีผู้ใช้ กรุณาเข้าสู่ระบบใหม่' };
  }

  const account = accounts[idx];
  const lockoutKey = `chkey:${params.accountId}`;
  const cooldown = getAuthCooldownRemainingSec(lockoutKey);
  if (cooldown > 0) {
    return { ok: false, error: `กรอกผิดหลายครั้ง กรุณารอ ${cooldown} วินาที` };
  }
  const passOk = await verifySecret(params.currentPassword, account.salt, account.passwordHash);
  if (!passOk) {
    recordAuthFailure(lockoutKey);
    return { ok: false, error: 'รหัสผ่านไม่ถูกต้อง' };
  }

  const keyOk = await verifySecret(trimmedOldKey, account.salt, account.resetKeyHash);
  if (!keyOk) {
    recordAuthFailure(lockoutKey);
    return { ok: false, error: 'คีย์เดิมไม่ถูกต้อง' };
  }
  clearAuthFailures(lockoutKey);

  const newResetKeyHash = await hashSecret(trimmedNewKey, account.salt);
  const updatedAccount: BenchamaAccount = {
    ...account,
    resetKeyHash: newResetKeyHash,
    updatedAt: new Date().toISOString(),
  };
  accounts[idx] = updatedAccount;
  writeAccounts(accounts);
  void pushAccountToCloud(updatedAccount);
  return { ok: true, account: updatedAccount };
}

export async function changeAccountUsername(params: {
  accountId: string;
  newUsername: string;
}): Promise<{ ok: true; account: BenchamaAccount } | { ok: false; error: string }> {
  const username = normalizeUsername(params.newUsername);
  const handle = username;

  if (!username) {
    return { ok: false, error: 'กรุณากรอกชื่อผู้ใช้' };
  }
  if (username.length < 3) {
    return { ok: false, error: 'ชื่อผู้ใช้ต้องมีอย่างน้อย 3 ตัวอักษร' };
  }
  if (handle.length > 40) {
    return { ok: false, error: 'ชื่อผู้ใช้ต้องไม่เกิน 40 ตัวอักษร' };
  }
  if (!/^[a-z0-9._-]+$/i.test(handle)) {
    return {
      ok: false,
      error: 'ชื่อผู้ใช้ใช้ได้เฉพาะตัวอักษรภาษาอังกฤษ ตัวเลข จุด ขีดล่าง และขีดกลาง',
    };
  }

  const accounts = readAccounts();
  const idx = accounts.findIndex((acc) => acc.id === params.accountId);
  if (idx === -1) {
    return { ok: false, error: 'ไม่พบบัญชีผู้ใช้ กรุณาเข้าสู่ระบบใหม่' };
  }

  const current = accounts[idx];
  if (handle === current.handle && username === current.username) {
    return { ok: true, account: current };
  }

  if (username !== current.username) {
    const localConflict = accounts.some(
      (acc) => acc.id !== params.accountId && acc.username === username
    );
    if (localConflict) {
      return { ok: false, error: 'ชื่อผู้ใช้นี้มีในระบบแล้ว กรุณาใช้ชื่ออื่น' };
    }

    const existingCloud = await fetchCloudAccountByUsername(username);
    if (existingCloud && existingCloud.id !== params.accountId) {
      if (!accounts.some((acc) => acc.id === existingCloud.id)) {
        writeAccounts([...accounts, applySpecialAccountDefaults(existingCloud)]);
      }
      return { ok: false, error: 'ชื่อผู้ใช้นี้มีในระบบแล้ว กรุณาใช้ชื่ออื่น' };
    }
  }

  const baseUpdated: BenchamaAccount = applySpecialAccountDefaults({
    ...current,
    username,
    handle,
    updatedAt: new Date().toISOString(),
  });

  const nextAccounts = accounts.map((acc, i) => (i === idx ? baseUpdated : acc));
  try {
    writeAccounts(nextAccounts);
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'ไม่สามารถเปลี่ยนชื่อผู้ใช้ได้',
    };
  }
  void pushAccountToCloud(baseUpdated);
  if (getStoredSessionId() === baseUpdated.id) {
    setSessionAccountId(baseUpdated.id, baseUpdated);
  }
  return { ok: true, account: baseUpdated };
}

export function saveBenchamaProfile(
  accountId: string,
  profile: BenchamaProfile
): { ok: true; account: BenchamaAccount } | { ok: false; error: string } {
  const trimmedName = profile.displayName.trim();
  if (!trimmedName) {
    return { ok: false, error: 'กรุณากรอกชื่อที่แสดงบนโปรไฟล์' };
  }
  if (trimmedName.length > 60) {
    return { ok: false, error: 'ชื่อที่แสดงต้องไม่เกิน 60 ตัวอักษร' };
  }
  const trimmedBio = profile.bio.trim().slice(0, 160);
  const accounts = readAccounts();
  const idx = accounts.findIndex((acc) => acc.id === accountId);
  if (idx === -1) {
    return { ok: false, error: 'ไม่พบบัญชีผู้ใช้ กรุณาเข้าสู่ระบบใหม่อีกครั้ง' };
  }

  const existing = accounts[idx].profile;
  const isSpecialNa = isSpecialNaAccount(accounts[idx].handle);
  const gradeLevel = isSpecialNa
    ? 'N'
    : profile.gradeLevel !== undefined
      ? profile.gradeLevel.trim().slice(0, 20)
      : (existing.gradeLevel ?? '').trim();
  const room = isSpecialNa
    ? 'A'
    : profile.room !== undefined
      ? profile.room.trim().slice(0, 16)
      : (existing.room ?? '').trim();
  const birthday = '';
  const legacyClassroom = (profile.classroom ?? '').trim().slice(0, 32);
  const classroom = isSpecialNa
    ? 'N/A'
    : gradeLevel && room
      ? `${gradeLevel}/${room}`
      : gradeLevel || (room ? `ห้อง ${room}` : legacyClassroom);

  const updated: BenchamaAccount = {
    ...accounts[idx],
    profileCompleted: true,
    profile: {
      displayName: trimmedName,
      gradeLevel,
      room,
      classroom,
      birthday,
      bio: trimmedBio,
      avatarDataUrl: profile.avatarDataUrl,
      cardBgDataUrl:
        profile.cardBgDataUrl !== undefined
          ? profile.cardBgDataUrl
          : existing.cardBgDataUrl ?? null,
      cardBackBgDataUrl:
        profile.cardBackBgDataUrl !== undefined
          ? profile.cardBackBgDataUrl
          : existing.cardBackBgDataUrl ?? null,
      appTheme:
        profile.appTheme !== undefined
          ? profile.appTheme
          : existing.appTheme ?? 'sky',
      appBgTexture:
        profile.appBgTexture !== undefined
          ? profile.appBgTexture
          : existing.appBgTexture ?? 'none',
      appLanguage:
        profile.appLanguage !== undefined
          ? profile.appLanguage
          : existing.appLanguage ?? 'th',
      cardFoil:
        profile.cardFoil !== undefined
          ? profile.cardFoil
          : existing.cardFoil ?? 'aurora',
      cardTexture:
        profile.cardTexture !== undefined
          ? profile.cardTexture
          : existing.cardTexture ?? 'dots',
      cardStyle:
        profile.cardStyle !== undefined
          ? profile.cardStyle
          : existing.cardStyle ?? 'classic',
      studentId: '',
      showStudentIdOnCard: false,
      customSyncCode:
        profile.customSyncCode !== undefined
          ? cleanCustomSyncCode(profile.customSyncCode)
          : cleanCustomSyncCode(existing.customSyncCode),
      customButtonLabel:
        profile.customButtonLabel !== undefined
          ? (profile.customButtonLabel ?? '').trim().slice(0, 40)
          : (existing.customButtonLabel ?? ''),
      customButtonUrl:
        profile.customButtonUrl !== undefined
          ? (profile.customButtonUrl ?? '').trim().slice(0, 300)
          : (existing.customButtonUrl ?? ''),
      teacherRoleTitle:
        profile.teacherRoleTitle !== undefined
          ? profile.teacherRoleTitle
          : existing.teacherRoleTitle,
      badgeType:
        profile.badgeType !== undefined ? profile.badgeType : (existing.badgeType ?? null),
      grantedBadges:
        profile.grantedBadges !== undefined
          ? profile.grantedBadges
          : existing.grantedBadges,
      showBadge:
        profile.showBadge !== undefined
          ? profile.showBadge
          : existing.showBadge,
      badgeNotifications:
        profile.badgeNotifications !== undefined
          ? profile.badgeNotifications
          : existing.badgeNotifications,
      dataVisibility: resolveDataVisibility(
        profile.dataVisibility ?? existing.dataVisibility
      ),
    },
    updatedAt: new Date().toISOString(),
  };

  accounts[idx] = updated;
  try {
    writeAccounts(accounts);
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'ไม่สามารถบันทึกโปรไฟล์ได้',
    };
  }
  void pushAccountToCloud(updated);
  if (getStoredSessionId() === updated.id) {
    setSessionAccountId(updated.id, updated);
  }
  return { ok: true, account: updated };
}

export function toggleAccountBadgeGrant(params: {
  managerAccountId: string;
  managerHandle: string;
  targetAccountId: string;
  badgeType: AccountBadgeType;
}):
  | { ok: true; account: BenchamaAccount; added: boolean }
  | { ok: false; error: string } {
  if (!isBadgeManagerAccount(params.managerHandle)) {
    return { ok: false, error: 'ไม่มีสิทธิ์กำหนดเครื่องหมายยืนยันบัญชี' };
  }
  const accounts = readAccounts();
  const idx = accounts.findIndex((acc) => acc.id === params.targetAccountId);
  if (idx === -1) {
    return { ok: false, error: 'ไม่พบบัญชีผู้ใช้' };
  }

  const target = accounts[idx];
  const currentGranted = getAccountGrantedBadges(target);
  const alreadyHas = currentGranted.includes(params.badgeType);
  const nextGranted = alreadyHas
    ? currentGranted.filter((b) => b !== params.badgeType)
    : [...currentGranted, params.badgeType];

  let nextActive: AccountBadgeType | 'none' | null =
    target.profile.badgeType ?? null;
  if (!alreadyHas) {
    nextActive = params.badgeType;
  } else if (nextActive === params.badgeType || !isValidBadgeType(nextActive)) {
    nextActive = nextGranted[0] ?? 'none';
  } else if (!nextGranted.includes(nextActive)) {
    nextActive = nextGranted[0] ?? 'none';
  }

  const nowIso = new Date().toISOString();
  const prevNotifs = Array.isArray(target.profile.badgeNotifications)
    ? target.profile.badgeNotifications
    : [];
  const nextNotifs = alreadyHas
    ? prevNotifs
    : [
        {
          id: `bdg_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
          badgeType: params.badgeType,
          grantedByAccountId: params.managerAccountId,
          grantedAt: nowIso,
        },
        ...prevNotifs,
      ].slice(0, 20);

  const updated: BenchamaAccount = {
    ...target,
    profile: {
      ...target.profile,
      grantedBadges: nextGranted,
      badgeType: nextActive,
      showBadge: !alreadyHas ? true : target.profile.showBadge ?? true,
      badgeNotifications: nextNotifs,
    },
    updatedAt: nowIso,
  };
  accounts[idx] = updated;
  try {
    writeAccounts(accounts);
    notifyAccountsUpdated();
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'ไม่สามารถบันทึกติ๊กถูกได้',
    };
  }
  void pushAccountToCloud(updated);
  if (getStoredSessionId() === updated.id) {
    setSessionAccountId(updated.id, updated);
  }
  return { ok: true, account: updated, added: !alreadyHas };
}

export function clearAllAccountBadges(
  managerHandle: string,
  targetAccountId: string
): { ok: true; account: BenchamaAccount } | { ok: false; error: string } {
  if (!isBadgeManagerAccount(managerHandle)) {
    return { ok: false, error: 'ไม่มีสิทธิ์กำหนดเครื่องหมายยืนยันบัญชี' };
  }
  const accounts = readAccounts();
  const idx = accounts.findIndex((acc) => acc.id === targetAccountId);
  if (idx === -1) {
    return { ok: false, error: 'ไม่พบบัญชีผู้ใช้' };
  }
  const updated: BenchamaAccount = {
    ...accounts[idx],
    profile: {
      ...accounts[idx].profile,
      grantedBadges: [],
      badgeType: 'none',
    },
    updatedAt: new Date().toISOString(),
  };
  accounts[idx] = updated;
  try {
    writeAccounts(accounts);
    notifyAccountsUpdated();
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'ไม่สามารถนำติ๊กถูกออกได้',
    };
  }
  void pushAccountToCloud(updated);
  if (getStoredSessionId() === updated.id) {
    setSessionAccountId(updated.id, updated);
  }
  return { ok: true, account: updated };
}

export function saveAccountBadgePreferences(params: {
  accountId: string;
  showBadge: boolean;
  activeBadge?: AccountBadgeType | null;
}): { ok: true; account: BenchamaAccount } | { ok: false; error: string } {
  const accounts = readAccounts();
  const idx = accounts.findIndex((acc) => acc.id === params.accountId);
  if (idx === -1) {
    return { ok: false, error: 'ไม่พบบัญชีผู้ใช้' };
  }
  const target = accounts[idx];
  const granted = getAccountGrantedBadges(target);
  const chosenBadge =
    params.activeBadge && granted.includes(params.activeBadge)
      ? params.activeBadge
      : isValidBadgeType(target.profile.badgeType) &&
          granted.includes(target.profile.badgeType)
        ? target.profile.badgeType
        : (granted[0] ?? 'none');

  const updated: BenchamaAccount = {
    ...target,
    profile: {
      ...target.profile,
      showBadge: Boolean(params.showBadge),
      badgeType: chosenBadge,
    },
    updatedAt: new Date().toISOString(),
  };
  accounts[idx] = updated;
  try {
    writeAccounts(accounts);
    notifyAccountsUpdated();
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'ไม่สามารถบันทึกการตั้งค่าติ๊กถูกได้',
    };
  }
  void pushAccountToCloud(updated);
  if (getStoredSessionId() === updated.id) {
    setSessionAccountId(updated.id, updated);
  }
  return { ok: true, account: updated };
}

export function saveDataVisibility(
  accountId: string,
  nextVisibility: ProfileDataVisibility
): { ok: true; account: BenchamaAccount } | { ok: false; error: string } {
  const accounts = readAccounts();
  const idx = accounts.findIndex((acc) => acc.id === accountId);
  if (idx === -1) {
    return { ok: false, error: 'ไม่พบบัญชีผู้ใช้' };
  }
  const normalized = resolveDataVisibility(nextVisibility);
  const updated: BenchamaAccount = {
    ...accounts[idx],
    profile: {
      ...accounts[idx].profile,
      dataVisibility: normalized,
    },
    updatedAt: new Date().toISOString(),
  };
  accounts[idx] = updated;
  try {
    writeAccounts(accounts);
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'ไม่สามารถบันทึกการตั้งค่าได้',
    };
  }
  void pushAccountToCloud(updated);
  if (getStoredSessionId() === updated.id) {
    setSessionAccountId(updated.id, updated);
  }
  return { ok: true, account: updated };
}

export function resizeImageFileToDataUrl(
  file: File,
  maxSize = 360,
  quality = 0.82,
  maxDataUrlChars = 240_000
): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!file.type.startsWith('image/')) {
      reject(new Error('กรุณาเลือกไฟล์รูปภาพเท่านั้น'));
      return;
    }

    const reader = new FileReader();
    reader.onerror = () => reject(new Error('ไม่สามารถอ่านไฟล์รูปภาพได้'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('ไฟล์รูปภาพไม่ถูกต้อง'));
      img.onload = () => {
        const canvas = document.createElement('canvas');
        let scale = Math.min(1, maxSize / Math.max(img.width, img.height));
        let q = quality;
        let dataUrl = '';

        for (let attempt = 0; attempt < 6; attempt += 1) {
          const width = Math.max(1, Math.round(img.width * scale));
          const height = Math.max(1, Math.round(img.height * scale));
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            reject(new Error('เบราว์เซอร์ไม่รองรับการปรับขนาดรูปภาพ'));
            return;
          }
          ctx.drawImage(img, 0, 0, width, height);
          dataUrl = canvas.toDataURL('image/jpeg', q);
          if (dataUrl.length <= maxDataUrlChars) break;
          q = Math.max(0.42, q - 0.12);
          scale *= 0.82;
        }
        resolve(dataUrl);
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}
