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
  Check,
  CheckCheck,
  ChevronLeft,
  MessageCircle,
  MessageSquare,
  MoreHorizontal,
  Star,
  Trash2,
  User,
  X,
} from './AppIcons';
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

const NOTIF_READ_OVERRIDES_PREFIX = 'benchamaid_notif_overrides_v2_';

interface NotifStateRecord {
  readIds: string[];
  deletedIds: string[];
}

function readNotifState(accountId: string): NotifStateRecord {
  try {
    const raw = localStorage.getItem(`${NOTIF_READ_OVERRIDES_PREFIX}${accountId}`);
    if (!raw) return { readIds: [], deletedIds: [] };
    const parsed = JSON.parse(raw);
    return {
      readIds: Array.isArray(parsed.readIds) ? parsed.readIds : [],
      deletedIds: Array.isArray(parsed.deletedIds) ? parsed.deletedIds : [],
    };
  } catch {
    return { readIds: [], deletedIds: [] };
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
  children: ReactNode;
}

export function NotificationsProvider({
  account,
  onOpenDm,
  children,
}: NotificationsProviderProps) {
  const [open, setOpen] = useState(false);
  const [version, setVersion] = useState(0);
  const [notifState, setNotifState] = useState<NotifStateRecord>(() =>
    readNotifState(account.id)
  );
  const [detailTarget, setDetailTarget] = useState<{
    kind: 'post' | 'task';
    id: string;
  } | null>(null);
  const [actionMenuId, setActionMenuId] = useState<string | null>(null);

  useEffect(() => {
    setNotifState(readNotifState(account.id));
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
      if (notifState.deletedIds.includes(id)) continue;
      const forceRead = notifState.readIds.includes(id);
      list.push({
        id,
        kind: 'dm',
        title: `ข้อความใหม่จาก ${getDmDisplayName(account.id, actor)}`,
        body: info.body,
        createdAtMs: info.createdAtMs,
        createdAtIso: info.createdAt,
        actorAvatar: actor?.profile.avatarDataUrl ?? null,
        unread: !forceRead,
        peerAccountId: senderId,
      });
    }

    // 2. Stars received
    for (const ev of listAllProfileStars()) {
      if (ev.targetAccountId !== account.id) continue;
      const id = `star-${ev.id}`;
      if (notifState.deletedIds.includes(id)) continue;
      const actor = byId.get(ev.fromAccountId);
      const name = actor?.profile.displayName || actor?.handle || 'เพื่อน';
      const forceRead = notifState.readIds.includes(id);
      list.push({
        id,
        kind: 'star',
        title: `${name} ให้ดาวคุณ`,
        body: 'แตะเพื่อเปิดดูโปรไฟล์หรือทักแชตขอบคุณ',
        createdAtMs: ev.createdAtMs,
        createdAtIso: ev.createdAt,
        actorAvatar: actor?.profile.avatarDataUrl ?? null,
        unread: !forceRead,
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
        const id = `mention-post-${post.id}`;
        if (!notifState.deletedIds.includes(id)) {
          const actor = byId.get(post.createdByAccountId);
          const name = actor?.profile.displayName || actor?.handle || 'เพื่อน';
          const forceRead = notifState.readIds.includes(id);
          list.push({
            id,
            kind: 'mention',
            title: `${name} พูดถึงคุณในโพสต์`,
            body: stripRichTextTags(post.text).slice(0, 120),
            createdAtMs: postMs,
            createdAtIso: post.createdAt,
            actorAvatar: actor?.profile.avatarDataUrl ?? null,
            unread: !forceRead,
            sourceType: 'post',
            sourceId: post.id,
          });
        }
      }

      for (const c of post.comments) {
        if (c.hidden || c.accountId === account.id) continue;
        const id = `cmt-post-${c.id}`;
        if (notifState.deletedIds.includes(id)) continue;
        const cMs = Date.parse(c.createdAt) || 0;
        const actor = byId.get(c.accountId);
        const name = actor?.profile.displayName || actor?.handle || 'เพื่อน';
        const mentionsMe = c.text.toLowerCase().includes(mentionNeedle);
        const isOnMyPost = post.createdByAccountId === account.id;
        if (!isOnMyPost && !mentionsMe) continue;
        const forceRead = notifState.readIds.includes(id);
        list.push({
          id,
          kind: mentionsMe ? 'mention' : 'comment',
          title: mentionsMe
            ? `${name} แท็กคุณในความคิดเห็น`
            : `${name} แสดงความคิดเห็นในโพสต์ของคุณ`,
          body: c.text.slice(0, 120),
          createdAtMs: cMs,
          createdAtIso: c.createdAt,
          actorAvatar: actor?.profile.avatarDataUrl ?? null,
          unread: !forceRead,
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
        const id = `mention-task-${task.id}`;
        if (!notifState.deletedIds.includes(id)) {
          const actor = byId.get(task.createdByAccountId);
          const name = actor?.profile.displayName || actor?.handle || 'เพื่อน';
          const forceRead = notifState.readIds.includes(id);
          list.push({
            id,
            kind: 'mention',
            title: `${name} แท็กคุณในงาน ${task.title}`,
            body: stripRichTextTags(task.description).slice(0, 120),
            createdAtMs: taskMs,
            createdAtIso: task.createdAt,
            actorAvatar: actor?.profile.avatarDataUrl ?? null,
            unread: !forceRead,
            sourceType: 'task',
            sourceId: task.id,
          });
        }
      }

      for (const c of task.comments ?? []) {
        if (c.hidden || c.accountId === account.id) continue;
        const id = `cmt-task-${c.id}`;
        if (notifState.deletedIds.includes(id)) continue;
        const cMs = Date.parse(c.createdAt) || 0;
        const actor = byId.get(c.accountId);
        const name = actor?.profile.displayName || actor?.handle || 'เพื่อน';
        const mentionsMe = c.text.toLowerCase().includes(mentionNeedle);
        const isOnMyTask = task.createdByAccountId === account.id;
        if (!isOnMyTask && !mentionsMe) continue;
        const forceRead = notifState.readIds.includes(id);
        list.push({
          id,
          kind: mentionsMe ? 'mention' : 'comment',
          title: mentionsMe
            ? `${name} แท็กคุณในความคิดเห็นงาน`
            : `${name} คอมเมนต์ในงาน ${task.title}`,
          body: c.text.slice(0, 120),
          createdAtMs: cMs,
          createdAtIso: c.createdAt,
          actorAvatar: actor?.profile.avatarDataUrl ?? null,
          unread: !forceRead,
          sourceType: 'task',
          sourceId: task.id,
        });
      }
    }

    return list.sort((a, b) => b.createdAtMs - a.createdAtMs).slice(0, 60);
  }, [account.handle, account.id, notifState, version]);

  const unreadCount = useMemo(
    () => items.reduce((acc, item) => acc + (item.unread ? 1 : 0), 0),
    [items]
  );

  const handleMarkAllRead = useCallback(() => {
    setNotifState((prev) => {
      const allIds = items.map((i) => i.id);
      const readIds = Array.from(new Set([...prev.readIds, ...allIds]));
      const next = { ...prev, readIds };
      writeNotifState(account.id, next);
      return next;
    });
  }, [account.id, items]);

  const handleClearAll = useCallback(() => {
    setNotifState((prev) => {
      const allIds = items.map((i) => i.id);
      const deletedIds = Array.from(new Set([...prev.deletedIds, ...allIds]));
      const next = { ...prev, deletedIds };
      writeNotifState(account.id, next);
      return next;
    });
  }, [account.id, items]);

  const handleToggleItemRead = useCallback(
    (item: NotificationItem, e: React.MouseEvent) => {
      e.stopPropagation();
      setActionMenuId(null);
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
    (itemId: string, e: React.MouseEvent) => {
      e.stopPropagation();
      setActionMenuId(null);
      setNotifState((prev) => {
        const deletedIds = [...prev.deletedIds, itemId];
        const next = { ...prev, deletedIds };
        writeNotifState(account.id, next);
        return next;
      });
    },
    [account.id]
  );

  const openNotifications = useCallback(() => {
    setOpen(true);
  }, []);

  const handleSelectItem = useCallback(
    (item: NotificationItem) => {
      setActionMenuId(null);
      setNotifState((prev) => {
        if (!prev.readIds.includes(item.id)) {
          const next = { ...prev, readIds: [...prev.readIds, item.id] };
          writeNotifState(account.id, next);
          return next;
        }
        return prev;
      });

      setOpen(false);
      if (item.sourceType && item.sourceId) {
        setDetailTarget({ kind: item.sourceType, id: item.sourceId });
        return;
      }
      if (item.peerAccountId) {
        onOpenDm(item.peerAccountId);
      }
    },
    [account.id, onOpenDm]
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
            role="dialog"
            aria-modal="true"
            aria-labelledby="notifications-page-title"
            className="animate-benchama-backdrop fixed inset-0 z-[85] bg-white sm:bg-slate-900/40 sm:backdrop-blur-md flex items-center justify-center sm:p-6"
            onClick={() => {
              setOpen(false);
              setActionMenuId(null);
            }}
          >
            <div
              className="animate-benchama-page w-full h-full sm:h-auto sm:max-h-[88dvh] sm:max-w-[520px] sm:rounded-[32px] bg-white sm:shadow-[0_24px_60px_rgba(15,23,42,0.24)] flex flex-col overflow-hidden"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Full Page Header */}
              <header
                className="px-5 sm:px-6 pb-3.5 border-b border-slate-100 shrink-0"
                style={{ paddingTop: 'calc(env(safe-area-inset-top, 0px) + 0.75rem)' }}
              >
                <div className="relative min-h-[56px] w-full flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setOpen(false);
                      setActionMenuId(null);
                    }}
                    aria-label="ย้อนกลับ"
                    className="w-[48px] h-[48px] rounded-full bg-[#f1f5f9] hover:bg-[#e2e8f0] text-[#334155] flex items-center justify-center shrink-0 cursor-pointer active:scale-[0.94] transition-all"
                  >
                    <ChevronLeft className="w-6 h-6" strokeWidth={2.3} />
                  </button>

                  <div className="pointer-events-none absolute left-1/2 -translate-x-1/2 max-w-[calc(100%-192px)] text-center min-w-0">
                    <h1
                      id="notifications-page-title"
                      className="text-[18px] sm:text-[20px] font-bold text-[#1e293b] leading-tight truncate"
                    >
                      ศูนย์การแจ้งเตือน
                    </h1>
                    <p className="text-[12.5px] text-[#64748b] truncate">
                      {unreadCount > 0 ? `ยังไม่อ่าน ${unreadCount} รายการ` : 'อ่านครบทั้งหมดแล้ว'}
                    </p>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {items.length > 0 ? (
                      <>
                        <button
                          type="button"
                          onClick={handleMarkAllRead}
                          title="ทำเครื่องหมายว่าอ่านทั้งหมด"
                          aria-label="ทำเครื่องหมายว่าอ่านทั้งหมด"
                          className="w-10 h-10 rounded-full bg-[#f1f5f9] hover:bg-[#e2e8f0] text-[#2563eb] flex items-center justify-center cursor-pointer active:scale-[0.94] transition-all"
                        >
                          <CheckCheck className="w-[18px] h-[18px]" />
                        </button>
                        <button
                          type="button"
                          onClick={handleClearAll}
                          title="ลบรายการทั้งหมด"
                          aria-label="ลบรายการทั้งหมด"
                          className="w-10 h-10 rounded-full bg-[#fff1f2] hover:bg-[#ffe4e6] text-[#b42318] flex items-center justify-center cursor-pointer active:scale-[0.94] transition-all"
                        >
                          <Trash2 className="w-[18px] h-[18px]" />
                        </button>
                      </>
                    ) : (
                      <div className="w-[48px] shrink-0" aria-hidden="true" />
                    )}
                  </div>
                </div>
              </header>

              {/* Feed List */}
              <div
                className="flex-1 overflow-y-auto px-4 sm:px-6 py-4 space-y-2.5 benchama-stagger"
                style={{ paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 1.5rem)' }}
              >
                {items.length === 0 ? (
                  <div className="py-24 text-center">
                    <div className="w-16 h-16 rounded-full bg-[#f1f5f9] text-[#94a3b8] flex items-center justify-center mx-auto mb-4">
                      <Bell className="w-7 h-7" />
                    </div>
                    <p className="text-[17px] font-bold text-[#334155]">
                      ไม่มีการแจ้งเตือนในขณะนี้
                    </p>
                    <p className="text-[14px] text-[#64748b] mt-1 max-w-[300px] mx-auto leading-relaxed">
                      ข้อความแชตใหม่ แท็กชื่อ ความคิดเห็น และดาวจากเพื่อนจะปรากฏที่นี่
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
                    const isMenuOpen = actionMenuId === item.id;
                    return (
                      <div
                        key={item.id}
                        className={`animate-benchama-card relative rounded-[22px] p-4 flex items-start gap-3.5 transition-all ${
                          item.unread
                            ? 'bg-[#f4f8ff] ring-1 ring-[#dbeafe] hover:bg-[#eef5ff]'
                            : 'bg-white hover:bg-slate-50 border border-slate-100'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => handleSelectItem(item)}
                          className="flex-1 min-w-0 flex items-start gap-3.5 text-left cursor-pointer"
                        >
                          <div className="relative shrink-0 mt-0.5">
                            <div className="w-12.5 h-12.5 w-[50px] h-[50px] rounded-full bg-[#e8edf2] flex items-center justify-center overflow-hidden shrink-0">
                              {item.actorAvatar ? (
                                <img
                                  src={item.actorAvatar}
                                  alt=""
                                  className="w-full h-full object-cover"
                                />
                              ) : (
                                <User className="w-6 h-6 text-[#64748b]" />
                              )}
                            </div>
                            <span
                              className={`absolute -right-0.5 -bottom-0.5 w-6 h-6 rounded-full ring-2 ring-white flex items-center justify-center ${iconBg}`}
                            >
                              {item.kind === 'dm' && <MessageCircle className="w-3.5 h-3.5" />}
                              {item.kind === 'star' && <Star className="w-3.5 h-3.5" fill="currentColor" />}
                              {item.kind === 'mention' && <AtSign className="w-3.5 h-3.5" />}
                              {item.kind === 'comment' && <MessageSquare className="w-3.5 h-3.5" />}
                            </span>
                          </div>

                          <div className="min-w-0 flex-1">
                            <div className="flex items-start justify-between gap-2">
                              <p className="text-[15px] font-bold text-[#1e293b] leading-snug line-clamp-1">
                                {item.title}
                              </p>
                              {item.unread && (
                                <span className="w-2.5 h-2.5 rounded-full bg-[#1477ff] shrink-0 mt-1.5 shadow-sm" />
                              )}
                            </div>
                            <p className="text-[14px] text-[#475569] leading-relaxed line-clamp-2 mt-1">
                              {item.body}
                            </p>
                            <p className="text-[12px] text-[#94a3b8] mt-2 tabular-nums">
                              {formatThaiDateTimeShort(item.createdAtIso)}
                            </p>
                          </div>
                        </button>

                        {/* Three dots action menu trigger */}
                        <div className="relative shrink-0">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setActionMenuId(isMenuOpen ? null : item.id);
                            }}
                            aria-label="ตัวเลือกเพิ่มเติม"
                            className="w-9 h-9 rounded-full hover:bg-slate-200/80 text-[#64748b] flex items-center justify-center cursor-pointer transition-colors"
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
                                className="animate-benchama-modal absolute right-0 top-11 z-50 min-w-[190px] rounded-[22px] bg-white border border-slate-100 shadow-[0_16px_40px_rgba(15,23,42,0.2)] p-1.5 space-y-0.5"
                                onClick={(e) => e.stopPropagation()}
                              >
                                <button
                                  type="button"
                                  role="menuitem"
                                  onClick={(e) => handleToggleItemRead(item, e)}
                                  className="w-full h-10 px-3.5 rounded-[16px] flex items-center gap-3 text-[13.5px] font-medium text-[#1e293b] hover:bg-[#f2f7ff] cursor-pointer transition-colors"
                                >
                                  <Check className="w-4.5 h-4.5 text-[#2563eb]" />
                                  <span>
                                    {item.unread ? 'ทำเครื่องหมายว่าอ่านแล้ว' : 'ทำเครื่องหมายว่ายังไม่อ่าน'}
                                  </span>
                                </button>
                                <button
                                  type="button"
                                  role="menuitem"
                                  onClick={(e) => handleDeleteItem(item.id, e)}
                                  className="w-full h-10 px-3.5 rounded-[16px] flex items-center gap-3 text-[13.5px] font-medium text-[#b42318] hover:bg-[#fff1f2] cursor-pointer transition-colors"
                                >
                                  <Trash2 className="w-4.5 h-4.5" />
                                  <span>ลบการแจ้งเตือนนี้</span>
                                </button>
                              </div>
                            </>
                          )}
                        </div>
                      </div>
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
      className={`relative w-[48px] h-[48px] rounded-full bg-white text-[#1e293b] shadow-[0_6px_18px_rgba(15,23,42,0.12)] ring-1 ring-white/80 hover:bg-[#f8fbff] active:scale-[0.94] transition flex items-center justify-center shrink-0 cursor-pointer ${className}`}
    >
      <Bell className="w-[22px] h-[22px]" strokeWidth={2.2} />
      {unreadCount > 0 && (
        <span className="absolute -top-0.5 -right-0.5 min-w-[19px] h-[19px] px-1 rounded-full bg-[#ef4444] text-white text-[10.5px] font-bold flex items-center justify-center ring-2 ring-white tabular-nums">
          {unreadCount > 99 ? '99+' : unreadCount}
        </span>
      )}
    </button>
  );
}
