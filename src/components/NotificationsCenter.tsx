import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type MouseEvent,
  type ReactNode,
} from 'react';
import {
  AlertCircle,
  AtSign,
  Bell,
  Check,
  CheckCheck,
  CheckCircle2,
  ChevronLeft,
  ClipboardList,
  List,
  MessageCircle,
  MessageSquare,
  MoreHorizontal,
  Settings,
  SmilePlus,
  Star,
  Trash2,
  User,
  X,
} from './AppIcons';
import {
  isModeratorAccount,
  listAllAccounts,
  normalizeHandleKey,
  subscribeAccountsUpdated,
  type BenchamaAccount,
} from '../lib/benchamaAuth';
import { formatThaiDateTimeShort, listTasks } from '../lib/benchamaData';
import { listPosts } from '../lib/benchamaDiscussion';
import {
  getDmDisplayName,
  getDmPreviewText,
  isDmMessageUnreadFor,
  listAllDirectMessages,
  markDmThreadRead,
  readLastReadMap,
} from '../lib/benchamaDm';
import { DATA_EVENTS } from '../lib/benchamaEvents';
import { useAppLanguage } from '../lib/benchamaI18n';
import {
  getNotificationPrefs,
  saveNotificationPrefs,
  subscribeNotificationPrefs,
  type NotificationPreferences,
} from '../lib/benchamaNotificationPrefs';
import { listAllProfileStars } from '../lib/benchamaStars';
import { getFollowersList } from '../lib/benchamaSocial';
import { useProfilePreview } from './ProfilePreviewContext';
import { stripRichTextTags } from './RichTextTools';
import { SharedContentDetailView } from './SharedContentDetailView';
import { ViewportPortal } from './ViewportPortal';

export interface NotificationItem {
  id: string;
  kind: 'dm' | 'mention' | 'comment' | 'star' | 'reaction' | 'task-done' | 'warning' | 'follow';
  title: string;
  body: string;
  createdAtMs: number;
  createdAtIso: string;
  actorAvatar: string | null;
  emojiBadge?: string;
  unread: boolean;
  peerAccountId?: string;
  profileAccountId?: string;
  sourceType?: 'post' | 'task';
  sourceId?: string;
  navigateToOwnProfile?: boolean;
}

interface NotificationsContextValue {
  unreadCount: number;
  hasUnseen: boolean;
  openNotifications: () => void;
}

const NotificationsContext = createContext<NotificationsContextValue>({
  unreadCount: 0,
  hasUnseen: false,
  openNotifications: () => undefined,
});

export function useNotifications() {
  return useContext(NotificationsContext);
}

const NOTIF_READ_OVERRIDES_PREFIX = 'benchamaid_notif_overrides_v2_';

interface NotifStateRecord {
  readIds: string[];
  deletedIds: string[];
  seenIds: string[];
  lastSeenAtMs?: number;
}

function readNotifState(accountId: string): NotifStateRecord {
  try {
    const raw = localStorage.getItem(`${NOTIF_READ_OVERRIDES_PREFIX}${accountId}`);
    if (!raw) return { readIds: [], deletedIds: [], seenIds: [] };
    const parsed = JSON.parse(raw);
    return {
      readIds: Array.isArray(parsed.readIds) ? parsed.readIds : [],
      deletedIds: Array.isArray(parsed.deletedIds) ? parsed.deletedIds : [],
      seenIds: Array.isArray(parsed.seenIds) ? parsed.seenIds : [],
      lastSeenAtMs: typeof parsed.lastSeenAtMs === 'number' ? parsed.lastSeenAtMs : undefined,
    };
  } catch {
    return { readIds: [], deletedIds: [], seenIds: [] };
  }
}

function writeNotifState(accountId: string, state: NotifStateRecord): void {
  try {
    localStorage.setItem(
      `${NOTIF_READ_OVERRIDES_PREFIX}${accountId}`,
      JSON.stringify(state)
    );
  } catch {
    // ignore
  }
}

interface NotificationsProviderProps {
  account: BenchamaAccount;
  onOpenDm: (peerAccountId: string) => void;
  onOpenDmFromNotification?: (peerAccountId: string) => void;
  onOpenOwnProfile?: () => void;
  onOpenNotificationSettings?: () => void;
  reopenNonce?: number;
  closeNonce?: number;
  children: ReactNode;
}

type PanelMode = 'list' | 'manage';
type NotificationTimeBucket = 'today' | 'yesterday' | 'last7' | 'last30' | 'earlier';
type NotificationFilter = 'all' | NotificationItem['kind'];

const NOTIFICATION_TIME_BUCKETS: ReadonlyArray<{
  id: NotificationTimeBucket;
  label: string;
}> = [
  { id: 'today', label: 'วันนี้' },
  { id: 'yesterday', label: 'เมื่อวาน' },
  { id: 'last7', label: '7 วันที่ผ่านมา' },
  { id: 'last30', label: '30 วันที่ผ่านมา' },
  { id: 'earlier', label: 'ก่อนหน้านี้' },
];

const NOTIFICATION_KIND_ORDER: ReadonlyArray<NotificationItem['kind']> = [
  'dm',
  'mention',
  'comment',
  'reaction',
  'task-done',
  'star',
  'follow',
  'warning',
];

const NOTIFICATION_KIND_LABELS: Record<NotificationItem['kind'], string> = {
  dm: 'ข้อความ',
  mention: 'แท็กชื่อ',
  comment: 'ความคิดเห็น',
  reaction: 'ถูกใจ',
  'task-done': 'งาน',
  star: 'ดาว',
  follow: 'ติดตาม',
  warning: 'คำเตือน',
};

function getNotificationTimeBucket(
  createdAtMs: number,
  boundaries: {
    startOfToday: number;
    startOfYesterday: number;
    startOfLast7: number;
    startOfLast30: number;
  }
): NotificationTimeBucket {
  if (createdAtMs >= boundaries.startOfToday) return 'today';
  if (createdAtMs >= boundaries.startOfYesterday) return 'yesterday';
  if (createdAtMs >= boundaries.startOfLast7) return 'last7';
  if (createdAtMs >= boundaries.startOfLast30) return 'last30';
  return 'earlier';
}

function getLocalDayBoundaries(now = new Date()) {
  const y = now.getFullYear();
  const m = now.getMonth();
  const d = now.getDate();
  return {
    startOfToday: new Date(y, m, d).getTime(),
    startOfYesterday: new Date(y, m, d - 1).getTime(),
    startOfLast7: new Date(y, m, d - 6).getTime(),
    startOfLast30: new Date(y, m, d - 29).getTime(),
  };
}

export function NotificationsProvider({
  account,
  onOpenDm,
  onOpenDmFromNotification,
  onOpenOwnProfile,
  onOpenNotificationSettings,
  reopenNonce = 0,
  closeNonce = 0,
  children,
}: NotificationsProviderProps) {
  const { openProfile } = useProfilePreview();
  const [open, setOpen] = useState(false);
  const [panelMode, setPanelMode] = useState<PanelMode>('list');
  const [version, setVersion] = useState(0);
  const [notifState, setNotifState] = useState<NotifStateRecord>(() =>
    readNotifState(account.id)
  );
  const [prefs, setPrefs] = useState<NotificationPreferences>(() =>
    getNotificationPrefs(account.id)
  );
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [detailTarget, setDetailTarget] = useState<{
    kind: 'post' | 'task';
    id: string;
  } | null>(null);
  const [actionMenuId, setActionMenuId] = useState<string | null>(null);
  const [activeFilter, setActiveFilter] = useState<NotificationFilter>('all');

  useEffect(() => {
    setNotifState(readNotifState(account.id));
    setPrefs(getNotificationPrefs(account.id));
    setSelectedIds([]);
    return subscribeNotificationPrefs(account.id, setPrefs);
  }, [account.id]);

  useEffect(() => {
    let timer: number | null = null;
    const bump = () => {
      if (timer !== null) return;
      timer = window.setTimeout(() => {
        timer = null;
        setVersion((v) => v + 1);
      }, 120);
    };
    const unsubAcc = subscribeAccountsUpdated(bump);
    window.addEventListener(DATA_EVENTS.directMessages, bump);
    window.addEventListener(DATA_EVENTS.posts, bump);
    window.addEventListener(DATA_EVENTS.tasks, bump);
    window.addEventListener(DATA_EVENTS.profileStars, bump);
    window.addEventListener(DATA_EVENTS.follows, bump);
    return () => {
      if (timer !== null) window.clearTimeout(timer);
      unsubAcc();
      window.removeEventListener(DATA_EVENTS.directMessages, bump);
      window.removeEventListener(DATA_EVENTS.posts, bump);
      window.removeEventListener(DATA_EVENTS.tasks, bump);
      window.removeEventListener(DATA_EVENTS.profileStars, bump);
      window.removeEventListener(DATA_EVENTS.follows, bump);
    };
  }, []);

  const items = useMemo<NotificationItem[]>(() => {
    void version;
    if (!prefs.enabled) return [];

    const accounts = listAllAccounts();
    const byId = new Map<string, BenchamaAccount>();
    for (const a of accounts) byId.set(a.id, a);

    const handleLower = account.handle.toLowerCase();
    const mentionNeedle = `@${handleLower}`;
    const list: NotificationItem[] = [];
    const readSet = new Set(notifState.readIds);
    const deletedSet = new Set(notifState.deletedIds);

    // 1. Unread DM messages (latest per sender)
    if (prefs.dms) {
      const readMap = readLastReadMap(account.id);
      const dmLatestBySender = new Map<
        string,
        { createdAtMs: number; createdAt: string; body: string }
      >();
      for (const msg of listAllDirectMessages()) {
        if (!isDmMessageUnreadFor(msg, account.id, readMap)) continue;
        if (msg.sharedCard?.kind === 'mention') continue;
        const prev = dmLatestBySender.get(msg.senderAccountId);
        if (!prev || msg.createdAtMs > prev.createdAtMs) {
          dmLatestBySender.set(msg.senderAccountId, {
            createdAtMs: msg.createdAtMs,
            createdAt: msg.createdAt,
            body: getDmPreviewText(msg) || 'ส่งข้อความถึงคุณ',
          });
        }
      }
      for (const [senderId, info] of dmLatestBySender.entries()) {
        const actor = byId.get(senderId);
        const id = `dm-${senderId}-${info.createdAtMs}`;
        if (deletedSet.has(id)) continue;
        list.push({
          id,
          kind: 'dm',
          title: `ข้อความใหม่จาก ${getDmDisplayName(account.id, actor)}`,
          body: info.body,
          createdAtMs: info.createdAtMs,
          createdAtIso: info.createdAt,
          actorAvatar: actor?.profile.avatarDataUrl ?? null,
          unread: !readSet.has(id),
          peerAccountId: senderId,
        });
      }
    }

    // 2. Stars received -> clicking navigates to own profile
    if (prefs.stars) {
      for (const ev of listAllProfileStars()) {
        if (ev.targetAccountId !== account.id) continue;
        const id = `star-${ev.id}`;
        if (deletedSet.has(id)) continue;
        const actor = byId.get(ev.fromAccountId);
        const name = actor?.profile.displayName || actor?.handle || 'เพื่อน';
        list.push({
          id,
          kind: 'star',
          title: `${name} ให้ดาวคุณ`,
          body: 'แตะเพื่อเปิดดูโปรไฟล์ของคุณ',
          createdAtMs: ev.createdAtMs,
          createdAtIso: ev.createdAt,
          actorAvatar: actor?.profile.avatarDataUrl ?? null,
          unread: !readSet.has(id),
          navigateToOwnProfile: true,
        });
      }
    }

    // 3. Posts: mentions, comments (live-synced so deleted comments remove notif), reactions
    for (const post of listPosts()) {
      const postMs = Date.parse(post.createdAt) || 0;
      const postSnippet = stripRichTextTags(post.text).trim().slice(0, 90);

      if (
        prefs.mentions &&
        post.createdByAccountId !== account.id &&
        post.text.toLowerCase().includes(mentionNeedle)
      ) {
        const id = `mention-post-${post.id}`;
        if (!deletedSet.has(id)) {
          const actor = byId.get(post.createdByAccountId);
          const name = actor?.profile.displayName || actor?.handle || 'เพื่อน';
          list.push({
            id,
            kind: 'mention',
            title: `${name} แท็กคุณในโพสต์`,
            body: postSnippet || 'แตะเพื่อเปิดดูโพสต์',
            createdAtMs: postMs,
            createdAtIso: post.createdAt,
            actorAvatar: actor?.profile.avatarDataUrl ?? null,
            unread: !readSet.has(id),
            sourceType: 'post',
            sourceId: post.id,
          });
        }
      }

      if (prefs.reactions && post.createdByAccountId === account.id) {
        for (const r of post.reactions ?? []) {
          if (r.accountId === account.id) continue;
          const rMs = Date.parse(r.createdAt) || postMs;
          const id = `react-post-${post.id}-${r.accountId}-${r.emoji}`;
          if (deletedSet.has(id)) continue;
          const actor = byId.get(r.accountId);
          const name = actor?.profile.displayName || actor?.handle || 'เพื่อน';
          list.push({
            id,
            kind: 'reaction',
            title: `${name} กด ${r.emoji} ให้โพสต์ของคุณ`,
            body: postSnippet || 'แตะเพื่อเปิดดูโพสต์',
            createdAtMs: rMs,
            createdAtIso: r.createdAt || post.createdAt,
            actorAvatar: actor?.profile.avatarDataUrl ?? null,
            emojiBadge: r.emoji,
            unread: !readSet.has(id),
            sourceType: 'post',
            sourceId: post.id,
          });
        }
      }

      for (const c of post.comments) {
        if (c.hidden || c.accountId === account.id) continue;
        const mentionsMe = c.text.toLowerCase().includes(mentionNeedle);
        const isReplyToMe = c.replyTo?.accountId === account.id;
        const isOnMyPost = post.createdByAccountId === account.id;
        if (mentionsMe) {
          if (!prefs.mentions) continue;
        } else if (isReplyToMe || isOnMyPost) {
          if (!prefs.comments) continue;
        } else {
          continue;
        }
        const id = `cmt-post-${c.id}`;
        if (deletedSet.has(id)) continue;
        const cMs = Date.parse(c.createdAt) || 0;
        const actor = byId.get(c.accountId);
        const name = actor?.profile.displayName || actor?.handle || 'เพื่อน';
        const cleanComment = stripRichTextTags(c.text).trim();
        list.push({
          id,
          kind: mentionsMe ? 'mention' : 'comment',
          title: mentionsMe
            ? `${name} แท็กคุณในความคิดเห็น`
            : isReplyToMe
              ? `${name} ตอบกลับความคิดเห็นของคุณ`
              : `${name} แสดงความคิดเห็นในโพสต์ของคุณ`,
          body:
            cleanComment.slice(0, 120) ||
            (c.imageDataUrl
              ? 'ส่งรูปภาพ'
              : c.fileAttachment
                ? `แนบไฟล์ ${c.fileAttachment.name}`
                : 'แตะเพื่อเปิดดูโพสต์'),
          createdAtMs: cMs,
          createdAtIso: c.createdAt,
          actorAvatar: actor?.profile.avatarDataUrl ?? null,
          unread: !readSet.has(id),
          sourceType: 'post',
          sourceId: post.id,
        });
      }
    }

    // 4. Tasks: mentions, comments (live-synced), reactions, completions
    for (const task of listTasks()) {
      const taskMs = Date.parse(task.createdAt) || 0;

      if (
        prefs.mentions &&
        task.createdByAccountId !== account.id &&
        task.description.toLowerCase().includes(mentionNeedle)
      ) {
        const id = `mention-task-${task.id}`;
        if (!deletedSet.has(id)) {
          const actor = byId.get(task.createdByAccountId);
          const name = actor?.profile.displayName || actor?.handle || 'เพื่อน';
          list.push({
            id,
            kind: 'mention',
            title: `${name} แท็กคุณในงาน ${task.title}`,
            body: stripRichTextTags(task.description).trim().slice(0, 120) || 'แตะเพื่อเปิดดูงาน',
            createdAtMs: taskMs,
            createdAtIso: task.createdAt,
            actorAvatar: actor?.profile.avatarDataUrl ?? null,
            unread: !readSet.has(id),
            sourceType: 'task',
            sourceId: task.id,
          });
        }
      }

      if (prefs.reactions && task.createdByAccountId === account.id) {
        for (const r of task.reactions ?? []) {
          if (r.accountId === account.id) continue;
          const rMs = Date.parse(r.createdAt) || taskMs;
          const id = `react-task-${task.id}-${r.accountId}-${r.emoji}`;
          if (deletedSet.has(id)) continue;
          const actor = byId.get(r.accountId);
          const name = actor?.profile.displayName || actor?.handle || 'เพื่อน';
          list.push({
            id,
            kind: 'reaction',
            title: `${name} กด ${r.emoji} ให้กับงานของคุณ`,
            body: task.title,
            createdAtMs: rMs,
            createdAtIso: r.createdAt || task.createdAt,
            actorAvatar: actor?.profile.avatarDataUrl ?? null,
            emojiBadge: r.emoji,
            unread: !readSet.has(id),
            sourceType: 'task',
            sourceId: task.id,
          });
        }
      }

      if (prefs.tasks && task.createdByAccountId === account.id) {
        for (const comp of task.completions ?? []) {
          if (comp.accountId === account.id) continue;
          const cMs = Date.parse(comp.completedAt) || taskMs;
          const id = `done-task-${task.id}-${comp.accountId}-${comp.completedAt}`;
          if (deletedSet.has(id)) continue;
          const actor = byId.get(comp.accountId);
          const name = actor?.profile.displayName || actor?.handle || 'เพื่อน';
          list.push({
            id,
            kind: 'task-done',
            title: `${name} ทำงานเสร็จแล้ว`,
            body: task.title,
            createdAtMs: cMs,
            createdAtIso: comp.completedAt,
            actorAvatar: actor?.profile.avatarDataUrl ?? null,
            unread: !readSet.has(id),
            sourceType: 'task',
            sourceId: task.id,
          });
        }
      }

      for (const c of task.comments ?? []) {
        if (c.hidden || c.accountId === account.id) continue;
        const mentionsMe = c.text.toLowerCase().includes(mentionNeedle);
        const isReplyToMe = c.replyTo?.accountId === account.id;
        const isOnMyTask = task.createdByAccountId === account.id;
        if (mentionsMe) {
          if (!prefs.mentions) continue;
        } else if (isReplyToMe || isOnMyTask) {
          if (!prefs.comments) continue;
        } else {
          continue;
        }
        const id = `cmt-task-${c.id}`;
        if (deletedSet.has(id)) continue;
        const cMs = Date.parse(c.createdAt) || 0;
        const actor = byId.get(c.accountId);
        const name = actor?.profile.displayName || actor?.handle || 'เพื่อน';
        const cleanComment = stripRichTextTags(c.text).trim();
        list.push({
          id,
          kind: mentionsMe ? 'mention' : 'comment',
          title: mentionsMe
            ? `${name} แท็กคุณในความคิดเห็นงาน`
            : isReplyToMe
              ? `${name} ตอบกลับความคิดเห็นของคุณในงาน ${task.title}`
              : `${name} คอมเมนต์ในงาน ${task.title}`,
          body:
            cleanComment.slice(0, 120) ||
            (c.imageDataUrl
              ? 'ส่งรูปภาพ'
              : c.fileAttachment
                ? `แนบไฟล์ ${c.fileAttachment.name}`
                : 'แตะเพื่อเปิดดูงาน'),
          createdAtMs: cMs,
          createdAtIso: c.createdAt,
          actorAvatar: actor?.profile.avatarDataUrl ?? null,
          unread: !readSet.has(id),
          sourceType: 'task',
          sourceId: task.id,
        });
      }
    }

    // 5. Account warnings from badge managers
    if (Array.isArray(account.profile.warnings)) {
      for (const w of account.profile.warnings) {
        const id = `warning-${w.id}`;
        if (deletedSet.has(id)) continue;
        const wMs = Date.parse(w.givenAt) || Date.now();
        list.push({
          id,
          kind: 'warning',
          title: `บัญชีของคุณได้รับคำเตือนจาก @${w.givenByHandle}`,
          body: w.message,
          createdAtMs: wMs,
          createdAtIso: w.givenAt,
          actorAvatar: null,
          unread: !readSet.has(id),
          navigateToOwnProfile: true,
        });
      }
    }

    // 5b. Warning appeal notifications sent back to the admin who issued the warning
    if (isModeratorAccount(account.handle)) {
      const myHandleKey = normalizeHandleKey(account.handle);
      for (const u of accounts) {
        if (!Array.isArray(u.profile.warnings)) continue;
        for (const w of u.profile.warnings) {
          if (!w.appealReason || !w.appealSubmittedAt) continue;
          if (normalizeHandleKey(w.givenByHandle) !== myHandleKey) continue;
          const id = `warning-appeal-${u.id}-${w.id}-${w.appealSubmittedAt}`;
          if (deletedSet.has(id)) continue;
          const aMs = Date.parse(w.appealSubmittedAt) || Date.now();
          list.push({
            id,
            kind: 'warning',
            title: `@${u.handle} ส่งคำอุทธรณ์คำเตือน`,
            body: w.appealReason,
            createdAtMs: aMs,
            createdAtIso: w.appealSubmittedAt,
            actorAvatar: u.profile.avatarDataUrl ?? null,
            unread: !readSet.has(id),
            profileAccountId: u.id,
          });
        }
      }
    }

    // 6. Follow notifications (tapping opens follower's profile)
    for (const flw of getFollowersList(account.id)) {
      const id = `follow-${flw.id}`;
      if (deletedSet.has(id)) continue;
      const actor = byId.get(flw.followerId);
      if (!actor) continue;
      const fMs = Date.parse(flw.createdAt) || Date.now();
      const name = actor.profile.displayName || actor.handle;
      list.push({
        id,
        kind: 'follow',
        title: `${name} เริ่มติดตามคุณแล้ว`,
        body: 'แตะเพื่อดูโปรไฟล์',
        createdAtMs: fMs,
        createdAtIso: flw.createdAt,
        actorAvatar: actor.profile.avatarDataUrl ?? null,
        unread: !readSet.has(id),
        profileAccountId: actor.id,
      });
    }

    return list.sort((a, b) => b.createdAtMs - a.createdAtMs).slice(0, 80);
  }, [
    account.handle,
    account.id,
    account.profile.warnings,
    notifState.deletedIds,
    notifState.readIds,
    prefs,
    version,
  ]);

  const unreadCount = useMemo(
    () => items.reduce((acc, item) => acc + (item.unread ? 1 : 0), 0),
    [items]
  );

  const hasUnseen = useMemo(() => {
    const lastSeen = notifState.lastSeenAtMs ?? 0;
    return items.some((item) => item.unread && item.createdAtMs > lastSeen);
  }, [items, notifState.lastSeenAtMs]);

  // Clear the bell red dot once the user opens Notifications Center
  useEffect(() => {
    if (!open) return;
    const maxItemMs = items.reduce((max, i) => Math.max(max, i.createdAtMs), 0);
    setNotifState((prev) => {
      if ((prev.lastSeenAtMs ?? 0) >= maxItemMs) return prev;
      const next = { ...prev, lastSeenAtMs: Math.max(maxItemMs, Date.now()) };
      writeNotifState(account.id, next);
      return next;
    });
  }, [account.id, items, open]);

  const kindCounts = useMemo(() => {
    const counts = new Map<NotificationItem['kind'], number>();
    for (const item of items) {
      counts.set(item.kind, (counts.get(item.kind) ?? 0) + 1);
    }
    return counts;
  }, [items]);

  const availableKinds = useMemo(
    () => NOTIFICATION_KIND_ORDER.filter((k) => (kindCounts.get(k) ?? 0) > 0),
    [kindCounts]
  );

  const effectiveFilter: NotificationFilter =
    activeFilter !== 'all' && (kindCounts.get(activeFilter) ?? 0) === 0
      ? 'all'
      : activeFilter;

  const filteredItems = useMemo(
    () =>
      effectiveFilter === 'all'
        ? items
        : items.filter((item) => item.kind === effectiveFilter),
    [effectiveFilter, items]
  );

  const groupedItems = useMemo(() => {
    const boundaries = getLocalDayBoundaries(new Date());
    const buckets = new Map<NotificationTimeBucket, NotificationItem[]>();
    for (const item of filteredItems) {
      const bucketId = getNotificationTimeBucket(item.createdAtMs, boundaries);
      const list = buckets.get(bucketId);
      if (list) {
        list.push(item);
      } else {
        buckets.set(bucketId, [item]);
      }
    }
    return NOTIFICATION_TIME_BUCKETS.map((meta) => ({
      ...meta,
      items: buckets.get(meta.id) ?? [],
    })).filter((group) => group.items.length > 0);
  }, [filteredItems]);

  const validSelectedIds = useMemo(() => {
    if (selectedIds.length === 0) return [];
    const existing = new Set(filteredItems.map((i) => i.id));
    return selectedIds.filter((id) => existing.has(id));
  }, [filteredItems, selectedIds]);

  const allSelected =
    filteredItems.length > 0 && validSelectedIds.length === filteredItems.length;

  const [isClosingOverlay, setIsClosingOverlay] = useState(false);
  const [skipEnterSlide, setSkipEnterSlide] = useState(false);

  const closeOverlay = useCallback(() => {
    setIsClosingOverlay(true);
    window.setTimeout(() => {
      setOpen(false);
      setIsClosingOverlay(false);
      setSkipEnterSlide(false);
      setPanelMode('list');
      setSelectedIds([]);
      setActionMenuId(null);
      setActiveFilter('all');
    }, 200);
  }, []);

  const closeOverlayImmediate = useCallback(() => {
    setIsClosingOverlay(false);
    setSkipEnterSlide(false);
    setOpen(false);
    setPanelMode('list');
    setSelectedIds([]);
    setActionMenuId(null);
    setActiveFilter('all');
  }, []);

  const openNotifications = useCallback(() => {
    setIsClosingOverlay(false);
    setSkipEnterSlide(false);
    setPanelMode('list');
    setSelectedIds([]);
    setActionMenuId(null);
    setActiveFilter('all');
    setOpen(true);
  }, []);

  useEffect(() => {
    if (!reopenNonce) return;
    setIsClosingOverlay(false);
    setSkipEnterSlide(true);
    setPanelMode('list');
    setSelectedIds([]);
    setActionMenuId(null);
    setOpen(true);
  }, [reopenNonce]);

  useEffect(() => {
    if (!closeNonce) return;
    closeOverlayImmediate();
  }, [closeNonce, closeOverlayImmediate]);

  const handleToggleItemRead = useCallback(
    (item: NotificationItem, e: MouseEvent) => {
      e.stopPropagation();
      setActionMenuId(null);
      if (item.unread && item.peerAccountId) {
        markDmThreadRead(account.id, item.peerAccountId);
      }
      setNotifState((prev) => {
        let readIds = [...prev.readIds];
        if (item.unread) {
          if (!readIds.includes(item.id)) readIds.push(item.id);
        } else {
          readIds = readIds.filter((id) => id !== item.id);
        }
        const next = { ...prev, readIds };
        writeNotifState(account.id, next);
        return next;
      });
    },
    [account.id]
  );

  const handleDeleteItem = useCallback(
    (itemId: string, e: MouseEvent) => {
      e.stopPropagation();
      setActionMenuId(null);
      setNotifState((prev) => {
        const deletedIds = Array.from(new Set([...prev.deletedIds, itemId]));
        const next = { ...prev, deletedIds };
        writeNotifState(account.id, next);
        return next;
      });
    },
    [account.id]
  );

  const handleToggleSelect = (itemId: string) => {
    setSelectedIds((prev) =>
      prev.includes(itemId) ? prev.filter((id) => id !== itemId) : [...prev, itemId]
    );
  };

  const handleToggleSelectAll = () => {
    if (allSelected) {
      setSelectedIds([]);
    } else {
      setSelectedIds(filteredItems.map((i) => i.id));
    }
  };

  const handleBulkMarkRead = () => {
    if (validSelectedIds.length === 0) return;
    const selectedSet = new Set(validSelectedIds);
    for (const item of items) {
      if (selectedSet.has(item.id) && item.peerAccountId) {
        markDmThreadRead(account.id, item.peerAccountId);
      }
    }
    setNotifState((prev) => {
      const readIds = Array.from(new Set([...prev.readIds, ...validSelectedIds]));
      const next = { ...prev, readIds };
      writeNotifState(account.id, next);
      return next;
    });
    setSelectedIds([]);
    setPanelMode('list');
  };

  const handleBulkDelete = () => {
    if (validSelectedIds.length === 0) return;
    setNotifState((prev) => {
      const deletedIds = Array.from(new Set([...prev.deletedIds, ...validSelectedIds]));
      const next = { ...prev, deletedIds };
      writeNotifState(account.id, next);
      return next;
    });
    setSelectedIds([]);
    setPanelMode('list');
  };

  const handleSelectItem = useCallback(
    (item: NotificationItem) => {
      setActionMenuId(null);
      if (item.peerAccountId) {
        markDmThreadRead(account.id, item.peerAccountId);
      }
      setNotifState((prev) => {
        if (!prev.readIds.includes(item.id)) {
          const next = { ...prev, readIds: [...prev.readIds, item.id] };
          writeNotifState(account.id, next);
          return next;
        }
        return prev;
      });

      if (item.profileAccountId) {
        openProfile(item.profileAccountId);
        return;
      }
      if (item.kind === 'star') {
        openProfile(account.id);
        return;
      }
      if (item.sourceType && item.sourceId) {
        setDetailTarget({ kind: item.sourceType, id: item.sourceId });
        return;
      }
      if (item.navigateToOwnProfile) {
        closeOverlayImmediate();
        onOpenOwnProfile?.();
        return;
      }
      if (item.peerAccountId) {
        closeOverlayImmediate();
        if (onOpenDmFromNotification) {
          onOpenDmFromNotification(item.peerAccountId);
        } else {
          onOpenDm(item.peerAccountId);
        }
      }
    },
    [
      account.id,
      closeOverlayImmediate,
      onOpenDm,
      onOpenDmFromNotification,
      onOpenOwnProfile,
      openProfile,
    ]
  );

  const ctxValue = useMemo(
    () => ({ unreadCount, hasUnseen, openNotifications }),
    [hasUnseen, openNotifications, unreadCount]
  );

  const isManage = panelMode === 'manage';

  return (
    <NotificationsContext.Provider value={ctxValue}>
      {children}

      {open && (
        <ViewportPortal lockScroll>
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="notifications-page-title"
            className={`${
              isClosingOverlay
                ? 'animate-benchama-slide-right-exit'
                : skipEnterSlide
                  ? ''
                  : 'animate-benchama-slide-right'
            } fixed inset-0 z-[78] benchama-backdrop flex flex-col overflow-hidden`}
          >
            {/* Non-fixed header inside slide layer so enter/exit transitions never jump */}
            <header
              className="relative z-30 shrink-0 pointer-events-none px-5 sm:px-6 md:px-8"
              style={{
                paddingTop: 'calc(env(safe-area-inset-top, 0px) + 1.2rem)',
                paddingBottom: '0.5rem',
              }}
            >
              <div className="relative z-10 w-full max-w-[440px] md:max-w-[700px] lg:max-w-[760px] mx-auto min-h-[56px] flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => {
                    if (isManage) {
                      setPanelMode('list');
                      setSelectedIds([]);
                      setActionMenuId(null);
                    } else {
                      closeOverlay();
                    }
                  }}
                  aria-label={isManage ? 'ยกเลิก' : 'ย้อนกลับ'}
                  className="pointer-events-auto w-[48px] h-[48px] rounded-full bg-white/92 hover:bg-white shadow-[0_6px_18px_rgba(15,23,42,0.1)] flex items-center justify-center text-[#2b3036] active:scale-[0.9] transition-all duration-200 shrink-0 cursor-pointer"
                >
                  <span
                    className={`inline-flex items-center justify-center transition-transform duration-300 ease-[cubic-bezier(0.22,1.25,0.36,1)] ${
                      isManage ? 'rotate-90' : 'rotate-0'
                    }`}
                  >
                    {isManage ? (
                      <X className="w-5 h-5" strokeWidth={2.3} />
                    ) : (
                      <ChevronLeft className="w-6 h-6" strokeWidth={2.3} />
                    )}
                  </span>
                </button>

                <h1
                  id="notifications-page-title"
                  className="pointer-events-none absolute left-1/2 -translate-x-1/2 max-w-[calc(100%-210px)] text-[18px] sm:text-[20px] font-bold tracking-[-0.015em] text-[#222831] truncate text-center [text-shadow:0_1px_10px_rgba(255,255,255,0.92)] transition-all duration-200"
                >
                  {isManage
                    ? validSelectedIds.length > 0
                      ? `เลือกแล้ว ${validSelectedIds.length}`
                      : 'เลือกการแจ้งเตือน'
                    : 'การแจ้งเตือน'}
                </h1>

                <div className="pointer-events-auto flex items-center gap-2 shrink-0">
                  {!isManage ? (
                    <>
                      {prefs.enabled && filteredItems.length > 0 && (
                        <button
                          type="button"
                          onClick={() => {
                            setActionMenuId(null);
                            setSelectedIds([]);
                            setPanelMode('manage');
                          }}
                          aria-label="จัดการการแจ้งเตือน"
                          className="animate-benchama-modal w-[48px] h-[48px] rounded-full bg-white/92 hover:bg-white shadow-[0_6px_18px_rgba(15,23,42,0.1)] text-[#2b3036] flex items-center justify-center cursor-pointer active:scale-[0.9] transition-all duration-200"
                        >
                          <List className="w-5 h-5" strokeWidth={2.2} />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setActionMenuId(null);
                          onOpenNotificationSettings?.();
                        }}
                        aria-label="ตั้งค่าการแจ้งเตือน"
                        className="animate-benchama-modal w-[48px] h-[48px] rounded-full bg-white/92 hover:bg-white shadow-[0_6px_18px_rgba(15,23,42,0.1)] text-[#2b3036] flex items-center justify-center cursor-pointer active:scale-[0.9] transition-all duration-200"
                      >
                        <Settings className="w-5 h-5" strokeWidth={2.2} />
                      </button>
                    </>
                  ) : (
                    <div className="w-[48px] shrink-0" aria-hidden="true" />
                  )}
                </div>
              </div>
            </header>

            {/* Scrollable feed (no mask-image inside animated slide layer for 60fps scrolling) */}
            <div
              className="flex-1 min-h-0 overflow-y-auto overflow-x-clip overscroll-y-contain px-5 sm:px-6 md:px-8 pt-4"
              style={{
                paddingBottom: isManage
                  ? 'calc(env(safe-area-inset-bottom, 0px) + 6.5rem)'
                  : 'calc(env(safe-area-inset-bottom, 0px) + 2rem)',
                WebkitOverflowScrolling: 'touch',
              }}
            >
              <div className="w-full max-w-[440px] md:max-w-[700px] lg:max-w-[760px] mx-auto space-y-3">
                {!prefs.enabled ? (
                  <div className="animate-benchama-card px-6 py-16 text-center">
                    <div className="w-16 h-16 rounded-full bg-white/75 text-[#94a3b8] flex items-center justify-center mx-auto mb-4 shadow-sm">
                      <Bell className="w-7 h-7" />
                    </div>
                    <p className="text-[17px] font-bold text-[#1e293b]">
                      ปิดการแจ้งเตือนอยู่
                    </p>
                    <p className="text-[14px] text-[#5c6d80] mt-1 max-w-[280px] mx-auto leading-relaxed">
                      เปิดรับการแจ้งเตือนเพื่อไม่พลาดข้อความ แท็ก ดาว และความคิดเห็นใหม่
                    </p>
                    <button
                      type="button"
                      onClick={() =>
                        saveNotificationPrefs(account.id, { ...prefs, enabled: true })
                      }
                      className="mt-5 benchama-primary-btn h-[44px] px-6 text-[14.5px] font-semibold cursor-pointer active:scale-[0.95] transition-all"
                    >
                      เปิดการแจ้งเตือน
                    </button>
                  </div>
                ) : items.length === 0 ? (
                  <div className="min-h-[60vh] flex flex-col items-center justify-center animate-benchama-card px-6 text-center">
                    <div className="w-16 h-16 rounded-full bg-white/75 text-[#94a3b8] flex items-center justify-center mx-auto mb-4 shadow-sm">
                      <Bell className="w-7 h-7" />
                    </div>
                    <p className="text-[17px] font-bold text-[#1e293b]">
                      ยังไม่มีการแจ้งเตือน
                    </p>
                    <p className="text-[14px] text-[#5c6d80] mt-1 max-w-[280px] mx-auto leading-relaxed">
                      ข้อความ แท็กชื่อ ความคิดเห็น การถูกใจ การติดตาม และดาวจากเพื่อนจะปรากฏที่นี่
                    </p>
                  </div>
                ) : (
                  <div className="space-y-5">
                    {availableKinds.length > 1 && (
                      <div
                        role="tablist"
                        aria-label="กรองประเภทการแจ้งเตือน"
                        className="flex items-center gap-1.5 overflow-x-auto pb-1 -mx-1 px-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
                      >
                        <button
                          type="button"
                          role="tab"
                          aria-selected={effectiveFilter === 'all'}
                          onClick={() => {
                            setActiveFilter('all');
                            setSelectedIds([]);
                            setActionMenuId(null);
                          }}
                          className={`h-9 px-3.5 rounded-full text-[13px] font-semibold whitespace-nowrap shrink-0 transition-all active:scale-95 cursor-pointer tabular-nums ${
                            effectiveFilter === 'all'
                              ? 'bg-[var(--app-accent)] text-white shadow-[0_4px_12px_var(--app-accent-shadow)]'
                              : 'bg-white/85 hover:bg-white text-[#475569] shadow-[0_2px_8px_rgba(15,23,42,0.06)]'
                          }`}
                        >
                          ทั้งหมด {items.length}
                        </button>
                        {availableKinds.map((kind) => {
                          const isActive = effectiveFilter === kind;
                          const count = kindCounts.get(kind) ?? 0;
                          return (
                            <button
                              key={kind}
                              type="button"
                              role="tab"
                              aria-selected={isActive}
                              onClick={() => {
                                setActiveFilter(kind);
                                setSelectedIds([]);
                                setActionMenuId(null);
                              }}
                              className={`h-9 px-3.5 rounded-full text-[13px] font-semibold whitespace-nowrap shrink-0 transition-all active:scale-95 cursor-pointer tabular-nums ${
                                isActive
                                  ? 'bg-[var(--app-accent)] text-white shadow-[0_4px_12px_var(--app-accent-shadow)]'
                                  : 'bg-white/85 hover:bg-white text-[#475569] shadow-[0_2px_8px_rgba(15,23,42,0.06)]'
                              }`}
                            >
                              {NOTIFICATION_KIND_LABELS[kind]} {count}
                            </button>
                          );
                        })}
                      </div>
                    )}

                    {groupedItems.map((group) => {
                      const groupHasOpenMenu = group.items.some(
                        (item) => item.id === actionMenuId
                      );
                      return (
                        <section
                          key={group.id}
                          aria-label={group.label}
                          className={`relative ${groupHasOpenMenu ? 'z-40' : ''}`}
                        >
                          <div className="flex items-center justify-between px-1 mb-2">
                            <h2 className="text-[14.5px] font-bold text-[#1e293b] [text-shadow:0_1px_8px_rgba(255,255,255,0.85)]">
                              {group.label}
                            </h2>
                            <span className="text-[12px] font-semibold text-[#5f7690] tabular-nums [text-shadow:0_1px_8px_rgba(255,255,255,0.85)]">
                              {group.items.length} รายการ
                            </span>
                          </div>

                          <div
                            className={`benchama-card benchama-cv relative divide-y divide-slate-100 ${
                              groupHasOpenMenu ? 'z-40' : ''
                            }`}
                          >
                            {group.items.map((item, idx) => {
                              const isFirst = idx === 0;
                              const isLast = idx === group.items.length - 1;
                              const isSelected = validSelectedIds.includes(item.id);
                              const isMenuOpen = actionMenuId === item.id;
                              const badgeBg =
                                item.kind === 'dm'
                                  ? 'bg-[#eff6ff] text-[#2563eb]'
                                  : item.kind === 'star'
                                    ? 'bg-[#fef9c3] text-[#ca8a04]'
                                    : item.kind === 'mention'
                                      ? 'bg-[#f5f3ff] text-[#7c3aed]'
                                      : item.kind === 'reaction'
                                        ? 'bg-[#fff1f2] text-[#e11d48]'
                                        : item.kind === 'warning'
                                          ? 'bg-[#fffbeb] text-[#d97706]'
                                          : 'bg-[#ecfdf5] text-[#059669]';

                              return (
                                <div
                                  key={item.id}
                                  className={`relative px-4 py-3.5 sm:px-5 sm:py-4 flex items-start gap-2.5 transition-colors duration-150 ${
                                    isFirst ? 'rounded-t-[var(--radius-card)]' : ''
                                  } ${
                                    isLast ? 'rounded-b-[var(--radius-card)]' : ''
                                  } ${isMenuOpen ? 'z-40' : ''} ${
                                    isManage && isSelected
                                      ? 'bg-[#eef5ff]'
                                      : item.unread
                                        ? 'bg-[#f5f9ff]/65 hover:bg-[#eef5ff]/80'
                                        : 'hover:bg-slate-50/75'
                                  }`}
                                >
                                  <button
                                    type="button"
                                    onClick={() => {
                                      if (isManage) {
                                        handleToggleSelect(item.id);
                                      } else {
                                        handleSelectItem(item);
                                      }
                                    }}
                                    className="flex-1 min-w-0 flex items-start text-left cursor-pointer active:scale-[0.985] transition-transform duration-150"
                                  >
                                    {/* Animated sliding selection checkbox */}
                                    <span
                                      aria-hidden="true"
                                      className={`overflow-hidden flex items-center shrink-0 transition-[width,opacity,margin] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                                        isManage
                                          ? 'w-9 opacity-100 mr-1'
                                          : 'w-0 opacity-0 mr-0'
                                      }`}
                                    >
                                      <span
                                        className={`mt-3 w-6 h-6 rounded-full flex items-center justify-center shrink-0 transition-transform duration-150 ${
                                          isSelected
                                            ? 'bg-[var(--app-accent)] text-white scale-100 shadow-sm'
                                            : 'bg-[#f1f5f9] border-2 border-[#cbd5e1] scale-95'
                                        }`}
                                      >
                                        {isSelected && (
                                          <Check className="w-3.5 h-3.5" strokeWidth={3} />
                                        )}
                                      </span>
                                    </span>

                                    <div className="relative shrink-0 mt-0.5 mr-3.5">
                                      <div className="w-[48px] h-[48px] rounded-full bg-[#e8edf2] flex items-center justify-center overflow-hidden shrink-0">
                                        {item.actorAvatar ? (
                                          <img
                                            src={item.actorAvatar}
                                            alt=""
                                            loading="lazy"
                                            decoding="async"
                                            className="w-full h-full object-cover"
                                          />
                                        ) : (
                                          <User className="w-5 h-5 text-[#64748b]" />
                                        )}
                                      </div>
                                      <span
                                        className={`absolute -right-0.5 -bottom-0.5 w-6 h-6 rounded-full ring-2 ring-white flex items-center justify-center ${badgeBg}`}
                                      >
                                        {item.emojiBadge ? (
                                          <span className="text-[12px] leading-none">{item.emojiBadge}</span>
                                        ) : item.kind === 'dm' ? (
                                          <MessageCircle className="w-3.5 h-3.5" />
                                        ) : item.kind === 'star' ? (
                                          <Star className="w-3.5 h-3.5" fill="currentColor" />
                                        ) : item.kind === 'mention' ? (
                                          <AtSign className="w-3.5 h-3.5" />
                                        ) : item.kind === 'reaction' ? (
                                          <SmilePlus className="w-3.5 h-3.5" />
                                        ) : item.kind === 'warning' ? (
                                          <AlertCircle className="w-3.5 h-3.5" />
                                        ) : item.kind === 'task-done' ? (
                                          <ClipboardList className="w-3.5 h-3.5" />
                                        ) : (
                                          <MessageSquare className="w-3.5 h-3.5" />
                                        )}
                                      </span>
                                    </div>

                                    <div className="min-w-0 flex-1">
                                      <div className="flex items-start justify-between gap-2">
                                        <p
                                          className={`text-[15px] leading-snug line-clamp-2 ${
                                            item.unread
                                              ? 'font-bold text-[#0f172a]'
                                              : 'font-semibold text-[#334155]'
                                          }`}
                                        >
                                          {item.title}
                                        </p>
                                        {item.unread && !isManage && (
                                          <span
                                            aria-label="ยังไม่อ่าน"
                                            className="w-2.5 h-2.5 rounded-full bg-[#ef4444] shrink-0 mt-1.5"
                                          />
                                        )}
                                      </div>
                                      {item.body && (
                                        <p className="text-[13.5px] text-[#64748b] leading-snug line-clamp-2 mt-0.5">
                                          {item.body}
                                        </p>
                                      )}
                                      <p className="text-[11.5px] text-[#94a3b8] mt-1.5 tabular-nums">
                                        <span className="font-semibold text-[#64748b]">
                                          {NOTIFICATION_KIND_LABELS[item.kind]}
                                        </span>
                                        {' · '}
                                        {formatThaiDateTimeShort(item.createdAtIso)}
                                      </p>
                                    </div>
                                  </button>

                                  {/* ••• per-item menu (slides out gracefully in manage mode) */}
                                  <div
                                    className={`relative shrink-0 transition-all duration-250 ease-[cubic-bezier(0.22,1.2,0.36,1)] ${
                                      isManage
                                        ? 'w-0 opacity-0 scale-75 pointer-events-none overflow-hidden'
                                        : 'w-9 opacity-100 scale-100'
                                    }`}
                                  >
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        setActionMenuId(isMenuOpen ? null : item.id);
                                      }}
                                      aria-label="ตัวเลือกการแจ้งเตือน"
                                      className="w-9 h-9 rounded-full hover:bg-slate-100 text-[#64748b] flex items-center justify-center cursor-pointer active:scale-90 transition-all"
                                    >
                                      <MoreHorizontal className="w-5 h-5" />
                                    </button>

                                    {isMenuOpen && (
                                      <>
                                        <div
                                          className="fixed inset-0 z-40"
                                          onClick={(e) => {
                                            e.stopPropagation();
                                            setActionMenuId(null);
                                          }}
                                        />
                                        <div
                                          role="menu"
                                          className="animate-benchama-modal origin-top-right absolute right-0 top-10 z-50 min-w-[205px] rounded-[22px] bg-white border border-slate-100 shadow-[0_16px_40px_rgba(15,23,42,0.18)] p-1.5 space-y-0.5"
                                          onClick={(e) => e.stopPropagation()}
                                        >
                                          <button
                                            type="button"
                                            role="menuitem"
                                            onClick={(e) => handleToggleItemRead(item, e)}
                                            className="w-full h-10 px-3.5 rounded-full flex items-center gap-2.5 text-[13.5px] font-medium text-[#1e293b] hover:bg-[#f2f7ff] active:scale-[0.97] cursor-pointer transition-all whitespace-nowrap"
                                          >
                                            <Check className="w-4 h-4 text-[var(--app-accent)] shrink-0" />
                                            <span>
                                              {item.unread
                                                ? 'ทำเครื่องหมายว่าอ่านแล้ว'
                                                : 'ทำเครื่องหมายว่ายังไม่อ่าน'}
                                            </span>
                                          </button>
                                          <button
                                            type="button"
                                            role="menuitem"
                                            onClick={(e) => handleDeleteItem(item.id, e)}
                                            className="w-full h-10 px-3.5 rounded-full flex items-center gap-2.5 text-[13.5px] font-medium text-[#b42318] hover:bg-[#fff1f2] active:scale-[0.97] cursor-pointer transition-all whitespace-nowrap"
                                          >
                                            <Trash2 className="w-4 h-4 shrink-0" />
                                            <span>ลบ</span>
                                          </button>
                                        </div>
                                      </>
                                    )}
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </section>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>

            {/* Smoothly animated floating bulk action bar */}
            <div
              className={`fixed inset-x-0 bottom-0 z-30 px-5 sm:px-6 flex justify-center pointer-events-none transition-[transform,opacity] duration-250 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                isManage
                  ? 'translate-y-0 opacity-100'
                  : 'translate-y-12 opacity-0'
              }`}
              style={{ paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 1.25rem)' }}
            >
              <div className="pointer-events-auto w-full max-w-[420px] flex items-center gap-2 bg-white/98 rounded-full p-2 shadow-[0_14px_38px_rgba(15,23,42,0.16)] ring-1 ring-slate-200/70">
                <button
                  type="button"
                  disabled={!isManage || filteredItems.length === 0}
                  onClick={handleToggleSelectAll}
                  aria-label={allSelected ? 'ยกเลิกเลือกทั้งหมด' : 'เลือกทั้งหมด'}
                  title={allSelected ? 'ยกเลิกเลือกทั้งหมด' : 'เลือกทั้งหมด'}
                  className={`w-[44px] h-[44px] rounded-full inline-flex items-center justify-center shrink-0 transition-all active:scale-90 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                    allSelected
                      ? 'bg-[var(--app-accent)] text-white shadow-sm'
                      : 'bg-[#f1f5f9] hover:bg-[#e2e8f0] text-[#334155]'
                  }`}
                >
                  {allSelected ? (
                    <CheckCircle2 className="w-5 h-5" />
                  ) : (
                    <span className="w-5 h-5 rounded-full border-2 border-[#64748b] inline-flex items-center justify-center">
                      <Check className="w-3 h-3 text-[#64748b]" strokeWidth={3} />
                    </span>
                  )}
                </button>
                <button
                  type="button"
                  disabled={!isManage || validSelectedIds.length === 0}
                  onClick={handleBulkMarkRead}
                  className="flex-1 h-[44px] px-4 rounded-full bg-[var(--app-accent-tint)] hover:brightness-95 disabled:opacity-45 text-[var(--app-accent)] text-[14px] font-semibold inline-flex items-center justify-center gap-2 transition-all active:scale-95 cursor-pointer disabled:cursor-not-allowed whitespace-nowrap"
                >
                  <CheckCheck className="w-4.5 h-4.5 shrink-0" />
                  <span>อ่านแล้ว</span>
                </button>
                <button
                  type="button"
                  disabled={!isManage || validSelectedIds.length === 0}
                  onClick={handleBulkDelete}
                  className="flex-1 h-[44px] px-4 rounded-full bg-[#fff1f2] hover:bg-[#ffe4e6] disabled:opacity-45 text-[#b42318] text-[14px] font-semibold inline-flex items-center justify-center gap-2 transition-all active:scale-95 cursor-pointer disabled:cursor-not-allowed whitespace-nowrap"
                >
                  <Trash2 className="w-4.5 h-4.5 shrink-0" />
                  <span>ลบ</span>
                </button>
              </div>
            </div>
          </div>
        </ViewportPortal>
      )}

      {detailTarget && (
        <SharedContentDetailView
          kind={detailTarget.kind}
          contentId={detailTarget.id}
          viewerAccount={account}
          zIndexClass="z-[82]"
          onClose={() => setDetailTarget(null)}
          onOpenRelated={(kind, id) => setDetailTarget({ kind, id })}
        />
      )}
    </NotificationsContext.Provider>
  );
}

export function NotificationBellButton({ className = '' }: { className?: string }) {
  const { hasUnseen, openNotifications } = useNotifications();
  return (
    <button
      type="button"
      onClick={openNotifications}
      aria-label={hasUnseen ? 'การแจ้งเตือนใหม่' : 'การแจ้งเตือน'}
      className={`relative w-[48px] h-[48px] rounded-full bg-white text-[#1e293b] shadow-[0_2px_6px_rgba(15,23,42,0.04),0_8px_22px_-3px_rgba(15,23,42,0.09)] ring-1 ring-white/80 hover:bg-[#f8fbff] active:scale-[0.9] transition-all duration-200 flex items-center justify-center shrink-0 cursor-pointer ${className}`}
    >
      <Bell className="w-[22px] h-[22px]" strokeWidth={2.2} />
      {hasUnseen && (
        <span
          aria-hidden="true"
          className="absolute top-2 right-2.5 w-[10px] h-[10px] rounded-full bg-[#ef4444] ring-2 ring-white shadow-sm"
        />
      )}
    </button>
  );
}
