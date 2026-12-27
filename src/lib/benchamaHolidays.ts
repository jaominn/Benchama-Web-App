import type { BenchamaProfile } from './benchamaAuth';
import { getTodayDateKey } from './benchamaData';
import { DATA_EVENTS } from './benchamaEvents';
import {
  deleteSchoolHolidayFromCloud,
  pushSchoolHolidayToCloud,
} from './benchamaCloudSync';

export type SchoolHolidayMode = 'hide' | 'show';
export type SchoolHolidayScope = 'all' | 'grade' | 'room';

export interface SchoolHolidayRule {
  id: string;
  dateKey: string; // YYYY-MM-DD
  mode: SchoolHolidayMode;
  scope: SchoolHolidayScope;
  targets: string[]; // [] for 'all', ['ม.4'] for 'grade', ['ม.4/12'] for 'room'
  title: string;
  createdByAccountId: string;
  createdAt: string;
  updatedAt: string;
}

const STORAGE_KEY = 'benchamaid_school_holidays_v1';
const VALID_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

let cachedRaw: string | null = null;
let cachedList: SchoolHolidayRule[] = [];

export function isBenchamaOfficialAdmin(handle?: string): boolean {
  const normalized = (handle ?? '').trim().toLowerCase().replace(/^@+/, '');
  return normalized === 'benchamarachuthit' || normalized === 'studentcouncil';
}

export function normalizeTargetToken(raw: string): string {
  const clean = raw.trim().replace(/\s+/g, '');
  if (!clean) return '';
  const roomMatch = /(?:ม\.?)?([1-6])\/([0-9]{1,2})/.exec(clean);
  if (roomMatch) {
    const roomNum = Number(roomMatch[2]);
    if (Number.isInteger(roomNum) && roomNum >= 1 && roomNum <= 16) {
      return `ม.${roomMatch[1]}/${roomNum}`;
    }
  }
  const gradeMatch = /^(?:ม\.?)?([1-6])$/.exec(clean);
  if (gradeMatch) {
    return `ม.${gradeMatch[1]}`;
  }
  return clean.slice(0, 20);
}

export function getStudentTargetTokens(
  profile: Pick<BenchamaProfile, 'gradeLevel' | 'room' | 'classroom'>,
  handle?: string
): { gradeToken: string; roomToken: string } {
  if (isBenchamaOfficialAdmin(handle)) {
    return { gradeToken: '', roomToken: '' };
  }

  let gradeNum = '';
  let roomNum = '';

  const gMatch = /([1-6])/.exec(profile.gradeLevel ?? '');
  if (gMatch) gradeNum = gMatch[1];

  const rMatch = /(\d{1,2})/.exec(profile.room ?? '');
  if (rMatch) {
    const n = Number(rMatch[1]);
    if (Number.isInteger(n) && n >= 1 && n <= 16) roomNum = String(n);
  }

  if (!gradeNum || !roomNum) {
    const cls = (profile.classroom ?? '').trim();
    const pairMatch = /(?:ม\.?)?\s*([1-6])\s*\/\s*(\d{1,2})/.exec(cls);
    if (pairMatch) {
      if (!gradeNum) gradeNum = pairMatch[1];
      const n = Number(pairMatch[2]);
      if (!roomNum && Number.isInteger(n) && n >= 1 && n <= 16) {
        roomNum = String(n);
      }
    } else if (!gradeNum) {
      const onlyGrade = /(?:ม\.?)?\s*([1-6])/.exec(cls);
      if (onlyGrade) gradeNum = onlyGrade[1];
    }
  }

  const gradeToken = gradeNum ? `ม.${gradeNum}` : '';
  const roomToken = gradeNum && roomNum ? `ม.${gradeNum}/${roomNum}` : '';
  return { gradeToken, roomToken };
}

function normalizeRule(raw: unknown): SchoolHolidayRule | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const id = typeof obj.id === 'string' ? obj.id.trim() : '';
  const dateKey = typeof obj.dateKey === 'string' ? obj.dateKey.trim() : '';
  if (!/^[a-zA-Z0-9_-]{3,128}$/.test(id) || !VALID_DATE_RE.test(dateKey)) {
    return null;
  }
  const mode: SchoolHolidayMode = obj.mode === 'show' ? 'show' : 'hide';
  const scope: SchoolHolidayScope =
    obj.scope === 'grade' || obj.scope === 'room' ? obj.scope : 'all';
  const rawTargets = Array.isArray(obj.targets) ? obj.targets : [];
  const targets =
    scope === 'all'
      ? []
      : Array.from(
          new Set(
            rawTargets
              .filter((t): t is string => typeof t === 'string')
              .map(normalizeTargetToken)
              .filter(Boolean)
          )
        ).slice(0, 100);
  if (scope !== 'all' && targets.length === 0) return null;

  const createdByAccountId =
    typeof obj.createdByAccountId === 'string' &&
    /^[a-zA-Z0-9_-]{3,128}$/.test(obj.createdByAccountId)
      ? obj.createdByAccountId
      : 'official_benchama';

  return {
    id,
    dateKey,
    mode,
    scope,
    targets,
    title: typeof obj.title === 'string' ? obj.title.trim().slice(0, 120) : '',
    createdByAccountId,
    createdAt:
      typeof obj.createdAt === 'string' && obj.createdAt.length >= 10
        ? obj.createdAt
        : new Date().toISOString(),
    updatedAt:
      typeof obj.updatedAt === 'string' && obj.updatedAt.length >= 10
        ? obj.updatedAt
        : new Date().toISOString(),
  };
}

function sortRules(list: SchoolHolidayRule[]): SchoolHolidayRule[] {
  return [...list].sort((a, b) =>
    a.dateKey !== b.dateKey
      ? b.dateKey.localeCompare(a.dateKey)
      : b.updatedAt.localeCompare(a.updatedAt)
  );
}

function readHolidays(): SchoolHolidayRule[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return cachedList;
    }
    if (raw === cachedRaw) {
      return cachedList;
    }
    const parsed = JSON.parse(raw);
    const list = Array.isArray(parsed)
      ? sortRules(
          parsed
            .map(normalizeRule)
            .filter((x): x is SchoolHolidayRule => x !== null)
        )
      : [];
    cachedRaw = raw;
    cachedList = list;
    return list;
  } catch {
    return cachedList;
  }
}

function writeHolidays(rules: SchoolHolidayRule[]): void {
  const sorted = sortRules(rules);
  const raw = JSON.stringify(sorted);
  try {
    localStorage.setItem(STORAGE_KEY, raw);
  } catch {
    // Keep in-memory cache if localStorage is full
  }
  cachedRaw = raw;
  cachedList = sorted;
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(DATA_EVENTS.holidays));
  }
}

export function listSchoolHolidays(): SchoolHolidayRule[] {
  return readHolidays();
}

export function replaceSchoolHolidaysFromCloud(rules: SchoolHolidayRule[]): void {
  const normalized = sortRules(
    (Array.isArray(rules) ? rules : [])
      .map(normalizeRule)
      .filter((x): x is SchoolHolidayRule => x !== null)
  );
  const raw = JSON.stringify(normalized);
  if (raw === cachedRaw) return;
  try {
    localStorage.setItem(STORAGE_KEY, raw);
  } catch {
    // Ignore storage quota restrictions
  }
  cachedRaw = raw;
  cachedList = normalized;
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(DATA_EVENTS.holidays));
  }
}

export function saveSchoolHoliday(params: {
  id?: string;
  dateKey: string;
  mode: SchoolHolidayMode;
  scope: SchoolHolidayScope;
  targets: string[];
  title: string;
  createdByAccountId: string;
}):
  | { ok: true; rules: SchoolHolidayRule[]; rule: SchoolHolidayRule }
  | { ok: false; error: string } {
  const dateKey = params.dateKey.trim();
  if (!VALID_DATE_RE.test(dateKey)) {
    return { ok: false, error: 'กรุณาเลือกวันที่ให้ถูกต้อง' };
  }

  const targets =
    params.scope === 'all'
      ? []
      : Array.from(
          new Set(params.targets.map(normalizeTargetToken).filter(Boolean))
        ).slice(0, 100);

  if (params.scope !== 'all' && targets.length === 0) {
    return {
      ok: false,
      error:
        params.scope === 'grade'
          ? 'กรุณาเลือกอย่างน้อย 1 ระดับชั้น'
          : 'กรุณาเลือกอย่างน้อย 1 ห้องเรียน',
    };
  }

  const nowIso = new Date().toISOString();
  const existing = readHolidays();
  const existingMatch = params.id
    ? existing.find((r) => r.id === params.id)
    : undefined;

  const rule: SchoolHolidayRule = {
    id:
      existingMatch?.id ??
      `hol_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    dateKey,
    mode: params.mode === 'show' ? 'show' : 'hide',
    scope: params.scope,
    targets,
    title: params.title.trim().slice(0, 120),
    createdByAccountId: params.createdByAccountId,
    createdAt: existingMatch?.createdAt ?? nowIso,
    updatedAt: nowIso,
  };

  const next = existingMatch
    ? existing.map((r) => (r.id === rule.id ? rule : r))
    : [rule, ...existing];
  writeHolidays(next);
  void pushSchoolHolidayToCloud(rule);

  return { ok: true, rules: readHolidays(), rule };
}

export function deleteSchoolHoliday(id: string): SchoolHolidayRule[] {
  const existing = readHolidays();
  const next = existing.filter((r) => r.id !== id);
  writeHolidays(next);
  void deleteSchoolHolidayFromCloud(id);
  return readHolidays();
}

export function evaluateAttendanceVisibility(
  date: Date,
  profile: Pick<BenchamaProfile, 'gradeLevel' | 'room' | 'classroom'>,
  handle: string | undefined,
  rules: SchoolHolidayRule[]
): {
  show: boolean;
  matchedRule: SchoolHolidayRule | null;
  isWeekend: boolean;
  dateKey: string;
} {
  const dateKey = getTodayDateKey(date);
  const dayOfWeek = date.getDay(); // 0=Sun..6=Sat
  const isWeekday = dayOfWeek >= 1 && dayOfWeek <= 5;
  const isWeekend = !isWeekday;

  const forToday = rules
    .filter((r) => r.dateKey === dateKey)
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));

  if (forToday.length === 0) {
    return {
      show: isWeekday,
      matchedRule: null,
      isWeekend,
      dateKey,
    };
  }

  const { gradeToken, roomToken } = getStudentTargetTokens(profile, handle);

  // Precedence: exact room -> grade level -> entire school -> weekday default
  if (roomToken) {
    const roomRule = forToday.find(
      (r) => r.scope === 'room' && r.targets.includes(roomToken)
    );
    if (roomRule) {
      return {
        show: roomRule.mode === 'show',
        matchedRule: roomRule,
        isWeekend,
        dateKey,
      };
    }
  }

  if (gradeToken) {
    const gradeRule = forToday.find(
      (r) => r.scope === 'grade' && r.targets.includes(gradeToken)
    );
    if (gradeRule) {
      return {
        show: gradeRule.mode === 'show',
        matchedRule: gradeRule,
        isWeekend,
        dateKey,
      };
    }
  }

  const allRule = forToday.find((r) => r.scope === 'all');
  if (allRule) {
    return {
      show: allRule.mode === 'show',
      matchedRule: allRule,
      isWeekend,
      dateKey,
    };
  }

  return {
    show: isWeekday,
    matchedRule: null,
    isWeekend,
    dateKey,
  };
}
