import type { BenchamaProfile } from './benchamaAuth';
import { formatThaiDateFromKey, parseDateKeyLocal } from './benchamaData';
import { DATA_EVENTS } from './benchamaEvents';
import { pushSchedulesToCloud } from './benchamaCloudSync';

export interface ClassScheduleEntry {
  id: string;
  dayOfWeek: number; // 0=Sun..6=Sat
  period?: number;
  startTime: string; // HH:MM
  endTime: string; // HH:MM
  subject: string;
  room: string;
  teacher: string;
}

export interface ExamScheduleEntry {
  id: string;
  date: string; // YYYY-MM-DD
  startTime: string; // HH:MM
  endTime: string; // HH:MM
  durationMinutes?: number;
  subject: string;
  room: string;
  classGroups?: string[];
  excludeClasses?: string[];
  note?: string;
}

export interface StoredSchedule<T> {
  fileName: string;
  mimeType: string;
  previewDataUrl: string | null;
  uploadedAt: string;
  classLabel?: string;
  subjects: string[];
  entries: T[];
}

export interface AccountSchedules {
  classSchedule: StoredSchedule<ClassScheduleEntry> | null;
  examSchedule: StoredSchedule<ExamScheduleEntry> | null;
}

export const THAI_DAY_NAMES = [
  'วันอาทิตย์',
  'วันจันทร์',
  'วันอังคาร',
  'วันพุธ',
  'วันพฤหัสบดี',
  'วันศุกร์',
  'วันเสาร์',
];

export const THAI_DAY_SHORT = ['อา.', 'จ.', 'อ.', 'พ.', 'พฤ.', 'ศ.', 'ส.'];

const STORAGE_PREFIX = 'benchamaid_schedules_v1_';

function storageKey(accountId: string): string {
  return `${STORAGE_PREFIX}${accountId}`;
}

export function getAccountSchedules(accountId: string): AccountSchedules {
  try {
    const raw = localStorage.getItem(storageKey(accountId));
    if (!raw) return { classSchedule: null, examSchedule: null };
    const parsed = JSON.parse(raw) as Partial<AccountSchedules>;
    return {
      classSchedule: parsed.classSchedule ?? null,
      examSchedule: parsed.examSchedule ?? null,
    };
  } catch {
    return { classSchedule: null, examSchedule: null };
  }
}

export function replaceSchedulesFromCloud(
  accountId: string,
  schedules: AccountSchedules
): void {
  const normalized: AccountSchedules = {
    classSchedule: schedules.classSchedule ?? null,
    examSchedule: schedules.examSchedule ?? null,
  };
  try {
    localStorage.setItem(storageKey(accountId), JSON.stringify(normalized));
  } catch {
    const compact: AccountSchedules = {
      classSchedule: normalized.classSchedule
        ? { ...normalized.classSchedule, previewDataUrl: null }
        : null,
      examSchedule: normalized.examSchedule
        ? { ...normalized.examSchedule, previewDataUrl: null }
        : null,
    };
    try {
      localStorage.setItem(storageKey(accountId), JSON.stringify(compact));
    } catch {
      // Ignore storage quota errors during cloud sync cache update
    }
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent(DATA_EVENTS.schedules, { detail: { accountId } })
    );
  }
}

export function saveAccountSchedules(
  accountId: string,
  schedules: AccountSchedules
): void {
  try {
    localStorage.setItem(storageKey(accountId), JSON.stringify(schedules));
  } catch {
    // Retry without thumbnail preview if browser storage is tight
    const compact: AccountSchedules = {
      classSchedule: schedules.classSchedule
        ? { ...schedules.classSchedule, previewDataUrl: null }
        : null,
      examSchedule: schedules.examSchedule
        ? { ...schedules.examSchedule, previewDataUrl: null }
        : null,
    };
    localStorage.setItem(storageKey(accountId), JSON.stringify(compact));
  }
  void pushSchedulesToCloud(accountId, schedules);
  if (typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent(DATA_EVENTS.schedules, { detail: { accountId } })
    );
  }
}

function parseMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return 0;
  return h * 60 + m;
}

export interface NextClassInfo {
  entry: ClassScheduleEntry;
  state: 'ongoing' | 'upcoming';
  dayOffset: number; // 0=today, 1=tomorrow, ...
  dayLabel: string;
}

export function getNextClass(
  entries: ClassScheduleEntry[],
  now = new Date()
): NextClassInfo | null {
  if (!entries.length) return null;

  const todayDow = now.getDay();
  const nowMinutes = now.getHours() * 60 + now.getMinutes();

  for (let offset = 0; offset < 7; offset += 1) {
    const targetDow = (todayDow + offset) % 7;
    const dayEntries = entries
      .filter((e) => e.dayOfWeek === targetDow)
      .sort((a, b) => parseMinutes(a.startTime) - parseMinutes(b.startTime));

    if (!dayEntries.length) continue;

    if (offset === 0) {
      const ongoing = dayEntries.find(
        (e) =>
          parseMinutes(e.startTime) <= nowMinutes &&
          nowMinutes < parseMinutes(e.endTime)
      );
      if (ongoing) {
        return {
          entry: ongoing,
          state: 'ongoing',
          dayOffset: 0,
          dayLabel: 'กำลังเรียนอยู่',
        };
      }

      const laterToday = dayEntries.find(
        (e) => parseMinutes(e.startTime) > nowMinutes
      );
      if (laterToday) {
        return {
          entry: laterToday,
          state: 'upcoming',
          dayOffset: 0,
          dayLabel: 'วันนี้',
        };
      }
    } else {
      return {
        entry: dayEntries[0],
        state: 'upcoming',
        dayOffset: offset,
        dayLabel: offset === 1 ? 'พรุ่งนี้' : THAI_DAY_NAMES[targetDow],
      };
    }
  }

  return null;
}

export interface NextExamInfo {
  entry: ExamScheduleEntry;
  state: 'ongoing' | 'upcoming';
  dateLabel: string;
  daysUntilLabel: string;
}

export function getNextExam(
  entries: ExamScheduleEntry[],
  now = new Date()
): NextExamInfo | null {
  if (!entries.length) return null;

  const todayStart = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate()
  ).getTime();

  const sorted = [...entries].sort((a, b) =>
    a.date !== b.date
      ? a.date.localeCompare(b.date)
      : parseMinutes(a.startTime) - parseMinutes(b.startTime)
  );

  for (const entry of sorted) {
    const dateObj = parseDateKeyLocal(entry.date);
    if (!dateObj) continue;

    const [sh, sm] = entry.startTime.split(':').map(Number);
    const [eh, em] = entry.endTime.split(':').map(Number);
    const startTs = new Date(
      dateObj.getFullYear(),
      dateObj.getMonth(),
      dateObj.getDate(),
      sh || 0,
      sm || 0
    ).getTime();
    const endTs = new Date(
      dateObj.getFullYear(),
      dateObj.getMonth(),
      dateObj.getDate(),
      eh || 0,
      em || 0
    ).getTime();

    if (endTs <= now.getTime()) continue;

    const examDayStart = new Date(
      dateObj.getFullYear(),
      dateObj.getMonth(),
      dateObj.getDate()
    ).getTime();
    const diffDays = Math.round((examDayStart - todayStart) / 86_400_000);
    const daysUntilLabel =
      diffDays === 0
        ? 'วันนี้'
        : diffDays === 1
          ? 'พรุ่งนี้'
          : `อีก ${diffDays} วัน`;

    return {
      entry,
      state: startTs <= now.getTime() ? 'ongoing' : 'upcoming',
      dateLabel: formatThaiDateFromKey(entry.date, 'short'),
      daysUntilLabel,
    };
  }

  return null;
}

export interface ParsedStudentClass {
  grade: number;
  room: number | null;
  label: string;
}

function parseGradeRoomText(raw: string): ParsedStudentClass | null {
  const text = raw.trim();
  if (!text) return null;

  // Match "ม.4/12", "4/12", "ม. 4 / 12"
  const slashMatch = /(?:ม\.?\s*)?([1-6])\s*\/\s*(\d{1,2})\b/.exec(text);
  if (slashMatch) {
    const grade = Number(slashMatch[1]);
    const room = Number(slashMatch[2]);
    if (grade >= 1 && grade <= 6 && room >= 1 && room <= 30) {
      return { grade, room, label: `ม.${grade}/${room}` };
    }
  }

  // Match "ม.4 ห้อง 12", "ชั้น 4 ห้อง 12"
  const roomWordMatch = /(?:ม\.?|ชั้น\s*)([1-6])\s*ห้อง\s*(\d{1,2})\b/.exec(text);
  if (roomWordMatch) {
    const grade = Number(roomWordMatch[1]);
    const room = Number(roomWordMatch[2]);
    if (grade >= 1 && grade <= 6 && room >= 1 && room <= 30) {
      return { grade, room, label: `ม.${grade}/${room}` };
    }
  }

  // Grade only: "ม.4", "ม4", "มัธยมศึกษาปีที่ 4"
  const gradeOnlyMatch = /(?:ม\.?|มัธยม(?:ศึกษาปีที่)?\s*)([1-6])\b/.exec(text);
  if (gradeOnlyMatch) {
    const grade = Number(gradeOnlyMatch[1]);
    return { grade, room: null, label: `ม.${grade}` };
  }

  return null;
}

/**
 * Extracts student's grade/room from BenchamaID profile fields,
 * including `bio` (คำอธิบาย BenchamaID) as well as gradeLevel/room/classroom.
 */
export function extractStudentClass(
  profile: BenchamaProfile
): ParsedStudentClass | null {
  const bioParsed = parseGradeRoomText(profile.bio ?? '');
  const gradeRaw = (profile.gradeLevel ?? '').trim();
  const roomRaw = (profile.room ?? '').trim();

  let profileParsed: ParsedStudentClass | null = null;
  if (gradeRaw && roomRaw) {
    profileParsed = parseGradeRoomText(`${gradeRaw}/${roomRaw}`);
  }
  if (!profileParsed && profile.classroom) {
    profileParsed = parseGradeRoomText(profile.classroom);
  }
  if (!profileParsed && gradeRaw) {
    profileParsed = parseGradeRoomText(gradeRaw);
  }

  // Prefer the one that includes a room number (e.g. bio "ม.4/12" overrides grade-only "ม.4")
  if (profileParsed?.room !== null && profileParsed) return profileParsed;
  if (bioParsed?.room !== null && bioParsed) return bioParsed;
  return bioParsed ?? profileParsed;
}

function parseSingleRoomToken(raw: string): { grade: number; room: number } | null {
  const m = /(?:ม\.?\s*)?([1-6])\s*\/\s*(\d{1,2})\b/.exec(raw.trim());
  if (!m) return null;
  return { grade: Number(m[1]), room: Number(m[2]) };
}

function expandRoomGroupToken(token: string): Array<{
  grade: number;
  roomStart: number;
  roomEnd: number;
}> {
  const cleaned = token
    .replace(/เว้น/g, '')
    .replace(/[()]/g, '')
    .replace(/\s+/g, '')
    .trim();
  if (!cleaned) return [];

  // Range: "4/1-4/6" or "2/1-2/10" or "4/8-15"
  const fullRange = /^([1-6])\/(\d{1,2})[-–—]([1-6])\/(\d{1,2})$/.exec(cleaned);
  if (fullRange) {
    const g1 = Number(fullRange[1]);
    const r1 = Number(fullRange[2]);
    const g2 = Number(fullRange[3]);
    const r2 = Number(fullRange[4]);
    if (g1 === g2) {
      return [
        { grade: g1, roomStart: Math.min(r1, r2), roomEnd: Math.max(r1, r2) },
      ];
    }
    return [
      { grade: g1, roomStart: r1, roomEnd: 30 },
      { grade: g2, roomStart: 1, roomEnd: r2 },
    ];
  }

  const shortRange = /^([1-6])\/(\d{1,2})[-–—](\d{1,2})$/.exec(cleaned);
  if (shortRange) {
    const g = Number(shortRange[1]);
    const r1 = Number(shortRange[2]);
    const r2 = Number(shortRange[3]);
    return [{ grade: g, roomStart: Math.min(r1, r2), roomEnd: Math.max(r1, r2) }];
  }

  // Comma list with shorthand rooms: "4/3,4,6" or "4/7,4/16"
  if (cleaned.includes(',')) {
    const parts = cleaned.split(',').filter(Boolean);
    const results: Array<{ grade: number; roomStart: number; roomEnd: number }> = [];
    let currentGrade: number | null = null;
    for (const part of parts) {
      const pair = parseSingleRoomToken(part);
      if (pair) {
        currentGrade = pair.grade;
        results.push({ grade: pair.grade, roomStart: pair.room, roomEnd: pair.room });
      } else if (currentGrade !== null && /^\d{1,2}$/.test(part)) {
        const rm = Number(part);
        results.push({ grade: currentGrade, roomStart: rm, roomEnd: rm });
      } else {
        results.push(...expandRoomGroupToken(part));
      }
    }
    return results;
  }

  const single = parseSingleRoomToken(cleaned);
  if (single) {
    return [
      { grade: single.grade, roomStart: single.room, roomEnd: single.room },
    ];
  }

  const gradeOnly = /^(?:ม\.?)?([1-6])$/.exec(cleaned);
  if (gradeOnly) {
    return [{ grade: Number(gradeOnly[1]), roomStart: 1, roomEnd: 30 }];
  }

  return [];
}

function matchesClassTokens(
  tokens: string[],
  student: ParsedStudentClass
): boolean {
  for (const raw of tokens) {
    const low = raw.trim().toLowerCase();
    if (
      low === 'all' ||
      low === 'ทั้งหมด' ||
      low === 'ทุกห้อง' ||
      low === 'ทุกระดับ'
    ) {
      return true;
    }
    const ranges = expandRoomGroupToken(raw);
    for (const rng of ranges) {
      if (rng.grade !== student.grade) continue;
      if (student.room === null) return true;
      if (student.room >= rng.roomStart && student.room <= rng.roomEnd) {
        return true;
      }
    }
  }
  return false;
}

export function filterExamsForStudent(
  entries: ExamScheduleEntry[],
  profile: BenchamaProfile
): {
  entries: ExamScheduleEntry[];
  studentClass: ParsedStudentClass | null;
  hasGroupMetadata: boolean;
  isFiltered: boolean;
} {
  const hasGroupMetadata = entries.some(
    (e) =>
      (e.classGroups && e.classGroups.length > 0) ||
      (e.excludeClasses && e.excludeClasses.length > 0)
  );
  const studentClass = extractStudentClass(profile);

  if (!hasGroupMetadata || !studentClass) {
    return {
      entries,
      studentClass,
      hasGroupMetadata,
      isFiltered: false,
    };
  }

  const filtered = entries.filter((entry) => {
    if (
      entry.excludeClasses &&
      entry.excludeClasses.length > 0 &&
      studentClass.room !== null &&
      matchesClassTokens(entry.excludeClasses, studentClass)
    ) {
      return false;
    }
    if (!entry.classGroups || entry.classGroups.length === 0) {
      return true;
    }
    return matchesClassTokens(entry.classGroups, studentClass);
  });

  return {
    entries: filtered,
    studentClass,
    hasGroupMetadata,
    isFiltered: true,
  };
}

export interface TodayExamItem {
  entry: ExamScheduleEntry;
  status: 'past' | 'ongoing' | 'upcoming';
}

export function getTodayDateKeyLocal(now = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getTodayExams(
  entries: ExamScheduleEntry[],
  now = new Date()
): TodayExamItem[] {
  const todayKey = getTodayDateKeyLocal(now);
  const nowMinutes = now.getHours() * 60 + now.getMinutes();

  return entries
    .filter((e) => e.date === todayKey)
    .sort((a, b) => parseMinutes(a.startTime) - parseMinutes(b.startTime))
    .map((entry) => {
      const start = parseMinutes(entry.startTime);
      const end = parseMinutes(entry.endTime);
      const status: TodayExamItem['status'] =
        nowMinutes >= end ? 'past' : nowMinutes >= start ? 'ongoing' : 'upcoming';
      return { entry, status };
    });
}

export interface TodayClassItem {
  entry: ClassScheduleEntry;
  status: 'past' | 'ongoing' | 'upcoming';
}

export function getTodayClasses(
  entries: ClassScheduleEntry[],
  now = new Date()
): TodayClassItem[] {
  const todayDow = now.getDay();
  const nowMinutes = now.getHours() * 60 + now.getMinutes();

  return entries
    .filter((e) => e.dayOfWeek === todayDow)
    .sort((a, b) => parseMinutes(a.startTime) - parseMinutes(b.startTime))
    .map((entry) => {
      const start = parseMinutes(entry.startTime);
      const end = parseMinutes(entry.endTime);
      const status: TodayClassItem['status'] =
        nowMinutes >= end ? 'past' : nowMinutes >= start ? 'ongoing' : 'upcoming';
      return { entry, status };
    });
}

export const HOMEROOM_START = '07:30';
export const HOMEROOM_END = '08:30';
export const HOMEROOM_LABEL = 'กิจกรรมโฮมรูม';
export const LUNCH_LABEL = 'พักกลางวัน';
export const DISMISSED_LABEL = 'เลิกเรียน';

export interface DayTimelineSlot {
  id: string;
  kind: 'homeroom' | 'class' | 'lunch' | 'dismissed';
  startTime: string;
  endTime: string;
  subject: string;
  teacher?: string;
  room?: string;
  period?: number;
  entry?: ClassScheduleEntry;
  status: 'past' | 'ongoing' | 'upcoming';
}

/**
 * Builds the full timeline for a given day of week, automatically inserting:
 * - กิจกรรมโฮมรูม (07:30 - 08:30) before the first class when classes start >= 08:30
 * - พักกลางวัน for blank/skipped periods between classes (gap >= 20 min or skipped period index)
 * - เลิกเรียน after the last scheduled class of that day (e.g. after period 8 or period 9)
 */
export function getDayTimelineSlots(
  entries: ClassScheduleEntry[],
  dayOfWeek: number,
  options?: { isToday?: boolean; now?: Date }
): DayTimelineSlot[] {
  const dayEntries = entries
    .filter((e) => e.dayOfWeek === dayOfWeek)
    .sort((a, b) => parseMinutes(a.startTime) - parseMinutes(b.startTime));

  if (dayEntries.length === 0) return [];

  const isToday = options?.isToday ?? false;
  const now = options?.now ?? new Date();
  const nowMinutes = now.getHours() * 60 + now.getMinutes();

  const resolveStatus = (
    start: string,
    end: string,
    isDismissed = false
  ): DayTimelineSlot['status'] => {
    if (!isToday) return 'upcoming';
    const startMin = parseMinutes(start);
    if (isDismissed) {
      return nowMinutes >= startMin ? 'ongoing' : 'upcoming';
    }
    const endMin = parseMinutes(end);
    if (nowMinutes >= endMin) return 'past';
    if (nowMinutes >= startMin) return 'ongoing';
    return 'upcoming';
  };

  const slots: DayTimelineSlot[] = [];

  const firstStartMin = parseMinutes(dayEntries[0].startTime);
  if (firstStartMin >= parseMinutes(HOMEROOM_END)) {
    slots.push({
      id: `homeroom_${dayOfWeek}`,
      kind: 'homeroom',
      startTime: HOMEROOM_START,
      endTime: HOMEROOM_END,
      subject: HOMEROOM_LABEL,
      status: resolveStatus(HOMEROOM_START, HOMEROOM_END),
    });
  }

  for (let i = 0; i < dayEntries.length; i += 1) {
    const current = dayEntries[i];
    if (i > 0) {
      const prev = dayEntries[i - 1];
      const prevEndMin = parseMinutes(prev.endTime);
      const currStartMin = parseMinutes(current.startTime);
      const gapMinutes = currStartMin - prevEndMin;
      const skippedPeriod =
        prev.period !== undefined &&
        current.period !== undefined &&
        current.period - prev.period > 1;

      if (gapMinutes >= 20 || (skippedPeriod && gapMinutes > 0)) {
        slots.push({
          id: `lunch_${dayOfWeek}_${prev.endTime}_${current.startTime}`,
          kind: 'lunch',
          startTime: prev.endTime,
          endTime: current.startTime,
          subject: LUNCH_LABEL,
          status: resolveStatus(prev.endTime, current.startTime),
        });
      }
    }

    slots.push({
      id: current.id,
      kind: 'class',
      startTime: current.startTime,
      endTime: current.endTime,
      subject: current.subject,
      teacher: current.teacher,
      room: current.room,
      period: current.period,
      entry: current,
      status: resolveStatus(current.startTime, current.endTime),
    });
  }

  const lastEntry = dayEntries[dayEntries.length - 1];
  slots.push({
    id: `dismissed_${dayOfWeek}_${lastEntry.endTime}`,
    kind: 'dismissed',
    startTime: lastEntry.endTime,
    endTime: '',
    subject: DISMISSED_LABEL,
    status: resolveStatus(lastEntry.endTime, '', true),
  });

  return slots;
}

export interface ActiveScheduleDisplay {
  current: DayTimelineSlot;
  next: DayTimelineSlot | null;
  dayOfWeek: number;
  dayOffset: number;
  dayLabel: string;
}

/**
 * Resolves the active/upcoming Home schedule card including:
 * - กิจกรรมโฮมรูม (07:30 - 08:30)
 * - พักกลางวัน (blank periods between classes)
 * - Regular class periods
 * - เลิกเรียน (after the final class of the day)
 */
export function getActiveScheduleDisplay(
  entries: ClassScheduleEntry[],
  now = new Date()
): ActiveScheduleDisplay | null {
  if (!entries.length) return null;

  const todayDow = now.getDay();
  const todaySlots = getDayTimelineSlots(entries, todayDow, {
    isToday: true,
    now,
  });

  if (todaySlots.length > 0) {
    const ongoingIdx = todaySlots.findIndex((s) => s.status === 'ongoing');
    if (ongoingIdx >= 0) {
      return {
        current: todaySlots[ongoingIdx],
        next:
          ongoingIdx + 1 < todaySlots.length
            ? todaySlots[ongoingIdx + 1]
            : null,
        dayOfWeek: todayDow,
        dayOffset: 0,
        dayLabel: 'วันนี้',
      };
    }

    // Between short passing breaks or before 07:30 -> pick first upcoming class/homeroom
    const nowMinutes = now.getHours() * 60 + now.getMinutes();
    const upcomingIdx = todaySlots.findIndex(
      (s) =>
        s.status === 'upcoming' &&
        (s.kind === 'class' ||
          (s.kind === 'homeroom' && nowMinutes < parseMinutes(HOMEROOM_END)))
    );
    if (upcomingIdx >= 0) {
      // Before 07:30, prefer the first real class if homeroom hasn't started yet
      const chosenIdx =
        todaySlots[upcomingIdx].kind === 'homeroom' &&
        nowMinutes < parseMinutes(HOMEROOM_START)
          ? todaySlots.findIndex((s) => s.kind === 'class')
          : upcomingIdx;
      const idx = chosenIdx >= 0 ? chosenIdx : upcomingIdx;
      return {
        current: todaySlots[idx],
        next: idx + 1 < todaySlots.length ? todaySlots[idx + 1] : null,
        dayOfWeek: todayDow,
        dayOffset: 0,
        dayLabel: 'วันนี้',
      };
    }
  }

  // Weekend / day without classes -> show next school day's first real class
  for (let offset = 1; offset < 7; offset += 1) {
    const targetDow = (todayDow + offset) % 7;
    const daySlots = getDayTimelineSlots(entries, targetDow, { isToday: false });
    if (daySlots.length === 0) continue;
    const firstClassIdx = daySlots.findIndex((s) => s.kind === 'class');
    const idx = firstClassIdx >= 0 ? firstClassIdx : 0;
    return {
      current: daySlots[idx],
      next: idx + 1 < daySlots.length ? daySlots[idx + 1] : null,
      dayOfWeek: targetDow,
      dayOffset: offset,
      dayLabel: offset === 1 ? 'พรุ่งนี้' : THAI_DAY_NAMES[targetDow],
    };
  }

  return null;
}

const MAX_PDF_BYTES = 10 * 1024 * 1024;
const IMAGE_EXTENSIONS = new Set([
  'png',
  'jpg',
  'jpeg',
  'webp',
  'heic',
  'heif',
  'gif',
  'bmp',
  'jfif',
  'avif',
]);

function getFileExtension(fileName: string): string {
  const idx = fileName.lastIndexOf('.');
  if (idx < 0) return '';
  return fileName.slice(idx + 1).trim().toLowerCase();
}

function classifyUploadFile(file: File): 'pdf' | 'image' | 'unsupported' {
  const mime = (file.type || '').trim().toLowerCase();
  const ext = getFileExtension(file.name || '');

  if (mime === 'application/pdf' || ext === 'pdf') {
    return 'pdf';
  }
  if (mime.startsWith('image/') || IMAGE_EXTENSIONS.has(ext)) {
    return 'image';
  }
  // On some iOS/Android web app file pickers, type is empty and name may lack extension
  if (!mime && !ext) {
    return 'image';
  }
  return 'unsupported';
}

function drawResizedToJpeg(
  source: CanvasImageSource,
  sourceWidth: number,
  sourceHeight: number,
  maxDim: number,
  quality: number
): { canvas: HTMLCanvasElement; dataUrl: string } {
  const scale = Math.min(1, maxDim / Math.max(sourceWidth, sourceHeight));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(sourceWidth * scale));
  canvas.height = Math.max(1, Math.round(sourceHeight * scale));
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('เบราว์เซอร์ไม่รองรับการประมวลผลรูปภาพ');
  }
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
  return {
    canvas,
    dataUrl: canvas.toDataURL('image/jpeg', quality),
  };
}

function loadHtmlImage(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(
        new Error(
          'ไม่สามารถเปิดไฟล์รูปภาพนี้ได้ หากเป็นไฟล์ HEIC กรุณาแคปหน้าจอเป็น JPG/PNG แล้วลองใหม่'
        )
      );
    };
    img.src = objectUrl;
  });
}

export async function fileToBase64Payload(
  file: File,
  kind: 'class' | 'exam' = 'class'
): Promise<{
  base64: string;
  mimeType: string;
  previewDataUrl: string | null;
}> {
  const fileKind = classifyUploadFile(file);
  if (fileKind === 'unsupported') {
    throw new Error('รองรับเฉพาะไฟล์รูปภาพ (PNG, JPG, WebP, HEIC) หรือ PDF เท่านั้น');
  }

  if (fileKind === 'pdf') {
    if (file.size > MAX_PDF_BYTES) {
      throw new Error('ไฟล์ PDF มีขนาดใหญ่เกิน 10 MB กรุณาลดขนาดไฟล์หรือแคปหน้าจอตารางแล้วลองใหม่');
    }
    const base64 = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('ไม่สามารถอ่านไฟล์ PDF ได้'));
      reader.onload = () => {
        const result = String(reader.result || '');
        const commaIdx = result.indexOf(',');
        resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
      };
      reader.readAsDataURL(file);
    });
    return { base64, mimeType: 'application/pdf', previewDataUrl: null };
  }

  // Decode image once; use tighter resolution for class tables and sharper resolution for dense exam sheets
  const ocrMaxDim = kind === 'exam' ? 1400 : 1152;
  const ocrQuality = kind === 'exam' ? 0.8 : 0.76;

  let bitmap: ImageBitmap | null = null;
  let fallbackImg: HTMLImageElement | null = null;
  try {
    if (typeof createImageBitmap === 'function') {
      try {
        bitmap = await createImageBitmap(file);
      } catch {
        fallbackImg = await loadHtmlImage(file);
      }
    } else {
      fallbackImg = await loadHtmlImage(file);
    }

    const source: CanvasImageSource = bitmap ?? fallbackImg!;
    const sourceW = bitmap ? bitmap.width : fallbackImg!.width;
    const sourceH = bitmap ? bitmap.height : fallbackImg!.height;

    const ocr = drawResizedToJpeg(source, sourceW, sourceH, ocrMaxDim, ocrQuality);
    const base64 = ocr.dataUrl.slice(ocr.dataUrl.indexOf(',') + 1);

    // Derive compact thumbnail directly from ocr.canvas instead of decoding/scaling the full photo twice
    let previewDataUrl: string | null = null;
    try {
      previewDataUrl = drawResizedToJpeg(
        ocr.canvas,
        ocr.canvas.width,
        ocr.canvas.height,
        520,
        0.74
      ).dataUrl;
    } catch {
      previewDataUrl = null;
    }

    return {
      base64,
      mimeType: 'image/jpeg',
      previewDataUrl,
    };
  } finally {
    bitmap?.close();
  }
}

export async function fetchAccountSchedulesFromApi(
  accountId: string
): Promise<AccountSchedules | null> {
  const cleanId = accountId.trim();
  if (!cleanId) return null;
  try {
    const resp = await fetch(`/api/schedules/${encodeURIComponent(cleanId)}`, {
      headers: { Accept: 'application/json' },
      cache: 'no-store',
    });
    if (!resp.ok) return null;
    const contentType = (resp.headers.get('content-type') || '').toLowerCase();
    if (!contentType.includes('application/json')) return null;
    const data = (await resp.json()) as {
      ok?: boolean;
      classSchedule?: StoredSchedule<ClassScheduleEntry> | null;
      examSchedule?: StoredSchedule<ExamScheduleEntry> | null;
    };
    if (!data || data.ok === false) return null;
    const next: AccountSchedules = {
      classSchedule: data.classSchedule ?? null,
      examSchedule: data.examSchedule ?? null,
    };
    if (next.classSchedule || next.examSchedule) {
      replaceSchedulesFromCloud(cleanId, next);
    }
    return next;
  } catch {
    return null;
  }
}

export async function scanScheduleFile<T extends 'class' | 'exam'>(
  kind: T,
  file: File
): Promise<
  StoredSchedule<T extends 'class' ? ClassScheduleEntry : ExamScheduleEntry>
> {
  const { base64, mimeType, previewDataUrl } = await fileToBase64Payload(
    file,
    kind
  );

  const controller = new AbortController();
  const timeoutMs = 120_000;
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);

  let response: Response;
  try {
    response = await fetch('/api/scan-schedule', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        kind,
        mimeType,
        dataBase64: base64,
      }),
      signal: controller.signal,
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new Error(
        'การสแกนใช้เวลานานเกินไป กรุณาลองอัปโหลดภาพที่เล็กลงหรือสแกนใหม่อีกครั้ง'
      );
    }
    throw new Error(
      'ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์สแกนได้ กรุณาตรวจสอบอินเทอร์เน็ตแล้วลองใหม่'
    );
  } finally {
    window.clearTimeout(timer);
  }

  let data: {
    error?: string;
    classLabel?: string;
    subjects?: string[];
    entries?: Array<ClassScheduleEntry | ExamScheduleEntry>;
  } = {};
  const contentType = (response.headers.get('content-type') || '').toLowerCase();
  if (contentType.includes('application/json')) {
    try {
      data = await response.json();
    } catch {
      throw new Error('การตอบกลับจากเซิร์ฟเวอร์ไม่ถูกต้อง กรุณาลองใหม่อีกครั้ง');
    }
  } else {
    if (response.status === 404 || response.status === 405) {
      throw new Error(
        'ไม่พบบริการสแกนบนเว็บแอปนี้ (เซิร์ฟเวอร์ไม่ได้เปิด API สแกน) กรุณาเพิ่มคาบเรียนด้วยตนเองหรือใช้งานผ่านลิงก์เว็บแอปหลัก'
      );
    }
    if (response.status === 413) {
      throw new Error(
        'ไฟล์มีขนาดใหญ่เกินไป กรุณาลดขนาดไฟล์หรือแคปหน้าจอตารางแล้วลองใหม่'
      );
    }
    if (response.status === 502 || response.status === 504) {
      throw new Error(
        'เซิร์ฟเวอร์สแกนตอบกลับช้าเกินไป กรุณาลองสแกนใหม่อีกครั้ง'
      );
    }
    throw new Error(
      'ไม่พบบริการสแกนตารางในขณะนี้ กรุณาลองใหม่อีกครั้งหรือเพิ่มคาบเรียนด้วยตนเอง'
    );
  }

  if (!response.ok) {
    throw new Error(data.error || 'ไม่สามารถสแกนตารางได้');
  }

  return {
    fileName: file.name || (mimeType === 'application/pdf' ? 'schedule.pdf' : 'schedule.jpg'),
    mimeType,
    previewDataUrl,
    uploadedAt: new Date().toISOString(),
    ...(data.classLabel ? { classLabel: data.classLabel } : {}),
    subjects: Array.isArray(data.subjects) ? data.subjects : [],
    entries: (Array.isArray(data.entries) ? data.entries : []) as Array<
      T extends 'class' ? ClassScheduleEntry : ExamScheduleEntry
    >,
  };
}
