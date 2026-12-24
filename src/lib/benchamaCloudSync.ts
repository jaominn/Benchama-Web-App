import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import type { BenchamaAccount } from './benchamaAuth';
import type { AttendanceRecord, TaskCompletion, TaskItem } from './benchamaData';
import type {
  DiscussionPost,
  PostComment,
  PostFileAttachment,
} from './benchamaDiscussion';
import type { EmojiReaction, UserReactionPrefs } from './benchamaReactions';
import type { AccountSchedules, StoredSchedule } from './benchamaSchedule';
import type { PublicCardSnapshot } from './benchamaShare';
import { db, logFirestoreError, OperationType, testFirestoreConnection } from './firebase';

const VALID_ID_RE = /^[a-zA-Z0-9_-]{3,128}$/;
const VALID_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const VALID_APP_THEMES = new Set(['sky', 'mint', 'lavender', 'peach', 'butter']);
const VALID_CARD_FOILS = new Set([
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
const VALID_CARD_TEXTURES = new Set(['dots', 'smooth', 'grid', 'waves']);
const VALID_CARD_STYLES = new Set(['classic', 'ticket', 'receipt']);
const VALID_ATTENDANCE_STATUSES = new Set([
  'present',
  'absent',
  'late',
  'holiday',
  'other',
]);

function safeStr(value: unknown, maxLen: number): string {
  return typeof value === 'string' ? value.slice(0, maxLen) : '';
}

function safeIso(value: unknown): string {
  if (typeof value === 'string' && value.length >= 10 && value.length <= 40) {
    return value;
  }
  return new Date().toISOString();
}

function safeImageDataUrl(value: unknown, maxLen: number): string | null {
  if (typeof value !== 'string') return null;
  if (!value.startsWith('data:image/')) return null;
  if (value.length > maxLen) return null;
  return value;
}

function safeDateKey(value: unknown, allowEmpty = false): string {
  const s = typeof value === 'string' ? value.trim() : '';
  if (allowEmpty && s === '') return '';
  if (VALID_DATE_RE.test(s)) return s;
  return allowEmpty ? '' : new Date().toISOString().slice(0, 10);
}

function sanitizeAccountForCloud(acc: BenchamaAccount): Record<string, unknown> | null {
  if (!VALID_ID_RE.test(acc.id)) return null;
  const username = safeStr(acc.username, 40);
  const handle = safeStr(acc.handle, 40);
  if (username.length < 3 || handle.length < 3) return null;

  const p = acc.profile;
  const profile: Record<string, unknown> = {
    displayName: safeStr(p.displayName, 60),
    gradeLevel: safeStr(p.gradeLevel, 20),
    room: safeStr(p.room, 16),
    classroom: safeStr(p.classroom, 32),
    birthday: safeStr(p.birthday, 10),
    bio: safeStr(p.bio, 160),
    avatarDataUrl: safeImageDataUrl(p.avatarDataUrl, 260_000),
    cardBgDataUrl: safeImageDataUrl(p.cardBgDataUrl, 320_000),
    cardBackBgDataUrl: safeImageDataUrl(p.cardBackBgDataUrl, 320_000),
    appTheme: p.appTheme && VALID_APP_THEMES.has(p.appTheme) ? p.appTheme : 'sky',
    cardFoil: p.cardFoil && VALID_CARD_FOILS.has(p.cardFoil) ? p.cardFoil : 'aurora',
    cardTexture:
      p.cardTexture && VALID_CARD_TEXTURES.has(p.cardTexture) ? p.cardTexture : 'dots',
    cardStyle:
      p.cardStyle && VALID_CARD_STYLES.has(p.cardStyle) ? p.cardStyle : 'classic',
  };

  const payload: Record<string, unknown> = {
    id: acc.id,
    username,
    handle,
    salt: safeStr(acc.salt, 128),
    passwordHash: safeStr(acc.passwordHash, 128),
    resetKeyHash: safeStr(acc.resetKeyHash, 128),
    profileCompleted: Boolean(acc.profileCompleted),
    profile,
    createdAt: safeIso(acc.createdAt),
    updatedAt: safeIso(acc.updatedAt),
  };

  if (acc.deletedAt !== undefined) {
    payload.deletedAt = acc.deletedAt ? safeIso(acc.deletedAt) : null;
  }

  return payload;
}

function sanitizeAttendanceForCloud(
  rec: AttendanceRecord
): Record<string, unknown> | null {
  if (!VALID_ID_RE.test(rec.id) || !VALID_ID_RE.test(rec.accountId)) return null;
  const dateKey = safeDateKey(rec.dateKey, false);
  if (!VALID_ATTENDANCE_STATUSES.has(rec.status)) return null;
  return {
    id: rec.id,
    accountId: rec.accountId,
    dateKey,
    status: rec.status,
    reason: safeStr(rec.reason, 200),
    updatedAt: safeIso(rec.updatedAt),
  };
}

function sanitizeCompletions(list: TaskCompletion[] | undefined): TaskCompletion[] {
  if (!Array.isArray(list)) return [];
  return list
    .filter((c) => c && typeof c.accountId === 'string')
    .slice(0, 200)
    .map((c) => ({
      accountId: safeStr(c.accountId, 128),
      completedAt: safeIso(c.completedAt),
    }));
}

function sanitizeReactions(list: EmojiReaction[] | undefined): EmojiReaction[] {
  if (!Array.isArray(list)) return [];
  return list
    .filter((r) => r && typeof r.accountId === 'string' && typeof r.emoji === 'string')
    .slice(0, 200)
    .map((r) => ({
      accountId: safeStr(r.accountId, 128),
      emoji: safeStr(r.emoji, 32),
      createdAt: safeIso(r.createdAt),
    }));
}

function sanitizeTaskForCloud(task: TaskItem): Record<string, unknown> | null {
  if (!VALID_ID_RE.test(task.id) || !VALID_ID_RE.test(task.createdByAccountId)) {
    return null;
  }
  const title = safeStr(task.title, 120).trim();
  const subject = safeStr(task.subject, 80).trim();
  if (!title || !subject) return null;

  const payload: Record<string, unknown> = {
    id: task.id,
    title,
    subject,
    description: safeStr(task.description, 600),
    assignedDate: safeDateKey(task.assignedDate, true),
    dueDate: safeDateKey(task.dueDate, true),
    imageDataUrl: safeImageDataUrl(task.imageDataUrl, 700_000),
    createdByAccountId: task.createdByAccountId,
    createdAt: safeIso(task.createdAt),
    completions: sanitizeCompletions(task.completions),
    reactions: sanitizeReactions(task.reactions),
  };
  if (task.editedAt) {
    payload.editedAt = safeIso(task.editedAt);
  }
  return payload;
}

function sanitizeFileAttachment(
  att: PostFileAttachment | null | undefined
): PostFileAttachment | null {
  if (!att || typeof att !== 'object') return null;
  if (typeof att.dataUrl !== 'string' || !att.dataUrl.startsWith('data:')) return null;
  if (att.dataUrl.length > 720_000) return null;
  return {
    name: safeStr(att.name, 200),
    mimeType: safeStr(att.mimeType, 120) || 'application/octet-stream',
    size: Math.min(600_000, Math.max(0, Number(att.size) || 0)),
    dataUrl: att.dataUrl,
  };
}

function sanitizeComments(list: PostComment[] | undefined): PostComment[] {
  if (!Array.isArray(list)) return [];
  return list
    .filter((c) => c && typeof c.id === 'string' && typeof c.accountId === 'string')
    .slice(0, 200)
    .map((c) => ({
      id: safeStr(c.id, 128),
      accountId: safeStr(c.accountId, 128),
      text: safeStr(c.text, 500),
      createdAt: safeIso(c.createdAt),
      ...(c.editedAt ? { editedAt: safeIso(c.editedAt) } : {}),
      ...(c.hidden !== undefined ? { hidden: Boolean(c.hidden) } : {}),
      reactions: sanitizeReactions(c.reactions),
    }));
}

function sanitizePostForCloud(post: DiscussionPost): Record<string, unknown> | null {
  if (!VALID_ID_RE.test(post.id) || !VALID_ID_RE.test(post.createdByAccountId)) {
    return null;
  }
  const attachedTaskId =
    post.attachedTaskId && VALID_ID_RE.test(post.attachedTaskId)
      ? post.attachedTaskId
      : null;
  const payload: Record<string, unknown> = {
    id: post.id,
    createdByAccountId: post.createdByAccountId,
    text: safeStr(post.text, 1200),
    imageDataUrl: safeImageDataUrl(post.imageDataUrl, 700_000),
    fileAttachment: sanitizeFileAttachment(post.fileAttachment),
    attachedTaskId,
    reactions: sanitizeReactions(post.reactions),
    comments: sanitizeComments(post.comments),
    createdAt: safeIso(post.createdAt),
  };
  if (post.editedAt) {
    payload.editedAt = safeIso(post.editedAt);
  }
  return payload;
}

function sanitizeStoredSchedule<T>(
  sched: StoredSchedule<T> | null | undefined,
  maxEntries: number,
  includeClassLabel: boolean
): Record<string, unknown> | null {
  if (!sched || typeof sched !== 'object') return null;
  const out: Record<string, unknown> = {
    fileName: safeStr(sched.fileName, 200),
    mimeType: safeStr(sched.mimeType, 100),
    previewDataUrl: safeImageDataUrl(sched.previewDataUrl, 300_000),
    uploadedAt: safeIso(sched.uploadedAt),
    subjects: Array.isArray(sched.subjects)
      ? sched.subjects
          .filter((s): s is string => typeof s === 'string')
          .slice(0, 100)
          .map((s) => s.slice(0, 120))
      : [],
    entries: Array.isArray(sched.entries)
      ? sched.entries.slice(0, maxEntries)
      : [],
  };
  if (includeClassLabel && typeof sched.classLabel === 'string') {
    out.classLabel = sched.classLabel.slice(0, 40);
  }
  return out;
}

/* -------------------- Accounts Cloud API -------------------- */

export async function fetchCloudAccountByUsername(
  username: string
): Promise<BenchamaAccount | null> {
  try {
    const q = query(
      collection(db, 'accounts'),
      where('username', '==', username),
      limit(1)
    );
    const snap = await getDocs(q);
    if (snap.empty) return null;
    return snap.docs[0].data() as BenchamaAccount;
  } catch (err) {
    logFirestoreError(err, OperationType.LIST, 'accounts');
    return null;
  }
}

export async function fetchCloudAccountById(
  accountId: string
): Promise<BenchamaAccount | null> {
  if (!VALID_ID_RE.test(accountId)) return null;
  try {
    const snap = await getDoc(doc(db, 'accounts', accountId));
    if (!snap.exists()) return null;
    return snap.data() as BenchamaAccount;
  } catch (err) {
    logFirestoreError(err, OperationType.GET, `accounts/${accountId}`);
    return null;
  }
}

export async function pushAccountToCloud(account: BenchamaAccount): Promise<boolean> {
  const payload = sanitizeAccountForCloud(account);
  if (!payload) return false;
  try {
    await setDoc(doc(db, 'accounts', account.id), payload);
    return true;
  } catch (err) {
    logFirestoreError(err, OperationType.WRITE, `accounts/${account.id}`);
    return false;
  }
}

export async function deleteAccountFromCloud(accountId: string): Promise<void> {
  if (!VALID_ID_RE.test(accountId)) return;
  try {
    await deleteDoc(doc(db, 'accounts', accountId));
  } catch (err) {
    logFirestoreError(err, OperationType.DELETE, `accounts/${accountId}`);
  }
}

/* -------------------- Attendance Cloud API -------------------- */

export async function pushAttendanceToCloud(record: AttendanceRecord): Promise<void> {
  const payload = sanitizeAttendanceForCloud(record);
  if (!payload) return;
  try {
    await setDoc(doc(db, 'attendance', record.id), payload);
  } catch (err) {
    logFirestoreError(err, OperationType.WRITE, `attendance/${record.id}`);
  }
}

export async function deleteAttendanceFromCloud(recordId: string): Promise<void> {
  if (!VALID_ID_RE.test(recordId)) return;
  try {
    await deleteDoc(doc(db, 'attendance', recordId));
  } catch (err) {
    logFirestoreError(err, OperationType.DELETE, `attendance/${recordId}`);
  }
}

/* -------------------- Tasks Cloud API -------------------- */

export async function pushTaskToCloud(task: TaskItem): Promise<void> {
  const payload = sanitizeTaskForCloud(task);
  if (!payload) return;
  try {
    await setDoc(doc(db, 'tasks', task.id), payload);
  } catch (err) {
    logFirestoreError(err, OperationType.WRITE, `tasks/${task.id}`);
  }
}

export async function updateTaskCompletionsInCloud(
  taskId: string,
  completions: TaskCompletion[]
): Promise<void> {
  if (!VALID_ID_RE.test(taskId)) return;
  try {
    await updateDoc(doc(db, 'tasks', taskId), {
      completions: sanitizeCompletions(completions),
    });
  } catch (err) {
    logFirestoreError(err, OperationType.UPDATE, `tasks/${taskId}`);
  }
}

export async function updateTaskReactionsInCloud(
  taskId: string,
  reactions: EmojiReaction[]
): Promise<void> {
  if (!VALID_ID_RE.test(taskId)) return;
  try {
    await updateDoc(doc(db, 'tasks', taskId), {
      reactions: sanitizeReactions(reactions),
    });
  } catch (err) {
    logFirestoreError(err, OperationType.UPDATE, `tasks/${taskId}`);
  }
}

export async function updateTaskDetailsInCloud(
  taskId: string,
  details: {
    title: string;
    subject: string;
    description: string;
    assignedDate: string;
    dueDate: string;
    editedAt: string;
  }
): Promise<void> {
  if (!VALID_ID_RE.test(taskId)) return;
  try {
    await updateDoc(doc(db, 'tasks', taskId), {
      title: safeStr(details.title, 120),
      subject: safeStr(details.subject, 80),
      description: safeStr(details.description, 600),
      assignedDate: safeDateKey(details.assignedDate, true),
      dueDate: safeDateKey(details.dueDate, true),
      editedAt: safeIso(details.editedAt),
    });
  } catch (err) {
    logFirestoreError(err, OperationType.UPDATE, `tasks/${taskId}`);
  }
}

export async function deleteTaskFromCloud(taskId: string): Promise<void> {
  if (!VALID_ID_RE.test(taskId)) return;
  try {
    await deleteDoc(doc(db, 'tasks', taskId));
  } catch (err) {
    logFirestoreError(err, OperationType.DELETE, `tasks/${taskId}`);
  }
}

/* -------------------- Discussion Posts Cloud API -------------------- */

export async function pushPostToCloud(post: DiscussionPost): Promise<void> {
  const payload = sanitizePostForCloud(post);
  if (!payload) return;
  try {
    await setDoc(doc(db, 'posts', post.id), payload);
  } catch (err) {
    logFirestoreError(err, OperationType.WRITE, `posts/${post.id}`);
  }
}

export async function updatePostTextInCloud(
  postId: string,
  text: string,
  editedAt: string
): Promise<void> {
  if (!VALID_ID_RE.test(postId)) return;
  try {
    await updateDoc(doc(db, 'posts', postId), {
      text: safeStr(text, 1200),
      editedAt: safeIso(editedAt),
    });
  } catch (err) {
    logFirestoreError(err, OperationType.UPDATE, `posts/${postId}`);
  }
}

export async function updatePostReactionsInCloud(
  postId: string,
  reactions: EmojiReaction[]
): Promise<void> {
  if (!VALID_ID_RE.test(postId)) return;
  try {
    await updateDoc(doc(db, 'posts', postId), {
      reactions: sanitizeReactions(reactions),
    });
  } catch (err) {
    logFirestoreError(err, OperationType.UPDATE, `posts/${postId}`);
  }
}

export async function updatePostCommentsInCloud(
  postId: string,
  comments: PostComment[]
): Promise<void> {
  if (!VALID_ID_RE.test(postId)) return;
  try {
    await updateDoc(doc(db, 'posts', postId), {
      comments: sanitizeComments(comments),
    });
  } catch (err) {
    logFirestoreError(err, OperationType.UPDATE, `posts/${postId}`);
  }
}

export async function deletePostFromCloud(postId: string): Promise<void> {
  if (!VALID_ID_RE.test(postId)) return;
  try {
    await deleteDoc(doc(db, 'posts', postId));
  } catch (err) {
    logFirestoreError(err, OperationType.DELETE, `posts/${postId}`);
  }
}

/* -------------------- Schedules & Reaction Prefs Cloud API -------------------- */

export async function pushSchedulesToCloud(
  accountId: string,
  schedules: AccountSchedules
): Promise<void> {
  if (!VALID_ID_RE.test(accountId)) return;
  const payload = {
    accountId,
    classSchedule: sanitizeStoredSchedule(schedules.classSchedule, 200, true),
    examSchedule: sanitizeStoredSchedule(schedules.examSchedule, 300, false),
    updatedAt: new Date().toISOString(),
  };
  try {
    await setDoc(doc(db, 'schedules', accountId), payload);
  } catch (err) {
    logFirestoreError(err, OperationType.WRITE, `schedules/${accountId}`);
  }
}

export async function pushReactionPrefsToCloud(
  accountId: string,
  prefs: UserReactionPrefs
): Promise<void> {
  if (!VALID_ID_RE.test(accountId)) return;
  const payload = {
    accountId,
    quickEmojis: prefs.quickEmojis.slice(0, 4).map((e) => safeStr(e, 32)),
    recentEmojis: prefs.recentEmojis.slice(0, 2).map((e) => safeStr(e, 32)),
    updatedAt: new Date().toISOString(),
  };
  try {
    await setDoc(doc(db, 'reactionPrefs', accountId), payload);
  } catch (err) {
    logFirestoreError(err, OperationType.WRITE, `reactionPrefs/${accountId}`);
  }
}

/* -------------------- Shared Cards Cloud API -------------------- */

export async function pushSharedCardToCloud(
  code: string,
  snapshot: PublicCardSnapshot
): Promise<boolean> {
  if (!/^[A-Za-z0-9_-]{6,32}$/.test(code)) return false;
  const payload: Record<string, unknown> = {
    handle: safeStr(snapshot.handle, 40),
    displayName: safeStr(snapshot.displayName || snapshot.handle, 60),
    gradeLevel: safeStr(snapshot.gradeLevel, 12),
    room: safeStr(snapshot.room, 12),
    classroom: safeStr(snapshot.classroom, 24),
    birthday: safeStr(snapshot.birthday, 16),
    bio: safeStr(snapshot.bio, 200),
    avatarDataUrl: safeImageDataUrl(snapshot.avatarDataUrl, 260_000),
    cardBgDataUrl: safeImageDataUrl(snapshot.cardBgDataUrl, 320_000),
    cardBackBgDataUrl: safeImageDataUrl(snapshot.cardBackBgDataUrl, 320_000),
    appTheme: VALID_APP_THEMES.has(snapshot.appTheme) ? snapshot.appTheme : 'sky',
    cardFoil: VALID_CARD_FOILS.has(snapshot.cardFoil) ? snapshot.cardFoil : 'aurora',
    cardTexture: VALID_CARD_TEXTURES.has(snapshot.cardTexture)
      ? snapshot.cardTexture
      : 'dots',
    cardStyle: VALID_CARD_STYLES.has(snapshot.cardStyle)
      ? snapshot.cardStyle
      : 'classic',
    todayStatus:
      snapshot.todayStatus && VALID_ATTENDANCE_STATUSES.has(snapshot.todayStatus)
        ? snapshot.todayStatus
        : null,
    todayUpdatedAt: snapshot.todayUpdatedAt ? safeIso(snapshot.todayUpdatedAt) : null,
    savedAt: new Date().toISOString(),
  };
  try {
    await setDoc(doc(db, 'sharedCards', code), payload);
    return true;
  } catch (err) {
    logFirestoreError(err, OperationType.WRITE, `sharedCards/${code}`);
    return false;
  }
}

export async function fetchSharedCardFromCloud(
  code: string
): Promise<PublicCardSnapshot | null> {
  if (!/^[A-Za-z0-9_-]{6,32}$/.test(code)) return null;
  try {
    const snap = await getDoc(doc(db, 'sharedCards', code));
    if (!snap.exists()) return null;
    return snap.data() as PublicCardSnapshot;
  } catch (err) {
    logFirestoreError(err, OperationType.GET, `sharedCards/${code}`);
    return null;
  }
}

/* -------------------- Real-Time Sync Subscriptions -------------------- */

export interface GlobalSyncHandlers {
  onAccounts: (accounts: BenchamaAccount[]) => void;
  onAttendance: (records: AttendanceRecord[]) => void;
  onTasks: (tasks: TaskItem[]) => void;
  onPosts: (posts: DiscussionPost[]) => void;
}

export function subscribeGlobalCloudSync(handlers: GlobalSyncHandlers): () => void {
  void testFirestoreConnection();

  const unsubAccounts = onSnapshot(
    query(collection(db, 'accounts'), limit(200)),
    (snapshot) => {
      const list = snapshot.docs.map((d) => d.data() as BenchamaAccount);
      handlers.onAccounts(list);
    },
    (err) => logFirestoreError(err, OperationType.LIST, 'accounts')
  );

  const unsubAttendance = onSnapshot(
    query(collection(db, 'attendance'), limit(500)),
    (snapshot) => {
      const list = snapshot.docs.map((d) => d.data() as AttendanceRecord);
      handlers.onAttendance(list);
    },
    (err) => logFirestoreError(err, OperationType.LIST, 'attendance')
  );

  const unsubTasks = onSnapshot(
    query(collection(db, 'tasks'), limit(200)),
    (snapshot) => {
      const list = snapshot.docs.map((d) => d.data() as TaskItem);
      handlers.onTasks(list);
    },
    (err) => logFirestoreError(err, OperationType.LIST, 'tasks')
  );

  const unsubPosts = onSnapshot(
    query(collection(db, 'posts'), limit(200)),
    (snapshot) => {
      const list = snapshot.docs.map((d) => d.data() as DiscussionPost);
      handlers.onPosts(list);
    },
    (err) => logFirestoreError(err, OperationType.LIST, 'posts')
  );

  return () => {
    unsubAccounts();
    unsubAttendance();
    unsubTasks();
    unsubPosts();
  };
}

export interface AccountSyncHandlers {
  onSchedules: (schedules: AccountSchedules) => void;
  onReactionPrefs: (prefs: UserReactionPrefs) => void;
}

export function subscribeAccountCloudSync(
  accountId: string,
  handlers: AccountSyncHandlers
): () => void {
  if (!VALID_ID_RE.test(accountId)) return () => {};

  const unsubSchedules = onSnapshot(
    doc(db, 'schedules', accountId),
    (snapshot) => {
      if (!snapshot.exists()) return;
      const data = snapshot.data() as Partial<AccountSchedules>;
      handlers.onSchedules({
        classSchedule: data.classSchedule ?? null,
        examSchedule: data.examSchedule ?? null,
      });
    },
    (err) => logFirestoreError(err, OperationType.GET, `schedules/${accountId}`)
  );

  const unsubPrefs = onSnapshot(
    doc(db, 'reactionPrefs', accountId),
    (snapshot) => {
      if (!snapshot.exists()) return;
      const data = snapshot.data() as Partial<UserReactionPrefs>;
      if (Array.isArray(data.quickEmojis) && Array.isArray(data.recentEmojis)) {
        handlers.onReactionPrefs({
          quickEmojis: data.quickEmojis,
          recentEmojis: data.recentEmojis,
        });
      }
    },
    (err) => logFirestoreError(err, OperationType.GET, `reactionPrefs/${accountId}`)
  );

  return () => {
    unsubSchedules();
    unsubPrefs();
  };
}
