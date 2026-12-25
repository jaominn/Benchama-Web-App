import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import {
  AtSign,
  Bell,
  CheckCheck,
  MessageCircle,
  MessageSquare,
  Star,
  User,
  X,
} from 'lucide-react';
import {
  listAllAccounts,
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
  readLastReadMap,
} from '../lib/benchamaDm';
import { DATA_EVENTS } from '../lib/benchamaEvents';
import { listAllProfileStars } from '../lib/benchamaStars';
import { stripRichTextTags } from './RichTextTools';
import { SharedContentDetailView } from './SharedContentDetailView';
import { ViewportPortal } from './ViewportPortal';

export interface NotificationItem {
  id: string;
  kind: 'dm' | 'mention' | 'comment' | 'star';
  title: string;
  body: string;
  createdAtMs: number;
  createdAtIso: string;
  actorAvatar: string | null;
  unread: boolean;
  peerAccountId?: string;
  sourceType?: 'post' | 'task';
  sourceId?: string;
}

interface NotificationsContextValue {
  unreadCount: number;
  openNotifications: () => void;
}

const NotificationsContext = createContext<NotificationsContextValue>({
  unreadCount: 0,
  openNotifications: () => undefined,
});

export function useNotifications() {
  return useContext(NotificationsContext);
}

const NOTIF_SEEN_KEY_PREFIX = 'benchamaid_notif_seen_at_v1_';

function readSeenAtMs(accountId: string): number {
  try {
    const raw = localStorage.getItem(`${NOTIF_SEEN_KEY_PREFIX}${accountId}`);
    const n = Number(raw);
    return Number.isFinite(n) && n > 0 ? n : 0;
  } catch {
    return 0;
  }
}

function writeSeenAtMs(accountId: string, ms: number): void {
  try {
    localStorage.setItem(`${NOTIF_SEEN_KEY_PREFIX}${accountId}`, String(ms));
  } catch {
    // Ignore storage errors
  }
}

interface NotificationsProviderProps {
  account: BenchamaAccount;
  onOpenDm: (peerAccountId: string) => void;
  children: ReactNode;
}

export function NotificationsProvider({
  account,
  onOpenDm,
  children,
}: NotificationsProviderProps) {
  const [open, setOpen] = useState(false);
  const [version, setVersion] = useState(0);
  const [seenAtMs, setSeenAtMs] = useState<number>(() => readSeenAtMs(account.id));
  const [detailTarget, setDetailTarget] = useState<{
    kind: 'post' | 'task';
    id: string;
  } | null>(null);

  useEffect(() => {
    setSeenAtMs(readSeenAtMs(account.id));
  }, [account.id]);

  useEffect(() => {
    const bump = () => setVersion((v) => v + 1);
    const unsubAcc = subscribeAccountsUpdated(bump);
    window.addEventListener(DATA_EVENTS.directMessages, bump);
    window.addEventListener(DATA_EVENTS.posts, bump);
    window.addEventListener(DATA_EVENTS.tasks, bump);
    window.addEventListener(DATA_EVENTS.profileStars, bump);
    return () => {
      unsubAcc();
      window.removeEventListener(DATA_EVENTS.directMessages, bump);
      window.removeEventListener(DATA_EVENTS.posts, bump);
      window.removeEventListener(DATA_EVENTS.tasks, bump);
      window.removeEventListener(DATA_EVENTS.profileStars, bump);
    };
  }, []);

  const items = useMemo<NotificationItem[]>(() => {
    void version;
    const accounts = listAllAccounts();
    const byId = new Map<string, BenchamaAccount>();
    for (const a of accounts) byId.set(a.id, a);

    const handleLower = account.handle.toLowerCase();
    const mentionNeedle = `@${handleLower}`;
    const list: NotificationItem[] = [];

    // 1. Unread DM messages (latest per sender)
    const readMap = readLastReadMap(account.id);
    const dmLatestBySender = new Map<string, { createdAtMs: number; createdAt: string; body: string }>();
    for (const msg of listAllDirectMessages()) {
      if (!isDmMessageUnreadFor(msg, account.id, readMap)) continue;
      if (msg.sharedCard?.kind === 'mention') continue; // Listed below as mention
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
      list.push({
        id: `dm-${senderId}-${info.createdAtMs}`,
        kind: 'dm',
        title: `ข้อความใหม่จาก ${getDmDisplayName(account.id, actor)}`,
        body: info.body,
        createdAtMs: info.createdAtMs,
        createdAtIso: info.createdAt,
        actorAvatar: actor?.profile.avatarDataUrl ?? null,
        unread: info.createdAtMs > seenAtMs || true,
        peerAccountId: senderId,
      });
    }

    // 2. Stars received
    for (const ev of listAllProfileStars()) {
      if (ev.targetAccountId !== account.id) continue;
      const actor = byId.get(ev.fromAccountId);
      const name = actor?.profile.displayName || actor?.handle || 'เพื่อน';
      list.push({
        id: `star-${ev.id}`,
        kind: 'star',
        title: `${name} ให้ดาวคุณ`,
        body: 'แตะเพื่อเปิดดูโปรไฟล์หรือทักแชตขอบคุณ',
        createdAtMs: ev.createdAtMs,
        createdAtIso: ev.createdAt,
        actorAvatar: actor?.profile.avatarDataUrl ?? null,
        unread: ev.createdAtMs > seenAtMs,
        peerAccountId: actor?.id,
      });
    }

    // 3. Posts mentioning @me & comments on my posts
    for (const post of listPosts()) {
      const postMs = Date.parse(post.createdAt) || 0;
      if (
        post.createdByAccountId !== account.id &&
        post.text.toLowerCase().includes(mentionNeedle)
      ) {
        const actor = byId.get(post.createdByAccountId);
        const name = actor?.profile.displayName || actor?.handle || 'เพื่อน';
        list.push({
          id: `mention-post-${post.id}`,
          kind: 'mention',
          title: `${name} พูดถึงคุณในโพสต์`,
          body: stripRichTextTags(post.text).slice(0, 120),
          createdAtMs: postMs,
          createdAtIso: post.createdAt,
          actorAvatar: actor?.profile.avatarDataUrl ?? null,
          unread: postMs > seenAtMs,
          sourceType: 'post',
          sourceId: post.id,
        });
      }

      for (const c of post.comments) {
        if (c.hidden || c.accountId === account.id) continue;
        const cMs = Date.parse(c.createdAt) || 0;
        const actor = byId.get(c.accountId);
        const name = actor?.profile.displayName || actor?.handle || 'เพื่อน';
        const mentionsMe = c.text.toLowerCase().includes(mentionNeedle);
        const isOnMyPost = post.createdByAccountId === account.id;
        if (!isOnMyPost && !mentionsMe) continue;
        list.push({
          id: `cmt-post-${c.id}`,
          kind: mentionsMe ? 'mention' : 'comment',
          title: mentionsMe
            ? `${name} แท็กคุณในความคิดเห็น`
            : `${name} แสดงความคิดเห็นในโพสต์ของคุณ`,
          body: c.text.slice(0, 120),
          createdAtMs: cMs,
          createdAtIso: c.createdAt,
          actorAvatar: actor?.profile.avatarDataUrl ?? null,
          unread: cMs > seenAtMs,
          sourceType: 'post',
          sourceId: post.id,
        });
      }
    }

    // 4. Tasks mentioning @me & comments on my tasks
    for (const task of listTasks()) {
      const taskMs = Date.parse(task.createdAt) || 0;
      if (
        task.createdByAccountId !== account.id &&
        task.description.toLowerCase().includes(mentionNeedle)
      ) {
        const actor = byId.get(task.createdByAccountId);
        const name = actor?.profile.displayName || actor?.handle || 'เพื่อน';
        list.push({
          id: `mention-task-${task.id}`,
          kind: 'mention',
          title: `${name} แท็กคุณในงาน ${task.title}`,
          body: stripRichTextTags(task.description).slice(0, 120),
          createdAtMs: taskMs,
          createdAtIso: task.createdAt,
          actorAvatar: actor?.profile.avatarDataUrl ?? null,
          unread: taskMs > seenAtMs,
          sourceType: 'task',
          sourceId: task.id,
        });
      }

      for (const c of task.comments ?? []) {
        if (c.hidden || c.accountId === account.id) continue;
        const cMs = Date.parse(c.createdAt) || 0;
        const actor = byId.get(c.accountId);
        const name = actor?.profile.displayName || actor?.handle || 'เพื่อน';
        const mentionsMe = c.text.toLowerCase().includes(mentionNeedle);
        const isOnMyTask = task.createdByAccountId === account.id;
        if (!isOnMyTask && !mentionsMe) continue;
        list.push({
          id: `cmt-task-${c.id}`,
          kind: mentionsMe ? 'mention' : 'comment',
          title: mentionsMe
            ? `${name} แท็กคุณในความคิดเห็นงาน`
            : `${name} คอมเมนต์ในงาน ${task.title}`,
          body: c.text.slice(0, 120),
          createdAtMs: cMs,
          createdAtIso: c.createdAt,
          actorAvatar: actor?.profile.avatarDataUrl ?? null,
          unread: cMs > seenAtMs,
          sourceType: 'task',
          sourceId: task.id,
        });
      }
    }

    return list.sort((a, b) => b.createdAtMs - a.createdAtMs).slice(0, 60);
  }, [account.handle, account.id, seenAtMs, version]);

  const unreadCount = useMemo(
    () => items.reduce((acc, item) => acc + (item.unread ? 1 : 0), 0),
    [items]
  );

  const handleMarkAllRead = useCallback(() => {
    const now = Date.now();
    setSeenAtMs(now);
    writeSeenAtMs(account.id, now);
  }, [account.id]);

  const openNotifications = useCallback(() => {
    setOpen(true);
  }, []);

  const handleSelectItem = useCallback(
    (item: NotificationItem) => {
      const now = Date.now();
      if (item.createdAtMs > seenAtMs) {
        setSeenAtMs(Math.max(seenAtMs, now));
        writeSeenAtMs(account.id, Math.max(seenAtMs, now));
      }
      setOpen(false);
      if (item.sourceType && item.sourceId) {
        setDetailTarget({ kind: item.sourceType, id: item.sourceId });
        return;
      }
      if (item.peerAccountId) {
        onOpenDm(item.peerAccountId);
      }
    },
    [account.id, onOpenDm, seenAtMs]
  );

  const ctxValue = useMemo(
    () => ({ unreadCount, openNotifications }),
    [openNotifications, unreadCount]
  );

  return (
    <NotificationsContext.Provider value={ctxValue}>
      {children}

      {open && (
        <ViewportPortal lockScroll>
          <div
            className="fixed inset-0 z-[85] bg-slate-900/35 backdrop-blur-[2px] flex items-end sm:items-center justify-center sm:p-6"
            role="dialog"
            aria-modal="true"
            aria-labelledby="notifications-dialog-title"
            onClick={() => setOpen(false)}
          >
            <div
              className="animate-benchama-modal w-full sm:max-w-[440px] max-h-[82dvh] rounded-t-[28px] sm:rounded-[28px] bg-white shadow-[0_24px_60px_rgba(15,23,42,0.22)] flex flex-col overflow-hidden"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="px-5 pt-5 pb-3.5 border-b border-slate-100 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <span className="w-9 h-9 rounded-full bg-[#eef5ff] text-[var(--app-accent)] flex items-center justify-center">
                    <Bell className="w-4.5 h-4.5" />
                  </span>
                  <div>
                    <h2
                      id="notifications-dialog-title"
                      className="text-[18px] font-bold text-[#1e293b] leading-tight"
                    >
                      การแจ้งเตือน
                    </h2>
                    <p className="text-[12px] text-[#64748b]">
                      {unreadCount > 0 ? `ยังไม่อ่าน ${unreadCount} รายการ` : 'อ่านครบทั้งหมดแล้ว'}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-1.5">
                  {items.length > 0 && (
                    <button
                      type="button"
                      onClick={handleMarkAllRead}
                      title="อ่านทั้งหมดแล้ว"
                      className="h-8 px-2.5 rounded-full bg-[#f1f5f9] hover:bg-[#e2e8f0] text-[#334155] text-[12px] font-medium inline-flex items-center gap-1 cursor-pointer"
                    >
                      <CheckCheck className="w-3.5 h-3.5" />
                      <span>อ่านทั้งหมด</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setOpen(false)}
                    aria-label="ปิดหน้าต่าง"
                    className="w-8 h-8 rounded-full hover:bg-slate-100 text-[#64748b] flex items-center justify-center cursor-pointer"
                  >
                    <X className="w-4.5 h-4.5" />
                  </button>
                </div>
              </div>

              <div className="flex-1 overflow-y-auto px-3 py-2.5 space-y-1.5 benchama-stagger">
                {items.length === 0 ? (
                  <div className="py-12 text-center">
                    <div className="w-12 h-12 rounded-full bg-[#f1f5f9] text-[#94a3b8] flex items-center justify-center mx-auto mb-3">
                      <Bell className="w-5 h-5" />
                    </div>
                    <p className="text-[15px] font-semibold text-[#334155]">
                      ยังไม่มีการแจ้งเตือน
                    </p>
                    <p className="text-[13px] text-[#64748b] mt-1">
                      ข้อความใหม่ แท็ก @ ความคิดเห็น และดาวที่ได้รับจะแสดงที่นี่
                    </p>
                  </div>
                ) : (
                  items.map((item) => {
                    const iconBg =
                      item.kind === 'dm'
                        ? 'bg-[#eff6ff] text-[#2563eb]'
                        : item.kind === 'star'
                          ? 'bg-[#fef9c3] text-[#ca8a04]'
                          : item.kind === 'mention'
                            ? 'bg-[#f5f3ff] text-[#7c3aed]'
                            : 'bg-[#ecfdf5] text-[#059669]';
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => handleSelectItem(item)}
                        className={`animate-benchama-card w-full text-left rounded-[16px] p-3 flex items-start gap-3 transition-colors cursor-pointer ${
                          item.unread
                            ? 'bg-[#f4f8ff] hover:bg-[#eaf2ff]'
                            : 'bg-white hover:bg-slate-50'
                        }`}
                      >
                        <div className="relative shrink-0">
                          <div className="w-11 h-11 rounded-full bg-[#e8edf2] flex items-center justify-center overflow-hidden">
                            {item.actorAvatar ? (
                              <img
                                src={item.actorAvatar}
                                alt=""
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              <User className="w-5 h-5 text-[#64748b]" />
                            )}
                          </div>
                          <span
                            className={`absolute -right-0.5 -bottom-0.5 w-5 h-5 rounded-full ring-2 ring-white flex items-center justify-center ${iconBg}`}
                          >
                            {item.kind === 'dm' && <MessageCircle className="w-2.5 h-2.5" />}
                            {item.kind === 'star' && <Star className="w-2.5 h-2.5" fill="currentColor" />}
                            {item.kind === 'mention' && <AtSign className="w-2.5 h-2.5" />}
                            {item.kind === 'comment' && <MessageSquare className="w-2.5 h-2.5" />}
                          </span>
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-start justify-between gap-2">
                            <p className="text-[14px] font-semibold text-[#1e293b] leading-snug line-clamp-1">
                              {item.title}
                            </p>
                            {item.unread && (
                              <span className="w-2 h-2 rounded-full bg-[#1477ff] shrink-0 mt-1.5" />
                            )}
                          </div>
                          <p className="text-[13px] text-[#475569] leading-snug line-clamp-2 mt-0.5">
                            {item.body}
                          </p>
                          <p className="text-[11.5px] text-[#94a3b8] mt-1 tabular-nums">
                            {formatThaiDateTimeShort(item.createdAtIso)}
                          </p>
                        </div>
                      </button>
                    );
                  })
                )}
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
          onClose={() => setDetailTarget(null)}
          onOpenRelated={(kind, id) => setDetailTarget({ kind, id })}
        />
      )}
    </NotificationsContext.Provider>
  );
}

export function NotificationBellButton({ className = '' }: { className?: string }) {
  const { unreadCount, openNotifications } = useNotifications();
  return (
    <button
      type="button"
      onClick={openNotifications}
      aria-label={unreadCount > 0 ? `การแจ้งเตือน ${unreadCount} รายการ` : 'การแจ้งเตือน'}
      className={`relative w-10 h-10 sm:w-11 sm:h-11 rounded-full bg-white text-[#1e293b] shadow-[0_6px_18px_rgba(15,23,42,0.12)] ring-1 ring-white/80 hover:bg-[#f8fbff] active:scale-95 transition flex items-center justify-center shrink-0 cursor-pointer ${className}`}
    >
      <Bell className="w-5 h-5" strokeWidth={2.2} />
      {unreadCount > 0 && (
        <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-[#ef4444] text-white text-[10.5px] font-bold flex items-center justify-center ring-2 ring-white tabular-nums">
          {unreadCount > 99 ? '99+' : unreadCount}
        </span>
      )}
    </button>
  );
}
