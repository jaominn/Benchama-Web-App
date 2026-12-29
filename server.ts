import crypto from 'crypto';
import dotenv from 'dotenv';
import express, { type Request, type Response } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

interface FirebaseClientConfig {
  projectId: string;
  apiKey?: string;
  firestoreDatabaseId?: string;
}

function loadFirebaseClientConfig(): FirebaseClientConfig | null {
  try {
    const cfgPath = path.resolve(__dirname, 'firebase-applet-config.json');
    if (!fs.existsSync(cfgPath)) return null;
    const parsed = JSON.parse(fs.readFileSync(cfgPath, 'utf8')) as Partial<FirebaseClientConfig>;
    if (!parsed.projectId || typeof parsed.projectId !== 'string') return null;
    return {
      projectId: parsed.projectId.trim(),
      apiKey: typeof parsed.apiKey === 'string' ? parsed.apiKey.trim() : undefined,
      firestoreDatabaseId:
        typeof parsed.firestoreDatabaseId === 'string' && parsed.firestoreDatabaseId.trim()
          ? parsed.firestoreDatabaseId.trim()
          : '(default)',
    };
  } catch {
    return null;
  }
}

const VALID_DOC_ID_RE = /^[a-zA-Z0-9_-]{3,128}$/;

interface FirestoreRestValue {
  nullValue?: null;
  booleanValue?: boolean;
  integerValue?: string | number;
  doubleValue?: number;
  timestampValue?: string;
  stringValue?: string;
  bytesValue?: string;
  referenceValue?: string;
  geoPointValue?: { latitude?: number; longitude?: number };
  arrayValue?: { values?: FirestoreRestValue[] };
  mapValue?: { fields?: Record<string, FirestoreRestValue> };
}

interface FirestoreRestDocument {
  name?: string;
  fields?: Record<string, FirestoreRestValue>;
  createTime?: string;
  updateTime?: string;
}

function decodeFirestoreValue(val: FirestoreRestValue | undefined): unknown {
  if (!val || typeof val !== 'object') return null;
  if ('nullValue' in val) return null;
  if ('booleanValue' in val) return Boolean(val.booleanValue);
  if ('integerValue' in val) {
    const num = Number(val.integerValue);
    return Number.isSafeInteger(num) ? num : String(val.integerValue);
  }
  if ('doubleValue' in val) return Number(val.doubleValue);
  if ('timestampValue' in val) return val.timestampValue ?? '';
  if ('stringValue' in val) return val.stringValue ?? '';
  if ('referenceValue' in val) return val.referenceValue ?? '';
  if ('geoPointValue' in val) return val.geoPointValue ?? null;
  if ('arrayValue' in val) {
    const list = val.arrayValue?.values;
    return Array.isArray(list) ? list.map((item) => decodeFirestoreValue(item)) : [];
  }
  if ('mapValue' in val) {
    return decodeFirestoreFields(val.mapValue?.fields);
  }
  return null;
}

function decodeFirestoreFields(
  fields: Record<string, FirestoreRestValue> | undefined
): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  if (!fields || typeof fields !== 'object') return out;
  for (const [key, val] of Object.entries(fields)) {
    out[key] = decodeFirestoreValue(val);
  }
  return out;
}

async function fetchFirestoreCollection(
  collection: string,
  pageSize = 50
): Promise<Array<Record<string, unknown>>> {
  const cfg = loadFirebaseClientConfig();
  if (!cfg) {
    throw new Error('Firebase configuration missing');
  }
  const dbId = encodeURIComponent(cfg.firestoreDatabaseId || '(default)');
  const safeSize = Math.min(200, Math.max(1, Math.floor(pageSize)));
  const url = new URL(
    `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(cfg.projectId)}/databases/${dbId}/documents:runQuery`
  );
  if (cfg.apiKey) {
    url.searchParams.set('key', cfg.apiKey);
  }
  const resp = await fetch(url.toString(), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      structuredQuery: {
        from: [{ collectionId: collection }],
        limit: safeSize,
      },
    }),
    signal: AbortSignal.timeout(9000),
  });
  if (!resp.ok) {
    throw new Error(`Firestore REST HTTP ${resp.status}`);
  }
  const rows = (await resp.json()) as Array<{ document?: FirestoreRestDocument }>;
  if (!Array.isArray(rows)) return [];
  const results: Array<Record<string, unknown>> = [];
  for (const row of rows) {
    const doc = row?.document;
    if (!doc) continue;
    const decoded = decodeFirestoreFields(doc.fields);
    if (!decoded.id && typeof doc.name === 'string') {
      const segments = doc.name.split('/');
      decoded.id = segments[segments.length - 1] || '';
    }
    results.push(decoded);
  }
  return results;
}

async function fetchFirestoreDocument(
  collection: string,
  docId: string
): Promise<Record<string, unknown> | null> {
  if (!VALID_DOC_ID_RE.test(docId)) return null;
  const cfg = loadFirebaseClientConfig();
  if (!cfg) {
    throw new Error('Firebase configuration missing');
  }
  const dbId = encodeURIComponent(cfg.firestoreDatabaseId || '(default)');
  const url = new URL(
    `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(cfg.projectId)}/databases/${dbId}/documents/${encodeURIComponent(collection)}/${encodeURIComponent(docId)}`
  );
  if (cfg.apiKey) {
    url.searchParams.set('key', cfg.apiKey);
  }
  const resp = await fetch(url.toString(), { signal: AbortSignal.timeout(9000) });
  if (resp.status === 404) return null;
  if (!resp.ok) {
    throw new Error(`Firestore REST HTTP ${resp.status}`);
  }
  const doc = (await resp.json()) as FirestoreRestDocument;
  const decoded = decodeFirestoreFields(doc.fields);
  if (!decoded.id && typeof doc.name === 'string') {
    const segments = doc.name.split('/');
    decoded.id = segments[segments.length - 1] || docId;
  }
  return decoded;
}

async function findAccountIdByHandleOrUsername(rawKey: string): Promise<string | null> {
  const clean = rawKey.trim().replace(/^@+/, '');
  if (!clean || clean.length > 64) return null;
  const cfg = loadFirebaseClientConfig();
  if (!cfg) return null;
  const dbId = encodeURIComponent(cfg.firestoreDatabaseId || '(default)');
  const candidates = Array.from(new Set([clean, clean.toLowerCase()]));

  for (const fieldPath of ['handle', 'username']) {
    for (const candidate of candidates) {
      try {
        const url = new URL(
          `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(cfg.projectId)}/databases/${dbId}/documents:runQuery`
        );
        if (cfg.apiKey) {
          url.searchParams.set('key', cfg.apiKey);
        }
        const resp = await fetch(url.toString(), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            structuredQuery: {
              from: [{ collectionId: 'accounts' }],
              where: {
                fieldFilter: {
                  field: { fieldPath },
                  op: 'EQUAL',
                  value: { stringValue: candidate },
                },
              },
              limit: 2,
            },
          }),
          signal: AbortSignal.timeout(7000),
        });
        if (!resp.ok) continue;
        const rows = (await resp.json()) as Array<{ document?: FirestoreRestDocument }>;
        if (!Array.isArray(rows)) continue;
        for (const row of rows) {
          const doc = row?.document;
          if (!doc) continue;
          const decoded = decodeFirestoreFields(doc.fields);
          const idFromField = typeof decoded.id === 'string' ? decoded.id : '';
          const idFromName =
            typeof doc.name === 'string' ? doc.name.split('/').pop() || '' : '';
          const resolved = idFromField || idFromName;
          if (resolved && VALID_DOC_ID_RE.test(resolved)) {
            return resolved;
          }
        }
      } catch {
        // Try next field/candidate
      }
    }
  }
  return null;
}

const ALLOWED_MIME_TYPES = new Set([
  'image/png',
  'image/jpeg',
  'image/webp',
  'application/pdf',
]);

const CLASS_SCHEDULE_SCHEMA = {
  type: 'object',
  properties: {
    classLabel: {
      type: 'string',
      description: 'e.g. "4/12" from "ม. 4/12". Omit if absent.',
    },
    entries: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          dayOfWeek: {
            type: 'integer',
            description: '0=Sun,1=Mon,2=Tue,3=Wed,4=Thu,5=Fri,6=Sat',
          },
          period: {
            type: 'integer',
            description: 'Period number (คาบที่) if shown.',
          },
          startTime: {
            type: 'string',
            description: 'HH:MM 24h',
          },
          endTime: {
            type: 'string',
            description: 'HH:MM 24h',
          },
          subject: {
            type: 'string',
            description: 'Subject code/name without decorative dashes.',
          },
          room: {
            type: 'string',
            description: 'Room/location line if present.',
          },
          teacher: {
            type: 'string',
            description: 'Teacher name line if present.',
          },
        },
        required: ['dayOfWeek', 'startTime', 'endTime', 'subject'],
      },
    },
  },
  required: ['entries'],
};

const EXAM_SCHEDULE_SCHEMA = {
  type: 'object',
  properties: {
    entries: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          date: {
            type: 'string',
            description: 'YYYY-MM-DD (BE - 543 = CE)',
          },
          startTime: {
            type: 'string',
            description: 'HH:MM 24h',
          },
          endTime: {
            type: 'string',
            description: 'HH:MM 24h',
          },
          durationMinutes: {
            type: 'integer',
            description: 'Minutes if shown.',
          },
          subject: {
            type: 'string',
            description: 'Exam subject code/name without parenthetical notes.',
          },
          room: {
            type: 'string',
            description: 'Exam room number if shown.',
          },
          classGroups: {
            type: 'array',
            items: { type: 'string' },
            description: 'Normalized grade/room groups (e.g. "4/8-4/15", "4/7") or ["all"].',
          },
          excludeClasses: {
            type: 'array',
            items: { type: 'string' },
            description: 'Excluded rooms from "(เว้น2/5)" -> ["2/5"].',
          },
          note: {
            type: 'string',
            description: 'Short parenthetical note if present.',
          },
        },
        required: ['date', 'startTime', 'endTime', 'subject'],
      },
    },
  },
  required: ['entries'],
};

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

function normalizeTime(value: unknown, fallback: string): string {
  if (typeof value !== 'string') return fallback;
  const match = /(\d{1,2})\s*[:.]\s*(\d{2})/.exec(value.trim());
  if (!match) return fallback;
  const hh = Math.min(23, Math.max(0, Number(match[1])));
  const mm = Math.min(59, Math.max(0, Number(match[2])));
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

function normalizeDate(value: unknown): string {
  if (typeof value !== 'string') return '';
  const match = /(\d{4})-(\d{1,2})-(\d{1,2})/.exec(value.trim());
  if (!match) return '';
  let year = Number(match[1]);
  // Guard if model left a Buddhist Era year (e.g. 2569)
  if (year > 2400) {
    year -= 543;
  }
  const month = Math.min(12, Math.max(1, Number(match[2])));
  const day = Math.min(31, Math.max(1, Number(match[3])));
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

async function handleScanSchedule(req: Request, res: Response): Promise<void> {
  const ai = getGeminiClient();
  if (!ai) {
    res.status(503).json({
      error:
        'ยังไม่ได้ตั้งค่า GEMINI_API_KEY กรุณาตรวจสอบใน Settings > Secrets ก่อนใช้งานการสแกนตาราง',
    });
    return;
  }

  const body = req.body as {
    kind?: string;
    mimeType?: string;
    dataBase64?: string;
  };

  const kind = body?.kind;
  const rawMimeType =
    typeof body?.mimeType === 'string' ? body.mimeType.trim().toLowerCase() : '';
  const mimeType = rawMimeType === 'image/jpg' ? 'image/jpeg' : rawMimeType;
  const rawBase64 =
    typeof body?.dataBase64 === 'string'
      ? body.dataBase64.trim().replace(/^data:[^;]+;base64,/, '')
      : '';
  const dataBase64 = rawBase64.replace(/\s+/g, '');

  if (kind !== 'class' && kind !== 'exam') {
    res.status(400).json({ error: 'ประเภทตารางไม่ถูกต้อง (รองรับเฉพาะตารางเรียนหรือตารางสอบ)' });
    return;
  }
  if (!ALLOWED_MIME_TYPES.has(mimeType)) {
    res.status(400).json({
      error: 'รองรับเฉพาะไฟล์รูปภาพ (PNG, JPG, WebP) หรือไฟล์ PDF เท่านั้น',
    });
    return;
  }
  if (
    !dataBase64 ||
    dataBase64.length > 14_000_000 ||
    !/^[A-Za-z0-9+/]+={0,2}$/.test(dataBase64)
  ) {
    res.status(400).json({ error: 'ไฟล์มีขนาดไม่ถูกต้องหรือใหญ่เกินไป' });
    return;
  }

  const inputPart =
    mimeType === 'application/pdf'
      ? { type: 'document' as const, mime_type: mimeType, data: dataBase64 }
      : { type: 'image' as const, mime_type: mimeType, data: dataBase64 };

  const currentYear = new Date().getFullYear();
  const currentThaiYear = currentYear + 543;

  const prompt =
    kind === 'class'
      ? `สกัดตารางเรียนโรงเรียนไทยจากไฟล์นี้เป็น JSON ให้ครบทุกช่องที่มีข้อความ:
- หัวตาราง: เช่น "ตารางเรียน ชั้น ม. 4/12" -> classLabel="4/12"
- คอลัมน์: คาบที่ (period) และเวลาเริ่ม-เลิก (แปลง 08.30-9.20 -> "08:30", "09:20")
- วัน: จันทร์=1, อังคาร=2, พุธ=3, พฤหัสบดี=4, ศุกร์=5, เสาร์=6, อาทิตย์=0
- แต่ละช่อง: รหัส/ชื่อวิชา (ตัดขีดประดับเช่น "--ง30218"->"ง30218", "ง30277--"->"ง30277"; รวมชื่อหลายบรรทัดเช่น "กิจกรรม รักษาดินแดน"), ห้อง/สถานที่ (room), ครู (teacher) — ละฟิลด์ที่ไม่มี
- ข้ามช่องว่างและคาบพัก ห้ามเดาข้อมูลที่ไม่มี`
      : `สกัดตารางสอบโรงเรียนไทยจากไฟล์นี้เป็น JSON ให้ครบทุกคอลัมน์ระดับชั้น:
- แปลงวันที่ พ.ศ. -> ค.ศ. YYYY-MM-DD (ลบ 543; ปีนี้ พ.ศ. ${currentThaiYear} = ค.ศ. ${currentYear})
- แปลงเวลาเช่น 08.30-09.30 -> startTime="08:30", endTime="09:30" และ durationMinutes
- ระบุ classGroups ตามหัวคอลัมน์เช่น ["4/8-4/15"], ["4/7","4/16"] หรือ ["all"]
- ถ้าช่องเดียวมีหลายวิชาแยกห้อง เช่น "ค30202 (4/3,4,6)" ให้แยกเป็นคนละรายการและเก็บ note="4/3,4,6"
- ถ้ามี "(เว้น2/5)" ให้ใส่ excludeClasses=["2/5"] และ note="เว้น2/5"
- ข้ามช่อง "-" ห้ามเดาข้อมูลที่ไม่มี`;

  try {
    const interaction = await ai.interactions.create({
      model: 'gemini-3.5-flash-lite',
      store: false,
      generation_config: {
        thinking_level: kind === 'class' ? 'minimal' : 'low',
      },
      system_instruction:
        'Fast, accurate Thai school timetable and exam schedule OCR extractor. Preserve exact Thai subject codes, rooms, teachers, times, and BE-to-CE dates. Omit empty optional fields. Return valid JSON matching the schema.',
      input: [inputPart, { type: 'text', text: prompt }],
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: kind === 'class' ? CLASS_SCHEDULE_SCHEMA : EXAM_SCHEDULE_SCHEMA,
      },
    });

    const rawText = (interaction.output_text?.trim() ?? '')
      .replace(/^```(?:json)?\s*/i, '')
      .replace(/\s*```$/i, '')
      .trim();
    if (!rawText) {
      res.status(502).json({
        error: 'ไม่สามารถอ่านข้อมูลจากไฟล์ได้ กรุณาลองอัปโหลดภาพที่ชัดเจนขึ้น',
      });
      return;
    }

    const parsed = JSON.parse(rawText) as {
      classLabel?: unknown;
      subjects?: unknown[];
      entries?: Array<Record<string, unknown>>;
    };

    const rawEntries = Array.isArray(parsed.entries) ? parsed.entries : [];

    if (kind === 'class') {
      const classLabel =
        typeof parsed.classLabel === 'string' ? parsed.classLabel.trim() : '';

      const entries = rawEntries
        .map((item, idx) => {
          const rawSubject =
            typeof item.subject === 'string' ? item.subject.trim() : '';
          const subject = rawSubject.replace(/^[-–—\s]+|[-–—\s]+$/g, '').trim();
          const dayNum = Number(item.dayOfWeek);
          if (!subject || !Number.isInteger(dayNum) || dayNum < 0 || dayNum > 6) {
            return null;
          }
          const periodNum = Number(item.period);
          return {
            id: `cls_${Date.now()}_${idx}`,
            dayOfWeek: dayNum,
            ...(Number.isInteger(periodNum) && periodNum > 0
              ? { period: periodNum }
              : {}),
            startTime: normalizeTime(item.startTime, '08:30'),
            endTime: normalizeTime(item.endTime, '09:20'),
            subject,
            room: typeof item.room === 'string' ? item.room.trim() : '',
            teacher: typeof item.teacher === 'string' ? item.teacher.trim() : '',
          };
        })
        .filter((x): x is NonNullable<typeof x> => x !== null)
        .sort((a, b) =>
          a.dayOfWeek !== b.dayOfWeek
            ? a.dayOfWeek - b.dayOfWeek
            : a.startTime.localeCompare(b.startTime)
        );

      const subjectSet = new Set<string>();
      for (const s of Array.isArray(parsed.subjects) ? parsed.subjects : []) {
        if (typeof s === 'string') {
          const clean = s.replace(/^[-–—\s]+|[-–—\s]+$/g, '').trim();
          if (clean) subjectSet.add(clean);
        }
      }
      for (const entry of entries) {
        subjectSet.add(entry.subject);
      }

      res.json({
        classLabel,
        subjects: Array.from(subjectSet),
        entries,
      });
      return;
    }

    // Exam schedule
    const entries = rawEntries
      .map((item, idx) => {
        const rawSubject =
          typeof item.subject === 'string' ? item.subject.trim() : '';
        const subject = rawSubject.replace(/^[-–—\s]+|[-–—\s]+$/g, '').trim();
        const date = normalizeDate(item.date);
        if (!subject || !date || subject === '-') {
          return null;
        }
        const classGroups = Array.isArray(item.classGroups)
          ? item.classGroups
              .filter((g): g is string => typeof g === 'string' && g.trim().length > 0)
              .map((g) => g.trim())
          : [];
        const excludeClasses = Array.isArray(item.excludeClasses)
          ? item.excludeClasses
              .filter((g): g is string => typeof g === 'string' && g.trim().length > 0)
              .map((g) => g.trim())
          : [];
        const durationNum = Number(item.durationMinutes);
        const note = typeof item.note === 'string' ? item.note.trim() : '';
        return {
          id: `exm_${Date.now()}_${idx}`,
          date,
          startTime: normalizeTime(item.startTime, '08:30'),
          endTime: normalizeTime(item.endTime, '10:00'),
          ...(Number.isFinite(durationNum) && durationNum > 0
            ? { durationMinutes: Math.round(durationNum) }
            : {}),
          subject,
          room: typeof item.room === 'string' ? item.room.trim() : '',
          ...(classGroups.length > 0 ? { classGroups } : {}),
          ...(excludeClasses.length > 0 ? { excludeClasses } : {}),
          ...(note ? { note } : {}),
        };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null)
      .sort((a, b) =>
        a.date !== b.date
          ? a.date.localeCompare(b.date)
          : a.startTime.localeCompare(b.startTime)
      );

    const subjectSet = new Set<string>();
    for (const s of Array.isArray(parsed.subjects) ? parsed.subjects : []) {
      if (typeof s === 'string') {
        const clean = s.replace(/^[-–—\s]+|[-–—\s]+$/g, '').trim();
        if (clean && clean !== '-') subjectSet.add(clean);
      }
    }
    for (const entry of entries) {
      subjectSet.add(entry.subject);
    }

    res.json({
      subjects: Array.from(subjectSet),
      entries,
    });
  } catch (err) {
    const status =
      typeof err === 'object' &&
      err !== null &&
      'status' in err &&
      typeof (err as { status?: unknown }).status === 'number'
        ? (err as { status: number }).status
        : 500;
    const message = err instanceof Error ? err.message : 'เกิดข้อผิดพลาดระหว่างสแกนตาราง';
    console.error('[scan-schedule] error:', message);

    if (status === 403 || status === 400) {
      res.status(status).json({
        error: 'การเชื่อมต่อบริการสแกนไม่สำเร็จ กรุณาตรวจสอบ API key ใน Settings > Secrets',
      });
      return;
    }
    if (status === 429) {
      res.status(429).json({
        error: 'ใช้งานเกินโควตาชั่วคราว กรุณารอสักครู่แล้วลองสแกนใหม่อีกครั้ง',
      });
      return;
    }
    res.status(500).json({
      error: 'ไม่สามารถสแกนตารางได้ในขณะนี้ กรุณาลองใหม่อีกครั้ง',
    });
  }
}

const SHARED_CARDS_FILE = path.resolve(__dirname, '.data', 'shared_cards.json');
const SHARED_APP_THEMES = new Set([
  'sky',
  'mint',
  'lavender',
  'peach',
  'butter',
  'benchamagold',
  'royal',
  'benchamaroyal',
  'obsidian',
  'nebula',
]);
const SHARED_CARD_FOILS = new Set([
  'aurora',
  'ocean',
  'sakura',
  'gold',
  'emerald',
  'lavender',
  'sunset',
  'silver',
  'teal',
  'coral',
  'hologram',
  'velvet',
  'prism',
]);
const SHARED_CARD_TEXTURES = new Set([
  'dots',
  'smooth',
  'grid',
  'waves',
  'hologram',
  'linen',
  'diamond',
]);
const SHARED_CARD_STYLES = new Set(['classic', 'ticket', 'receipt']);
const SHARED_BG_MODES = new Set([
  'gradient',
  'pastel',
  'dark',
  'transparent',
  'custom',
]);
const SHARED_STATUSES = new Set(['present', 'absent', 'late', 'holiday', 'other']);
const MAX_SHARED_CARDS = 500;

interface StoredSharedCard {
  handle: string;
  displayName: string;
  gradeLevel: string;
  room: string;
  classroom: string;
  birthday: string;
  bio: string;
  avatarDataUrl: string | null;
  cardBgDataUrl: string | null;
  cardBackBgDataUrl: string | null;
  appTheme: string;
  cardFoil: string;
  cardTexture: string;
  cardStyle: string;
  shareBgMode: string;
  shareBgDataUrl: string | null;
  customSyncCode?: string;
  badgeType?: string | null;
  grantedBadges?: string[];
  showBadge?: boolean;
  accountId?: string;
  starCount?: number;
  todayStatus: string | null;
  todayUpdatedAt: string | null;
  savedAt: string;
}

const sharedCardsCache = new Map<string, StoredSharedCard>();

function loadSharedCardsFromDisk(): void {
  try {
    if (!fs.existsSync(SHARED_CARDS_FILE)) return;
    const raw = fs.readFileSync(SHARED_CARDS_FILE, 'utf8');
    const parsed = JSON.parse(raw) as Record<string, StoredSharedCard>;
    for (const [k, v] of Object.entries(parsed)) {
      if (/^[A-Za-z0-9_-]{6,32}$/.test(k) && v && typeof v === 'object') {
        sharedCardsCache.set(k, v);
      }
    }
  } catch (err) {
    console.error('[shared-cards] failed to load:', err);
  }
}

function persistSharedCardsToDisk(): void {
  try {
    const dir = path.dirname(SHARED_CARDS_FILE);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    const obj: Record<string, StoredSharedCard> = {};
    for (const [k, v] of sharedCardsCache.entries()) {
      obj[k] = v;
    }
    fs.writeFileSync(SHARED_CARDS_FILE, JSON.stringify(obj), 'utf8');
  } catch (err) {
    console.error('[shared-cards] failed to persist:', err);
  }
}

function sanitizeSharedCardPayload(raw: unknown): StoredSharedCard | null {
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

  const todayStatus =
    typeof obj.todayStatus === 'string' && SHARED_STATUSES.has(obj.todayStatus)
      ? obj.todayStatus
      : null;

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
    birthday:
      typeof obj.birthday === 'string' ? obj.birthday.trim().slice(0, 16) : '',
    bio: typeof obj.bio === 'string' ? obj.bio.trim().slice(0, 200) : '',
    avatarDataUrl: safeDataUrl(obj.avatarDataUrl, 450_000),
    cardBgDataUrl: safeDataUrl(obj.cardBgDataUrl, 950_000),
    cardBackBgDataUrl: safeDataUrl(obj.cardBackBgDataUrl, 950_000),
    appTheme:
      typeof obj.appTheme === 'string' && SHARED_APP_THEMES.has(obj.appTheme)
        ? obj.appTheme
        : 'sky',
    cardFoil:
      typeof obj.cardFoil === 'string' && SHARED_CARD_FOILS.has(obj.cardFoil)
        ? obj.cardFoil
        : 'aurora',
    cardTexture:
      typeof obj.cardTexture === 'string' && SHARED_CARD_TEXTURES.has(obj.cardTexture)
        ? obj.cardTexture
        : 'dots',
    cardStyle:
      typeof obj.cardStyle === 'string' && SHARED_CARD_STYLES.has(obj.cardStyle)
        ? obj.cardStyle
        : 'classic',
    shareBgMode:
      typeof obj.shareBgMode === 'string' && SHARED_BG_MODES.has(obj.shareBgMode)
        ? obj.shareBgMode
        : 'gradient',
    shareBgDataUrl:
      obj.shareBgMode === 'custom' ? safeDataUrl(obj.shareBgDataUrl, 950_000) : null,
    customSyncCode:
      typeof obj.customSyncCode === 'string' ? obj.customSyncCode.trim().slice(0, 32) : '',
    badgeType:
      obj.badgeType === 'none' ||
      (typeof obj.badgeType === 'string' &&
        ['teacher', 'official', 'test', 'council', 'president', 'admin'].includes(
          obj.badgeType
        ))
        ? obj.badgeType
        : null,
    grantedBadges: Array.isArray(obj.grantedBadges)
      ? Array.from(
          new Set(
            obj.grantedBadges.filter(
              (b): b is string =>
                typeof b === 'string' &&
                ['teacher', 'official', 'test', 'council', 'president', 'admin'].includes(b)
            )
          )
        ).slice(0, 10)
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
    savedAt: new Date().toISOString(),
  };
}

async function startServer() {
  loadSharedCardsFromDisk();
  const app = express();
  app.disable('x-powered-by');
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(self), geolocation=()');
    next();
  });
  app.use(express.json({ limit: '12mb' }));
  app.use(
    (
      err: { status?: number; type?: string },
      _req: Request,
      res: Response,
      next: express.NextFunction
    ) => {
      if (err?.type === 'entity.too.large' || err?.status === 413) {
        res.status(413).json({
          error: 'ไฟล์มีขนาดใหญ่เกินไป กรุณาลดขนาดไฟล์หรือแคปหน้าจอตารางแล้วลองใหม่',
        });
        return;
      }
      if (err instanceof SyntaxError && err?.status === 400) {
        res.status(400).json({ error: 'รูปแบบข้อมูลที่ส่งไม่ถูกต้อง' });
        return;
      }
      next(err);
    }
  );

  app.get('/api/health', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      ok: true,
      services: {
        facebookNews: true,
        posts: Boolean(loadFirebaseClientConfig()),
        schedules: Boolean(loadFirebaseClientConfig()),
        scanSchedule: Boolean(getGeminiClient()),
        sharedCards: true,
      },
      timestamp: new Date().toISOString(),
    });
  });

  app.get('/api/scan-schedule', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      ok: true,
      configured: Boolean(getGeminiClient()),
      methods: ['POST'],
      endpoint: '/api/scan-schedule',
      supportedKinds: ['class', 'exam'],
    });
  });

  app.post('/api/scan-schedule', (req, res) => {
    void handleScanSchedule(req, res);
  });

  app.get('/api/posts', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const rawLimit = Number(req.query.limit || 50);
    const limit = Number.isFinite(rawLimit) ? Math.min(200, Math.max(1, Math.floor(rawLimit))) : 50;
    const accountIdFilter =
      typeof req.query.accountId === 'string' ? req.query.accountId.trim() : '';
    if (accountIdFilter && !VALID_DOC_ID_RE.test(accountIdFilter)) {
      res.status(400).json({ error: 'รหัสบัญชีไม่ถูกต้อง' });
      return;
    }

    try {
      const docs = await fetchFirestoreCollection('posts', accountIdFilter ? 200 : limit);
      const filtered = accountIdFilter
        ? docs.filter((p) => p.createdByAccountId === accountIdFilter)
        : docs;
      const posts = filtered
        .sort((a, b) => {
          const ta = typeof a.createdAt === 'string' ? Date.parse(a.createdAt) || 0 : 0;
          const tb = typeof b.createdAt === 'string' ? Date.parse(b.createdAt) || 0 : 0;
          return tb - ta;
        })
        .slice(0, limit);
      res.json({
        ok: true,
        count: posts.length,
        posts,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'ไม่สามารถดึงโพสต์ได้';
      console.error('[api/posts] error:', message);
      res.status(502).json({ error: 'ไม่สามารถดึงข้อมูลโพสต์จากเซิร์ฟเวอร์ได้ในขณะนี้' });
    }
  });

  app.get('/api/posts/:postId', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const postId = typeof req.params.postId === 'string' ? req.params.postId.trim() : '';
    if (!VALID_DOC_ID_RE.test(postId)) {
      res.status(400).json({ error: 'รหัสโพสต์ไม่ถูกต้อง' });
      return;
    }
    try {
      const post = await fetchFirestoreDocument('posts', postId);
      if (!post) {
        res.status(404).json({ error: 'ไม่พบโพสต์นี้' });
        return;
      }
      res.json({ ok: true, post });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'ไม่สามารถดึงโพสต์ได้';
      console.error('[api/posts/:postId] error:', message);
      res.status(502).json({ error: 'ไม่สามารถดึงข้อมูลโพสต์ได้ในขณะนี้' });
    }
  });

  const handleGetScheduleByKey = async (rawKey: string, res: Response) => {
    const key = rawKey.trim().replace(/^@+/, '');
    if (!key || key.length > 128) {
      res.status(400).json({ error: 'รหัสบัญชีไม่ถูกต้อง' });
      return;
    }
    try {
      let resolvedId = VALID_DOC_ID_RE.test(key) ? key : '';
      let doc = resolvedId ? await fetchFirestoreDocument('schedules', resolvedId) : null;

      if (!doc && (!resolvedId || !resolvedId.startsWith('acc_'))) {
        const lookedUpId = await findAccountIdByHandleOrUsername(key);
        if (lookedUpId) {
          resolvedId = lookedUpId;
          doc = await fetchFirestoreDocument('schedules', resolvedId);
        }
      }

      if (!resolvedId) {
        res.status(404).json({ error: 'ไม่พบบัญชีหรือข้อมูลตารางเรียน' });
        return;
      }

      if (!doc) {
        res.json({
          ok: true,
          accountId: resolvedId,
          classSchedule: null,
          examSchedule: null,
          updatedAt: null,
        });
        return;
      }
      res.json({
        ok: true,
        accountId: resolvedId,
        classSchedule: doc.classSchedule ?? null,
        examSchedule: doc.examSchedule ?? null,
        updatedAt: typeof doc.updatedAt === 'string' ? doc.updatedAt : null,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'ไม่สามารถดึงตารางเรียนได้';
      console.error('[api/schedules] error:', message);
      res.status(502).json({ error: 'ไม่สามารถดึงข้อมูลตารางเรียนได้ในขณะนี้' });
    }
  };

  app.get('/api/schedules', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const queryKey =
      (typeof req.query.accountId === 'string' && req.query.accountId.trim()) ||
      (typeof req.query.handle === 'string' && req.query.handle.trim()) ||
      (typeof req.query.username === 'string' && req.query.username.trim()) ||
      '';
    if (queryKey) {
      await handleGetScheduleByKey(queryKey, res);
      return;
    }
    res.json({
      ok: true,
      endpoints: {
        getByAccount: '/api/schedules/:accountId',
        getByQuery: '/api/schedules?accountId=...&handle=...',
        scanSchedule: '/api/scan-schedule',
      },
    });
  });

  app.get('/api/schedules/:accountId', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const accountId =
      typeof req.params.accountId === 'string' ? req.params.accountId.trim() : '';
    await handleGetScheduleByKey(accountId, res);
  });

  app.post('/api/shared-cards', (req, res) => {
    const clean = sanitizeSharedCardPayload(req.body);
    if (!clean) {
      res.status(400).json({ error: 'ข้อมูลบัตรไม่ถูกต้อง' });
      return;
    }

    // Reuse deterministic short code per handle so updated shares stay tidy
    const code = crypto
      .createHash('sha256')
      .update(`benchamaid:${clean.handle.toLowerCase()}`)
      .digest('base64url')
      .slice(0, 10);

    if (!sharedCardsCache.has(code) && sharedCardsCache.size >= MAX_SHARED_CARDS) {
      const oldestKey = sharedCardsCache.keys().next().value;
      if (oldestKey) sharedCardsCache.delete(oldestKey);
    }

    sharedCardsCache.set(code, clean);
    persistSharedCardsToDisk();
    res.json({ code });
  });

  app.get('/api/shared-cards/:code', (req, res) => {
    const code = typeof req.params.code === 'string' ? req.params.code.trim() : '';
    if (!/^[A-Za-z0-9_-]{6,32}$/.test(code)) {
      res.status(400).json({ error: 'รหัสลิงก์ไม่ถูกต้อง' });
      return;
    }
    const card = sharedCardsCache.get(code);
    if (!card) {
      res.status(404).json({ error: 'ไม่พบการ์ดที่แชร์นี้' });
      return;
    }
    res.json({ card });
  });

  // Live Facebook news integration (Graph API when configured, otherwise public timeline embed JSON with full posts/albums/videos)
  type FbNewsSourceKey = 'school' | 'council' | 'pr';
  type FbAttachmentType = 'photo' | 'album' | 'video' | 'link' | 'none';
  interface FbNewsItemPayload {
    id: string;
    source: FbNewsSourceKey;
    title: string;
    summary: string;
    dateIso: string;
    url: string;
    imageUrl?: string;
    imageUrls?: string[];
    attachmentType?: FbAttachmentType;
    videoDurationMs?: number | null;
    albumPhotoCount?: number | null;
    reactionCount?: number;
    commentCount?: number;
    shareCount?: number;
    isPhotoOnly?: boolean;
  }
  interface FbSourceMeta {
    source: FbNewsSourceKey;
    pageName: string;
    description: string;
    canonicalUrl: string;
    shareUrl: string;
    avatarUrl?: string;
    coverUrl?: string;
    mode: 'graph' | 'public_preview' | 'unavailable';
    fetchedAt: string;
  }
  interface FbNewsCachePayload {
    sources: Record<FbNewsSourceKey, FbSourceMeta>;
    items: FbNewsItemPayload[];
    nextCursor?: Record<FbNewsSourceKey, string | null>;
    fetchedAt: string;
  }

  const FB_NEWS_CACHE_FILE = path.resolve(__dirname, '.data', 'fb_news_cache.json');
  const FB_NEWS_SEED_FILE = path.resolve(__dirname, 'fb_news_seed.json');
  const lastGoodFbSourceCache: Partial<
    Record<FbNewsSourceKey, { meta: FbSourceMeta; items: FbNewsItemPayload[] }>
  > = {};

  const hasRichFbPosts = (items?: FbNewsItemPayload[]): boolean =>
    Boolean(items && items.some((it) => !it.isPhotoOnly));

  const mergeFbCacheFile = (filePath: string) => {
    try {
      if (!fs.existsSync(filePath)) return;
      const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8')) as Partial<
        Record<FbNewsSourceKey, { meta: FbSourceMeta; items: FbNewsItemPayload[] }>
      >;
      for (const key of ['school', 'council', 'pr'] as const) {
        const entry = parsed?.[key];
        if (!entry || !entry.meta || !Array.isArray(entry.items) || entry.items.length === 0) {
          continue;
        }
        const prev = lastGoodFbSourceCache[key];
        if (!prev || (!hasRichFbPosts(prev.items) && hasRichFbPosts(entry.items))) {
          lastGoodFbSourceCache[key] = entry;
        } else if (hasRichFbPosts(entry.items)) {
          lastGoodFbSourceCache[key] = entry;
        }
      }
    } catch {
      // Ignore corrupt disk cache
    }
  };

  const loadFbSourceCacheFromDisk = () => {
    mergeFbCacheFile(FB_NEWS_SEED_FILE);
    mergeFbCacheFile(FB_NEWS_CACHE_FILE);
  };

  const persistFbSourceCacheToDisk = () => {
    try {
      const dir = path.dirname(FB_NEWS_CACHE_FILE);
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }
      fs.writeFileSync(FB_NEWS_CACHE_FILE, JSON.stringify(lastGoodFbSourceCache), 'utf8');
    } catch {
      // Non-fatal
    }
  };

  loadFbSourceCacheFromDisk();

  const FB_SOURCES: Record<
    FbNewsSourceKey,
    { shareUrl: string; canonicalUrl: string; pageIdEnv: string; tokenEnv: string; fallbackName: string }
  > = {
    school: {
      shareUrl: 'https://www.facebook.com/share/1G7ybMyaRX/?mibextid=wwXIfr',
      canonicalUrl: 'https://www.facebook.com/benja.chan/',
      pageIdEnv: 'FB_PAGE_ID_SCHOOL',
      tokenEnv: 'FB_PAGE_ACCESS_TOKEN_SCHOOL',
      fallbackName: 'Benchamarachuthit Chanthaburi School',
    },
    council: {
      shareUrl: 'https://www.facebook.com/share/1AURYf5m83/?mibextid=wwXIfr',
      canonicalUrl: 'https://www.facebook.com/61552303841673/',
      pageIdEnv: 'FB_PAGE_ID_COUNCIL',
      tokenEnv: 'FB_PAGE_ACCESS_TOKEN_COUNCIL',
      fallbackName: 'สภานักเรียนเบญจมราชูทิศ จังหวัดจันทบุรี',
    },
    pr: {
      shareUrl: 'https://www.facebook.com/share/1G1csxTvcX/?mibextid=wwXIfr',
      canonicalUrl: 'https://www.facebook.com/BJpublicrelations/',
      pageIdEnv: 'FB_PAGE_ID_PR',
      tokenEnv: 'FB_PAGE_ACCESS_TOKEN_PR',
      fallbackName: 'ประชาสัมพันธ์โรงเรียนเบญจมราชูทิศ จังหวัดจันทบุรี',
    },
  };

  const sleepMs = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

  const decodeHtmlEntities = (input: string): string =>
    input
      .replace(/&amp;/g, '&')
      .replace(/&quot;/g, '"')
      .replace(/&#039;/g, "'")
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&#x([0-9a-f]+);/gi, (_, hex: string) => {
        const cp = parseInt(hex, 16);
        return Number.isFinite(cp) ? String.fromCodePoint(cp) : '';
      })
      .replace(/&#(\d+);/g, (_, dec: string) => {
        const cp = parseInt(dec, 10);
        return Number.isFinite(cp) ? String.fromCodePoint(cp) : '';
      });

  const isAllowedFbImageUrl = (rawUrl: string): URL | null => {
    try {
      const parsed = new URL(rawUrl);
      if (parsed.protocol !== 'https:') return null;
      if (parsed.username || parsed.password) return null;
      if (parsed.port && parsed.port !== '443') return null;
      const host = parsed.hostname.toLowerCase();
      if (
        !host.endsWith('.fbcdn.net') &&
        !host.endsWith('.fbsbx.com')
      ) {
        return null;
      }
      return parsed;
    } catch {
      return null;
    }
  };

  const toProxiedImageUrl = (rawUrl?: string | null): string | undefined => {
    if (!rawUrl || typeof rawUrl !== 'string') return undefined;
    const cleaned = decodeHtmlEntities(rawUrl);
    if (!isAllowedFbImageUrl(cleaned)) return undefined;
    return `/api/news-image?url=${encodeURIComponent(cleaned)}`;
  };

  const deriveFbPostTitle = (
    message: string,
    attachmentType: FbAttachmentType,
    linkTitle: string | null | undefined,
    fallbackName: string
  ): string => {
    const lines = message
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l.length > 0);
    const meaningfulLine =
      lines.find((l) => /[A-Za-z0-9\u0E00-\u0E7F]/.test(l)) ||
      lines[0] ||
      (linkTitle ? linkTitle.trim() : '');
    if (meaningfulLine) {
      return meaningfulLine.length > 110
        ? `${meaningfulLine.slice(0, 109).trimEnd()}…`
        : meaningfulLine;
    }
    if (attachmentType === 'video') return `วิดีโอล่าสุดจาก ${fallbackName}`;
    if (attachmentType === 'album') return `อัลบั้มภาพล่าสุดจาก ${fallbackName}`;
    if (attachmentType === 'photo') return `ภาพอัปเดตล่าสุดจาก ${fallbackName}`;
    return `โพสต์ล่าสุดจาก ${fallbackName}`;
  };

  const extractJsonObjectContainingKey = (
    html: string,
    marker: string
  ): Record<string, unknown> | null => {
    const idx = html.indexOf(marker);
    if (idx === -1) return null;
    const start = html.lastIndexOf('{', idx);
    if (start === -1) return null;
    let depth = 0;
    let inStr = false;
    let esc = false;
    for (let i = start; i < html.length; i++) {
      const ch = html[i];
      if (esc) {
        esc = false;
        continue;
      }
      if (ch === '\\') {
        esc = true;
        continue;
      }
      if (ch === '"') {
        inStr = !inStr;
        continue;
      }
      if (inStr) continue;
      if (ch === '{') depth++;
      else if (ch === '}') {
        depth--;
        if (depth === 0) {
          try {
            return JSON.parse(html.slice(start, i + 1)) as Record<string, unknown>;
          } catch {
            return null;
          }
        }
      }
    }
    return null;
  };

  const normalizeFbAssetKey = (url: string): string => {
    const m = url.match(/\/([0-9_]+_n\.[a-zA-Z0-9]+)/);
    return m?.[1] || url.split('?')[0];
  };

  interface RawFbPluginAttachedStory {
    actorName?: string | null;
    actorProfilePicURL?: string | null;
    createdTime?: number | null;
    message?: string | null;
    photoURL?: string | null;
    videoDurationMs?: number | null;
    albumPhotoURLs?: string[] | null;
    albumPhotoCount?: number | null;
    linkTitle?: string | null;
  }

  interface RawFbPluginPost {
    id?: string | null;
    postID?: string | null;
    postId?: string | null;
    url?: string | null;
    postURL?: string | null;
    permalinkURL?: string | null;
    permalink_url?: string | null;
    message?: string | null;
    createdTime?: number | null;
    attachmentType?: string | null;
    photoURL?: string | null;
    videoDurationMs?: number | null;
    linkTitle?: string | null;
    linkDomain?: string | null;
    albumPhotoURLs?: string[] | null;
    albumPhotoCount?: number | null;
    attachedStory?: RawFbPluginAttachedStory | null;
    reactionCount?: number | null;
    commentCount?: number | null;
    shareCount?: number | null;
  }

  const parseFbPluginTimeline = (
    source: FbNewsSourceKey,
    html: string,
    nowIso: string
  ): { meta: FbSourceMeta; items: FbNewsItemPayload[] } | null => {
    const cfg = FB_SOURCES[source];
    const props = extractJsonObjectContainingKey(html, '"timelinePosts":');
    if (!props) return null;

    const rawPosts = Array.isArray(props.timelinePosts)
      ? (props.timelinePosts as RawFbPluginPost[])
      : [];
    if (rawPosts.length === 0) return null;

    const pageName =
      typeof props.pageName === 'string' && props.pageName.trim()
        ? props.pageName.trim()
        : cfg.fallbackName;
    const description =
      typeof props.pageDescription === 'string' ? props.pageDescription.trim() : '';
    const avatarUrl = toProxiedImageUrl(
      typeof props.profilePicURL === 'string' ? props.profilePicURL : undefined
    );
    const coverUrl =
      toProxiedImageUrl(
        typeof props.coverPhotoURL === 'string' ? props.coverPhotoURL : undefined
      ) || avatarUrl;
    const canonicalUrl = cfg.canonicalUrl;

    const seenPostIds = new Set<string>();
    const items: FbNewsItemPayload[] = [];

    for (const [idx, post] of rawPosts.entries()) {
      const attached = post.attachedStory ?? null;
      const ownMsg = typeof post.message === 'string' ? post.message.trim() : '';
      const attachedMsg =
        attached && typeof attached.message === 'string' ? attached.message.trim() : '';
      const combinedMessage =
        ownMsg && attachedMsg && !ownMsg.includes(attachedMsg.slice(0, 40))
          ? `${ownMsg}\n\n${attached?.actorName ? `แชร์จาก ${attached.actorName}:\n` : ''}${attachedMsg}`
          : ownMsg || attachedMsg;

      const rawType = (post.attachmentType || '').toLowerCase();
      const hasVideo =
        rawType === 'video' ||
        (typeof post.videoDurationMs === 'number' && post.videoDurationMs > 0) ||
        (typeof attached?.videoDurationMs === 'number' && attached.videoDurationMs > 0);
      const videoDurationMs =
        typeof post.videoDurationMs === 'number' && post.videoDurationMs > 0
          ? post.videoDurationMs
          : typeof attached?.videoDurationMs === 'number' && attached.videoDurationMs > 0
            ? attached.videoDurationMs
            : null;

      // Collect deduplicated photos for THIS post (single post -> carousel array)
      const rawPhotoCandidates: string[] = [];
      const addCandidate = (u?: string | null) => {
        if (typeof u === 'string' && u.trim()) rawPhotoCandidates.push(u.trim());
      };
      if (Array.isArray(post.albumPhotoURLs)) {
        for (const u of post.albumPhotoURLs) addCandidate(u);
      }
      addCandidate(post.photoURL);
      if (Array.isArray(attached?.albumPhotoURLs)) {
        for (const u of attached.albumPhotoURLs) addCandidate(u);
      }
      addCandidate(attached?.photoURL);

      const seenAssets = new Set<string>();
      const proxiedImages: string[] = [];
      for (const rawImg of rawPhotoCandidates) {
        const key = normalizeFbAssetKey(rawImg);
        if (seenAssets.has(key)) continue;
        const proxied = toProxiedImageUrl(rawImg);
        if (!proxied) continue;
        seenAssets.add(key);
        proxiedImages.push(proxied);
      }

      const rawAlbumCount =
        typeof post.albumPhotoCount === 'number' && post.albumPhotoCount > 0
          ? post.albumPhotoCount
          : typeof attached?.albumPhotoCount === 'number' && attached.albumPhotoCount > 0
            ? attached.albumPhotoCount
            : null;

      let attachmentType: FbAttachmentType = 'none';
      if (hasVideo) {
        attachmentType = 'video';
      } else if (proxiedImages.length > 1 || (rawAlbumCount && rawAlbumCount > 1)) {
        attachmentType = 'album';
      } else if (proxiedImages.length === 1) {
        attachmentType = 'photo';
      } else if (rawType === 'link' || post.linkTitle) {
        attachmentType = 'link';
      }

      const createdSec =
        typeof post.createdTime === 'number' && Number.isFinite(post.createdTime)
          ? post.createdTime
          : typeof attached?.createdTime === 'number' && Number.isFinite(attached.createdTime)
            ? attached.createdTime
            : 0;
      const dateIso =
        createdSec > 0 ? new Date(createdSec * 1000).toISOString() : nowIso;

      const postIdBase = `fb_${source}_${createdSec || idx}`;
      let postId = postIdBase;
      if (seenPostIds.has(postId)) postId = `${postIdBase}_${idx}`;
      seenPostIds.add(postId);

      const title = deriveFbPostTitle(
        combinedMessage,
        attachmentType,
        post.linkTitle,
        pageName
      );
      const summary =
        combinedMessage ||
        (attached?.actorName
          ? `โพสต์ที่แชร์จาก ${attached.actorName} — กดเปิดดูรายละเอียดฉบับเต็มบน Facebook`
          : 'กดเปิดดูโพสต์ฉบับเต็มบนเพจ Facebook');

      const rawDirectUrl = [
        post.permalinkURL,
        post.permalink_url,
        post.postURL,
        post.url,
      ].find(
        (u): u is string =>
          typeof u === 'string' && /^https:\/\/(?:www\.|m\.)?facebook\.com\//i.test(u.trim())
      );
      const rawFbPostId = [post.postID, post.postId, post.id].find(
        (v): v is string => typeof v === 'string' && v.trim().length > 0
      );
      const pageIdStr =
        typeof props.pageID === 'string' && /^\d+$/.test(props.pageID.trim())
          ? props.pageID.trim()
          : null;
      const trimmedCanonical = canonicalUrl.replace(/\/+$/, '');
      const numericSlug = trimmedCanonical.match(/facebook\.com\/(\d+)$/)?.[1] ?? null;

      let itemUrl = canonicalUrl;
      if (rawDirectUrl) {
        itemUrl = rawDirectUrl.trim();
      } else if (rawFbPostId) {
        itemUrl = pageIdStr
          ? `https://www.facebook.com/permalink.php?story_fbid=${encodeURIComponent(rawFbPostId.trim())}&id=${encodeURIComponent(pageIdStr)}`
          : `${trimmedCanonical}/posts/${encodeURIComponent(rawFbPostId.trim())}`;
      } else if (attachmentType === 'video') {
        itemUrl = numericSlug
          ? `https://www.facebook.com/profile.php?id=${numericSlug}&sk=videos`
          : `${trimmedCanonical}/videos/`;
      }

      items.push({
        id: postId,
        source,
        title,
        summary,
        dateIso,
        url: itemUrl,
        ...(proxiedImages[0] ? { imageUrl: proxiedImages[0] } : {}),
        ...(proxiedImages.length > 0 ? { imageUrls: proxiedImages } : {}),
        attachmentType,
        ...(videoDurationMs ? { videoDurationMs } : {}),
        ...(rawAlbumCount && rawAlbumCount > 1 ? { albumPhotoCount: rawAlbumCount } : {}),
        ...(typeof post.reactionCount === 'number' ? { reactionCount: post.reactionCount } : {}),
        ...(typeof post.commentCount === 'number' ? { commentCount: post.commentCount } : {}),
        ...(typeof post.shareCount === 'number' ? { shareCount: post.shareCount } : {}),
        isPhotoOnly: !combinedMessage,
      });
    }

    if (items.length === 0) return null;

    return {
      meta: {
        source,
        pageName,
        description,
        canonicalUrl,
        shareUrl: cfg.shareUrl,
        avatarUrl,
        coverUrl,
        mode: 'public_preview',
        fetchedAt: nowIso,
      },
      items,
    };
  };

  const fetchFbPluginTimeline = async (
    source: FbNewsSourceKey
  ): Promise<{ meta: FbSourceMeta; items: FbNewsItemPayload[] } | null> => {
    const cfg = FB_SOURCES[source];
    const nowIso = new Date().toISOString();
    const pluginUrl = `https://www.facebook.com/plugins/page.php?href=${encodeURIComponent(
      cfg.canonicalUrl
    )}&tabs=timeline&width=500&height=1600&adapt_container_width=true&show_facepile=false`;
    try {
      const resp = await fetch(pluginUrl, {
        redirect: 'follow',
        signal: AbortSignal.timeout(10000),
        headers: {
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
          Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
          'Accept-Language': 'th-TH,th;q=0.9,en;q=0.8',
        },
      });
      if (!resp.ok) return null;
      const html = await resp.text();
      return parseFbPluginTimeline(source, html, nowIso);
    } catch {
      return null;
    }
  };

  const extractMetaTag = (html: string, prop: string): string => {
    const escaped = prop.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const re1 = new RegExp(
      `<meta[^>]+(?:property|name)=["']${escaped}["'][^>]+content=["']([^"']*)["'][^>]*>`,
      'i'
    );
    const re2 = new RegExp(
      `<meta[^>]+content=["']([^"']*)["'][^>]+(?:property|name)=["']${escaped}["'][^>]*>`,
      'i'
    );
    const match = html.match(re1) || html.match(re2);
    return match?.[1] ? decodeHtmlEntities(match[1]).trim() : '';
  };

  const parseFbHtmlToPreview = (
    source: FbNewsSourceKey,
    html: string,
    nowIso: string
  ): { meta: FbSourceMeta; items: FbNewsItemPayload[]; canonicalUrl: string } => {
    const cfg = FB_SOURCES[source];
    const pageName =
      extractMetaTag(html, 'og:title').replace(/\s*\|\s*Chanthaburi\s*$/i, '').trim() ||
      cfg.fallbackName;
    const description = extractMetaTag(html, 'og:description') || '';
    const rawOgUrl = extractMetaTag(html, 'og:url');
    const canonicalUrl =
      rawOgUrl && rawOgUrl.startsWith('https://www.facebook.com/')
        ? rawOgUrl
        : cfg.canonicalUrl;
    const avatarUrl = toProxiedImageUrl(extractMetaTag(html, 'og:image'));

    const normalizedHtml = html.replace(/\\\//g, '/');
    const seenAssets = new Set<string>();
    const galleryMatches: string[] = [];
    for (const m of normalizedHtml.matchAll(/https:\/\/scontent[^"'\s]+t39\.30808-6\/[^"'\s]+/g)) {
      const cleaned = decodeHtmlEntities(m[0]);
      const assetKey = cleaned.match(/t39\.30808-6\/([^?]+)/)?.[1] || cleaned;
      if (seenAssets.has(assetKey)) continue;
      seenAssets.add(assetKey);
      galleryMatches.push(cleaned);
    }

    const coverUrl = toProxiedImageUrl(galleryMatches[0]) || avatarUrl;
    const proxiedPhotos = galleryMatches
      .slice(galleryMatches.length > 1 ? 1 : 0, 10)
      .map((u) => toProxiedImageUrl(u))
      .filter((u): u is string => Boolean(u));

    const items: FbNewsItemPayload[] =
      proxiedPhotos.length > 0
        ? [
            {
              id: `fb_${source}_preview_bundle`,
              source,
              title: `อัปเดตล่าสุดจาก ${pageName}`,
              summary: description || 'แตะเพื่อเปิดดูโพสต์ฉบับเต็มบนเพจ Facebook',
              dateIso: nowIso,
              url: canonicalUrl,
              imageUrl: proxiedPhotos[0],
              imageUrls: proxiedPhotos,
              attachmentType: proxiedPhotos.length > 1 ? 'album' : 'photo',
              albumPhotoCount: proxiedPhotos.length > 1 ? proxiedPhotos.length : null,
              isPhotoOnly: !description,
            },
          ]
        : [];

    return {
      canonicalUrl,
      meta: {
        source,
        pageName,
        description,
        canonicalUrl,
        shareUrl: cfg.shareUrl,
        avatarUrl,
        coverUrl,
        mode: items.length > 0 ? 'public_preview' : 'unavailable',
        fetchedAt: nowIso,
      },
      items,
    };
  };

  const fetchFbHtmlPage = async (
    targetUrl: string,
    userAgent = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1'
  ): Promise<string> => {
    const resp = await fetch(targetUrl, {
      redirect: 'follow',
      signal: AbortSignal.timeout(9500),
      headers: {
        'User-Agent': userAgent,
        Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        'Accept-Language': 'th-TH,th;q=0.9,en;q=0.8',
      },
    });
    if (!resp.ok) {
      throw new Error(`HTTP ${resp.status}`);
    }
    return resp.text();
  };

  const mapGraphPostRow = (
    source: FbNewsSourceKey,
    row: {
      id?: string;
      message?: string;
      created_time?: string;
      full_picture?: string;
      permalink_url?: string;
      attachments?: {
        data?: Array<{
          media_type?: string;
          media?: { image?: { src?: string } };
          subattachments?: {
            data?: Array<{ media?: { image?: { src?: string } } }>;
          };
        }>;
      };
    },
    fallbackId: string,
    fallbackName: string,
    canonicalUrl: string,
    nowIso: string
  ): FbNewsItemPayload => {
    const msg = (row.message || '').trim();
    const att = row.attachments?.data?.[0];
    const rawImgs: string[] = [];
    if (att?.subattachments?.data) {
      for (const sub of att.subattachments.data) {
        if (sub?.media?.image?.src) rawImgs.push(sub.media.image.src);
      }
    }
    if (rawImgs.length === 0 && att?.media?.image?.src) rawImgs.push(att.media.image.src);
    if (rawImgs.length === 0 && row.full_picture) rawImgs.push(row.full_picture);
    const proxiedImages = Array.from(
      new Set(rawImgs.map((u) => toProxiedImageUrl(u)).filter((u): u is string => Boolean(u)))
    );
    const mediaType = (att?.media_type || '').toLowerCase();
    const attachmentType: FbAttachmentType =
      mediaType === 'video'
        ? 'video'
        : proxiedImages.length > 1
          ? 'album'
          : proxiedImages.length === 1
            ? 'photo'
            : mediaType === 'link'
              ? 'link'
              : 'none';
    return {
      id: `fb_${source}_${row.id || fallbackId}`,
      source,
      title: deriveFbPostTitle(msg, attachmentType, null, fallbackName),
      summary: msg || 'เปิดดูโพสต์ต้นฉบับบน Facebook',
      dateIso: row.created_time || nowIso,
      url:
        row.permalink_url && row.permalink_url.startsWith('https://')
          ? row.permalink_url
          : canonicalUrl,
      ...(proxiedImages[0] ? { imageUrl: proxiedImages[0] } : {}),
      ...(proxiedImages.length > 0 ? { imageUrls: proxiedImages } : {}),
      attachmentType,
      ...(proxiedImages.length > 1 ? { albumPhotoCount: proxiedImages.length } : {}),
      isPhotoOnly: !msg,
    };
  };

  const fetchFbSourceLive = async (
    source: FbNewsSourceKey
  ): Promise<{ meta: FbSourceMeta; items: FbNewsItemPayload[] }> => {
    const cfg = FB_SOURCES[source];
    const nowIso = new Date().toISOString();
    const token = process.env[cfg.tokenEnv]?.trim();
    const pageId = process.env[cfg.pageIdEnv]?.trim();

    // 1. Official Graph API when configured via server env vars
    if (token && pageId && /^[A-Za-z0-9._-]+$/.test(pageId)) {
      try {
        const graphUrl = new URL(`https://graph.facebook.com/v20.0/${encodeURIComponent(pageId)}/posts`);
        graphUrl.searchParams.set(
          'fields',
          'id,message,created_time,full_picture,permalink_url,attachments{media_type,media,subattachments{media}}'
        );
        graphUrl.searchParams.set('limit', '10');
        graphUrl.searchParams.set('access_token', token);
        const resp = await fetch(graphUrl.toString(), { signal: AbortSignal.timeout(8000) });
        if (resp.ok) {
          const data = (await resp.json()) as {
            data?: Array<{
              id?: string;
              message?: string;
              created_time?: string;
              full_picture?: string;
              permalink_url?: string;
              attachments?: {
                data?: Array<{
                  media_type?: string;
                  media?: { image?: { src?: string } };
                  subattachments?: {
                    data?: Array<{ media?: { image?: { src?: string } } }>;
                  };
                }>;
              };
            }>;
          };
          const rows = Array.isArray(data.data) ? data.data : [];
          if (rows.length > 0) {
            const items: FbNewsItemPayload[] = rows.map((row, idx) =>
              mapGraphPostRow(source, row, String(idx), cfg.fallbackName, cfg.canonicalUrl, nowIso)
            );
            const result = {
              meta: {
                source,
                pageName: cfg.fallbackName,
                description: 'อัปเดตโพสต์ล่าสุดจาก Facebook',
                canonicalUrl: cfg.canonicalUrl,
                shareUrl: cfg.shareUrl,
                mode: 'graph' as const,
                fetchedAt: nowIso,
              },
              items,
            };
            lastGoodFbSourceCache[source] = result;
            persistFbSourceCacheToDisk();
            return result;
          }
        }
      } catch {
        // Fall through to timeline embed fetch
      }
    }

    // 2. Public Facebook Page Plugin timeline JSON (full captions, real timestamps, albums & videos!)
    const pluginResult = await fetchFbPluginTimeline(source);
    if (pluginResult && pluginResult.items.length > 0) {
      lastGoodFbSourceCache[source] = pluginResult;
      persistFbSourceCacheToDisk();
      return pluginResult;
    }

    // 3. Fallback to cached rich snapshot if Facebook temporarily rate-limits the plugin endpoint
    const cachedGood = lastGoodFbSourceCache[source];
    if (cachedGood && hasRichFbPosts(cachedGood.items)) {
      return cachedGood;
    }

    // 4. Last-resort HTML preview fallback (bundled as a single album card instead of splitting photos)
    try {
      const html = await fetchFbHtmlPage(cfg.shareUrl);
      const parsed = parseFbHtmlToPreview(source, html, nowIso);
      if (parsed.items.length > 0) {
        const result = { meta: parsed.meta, items: parsed.items };
        lastGoodFbSourceCache[source] = result;
        persistFbSourceCacheToDisk();
        return result;
      }
    } catch {
      // Ignore
    }

    if (cachedGood && cachedGood.items.length > 0) {
      return cachedGood;
    }

    return {
      meta: {
        source,
        pageName: cfg.fallbackName,
        description: '',
        canonicalUrl: cfg.canonicalUrl,
        shareUrl: cfg.shareUrl,
        mode: 'unavailable',
        fetchedAt: nowIso,
      },
      items: [],
    };
  };

  let fbNewsCache: { data: FbNewsCachePayload; expiresAt: number } | null = null;
  let inflightFbNewsRefresh: Promise<FbNewsCachePayload> | null = null;
  const FB_NEWS_TTL_MS = 10 * 60 * 1000;
  const FB_NEWS_PARTIAL_TTL_MS = 20 * 1000;

  const fetchFbGraphPage = async (
    source: FbNewsSourceKey,
    cursor?: string
  ): Promise<{ items: FbNewsItemPayload[]; nextCursor: string | null } | null> => {
    const cfg = FB_SOURCES[source];
    const token = process.env[cfg.tokenEnv]?.trim();
    const pageId = process.env[cfg.pageIdEnv]?.trim();
    if (!token || !pageId || !/^[A-Za-z0-9._-]+$/.test(pageId)) return null;
    try {
      const graphUrl = new URL(`https://graph.facebook.com/v20.0/${encodeURIComponent(pageId)}/posts`);
      graphUrl.searchParams.set(
        'fields',
        'id,message,created_time,full_picture,permalink_url,attachments{media_type,media,subattachments{media}}'
      );
      graphUrl.searchParams.set('limit', '10');
      if (cursor && /^[A-Za-z0-9._=+/-]+$/.test(cursor)) {
        graphUrl.searchParams.set('after', cursor);
      }
      graphUrl.searchParams.set('access_token', token);
      const resp = await fetch(graphUrl.toString(), { signal: AbortSignal.timeout(8000) });
      if (!resp.ok) return null;
      const data = (await resp.json()) as {
        data?: Array<{
          id?: string;
          message?: string;
          created_time?: string;
          full_picture?: string;
          permalink_url?: string;
          attachments?: {
            data?: Array<{
              media_type?: string;
              media?: { image?: { src?: string } };
              subattachments?: {
                data?: Array<{ media?: { image?: { src?: string } } }>;
              };
            }>;
          };
        }>;
        paging?: { cursors?: { after?: string }; next?: string };
      };
      const rows = Array.isArray(data.data) ? data.data : [];
      const nowIso = new Date().toISOString();
      const items: FbNewsItemPayload[] = rows.map((row, idx) =>
        mapGraphPostRow(
          source,
          row,
          `${cursor || '0'}_${idx}`,
          cfg.fallbackName,
          cfg.canonicalUrl,
          nowIso
        )
      );
      const nextCursor = data.paging?.next ? (data.paging.cursors?.after ?? null) : null;
      return { items, nextCursor };
    } catch {
      return null;
    }
  };

  const refreshAllFbSources = async (): Promise<FbNewsCachePayload> => {
    // Stagger requests across the 3 pages so Facebook does not rate-limit concurrent bursts
    const prResult = await fetchFbSourceLive('pr');
    await sleepMs(260);
    const schoolResult = await fetchFbSourceLive('school');
    await sleepMs(260);
    const councilResult = await fetchFbSourceLive('council');

    const [schoolPage, councilPage, prPage] = await Promise.all([
      fetchFbGraphPage('school'),
      fetchFbGraphPage('council'),
      fetchFbGraphPage('pr'),
    ]);

    const payload: FbNewsCachePayload = {
      sources: {
        school: schoolResult.meta,
        council: councilResult.meta,
        pr: prResult.meta,
      },
      items: [...prResult.items, ...schoolResult.items, ...councilResult.items].sort(
        (a, b) => (Date.parse(b.dateIso) || 0) - (Date.parse(a.dateIso) || 0)
      ),
      nextCursor: {
        school: schoolPage?.nextCursor ?? null,
        council: councilPage?.nextCursor ?? null,
        pr: prPage?.nextCursor ?? null,
      },
      fetchedAt: new Date().toISOString(),
    };

    const allHealthy =
      hasRichFbPosts(prResult.items) &&
      hasRichFbPosts(schoolResult.items) &&
      hasRichFbPosts(councilResult.items);
    if (payload.items.length > 0) {
      fbNewsCache = {
        data: payload,
        expiresAt: Date.now() + (allHealthy ? FB_NEWS_TTL_MS : FB_NEWS_PARTIAL_TTL_MS),
      };
    } else {
      fbNewsCache = null;
    }

    return payload;
  };

  app.get('/api/facebook-news', async (req, res) => {
    const sourceParam =
      req.query.source === 'school' ||
      req.query.source === 'council' ||
      req.query.source === 'pr'
        ? (req.query.source as FbNewsSourceKey)
        : null;
    const cursorParam = typeof req.query.cursor === 'string' ? req.query.cursor.trim() : '';

    // Paginated load for infinite scroll inside a specific source feed
    if (sourceParam && cursorParam) {
      res.setHeader('Cache-Control', 'no-store');
      const page = await fetchFbGraphPage(sourceParam, cursorParam);
      if (!page) {
        res.json({ items: [], nextCursor: null, hasMore: false });
        return;
      }
      res.json({
        items: page.items,
        nextCursor: page.nextCursor,
        hasMore: Boolean(page.nextCursor),
      });
      return;
    }

    const forceRefresh = req.query.refresh === '1';
    const cacheFreshEnoughForCooldown =
      fbNewsCache && Date.now() - (fbNewsCache.expiresAt - 3 * 60 * 1000) < 5000;
    if (fbNewsCache && Date.now() < fbNewsCache.expiresAt && (!forceRefresh || cacheFreshEnoughForCooldown)) {
      res.setHeader('Cache-Control', 'private, max-age=60');
      res.json(fbNewsCache.data);
      return;
    }

    if (!inflightFbNewsRefresh) {
      inflightFbNewsRefresh = refreshAllFbSources().finally(() => {
        inflightFbNewsRefresh = null;
      });
    }

    const payload = await inflightFbNewsRefresh;
    if (payload.items.length === 0) {
      res.setHeader('Cache-Control', 'no-store');
    } else {
      res.setHeader('Cache-Control', 'private, max-age=60');
    }
    res.json(payload);
  });

  const MAX_PROXIED_IMAGE_BYTES = 5 * 1024 * 1024;
  app.get('/api/news-image', async (req, res) => {
    const rawUrl = typeof req.query.url === 'string' ? req.query.url.trim() : '';
    const parsed = isAllowedFbImageUrl(rawUrl);
    if (!parsed) {
      res.status(400).end();
      return;
    }

    try {
      let currentUrl = parsed.toString();
      let upstream: globalThis.Response | null = null;
      for (let hop = 0; hop < 3; hop++) {
        const resp = await fetch(currentUrl, {
          redirect: 'manual',
          signal: AbortSignal.timeout(8000),
          headers: {
            'User-Agent':
              'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
            Accept: 'image/avif,image/webp,image/apng,image/*,*/*;q=0.8',
            Referer: 'https://www.facebook.com/',
          },
        });
        if (resp.status >= 300 && resp.status < 400) {
          const loc = resp.headers.get('location');
          const nextParsed = loc ? isAllowedFbImageUrl(new URL(loc, currentUrl).toString()) : null;
          if (!nextParsed) {
            res.status(403).end();
            return;
          }
          currentUrl = nextParsed.toString();
          continue;
        }
        upstream = resp;
        break;
      }

      if (!upstream || !upstream.ok) {
        res.status(502).end();
        return;
      }
      const contentType = (upstream.headers.get('content-type') || '').toLowerCase();
      if (!contentType.startsWith('image/') || contentType.startsWith('image/svg+xml')) {
        res.status(415).end();
        return;
      }
      const contentLength = Number(upstream.headers.get('content-length') || 0);
      if (contentLength > MAX_PROXIED_IMAGE_BYTES) {
        res.status(413).end();
        return;
      }

      const buf = Buffer.from(await upstream.arrayBuffer());
      if (buf.byteLength > MAX_PROXIED_IMAGE_BYTES) {
        res.status(413).end();
        return;
      }

      res.setHeader('Content-Type', contentType);
      res.setHeader('Cache-Control', 'public, max-age=1800');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Content-Security-Policy', 'sandbox');
      res.setHeader('Content-Disposition', 'inline');
      res.send(buf);
    } catch {
      res.status(502).end();
    }
  });

  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found' });
  });

  const isProd = process.env.NODE_ENV === 'production';
  const distDir = path.resolve(__dirname, 'dist');

  if (!isProd || !fs.existsSync(distDir)) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        ws: false,
        allowedHosts: true,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const previewImagePath =
      '/assets/aistudio/__________675_20261224200041_ee4f4b83.png';
    const indexHtmlPath = path.join(distDir, 'index.html');
    const cachedIndexHtml = fs.existsSync(indexHtmlPath)
      ? fs.readFileSync(indexHtmlPath, 'utf8')
      : '';

    const escapeHtmlAttr = (value: string): string =>
      value
        .replace(/&/g, '&amp;')
        .replace(/"/g, '&quot;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');

    const resolvePublicOrigin = (req: Request): string => {
      const envUrl = process.env.APP_URL?.trim();
      if (envUrl && envUrl !== 'MY_APP_URL') {
        try {
          const parsed = new URL(envUrl);
          if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
            return parsed.origin;
          }
        } catch {
          // Fallback to request origin below
        }
      }
      const rawProto = String(req.headers['x-forwarded-proto'] || req.protocol || 'https')
        .split(',')[0]
        .trim();
      const proto = rawProto === 'http' ? 'http' : 'https';
      const host = String(req.headers['x-forwarded-host'] || req.get('host') || '')
        .split(',')[0]
        .trim();
      if (!host) return '';
      try {
        return new URL(`${proto}://${host}`).origin;
      } catch {
        return '';
      }
    };

    app.use(express.static(distDir, { index: false }));
    app.get('*', (req, res) => {
      if (!cachedIndexHtml) {
        res.sendFile(indexHtmlPath);
        return;
      }
      const origin = resolvePublicOrigin(req);
      if (!origin) {
        res.type('html').send(cachedIndexHtml);
        return;
      }
      const absoluteImageUrl = `${origin}${previewImagePath}`;
      const safeImageAttr = escapeHtmlAttr(absoluteImageUrl);
      const safeCanonicalUrl = escapeHtmlAttr(`${origin}${req.path || '/'}`);
      const html = cachedIndexHtml
        .replaceAll(previewImagePath, safeImageAttr)
        .replace(
          '</head>',
          `    <meta property="og:url" content="${safeCanonicalUrl}" />\n    <link rel="canonical" href="${safeCanonicalUrl}" />\n  </head>`
        );
      res.type('html').send(html);
    });
  }

  const resolveServerPort = (): number => {
    for (let i = 2; i < process.argv.length; i++) {
      const arg = process.argv[i];
      if (arg === '--port' && process.argv[i + 1]) {
        const parsed = Number(process.argv[i + 1]);
        if (Number.isInteger(parsed) && parsed > 0 && parsed < 65536) return parsed;
      } else if (arg.startsWith('--port=')) {
        const parsed = Number(arg.slice('--port='.length));
        if (Number.isInteger(parsed) && parsed > 0 && parsed < 65536) return parsed;
      }
    }
    const envPort = Number(process.env.PORT);
    const nginxPort = Number(process.env.NGINX_PORT);
    if (
      Number.isInteger(envPort) &&
      envPort > 0 &&
      (!Number.isInteger(nginxPort) || envPort !== nginxPort)
    ) {
      return envPort;
    }
    const defaultPort = Number(process.env.DEFAULT_APP_PORT);
    if (Number.isInteger(defaultPort) && defaultPort > 0) return defaultPort;
    return 3000;
  };

  const port = resolveServerPort();
  app.listen(port, '0.0.0.0', () => {
    console.log(`BenchamaID server running on http://localhost:${port}`);
  });
}

void startServer();
