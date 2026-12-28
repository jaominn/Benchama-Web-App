import {
  deleteAnnouncementFromCloud,
  pushAnnouncementToCloud,
} from './benchamaCloudSync';
import { DATA_EVENTS } from './benchamaEvents';

export type OfficialAnnouncementHandle =
  | 'benchamarachuthit'
  | 'studentcouncil'
  | 'publicrelations';

export interface AnnouncementItem {
  id: string;
  title: string;
  body: string;
  authorHandle: OfficialAnnouncementHandle;
  authorDisplayName: string;
  authorAccountId: string;
  createdAt: string;
  updatedAt: string;
}

const STORAGE_KEY = 'benchamaid_announcements_v1';
const VALID_ID_RE = /^[a-zA-Z0-9_-]{3,128}$/;
const OFFICIAL_HANDLES = new Set<string>([
  'benchamarachuthit',
  'studentcouncil',
  'publicrelations',
]);

let cachedRaw: string | null = null;
let cachedList: AnnouncementItem[] = [];
const pendingAdds = new Map<string, AnnouncementItem>();
const pendingDeletes = new Set<string>();

export function normalizeAnnouncementHandle(handle?: string): string {
  return (handle ?? '').trim().toLowerCase().replace(/^@+/, '');
}

export function isAnnouncementAdmin(handle?: string): boolean {
  return OFFICIAL_HANDLES.has(normalizeAnnouncementHandle(handle));
}

function normalizeItem(raw: unknown): AnnouncementItem | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const id = typeof obj.id === 'string' ? obj.id.trim() : '';
  const title = typeof obj.title === 'string' ? obj.title.trim().slice(0, 140) : '';
  const body = typeof obj.body === 'string' ? obj.body.slice(0, 1000) : '';
  const authorHandleRaw = normalizeAnnouncementHandle(
    typeof obj.authorHandle === 'string' ? obj.authorHandle : ''
  );
  const authorAccountId =
    typeof obj.authorAccountId === 'string' ? obj.authorAccountId.trim() : '';
  const authorDisplayName =
    typeof obj.authorDisplayName === 'string' && obj.authorDisplayName.trim()
      ? obj.authorDisplayName.trim().slice(0, 60)
      : `@${authorHandleRaw}`;

  if (
    !VALID_ID_RE.test(id) ||
    !title ||
    !VALID_ID_RE.test(authorAccountId) ||
    !OFFICIAL_HANDLES.has(authorHandleRaw)
  ) {
    return null;
  }

  const nowIso = new Date().toISOString();
  const createdAt =
    typeof obj.createdAt === 'string' && obj.createdAt.length >= 10
      ? obj.createdAt
      : nowIso;
  const updatedAt =
    typeof obj.updatedAt === 'string' && obj.updatedAt.length >= 10
      ? obj.updatedAt
      : createdAt;

  return {
    id,
    title,
    body,
    authorHandle: authorHandleRaw as OfficialAnnouncementHandle,
    authorDisplayName,
    authorAccountId,
    createdAt,
    updatedAt,
  };
}

function sortAnnouncements(list: AnnouncementItem[]): AnnouncementItem[] {
  return [...list].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

function readStorage(): AnnouncementItem[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw === cachedRaw) return cachedList;
    cachedRaw = raw;
    if (!raw) {
      cachedList = [];
      return cachedList;
    }
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) {
      cachedList = [];
      return cachedList;
    }
    const items = parsed
      .map(normalizeItem)
      .filter((x): x is AnnouncementItem => x !== null && !pendingDeletes.has(x.id));
    cachedList = sortAnnouncements(items);
    return cachedList;
  } catch {
    return [];
  }
}

function writeStorage(list: AnnouncementItem[]): void {
  const sorted = sortAnnouncements(list);
  try {
    const raw = JSON.stringify(sorted);
    localStorage.setItem(STORAGE_KEY, raw);
    cachedRaw = raw;
    cachedList = sorted;
  } catch {
    cachedList = sorted;
  }
  window.dispatchEvent(new CustomEvent(DATA_EVENTS.announcements));
}

export function listAnnouncements(): AnnouncementItem[] {
  return readStorage();
}

export function replaceAnnouncementsFromCloud(cloudItems: AnnouncementItem[]): void {
  const map = new Map<string, AnnouncementItem>();
  for (const raw of cloudItems) {
    const item = normalizeItem(raw);
    if (!item || pendingDeletes.has(item.id)) continue;
    map.set(item.id, item);
    if (pendingAdds.has(item.id)) {
      pendingAdds.delete(item.id);
    }
  }
  for (const [id, pending] of pendingAdds.entries()) {
    if (!pendingDeletes.has(id) && !map.has(id)) {
      map.set(id, pending);
    }
  }
  writeStorage(Array.from(map.values()));
}

export function createAnnouncement(params: {
  title: string;
  body: string;
  authorAccountId: string;
  authorHandle: string;
  authorDisplayName: string;
}):
  | { ok: true; item: AnnouncementItem }
  | { ok: false; error: string } {
  const normalizedHandle = normalizeAnnouncementHandle(params.authorHandle);
  if (!OFFICIAL_HANDLES.has(normalizedHandle)) {
    return {
      ok: false,
      error: 'เฉพาะบัญชีทางการที่กำหนดเท่านั้นที่สามารถเพิ่มประกาศได้',
    };
  }
  const title = params.title.trim().slice(0, 140);
  const body = params.body.trim().slice(0, 1000);
  if (!title) {
    return { ok: false, error: 'กรุณากรอกหัวข้อประกาศ' };
  }
  const nowIso = new Date().toISOString();
  const id = `ann_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const item: AnnouncementItem = {
    id,
    title,
    body,
    authorHandle: normalizedHandle as OfficialAnnouncementHandle,
    authorDisplayName:
      params.authorDisplayName.trim().slice(0, 60) || `@${normalizedHandle}`,
    authorAccountId: params.authorAccountId,
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  pendingAdds.set(item.id, item);
  pendingDeletes.delete(item.id);
  const next = [item, ...readStorage().filter((x) => x.id !== item.id)];
  writeStorage(next);

  void pushAnnouncementToCloud(item).then((ok) => {
    if (!ok) {
      pendingAdds.delete(item.id);
    }
  });

  return { ok: true, item };
}

export function updateAnnouncement(params: {
  id: string;
  title: string;
  body: string;
  editorHandle: string;
  editorDisplayName: string;
}):
  | { ok: true; item: AnnouncementItem }
  | { ok: false; error: string } {
  if (!isAnnouncementAdmin(params.editorHandle)) {
    return { ok: false, error: 'ไม่มีสิทธิ์แก้ไขประกาศนี้' };
  }
  const title = params.title.trim().slice(0, 140);
  const body = params.body.trim().slice(0, 1000);
  if (!title) {
    return { ok: false, error: 'กรุณากรอกหัวข้อประกาศ' };
  }
  const current = readStorage();
  const target = current.find((x) => x.id === params.id);
  if (!target) {
    return { ok: false, error: 'ไม่พบประกาศที่ต้องการแก้ไข' };
  }
  const updated: AnnouncementItem = {
    ...target,
    title,
    body,
    authorDisplayName:
      normalizeAnnouncementHandle(params.editorHandle) === target.authorHandle
        ? params.editorDisplayName.trim().slice(0, 60) || target.authorDisplayName
        : target.authorDisplayName,
    updatedAt: new Date().toISOString(),
  };

  const next = current.map((x) => (x.id === updated.id ? updated : x));
  writeStorage(next);
  void pushAnnouncementToCloud(updated);
  return { ok: true, item: updated };
}

export function deleteAnnouncement(id: string, actorHandle: string): boolean {
  if (!isAnnouncementAdmin(actorHandle)) return false;
  pendingAdds.delete(id);
  pendingDeletes.add(id);
  const next = readStorage().filter((x) => x.id !== id);
  writeStorage(next);
  void deleteAnnouncementFromCloud(id).finally(() => {
    window.setTimeout(() => {
      pendingDeletes.delete(id);
    }, 3000);
  });
  return true;
}
