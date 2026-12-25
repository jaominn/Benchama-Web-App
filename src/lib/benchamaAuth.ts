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
  fetchCloudAccountByUsername,
  pushAccountToCloud,
} from './benchamaCloudSync';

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
}

export const GRADE_OPTIONS = ['ม.1', 'ม.2', 'ม.3', 'ม.4', 'ม.5', 'ม.6'] as const;
export const ROOM_OPTIONS = Array.from({ length: 16 }, (_, i) => String(i + 1));

export function normalizeGradeChoice(raw?: string): string {
  const value = (raw ?? '').trim();
  const match = /[1-6]/.exec(value);
  return match ? `ม.${match[0]}` : '';
}

export function normalizeRoomChoice(raw?: string): string {
  const value = (raw ?? '').trim();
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
};

export function getSpecialSyncCode(handle?: string): string | null {
  const normalized = (handle ?? '').trim().toLowerCase().replace(/^@+/, '');
  return SPECIAL_SYNC_CODES[normalized] ?? null;
}

/**
 * Generates the standardized BenchamaID room sync code:
 * BJ + M{grade} + R{room zero-padded to 2 digits} + C
 * Example: ม.4 ห้อง 12 -> BJM4R12C, ม.1 ห้อง 1 -> BJM1R01C
 * Special accounts @report, @camp, @test, @feedback use BJ-REPORT, BJ-CAMP, BJ-TEST, BJ-FEEDBACK.
 */
export function formatRoomSyncCode(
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

export function formatClassLabel(
  profile: BenchamaProfile,
  handle?: string
): string {
  if (getSpecialSyncCode(handle)) {
    return '';
  }
  const grade = (profile.gradeLevel ?? '').trim();
  const room = (profile.room ?? '').trim();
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
const SCHEDULE_STORAGE_PREFIX = 'benchamaid_schedules_v1_';
const ACCOUNTS_RESET_KEY = 'benchamaid_accounts_reset_v1';
const ACCOUNTS_RESET_TOKEN = '2026-12-23-clear-all-accounts-1';

export const ACCOUNT_RECOVERY_DAYS = 3;
const ACCOUNT_RECOVERY_MS = ACCOUNT_RECOVERY_DAYS * 24 * 60 * 60 * 1000;

export const BENCHAMA_EMBLEM_URL = '/assets/aistudio/IMG_9418_00397fe5.png';

export function clearAllAccounts(): void {
  try {
    localStorage.removeItem(ACCOUNTS_STORAGE_KEY);
    localStorage.removeItem(SESSION_STORAGE_KEY);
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
    clearAllAccounts();
    localStorage.setItem(ACCOUNTS_RESET_KEY, ACCOUNTS_RESET_TOKEN);
  } catch {
    // Ignore storage errors during one-time reset
  }
}

function toHex(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

function generateSalt(): string {
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    const bytes = new Uint8Array(16);
    crypto.getRandomValues(bytes);
    return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  }
  return `${Date.now().toString(16)}-${Math.random().toString(16).slice(2)}`;
}

async function hashSecret(secret: string, salt: string): Promise<string> {
  const input = `${salt}::${secret}`;
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const data = new TextEncoder().encode(input);
    const digest = await crypto.subtle.digest('SHA-256', data);
    return toHex(digest);
  }
  // Minimal deterministic fallback for non-secure preview origins
  let hash = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

export function normalizeUsername(raw: string): string {
  return raw.trim().replace(/^@+/, '').replace(/\s+/g, '').toLowerCase();
}

export function cleanHandle(raw: string): string {
  return raw.trim().replace(/^@+/, '').replace(/\s+/g, '');
}

let cachedAccountsRaw: string | null = null;
let cachedAccountsList: BenchamaAccount[] = [];

function readAccounts(): BenchamaAccount[] {
  ensureAccountsReset();
  try {
    const raw = localStorage.getItem(ACCOUNTS_STORAGE_KEY);
    if (!raw) {
      cachedAccountsRaw = null;
      cachedAccountsList = [];
      return [];
    }

    const now = Date.now();
    let baseList: BenchamaAccount[];
    if (raw === cachedAccountsRaw) {
      baseList = cachedAccountsList;
    } else {
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) {
        cachedAccountsRaw = raw;
        cachedAccountsList = [];
        return [];
      }
      baseList = parsed as BenchamaAccount[];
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
    try {
      localStorage.setItem(ACCOUNTS_STORAGE_KEY, nextRaw);
    } catch {
      // Ignore storage errors during background purge
    }
    const sessionId = localStorage.getItem(SESSION_STORAGE_KEY);
    if (sessionId && !kept.some((acc) => acc.id === sessionId)) {
      localStorage.removeItem(SESSION_STORAGE_KEY);
    }

    return kept;
  } catch {
    return [];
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
    if (!e.key || e.key === ACCOUNTS_STORAGE_KEY || e.key === SESSION_STORAGE_KEY) {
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
  try {
    const raw = JSON.stringify(accounts);
    localStorage.setItem(ACCOUNTS_STORAGE_KEY, raw);
    cachedAccountsRaw = raw;
    cachedAccountsList = accounts;
    notifyAccountsUpdated();
  } catch {
    throw new Error('พื้นที่จัดเก็บในเบราว์เซอร์เต็ม กรุณาลองใช้รูปภาพที่มีขนาดเล็กลง');
  }
}

export function replaceAccountsFromCloud(cloudAccounts: BenchamaAccount[]): void {
  ensureAccountsReset();
  const now = Date.now();
  const kept: BenchamaAccount[] = [];
  for (const acc of cloudAccounts) {
    if (!acc || typeof acc.id !== 'string' || typeof acc.username !== 'string') continue;
    if (acc.deletedAt) {
      const deletedMs = new Date(acc.deletedAt).getTime();
      if (!Number.isNaN(deletedMs) && now - deletedMs >= ACCOUNT_RECOVERY_MS) {
        void deleteAccountFromCloud(acc.id);
        continue;
      }
    }
    kept.push(acc);
  }
  const raw = JSON.stringify(kept);
  if (raw === cachedAccountsRaw) return;
  try {
    localStorage.setItem(ACCOUNTS_STORAGE_KEY, raw);
    cachedAccountsRaw = raw;
    cachedAccountsList = kept;
    const sessionId = localStorage.getItem(SESSION_STORAGE_KEY);
    if (sessionId && kept.length > 0 && !kept.some((acc) => acc.id === sessionId && !acc.deletedAt)) {
      localStorage.removeItem(SESSION_STORAGE_KEY);
    }
  } catch {
    cachedAccountsRaw = raw;
    cachedAccountsList = kept;
  }
  notifyAccountsUpdated();
}

export function listAllAccounts(): BenchamaAccount[] {
  return readAccounts().filter((acc) => !acc.deletedAt);
}

export function getSessionAccount(): BenchamaAccount | null {
  ensureAccountsReset();
  try {
    const id = localStorage.getItem(SESSION_STORAGE_KEY);
    if (!id) return null;
    const accounts = readAccounts();
    const found = accounts.find((acc) => acc.id === id) ?? null;
    if (!found || found.deletedAt) return null;
    return found;
  } catch {
    return null;
  }
}

export function setSessionAccountId(id: string | null): void {
  try {
    if (id) {
      localStorage.setItem(SESSION_STORAGE_KEY, id);
    } else {
      localStorage.removeItem(SESSION_STORAGE_KEY);
    }
  } catch {
    // Ignore storage error on session clearing
  }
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
  setSessionAccountId(updated.id);
  return { ok: true, account: updated };
}

export async function registerAccount(params: {
  username: string;
  password: string;
  confirmPassword: string;
  resetKey: string;
}): Promise<{ ok: true; account: BenchamaAccount } | { ok: false; error: string }> {
  const handle = cleanHandle(params.username);
  const username = normalizeUsername(params.username);

  if (!username) {
    return { ok: false, error: 'กรุณาสร้างชื่อผู้ใช้' };
  }
  if (username.length < 3) {
    return { ok: false, error: 'ชื่อผู้ใช้ต้องมีอย่างน้อย 3 ตัวอักษร' };
  }
  if (!/^[a-z0-9._-]+$/i.test(handle)) {
    return { ok: false, error: 'ชื่อผู้ใช้ใช้ได้เฉพาะตัวอักษรภาษาอังกฤษ ตัวเลข จุด ขีดล่าง และขีดกลาง' };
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
  const newAccount: BenchamaAccount = {
    id: `bid_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    username,
    handle,
    salt,
    passwordHash,
    resetKeyHash,
    profileCompleted: false,
    profile: {
      displayName: '',
      classroom: '',
      bio: '',
      avatarDataUrl: null,
    },
    createdAt: now,
    updatedAt: now,
  };

  writeAccounts([...accounts, newAccount]);
  void pushAccountToCloud(newAccount);
  setSessionAccountId(newAccount.id);

  return { ok: true, account: newAccount };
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

  const accounts = readAccounts();
  let account = accounts.find((acc) => acc.username === username);
  if (!account) {
    const cloudAccount = await fetchCloudAccountByUsername(username);
    if (cloudAccount) {
      account = cloudAccount;
      writeAccounts([...accounts.filter((a) => a.id !== cloudAccount.id), cloudAccount]);
    }
  }
  if (!account) {
    return { ok: false, error: 'ไม่พบบัญชีผู้ใช้หรือรหัสผ่านไม่ถูกต้อง' };
  }

  const candidateHash = await hashSecret(params.password, account.salt);
  if (candidateHash !== account.passwordHash) {
    return { ok: false, error: 'ไม่พบบัญชีผู้ใช้หรือรหัสผ่านไม่ถูกต้อง' };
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

  setSessionAccountId(account.id);
  return { ok: true, account };
}

export async function verifyAccountPassword(
  accountId: string,
  password: string
): Promise<{ ok: true } | { ok: false; error: string }> {
  if (!password) {
    return { ok: false, error: 'กรุณากรอกรหัสผ่าน' };
  }
  const accounts = readAccounts();
  const account = accounts.find((acc) => acc.id === accountId);
  if (!account) {
    return { ok: false, error: 'ไม่พบบัญชีผู้ใช้ กรุณาเข้าสู่ระบบใหม่' };
  }
  const candidateHash = await hashSecret(password, account.salt);
  if (candidateHash !== account.passwordHash) {
    return { ok: false, error: 'รหัสผ่านไม่ถูกต้อง' };
  }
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
  const accounts = readAccounts();
  const account = accounts.find((acc) => acc.id === accountId);
  if (!account) {
    return { ok: false, error: 'ไม่พบบัญชีผู้ใช้ กรุณาเข้าสู่ระบบใหม่' };
  }
  const candidateHash = await hashSecret(trimmedKey, account.salt);
  if (candidateHash !== account.resetKeyHash) {
    return { ok: false, error: 'คีย์สำหรับรีเซ็ตรหัสไม่ถูกต้อง' };
  }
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

  const account = accounts[idx];
  const candidateKeyHash = await hashSecret(trimmedKey, account.salt);
  if (candidateKeyHash !== account.resetKeyHash) {
    return { ok: false, error: 'ข้อมูลชื่อผู้ใช้หรือคีย์สำหรับรีเซ็ตรหัสไม่ถูกต้อง' };
  }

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

  const candidatePassHash = await hashSecret(params.currentPassword, account.salt);
  if (candidatePassHash !== account.passwordHash) {
    return { ok: false, error: 'รหัสผ่านเดิมไม่ถูกต้อง' };
  }

  const candidateKeyHash = await hashSecret(trimmedKey, account.salt);
  if (candidateKeyHash !== account.resetKeyHash) {
    return { ok: false, error: 'คีย์รักษาความปลอดภัยไม่ถูกต้อง' };
  }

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
  const candidateHash = await hashSecret(params.currentPassword, account.salt);
  if (candidateHash !== account.passwordHash) {
    return { ok: false, error: 'รหัสผ่านเดิมไม่ถูกต้อง' };
  }

  if (params.resetKey !== undefined) {
    const trimmedKey = params.resetKey.trim();
    if (!trimmedKey) {
      return { ok: false, error: 'กรุณากรอกคีย์รักษาความปลอดภัย' };
    }
    const candidateKeyHash = await hashSecret(trimmedKey, account.salt);
    if (candidateKeyHash !== account.resetKeyHash) {
      return { ok: false, error: 'คีย์รักษาความปลอดภัยไม่ถูกต้อง' };
    }
  }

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
  const candidatePassHash = await hashSecret(params.currentPassword, account.salt);
  if (candidatePassHash !== account.passwordHash) {
    return { ok: false, error: 'รหัสผ่านไม่ถูกต้อง' };
  }

  const candidateOldKeyHash = await hashSecret(trimmedOldKey, account.salt);
  if (candidateOldKeyHash !== account.resetKeyHash) {
    return { ok: false, error: 'คีย์เดิมไม่ถูกต้อง' };
  }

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
  const gradeLevel =
    profile.gradeLevel !== undefined
      ? profile.gradeLevel.trim().slice(0, 20)
      : (existing.gradeLevel ?? '').trim();
  const room =
    profile.room !== undefined
      ? profile.room.trim().slice(0, 16)
      : (existing.room ?? '').trim();
  const birthday =
    profile.birthday !== undefined
      ? profile.birthday.trim().slice(0, 10)
      : (existing.birthday ?? '').trim();
  const legacyClassroom = (profile.classroom ?? '').trim().slice(0, 32);
  const classroom =
    gradeLevel && room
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
      studentId:
        profile.studentId !== undefined
          ? profile.studentId.trim().slice(0, 32)
          : (existing.studentId ?? '').trim().slice(0, 32),
      showStudentIdOnCard:
        profile.showStudentIdOnCard !== undefined
          ? Boolean(profile.showStudentIdOnCard)
          : Boolean(existing.showStudentIdOnCard),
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
