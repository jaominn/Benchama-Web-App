import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import type { BenchamaAccount } from './benchamaAuth';
import type { AttendanceRecord, TaskCompletion, TaskItem } from './benchamaData';
import type {
  DiscussionPoll,
  DiscussionPost,
  PostComment,
  PostFileAttachment,
} from './benchamaDiscussion';
import type { EmojiReaction, UserReactionPrefs } from './benchamaReactions';
import type { AccountSchedules, StoredSchedule } from './benchamaSchedule';
import type { PublicCardSnapshot } from './benchamaShare';
import type { DirectMessage } from './benchamaDm';
import type { SchoolHolidayRule } from './benchamaHolidays';
import type { ProfileStarEvent } from './benchamaStars';
import type { BlockEdge, FollowEdge } from './benchamaSocial';
import type { KnowledgeItem } from './benchamaKnowledge';
import type { AnnouncementItem } from './benchamaAnnouncements';
import { decryptDmText, encryptDmText } from './benchamaCrypto';
import { db, logFirestoreError, OperationType, testFirestoreConnection } from './firebase';

const VALID_ID_RE = /^[a-zA-Z0-9_-]{3,128}$/;
const VALID_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const VALID_APP_THEMES = new Set([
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
  'white',
]);
const VALID_APP_BG_TEXTURES = new Set([
  'none',
  'grid',
  'aurora',
  'bubbles',
  'waves',
  'diagonal',
]);
const VALID_APP_LANGUAGES = new Set(['th', 'en']);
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
  'hologram',
  'velvet',
  'prism',
  'benchamabluegold',
]);
const VALID_CARD_TEXTURES = new Set([
  'dots',
  'smooth',
  'grid',
  'waves',
  'hologram',
]);
const VALID_CARD_STYLES = new Set(['classic', 'ticket', 'receipt', 'minimal', 'frame']);
const VALID_ATTENDANCE_STATUSES = new Set([
  'present',
  'absent',
  'late',
  'holiday',
  'other',
]);
const VALID_BADGE_TYPES = new Set([
  'teacher',
  'official',
  'test',
  'council',
  'president',
  'admin',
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
    appBgTexture:
      p.appBgTexture && VALID_APP_BG_TEXTURES.has(p.appBgTexture)
        ? p.appBgTexture
        : 'grid',
    appLanguage:
      p.appLanguage && VALID_APP_LANGUAGES.has(p.appLanguage)
        ? p.appLanguage
        : 'th',
    cardFoil: p.cardFoil && VALID_CARD_FOILS.has(p.cardFoil) ? p.cardFoil : 'aurora',
    cardTexture:
      p.cardTexture && VALID_CARD_TEXTURES.has(p.cardTexture) ? p.cardTexture : 'dots',
    cardStyle:
      p.cardStyle && VALID_CARD_STYLES.has(p.cardStyle) ? p.cardStyle : 'classic',
    studentId: safeStr(p.studentId, 32),
    showStudentIdOnCard: Boolean(p.showStudentIdOnCard),
    customSyncCode: safeStr(p.customSyncCode, 32),
    customButtonLabel: safeStr(p.customButtonLabel, 40),
    customButtonUrl: safeStr(p.customButtonUrl, 300),
    ...(p.teacherRoleTitle === 'ครูประจำชั้น' || p.teacherRoleTitle === 'ครูที่ปรึกษา'
      ? { teacherRoleTitle: p.teacherRoleTitle }
      : {}),
    badgeType:
      p.badgeType === 'none' ||
      (typeof p.badgeType === 'string' && VALID_BADGE_TYPES.has(p.badgeType))
        ? p.badgeType
        : null,
    grantedBadges: Array.isArray(p.grantedBadges)
      ? Array.from(
          new Set(
            p.grantedBadges.filter(
              (b): b is NonNullable<BenchamaAccount['profile']['grantedBadges']>[number] =>
                typeof b === 'string' && VALID_BADGE_TYPES.has(b)
            )
          )
        ).slice(0, 10)
      : [],
    showBadge: typeof p.showBadge === 'boolean' ? p.showBadge : true,
    badgeNotifications: Array.isArray(p.badgeNotifications)
      ? p.badgeNotifications
          .filter(
            (n) =>
              n &&
              typeof n === 'object' &&
              typeof n.id === 'string' &&
              typeof n.badgeType === 'string' &&
              VALID_BADGE_TYPES.has(n.badgeType)
          )
          .slice(0, 20)
          .map((n) => ({
            id: safeStr(n.id, 128),
            badgeType: n.badgeType,
            grantedByAccountId: safeStr(n.grantedByAccountId, 128),
            grantedAt: safeIso(n.grantedAt),
          }))
      : [],
    warnings: Array.isArray(p.warnings)
      ? p.warnings
          .filter((w) => w && typeof w === 'object' && typeof w.id === 'string')
          .slice(0, 30)
          .map((w) => ({
            id: safeStr(w.id, 128),
            message: safeStr(w.message, 500),
            givenByHandle: safeStr(w.givenByHandle, 40),
            givenAt: safeIso(w.givenAt),
            ...(w.appealReason
              ? {
                  appealReason: safeStr(w.appealReason, 500),
                  appealSubmittedAt: safeIso(w.appealSubmittedAt),
                  appealStatus:
                    w.appealStatus === 'reviewed' ? 'reviewed' : 'pending',
                }
              : {}),
          }))
      : [],
    ...(p.appeal
      ? {
          appeal: {
            reason: safeStr(p.appeal.reason, 500),
            submittedAt: safeIso(p.appeal.submittedAt),
            status: p.appeal.status === 'reviewed' ? 'reviewed' : 'pending',
          },
        }
      : { appeal: null }),
    ...(p.dataVisibility
      ? {
          dataVisibility: {
            showAttendance: Boolean(p.dataVisibility.showAttendance),
            showCompletedTasks:
              typeof p.dataVisibility.showCompletedTasks === 'boolean'
                ? p.dataVisibility.showCompletedTasks
                : true,
            showCreatedTasks:
              typeof p.dataVisibility.showCreatedTasks === 'boolean'
                ? p.dataVisibility.showCreatedTasks
                : true,
            showPosts:
              typeof p.dataVisibility.showPosts === 'boolean'
                ? p.dataVisibility.showPosts
                : true,
            showFollowCounts:
              typeof p.dataVisibility.showFollowCounts === 'boolean'
                ? p.dataVisibility.showFollowCounts
                : true,
            showBadgeListOnProfile:
              typeof p.dataVisibility.showBadgeListOnProfile === 'boolean'
                ? p.dataVisibility.showBadgeListOnProfile
                : true,
          },
        }
      : {}),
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

  if (acc.lastActiveAt !== undefined) {
    payload.lastActiveAt = acc.lastActiveAt ? safeIso(acc.lastActiveAt) : null;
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
  const subject = safeStr(task.subject, 80).trim() || 'ทั่วไป';
  if (!title) return null;

  const payload: Record<string, unknown> = {
    id: task.id,
    title,
    subject,
    description: safeStr(task.description, 4000),
    assignedDate: safeDateKey(task.assignedDate, true),
    dueDate: safeDateKey(task.dueDate, true),
    imageDataUrl: safeImageDataUrl(task.imageDataUrl, 700_000),
    createdByAccountId: task.createdByAccountId,
    createdAt: safeIso(task.createdAt),
    completions: sanitizeCompletions(task.completions),
    reactions: sanitizeReactions(task.reactions),
    comments: sanitizeComments(task.comments),
    shareCount: Math.min(1_000_000, Math.max(0, Math.round(task.shareCount || 0))),
    roomSyncCode: safeStr(task.roomSyncCode, 40),
    isPublic: Boolean(task.isPublic),
    verifiedOnly: Boolean(task.verifiedOnly),
  };
  if (task.editedAt) {
    payload.editedAt = safeIso(task.editedAt);
  }
  return payload;
}

function isSafeAttachmentDataUrl(val: unknown): val is string {
  if (typeof val !== 'string' || !val.startsWith('data:') || val.length > 720_000) {
    return false;
  }
  const head = val.slice(0, 64).toLowerCase();
  if (
    head.startsWith('data:text/html') ||
    head.startsWith('data:application/xhtml') ||
    head.startsWith('data:image/svg') ||
    head.startsWith('data:text/javascript') ||
    head.startsWith('data:application/javascript')
  ) {
    return false;
  }
  return true;
}

function sanitizeFileAttachment(
  att: PostFileAttachment | null | undefined
): PostFileAttachment | null {
  if (!att || typeof att !== 'object') return null;
  if (!isSafeAttachmentDataUrl(att.dataUrl)) return null;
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
    .map((c) => {
      const imageDataUrl = safeImageDataUrl(c.imageDataUrl, 320_000);
      const fileAttachment = sanitizeFileAttachment(c.fileAttachment);
      const attachedTaskId =
        c.attachedTaskId && VALID_ID_RE.test(c.attachedTaskId)
          ? c.attachedTaskId
          : null;
      const attachedCard =
        c.attachedCard === 'profile' || c.attachedCard === 'stars'
          ? c.attachedCard
          : null;
      const replyTo =
        c.replyTo &&
        typeof c.replyTo === 'object' &&
        typeof c.replyTo.commentId === 'string' &&
        VALID_ID_RE.test(c.replyTo.commentId) &&
        typeof c.replyTo.accountId === 'string' &&
        VALID_ID_RE.test(c.replyTo.accountId)
          ? {
              commentId: safeStr(c.replyTo.commentId, 128),
              accountId: safeStr(c.replyTo.accountId, 128),
              authorName: safeStr(c.replyTo.authorName, 60),
              text: safeStr(c.replyTo.text, 240),
            }
          : null;
      return {
        id: safeStr(c.id, 128),
        accountId: safeStr(c.accountId, 128),
        text: safeStr(c.text, 500),
        ...(imageDataUrl ? { imageDataUrl } : {}),
        ...(fileAttachment ? { fileAttachment } : {}),
        ...(attachedTaskId ? { attachedTaskId } : {}),
        ...(attachedCard ? { attachedCard } : {}),
        ...(replyTo ? { replyTo } : {}),
        createdAt: safeIso(c.createdAt),
        ...(c.editedAt ? { editedAt: safeIso(c.editedAt) } : {}),
        ...(c.hidden !== undefined ? { hidden: Boolean(c.hidden) } : {}),
        reactions: sanitizeReactions(c.reactions),
      };
    });
}

function sanitizePoll(poll: DiscussionPoll | null | undefined): DiscussionPoll | null {
  if (!poll || typeof poll !== 'object' || !Array.isArray(poll.options)) return null;
  const options = poll.options
    .filter((o) => o && typeof o.text === 'string' && o.text.trim().length > 0)
    .slice(0, 10)
    .map((o, idx) => ({
      id: safeStr(o.id || `opt_${idx}`, 64),
      text: safeStr(o.text, 200),
      votes: Array.isArray(o.votes)
        ? o.votes.filter((v): v is string => typeof v === 'string').slice(0, 500)
        : [],
      color: typeof o.color === 'string' && /^#[0-9a-fA-F]{3,8}$/.test(o.color) ? o.color : '#3b82f6',
    }));
  if (options.length < 2) return null;
  return {
    ...(typeof poll.question === 'string' && poll.question.trim()
      ? { question: safeStr(poll.question, 200) }
      : {}),
    options,
    ...(poll.allowMultiple !== undefined ? { allowMultiple: Boolean(poll.allowMultiple) } : {}),
  };
}

function sanitizePostForCloud(post: DiscussionPost): Record<string, unknown> | null {
  if (!VALID_ID_RE.test(post.id) || !VALID_ID_RE.test(post.createdByAccountId)) {
    return null;
  }
  const attachedTaskId =
    post.attachedTaskId && VALID_ID_RE.test(post.attachedTaskId)
      ? post.attachedTaskId
      : null;
  const sanitizedPoll = sanitizePoll(post.poll);
  const payload: Record<string, unknown> = {
    id: post.id,
    createdByAccountId: post.createdByAccountId,
    text: safeStr(post.text, 4000),
    imageDataUrl: safeImageDataUrl(post.imageDataUrl, 700_000),
    fileAttachment: sanitizeFileAttachment(post.fileAttachment),
    attachedTaskId,
    attachedCard:
      post.attachedCard === 'profile' || post.attachedCard === 'stars'
        ? post.attachedCard
        : null,
    poll: sanitizedPoll,
    shareCount: Math.min(1_000_000, Math.max(0, Math.round(post.shareCount || 0))),
    verifiedOnly: Boolean(post.verifiedOnly),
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

export async function updateAccountLastActive(accountId: string): Promise<void> {
  if (!VALID_ID_RE.test(accountId)) return;
  try {
    await updateDoc(doc(db, 'accounts', accountId), {
      lastActiveAt: new Date().toISOString(),
    });
  } catch (err) {
    // Non-fatal presence heartbeat; log quietly
    logFirestoreError(err, OperationType.UPDATE, `accounts/${accountId}`);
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

export async function pushTaskToCloud(task: TaskItem): Promise<boolean> {
  const payload = sanitizeTaskForCloud(task);
  if (!payload) return false;
  try {
    await setDoc(doc(db, 'tasks', task.id), payload);
    return true;
  } catch (err) {
    logFirestoreError(err, OperationType.WRITE, `tasks/${task.id}`);
    return false;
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

export async function updateTaskCommentsInCloud(
  taskId: string,
  comments: PostComment[]
): Promise<void> {
  if (!VALID_ID_RE.test(taskId)) return;
  try {
    await updateDoc(doc(db, 'tasks', taskId), {
      comments: sanitizeComments(comments),
    });
  } catch (err) {
    logFirestoreError(err, OperationType.UPDATE, `tasks/${taskId}`);
  }
}

export async function updateTaskShareCountInCloud(
  taskId: string,
  shareCount: number
): Promise<void> {
  if (!VALID_ID_RE.test(taskId)) return;
  try {
    await updateDoc(doc(db, 'tasks', taskId), {
      shareCount: Math.min(1_000_000, Math.max(0, Math.round(shareCount || 0))),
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
    isPublic?: boolean;
    verifiedOnly?: boolean;
    editedAt: string;
  }
): Promise<void> {
  if (!VALID_ID_RE.test(taskId)) return;
  try {
    const patch: Record<string, unknown> = {
      title: safeStr(details.title, 120),
      subject: safeStr(details.subject, 80).trim() || 'ทั่วไป',
      description: safeStr(details.description, 4000),
      assignedDate: safeDateKey(details.assignedDate, true),
      dueDate: safeDateKey(details.dueDate, true),
      editedAt: safeIso(details.editedAt),
    };
    if (details.isPublic !== undefined) {
      patch.isPublic = Boolean(details.isPublic);
    }
    if (details.verifiedOnly !== undefined) {
      patch.verifiedOnly = Boolean(details.verifiedOnly);
    }
    await updateDoc(doc(db, 'tasks', taskId), patch);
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

export async function pushPostToCloud(post: DiscussionPost): Promise<boolean> {
  const payload = sanitizePostForCloud(post);
  if (!payload) return false;
  try {
    await setDoc(doc(db, 'posts', post.id), payload);
    return true;
  } catch (err) {
    logFirestoreError(err, OperationType.WRITE, `posts/${post.id}`);
    return false;
  }
}

export async function updatePostDetailsInCloud(
  postId: string,
  details: {
    text: string;
    imageDataUrl?: string | null;
    fileAttachment?: PostFileAttachment | null;
    attachedTaskId?: string | null;
    attachedCard?: 'profile' | 'stars' | null;
    poll?: DiscussionPoll | null;
    verifiedOnly?: boolean;
    editedAt: string;
  }
): Promise<void> {
  if (!VALID_ID_RE.test(postId)) return;
  try {
    const patch: Record<string, unknown> = {
      text: safeStr(details.text, 4000),
      editedAt: safeIso(details.editedAt),
    };
    if (details.imageDataUrl !== undefined) {
      patch.imageDataUrl = safeImageDataUrl(details.imageDataUrl, 700_000);
    }
    if (details.fileAttachment !== undefined) {
      patch.fileAttachment = sanitizeFileAttachment(details.fileAttachment);
    }
    if (details.attachedTaskId !== undefined) {
      patch.attachedTaskId =
        details.attachedTaskId && VALID_ID_RE.test(details.attachedTaskId)
          ? details.attachedTaskId
          : null;
    }
    if (details.attachedCard !== undefined) {
      patch.attachedCard =
        details.attachedCard === 'profile' || details.attachedCard === 'stars'
          ? details.attachedCard
          : null;
    }
    if (details.poll !== undefined) {
      patch.poll = sanitizePoll(details.poll);
    }
    if (details.verifiedOnly !== undefined) {
      patch.verifiedOnly = Boolean(details.verifiedOnly);
    }
    await updateDoc(doc(db, 'posts', postId), patch);
  } catch (err) {
    logFirestoreError(err, OperationType.UPDATE, `posts/${postId}`);
  }
}

export async function updatePostPollInCloud(
  postId: string,
  poll: DiscussionPoll | null
): Promise<void> {
  if (!VALID_ID_RE.test(postId)) return;
  try {
    await updateDoc(doc(db, 'posts', postId), {
      poll: sanitizePoll(poll),
    });
  } catch (err) {
    logFirestoreError(err, OperationType.UPDATE, `posts/${postId}`);
  }
}

export async function updatePostTextInCloud(
  postId: string,
  text: string,
  editedAt: string
): Promise<void> {
  await updatePostDetailsInCloud(postId, { text, editedAt });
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

export async function updatePostShareCountInCloud(
  postId: string,
  shareCount: number
): Promise<void> {
  if (!VALID_ID_RE.test(postId)) return;
  try {
    await updateDoc(doc(db, 'posts', postId), {
      shareCount: Math.min(1_000_000, Math.max(0, Math.round(shareCount || 0))),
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
    shareBgMode:
      snapshot.shareBgMode &&
      ['gradient', 'pastel', 'dark', 'transparent', 'custom'].includes(
        snapshot.shareBgMode
      )
        ? snapshot.shareBgMode
        : 'gradient',
    shareBgDataUrl:
      snapshot.shareBgMode === 'custom'
        ? safeImageDataUrl(snapshot.shareBgDataUrl, 320_000)
        : null,
    customSyncCode: safeStr(snapshot.customSyncCode, 32),
    customButtonLabel: safeStr(snapshot.customButtonLabel, 40),
    customButtonUrl: safeStr(snapshot.customButtonUrl, 300),
    badgeType:
      snapshot.badgeType === 'none' ||
      (typeof snapshot.badgeType === 'string' && VALID_BADGE_TYPES.has(snapshot.badgeType))
        ? snapshot.badgeType
        : null,
    grantedBadges: Array.isArray(snapshot.grantedBadges)
      ? Array.from(
          new Set(
            snapshot.grantedBadges.filter(
              (b): b is NonNullable<PublicCardSnapshot['grantedBadges']>[number] =>
                typeof b === 'string' && VALID_BADGE_TYPES.has(b)
            )
          )
        ).slice(0, 10)
      : [],
    showBadge: typeof snapshot.showBadge === 'boolean' ? snapshot.showBadge : true,
    ...(snapshot.accountId && VALID_ID_RE.test(snapshot.accountId)
      ? { accountId: snapshot.accountId }
      : {}),
    ...(typeof snapshot.starCount === 'number' && Number.isFinite(snapshot.starCount)
      ? { starCount: Math.min(1_000_000, Math.max(0, Math.round(snapshot.starCount))) }
      : {}),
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

export function subscribeSharedCardFromCloud(
  code: string,
  onUpdate: (card: PublicCardSnapshot | null, exists: boolean) => void
): () => void {
  if (!/^[A-Za-z0-9_-]{6,32}$/.test(code)) {
    onUpdate(null, false);
    return () => {};
  }
  return onSnapshot(
    doc(db, 'sharedCards', code),
    (snap) => {
      if (!snap.exists()) {
        onUpdate(null, false);
        return;
      }
      onUpdate(snap.data() as PublicCardSnapshot, true);
    },
    (err) => {
      logFirestoreError(err, OperationType.GET, `sharedCards/${code}`);
      onUpdate(null, false);
    }
  );
}

export function subscribePostByIdFromCloud(
  postId: string,
  onUpdate: (post: DiscussionPost | null) => void
): () => void {
  if (!VALID_ID_RE.test(postId)) return () => {};
  return onSnapshot(
    doc(db, 'posts', postId),
    (snap) => {
      if (!snap.exists()) {
        onUpdate(null);
        return;
      }
      onUpdate(snap.data() as DiscussionPost);
    },
    (err) => logFirestoreError(err, OperationType.GET, `posts/${postId}`)
  );
}

export function subscribeTaskByIdFromCloud(
  taskId: string,
  onUpdate: (task: TaskItem | null) => void
): () => void {
  if (!VALID_ID_RE.test(taskId)) return () => {};
  return onSnapshot(
    doc(db, 'tasks', taskId),
    (snap) => {
      if (!snap.exists()) {
        onUpdate(null);
        return;
      }
      onUpdate(snap.data() as TaskItem);
    },
    (err) => logFirestoreError(err, OperationType.GET, `tasks/${taskId}`)
  );
}

/* -------------------- Profile Stars Cloud API -------------------- */

export async function pushProfileStarToCloud(
  event: ProfileStarEvent
): Promise<boolean> {
  if (
    !VALID_ID_RE.test(event.id) ||
    !VALID_ID_RE.test(event.targetAccountId) ||
    !VALID_ID_RE.test(event.fromAccountId) ||
    event.targetAccountId === event.fromAccountId
  ) {
    return false;
  }
  const payload = {
    id: event.id,
    targetAccountId: event.targetAccountId,
    fromAccountId: event.fromAccountId,
    createdAt: safeIso(event.createdAt),
    createdAtMs: Math.round(event.createdAtMs),
  };
  try {
    await setDoc(doc(db, 'profileStars', event.id), payload);
    return true;
  } catch (err) {
    logFirestoreError(err, OperationType.WRITE, `profileStars/${event.id}`);
    return false;
  }
}

/* -------------------- Direct Messages Cloud API -------------------- */

const VALID_DM_CARD_ATTENDANCE = new Set([
  'present',
  'absent',
  'late',
  'holiday',
  'other',
  'unmarked',
]);

const VALID_DM_NEXT_CLASS_STATES = new Set([
  'ongoing',
  'upcoming',
  'dismissed',
  'empty',
]);

function sanitizeDmSharedCard(
  card: DirectMessage['sharedCard']
): Record<string, unknown> | null {
  if (!card || typeof card !== 'object') return null;
  if (!VALID_ID_RE.test(card.targetAccountId)) return null;

  if (card.kind === 'attendance') {
    const status = VALID_DM_CARD_ATTENDANCE.has(card.status)
      ? card.status
      : 'unmarked';
    return {
      kind: 'attendance',
      targetAccountId: card.targetAccountId,
      displayName: safeStr(card.displayName, 60),
      handle: safeStr(card.handle, 40),
      dateKey: safeDateKey(card.dateKey, false),
      status,
      reason: safeStr(card.reason, 200),
      updatedAt: card.updatedAt ? safeIso(card.updatedAt) : null,
    };
  }

  if (card.kind === 'profile') {
    return {
      kind: 'profile',
      targetAccountId: card.targetAccountId,
      displayName: safeStr(card.displayName, 60),
      handle: safeStr(card.handle, 40),
      classroom: safeStr(card.classroom, 40),
      bio: safeStr(card.bio, 180),
      starCount: Math.min(1_000_000, Math.max(0, Math.round(card.starCount || 0))),
      cardFoil: VALID_CARD_FOILS.has(card.cardFoil) ? card.cardFoil : 'aurora',
      cardTexture: VALID_CARD_TEXTURES.has(card.cardTexture)
        ? card.cardTexture
        : 'dots',
      cardStyle: VALID_CARD_STYLES.has(card.cardStyle)
        ? card.cardStyle
        : 'classic',
    };
  }

  if (card.kind === 'stars') {
    return {
      kind: 'stars',
      targetAccountId: card.targetAccountId,
      displayName: safeStr(card.displayName, 60),
      handle: safeStr(card.handle, 40),
      classroom: safeStr(card.classroom, 40),
      starCount: Math.min(1_000_000, Math.max(0, Math.round(card.starCount || 0))),
      cardFoil: VALID_CARD_FOILS.has(card.cardFoil) ? card.cardFoil : 'aurora',
    };
  }

  if (card.kind === 'nextClass') {
    const state = VALID_DM_NEXT_CLASS_STATES.has(card.state)
      ? card.state
      : 'empty';
    const period =
      typeof card.period === 'number' && Number.isFinite(card.period)
        ? Math.min(30, Math.max(0, Math.round(card.period)))
        : null;
    return {
      kind: 'nextClass',
      targetAccountId: card.targetAccountId,
      displayName: safeStr(card.displayName, 60),
      handle: safeStr(card.handle, 40),
      state,
      kindLabel: safeStr(card.kindLabel, 40),
      subject: safeStr(card.subject, 120),
      startTime: safeStr(card.startTime, 10),
      endTime: safeStr(card.endTime, 10),
      room: safeStr(card.room, 60),
      teacher: safeStr(card.teacher, 80),
      period,
      dayLabel: safeStr(card.dayLabel, 40),
    };
  }

  if (card.kind === 'post' && VALID_ID_RE.test(card.postId)) {
    return {
      kind: 'post',
      targetAccountId: card.targetAccountId,
      displayName: safeStr(card.displayName, 60),
      handle: safeStr(card.handle, 40),
      postId: card.postId,
      text: safeStr(card.text, 400),
      hasImage: Boolean(card.hasImage),
      hasFile: Boolean(card.hasFile),
      createdAt: safeIso(card.createdAt),
    };
  }

  if (card.kind === 'task' && VALID_ID_RE.test(card.taskId)) {
    return {
      kind: 'task',
      targetAccountId: card.targetAccountId,
      displayName: safeStr(card.displayName, 60),
      handle: safeStr(card.handle, 40),
      taskId: card.taskId,
      title: safeStr(card.title, 120),
      subject: safeStr(card.subject, 80),
      description: safeStr(card.description, 300),
      assignedDate: safeDateKey(card.assignedDate, true),
      dueDate: safeDateKey(card.dueDate, true),
    };
  }

  if (
    card.kind === 'mention' &&
    VALID_ID_RE.test(card.sourceId) &&
    (card.sourceType === 'post' ||
      card.sourceType === 'task' ||
      card.sourceType === 'comment')
  ) {
    return {
      kind: 'mention',
      targetAccountId: card.targetAccountId,
      displayName: safeStr(card.displayName, 60),
      handle: safeStr(card.handle, 40),
      sourceType: card.sourceType,
      sourceId: card.sourceId,
      excerpt: safeStr(card.excerpt, 240),
    };
  }

  if (
    card.kind === 'news' &&
    (card.source === 'council' || card.source === 'school' || card.source === 'pr')
  ) {
    const safeUrl =
      typeof card.url === 'string' && /^https?:\/\//i.test(card.url.trim())
        ? card.url.trim().slice(0, 500)
        : '';
    const rawImg = typeof card.imageUrl === 'string' ? card.imageUrl.trim() : '';
    const safeImg =
      rawImg &&
      rawImg.length <= 1500 &&
      /^(\/api\/news-image\?|https?:\/\/)/i.test(rawImg)
        ? rawImg
        : null;
    if (!safeUrl) return null;
    return {
      kind: 'news',
      targetAccountId: card.targetAccountId,
      newsId: safeStr(card.newsId, 160),
      source: card.source,
      sourceLabel: safeStr(card.sourceLabel, 60),
      title: safeStr(card.title, 180),
      summary: safeStr(card.summary, 300),
      url: safeUrl,
      imageUrl: safeImg,
      dateIso: safeIso(card.dateIso),
      isVideo: Boolean(card.isVideo),
    };
  }

  if (
    card.kind === 'knowledge' &&
    VALID_ID_RE.test(card.knowledgeId) &&
    (card.category === 'camp' ||
      card.category === 'exam' ||
      card.category === 'community') &&
    (card.subType === 'camp' || card.subType === 'exam')
  ) {
    return {
      kind: 'knowledge',
      targetAccountId: card.targetAccountId,
      displayName: safeStr(card.displayName, 60),
      handle: safeStr(card.handle, 40),
      knowledgeId: card.knowledgeId,
      category: card.category,
      subType: card.subType,
      title: safeStr(card.title, 200),
      description: safeStr(card.description, 300),
      studyTrack: safeStr(card.studyTrack, 120),
      applyPeriod: safeStr(card.applyPeriod, 120),
      createdAt: safeIso(card.createdAt),
    };
  }

  return null;
}

export async function deleteDirectMessageFromCloud(
  messageId: string
): Promise<boolean> {
  if (!VALID_ID_RE.test(messageId)) return false;
  try {
    await deleteDoc(doc(db, 'directMessages', messageId));
    return true;
  } catch (err) {
    logFirestoreError(err, OperationType.DELETE, `directMessages/${messageId}`);
    return false;
  }
}

const VALID_DM_CARD_KINDS = new Set([
  'attendance',
  'profile',
  'stars',
  'nextClass',
  'post',
  'task',
  'mention',
  'news',
  'knowledge',
]);

function sanitizeDmReplyRef(
  reply: DirectMessage['replyTo']
): Record<string, unknown> | null {
  if (!reply || typeof reply !== 'object') return null;
  if (!VALID_ID_RE.test(reply.id) || !VALID_ID_RE.test(reply.senderAccountId)) {
    return null;
  }
  return {
    id: reply.id,
    senderAccountId: reply.senderAccountId,
    senderName: safeStr(reply.senderName, 60),
    text: safeStr(reply.text, 240),
    ...(reply.hasImage ? { hasImage: true } : {}),
    ...(reply.hasFile ? { hasFile: true } : {}),
    ...(reply.hasVoice ? { hasVoice: true } : {}),
    ...(reply.sharedCardKind && VALID_DM_CARD_KINDS.has(reply.sharedCardKind)
      ? { sharedCardKind: reply.sharedCardKind }
      : {}),
  };
}

export async function pushDirectMessageToCloud(
  msg: DirectMessage
): Promise<boolean> {
  if (
    !VALID_ID_RE.test(msg.id) ||
    !VALID_ID_RE.test(msg.senderAccountId) ||
    !VALID_ID_RE.test(msg.recipientAccountId) ||
    msg.senderAccountId === msg.recipientAccountId
  ) {
    return false;
  }

  const imageDataUrl = safeImageDataUrl(msg.imageDataUrl, 700_000);
  const fileAttachment =
    msg.fileAttachment &&
    typeof msg.fileAttachment.name === 'string' &&
    isSafeAttachmentDataUrl(msg.fileAttachment.dataUrl)
      ? {
          name: safeStr(msg.fileAttachment.name, 200),
          mimeType: safeStr(msg.fileAttachment.mimeType, 120) || 'application/octet-stream',
          size: Math.min(600_000, Math.max(0, Math.round(msg.fileAttachment.size || 0))),
          dataUrl: msg.fileAttachment.dataUrl,
        }
      : null;

  const voiceAttachment =
    msg.voiceAttachment &&
    typeof msg.voiceAttachment.dataUrl === 'string' &&
    msg.voiceAttachment.dataUrl.startsWith('data:audio/') &&
    msg.voiceAttachment.dataUrl.length <= 720_000
      ? {
          mimeType: safeStr(msg.voiceAttachment.mimeType, 100) || 'audio/webm',
          durationSec: Math.min(
            120,
            Math.max(0, Math.round(msg.voiceAttachment.durationSec || 0))
          ),
          dataUrl: msg.voiceAttachment.dataUrl,
        }
      : null;

  const sharedCard = sanitizeDmSharedCard(msg.sharedCard);
  const safeThreadId = safeStr(msg.threadId, 260);
  const rawText = safeStr(msg.text, 2000);
  const encryptedText = msg.isSystem
    ? rawText
    : safeStr(await encryptDmText(safeThreadId, rawText), 12000);
  const replyTo = sanitizeDmReplyRef(msg.replyTo);
  const encryptedReplyTo = replyTo
    ? {
        ...replyTo,
        text: safeStr(
          await encryptDmText(safeThreadId, String(replyTo.text ?? '').slice(0, 240)),
          1200
        ),
      }
    : null;

  const payload = {
    id: msg.id,
    threadId: safeThreadId,
    senderAccountId: msg.senderAccountId,
    recipientAccountId: msg.recipientAccountId,
    text: encryptedText,
    imageDataUrl,
    imageExpired: Boolean(msg.imageExpired),
    fileAttachment,
    voiceAttachment,
    sharedCard,
    ...(encryptedReplyTo ? { replyTo: encryptedReplyTo } : {}),
    ...(msg.editedAt ? { editedAt: safeIso(msg.editedAt) } : {}),
    reactions: sanitizeReactions(msg.reactions).slice(0, 50),
    readAtMs:
      typeof msg.readAtMs === 'number' && msg.readAtMs > 0
        ? Math.round(msg.readAtMs)
        : null,
    ...(msg.isSystem ? { isSystem: true } : {}),
    createdAt: safeIso(msg.createdAt),
    createdAtMs: Math.round(msg.createdAtMs),
  };

  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return false;
  }

  let timeoutId: number | null = null;
  try {
    const writePromise = setDoc(doc(db, 'directMessages', msg.id), payload).then(
      () => true
    );
    const timeoutPromise = new Promise<boolean>((resolve) => {
      timeoutId = window.setTimeout(() => resolve(false), 8000);
    });
    const ok = await Promise.race([writePromise, timeoutPromise]);
    return ok;
  } catch (err) {
    logFirestoreError(err, OperationType.WRITE, `directMessages/${msg.id}`);
    return false;
  } finally {
    if (timeoutId !== null) window.clearTimeout(timeoutId);
  }
}

export async function updateDirectMessageTextInCloud(
  messageId: string,
  threadId: string,
  newText: string,
  editedAt: string
): Promise<boolean> {
  if (!VALID_ID_RE.test(messageId)) return false;
  const safeThreadId = safeStr(threadId, 260);
  const encryptedText = safeStr(
    await encryptDmText(safeThreadId, safeStr(newText, 2000)),
    12000
  );
  try {
    await updateDoc(doc(db, 'directMessages', messageId), {
      text: encryptedText,
      editedAt: safeIso(editedAt),
    });
    return true;
  } catch (err) {
    logFirestoreError(err, OperationType.UPDATE, `directMessages/${messageId}`);
    return false;
  }
}

export async function markDirectMessagesReadInCloud(
  messageIds: string[],
  readAtMs: number
): Promise<void> {
  if (!Array.isArray(messageIds) || messageIds.length === 0) return;
  const safeMs = Math.round(readAtMs);
  if (!(safeMs > 0)) return;
  await Promise.all(
    messageIds
      .filter((id) => VALID_ID_RE.test(id))
      .map(async (messageId) => {
        try {
          await updateDoc(doc(db, 'directMessages', messageId), {
            readAtMs: safeMs,
          });
        } catch {
          // Non-fatal: will sync next time the user opens the thread online
        }
      })
  );
}

export async function updateDirectMessageReactionsInCloud(
  messageId: string,
  reactions: EmojiReaction[]
): Promise<void> {
  if (!VALID_ID_RE.test(messageId)) return;
  try {
    await updateDoc(doc(db, 'directMessages', messageId), {
      reactions: sanitizeReactions(reactions).slice(0, 50),
    });
  } catch (err) {
    logFirestoreError(err, OperationType.UPDATE, `directMessages/${messageId}`);
  }
}

export async function expireDirectMessageImageInCloud(
  messageId: string
): Promise<void> {
  if (!VALID_ID_RE.test(messageId)) return;
  try {
    await updateDoc(doc(db, 'directMessages', messageId), {
      imageDataUrl: null,
      imageExpired: true,
    });
  } catch {
    // Server rules enforce the 3-day window; ignore if not yet expired or offline
  }
}

/* -------------------- School Holidays Cloud API -------------------- */

function sanitizeSchoolHolidayForCloud(
  rule: SchoolHolidayRule
): Record<string, unknown> | null {
  if (!VALID_ID_RE.test(rule.id) || !VALID_ID_RE.test(rule.createdByAccountId)) {
    return null;
  }
  const dateKey = safeDateKey(rule.dateKey, false);
  const mode = rule.mode === 'show' ? 'show' : 'hide';
  const scope =
    rule.scope === 'grade' || rule.scope === 'room' ? rule.scope : 'all';
  const targets =
    scope === 'all'
      ? []
      : Array.isArray(rule.targets)
        ? Array.from(
            new Set(
              rule.targets
                .filter((t): t is string => typeof t === 'string')
                .map((t) => t.trim().slice(0, 20))
                .filter(Boolean)
            )
          ).slice(0, 100)
        : [];
  if (scope !== 'all' && targets.length === 0) return null;

  return {
    id: rule.id,
    dateKey,
    mode,
    scope,
    targets,
    title: safeStr(rule.title, 120).trim(),
    createdByAccountId: rule.createdByAccountId,
    createdAt: safeIso(rule.createdAt),
    updatedAt: safeIso(rule.updatedAt),
  };
}

export async function pushSchoolHolidayToCloud(rule: SchoolHolidayRule): Promise<void> {
  const payload = sanitizeSchoolHolidayForCloud(rule);
  if (!payload) return;
  try {
    await setDoc(doc(db, 'schoolHolidays', rule.id), payload);
  } catch (err) {
    logFirestoreError(err, OperationType.WRITE, `schoolHolidays/${rule.id}`);
  }
}

export async function deleteSchoolHolidayFromCloud(holidayId: string): Promise<void> {
  if (!VALID_ID_RE.test(holidayId)) return;
  try {
    await deleteDoc(doc(db, 'schoolHolidays', holidayId));
  } catch (err) {
    logFirestoreError(err, OperationType.DELETE, `schoolHolidays/${holidayId}`);
  }
}

/* -------------------- Follows & Blocks Cloud API -------------------- */

export async function pushFollowToCloud(edge: FollowEdge): Promise<boolean> {
  if (
    !VALID_ID_RE.test(edge.id) ||
    !VALID_ID_RE.test(edge.followerId) ||
    !VALID_ID_RE.test(edge.followingId) ||
    edge.followerId === edge.followingId
  ) {
    return false;
  }
  try {
    await setDoc(doc(db, 'follows', edge.id), {
      id: edge.id,
      followerId: edge.followerId,
      followingId: edge.followingId,
      createdAt: safeIso(edge.createdAt),
    });
    return true;
  } catch (err) {
    logFirestoreError(err, OperationType.WRITE, `follows/${edge.id}`);
    return false;
  }
}

export async function deleteFollowFromCloud(followId: string): Promise<boolean> {
  if (!VALID_ID_RE.test(followId)) return false;
  try {
    await deleteDoc(doc(db, 'follows', followId));
    return true;
  } catch (err) {
    logFirestoreError(err, OperationType.DELETE, `follows/${followId}`);
    return false;
  }
}

export async function pushBlockToCloud(edge: BlockEdge): Promise<boolean> {
  if (
    !VALID_ID_RE.test(edge.id) ||
    !VALID_ID_RE.test(edge.blockerId) ||
    !VALID_ID_RE.test(edge.blockedId) ||
    edge.blockerId === edge.blockedId
  ) {
    return false;
  }
  try {
    await setDoc(doc(db, 'blocks', edge.id), {
      id: edge.id,
      blockerId: edge.blockerId,
      blockedId: edge.blockedId,
      createdAt: safeIso(edge.createdAt),
    });
    return true;
  } catch (err) {
    logFirestoreError(err, OperationType.WRITE, `blocks/${edge.id}`);
    return false;
  }
}

export async function deleteBlockFromCloud(blockId: string): Promise<boolean> {
  if (!VALID_ID_RE.test(blockId)) return false;
  try {
    await deleteDoc(doc(db, 'blocks', blockId));
    return true;
  } catch (err) {
    logFirestoreError(err, OperationType.DELETE, `blocks/${blockId}`);
    return false;
  }
}

/* -------------------- Knowledge (Camp / Exam / Community) Cloud API -------------------- */

const VALID_KNOWLEDGE_CATEGORIES = new Set(['camp', 'exam', 'community']);
const VALID_KNOWLEDGE_SUBTYPES = new Set(['camp', 'exam']);
const VALID_KNOWLEDGE_SECTORS = new Set(['public', 'private', 'other']);

function sanitizeKnowledgeForCloud(item: KnowledgeItem): Record<string, unknown> | null {
  if (!VALID_ID_RE.test(item.id) || !VALID_ID_RE.test(item.authorAccountId)) {
    return null;
  }
  const title = safeStr(item.title, 200).trim();
  const authorHandle = safeStr(item.authorHandle, 40).trim();
  if (!title || !authorHandle) return null;
  const category = VALID_KNOWLEDGE_CATEGORIES.has(item.category) ? item.category : 'community';
  const subType = VALID_KNOWLEDGE_SUBTYPES.has(item.subType) ? item.subType : 'camp';

  const payload: Record<string, unknown> = {
    id: item.id,
    category,
    subType,
    title,
    description: safeStr(item.description, 4000),
    authorHandle,
    authorAccountId: item.authorAccountId,
    tags: Array.isArray(item.tags)
      ? item.tags
          .filter((t): t is string => typeof t === 'string')
          .map((t) => t.trim().slice(0, 60))
          .filter(Boolean)
          .slice(0, 20)
      : [],
    likedBy: Array.isArray(item.likedBy)
      ? Array.from(new Set(item.likedBy.filter((x): x is string => typeof x === 'string'))).slice(0, 500)
      : [],
    createdAt: safeIso(item.createdAt),
  };

  if (typeof item.studyTrack === 'string' && item.studyTrack.trim()) {
    payload.studyTrack = safeStr(item.studyTrack.trim(), 200);
  }
  if (typeof item.link === 'string' && item.link.trim()) {
    payload.link = safeStr(item.link.trim(), 500);
  }
  if (typeof item.applyPeriod === 'string' && item.applyPeriod.trim()) {
    payload.applyPeriod = safeStr(item.applyPeriod.trim(), 120);
  }
  if (typeof item.announceDate === 'string' && item.announceDate.trim()) {
    payload.announceDate = safeStr(item.announceDate.trim(), 120);
  }
  if (item.sector && VALID_KNOWLEDGE_SECTORS.has(item.sector)) {
    payload.sector = item.sector;
  }
  if (Array.isArray(item.images) && item.images.length > 0) {
    const safeImages = item.images
      .map((img) => safeImageDataUrl(img, 145_000))
      .filter((img): img is string => Boolean(img))
      .slice(0, 5);
    if (safeImages.length > 0) {
      payload.images = safeImages;
    }
  }

  return payload;
}

export async function pushKnowledgeToCloud(item: KnowledgeItem): Promise<boolean> {
  const payload = sanitizeKnowledgeForCloud(item);
  if (!payload) return false;
  try {
    await setDoc(doc(db, 'knowledge', item.id), payload);
    return true;
  } catch (err) {
    logFirestoreError(err, OperationType.WRITE, `knowledge/${item.id}`);
    return false;
  }
}

export async function updateKnowledgeLikesInCloud(
  itemId: string,
  likedBy: string[]
): Promise<boolean> {
  if (!VALID_ID_RE.test(itemId)) return false;
  try {
    await updateDoc(doc(db, 'knowledge', itemId), {
      likedBy: Array.from(new Set(likedBy.filter((x) => typeof x === 'string'))).slice(0, 500),
    });
    return true;
  } catch (err) {
    logFirestoreError(err, OperationType.UPDATE, `knowledge/${itemId}`);
    return false;
  }
}

export async function deleteKnowledgeFromCloud(itemId: string): Promise<boolean> {
  if (!VALID_ID_RE.test(itemId)) return false;
  try {
    await deleteDoc(doc(db, 'knowledge', itemId));
    return true;
  } catch (err) {
    logFirestoreError(err, OperationType.DELETE, `knowledge/${itemId}`);
    return false;
  }
}

export async function getKnowledgeSeedFlagFromCloud(): Promise<boolean> {
  try {
    const snap = await getDoc(doc(db, 'appMeta', 'knowledge_seed'));
    return snap.exists();
  } catch (err) {
    logFirestoreError(err, OperationType.GET, 'appMeta/knowledge_seed');
    return true; // Fail safe: do not overwrite cloud data on transient read error
  }
}

export async function setKnowledgeSeedFlagInCloud(): Promise<boolean> {
  try {
    await setDoc(doc(db, 'appMeta', 'knowledge_seed'), {
      seeded: true,
      seededAt: new Date().toISOString(),
    });
    return true;
  } catch (err) {
    logFirestoreError(err, OperationType.WRITE, 'appMeta/knowledge_seed');
    return false;
  }
}

/* -------------------- Announcements Cloud API -------------------- */

const VALID_ANNOUNCEMENT_HANDLES = new Set([
  'benchamarachuthit',
  'studentcouncil',
  'publicrelations',
]);

function sanitizeAnnouncementForCloud(item: AnnouncementItem): Record<string, unknown> | null {
  if (!VALID_ID_RE.test(item.id) || !VALID_ID_RE.test(item.authorAccountId)) {
    return null;
  }
  const title = safeStr(item.title, 140).trim();
  const handle = safeStr(item.authorHandle, 40).trim().toLowerCase();
  if (!title || !VALID_ANNOUNCEMENT_HANDLES.has(handle)) return null;
  const authorDisplayName = safeStr(item.authorDisplayName, 60).trim() || `@${handle}`;
  return {
    id: item.id,
    title,
    body: safeStr(item.body, 1000),
    authorHandle: handle,
    authorDisplayName,
    authorAccountId: item.authorAccountId,
    createdAt: safeIso(item.createdAt),
    updatedAt: safeIso(item.updatedAt),
  };
}

export async function pushAnnouncementToCloud(item: AnnouncementItem): Promise<boolean> {
  const payload = sanitizeAnnouncementForCloud(item);
  if (!payload) return false;
  try {
    await setDoc(doc(db, 'announcements', item.id), payload);
    return true;
  } catch (err) {
    logFirestoreError(err, OperationType.WRITE, `announcements/${item.id}`);
    return false;
  }
}

export async function deleteAnnouncementFromCloud(id: string): Promise<boolean> {
  if (!VALID_ID_RE.test(id)) return false;
  try {
    await deleteDoc(doc(db, 'announcements', id));
    return true;
  } catch (err) {
    logFirestoreError(err, OperationType.DELETE, `announcements/${id}`);
    return false;
  }
}

/* -------------------- Real-Time Sync Subscriptions -------------------- */

export interface GlobalSyncHandlers {
  onAccounts: (accounts: BenchamaAccount[]) => void;
  onAttendance: (records: AttendanceRecord[]) => void;
  onTasks: (tasks: TaskItem[]) => void;
  onPosts: (posts: DiscussionPost[]) => void;
  onProfileStars?: (stars: ProfileStarEvent[]) => void;
  onDirectMessages?: (messages: DirectMessage[]) => void;
  onSchoolHolidays?: (rules: SchoolHolidayRule[]) => void;
  onFollows?: (follows: FollowEdge[]) => void;
  onBlocks?: (blocks: BlockEdge[]) => void;
  onKnowledge?: (items: KnowledgeItem[]) => void;
  onAnnouncements?: (items: AnnouncementItem[]) => void;
}

export function subscribeGlobalCloudSync(handlers: GlobalSyncHandlers): () => void {
  void testFirestoreConnection();

  const unsubAccounts = onSnapshot(
    query(collection(db, 'accounts'), orderBy('updatedAt', 'desc'), limit(200)),
    (snapshot) => {
      const list = snapshot.docs.map((d) => d.data() as BenchamaAccount);
      handlers.onAccounts(list);
    },
    (err) => logFirestoreError(err, OperationType.LIST, 'accounts')
  );

  const unsubAttendance = onSnapshot(
    query(collection(db, 'attendance'), orderBy('updatedAt', 'desc'), limit(500)),
    (snapshot) => {
      const list = snapshot.docs.map((d) => d.data() as AttendanceRecord);
      handlers.onAttendance(list);
    },
    (err) => logFirestoreError(err, OperationType.LIST, 'attendance')
  );

  const unsubTasks = onSnapshot(
    query(collection(db, 'tasks'), orderBy('createdAt', 'desc'), limit(200)),
    (snapshot) => {
      const list = snapshot.docs.map((d) => d.data() as TaskItem);
      handlers.onTasks(list);
    },
    (err) => logFirestoreError(err, OperationType.LIST, 'tasks')
  );

  const unsubPosts = onSnapshot(
    query(collection(db, 'posts'), orderBy('createdAt', 'desc'), limit(200)),
    (snapshot) => {
      const list = snapshot.docs.map((d) => d.data() as DiscussionPost);
      handlers.onPosts(list);
    },
    (err) => logFirestoreError(err, OperationType.LIST, 'posts')
  );

  const unsubStars = handlers.onProfileStars
    ? onSnapshot(
        query(collection(db, 'profileStars'), orderBy('createdAtMs', 'desc'), limit(1000)),
        (snapshot) => {
          const list = snapshot.docs.map((d) => d.data() as ProfileStarEvent);
          handlers.onProfileStars?.(list);
        },
        (err) => logFirestoreError(err, OperationType.LIST, 'profileStars')
      )
    : () => {};

  const unsubDms = handlers.onDirectMessages
    ? onSnapshot(
        query(collection(db, 'directMessages'), orderBy('createdAtMs', 'desc'), limit(500)),
        (snapshot) => {
          const rawList = snapshot.docs.map((d) => d.data() as DirectMessage);
          void Promise.all(
            rawList.map(async (m) => {
              if (!m || typeof m.threadId !== 'string') return m;
              const decryptedText =
                typeof m.text === 'string'
                  ? await decryptDmText(m.threadId, m.text)
                  : m.text;
              const decryptedReply =
                m.replyTo && typeof m.replyTo.text === 'string'
                  ? {
                      ...m.replyTo,
                      text: await decryptDmText(m.threadId, m.replyTo.text),
                    }
                  : m.replyTo;
              return {
                ...m,
                text: decryptedText,
                ...(decryptedReply !== undefined ? { replyTo: decryptedReply } : {}),
              };
            })
          ).then((decrypted) => {
            handlers.onDirectMessages?.(decrypted);
          });
        },
        (err) => logFirestoreError(err, OperationType.LIST, 'directMessages')
      )
    : () => {};

  const unsubHolidays = handlers.onSchoolHolidays
    ? onSnapshot(
        query(collection(db, 'schoolHolidays'), orderBy('dateKey', 'desc'), limit(200)),
        (snapshot) => {
          const list = snapshot.docs.map((d) => d.data() as SchoolHolidayRule);
          handlers.onSchoolHolidays?.(list);
        },
        (err) => logFirestoreError(err, OperationType.LIST, 'schoolHolidays')
      )
    : () => {};

  const unsubFollows = handlers.onFollows
    ? onSnapshot(
        query(collection(db, 'follows'), orderBy('createdAt', 'desc'), limit(1000)),
        (snapshot) => {
          const list = snapshot.docs.map((d) => d.data() as FollowEdge);
          handlers.onFollows?.(list);
        },
        (err) => logFirestoreError(err, OperationType.LIST, 'follows')
      )
    : () => {};

  const unsubBlocks = handlers.onBlocks
    ? onSnapshot(
        query(collection(db, 'blocks'), orderBy('createdAt', 'desc'), limit(1000)),
        (snapshot) => {
          const list = snapshot.docs.map((d) => d.data() as BlockEdge);
          handlers.onBlocks?.(list);
        },
        (err) => logFirestoreError(err, OperationType.LIST, 'blocks')
      )
    : () => {};

  const unsubKnowledge = handlers.onKnowledge
    ? onSnapshot(
        query(collection(db, 'knowledge'), orderBy('createdAt', 'desc'), limit(300)),
        (snapshot) => {
          const list = snapshot.docs.map((d) => d.data() as KnowledgeItem);
          handlers.onKnowledge?.(list);
        },
        (err) => logFirestoreError(err, OperationType.LIST, 'knowledge')
      )
    : () => {};

  const unsubAnnouncements = handlers.onAnnouncements
    ? onSnapshot(
        query(collection(db, 'announcements'), orderBy('createdAt', 'desc'), limit(100)),
        (snapshot) => {
          const list = snapshot.docs.map((d) => d.data() as AnnouncementItem);
          handlers.onAnnouncements?.(list);
        },
        (err) => logFirestoreError(err, OperationType.LIST, 'announcements')
      )
    : () => {};

  return () => {
    unsubAccounts();
    unsubAttendance();
    unsubTasks();
    unsubPosts();
    unsubStars();
    unsubDms();
    unsubHolidays();
    unsubFollows();
    unsubBlocks();
    unsubKnowledge();
    unsubAnnouncements();
  };
}

export interface AccountSyncHandlers {
  onAccount?: (account: BenchamaAccount) => void;
  onAccountDeleted?: () => void;
  onSchedules: (schedules: AccountSchedules) => void;
  onReactionPrefs: (prefs: UserReactionPrefs) => void;
}

export function subscribeAccountCloudSync(
  accountId: string,
  handlers: AccountSyncHandlers
): () => void {
  if (!VALID_ID_RE.test(accountId)) return () => {};

  const unsubAccount = handlers.onAccount
    ? onSnapshot(
        doc(db, 'accounts', accountId),
        (snapshot) => {
          if (!snapshot.exists()) return;
          const acc = snapshot.data() as BenchamaAccount;
          if (acc.deletedAt) {
            handlers.onAccountDeleted?.();
            return;
          }
          handlers.onAccount?.(acc);
        },
        (err) => logFirestoreError(err, OperationType.GET, `accounts/${accountId}`)
      )
    : () => {};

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
    unsubAccount();
    unsubSchedules();
    unsubPrefs();
  };
}
