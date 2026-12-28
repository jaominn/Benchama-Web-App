const PBKDF2_ITERATIONS = 120_000;
const PBKDF2_PREFIX = 'pbkdf2$';
const DM_ENC_PREFIX = 'enc1:';
const DM_KEY_CONTEXT = 'benchamaid-dm-aes256gcm-v1::';
const AUTH_LOCKOUT_STORAGE_KEY = 'benchamaid_auth_lockout_v1';

interface LockoutRecord {
  failures: number;
  lockedUntilMs: number;
  lastFailureMs: number;
}

const keyCache = new Map<string, CryptoKey>();

function hasSubtleCrypto(): boolean {
  return (
    typeof crypto !== 'undefined' &&
    typeof crypto.getRandomValues === 'function' &&
    Boolean(crypto.subtle)
  );
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function base64ToBytes(b64: string): Uint8Array {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return copy.buffer;
}

/**
 * Constant-time string comparison to avoid timing side-channel leaks.
 */
export function timingSafeEqual(a: string, b: string): boolean {
  const maxLen = Math.max(a.length, b.length);
  let diff = a.length ^ b.length;
  for (let i = 0; i < maxLen; i += 1) {
    const ca = i < a.length ? a.charCodeAt(i) : 0;
    const cb = i < b.length ? b.charCodeAt(i) : 0;
    diff |= ca ^ cb;
  }
  return diff === 0;
}

/**
 * Generates a 256-bit cryptographically secure random salt (64 hex chars).
 */
export function generateCryptoSalt(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    const bytes = new Uint8Array(32);
    crypto.getRandomValues(bytes);
    return bytesToHex(bytes);
  }
  throw new Error('เบราว์เซอร์ไม่รองรับการสร้างค่าความปลอดภัยแบบสุ่ม');
}

async function legacySha256Hash(secret: string, salt: string): Promise<string> {
  const input = `${salt}::${secret}`;
  if (hasSubtleCrypto()) {
    const data = new TextEncoder().encode(input);
    const digest = await crypto.subtle.digest('SHA-256', data);
    return bytesToHex(new Uint8Array(digest));
  }
  let hash = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

/**
 * Derives a hardened PBKDF2-HMAC-SHA256 hash encoded as `pbkdf2$<iter>$<hex>`.
 * Output length for 120,000 iterations is 78 chars (fits cleanly inside 128-char rules limit).
 */
export async function deriveSecretHash(
  secret: string,
  salt: string,
  iterations = PBKDF2_ITERATIONS
): Promise<string> {
  if (!hasSubtleCrypto()) {
    throw new Error('เบราว์เซอร์นี้ไม่รองรับการเข้ารหัสความปลอดภัยสูง (Web Crypto)');
  }
  const safeIter = Math.max(10_000, Math.min(600_000, Math.floor(iterations)));
  const enc = new TextEncoder();
  const baseKey = await crypto.subtle.importKey(
    'raw',
    enc.encode(secret),
    'PBKDF2',
    false,
    ['deriveBits']
  );
  const bits = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: enc.encode(`benchamaid::${salt}`),
      iterations: safeIter,
      hash: 'SHA-256',
    },
    baseKey,
    256
  );
  return `${PBKDF2_PREFIX}${safeIter}$${bytesToHex(new Uint8Array(bits))}`;
}

export function isLegacyHash(storedHash: string): boolean {
  return !storedHash.startsWith(PBKDF2_PREFIX);
}

/**
 * Verifies a password or reset key against either PBKDF2 or legacy SHA-256 hashes
 * using constant-time comparison.
 */
export async function verifySecretHash(
  secret: string,
  salt: string,
  storedHash: string
): Promise<boolean> {
  if (!secret || !salt || !storedHash) return false;
  if (storedHash.startsWith(PBKDF2_PREFIX)) {
    const parts = storedHash.split('$');
    if (parts.length !== 3) return false;
    const iter = Number.parseInt(parts[1], 10);
    if (!Number.isFinite(iter) || iter < 10_000 || iter > 600_000) return false;
    const candidate = await deriveSecretHash(secret, salt, iter);
    return timingSafeEqual(candidate, storedHash);
  }
  const legacyCandidate = await legacySha256Hash(secret, salt);
  return timingSafeEqual(legacyCandidate, storedHash);
}

/* -------------------- Progressive Brute-Force Lockout -------------------- */

function readLockoutMap(): Record<string, LockoutRecord> {
  try {
    const raw = localStorage.getItem(AUTH_LOCKOUT_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    return parsed && typeof parsed === 'object'
      ? (parsed as Record<string, LockoutRecord>)
      : {};
  } catch {
    return {};
  }
}

function writeLockoutMap(map: Record<string, LockoutRecord>): void {
  try {
    localStorage.setItem(AUTH_LOCKOUT_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage quota errors
  }
}

export function getAuthCooldownRemainingSec(scopeKey: string): number {
  const key = scopeKey.trim().toLowerCase();
  if (!key) return 0;
  const map = readLockoutMap();
  const rec = map[key];
  if (!rec) return 0;
  const remainingMs = rec.lockedUntilMs - Date.now();
  if (remainingMs <= 0) return 0;
  return Math.ceil(remainingMs / 1000);
}

export function recordAuthFailure(scopeKey: string): {
  failures: number;
  lockedSeconds: number;
} {
  const key = scopeKey.trim().toLowerCase();
  if (!key) return { failures: 0, lockedSeconds: 0 };
  const now = Date.now();
  const map = readLockoutMap();
  const prev = map[key];
  // Reset streak if last failure was > 15 minutes ago
  const failures =
    prev && now - prev.lastFailureMs < 15 * 60 * 1000 ? prev.failures + 1 : 1;
  let lockMs = 0;
  if (failures >= 10) lockMs = 5 * 60 * 1000;
  else if (failures >= 8) lockMs = 2 * 60 * 1000;
  else if (failures >= 5) lockMs = 30 * 1000;
  map[key] = {
    failures,
    lockedUntilMs: lockMs > 0 ? now + lockMs : 0,
    lastFailureMs: now,
  };
  writeLockoutMap(map);
  return { failures, lockedSeconds: Math.ceil(lockMs / 1000) };
}

export function clearAuthFailures(scopeKey: string): void {
  const key = scopeKey.trim().toLowerCase();
  if (!key) return;
  const map = readLockoutMap();
  if (key in map) {
    delete map[key];
    writeLockoutMap(map);
  }
}

/* -------------------- AES-256-GCM DM Encryption -------------------- */

async function getDmThreadAesKey(threadId: string): Promise<CryptoKey> {
  const cached = keyCache.get(threadId);
  if (cached) return cached;

  const enc = new TextEncoder();
  const rawMaterial = enc.encode(`${DM_KEY_CONTEXT}${threadId}`);
  const keyDigest = await crypto.subtle.digest('SHA-256', rawMaterial);
  const aesKey = await crypto.subtle.importKey(
    'raw',
    keyDigest,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
  if (keyCache.size > 200) {
    const firstKey = keyCache.keys().next().value;
    if (firstKey) keyCache.delete(firstKey);
  }
  keyCache.set(threadId, aesKey);
  return aesKey;
}

export function isEncryptedDmText(value: string): boolean {
  return typeof value === 'string' && value.startsWith(DM_ENC_PREFIX);
}

/**
 * Encrypts direct-message text using AES-256-GCM with a unique random 96-bit IV
 * and the thread ID bound as Additional Authenticated Data (AAD).
 */
export async function encryptDmText(threadId: string, plaintext: string): Promise<string> {
  if (!plaintext) return '';
  if (isEncryptedDmText(plaintext)) return plaintext;
  if (!threadId || !hasSubtleCrypto()) return plaintext;
  try {
    const key = await getDmThreadAesKey(threadId);
    const iv = new Uint8Array(12);
    crypto.getRandomValues(iv);
    const enc = new TextEncoder();
    const cipherBuf = await crypto.subtle.encrypt(
      {
        name: 'AES-GCM',
        iv,
        additionalData: enc.encode(threadId),
      },
      key,
      enc.encode(plaintext)
    );
    return `${DM_ENC_PREFIX}${bytesToBase64(iv)}:${bytesToBase64(new Uint8Array(cipherBuf))}`;
  } catch {
    return plaintext;
  }
}

/**
 * Decrypts AES-256-GCM DM payloads back to UTF-8 text.
 * Legacy plaintext messages pass through untouched.
 */
export async function decryptDmText(threadId: string, payload: string): Promise<string> {
  if (!payload || !isEncryptedDmText(payload)) return payload;
  if (!threadId || !hasSubtleCrypto()) return '[ข้อความเข้ารหัส]';
  try {
    const body = payload.slice(DM_ENC_PREFIX.length);
    const sep = body.indexOf(':');
    if (sep <= 0) return '[ข้อความเข้ารหัสไม่ถูกต้อง]';
    const iv = base64ToBytes(body.slice(0, sep));
    const ct = base64ToBytes(body.slice(sep + 1));
    if (iv.length !== 12 || ct.length < 16) return '[ข้อความเข้ารหัสไม่ถูกต้อง]';
    const key = await getDmThreadAesKey(threadId);
    const enc = new TextEncoder();
    const plainBuf = await crypto.subtle.decrypt(
      {
        name: 'AES-GCM',
        iv: toArrayBuffer(iv),
        additionalData: enc.encode(threadId),
      },
      key,
      toArrayBuffer(ct)
    );
    return new TextDecoder().decode(plainBuf);
  } catch {
    return '[ไม่สามารถถอดรหัสข้อความได้]';
  }
}
