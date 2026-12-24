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
      description: 'Class/room header if shown, e.g. 4/12 from "ตารางเรียน ชั้น ม. 4/12". Empty string if not shown.',
    },
    subjects: {
      type: 'array',
      items: { type: 'string' },
      description: 'Unique list of subject codes/names found in the timetable.',
    },
    entries: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          dayOfWeek: {
            type: 'integer',
            description: '0=Sunday, 1=Monday, 2=Tuesday, 3=Wednesday, 4=Thursday, 5=Friday, 6=Saturday',
          },
          period: {
            type: 'integer',
            description: 'Period number (คาบที่), e.g. 1..10 if shown.',
          },
          startTime: {
            type: 'string',
            description: '24-hour start time in HH:MM format, e.g. 08:30',
          },
          endTime: {
            type: 'string',
            description: '24-hour end time in HH:MM format, e.g. 09:20',
          },
          subject: {
            type: 'string',
            description: 'Subject code or name without leading/trailing decorative dashes (e.g. ง30218 instead of --ง30218).',
          },
          room: {
            type: 'string',
            description: 'Room or location shown on line 2 of the cell (e.g. 1224, สนามบาสฯ, นาฏศิลป์), otherwise empty string.',
          },
          teacher: {
            type: 'string',
            description: 'Teacher name shown on line 3 of the cell if present, otherwise empty string.',
          },
        },
        required: ['dayOfWeek', 'startTime', 'endTime', 'subject'],
      },
    },
  },
  required: ['subjects', 'entries'],
};

const EXAM_SCHEDULE_SCHEMA = {
  type: 'object',
  properties: {
    subjects: {
      type: 'array',
      items: { type: 'string' },
      description: 'Unique list of exam subject codes/names found in the schedule.',
    },
    entries: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          date: {
            type: 'string',
            description: 'Gregorian exam date in YYYY-MM-DD format (convert Thai Buddhist year BE by subtracting 543, e.g. 23 ธันวาคม พ.ศ. 2569 -> 2026-12-23).',
          },
          startTime: {
            type: 'string',
            description: '24-hour start time in HH:MM format, e.g. 08:30',
          },
          endTime: {
            type: 'string',
            description: '24-hour end time in HH:MM format, e.g. 09:30',
          },
          durationMinutes: {
            type: 'integer',
            description: 'Duration in minutes if shown (e.g. 60, 30).',
          },
          subject: {
            type: 'string',
            description: 'Exam subject code/name only (e.g. ว30241, ค30202) without parenthetical room notes.',
          },
          room: {
            type: 'string',
            description: 'Exam room number if explicitly listed as a room number, otherwise empty string.',
          },
          classGroups: {
            type: 'array',
            items: { type: 'string' },
            description: 'Grade/room groups this exam applies to, normalized cleanly like "2/1-2/10", "4/8-4/15", "4/7", "4/16", or "4/3,4,6". Use ["all"] if the exam applies to all classes.',
          },
          excludeClasses: {
            type: 'array',
            items: { type: 'string' },
            description: 'Rooms explicitly excluded in parentheses, e.g. from "(เว้น2/5)" emit ["2/5"]. Empty array if none.',
          },
          note: {
            type: 'string',
            description: 'Short parenthetical note if present in the cell (e.g. "4/3,4,6" or "เว้น2/5"), otherwise empty string.',
          },
        },
        required: ['date', 'startTime', 'endTime', 'subject'],
      },
    },
  },
  required: ['subjects', 'entries'],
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
  const mimeType = typeof body?.mimeType === 'string' ? body.mimeType.trim() : '';
  const dataBase64 =
    typeof body?.dataBase64 === 'string' ? body.dataBase64.trim() : '';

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
  if (!dataBase64 || dataBase64.length > 14_000_000) {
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
      ? `อ่านตารางเรียนโรงเรียนไทย (เช่น โรงเรียนเบญจมราชูทิศ) จากไฟล์นี้อย่างละเอียด
- อ่านหัวตารางว่าคือชั้นไหน เช่น "ตารางเรียน ชั้น ม. 4/12" ให้ใส่ classLabel เป็น "4/12"
- แถวบนสุดคือ "คาบที่" (1, 2, 3...) และ "เวลา" (เช่น 08.30-9.20 แปลงเป็น 08:30 และ 09:20)
- แถววัน: จันทร์=1, อังคาร=2, พุธ=3, พฤหัสบดี=4, ศุกร์=5, เสาร์=6, อาทิตย์=0
- ภายในแต่ละช่องจะมีรหัส/ชื่อวิชา (ตัดขีดประดับหน้าหลัง เช่น "--ง30218" -> "ง30218", "ง30277--" -> "ง30277" และรวมชื่อกิจกรรมหลายบรรทัด เช่น "กิจกรรม รักษาดินแดน"), ห้องเรียน/สถานที่, และชื่อครูผู้สอน
- ข้ามช่องว่างหรือคาบพักกลางวัน ห้ามแต่งข้อมูลที่ไม่มีอยู่ในตาราง`
      : `อ่านตารางสอบโรงเรียนไทย (เช่น ประกาศกำหนดการสอบโรงเรียนเบญจมราชูทิศ) จากไฟล์นี้อย่างละเอียด
- อ่านทุกวันสอบแล้วแปลงวันที่จาก พ.ศ. เป็น ค.ศ. รูปแบบ YYYY-MM-DD (ลบ 543 เช่น 23 ธันวาคม พ.ศ. 2569 -> 2026-12-23, ปัจจุบันปี พ.ศ. ${currentThaiYear} = ค.ศ. ${currentYear})
- อ่านทุกช่วงเวลาสอบ (เช่น 08.30 - 09.30 น. -> startTime="08:30", endTime="09:30") และเวลารวมเป็นนาที (durationMinutes)
- ตารางอาจมีหลายคอลัมน์แบ่งตามกลุ่มระดับชั้น/ห้อง เช่น "2/1 - 2/10", "3/1 - 3/10", "4/1 - 4/6", "4/7, 4/16", "4/8 - 4/15" ให้แยกทุกรายการสอบของทุกคอลัมน์ออกมาให้ครบ และระบุ classGroups ให้ตรงกับหัวคอลัมน์ (เช่น ["4/8-4/15"], ["4/7","4/16"])
- หากในช่องเดียวมีหลายวิชาแยกตามห้อง เช่น "ค30202 (4/3,4,6)" และ "ค30222 (4/1,2,5)" ให้แยกเป็นคนละรายการ และใส่ classGroups ตามห้องที่ระบุในวงเล็บ (เช่น ["4/3","4/4","4/6"]) พร้อมเก็บ note="4/3,4,6"
- หากมีคำว่า "(เว้น2/5)" หรือ "(เว้น 3/5)" ให้ใส่ excludeClasses=["2/5"] และ note="เว้น2/5"
- ข้ามช่องที่มีเครื่องหมาย "-" (ไม่มีสอบ) ห้ามแต่งข้อมูลที่ไม่มีอยู่ในตาราง`;

  try {
    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      store: false,
      system_instruction:
        'You are an expert Thai school timetable and multi-grade exam schedule OCR extractor (especially Benchamarachuthit School format). Extract every non-empty cell faithfully with exact Thai subject codes (e.g. ว30241, ค30202, อ31102, ส31104), times, dates converted from Buddhist Era (BE - 543 = CE), and room/grade groups. Return strictly valid JSON matching the schema.',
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
  app.use(express.json({ limit: '12mb' }));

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

  const isProd = process.env.NODE_ENV === 'production';
  const distDir = path.resolve(__dirname, 'dist');

  if (!isProd || !fs.existsSync(distDir)) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR !== 'true',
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
