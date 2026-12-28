import { toggleHeartInList, type EmojiReaction } from './benchamaReactions';
import { DATA_EVENTS } from './benchamaEvents';
import {
  deleteAttendanceFromCloud,
  deleteTaskFromCloud,
  pushAttendanceToCloud,
  pushTaskToCloud,
  updateTaskCommentsInCloud,
  updateTaskCompletionsInCloud,
  updateTaskDetailsInCloud,
  updateTaskReactionsInCloud,
  updateTaskShareCountInCloud,
} from './benchamaCloudSync';
import type {
  PostAttachedCard,
  PostComment,
  PostCommentReplyRef,
  PostFileAttachment,
} from './benchamaDiscussion';
import {
  findAccountById,
  hasAnyBadge,
  hasGoldPrivileges,
  isModeratorAccount,
  type BenchamaAccount,
} from './benchamaAuth';

export type AttendanceStatus = 'present' | 'absent' | 'late' | 'holiday' | 'other';

export interface AttendanceRecord {
  id: string;
  accountId: string;
  dateKey: string; // YYYY-MM-DD (local)
  status: AttendanceStatus;
  reason: string;
  updatedAt: string;
}

export interface TaskCompletion {
  accountId: string;
  completedAt: string;
}

export interface TaskItem {
  id: string;
  title: string;
  subject: string;
  description: string;
  assignedDate: string; // YYYY-MM-DD (วันสั่งงาน)
  dueDate: string; // YYYY-MM-DD or '' (กำหนดส่งงาน)
  imageDataUrl?: string | null;
  createdByAccountId: string;
  createdAt: string;
  editedAt?: string;
  completions: TaskCompletion[];
  reactions?: EmojiReaction[];
  comments?: PostComment[];
  shareCount?: number;
  roomSyncCode?: string;
  isPublic?: boolean;
  verifiedOnly?: boolean;
}

export const ATTENDANCE_META: Record<
  AttendanceStatus,
  {
    label: string;
    labelEn: string;
    buttonLabel: string;
    buttonLabelEn: string;
    requiresReason: boolean;
    variant: 'green' | 'blue';
  }
> = {
  present: {
    label: 'มาเรียน',
    labelEn: 'Present',
    buttonLabel: 'มา',
    buttonLabelEn: 'Present',
    requiresReason: false,
    variant: 'green',
  },
  absent: {
    label: 'ขาด/ลา',
    labelEn: 'Absent',
    buttonLabel: 'ขาด/ลา',
    buttonLabelEn: 'Absent',
    requiresReason: true,
    variant: 'blue',
  },
  late: {
    label: 'มาสาย/บ่าย',
    labelEn: 'Late',
    buttonLabel: 'มาสาย/บ่าย',
    buttonLabelEn: 'Late',
    requiresReason: true,
    variant: 'blue',
  },
  holiday: {
    label: 'รร. หยุด',
    labelEn: 'Holiday',
    buttonLabel: 'รร. หยุด',
    buttonLabelEn: 'Holiday',
    requiresReason: false,
    variant: 'blue',
  },
  other: {
    label: 'อื่นๆ',
    labelEn: 'Other',
    buttonLabel: 'อื่นๆ',
    buttonLabelEn: 'Other',
    requiresReason: true,
    variant: 'blue',
  },
};

export const ATTENDANCE_ORDER: AttendanceStatus[] = [
  'present',
  'absent',
  'late',
  'holiday',
  'other',
];

const ATTENDANCE_STORAGE_KEY = 'benchamaid_attendance_v1';
const TASKS_STORAGE_KEY = 'benchamaid_tasks_v1';

export const MAX_EDIT_DAYS = 3;
const MAX_EDIT_MS = MAX_EDIT_DAYS * 24 * 60 * 60 * 1000;

export function getTodayDateKey(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getMinEditableDateKey(): string {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - MAX_EDIT_DAYS);
  return getTodayDateKey(d);
}

export function isDateKeyEditable(dateKey: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) return false;
  const minKey = getMinEditableDateKey();
  const maxKey = getTodayDateKey();
  return dateKey >= minKey && dateKey <= maxKey;
}

export function isIsoEditable(iso: string): boolean {
  const ms = new Date(iso).getTime();
  if (Number.isNaN(ms)) return false;
  return Date.now() - ms <= MAX_EDIT_MS;
}

export function formatThaiDate(date = new Date()): string {
  return new Intl.DateTimeFormat('th-TH', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(date);
}

export function formatThaiTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return new Intl.DateTimeFormat('th-TH', {
    hour: '2-digit',
    minute: '2-digit',
  }).format(d);
}

export function formatThaiDateTimeShort(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return new Intl.DateTimeFormat('th-TH', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  }).format(d);
}

export function parseDateKeyLocal(dateKey: string): Date | null {
  const parts = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateKey);
  if (!parts) return null;
  const year = Number(parts[1]);
  const month = Number(parts[2]) - 1;
  const day = Number(parts[3]);
  const d = new Date(year, month, day);
  if (Number.isNaN(d.getTime())) return null;
  return d;
}

export function formatThaiDateFromKey(
  dateKey: string,
  style: 'short' | 'full' = 'short'
): string {
  const d = parseDateKeyLocal(dateKey);
  if (!d) return '';
  return new Intl.DateTimeFormat('th-TH', {
    weekday: style === 'full' ? 'long' : undefined,
    day: 'numeric',
    month: style === 'full' ? 'long' : 'short',
    year: 'numeric',
  }).format(d);
}

let cachedAttendanceRaw: string | null = null;
let cachedAttendanceList: AttendanceRecord[] = [];

function readAttendance(): AttendanceRecord[] {
  try {
    const raw = localStorage.getItem(ATTENDANCE_STORAGE_KEY);
    if (!raw) {
      if (cachedAttendanceList.length > 0) {
        return cachedAttendanceList;
      }
      return [];
    }
    if (raw === cachedAttendanceRaw) {
      return cachedAttendanceList;
    }
    const parsed = JSON.parse(raw);
    const list = Array.isArray(parsed) ? (parsed as AttendanceRecord[]) : [];
    cachedAttendanceRaw = raw;
    cachedAttendanceList = list;
    return list;
  } catch {
    return cachedAttendanceList;
  }
}

function writeAttendance(records: AttendanceRecord[]): void {
  const raw = JSON.stringify(records);
  localStorage.setItem(ATTENDANCE_STORAGE_KEY, raw);
  cachedAttendanceRaw = raw;
  cachedAttendanceList = records;
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(DATA_EVENTS.attendance));
  }
}

export function replaceAttendanceFromCloud(records: AttendanceRecord[]): void {
  const raw = JSON.stringify(records);
  if (raw === cachedAttendanceRaw) return;
  try {
    localStorage.setItem(ATTENDANCE_STORAGE_KEY, raw);
  } catch {
    // Keep in-memory cache if localStorage is full
  }
  cachedAttendanceRaw = raw;
  cachedAttendanceList = records;
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(DATA_EVENTS.attendance));
  }
}

export function listAllAttendanceLocal(): AttendanceRecord[] {
  return readAttendance();
}

export function getTodayAttendance(accountId: string): AttendanceRecord | null {
  const dateKey = getTodayDateKey();
  const records = readAttendance();
  return (
    records.find((r) => r.accountId === accountId && r.dateKey === dateKey) ?? null
  );
}

export function saveTodayAttendance(params: {
  accountId: string;
  status: AttendanceStatus;
  reason?: string;
}): { ok: true; record: AttendanceRecord } | { ok: false; error: string } {
  const meta = ATTENDANCE_META[params.status];
  const trimmedReason = (params.reason ?? '').trim();

  if (meta.requiresReason && !trimmedReason) {
    return {
      ok: false,
      error: `กรุณากรอกเหตุผลสำหรับ "${meta.buttonLabel}"`,
    };
  }

  const dateKey = getTodayDateKey();
  const now = new Date().toISOString();
  const records = readAttendance();
  const idx = records.findIndex(
    (r) => r.accountId === params.accountId && r.dateKey === dateKey
  );

  const nextRecord: AttendanceRecord = {
    id:
      idx >= 0
        ? records[idx].id
        : `att_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    accountId: params.accountId,
    dateKey,
    status: params.status,
    reason: meta.requiresReason ? trimmedReason.slice(0, 200) : '',
    updatedAt: now,
  };

  if (idx >= 0) {
    records[idx] = nextRecord;
  } else {
    records.push(nextRecord);
  }

  writeAttendance(records);
  void pushAttendanceToCloud(nextRecord);
  return { ok: true, record: nextRecord };
}

export function listAttendanceForAccount(accountId: string): AttendanceRecord[] {
  return readAttendance()
    .filter((r) => r.accountId === accountId)
    .sort((a, b) => b.dateKey.localeCompare(a.dateKey));
}

export function upsertAttendanceForDate(params: {
  accountId: string;
  dateKey: string;
  status: AttendanceStatus;
  reason?: string;
}): { ok: true; record: AttendanceRecord } | { ok: false; error: string } {
  const cleanDate = params.dateKey.trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(cleanDate)) {
    return { ok: false, error: 'กรุณาเลือกวันที่ให้ถูกต้อง' };
  }
  if (!isDateKeyEditable(cleanDate)) {
    return {
      ok: false,
      error: `แก้ไขข้อมูลย้อนหลังได้สูงสุด ${MAX_EDIT_DAYS} วันเท่านั้น`,
    };
  }

  const meta = ATTENDANCE_META[params.status];
  const trimmedReason = (params.reason ?? '').trim();
  if (meta.requiresReason && !trimmedReason) {
    return {
      ok: false,
      error: `กรุณากรอกเหตุผลสำหรับ "${meta.buttonLabel}"`,
    };
  }

  const now = new Date().toISOString();
  const records = readAttendance();
  const idx = records.findIndex(
    (r) => r.accountId === params.accountId && r.dateKey === cleanDate
  );

  const nextRecord: AttendanceRecord = {
    id:
      idx >= 0
        ? records[idx].id
        : `att_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    accountId: params.accountId,
    dateKey: cleanDate,
    status: params.status,
    reason: meta.requiresReason ? trimmedReason.slice(0, 200) : '',
    updatedAt: now,
  };

  if (idx >= 0) {
    records[idx] = nextRecord;
  } else {
    records.push(nextRecord);
  }

  writeAttendance(records);
  void pushAttendanceToCloud(nextRecord);
  return { ok: true, record: nextRecord };
}

export function deleteAttendanceRecord(
  accountId: string,
  dateKey: string
): { ok: boolean; error?: string } {
  if (!isDateKeyEditable(dateKey)) {
    return {
      ok: false,
      error: `ลบข้อมูลย้อนหลังได้สูงสุด ${MAX_EDIT_DAYS} วันเท่านั้น`,
    };
  }
  const existing = readAttendance();
  const removedIds = existing
    .filter((r) => r.accountId === accountId && r.dateKey === dateKey)
    .map((r) => r.id);
  const records = existing.filter(
    (r) => !(r.accountId === accountId && r.dateKey === dateKey)
  );
  writeAttendance(records);
  for (const id of removedIds) {
    void deleteAttendanceFromCloud(id);
  }
  return { ok: true };
}

let cachedTasksRaw: string | null = null;
let cachedTasksList: TaskItem[] = [];

function readTasks(): TaskItem[] {
  try {
    const raw = localStorage.getItem(TASKS_STORAGE_KEY);
    if (!raw) {
      if (cachedTasksList.length > 0) {
        return cachedTasksList;
      }
      return [];
    }
    if (raw === cachedTasksRaw) {
      return cachedTasksList;
    }
    const parsed = JSON.parse(raw);
    const list = Array.isArray(parsed) ? (parsed as TaskItem[]) : [];
    cachedTasksRaw = raw;
    cachedTasksList = list;
    return list;
  } catch {
    return cachedTasksList;
  }
}

function writeTasks(tasks: TaskItem[]): void {
  const raw = JSON.stringify(tasks);
  localStorage.setItem(TASKS_STORAGE_KEY, raw);
  cachedTasksRaw = raw;
  cachedTasksList = tasks;
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(DATA_EVENTS.tasks));
  }
}

const pendingTaskAdds = new Map<string, TaskItem>();
const pendingTaskDeletes = new Set<string>();

export function replaceTasksFromCloud(tasks: TaskItem[]): void {
  const byId = new Map<string, TaskItem>();
  for (const t of tasks) {
    if (!t || typeof t.id !== 'string') continue;
    if (pendingTaskDeletes.has(t.id)) continue;
    byId.set(t.id, t);
  }
  for (const [id, task] of pendingTaskAdds.entries()) {
    if (tasks.some((c) => c.id === id)) {
      pendingTaskAdds.delete(id);
    } else if (!pendingTaskDeletes.has(id)) {
      byId.set(id, task);
    }
  }
  const merged = Array.from(byId.values()).sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  );
  const raw = JSON.stringify(merged);
  if (raw === cachedTasksRaw) return;
  try {
    localStorage.setItem(TASKS_STORAGE_KEY, raw);
  } catch {
    // Keep in-memory cache if localStorage is full
  }
  cachedTasksRaw = raw;
  cachedTasksList = merged;
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(DATA_EVENTS.tasks));
  }
}

export function upsertTaskFromCloud(task: TaskItem): void {
  if (!task || typeof task.id !== 'string') return;
  const current = readTasks();
  const idx = current.findIndex((t) => t.id === task.id);
  const next =
    idx >= 0
      ? current.map((t, i) => (i === idx ? task : t))
      : [task, ...current];
  const raw = JSON.stringify(next);
  if (raw === cachedTasksRaw) return;
  try {
    localStorage.setItem(TASKS_STORAGE_KEY, raw);
  } catch {
    // Keep in-memory cache if localStorage is full
  }
  cachedTasksRaw = raw;
  cachedTasksList = next;
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(DATA_EVENTS.tasks));
  }
}

function normalizeTask(raw: TaskItem): TaskItem {
  const fallbackDate = getTodayDateKey(
    Number.isNaN(new Date(raw.createdAt).getTime())
      ? new Date()
      : new Date(raw.createdAt)
  );
  return {
    ...raw,
    assignedDate: raw.assignedDate || fallbackDate,
    dueDate: raw.dueDate || '',
    imageDataUrl: raw.imageDataUrl ?? null,
    completions: Array.isArray(raw.completions) ? raw.completions : [],
    reactions: Array.isArray(raw.reactions) ? raw.reactions : [],
    comments: Array.isArray(raw.comments)
      ? raw.comments.map((c) => ({
          ...c,
          attachedTaskId: c.attachedTaskId ?? null,
          attachedCard:
            c.attachedCard === 'profile' || c.attachedCard === 'stars'
              ? c.attachedCard
              : null,
          replyTo:
            c.replyTo &&
            typeof c.replyTo === 'object' &&
            typeof c.replyTo.commentId === 'string' &&
            typeof c.replyTo.accountId === 'string'
              ? {
                  commentId: c.replyTo.commentId,
                  accountId: c.replyTo.accountId,
                  authorName: String(c.replyTo.authorName ?? '').slice(0, 60),
                  text: String(c.replyTo.text ?? '').slice(0, 240),
                }
              : null,
          reactions: Array.isArray(c.reactions) ? c.reactions : [],
        }))
      : [],
    shareCount: typeof raw.shareCount === 'number' && raw.shareCount > 0 ? Math.round(raw.shareCount) : 0,
    roomSyncCode: typeof raw.roomSyncCode === 'string' ? raw.roomSyncCode : '',
    isPublic: Boolean(raw.isPublic),
    verifiedOnly: Boolean(raw.verifiedOnly),
  };
}

export function isTaskVisibleToRoom(
  task: TaskItem,
  viewerAccountId: string,
  viewerSyncCode: string,
  options?: {
    viewerAccount?: BenchamaAccount | null;
    authorAccount?: BenchamaAccount | null;
  }
): boolean {
  const viewerAccount =
    options?.viewerAccount !== undefined
      ? options.viewerAccount
      : viewerAccountId
        ? findAccountById(viewerAccountId)
        : null;
  if (task.createdByAccountId === viewerAccountId) return true;
  if (viewerAccount && isModeratorAccount(viewerAccount.handle)) return true;

  if (task.verifiedOnly) {
    return hasAnyBadge(viewerAccount);
  }

  const authorAccount =
    options?.authorAccount !== undefined
      ? options.authorAccount
      : findAccountById(task.createdByAccountId);
  if (hasGoldPrivileges(authorAccount)) {
    return true;
  }

  if (task.isPublic) return true;
  if (!task.roomSyncCode) return true; // Legacy tasks created before room scoping
  if (!viewerSyncCode) return false;
  return task.roomSyncCode === viewerSyncCode;
}

export function listTasks(): TaskItem[] {
  return readTasks()
    .map(normalizeTask)
    .sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
}

export function createTask(params: {
  title: string;
  subject: string;
  description: string;
  assignedDate?: string;
  dueDate?: string;
  imageDataUrl?: string | null;
  createdByAccountId: string;
  roomSyncCode?: string;
  isPublic?: boolean;
  verifiedOnly?: boolean;
}): { ok: true; task: TaskItem } | { ok: false; error: string } {
  const title = params.title.trim();
  const subject = params.subject.trim() || 'ทั่วไป';
  const description = params.description.trim();
  const assignedDate = (params.assignedDate ?? '').trim() || getTodayDateKey();
  const dueDate = (params.dueDate ?? '').trim();

  if (!title) {
    return { ok: false, error: 'กรุณากรอกชื่องาน' };
  }
  if (dueDate && dueDate < assignedDate) {
    return { ok: false, error: 'วันกำหนดส่งต้องไม่ก่อนวันที่สั่งงาน' };
  }

  const task: TaskItem = {
    id: `tsk_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    title: title.slice(0, 120),
    subject: subject.slice(0, 80),
    description: description.slice(0, 4000),
    assignedDate,
    dueDate,
    imageDataUrl: params.imageDataUrl ?? null,
    createdByAccountId: params.createdByAccountId,
    createdAt: new Date().toISOString(),
    completions: [],
    reactions: [],
    comments: [],
    shareCount: 0,
    roomSyncCode: (params.roomSyncCode ?? '').trim().slice(0, 40),
    isPublic: Boolean(params.isPublic),
    verifiedOnly: Boolean(params.verifiedOnly),
  };

  const tasks = readTasks();
  pendingTaskDeletes.delete(task.id);
  pendingTaskAdds.set(task.id, task);
  try {
    writeTasks([task, ...tasks]);
  } catch {
    pendingTaskAdds.delete(task.id);
    return {
      ok: false,
      error: 'พื้นที่จัดเก็บเต็ม กรุณาลองใช้รูปภาพที่มีขนาดเล็กลง',
    };
  }
  void pushTaskToCloud(task).then((ok) => {
    if (ok) {
      pendingTaskAdds.delete(task.id);
    }
  });
  return { ok: true, task };
}

export function toggleTaskCompletion(
  taskId: string,
  accountId: string
): TaskItem[] {
  const tasks = readTasks();
  const idx = tasks.findIndex((t) => t.id === taskId);
  if (idx === -1) return listTasks();

  const task = tasks[idx];
  const exists = task.completions.some((c) => c.accountId === accountId);
  const nextCompletions = exists
    ? task.completions.filter((c) => c.accountId !== accountId)
    : [
        ...task.completions,
        { accountId, completedAt: new Date().toISOString() },
      ];

  tasks[idx] = { ...task, completions: nextCompletions };
  writeTasks(tasks);
  void updateTaskCompletionsInCloud(taskId, nextCompletions);
  return listTasks();
}

export function toggleTaskReaction(
  taskId: string,
  accountId: string,
  _emoji?: string
): TaskItem[] {
  const tasks = readTasks();
  const idx = tasks.findIndex((t) => t.id === taskId);
  if (idx === -1) return listTasks();

  const task = normalizeTask(tasks[idx]);
  const nextReactions = toggleHeartInList(task.reactions, accountId);
  tasks[idx] = {
    ...task,
    reactions: nextReactions,
  };
  writeTasks(tasks);
  void updateTaskReactionsInCloud(taskId, nextReactions);
  return listTasks();
}

export function deleteTask(
  taskId: string,
  accountId: string,
  allowModeratorDelete = false
): TaskItem[] {
  const tasks = readTasks();
  const canDelete = tasks.some(
    (t) => t.id === taskId && (allowModeratorDelete || t.createdByAccountId === accountId)
  );
  const next = tasks.filter(
    (t) => !(t.id === taskId && (allowModeratorDelete || t.createdByAccountId === accountId))
  );
  writeTasks(next);
  if (canDelete) {
    pendingTaskAdds.delete(taskId);
    pendingTaskDeletes.add(taskId);
    void deleteTaskFromCloud(taskId).finally(() => {
      pendingTaskDeletes.delete(taskId);
    });
  }
  return listTasks();
}

export function addTaskComment(params: {
  taskId: string;
  accountId: string;
  text: string;
  imageDataUrl?: string | null;
  fileAttachment?: PostFileAttachment | null;
  attachedTaskId?: string | null;
  attachedCard?: PostAttachedCard | null;
  replyTo?: PostCommentReplyRef | null;
}): { ok: true; tasks: TaskItem[]; comment: PostComment } | { ok: false; error: string } {
  const clean = params.text.trim();
  const imageDataUrl = params.imageDataUrl ?? null;
  const fileAttachment = params.fileAttachment ?? null;
  const attachedTaskId = params.attachedTaskId ?? null;
  const attachedCard = params.attachedCard ?? null;
  const replyTo: PostCommentReplyRef | null =
    params.replyTo && params.replyTo.commentId && params.replyTo.accountId
      ? {
          commentId: params.replyTo.commentId,
          accountId: params.replyTo.accountId,
          authorName: params.replyTo.authorName.trim().slice(0, 60) || 'ผู้ใช้',
          text: params.replyTo.text.trim().slice(0, 240),
        }
      : null;
  if (!clean && !imageDataUrl && !fileAttachment && !attachedTaskId && !attachedCard) {
    return { ok: false, error: 'กรุณากรอกความคิดเห็นหรือแนบสิ่งที่ต้องการ' };
  }
  const tasks = readTasks();
  const idx = tasks.findIndex((t) => t.id === params.taskId);
  if (idx === -1) {
    return { ok: false, error: 'ไม่พบงานที่ต้องการแสดงความคิดเห็น' };
  }
  const task = normalizeTask(tasks[idx]);
  const comment: PostComment = {
    id: `tcm_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    accountId: params.accountId,
    text: clean.slice(0, 4000),
    imageDataUrl,
    fileAttachment,
    attachedTaskId,
    attachedCard,
    replyTo,
    createdAt: new Date().toISOString(),
    reactions: [],
  };
  const nextComments = [...(task.comments ?? []), comment];
  tasks[idx] = { ...task, comments: nextComments };
  writeTasks(tasks);
  void updateTaskCommentsInCloud(params.taskId, nextComments);
  return { ok: true, tasks: listTasks(), comment };
}

export function updateTaskComment(params: {
  taskId: string;
  commentId: string;
  accountId: string;
  text: string;
  imageDataUrl?: string | null;
  fileAttachment?: PostFileAttachment | null;
  attachedTaskId?: string | null;
  attachedCard?: PostAttachedCard | null;
}): { ok: true; tasks: TaskItem[] } | { ok: false; error: string } {
  const clean = params.text.trim();
  const tasks = readTasks();
  const idx = tasks.findIndex((t) => t.id === params.taskId);
  if (idx === -1) return { ok: false, error: 'ไม่พบงาน' };
  const task = normalizeTask(tasks[idx]);
  const editedAt = new Date().toISOString();
  let emptyError = false;
  const nextComments = (task.comments ?? []).map((c) => {
    if (c.id === params.commentId && c.accountId === params.accountId) {
      const nextImg =
        params.imageDataUrl !== undefined ? params.imageDataUrl : c.imageDataUrl ?? null;
      const nextFile =
        params.fileAttachment !== undefined
          ? params.fileAttachment
          : c.fileAttachment ?? null;
      const nextTaskId =
        params.attachedTaskId !== undefined ? params.attachedTaskId : c.attachedTaskId ?? null;
      const nextCard =
        params.attachedCard !== undefined ? params.attachedCard : c.attachedCard ?? null;
      if (!clean && !nextImg && !nextFile && !nextTaskId && !nextCard) {
        emptyError = true;
        return c;
      }
      return {
        ...c,
        text: clean.slice(0, 4000),
        imageDataUrl: nextImg,
        fileAttachment: nextFile,
        attachedTaskId: nextTaskId,
        attachedCard: nextCard,
        editedAt,
      };
    }
    return c;
  });
  if (emptyError) {
    return { ok: false, error: 'กรุณากรอกความคิดเห็นหรือแนบสิ่งที่ต้องการ' };
  }
  tasks[idx] = { ...task, comments: nextComments };
  writeTasks(tasks);
  void updateTaskCommentsInCloud(params.taskId, nextComments);
  return { ok: true, tasks: listTasks() };
}

export function deleteTaskComment(
  taskId: string,
  commentId: string,
  accountId: string,
  allowModeratorDelete = false
): TaskItem[] {
  const tasks = readTasks();
  const idx = tasks.findIndex((t) => t.id === taskId);
  if (idx === -1) return listTasks();
  const task = normalizeTask(tasks[idx]);
  const nextComments = (task.comments ?? []).filter(
    (c) =>
      !(
        c.id === commentId &&
        (allowModeratorDelete ||
          c.accountId === accountId ||
          task.createdByAccountId === accountId)
      )
  );
  tasks[idx] = { ...task, comments: nextComments };
  writeTasks(tasks);
  void updateTaskCommentsInCloud(taskId, nextComments);
  return listTasks();
}

export function toggleHideTaskComment(params: {
  taskId: string;
  commentId: string;
  accountId: string;
}): TaskItem[] {
  const tasks = readTasks();
  const idx = tasks.findIndex((t) => t.id === params.taskId);
  if (idx === -1) return listTasks();
  const task = normalizeTask(tasks[idx]);
  if (task.createdByAccountId !== params.accountId) return listTasks();
  const nextComments = (task.comments ?? []).map((c) =>
    c.id === params.commentId ? { ...c, hidden: !c.hidden } : c
  );
  tasks[idx] = { ...task, comments: nextComments };
  writeTasks(tasks);
  void updateTaskCommentsInCloud(params.taskId, nextComments);
  return listTasks();
}

export function toggleTaskCommentReaction(
  taskId: string,
  commentId: string,
  accountId: string,
  _emoji?: string
): TaskItem[] {
  const tasks = readTasks();
  const idx = tasks.findIndex((t) => t.id === taskId);
  if (idx === -1) return listTasks();
  const task = normalizeTask(tasks[idx]);
  const nextComments = (task.comments ?? []).map((c) =>
    c.id === commentId
      ? { ...c, reactions: toggleHeartInList(c.reactions, accountId) }
      : c
  );
  tasks[idx] = { ...task, comments: nextComments };
  writeTasks(tasks);
  void updateTaskCommentsInCloud(taskId, nextComments);
  return listTasks();
}

export function incrementTaskShareCount(taskId: string): TaskItem[] {
  const tasks = readTasks();
  const idx = tasks.findIndex((t) => t.id === taskId);
  if (idx === -1) return listTasks();
  const task = normalizeTask(tasks[idx]);
  const nextCount = (task.shareCount ?? 0) + 1;
  tasks[idx] = { ...task, shareCount: nextCount };
  writeTasks(tasks);
  void updateTaskShareCountInCloud(taskId, nextCount);
  return listTasks();
}

export function updateTask(params: {
  taskId: string;
  accountId: string;
  title: string;
  subject: string;
  description: string;
  assignedDate: string;
  dueDate: string;
  isPublic?: boolean;
  verifiedOnly?: boolean;
}): { ok: true; tasks: TaskItem[] } | { ok: false; error: string } {
  const title = params.title.trim();
  const subject = params.subject.trim() || 'ทั่วไป';
  const description = params.description.trim();
  const assignedDate = params.assignedDate.trim() || getTodayDateKey();
  const dueDate = params.dueDate.trim();

  if (!title) {
    return { ok: false, error: 'กรุณากรอกชื่องาน' };
  }
  if (dueDate && dueDate < assignedDate) {
    return { ok: false, error: 'วันกำหนดส่งต้องไม่ก่อนวันที่สั่งงาน' };
  }

  const tasks = readTasks();
  const idx = tasks.findIndex(
    (t) => t.id === params.taskId && t.createdByAccountId === params.accountId
  );
  if (idx === -1) {
    return { ok: false, error: 'ไม่พบงานที่ต้องการแก้ไข' };
  }

  const editedAt = new Date().toISOString();
  const nextTitle = title.slice(0, 120);
  const nextSubject = subject.slice(0, 80);
  const nextDescription = description.slice(0, 4000);
  const nextIsPublic =
    params.isPublic !== undefined ? Boolean(params.isPublic) : Boolean(tasks[idx].isPublic);
  const nextVerifiedOnly =
    params.verifiedOnly !== undefined
      ? Boolean(params.verifiedOnly)
      : Boolean(tasks[idx].verifiedOnly);
  tasks[idx] = {
    ...tasks[idx],
    title: nextTitle,
    subject: nextSubject,
    description: nextDescription,
    assignedDate,
    dueDate,
    isPublic: nextIsPublic,
    verifiedOnly: nextVerifiedOnly,
    editedAt,
  };
  writeTasks(tasks);
  void updateTaskDetailsInCloud(params.taskId, {
    title: nextTitle,
    subject: nextSubject,
    description: nextDescription,
    assignedDate,
    dueDate,
    isPublic: nextIsPublic,
    verifiedOnly: nextVerifiedOnly,
    editedAt,
  });
  return { ok: true, tasks: listTasks() };
}

export interface UserActivitySummary {
  attendanceRecords: AttendanceRecord[];
  counts: Record<AttendanceStatus, number>;
  completedTasks: Array<{ task: TaskItem; completedAt: string }>;
  createdTasks: TaskItem[];
}

export function getUserActivitySummary(accountId: string): UserActivitySummary {
  const attendanceRecords = listAttendanceForAccount(accountId);
  const counts: Record<AttendanceStatus, number> = {
    present: 0,
    absent: 0,
    late: 0,
    holiday: 0,
    other: 0,
  };
  for (const r of attendanceRecords) {
    counts[r.status] += 1;
  }

  const tasks = listTasks();
  const completedTasks: Array<{ task: TaskItem; completedAt: string }> = [];
  const createdTasks: TaskItem[] = [];

  for (const task of tasks) {
    if (task.createdByAccountId === accountId) {
      createdTasks.push(task);
    }
    const completion = task.completions.find((c) => c.accountId === accountId);
    if (completion) {
      completedTasks.push({ task, completedAt: completion.completedAt });
    }
  }

  completedTasks.sort(
    (a, b) =>
      new Date(b.completedAt).getTime() - new Date(a.completedAt).getTime()
  );

  return {
    attendanceRecords,
    counts,
    completedTasks,
    createdTasks,
  };
}
