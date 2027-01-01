import { DATA_EVENTS } from './benchamaEvents';
import {
  deleteKnowledgeFromCloud,
  getKnowledgeSeedFlagFromCloud,
  pushKnowledgeToCloud,
  setKnowledgeSeedFlagInCloud,
  updateKnowledgeLikesInCloud,
} from './benchamaCloudSync';

export type KnowledgeCategory = 'camp' | 'exam' | 'community';
export type KnowledgeSubType = 'camp' | 'exam';
export type OrgSector = 'public' | 'private' | 'other';

export interface KnowledgeItem {
  id: string;
  category: KnowledgeCategory;
  subType: KnowledgeSubType;
  title: string;
  description: string;
  authorHandle: string;
  authorAccountId: string;
  studyTrack?: string;
  link?: string;
  applyPeriod?: string;
  announceDate?: string;
  sector?: OrgSector;
  tags: string[];
  likedBy: string[];
  images?: string[];
  createdAt: string;
}

export const MAX_KNOWLEDGE_IMAGES = 5;

export async function compressKnowledgeImage(file: File): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('กรุณาเลือกไฟล์รูปภาพเท่านั้น');
  }
  if (file.type === 'image/svg+xml') {
    throw new Error('ไม่รองรับไฟล์รูปภาพ SVG');
  }
  const rawUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('ไม่สามารถอ่านไฟล์รูปภาพได้'));
    reader.onload = () => resolve(String(reader.result || ''));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onerror = () => reject(new Error('ไม่สามารถเปิดไฟล์รูปภาพได้'));
    el.onload = () => resolve(el);
    el.src = rawUrl;
  });

  const maxTargetChars = 140_000;
  let maxDim = 960;
  for (let pass = 0; pass < 3; pass++) {
    const scale = Math.min(1, maxDim / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
    const width = Math.max(1, Math.round((img.naturalWidth || 1) * scale));
    const height = Math.max(1, Math.round((img.naturalHeight || 1) * scale));
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('ไม่สามารถประมวลผลรูปภาพได้');
    ctx.drawImage(img, 0, 0, width, height);
    for (const quality of [0.78, 0.62, 0.48, 0.36]) {
      const out = canvas.toDataURL('image/jpeg', quality);
      if (out.length <= maxTargetChars) return out;
    }
    maxDim = Math.round(maxDim * 0.72);
  }
  throw new Error('ขนาดรูปภาพใหญ่เกินไป กรุณาเลือกรูปอื่น');
}

const KNOWLEDGE_KEY = 'benchamaid_knowledge_v1';
const DELETED_IDS_KEY = 'benchamaid_knowledge_deleted_v1';
const COLLECTIONS_KEY = 'benchamaid_collections_v1';

const pendingKnowledgeAdds = new Map<string, KnowledgeItem>();
const pendingKnowledgeDeletes = new Set<string>();
let cloudSyncInitialized = false;

const SEED_ITEMS: KnowledgeItem[] = [
  {
    id: 'kn_seed_camp_1',
    category: 'camp',
    subType: 'camp',
    title: 'ค่ายโอลิมปิกวิชาการ สอวน. รอบคัดเลือก',
    description: 'เปิดรับสมัครนักเรียน ม.1–ม.5 ที่สนใจคณิตศาสตร์ วิทยาศาสตร์ และคอมพิวเตอร์ พร้อมเกียรติบัตรเก็บพอร์ต',
    authorHandle: 'camp',
    authorAccountId: 'system_camp',
    studyTrack: 'วิทย์-คณิต',
    link: 'https://www.posn.or.th',
    applyPeriod: '1 - 20 ก.ค. 2569',
    announceDate: '10 ส.ค. 2569',
    sector: 'public',
    tags: ['สอวน', 'วิทย์-คณิต', 'รัฐ'],
    likedBy: [],
    createdAt: new Date(Date.now() - 2 * 86400000).toISOString(),
  },
  {
    id: 'kn_seed_camp_2',
    category: 'camp',
    subType: 'camp',
    title: 'Open House คณะวิศวกรรมศาสตร์ & IT Camp',
    description: 'เวิร์กชอปสายเทคโนโลยี ปัญญาประดิษฐ์ และหุ่นยนต์ เหมาะสำหรับผู้ที่เตรียมแฟ้มสะสมผลงาน TCAS รอบ 1',
    authorHandle: 'camp',
    authorAccountId: 'system_camp',
    studyTrack: 'ทุกสายการเรียน',
    link: 'https://www.benchama.ac.th',
    applyPeriod: 'วันนี้ - 30 ม.ค. 2570',
    announceDate: '5 ก.พ. 2570',
    sector: 'public',
    tags: ['วิศวะ', 'AI', 'Portfolio'],
    likedBy: [],
    createdAt: new Date(Date.now() - 4 * 86400000).toISOString(),
  },
  {
    id: 'kn_seed_exam_1',
    category: 'exam',
    subType: 'exam',
    title: 'รวมแนวข้อสอบ A-Level คณิตศาสตร์ 1 & 2',
    description: 'สรุปสูตรและคลังข้อสอบย้อนหลังพร้อมเฉลยละเอียด แยกตามบทสำหรับเตรียมสอบเข้ามหาวิทยาลัย',
    authorHandle: 'camp',
    authorAccountId: 'system_camp',
    studyTrack: 'วิทย์-คณิต / ศิลป์-คำนวณ',
    link: 'https://www.mytcas.com',
    sector: 'public',
    tags: ['A-Level', 'คณิตศาสตร์', 'TCAS'],
    likedBy: [],
    createdAt: new Date(Date.now() - 3 * 86400000).toISOString(),
  },
  {
    id: 'kn_seed_exam_2',
    category: 'exam',
    subType: 'exam',
    title: 'คลังข้อสอบ TGAT1-3 ภาษาอังกฤษและสมรรถนะ',
    description: 'แบบฝึกหัดพาร์ตการสื่อสาร การคิดอย่างมีเหตุผล และสมรรถนะการทำงานในอนาคต',
    authorHandle: 'camp',
    authorAccountId: 'system_camp',
    studyTrack: 'ทุกสายการเรียน',
    link: 'https://www.mytcas.com',
    sector: 'public',
    tags: ['TGAT', 'อังกฤษ', 'ม.6'],
    likedBy: [],
    createdAt: new Date(Date.now() - 6 * 86400000).toISOString(),
  },
];

function emit(ev: string): void {
  if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent(ev));
}

let cachedDeletedRaw: string | null = null;
let cachedDeletedSet: Set<string> = new Set();
let cachedKnowledgeRaw: string | null = null;
let cachedKnowledgeList: KnowledgeItem[] = [];
let cachedCollectionsRaw: string | null = null;
let cachedCollectionsMap: Record<string, CollectionEntry[]> = {};

if (typeof window !== 'undefined') {
  window.addEventListener('storage', (e) => {
    if (e.key === DELETED_IDS_KEY || e.key === null) {
      cachedDeletedRaw = null;
      cachedDeletedSet = new Set();
    }
    if (e.key === KNOWLEDGE_KEY || e.key === null) {
      cachedKnowledgeRaw = null;
      cachedKnowledgeList = [];
    }
    if (e.key === COLLECTIONS_KEY || e.key === null) {
      cachedCollectionsRaw = null;
      cachedCollectionsMap = {};
    }
  });
}

function readDeletedIds(): Set<string> {
  try {
    const raw = localStorage.getItem(DELETED_IDS_KEY);
    if (!raw) return cachedDeletedSet;
    if (raw === cachedDeletedRaw) return cachedDeletedSet;
    const parsed = JSON.parse(raw);
    const set = new Set<string>(
      Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : []
    );
    cachedDeletedRaw = raw;
    cachedDeletedSet = set;
    return set;
  } catch {
    return cachedDeletedSet;
  }
}

function writeDeletedIds(set: Set<string>): void {
  const arr = Array.from(set).slice(-300);
  const raw = JSON.stringify(arr);
  cachedDeletedRaw = raw;
  cachedDeletedSet = new Set(arr);
  try {
    localStorage.setItem(DELETED_IDS_KEY, raw);
  } catch {
    // Ignore storage errors
  }
}

export function listKnowledgeItems(): KnowledgeItem[] {
  try {
    const raw = localStorage.getItem(KNOWLEDGE_KEY);
    if (raw === null) {
      return cachedKnowledgeList.length > 0 ? cachedKnowledgeList : [];
    }
    if (raw === cachedKnowledgeRaw) {
      return cachedKnowledgeList;
    }
    const parsed = JSON.parse(raw);
    const list = Array.isArray(parsed) ? (parsed as KnowledgeItem[]) : [];
    cachedKnowledgeRaw = raw;
    cachedKnowledgeList = list;
    return list;
  } catch {
    return cachedKnowledgeList;
  }
}

function saveKnowledgeItems(items: KnowledgeItem[]): void {
  const raw = JSON.stringify(items);
  if (raw === cachedKnowledgeRaw) return;
  cachedKnowledgeRaw = raw;
  cachedKnowledgeList = items;
  try {
    localStorage.setItem(KNOWLEDGE_KEY, raw);
  } catch {
    // Ignore storage errors
  }
  emit(DATA_EVENTS.knowledge);
}

export function replaceKnowledgeFromCloud(cloudItems: KnowledgeItem[]): void {
  const deletedIds = readDeletedIds();
  const byId = new Map<string, KnowledgeItem>();
  for (const item of cloudItems) {
    if (!item || typeof item.id !== 'string') continue;
    if (pendingKnowledgeDeletes.has(item.id) || deletedIds.has(item.id)) continue;
    byId.set(item.id, item);
  }
  for (const [id, item] of pendingKnowledgeAdds.entries()) {
    if (cloudItems.some((c) => c.id === id)) {
      pendingKnowledgeAdds.delete(id);
    } else if (!pendingKnowledgeDeletes.has(id) && !deletedIds.has(id)) {
      byId.set(id, item);
    }
  }
  const merged = Array.from(byId.values()).sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  );
  saveKnowledgeItems(merged);
}

export function initKnowledgeCloudSync(): void {
  if (cloudSyncInitialized) return;
  cloudSyncInitialized = true;

  void (async () => {
    const alreadySeeded = await getKnowledgeSeedFlagFromCloud();
    if (alreadySeeded) return;

    const deletedIds = readDeletedIds();
    const localItems = listKnowledgeItems().filter((i) => i?.id && !deletedIds.has(i.id));
    const toSeed = localItems.length > 0 ? localItems : SEED_ITEMS;
    for (const item of toSeed) {
      if (deletedIds.has(item.id)) continue;
      pendingKnowledgeAdds.set(item.id, item);
      await pushKnowledgeToCloud(item);
      pendingKnowledgeAdds.delete(item.id);
    }
    await setKnowledgeSeedFlagInCloud();
  })();
}

export function addKnowledgeItem(
  item: Omit<KnowledgeItem, 'id' | 'likedBy' | 'createdAt'>
): KnowledgeItem {
  const next: KnowledgeItem = {
    ...item,
    id: `kn_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    likedBy: [],
    createdAt: new Date().toISOString(),
  };
  pendingKnowledgeDeletes.delete(next.id);
  pendingKnowledgeAdds.set(next.id, next);
  const all = listKnowledgeItems();
  saveKnowledgeItems([next, ...all]);
  void pushKnowledgeToCloud(next).then((ok) => {
    if (ok) pendingKnowledgeAdds.delete(next.id);
  });
  return next;
}

export function deleteKnowledgeItem(id: string): void {
  pendingKnowledgeAdds.delete(id);
  pendingKnowledgeDeletes.add(id);
  const deletedIds = readDeletedIds();
  deletedIds.add(id);
  writeDeletedIds(deletedIds);
  saveKnowledgeItems(listKnowledgeItems().filter((i) => i.id !== id));
  void deleteKnowledgeFromCloud(id).finally(() => {
    pendingKnowledgeDeletes.delete(id);
  });
}

export function toggleKnowledgeLike(id: string, accountId: string): boolean {
  const all = listKnowledgeItems();
  let liked = false;
  let nextLikedBy: string[] = [];
  const next = all.map((item) => {
    if (item.id !== id) return item;
    const has = item.likedBy.includes(accountId);
    liked = !has;
    nextLikedBy = has
      ? item.likedBy.filter((x) => x !== accountId)
      : [...item.likedBy, accountId];
    return {
      ...item,
      likedBy: nextLikedBy,
    };
  });
  saveKnowledgeItems(next);
  void updateKnowledgeLikesInCloud(id, nextLikedBy);
  return liked;
}

export interface CollectionEntry {
  kind: 'knowledge' | 'post' | 'task';
  refId: string;
  savedAt: string;
}

function readCollectionsMap(): Record<string, CollectionEntry[]> {
  try {
    const raw = localStorage.getItem(COLLECTIONS_KEY);
    if (!raw) return cachedCollectionsMap;
    if (raw === cachedCollectionsRaw) return cachedCollectionsMap;
    const parsed = JSON.parse(raw);
    const map =
      parsed && typeof parsed === 'object'
        ? (parsed as Record<string, CollectionEntry[]>)
        : {};
    cachedCollectionsRaw = raw;
    cachedCollectionsMap = map;
    return map;
  } catch {
    return cachedCollectionsMap;
  }
}

export function listUserCollections(accountId: string): CollectionEntry[] {
  const map = readCollectionsMap();
  return Array.isArray(map[accountId]) ? map[accountId] : [];
}

export function isInCollection(
  accountId: string,
  kind: CollectionEntry['kind'],
  refId: string
): boolean {
  return listUserCollections(accountId).some(
    (e) => e.kind === kind && e.refId === refId
  );
}

export function toggleCollection(
  accountId: string,
  kind: CollectionEntry['kind'],
  refId: string
): boolean {
  const prevMap = readCollectionsMap();
  const current = Array.isArray(prevMap[accountId]) ? prevMap[accountId] : [];
  const exists = current.some((e) => e.kind === kind && e.refId === refId);
  const nextMap: Record<string, CollectionEntry[]> = {
    ...prevMap,
    [accountId]: exists
      ? current.filter((e) => !(e.kind === kind && e.refId === refId))
      : [{ kind, refId, savedAt: new Date().toISOString() }, ...current],
  };
  const raw = JSON.stringify(nextMap);
  cachedCollectionsRaw = raw;
  cachedCollectionsMap = nextMap;
  try {
    localStorage.setItem(COLLECTIONS_KEY, raw);
  } catch {
    // Ignore storage errors
  }
  emit(DATA_EVENTS.collections);
  return !exists;
}
