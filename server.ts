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
      model: 'gemini-helium',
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

    const rawText = interaction.output_text?.trim() ?? '';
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
const SHARED_APP_THEMES = new Set(['sky', 'mint', 'lavender', 'peach', 'butter']);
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
]);
const SHARED_CARD_TEXTURES = new Set(['dots', 'smooth', 'grid', 'waves']);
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

  app.post('/api/scan-schedule', (req, res) => {
    void handleScanSchedule(req, res);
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

  // Live Facebook news integration (optional Graph API token, fallback to public page preview + photos)
  type FbNewsSourceKey = 'school' | 'council' | 'pr';
  interface FbNewsItemPayload {
    id: string;
    source: FbNewsSourceKey;
    title: string;
    summary: string;
    dateIso: string;
    url: string;
    imageUrl?: string;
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
    fetchedAt: string;
  }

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
      canonicalUrl: 'https://www.facebook.com/share/1G1csxTvcX/',
      pageIdEnv: 'FB_PAGE_ID_PR',
      tokenEnv: 'FB_PAGE_ACCESS_TOKEN_PR',
      fallbackName: 'ประชาสัมพันธ์โรงเรียนเบญจมราชูทิศ',
    },
  };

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

  const toProxiedImageUrl = (rawUrl?: string): string | undefined => {
    if (!rawUrl) return undefined;
    const cleaned = decodeHtmlEntities(rawUrl);
    if (!isAllowedFbImageUrl(cleaned)) return undefined;
    return `/api/news-image?url=${encodeURIComponent(cleaned)}`;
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
        graphUrl.searchParams.set('fields', 'id,message,created_time,full_picture,permalink_url');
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
            }>;
          };
          const rows = Array.isArray(data.data) ? data.data : [];
          if (rows.length > 0) {
            const items: FbNewsItemPayload[] = rows.map((row, idx) => {
              const msg = (row.message || '').trim();
              const firstLine = msg.split('\n').map((l) => l.trim()).find(Boolean) || `โพสต์ล่าสุดจาก ${cfg.fallbackName}`;
              return {
                id: `fb_${source}_${row.id || idx}`,
                source,
                title: firstLine.slice(0, 120),
                summary: msg || 'เปิดดูโพสต์ต้นฉบับบน Facebook',
                dateIso: row.created_time || nowIso,
                url: row.permalink_url && row.permalink_url.startsWith('https://') ? row.permalink_url : cfg.canonicalUrl,
                imageUrl: toProxiedImageUrl(row.full_picture),
                isPhotoOnly: !msg,
              };
            });
            return {
              meta: {
                source,
                pageName: cfg.fallbackName,
                description: `อัปเดตโพสต์ล่าสุดจาก Facebook`,
                canonicalUrl: cfg.canonicalUrl,
                shareUrl: cfg.shareUrl,
                mode: 'graph',
                fetchedAt: nowIso,
              },
              items,
            };
          }
        }
      } catch {
        // Fall through to public preview fetch
      }
    }

    // 2. Public share preview HTML (mobile WebBloks view exposes page metadata + latest gallery images)
    try {
      let html = '';
      for (let attempt = 0; attempt < 2; attempt++) {
        const resp = await fetch(cfg.shareUrl, {
          redirect: 'follow',
          signal: AbortSignal.timeout(9000),
          headers: {
            'User-Agent': 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15',
            'Accept-Language': 'th-TH,th;q=0.9,en;q=0.8',
          },
        });
        if (!resp.ok) {
          throw new Error(`HTTP ${resp.status}`);
        }
        html = await resp.text();
        if (/t39\.30808-6\//.test(html)) break;
      }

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

      const seenAssets = new Set<string>();
      const galleryMatches: string[] = [];
      for (const m of html.matchAll(/https:\/\/scontent[^"'\s]+t39\.30808-6\/[^"'\s]+/g)) {
        const cleaned = decodeHtmlEntities(m[0]);
        const assetKey = cleaned.match(/t39\.30808-6\/([^?]+)/)?.[1] || cleaned;
        if (seenAssets.has(assetKey)) continue;
        seenAssets.add(assetKey);
        galleryMatches.push(cleaned);
      }

      // First t39.30808-6 image is the page cover photo; following unique photos are the latest posted images
      const coverUrl = toProxiedImageUrl(galleryMatches[0]);
      const postPhotos = galleryMatches.slice(1, 10);

      const items: FbNewsItemPayload[] = postPhotos.map((imgUrl, idx) => ({
        id: `fb_${source}_photo_${idx}`,
        source,
        title:
          source === 'council'
            ? `ภาพอัปเดตล่าสุด #${idx + 1} จากสภานักเรียนฯ`
            : source === 'pr'
              ? `ข่าวประชาสัมพันธ์ล่าสุด #${idx + 1}`
              : `ภาพอัปเดตล่าสุด #${idx + 1} จากโรงเรียนเบญจมราชูทิศ`,
        summary:
          'Facebook จำกัดการอ่านข้อความโพสต์อัตโนมัติสำหรับผู้ที่ไม่ได้เข้าสู่ระบบ กดเปิดดูข้อความฉบับเต็มและรายละเอียดบนเพจ Facebook ได้ทันที',
        dateIso: nowIso,
        url: canonicalUrl,
        imageUrl: toProxiedImageUrl(imgUrl),
        isPhotoOnly: true,
      }));

      return {
        meta: {
          source,
          pageName,
          description,
          canonicalUrl,
          shareUrl: cfg.shareUrl,
          avatarUrl,
          coverUrl,
          mode: items.length > 0 || coverUrl ? 'public_preview' : 'unavailable',
          fetchedAt: nowIso,
        },
        items,
      };
    } catch {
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
    }
  };

  interface FbNewsCachePayload {
    sources: Record<FbNewsSourceKey, FbSourceMeta>;
    items: FbNewsItemPayload[];
    nextCursor?: Record<FbNewsSourceKey, string | null>;
    fetchedAt: string;
  }

  let fbNewsCache: { data: FbNewsCachePayload; expiresAt: number } | null = null;
  const FB_NEWS_TTL_MS = 10 * 60 * 1000;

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
      graphUrl.searchParams.set('fields', 'id,message,created_time,full_picture,permalink_url');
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
        }>;
        paging?: { cursors?: { after?: string }; next?: string };
      };
      const rows = Array.isArray(data.data) ? data.data : [];
      const nowIso = new Date().toISOString();
      const items: FbNewsItemPayload[] = rows.map((row, idx) => {
        const msg = (row.message || '').trim();
        const firstLine =
          msg.split('\n').map((l) => l.trim()).find(Boolean) ||
          `โพสต์ล่าสุดจาก ${cfg.fallbackName}`;
        return {
          id: `fb_${source}_${row.id || `${cursor || '0'}_${idx}`}`,
          source,
          title: firstLine.slice(0, 120),
          summary: msg || 'เปิดดูโพสต์ต้นฉบับบน Facebook',
          dateIso: row.created_time || nowIso,
          url:
            row.permalink_url && row.permalink_url.startsWith('https://')
              ? row.permalink_url
              : cfg.canonicalUrl,
          imageUrl: toProxiedImageUrl(row.full_picture),
          isPhotoOnly: !msg,
        };
      });
      const nextCursor = data.paging?.next ? (data.paging.cursors?.after ?? null) : null;
      return { items, nextCursor };
    } catch {
      return null;
    }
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
    if (!forceRefresh && fbNewsCache && Date.now() < fbNewsCache.expiresAt) {
      res.json(fbNewsCache.data);
      return;
    }

    const [
      schoolResult,
      councilResult,
      prResult,
      schoolPage,
      councilPage,
      prPage,
    ] = await Promise.all([
      fetchFbSourceLive('school'),
      fetchFbSourceLive('council'),
      fetchFbSourceLive('pr'),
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
      items: [...prResult.items, ...schoolResult.items, ...councilResult.items],
      nextCursor: {
        school: schoolPage?.nextCursor ?? null,
        council: councilPage?.nextCursor ?? null,
        pr: prPage?.nextCursor ?? null,
      },
      fetchedAt: new Date().toISOString(),
    };

    if (
      schoolResult.meta.mode !== 'unavailable' ||
      councilResult.meta.mode !== 'unavailable' ||
      prResult.meta.mode !== 'unavailable'
    ) {
      fbNewsCache = {
        data: payload,
        expiresAt: Date.now() + FB_NEWS_TTL_MS,
      };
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
            'User-Agent': 'Mozilla/5.0',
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
      const contentType = upstream.headers.get('content-type') || '';
      if (!contentType.toLowerCase().startsWith('image/')) {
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
      res.send(buf);
    } catch {
      res.status(502).end();
    }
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

  const port = Number(process.env.PORT || 3000);
  app.listen(port, '0.0.0.0', () => {
    console.log(`BenchamaID server running on http://localhost:${port}`);
  });
}

void startServer();
