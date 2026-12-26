import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type CSSProperties,
  type KeyboardEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import {
  AlertCircle,
  BookOpen,
  CalendarCheck2,
  Camera,
  Check,
  CheckCheck,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Download,
  FileText,
  IdCard,
  Image as ImageIcon,
  ImageOff,
  MessageSquareText,
  Mic,
  MoreHorizontal,
  Paperclip,
  Pin,
  PinOff,
  Plus,
  RotateCcw,
  RotateCw,
  Send,
  Share2,
  Smile,
  SmilePlus,
  Star,
  Trash2,
  User,
  X,
} from './AppIcons';
import {
  formatClassLabel,
  formatRoomSyncCode,
  isAccountActiveNow,
  isOfficialSystemAccount,
  listAllAccounts,
  resizeImageFileToDataUrl,
  subscribeAccountsUpdated,
  type BenchamaAccount,
} from '../lib/benchamaAuth';
import { useAppLanguage } from '../lib/benchamaI18n';
import {
  ATTENDANCE_META,
  formatThaiDateFromKey,
  getTodayAttendance,
  incrementTaskShareCount,
  isTaskVisibleToRoom,
  listTasks,
  type TaskItem,
} from '../lib/benchamaData';
import {
  incrementPostShareCount,
  listPosts,
  type DiscussionPost,
} from '../lib/benchamaDiscussion';
import {
  DM_MAX_PINNED_PEERS,
  DM_MAX_VOICE_BASE64_LEN,
  DM_MAX_VOICE_SECONDS,
  DM_THEME_PRESETS,
  buildAttendanceDmCard,
  buildNextClassDmCard,
  buildPostDmCard,
  buildProfileDmCard,
  buildStarsDmCard,
  buildTaskDmCard,
  canDeleteDirectMessage,
  cancelDirectMessage,
  deleteDirectMessage,
  extractDominantAccentColor,
  formatDmFileSize,
  getDmDisplayName,
  getDmPreviewText,
  getDmThreadId,
  getDmThreadTheme,
  hideDmThread,
  isDmImageExpired,
  listDmThreads,
  listThreadMessages,
  markDmThreadRead,
  purgeExpiredDmImages,
  readDmFileAsDataUrl,
  retryDirectMessage,
  saveDmImageToPhotos,
  saveDmThreadTheme,
  sendDirectMessage,
  toggleDirectMessageReaction,
  togglePinDmPeer,
  type DirectMessage,
  type DmFileAttachment,
  type DmSharedCard,
  type DmThreadSummary,
  type DmThreadTheme,
} from '../lib/benchamaDm';
import { DATA_EVENTS } from '../lib/benchamaEvents';
import {
  getUserReactionPrefs,
  recordRecentEmoji,
  subscribeReactionPrefs,
  type EmojiReaction,
  type UserReactionPrefs,
} from '../lib/benchamaReactions';
import {
  formatStarCount,
  getProfileStarCount,
} from '../lib/benchamaStars';
import {
  resolveCardFoil,
  resolveCardStyle,
  resolveCardTexture,
} from '../lib/benchamaTheme';
import { ActivityOverviewCard } from './ActivityOverviewCard';
import { DmEditChatPage } from './DmEditChatPage';
import { DmEmojiModal } from './DmEmojiModal';
import {
  DmInboxCardPreview,
  DmSharedCardBubble,
} from './DmSharedCardView';
import { DmThemeBackdrop } from './DmThemeBackdrop';
import { DmWaveformAudioPlayer } from './DmWaveformAudioPlayer';
import { FixedHeaderFadeScrim } from './FixedHeaderFadeScrim';
import { MentionText } from './MentionTools';
import { PullToRefresh } from './PullToRefresh';
import { ShareCardView } from './ShareCardView';
import { ShareToDmPickerModal } from './ShareToDmPickerModal';
import { SharedContentDetailView } from './SharedContentDetailView';
import { StudentIdCard3D } from './StudentIdCard3D';
import { SearchUicon } from './Uicons';
import { UserPostsSection } from './UserPostsSection';
import { VerifiedBadge } from './VerifiedBadge';
import { ViewportPortal } from './ViewportPortal';

interface DmTabProps {
  account: BenchamaAccount;
  initialPeerAccountId: string | null;
  onPeerChange: (peerAccountId: string | null) => void;
  onGoToSearch: () => void;
}

function formatShortTime(tsMs: number): string {
  const date = new Date(tsMs);
  const now = new Date();
  const sameDay =
    date.getFullYear() === now.getFullYear() &&
    date.getMonth() === now.getMonth() &&
    date.getDate() === now.getDate();
  if (sameDay) {
    return `${String(date.getHours()).padStart(2, '0')}:${String(
      date.getMinutes()
    ).padStart(2, '0')}`;
  }
  return `${date.getDate()}/${date.getMonth() + 1}`;
}

function formatDuration(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

function pickSupportedAudioMime(): string {
  if (typeof MediaRecorder === 'undefined') return '';
  const candidates = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/mp4',
    'audio/ogg;codecs=opus',
  ];
  for (const type of candidates) {
    try {
      if (MediaRecorder.isTypeSupported(type)) return type;
    } catch {
      // Try next
    }
  }
  return '';
}

function isOnlyFewEmojis(text: string): boolean {
  const trimmed = text.trim();
  if (!trimmed || trimmed.length > 16) return false;
  return /^(?:\p{Extended_Pictographic}|\u200d|\ufe0f|\s){1,3}$/u.test(trimmed);
}

export function DmTab({
  account,
  initialPeerAccountId,
  onPeerChange,
  onGoToSearch,
}: DmTabProps) {
  const { t } = useAppLanguage();
  const [accountsVersion, setAccountsVersion] = useState(0);
  const [dmVersion, setDmVersion] = useState(0);
  const [starVersion, setStarVersion] = useState(0);
  const [actionThread, setActionThread] = useState<DmThreadSummary | null>(null);
  const [inboxNotice, setInboxNotice] = useState<string | null>(null);

  useEffect(() => {
    return subscribeAccountsUpdated(() => setAccountsVersion((v) => v + 1));
  }, []);

  useEffect(() => {
    purgeExpiredDmImages();
    const onDm = () => {
      purgeExpiredDmImages();
      setDmVersion((v) => v + 1);
    };
    const onStars = () => setStarVersion((v) => v + 1);
    window.addEventListener(DATA_EVENTS.directMessages, onDm);
    window.addEventListener(DATA_EVENTS.profileStars, onStars);
    return () => {
      window.removeEventListener(DATA_EVENTS.directMessages, onDm);
      window.removeEventListener(DATA_EVENTS.profileStars, onStars);
    };
  }, []);

  useEffect(() => {
    if (!inboxNotice) return;
    const t = window.setTimeout(() => setInboxNotice(null), 2800);
    return () => window.clearTimeout(t);
  }, [inboxNotice]);

  const accountsById = useMemo(() => {
    const map = new Map<string, BenchamaAccount>();
    for (const acc of listAllAccounts()) {
      map.set(acc.id, acc);
    }
    return map;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [accountsVersion]);

  const threads = useMemo(() => {
    return listDmThreads(account.id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [account.id, dmVersion]);

  const activePeer = initialPeerAccountId
    ? accountsById.get(initialPeerAccountId) ?? null
    : null;

  if (activePeer && activePeer.id !== account.id) {
    return (
      <DmChatOverlay
        account={account}
        peer={activePeer}
        accountsById={accountsById}
        dmVersion={dmVersion}
        starVersion={starVersion}
        onBack={() => onPeerChange(null)}
        onOpenPeer={onPeerChange}
      />
    );
  }

  return (
    <PullToRefresh onRefresh={() => setDmVersion((v) => v + 1)}>
      <ViewportPortal>
        <header
          className="fixed top-0 inset-x-0 z-20 pointer-events-none px-5 sm:px-6"
          style={{ paddingTop: 'calc(env(safe-area-inset-top, 0px) + 0.75rem)' }}
        >
          <FixedHeaderFadeScrim height="6.75rem" />
          <div className="relative z-10 w-full max-w-[440px] md:max-w-[760px] mx-auto flex items-center justify-between gap-3">
            <div className="min-w-0 [text-shadow:0_1px_12px_rgba(255,255,255,0.92)]">
              <h1 className="text-[28px] sm:text-[32px] leading-tight font-bold tracking-[-0.02em] text-[#222831]">
                DM
              </h1>
              <p className="mt-0.5 text-[13.5px] text-[#5c6d80] tabular-nums">
                {threads.length > 0
                  ? t(`${threads.length} แชท`, `${threads.length} chats`)
                  : t('ข้อความส่วนตัว', 'Direct messages')}
              </p>
            </div>

            <button
              type="button"
              onClick={onGoToSearch}
              className="pointer-events-auto benchama-primary-btn h-[42px] px-4 text-[14px] font-semibold inline-flex items-center gap-2 shrink-0 cursor-pointer shadow-[0_8px_22px_var(--app-accent-shadow)]"
            >
              <SearchUicon className="w-4 h-4" strokeWidth={2.5} />
              <span>{t('ค้นหาผู้ใช้', 'Search')}</span>
            </button>
          </div>
        </header>
      </ViewportPortal>

      <div
        className="w-full max-w-[440px] md:max-w-[760px] mx-auto px-5 sm:px-6 pb-28"
        style={{ paddingTop: 'calc(env(safe-area-inset-top, 0px) + 6rem)' }}
      >

        {threads.length === 0 ? (
          <div className="benchama-card animate-benchama-card px-6 py-10 text-center">
            <span className="w-12 h-12 rounded-full bg-[var(--app-accent-tint)] text-[var(--app-accent)] flex items-center justify-center mx-auto mb-3">
              <Send className="w-5 h-5" strokeWidth={2.2} />
            </span>
            <p className="text-[16px] font-semibold text-[#2b3036]">
              ยังไม่มีข้อความ
            </p>
            <button
              type="button"
              onClick={onGoToSearch}
              className="mt-4 h-[42px] px-5 rounded-full border border-[#d6dfe8] bg-white hover:bg-[#f4f7fb] text-[14px] font-semibold text-[#2b3036] inline-flex items-center gap-2 transition-colors cursor-pointer"
            >
              <SearchUicon className="w-4 h-4" strokeWidth={2.4} />
              <span>ค้นหาผู้ใช้</span>
            </button>
          </div>
        ) : (
          <ul className="space-y-2.5 benchama-stagger">
            {threads.map((thread) => {
              const peer = accountsById.get(thread.peerAccountId);
              if (!peer) return null;
              return (
                <DmInboxRow
                  key={thread.threadId}
                  accountId={account.id}
                  thread={thread}
                  peer={peer}
                  accountsById={accountsById}
                  onOpen={() => onPeerChange(peer.id)}
                  onOpenActions={() => setActionThread(thread)}
                />
              );
            })}
          </ul>
        )}
      </div>

      {/* Long-press / ••• Inbox Actions Sheet (Pin up to 3 & Delete/Hide history) */}
      {actionThread && (() => {
        const peer = accountsById.get(actionThread.peerAccountId);
        const peerName = getDmDisplayName(account.id, peer);
        const isPinned = actionThread.isPinned;
        return (
          <ViewportPortal lockScroll>
            <div
              className="animate-benchama-backdrop fixed inset-0 z-[88] bg-slate-900/40 backdrop-blur-[4px] flex items-end sm:items-center justify-center sm:p-6"
              role="dialog"
              aria-modal="true"
              aria-label={`จัดการแชตกับ ${peerName}`}
              onClick={() => setActionThread(null)}
            >
              <div
                className="animate-benchama-sheet sm:animate-benchama-modal w-full max-w-[380px] rounded-t-[28px] sm:rounded-[28px] bg-white shadow-[0_24px_60px_rgba(15,23,42,0.22)] p-5 space-y-2.5"
                style={{ paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 1.25rem)' }}
                onClick={(e) => e.stopPropagation()}
              >
                <div className="sm:hidden -mt-2 mb-2 flex justify-center">
                  <span className="w-10 h-1 rounded-full bg-slate-300" />
                </div>
                <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-100">
                  <div className="min-w-0">
                    <p className="text-[16px] font-bold text-[#1e293b] flex items-center gap-1 min-w-0">
                      <span className="truncate">{peerName}</span>
                      <VerifiedBadge handle={peer?.handle} className="w-4 h-4" />
                    </p>
                    {peer?.handle && (
                      <p className="text-[12.5px] text-[#64748b] truncate">
                        @{peer.handle}
                      </p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => setActionThread(null)}
                    aria-label="ปิด"
                    className="w-9 h-9 rounded-full hover:bg-slate-100 text-[#64748b] flex items-center justify-center cursor-pointer"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    const res = togglePinDmPeer(account.id, actionThread.peerAccountId);
                    setActionThread(null);
                    if (!res.ok) {
                      setInboxNotice(res.error || `ปักหมุดได้สูงสุด ${DM_MAX_PINNED_PEERS} คน`);
                    } else {
                      setInboxNotice(
                        res.pinned ? `ปักหมุดแชตกับ ${peerName} แล้ว` : 'เลิกปักหมุดแล้ว'
                      );
                    }
                  }}
                  className="w-full h-[46px] px-4 rounded-full bg-[#f4f7fb] hover:bg-[#e8eff7] text-[#1e293b] text-[14.5px] font-semibold flex items-center gap-3 transition-colors cursor-pointer"
                >
                  {isPinned ? (
                    <>
                      <PinOff className="w-4.5 h-4.5 text-[#64748b] shrink-0" />
                      <span>เลิกปักหมุดแชต</span>
                    </>
                  ) : (
                    <>
                      <Pin className="w-4.5 h-4.5 text-[var(--app-accent)] shrink-0" />
                      <span>ปักหมุดไว้ด้านบน (สูงสุด {DM_MAX_PINNED_PEERS} คน)</span>
                    </>
                  )}
                </button>

                {actionThread.unreadCount > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      markDmThreadRead(account.id, actionThread.peerAccountId);
                      setActionThread(null);
                      setInboxNotice('ทำเครื่องหมายว่าอ่านแล้ว');
                    }}
                    className="w-full h-[46px] px-4 rounded-full bg-[#eef5ff] hover:bg-[#e0effe] text-[var(--app-accent)] text-[14.5px] font-semibold flex items-center gap-3 transition-colors cursor-pointer"
                  >
                    <CheckCheck className="w-4.5 h-4.5 shrink-0" />
                    <span>ทำเครื่องหมายว่าอ่านแล้ว</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => {
                    hideDmThread(account.id, actionThread.peerAccountId);
                    setActionThread(null);
                    setInboxNotice('ลบประวัติและซ่อนแชตแล้ว');
                  }}
                  className="w-full h-[46px] px-4 rounded-full bg-[#fff1f2] hover:bg-[#ffe4e6] text-[#b42318] text-[14.5px] font-semibold flex items-center gap-3 transition-colors cursor-pointer"
                >
                  <Trash2 className="w-4.5 h-4.5 shrink-0" />
                  <span>ลบประวัติการแชต</span>
                </button>
              </div>
            </div>
          </ViewportPortal>
        );
      })()}

      {inboxNotice && (
        <ViewportPortal>
          <div
            role="status"
            aria-live="polite"
            className="fixed left-1/2 -translate-x-1/2 z-[95] px-4 max-w-[calc(100vw-2rem)]"
            style={{ bottom: 'calc(env(safe-area-inset-bottom, 0px) + 5.5rem)' }}
          >
            <div className="animate-benchama-modal rounded-full bg-[#1e293b] text-white px-4 py-2 text-[13.5px] font-semibold shadow-lg whitespace-nowrap">
              {inboxNotice}
            </div>
          </div>
        </ViewportPortal>
      )}
    </PullToRefresh>
  );
}

function DmInboxRow({
  accountId,
  thread,
  peer,
  accountsById,
  onOpen,
  onOpenActions,
}: {
  accountId: string;
  thread: DmThreadSummary;
  peer: BenchamaAccount;
  accountsById: Map<string, BenchamaAccount>;
  onOpen: () => void;
  onOpenActions: () => void;
}) {
  const timerRef = useRef<number | null>(null);
  const startRef = useRef<{ x: number; y: number } | null>(null);
  const longPressedRef = useRef(false);

  const clearTimer = () => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    startRef.current = null;
  };

  useEffect(() => clearTimer, []);

  const peerName = getDmDisplayName(accountId, peer);
  const isMine = thread.lastMessage.senderAccountId === accountId;
  const sharedCard = thread.lastMessage.sharedCard ?? null;
  const preview = getDmPreviewText(thread.lastMessage);
  const unread = thread.unreadCount > 0;

  return (
    <li className="group relative">
      <button
        type="button"
        onPointerDown={(e) => {
          if (e.pointerType === 'mouse' && e.button !== 0) return;
          longPressedRef.current = false;
          startRef.current = { x: e.clientX, y: e.clientY };
          timerRef.current = window.setTimeout(() => {
            longPressedRef.current = true;
            timerRef.current = null;
            if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
              try {
                navigator.vibrate(14);
              } catch {
                // Ignore
              }
            }
            onOpenActions();
          }, 480);
        }}
        onPointerMove={(e) => {
          if (!startRef.current) return;
          if (
            Math.hypot(e.clientX - startRef.current.x, e.clientY - startRef.current.y) > 10
          ) {
            clearTimer();
          }
        }}
        onPointerUp={clearTimer}
        onPointerCancel={clearTimer}
        onPointerLeave={clearTimer}
        onContextMenu={(e) => {
          e.preventDefault();
          clearTimer();
          onOpenActions();
        }}
        onClick={() => {
          if (longPressedRef.current) {
            longPressedRef.current = false;
            return;
          }
          onOpen();
        }}
        className={`benchama-card w-full px-4 py-3.5 flex items-center gap-3.5 hover:bg-[#f6f9ff] active:scale-[0.99] transition-all text-left cursor-pointer select-none sm:select-text ${
          thread.isPinned ? 'ring-1 ring-[var(--app-accent-ring)]' : ''
        }`}
      >
        <div className="w-12 h-12 rounded-full bg-[#eef5ff] border-2 border-[#c8dfff] flex items-center justify-center overflow-hidden shrink-0">
          {peer.profile.avatarDataUrl ? (
            <img
              src={peer.profile.avatarDataUrl}
              alt={peerName}
              className="w-full h-full object-cover"
            />
          ) : (
            <User className="w-6 h-6 text-[#5a9fff]" />
          )}
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[15.5px] font-bold text-[#2b3036] truncate flex items-center gap-1.5 min-w-0">
              {thread.isPinned && (
                <Pin className="w-3.5 h-3.5 text-[var(--app-accent)] shrink-0" />
              )}
              <span className="truncate">{peerName}</span>
              <VerifiedBadge
                handle={peer.handle}
                className="w-[15px] h-[15px]"
              />
            </p>
            <span className="text-[11.5px] text-[#7c8c9e] shrink-0 tabular-nums">
              {formatShortTime(thread.lastMessage.createdAtMs)}
            </span>
          </div>

          <div className="mt-0.5 flex items-center justify-between gap-2">
            <div className="min-w-0 flex-1">
              {sharedCard ? (
                <DmInboxCardPreview
                  card={sharedCard}
                  accountsById={accountsById}
                  isMine={isMine}
                  unread={unread}
                />
              ) : (
                <p
                  className={`text-[13.5px] truncate ${
                    unread ? 'font-semibold text-[#2b3036]' : 'text-[#64748b]'
                  }`}
                >
                  {isMine ? 'คุณ: ' : ''}
                  {preview}
                </p>
              )}
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              {isMine && thread.lastMessage.sendStatus === 'failed' && (
                <span className="text-[11px] font-semibold text-[#dc2626]">
                  ส่งไม่สำเร็จ
                </span>
              )}
              {isMine &&
                thread.lastMessage.sendStatus !== 'failed' &&
                thread.lastMessage.sendStatus !== 'sending' &&
                (thread.lastMessage.readAtMs ? (
                  <span className="text-[11px] font-semibold text-[var(--app-accent)]">
                    อ่านแล้ว
                  </span>
                ) : (
                  <span className="text-[11px] text-[#7c8c9e]">ส่งแล้ว</span>
                ))}
              {unread ? (
                <span className="min-w-[20px] h-[20px] px-1.5 rounded-full bg-[var(--app-accent)] text-white text-[11px] font-bold flex items-center justify-center shrink-0 tabular-nums">
                  {thread.unreadCount > 99 ? '99+' : thread.unreadCount}
                </span>
              ) : (
                <ChevronRight className="w-4 h-4 text-[#98a6b5] shrink-0" />
              )}
            </div>
          </div>
        </div>
      </button>
    </li>
  );
}

function DmChatOverlay({
  account,
  peer,
  accountsById,
  dmVersion,
  starVersion,
  onBack,
  onOpenPeer,
}: {
  account: BenchamaAccount;
  peer: BenchamaAccount;
  accountsById: Map<string, BenchamaAccount>;
  dmVersion: number;
  starVersion: number;
  onBack: () => void;
  onOpenPeer: (peerAccountId: string) => void;
}) {
  const [text, setText] = useState('');
  const [pendingImage, setPendingImage] = useState<string | null>(null);
  const [pendingFile, setPendingFile] = useState<DmFileAttachment | null>(null);
  const [showEmojiInsertModal, setShowEmojiInsertModal] = useState(false);
  const [showAttachSheet, setShowAttachSheet] = useState(false);
  const [attachMenuStyle, setAttachMenuStyle] = useState<CSSProperties | null>(null);
  const [contentPickerKind, setContentPickerKind] = useState<'post' | 'task' | null>(null);
  const [openedSharedContent, setOpenedSharedContent] = useState<{
    kind: 'post' | 'task';
    id: string;
  } | null>(null);
  const [contentVersion, setContentVersion] = useState(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [lightboxImage, setLightboxImage] = useState<string | null>(null);
  const [savingPhoto, setSavingPhoto] = useState(false);

  // Per-thread chat theme
  const threadId = useMemo(
    () => getDmThreadId(account.id, peer.id),
    [account.id, peer.id]
  );
  const [chatTheme, setChatTheme] = useState<DmThreadTheme>(() =>
    getDmThreadTheme(getDmThreadId(account.id, peer.id))
  );
  const [showThemeSheet, setShowThemeSheet] = useState(false);
  const themeBgInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setChatTheme(getDmThreadTheme(threadId));
  }, [threadId]);

  const applyChatTheme = (next: DmThreadTheme) => {
    setChatTheme(next);
    saveDmThreadTheme(threadId, next);
  };

  const handleThemeWallpaperPick = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const dataUrl = await resizeImageFileToDataUrl(file, 1080, 0.8);
      const accentColor = await extractDominantAccentColor(dataUrl);
      applyChatTheme({
        presetId: 'custom',
        accentColor,
        bgImageDataUrl: dataUrl,
      });
      setShareNotice('เปลี่ยนธีมสีจากภาพพื้นหลังแล้ว');
    } catch {
      setErrorMsg('ไม่สามารถโหลดรูปพื้นหลังได้');
    }
  };

  const handleSaveLightboxImage = async () => {
    if (!lightboxImage || savingPhoto) return;
    setSavingPhoto(true);
    try {
      const mode = await saveDmImageToPhotos(lightboxImage);
      setShareNotice(mode === 'shared' ? 'พร้อมบันทึกลงรูปภาพแล้ว' : 'บันทึกภาพแล้ว');
    } catch {
      setErrorMsg('ไม่สามารถบันทึกภาพได้ กรุณาลองใหม่');
    } finally {
      setSavingPhoto(false);
    }
  };

  // Reaction state
  const [prefs, setPrefs] = useState<UserReactionPrefs>(() =>
    getUserReactionPrefs(account.id)
  );
  const [reactTargetMsg, setReactTargetMsg] = useState<DirectMessage | null>(null);
  const [fullReactTargetMsg, setFullReactTargetMsg] = useState<DirectMessage | null>(
    null
  );
  const [inspectReactionsMsg, setInspectReactionsMsg] = useState<DirectMessage | null>(
    null
  );

  // Profile preview & re-share state
  const [previewProfile, setPreviewProfile] = useState<BenchamaAccount | null>(null);
  const [shareCardTarget, setShareCardTarget] = useState<BenchamaAccount | null>(null);
  const [sharePickerCard, setSharePickerCard] = useState<DmSharedCard | null>(null);
  const [shareNotice, setShareNotice] = useState<string | null>(null);

  // Voice recording state
  const [isRecording, setIsRecording] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const recordChunksRef = useRef<Blob[]>([]);
  const recordTimerRef = useRef<number | null>(null);
  const recordSecondsRef = useRef(0);
  const recordCancelRef = useRef(false);

  const imageInputRef = useRef<HTMLInputElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const attachBtnRef = useRef<HTMLButtonElement | null>(null);
  const endOfMessagesRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const bump = () => setContentVersion((v) => v + 1);
    window.addEventListener(DATA_EVENTS.posts, bump);
    window.addEventListener(DATA_EVENTS.tasks, bump);
    return () => {
      window.removeEventListener(DATA_EVENTS.posts, bump);
      window.removeEventListener(DATA_EVENTS.tasks, bump);
    };
  }, []);

  const existingPostIds = useMemo(() => {
    void contentVersion;
    return new Set(listPosts().map((p) => p.id));
  }, [contentVersion]);

  const existingTaskIds = useMemo(() => {
    void contentVersion;
    return new Set(listTasks().map((t) => t.id));
  }, [contentVersion]);

  useEffect(() => {
    if (!showAttachSheet) {
      setAttachMenuStyle(null);
      return;
    }
    const updatePosition = () => {
      const btn = attachBtnRef.current;
      const vv = window.visualViewport;
      const vpTop = vv?.offsetTop ?? 0;
      const vpLeft = vv?.offsetLeft ?? 0;
      const vpWidth = vv?.width ?? window.innerWidth;
      const vpHeight = vv?.height ?? window.innerHeight;
      const vpBottom = vpTop + vpHeight;
      const margin = 12;
      const menuWidth = Math.min(376, Math.max(240, vpWidth - margin * 2));

      let anchorBottom = vpBottom - 84;
      let preferredLeft = vpLeft + (vpWidth - menuWidth) / 2;

      if (btn) {
        const rect = btn.getBoundingClientRect();
        if (rect.height > 0) {
          anchorBottom = Math.min(rect.top - 10, vpBottom - margin);
          preferredLeft = rect.left - 8;
        }
      }

      const minLeft = vpLeft + margin;
      const maxLeft = Math.max(minLeft, vpLeft + vpWidth - menuWidth - margin);
      const clampedLeft = Math.min(Math.max(preferredLeft, minLeft), maxLeft);
      const maxAllowedHeight = Math.max(160, anchorBottom - (vpTop + margin));
      const cssBottom = Math.max(margin, window.innerHeight - anchorBottom);

      setAttachMenuStyle({
        left: `${Math.round(clampedLeft)}px`,
        width: `${Math.round(menuWidth)}px`,
        bottom: `${Math.round(cssBottom)}px`,
        maxHeight: `${Math.round(maxAllowedHeight)}px`,
      });
    };

    updatePosition();
    const vv = window.visualViewport;
    window.addEventListener('resize', updatePosition);
    window.addEventListener('scroll', updatePosition, true);
    vv?.addEventListener('resize', updatePosition);
    vv?.addEventListener('scroll', updatePosition);
    return () => {
      window.removeEventListener('resize', updatePosition);
      window.removeEventListener('scroll', updatePosition, true);
      vv?.removeEventListener('resize', updatePosition);
      vv?.removeEventListener('scroll', updatePosition);
    };
  }, [showAttachSheet]);

  useEffect(() => {
    setPrefs(getUserReactionPrefs(account.id));
    return subscribeReactionPrefs(account.id, setPrefs);
  }, [account.id]);

  const messages = useMemo(() => {
    return listThreadMessages(account.id, peer.id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [account.id, peer.id, dmVersion]);

  const unreadIncomingCount = useMemo(() => {
    return messages.filter(
      (m) =>
        m.recipientAccountId === account.id &&
        !m.readAtMs &&
        m.sendStatus !== 'failed' &&
        m.sendStatus !== 'sending'
    ).length;
  }, [messages, account.id]);

  const lastMineSentId = useMemo(() => {
    for (let i = messages.length - 1; i >= 0; i -= 1) {
      const m = messages[i];
      if (m.senderAccountId === account.id && m.sendStatus !== 'failed') {
        return m.id;
      }
    }
    return null;
  }, [messages, account.id]);

  useEffect(() => {
    markDmThreadRead(account.id, peer.id);
  }, [account.id, peer.id, messages.length, unreadIncomingCount]);

  useEffect(() => {
    endOfMessagesRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages.length, peer.id]);

  useEffect(() => {
    if (!errorMsg) return;
    const t = window.setTimeout(() => setErrorMsg(null), 3500);
    return () => window.clearTimeout(t);
  }, [errorMsg]);

  useEffect(() => {
    if (!shareNotice) return;
    const t = window.setTimeout(() => setShareNotice(null), 2400);
    return () => window.clearTimeout(t);
  }, [shareNotice]);

  // Live previews for the share-status sheet
  const liveTodayAtt = useMemo(() => getTodayAttendance(account.id), [account.id, dmVersion]);
  const liveNextClassPreview = useMemo(
    () => buildNextClassDmCard(account),
    [account, dmVersion]
  );
  const liveMyStars = useMemo(() => {
    void starVersion;
    return getProfileStarCount(account.id);
  }, [account.id, starVersion]);

  const stopStreamAndTimer = () => {
    if (recordTimerRef.current !== null) {
      window.clearInterval(recordTimerRef.current);
      recordTimerRef.current = null;
    }
    if (mediaStreamRef.current) {
      for (const track of mediaStreamRef.current.getTracks()) {
        track.stop();
      }
      mediaStreamRef.current = null;
    }
  };

  useEffect(() => {
    return () => {
      recordCancelRef.current = true;
      try {
        if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
          mediaRecorderRef.current.stop();
        }
      } catch {
        // Ignore cleanup errors
      }
      stopStreamAndTimer();
    };
  }, []);

  const handleImagePick = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await resizeImageFileToDataUrl(file, 1080, 0.78);
      if (dataUrl.length > 680_000) {
        const smaller = await resizeImageFileToDataUrl(file, 760, 0.68);
        setPendingImage(smaller);
      } else {
        setPendingImage(dataUrl);
      }
      setShowAttachSheet(false);
    } catch {
      setErrorMsg('ไม่สามารถโหลดรูปภาพได้ กรุณาลองไฟล์อื่น');
    }
  };

  const handleFilePick = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const att = await readDmFileAsDataUrl(file);
      setPendingFile(att);
      setShowAttachSheet(false);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'ไม่สามารถแนบไฟล์ได้'
      );
    }
  };

  const handleSend = async () => {
    if (sending) return;
    if (!text.trim() && !pendingImage && !pendingFile) return;
    setSending(true);
    setShowAttachSheet(false);
    try {
      const sent = await sendDirectMessage({
        senderAccountId: account.id,
        recipientAccountId: peer.id,
        text,
        imageDataUrl: pendingImage,
        fileAttachment: pendingFile,
      });
      if (sent) {
        setText('');
        setPendingImage(null);
        setPendingFile(null);
      }
    } catch {
      setErrorMsg('ส่งข้อความไม่สำเร็จ กรุณาลองใหม่');
    } finally {
      setSending(false);
    }
  };

  const handleSendSharedCard = async (card: DmSharedCard) => {
    if (sending) return;
    setSending(true);
    setShowAttachSheet(false);
    try {
      await sendDirectMessage({
        senderAccountId: account.id,
        recipientAccountId: peer.id,
        text: '',
        sharedCard: card,
      });
    } catch {
      setErrorMsg('ส่งการ์ดไม่สำเร็จ กรุณาลองใหม่');
    } finally {
      setSending(false);
    }
  };

  const handleComposerKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      void handleSend();
    }
  };

  const handleApplyReaction = (msg: DirectMessage, emoji: string) => {
    const clean = emoji.trim();
    if (!clean) return;
    recordRecentEmoji(account.id, clean);
    toggleDirectMessageReaction(msg.id, account.id, clean);
    setReactTargetMsg(null);
  };

  const startVoiceRecording = async () => {
    if (isRecording || sending) return;
    setShowAttachSheet(false);
    setErrorMsg(null);
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setErrorMsg('เบราว์เซอร์นี้ไม่รองรับการอัดเสียง');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;
      const mimeType = pickSupportedAudioMime();
      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType, audioBitsPerSecond: 32_000 })
        : new MediaRecorder(stream);

      recordChunksRef.current = [];
      recordSecondsRef.current = 0;
      recordCancelRef.current = false;
      setRecordSeconds(0);
      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          recordChunksRef.current.push(ev.data);
        }
      };

      recorder.onstop = () => {
        const wasCancelled = recordCancelRef.current;
        const duration = Math.max(1, recordSecondsRef.current);
        const recMime = recorder.mimeType || mimeType || 'audio/webm';
        const chunks = recordChunksRef.current;
        recordChunksRef.current = [];
        mediaRecorderRef.current = null;
        stopStreamAndTimer();
        setIsRecording(false);
        setRecordSeconds(0);

        if (wasCancelled || chunks.length === 0) return;
        const blob = new Blob(chunks, { type: recMime });
        const reader = new FileReader();
        reader.onerror = () => setErrorMsg('ไม่สามารถประมวลผลคลิปเสียงได้');
        reader.onload = () => {
          const dataUrl = String(reader.result || '');
          if (!dataUrl.startsWith('data:audio/')) {
            setErrorMsg('รูปแบบไฟล์เสียงไม่รองรับ');
            return;
          }
          if (dataUrl.length > DM_MAX_VOICE_BASE64_LEN) {
            setErrorMsg('คลิปเสียงยาวเกินไป กรุณาอัดสั้นลง');
            return;
          }
          void sendDirectMessage({
            senderAccountId: account.id,
            recipientAccountId: peer.id,
            text: '',
            voiceAttachment: {
              mimeType: recMime.split(';')[0] || 'audio/webm',
              durationSec: duration,
              dataUrl,
            },
          });
        };
        reader.readAsDataURL(blob);
      };

      recorder.start();
      setIsRecording(true);
      recordTimerRef.current = window.setInterval(() => {
        recordSecondsRef.current += 1;
        setRecordSeconds(recordSecondsRef.current);
        if (recordSecondsRef.current >= DM_MAX_VOICE_SECONDS) {
          if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
            mediaRecorderRef.current.stop();
          }
        }
      }, 1000);
    } catch {
      stopStreamAndTimer();
      setErrorMsg('ไม่สามารถเข้าถึงไมโครโฟนได้ กรุณาอนุญาตการใช้ไมค์');
    }
  };

  const stopVoiceRecording = (cancel: boolean) => {
    recordCancelRef.current = cancel;
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    } else {
      stopStreamAndTimer();
      setIsRecording(false);
      setRecordSeconds(0);
    }
  };

  const peerName = getDmDisplayName(account.id, peer);
  const peerClass = formatClassLabel(peer.profile, peer.handle);
  const peerActiveNow = isAccountActiveNow(peer);
  const canSend = Boolean(text.trim() || pendingImage || pendingFile);
  const recentFiltered = prefs.recentEmojis
    .filter((e) => !prefs.quickEmojis.includes(e))
    .slice(0, 2);
  const reactTargetMyEmoji =
    reactTargetMsg?.reactions?.find((r) => r.accountId === account.id)?.emoji ?? null;
  const fullReactMyEmoji =
    fullReactTargetMsg?.reactions?.find((r) => r.accountId === account.id)?.emoji ??
    null;

  const activePreset =
    chatTheme.presetId !== 'custom'
      ? DM_THEME_PRESETS.find((p) => p.id === chatTheme.presetId) ?? DM_THEME_PRESETS[0]
      : null;
  const activeAccent =
    chatTheme.presetId === 'custom'
      ? chatTheme.accentColor || '#1477ff'
      : activePreset && activePreset.id !== 'default'
        ? activePreset.accent
        : 'var(--app-accent)';
  const isDarkTheme = Boolean(
    activePreset?.isDark || (chatTheme.presetId === 'custom' && chatTheme.bgImageDataUrl)
  );
  const themeBgStyle =
    chatTheme.presetId === 'custom'
      ? { backgroundColor: '#0f172a' }
      : activePreset?.bgCss
        ? { backgroundImage: activePreset.bgCss }
        : undefined;

  return (
    <ViewportPortal lockScroll>
      <div
        className={`animate-benchama-slide-right fixed inset-0 z-50 flex flex-col ${
          activePreset?.bgCss || chatTheme.presetId === 'custom'
            ? ''
            : 'benchama-backdrop'
        }`}
        style={themeBgStyle}
      >
        {/* Custom uploaded wallpaper background OR animated theme overlay */}
        {chatTheme.presetId === 'custom' && chatTheme.bgImageDataUrl ? (
          <>
            <img
              src={chatTheme.bgImageDataUrl}
              alt=""
              aria-hidden="true"
              className="pointer-events-none fixed inset-0 w-full h-full object-cover"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none fixed inset-0 bg-slate-950/28"
            />
          </>
        ) : (
          <DmThemeBackdrop animationKey={activePreset?.animationKey} />
        )}

        <input
          ref={themeBgInputRef}
          type="file"
          accept="image/*,.heic,.heif,.jpg,.jpeg,.png,.webp"
          onChange={(e) => void handleThemeWallpaperPick(e)}
          className="sr-only"
          tabIndex={-1}
        />

        {/* Fixed transparent top bar */}
        <header
          className="fixed top-0 inset-x-0 z-20 pointer-events-none px-5 sm:px-6 pb-2 transition-colors"
          style={{ paddingTop: 'calc(env(safe-area-inset-top, 0px) + 0.75rem)' }}
        >
          <div className="w-full max-w-[720px] mx-auto min-h-[56px] flex items-center gap-2.5">
            <button
              type="button"
              onClick={onBack}
              aria-label="กลับหน้ารวมแชท"
              className={`pointer-events-auto w-[48px] h-[48px] rounded-full flex items-center justify-center shrink-0 active:scale-[0.94] transition-all cursor-pointer shadow-[0_6px_18px_rgba(15,23,42,0.12)] ${
                isDarkTheme
                  ? 'bg-slate-900/60 hover:bg-slate-900/80 text-white'
                  : 'bg-white/92 hover:bg-white text-[#2b3036]'
              }`}
            >
              <ChevronLeft className="w-6 h-6" strokeWidth={2.3} />
            </button>

            <button
              type="button"
              onClick={() => setPreviewProfile(peer)}
              className={`pointer-events-auto flex-1 min-w-0 h-[48px] flex items-center gap-2.5 text-left pl-1.5 pr-4 rounded-full transition-all active:scale-[0.985] cursor-pointer shadow-[0_6px_18px_rgba(15,23,42,0.1)] ${
                isDarkTheme
                  ? 'bg-slate-900/60 hover:bg-slate-900/75 text-white'
                  : 'bg-white/92 hover:bg-white text-[#222831]'
              }`}
            >
              <div className="w-9 h-9 rounded-full bg-[#eef5ff] border border-[#c8dfff] flex items-center justify-center overflow-hidden shrink-0">
                {peer.profile.avatarDataUrl ? (
                  <img
                    src={peer.profile.avatarDataUrl}
                    alt={peerName}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <User className="w-4.5 h-4.5 text-[#5a9fff]" />
                )}
              </div>

              <div className="min-w-0 flex-1">
                <p
                  className={`text-[14.5px] font-bold leading-tight flex items-center gap-1 min-w-0 ${
                    isDarkTheme ? 'text-white' : 'text-[#222831]'
                  }`}
                >
                  <span className="truncate">{peerName}</span>
                  <VerifiedBadge
                    handle={peer.handle}
                    className="w-[14px] h-[14px]"
                  />
                </p>
                <p
                  className={`text-[11.5px] leading-tight truncate flex items-center gap-1 ${
                    peerActiveNow
                      ? isDarkTheme
                        ? 'text-[#4ade80] font-semibold'
                        : 'text-[#16a34a] font-semibold'
                      : isDarkTheme
                        ? 'text-white/75'
                        : 'text-[#64748b]'
                  }`}
                >
                  {peerActiveNow ? (
                    <>
                      <span className="w-1.5 h-1.5 rounded-full bg-[#22c55e] shrink-0" />
                      <span>กำลังใช้งาน</span>
                    </>
                  ) : (
                    <span className="truncate">
                      @{peer.handle}
                      {peerClass ? ` · ${peerClass}` : ''}
                    </span>
                  )}
                </p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => setShowThemeSheet(true)}
              aria-label="แก้ไขแชต"
              className={`pointer-events-auto w-[48px] h-[48px] rounded-full flex items-center justify-center shrink-0 active:scale-[0.94] transition-all cursor-pointer shadow-[0_6px_18px_rgba(15,23,42,0.12)] ${
                isDarkTheme
                  ? 'bg-slate-900/60 hover:bg-slate-900/80 text-white'
                  : 'bg-white/92 hover:bg-white text-[#2b3036]'
              }`}
            >
              <MoreHorizontal className="w-5 h-5" strokeWidth={2.3} />
            </button>
          </div>
        </header>

        {/* Messages stream */}
        <div
          className="relative z-10 flex-1 overflow-y-auto px-4 sm:px-5"
          style={{
            paddingTop: 'calc(env(safe-area-inset-top, 0px) + 4.75rem)',
            paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 5.75rem)',
          }}
          onClick={() => {
            if (showAttachSheet) setShowAttachSheet(false);
          }}
        >
          <div className="w-full max-w-[720px] mx-auto space-y-3">
            {messages.length === 0 ? (
              <div className="py-16 text-center">
                <p
                  className={`text-[14px] ${
                    isDarkTheme ? 'text-white/80' : 'text-[#64748b]'
                  }`}
                >
                  เริ่มส่งข้อความถึง {peerName}
                </p>
              </div>
            ) : (
              messages.map((msg, idx) => {
                const prev = idx > 0 ? messages[idx - 1] : null;
                const showGroupTimestamp =
                  !prev || msg.createdAtMs - prev.createdAtMs > 3 * 60 * 1000;
                return (
                  <div key={msg.id} className="space-y-1.5">
                    {showGroupTimestamp && (
                      <div className="pt-2 pb-1 flex justify-center">
                        <span
                          className={`text-[11.5px] font-medium tabular-nums px-2.5 py-0.5 rounded-full ${
                            isDarkTheme
                              ? 'bg-black/28 text-white/85 backdrop-blur-xs'
                              : 'bg-white/65 text-[#64748b] backdrop-blur-xs'
                          }`}
                        >
                          {formatShortTime(msg.createdAtMs)}
                        </span>
                      </div>
                    )}
                    <DmMessageBubble
                      msg={msg}
                      isMine={msg.senderAccountId === account.id}
                      isLastMineSent={msg.id === lastMineSentId}
                      bubbleAccent={activeAccent}
                      isDarkTheme={isDarkTheme}
                      accountsById={accountsById}
                      existingPostIds={existingPostIds}
                      existingTaskIds={existingTaskIds}
                      onPreviewImage={setLightboxImage}
                      onOpenProfile={setPreviewProfile}
                      onOpenPost={(postId) => setOpenedSharedContent({ kind: 'post', id: postId })}
                      onOpenTask={(taskId) => setOpenedSharedContent({ kind: 'task', id: taskId })}
                      onLongPressReact={(target) => setReactTargetMsg(target)}
                      onInspectReactions={(target) => setInspectReactionsMsg(target)}
                      onRetrySend={(target) => void retryDirectMessage(target.id)}
                      onCancelSend={(target) => cancelDirectMessage(target.id)}
                    />
                  </div>
                );
              })
            )}
            <div ref={endOfMessagesRef} />
          </div>
        </div>

        {/* Share notice toast (floating above composer capsule) */}
        {shareNotice && (
          <div
            className="fixed inset-x-0 z-[80] px-4 flex justify-center pointer-events-none"
            style={{ bottom: 'calc(env(safe-area-inset-bottom, 0px) + 5rem)' }}
          >
            <div className="rounded-full bg-[#166534] text-white px-4 py-1.5 text-[13px] font-semibold shadow-lg">
              {shareNotice}
            </div>
          </div>
        )}

        {/* Error banner (floating above composer capsule) */}
        {errorMsg && (
          <div
            className="fixed inset-x-0 z-[80] px-4 pointer-events-auto"
            style={{ bottom: 'calc(env(safe-area-inset-bottom, 0px) + 5rem)' }}
          >
            <div
              role="alert"
              className="w-full max-w-[720px] mx-auto flex items-center gap-2 rounded-2xl bg-[#fff1f2] border border-[#fecdd3] px-3.5 py-2 text-[13px] text-[#b42318] shadow-md"
            >
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span className="flex-1">{errorMsg}</span>
              <button
                type="button"
                onClick={() => setErrorMsg(null)}
                aria-label="ปิด"
                className="p-0.5 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}

        {/* + Attach & Share Sheet rendered inside ViewportPortal so messages can NEVER cover or block taps */}
        {showAttachSheet && (
          <ViewportPortal lockScroll>
            <div
              className="animate-benchama-backdrop fixed inset-0 z-[85] bg-slate-900/20 backdrop-blur-[2px]"
              onClick={() => setShowAttachSheet(false)}
              aria-hidden="true"
            />
            <div
              className="fixed z-[90] rounded-[28px] bg-white p-2.5 shadow-[0_22px_56px_rgba(15,23,42,0.22)] border border-slate-100 space-y-2.5 animate-benchama-modal overflow-y-auto overscroll-contain"
              style={
                attachMenuStyle ?? {
                  left: '12px',
                  width: 'min(376px, calc(100vw - 24px))',
                  bottom: 'calc(env(safe-area-inset-bottom, 0px) + 5rem)',
                  maxHeight: '60dvh',
                }
              }
              role="dialog"
              aria-modal="true"
              aria-label="แนบไฟล์และแชร์การ์ด"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Row 1: Media attachments */}
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    if (imageInputRef.current) imageInputRef.current.value = '';
                    imageInputRef.current?.click();
                  }}
                  className="h-11 px-3 rounded-full bg-[#f4f7fb] hover:bg-[#e8eff7] text-[#222831] text-[13.5px] font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  <ImageIcon className="w-4 h-4 text-[var(--app-accent)] shrink-0" />
                  <span>รูปภาพ</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (fileInputRef.current) fileInputRef.current.value = '';
                    fileInputRef.current?.click();
                  }}
                  className="h-11 px-3 rounded-full bg-[#f4f7fb] hover:bg-[#e8eff7] text-[#222831] text-[13.5px] font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  <Paperclip className="w-4 h-4 text-[#64748b] shrink-0" />
                  <span>แนบไฟล์</span>
                </button>
              </div>

              {/* Row 2: Send Discussion Post or Task */}
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setShowAttachSheet(false);
                    setContentPickerKind('post');
                  }}
                  className="h-11 px-3 rounded-full bg-[#eff6ff] hover:bg-[#dbeafe] text-[#1d4ed8] text-[13px] font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                >
                  <MessageSquareText className="w-4 h-4 shrink-0" />
                  <span>ส่งโพสต์พูดคุย</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowAttachSheet(false);
                    setContentPickerKind('task');
                  }}
                  className="h-11 px-3 rounded-full bg-[#fffbeb] hover:bg-[#fef3c7] text-[#b45309] text-[13px] font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                >
                  <ClipboardList className="w-4 h-4 shrink-0" />
                  <span>ส่งงาน</span>
                </button>
              </div>

              {/* Row 3: BenchamaID status & star cards */}
              <div className="pt-2.5 border-t border-slate-100">
                <p className="text-[12px] font-semibold text-[#64748b] mb-2 pl-1">
                  แชร์สถานะและข้อมูล BenchamaID
                </p>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    disabled={sending}
                    onClick={() =>
                      void handleSendSharedCard(buildAttendanceDmCard(account))
                    }
                    className="p-2.5 rounded-[18px] bg-[#ecfdf5]/85 hover:bg-[#d1fae5]/80 disabled:opacity-60 border border-[#a7f3d0]/80 text-left flex items-center gap-2.5 transition-colors active:scale-[0.97] cursor-pointer"
                  >
                    <span className="w-9 h-9 rounded-full bg-[#10b981] text-white flex items-center justify-center shrink-0">
                      <CalendarCheck2 className="w-4.5 h-4.5" />
                    </span>
                    <div className="min-w-0">
                      <p className="text-[13px] font-bold text-[#065f46] leading-tight truncate">
                        วันนี้มาไหม
                      </p>
                      <p className="text-[11px] text-[#047857] truncate">
                        {liveTodayAtt
                          ? ATTENDANCE_META[liveTodayAtt.status].label
                          : 'ยังไม่เช็กชื่อ'}
                      </p>
                    </div>
                  </button>

                  <button
                    type="button"
                    disabled={sending}
                    onClick={() =>
                      void handleSendSharedCard(buildNextClassDmCard(account))
                    }
                    className="p-2.5 rounded-[18px] bg-[#eff6ff]/90 hover:bg-[#dbeafe]/85 disabled:opacity-60 border border-[#bfdbfe] text-left flex items-center gap-2.5 transition-colors active:scale-[0.97] cursor-pointer"
                  >
                    <span className="w-9 h-9 rounded-full bg-[#2563eb] text-white flex items-center justify-center shrink-0">
                      <BookOpen className="w-4.5 h-4.5" />
                    </span>
                    <div className="min-w-0">
                      <p className="text-[13px] font-bold text-[#1e3a8a] leading-tight truncate">
                        คาบถัดไป
                      </p>
                      <p className="text-[11px] text-[#1d4ed8] truncate">
                        {liveNextClassPreview.state === 'empty'
                          ? 'ยังไม่เพิ่มตาราง'
                          : liveNextClassPreview.subject}
                      </p>
                    </div>
                  </button>

                  <button
                    type="button"
                    disabled={sending}
                    onClick={() =>
                      void handleSendSharedCard(buildProfileDmCard(account))
                    }
                    className="p-2.5 rounded-[18px] bg-[#f5f3ff]/90 hover:bg-[#ede9fe] disabled:opacity-60 border border-[#ddd6fe] text-left flex items-center gap-2.5 transition-colors active:scale-[0.97] cursor-pointer"
                  >
                    <span className="w-9 h-9 rounded-full bg-[#7c3aed] text-white flex items-center justify-center shrink-0">
                      <IdCard className="w-4.5 h-4.5" />
                    </span>
                    <div className="min-w-0">
                      <p className="text-[13px] font-bold text-[#4c1d95] leading-tight truncate">
                        การ์ดโปรไฟล์
                      </p>
                      <p className="text-[11px] text-[#6d28d9] truncate">
                        @{account.handle}
                      </p>
                    </div>
                  </button>

                  <button
                    type="button"
                    disabled={sending}
                    onClick={() =>
                      void handleSendSharedCard(buildStarsDmCard(account))
                    }
                    className="p-2.5 rounded-[18px] bg-[#fffdf0] hover:bg-[#fef9c3]/80 disabled:opacity-60 border border-[#fde68a] text-left flex items-center gap-2.5 transition-colors active:scale-[0.97] cursor-pointer"
                  >
                    <span className="w-9 h-9 rounded-full bg-white border border-[#fde68a] flex items-center justify-center shrink-0">
                      <Star className="w-5 h-5" weight="fill" color="#facc15" />
                    </span>
                    <div className="min-w-0">
                      <p className="text-[13px] font-bold text-[#422006] leading-tight truncate">
                        การ์ดดาว
                      </p>
                      <p className="text-[11px] text-[#854d0e] tabular-nums truncate">
                        {formatStarCount(liveMyStars)} ดาว
                      </p>
                    </div>
                  </button>
                </div>
              </div>
            </div>
          </ViewportPortal>
        )}

        {/* Picker Modal for sending a Discussion Post or Task into DM */}
        {contentPickerKind && (
          <DmContentSharePicker
            kind={contentPickerKind}
            account={account}
            accountsById={accountsById}
            onClose={() => setContentPickerKind(null)}
            onSelectPost={(post) => {
              const author = accountsById.get(post.createdByAccountId);
              const card = buildPostDmCard({
                postId: post.id,
                authorAccountId: post.createdByAccountId,
                authorName: author?.profile.displayName || author?.handle || 'ผู้ใช้',
                authorHandle: author?.handle || 'user',
                text: post.text,
                hasImage: Boolean(post.imageDataUrl),
                hasFile: Boolean(post.fileAttachment),
                createdAt: post.createdAt,
              });
              setContentPickerKind(null);
              incrementPostShareCount(post.id);
              void handleSendSharedCard(card);
            }}
            onSelectTask={(task) => {
              const author = accountsById.get(task.createdByAccountId);
              const card = buildTaskDmCard({
                taskId: task.id,
                authorAccountId: task.createdByAccountId,
                authorName: author?.profile.displayName || author?.handle || 'ผู้ใช้',
                authorHandle: author?.handle || 'user',
                title: task.title,
                subject: task.subject,
                description: task.description,
                assignedDate: task.assignedDate,
                dueDate: task.dueDate,
              });
              setContentPickerKind(null);
              incrementTaskShareCount(task.id);
              void handleSendSharedCard(card);
            }}
          />
        )}

        {/* Floating Frosted-Glass Capsule Composer (NO bottom strip bar) */}
        <div
          className="fixed bottom-0 inset-x-0 z-30 pointer-events-none px-3.5 sm:px-5"
          style={{ paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 0.85rem)' }}
        >
          <div className="w-full max-w-[720px] mx-auto relative pointer-events-auto">
            {/* Hidden file inputs */}
            <input
              ref={imageInputRef}
              type="file"
              accept="image/*,.heic,.heif,.jpg,.jpeg,.png,.webp"
              onChange={(e) => void handleImagePick(e)}
              className="sr-only"
              tabIndex={-1}
            />
            <input
              ref={fileInputRef}
              type="file"
              onChange={(e) => void handleFilePick(e)}
              className="sr-only"
              tabIndex={-1}
            />

            {/* Pending attachments preview floating cleanly above capsule */}
            {(pendingImage || pendingFile) && (
              <div className="mb-2 flex items-center gap-2 flex-wrap px-1">
                {pendingImage && (
                  <div className="relative w-16 h-16 rounded-2xl overflow-hidden border border-white/60 bg-white/80 backdrop-blur-md shadow-md">
                    <img
                      src={pendingImage}
                      alt="รูปที่แนบ"
                      className="w-full h-full object-cover"
                    />
                    <button
                      type="button"
                      onClick={() => setPendingImage(null)}
                      aria-label="ลบรูปที่แนบ"
                      className="absolute top-1 right-1 w-5 h-5 rounded-full bg-slate-900/75 text-white flex items-center justify-center cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                )}
                {pendingFile && (
                  <div className="flex items-center gap-2 rounded-2xl bg-white/85 backdrop-blur-md px-3 py-2 text-[12.5px] text-[#2b3036] max-w-full shadow-md border border-white/60">
                    <FileText className="w-4 h-4 text-[var(--app-accent)] shrink-0" />
                    <span className="truncate max-w-[180px] font-medium">
                      {pendingFile.name}
                    </span>
                    <span className="text-[11px] text-[#64748b] shrink-0">
                      {formatDmFileSize(pendingFile.size)}
                    </span>
                    <button
                      type="button"
                      onClick={() => setPendingFile(null)}
                      aria-label="ลบไฟล์ที่แนบ"
                      className="w-5 h-5 rounded-full hover:bg-slate-200 flex items-center justify-center shrink-0 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* Disabled notice for official system accounts OR active voice recording capsule OR floating frosted-glass capsule */}
            {isOfficialSystemAccount(peer.handle) ? (
              <div className="h-[48px] px-4 rounded-full bg-white/88 backdrop-blur-xl border border-slate-200/80 shadow-[0_12px_32px_rgba(15,23,42,0.14)] flex items-center justify-center gap-2 text-[13.5px] font-semibold text-[#64748b]">
                <VerifiedBadge handle={peer.handle} className="w-4 h-4" />
                <span>บัญชีนี้เป็นบัญชีทางการ ไม่สามารถส่งข้อความได้</span>
              </div>
            ) : isRecording ? (
              <div className="h-[52px] px-2 rounded-full bg-[#fff1f2]/92 backdrop-blur-xl border border-[#fecdd3] shadow-[0_12px_32px_rgba(15,23,42,0.18)] flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => stopVoiceRecording(true)}
                  aria-label="ยกเลิกคลิปเสียง"
                  className="w-9 h-9 rounded-full bg-white hover:bg-rose-50 text-[#b42318] flex items-center justify-center shrink-0 cursor-pointer shadow-xs"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
                <div className="flex-1 flex items-center gap-2 min-w-0">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#ef4444] animate-pulse shrink-0" />
                  <span className="text-[14px] font-semibold text-[#b42318] tabular-nums">
                    {formatDuration(recordSeconds)} / {formatDuration(DM_MAX_VOICE_SECONDS)}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => stopVoiceRecording(false)}
                  aria-label="ส่งคลิปเสียง"
                  className="w-9 h-9 rounded-full bg-[var(--app-accent)] hover:bg-[var(--app-accent-hover)] text-white flex items-center justify-center shrink-0 active:scale-[0.94] transition-all cursor-pointer"
                >
                  <Send className="w-4 h-4" />
                </button>
              </div>
            ) : (
              <div
                className={`flex items-end gap-1.5 rounded-full pl-1.5 pr-2 py-1.5 backdrop-blur-2xl transition-colors ${
                  isDarkTheme
                    ? 'bg-slate-900/42 border border-white/22 shadow-[0_14px_38px_rgba(0,0,0,0.34)]'
                    : 'bg-white/62 border border-white/80 shadow-[0_12px_34px_rgba(15,23,42,0.14)]'
                }`}
              >
                {/* Left circular Camera/Photo button matching screenshot 3 */}
                <button
                  type="button"
                  onClick={() => imageInputRef.current?.click()}
                  aria-label="เลือกรูปภาพ"
                  className="w-9 h-9 rounded-full text-white flex items-center justify-center shrink-0 active:scale-[0.92] transition-transform cursor-pointer shadow-sm"
                  style={{ backgroundColor: activeAccent }}
                >
                  <Camera className="w-[18px] h-[18px]" strokeWidth={2.2} />
                </button>

                <textarea
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  onKeyDown={handleComposerKeyDown}
                  rows={1}
                  placeholder="ส่งข้อความ..."
                  maxLength={2000}
                  className={`flex-1 min-w-0 max-h-[110px] py-[7px] px-1.5 bg-transparent text-[15px] resize-none focus:outline-none leading-snug ${
                    isDarkTheme
                      ? 'text-white placeholder:text-white/55'
                      : 'text-[#1e293b] placeholder:text-[#64748b]/75'
                  }`}
                />

                {canSend ? (
                  <button
                    type="button"
                    onClick={() => void handleSend()}
                    disabled={sending}
                    aria-label="ส่งข้อความ"
                    className="w-9 h-9 rounded-full text-white flex items-center justify-center shrink-0 active:scale-[0.92] disabled:opacity-60 transition-all cursor-pointer shadow-sm"
                    style={{ backgroundColor: activeAccent }}
                  >
                    <Send className="w-4 h-4 -translate-x-[0.5px]" />
                  </button>
                ) : (
                  <div className="flex items-center shrink-0 gap-0.5">
                    <button
                      type="button"
                      onClick={() => void startVoiceRecording()}
                      aria-label="อัดคลิปเสียง"
                      className={`w-9 h-9 rounded-full flex items-center justify-center active:scale-[0.92] transition-all cursor-pointer ${
                        isDarkTheme
                          ? 'text-white/90 hover:bg-white/15'
                          : 'text-[#1e293b] hover:bg-black/6'
                      }`}
                    >
                      <Mic className="w-[19px] h-[19px]" strokeWidth={2} />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setShowAttachSheet(false);
                        setShowEmojiInsertModal(true);
                      }}
                      aria-label="เลือกอิโมจิ"
                      className={`w-9 h-9 rounded-full flex items-center justify-center active:scale-[0.92] transition-all cursor-pointer ${
                        isDarkTheme
                          ? 'text-white/90 hover:bg-white/15'
                          : 'text-[#1e293b] hover:bg-black/6'
                      }`}
                    >
                      <Smile className="w-[19px] h-[19px]" strokeWidth={2} />
                    </button>
                    <button
                      ref={attachBtnRef}
                      type="button"
                      onClick={() => setShowAttachSheet((v) => !v)}
                      aria-label="แนบไฟล์และแชร์การ์ด"
                      className={`w-9 h-9 rounded-full flex items-center justify-center active:scale-[0.92] transition-all cursor-pointer ${
                        showAttachSheet
                          ? 'bg-[var(--app-accent)] text-white rotate-45'
                          : isDarkTheme
                            ? 'text-white/90 hover:bg-white/15'
                            : 'text-[#1e293b] hover:bg-black/6'
                      }`}
                    >
                      <Plus className="w-5 h-5" strokeWidth={2.2} />
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Full-screen Emoji Picker for Composer */}
        {showEmojiInsertModal && (
          <DmEmojiModal
            currentAccountId={account.id}
            mode="insert"
            onSelect={(emoji) => setText((prev) => `${prev}${emoji}`)}
            onClose={() => setShowEmojiInsertModal(false)}
          />
        )}

        {/* Quick Reaction Floating Bar (Long-press / right-click / smile button) */}
        {reactTargetMsg && (
          <ViewportPortal lockScroll>
            <div
              className="fixed inset-0 z-[75] bg-slate-900/20 backdrop-blur-[1px] flex items-center justify-center p-4"
              role="dialog"
              aria-modal="true"
              aria-label="เลือกความรู้สึก"
              onClick={() => setReactTargetMsg(null)}
            >
              <div
                className="flex flex-col items-center gap-2.5"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="animate-benchama-modal max-w-[calc(100vw-2rem)] rounded-full bg-white shadow-[0_18px_42px_rgba(15,23,42,0.18)] border border-slate-100 px-2.5 py-2 flex items-center gap-1 overflow-x-auto">
                  {prefs.quickEmojis.map((emoji) => {
                    const active = reactTargetMyEmoji === emoji;
                    return (
                      <button
                        key={`q-${emoji}`}
                        type="button"
                        onClick={() => handleApplyReaction(reactTargetMsg, emoji)}
                        aria-label={`แสดงความรู้สึก ${emoji}`}
                        className={`w-10 h-10 sm:w-11 sm:h-11 rounded-full flex items-center justify-center text-[22px] sm:text-[24px] transition-transform hover:scale-115 active:scale-95 shrink-0 cursor-pointer ${
                          active
                            ? 'bg-[var(--app-accent-tint)] ring-2 ring-[var(--app-accent-soft)]'
                            : 'hover:bg-slate-100'
                        }`}
                      >
                        {emoji}
                      </button>
                    );
                  })}

                  {recentFiltered.length > 0 && (
                    <>
                      <span
                        aria-hidden="true"
                        className="px-1 text-[16px] font-bold text-[#b8c4d1] select-none shrink-0"
                      >
                        •
                      </span>
                      {recentFiltered.map((emoji) => {
                        const active = reactTargetMyEmoji === emoji;
                        return (
                          <button
                            key={`r-${emoji}`}
                            type="button"
                            onClick={() => handleApplyReaction(reactTargetMsg, emoji)}
                            aria-label={`แสดงความรู้สึก ${emoji}`}
                            className={`w-10 h-10 sm:w-11 sm:h-11 rounded-full flex items-center justify-center text-[22px] sm:text-[24px] transition-transform hover:scale-115 active:scale-95 shrink-0 cursor-pointer ${
                              active
                                ? 'bg-[var(--app-accent-tint)] ring-2 ring-[var(--app-accent-soft)]'
                                : 'hover:bg-slate-100'
                            }`}
                          >
                            {emoji}
                          </button>
                        );
                      })}
                    </>
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      const msg = reactTargetMsg;
                      setReactTargetMsg(null);
                      setFullReactTargetMsg(msg);
                    }}
                    aria-label="เลือกอีโมจิเพิ่มเติม"
                    className="ml-0.5 w-10 h-10 sm:w-11 sm:h-11 rounded-full bg-[#e8edf2] hover:bg-[#dce4ed] text-[#313538] flex items-center justify-center transition-colors active:scale-95 shrink-0 cursor-pointer"
                  >
                    <Plus className="w-5 h-5" strokeWidth={2.4} />
                  </button>
                </div>

                {/* Delete own message within 3 hours */}
                {canDeleteDirectMessage(reactTargetMsg, account.id) && (
                  <button
                    type="button"
                    onClick={() => {
                      const targetId = reactTargetMsg.id;
                      setReactTargetMsg(null);
                      void deleteDirectMessage(targetId, account.id).then((res) => {
                        if (res.ok) {
                          setShareNotice('ลบข้อความแล้ว');
                        } else if (res.error) {
                          setErrorMsg(res.error);
                        }
                      });
                    }}
                    className="animate-benchama-modal h-10 px-4 rounded-full bg-white hover:bg-[#fff1f2] text-[#b42318] shadow-[0_12px_30px_rgba(15,23,42,0.18)] border border-[#fecdd3] inline-flex items-center gap-2 text-[13.5px] font-semibold active:scale-95 transition-all cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                    <span>ลบข้อความนี้</span>
                  </button>
                )}
              </div>
            </div>
          </ViewportPortal>
        )}

        {/* Full Emoji Picker for Message Reaction */}
        {fullReactTargetMsg && (
          <DmEmojiModal
            currentAccountId={account.id}
            mode="react"
            activeEmoji={fullReactMyEmoji}
            onSelect={(emoji) => handleApplyReaction(fullReactTargetMsg, emoji)}
            onClose={() => setFullReactTargetMsg(null)}
          />
        )}

        {/* Inspect Who Reacted Modal */}
        {inspectReactionsMsg && (
          <ViewportPortal lockScroll>
            <div
              className="fixed inset-0 z-[80] bg-slate-900/40 backdrop-blur-[3px] flex items-center justify-center p-4"
              role="dialog"
              aria-modal="true"
              aria-label="รายชื่อผู้แสดงความรู้สึก"
              onClick={() => setInspectReactionsMsg(null)}
            >
              <div
                className="benchama-card animate-benchama-modal w-full max-w-[340px] max-h-[80dvh] flex flex-col p-5"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="flex items-center justify-between gap-2 mb-3">
                  <h3 className="text-[18px] font-bold text-[#2b3036]">
                    ความรู้สึก ({inspectReactionsMsg.reactions?.length ?? 0})
                  </h3>
                  <button
                    type="button"
                    onClick={() => setInspectReactionsMsg(null)}
                    aria-label="ปิดหน้าต่าง"
                    className="w-9 h-9 rounded-full flex items-center justify-center text-[#5f7690] hover:bg-slate-100 cursor-pointer"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>
                <ul className="overflow-y-auto divide-y divide-slate-100 -mx-1 px-1">
                  {(inspectReactionsMsg.reactions ?? []).map((r: EmojiReaction) => {
                    const u = accountsById.get(r.accountId);
                    const name = u?.profile.displayName || u?.handle || 'ผู้ใช้';
                    const isMine = r.accountId === account.id;
                    return (
                      <li
                        key={`${r.accountId}-${r.emoji}`}
                        className="py-2.5 flex items-center justify-between gap-3"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div className="w-9 h-9 rounded-full bg-[#e8edf2] border border-[#d3dce6] flex items-center justify-center overflow-hidden shrink-0">
                            {u?.profile.avatarDataUrl ? (
                              <img
                                src={u.profile.avatarDataUrl}
                                alt={name}
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              <User className="w-4 h-4 text-[#5c6d80]" />
                            )}
                          </div>
                          <div className="min-w-0">
                            <p className="text-[14.5px] font-semibold text-[#2b3036] flex items-center gap-1 min-w-0">
                              <span className="truncate">{name}</span>
                              <VerifiedBadge
                                handle={u?.handle}
                                className="w-[14px] h-[14px]"
                              />
                              {isMine && (
                                <span className="shrink-0">(คุณ)</span>
                              )}
                            </p>
                            {u?.handle && (
                              <p className="text-[12px] text-[#6d7e91] truncate">
                                @{u.handle}
                              </p>
                            )}
                          </div>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <span className="text-[22px] leading-none">{r.emoji}</span>
                          {isMine && (
                            <button
                              type="button"
                              onClick={() => {
                                handleApplyReaction(inspectReactionsMsg, r.emoji);
                                setInspectReactionsMsg(null);
                              }}
                              className="text-[12px] font-semibold text-[#b42318] hover:underline cursor-pointer"
                            >
                              เอาออก
                            </button>
                          )}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </div>
            </div>
          </ViewportPortal>
        )}

        {/* Full-screen 3D Profile Preview when tapping a shared profile/star card */}
        {previewProfile && (
          <ViewportPortal lockScroll>
            <div
              className="fixed inset-0 z-[75] bg-slate-900/38 backdrop-blur-[3px] overflow-y-auto overflow-x-hidden overscroll-y-contain touch-pan-y"
              role="dialog"
              aria-modal="true"
              aria-label="การ์ด BenchamaID ของผู้ใช้"
              onClick={() => setPreviewProfile(null)}
            >
              <div className="min-h-full w-full flex flex-col items-center justify-start sm:justify-center p-4 sm:p-6">
                <div
                  className="my-auto w-full max-w-[440px] min-w-0 py-1 pb-8 animate-benchama-modal"
                  onClick={(e) => e.stopPropagation()}
                >
                  <div className="sticky top-2 z-30 flex justify-end mb-3 pointer-events-none">
                    <button
                      type="button"
                      onClick={() => setPreviewProfile(null)}
                      aria-label="ปิดหน้าต่าง"
                      className="pointer-events-auto w-[48px] h-[48px] rounded-full bg-white/95 hover:bg-white shadow-[0_6px_18px_rgba(15,23,42,0.12)] flex items-center justify-center text-[#313538] cursor-pointer active:scale-[0.94] transition-all"
                    >
                      <X className="w-5 h-5" strokeWidth={2.3} />
                    </button>
                  </div>
                  <StudentIdCard3D
                    account={previewProfile}
                    foilId={resolveCardFoil(previewProfile.profile.cardFoil)}
                    textureId={resolveCardTexture(previewProfile.profile.cardTexture)}
                    cardStyle={resolveCardStyle(previewProfile.profile.cardStyle)}
                  />
                  {previewProfile.id !== account.id && previewProfile.id !== peer.id ? (
                    isOfficialSystemAccount(previewProfile.handle) ? (
                      <div className="mt-3">
                        <button
                          type="button"
                          onClick={() => setShareCardTarget(previewProfile)}
                          className="w-full h-[48px] px-5 rounded-full bg-white hover:bg-[#f0f7ff] text-[#1f2937] shadow-[0_8px_24px_rgba(34,102,184,0.08)] flex items-center justify-center gap-2 text-[14.5px] font-bold active:scale-[0.98] transition-all cursor-pointer"
                        >
                          <Share2 className="w-[17px] h-[17px] text-[var(--app-accent)] shrink-0" />
                          <span className="truncate">แชร์โปรไฟล์</span>
                        </button>
                      </div>
                    ) : (
                      <div className="mt-3 grid grid-cols-2 gap-2.5">
                        <button
                          type="button"
                          onClick={() => setShareCardTarget(previewProfile)}
                          className="w-full h-[48px] px-3 rounded-full bg-white hover:bg-[#f0f7ff] text-[#1f2937] shadow-[0_8px_24px_rgba(34,102,184,0.08)] flex items-center justify-center gap-1.5 text-[14px] font-bold cursor-pointer"
                        >
                          <Share2 className="w-4 h-4 text-[var(--app-accent)] shrink-0" />
                          <span className="truncate">แชร์โปรไฟล์</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const id = previewProfile.id;
                            setPreviewProfile(null);
                            onOpenPeer(id);
                          }}
                          className="w-full h-[48px] px-3 rounded-full bg-[var(--app-accent)] hover:bg-[var(--app-accent-hover)] text-white shadow-[0_8px_24px_var(--app-accent-shadow)] flex items-center justify-center gap-1.5 text-[14px] font-bold cursor-pointer"
                        >
                          <Send className="w-4 h-4 shrink-0" />
                          <span className="truncate">เปิดแชท</span>
                        </button>
                      </div>
                    )
                  ) : (
                    <div className="mt-3">
                      <button
                        type="button"
                        onClick={() => setShareCardTarget(previewProfile)}
                        className="w-full h-[48px] px-4 rounded-full bg-white hover:bg-[#f0f7ff] text-[#1f2937] shadow-[0_8px_24px_rgba(34,102,184,0.08)] flex items-center justify-center gap-2 text-[14.5px] font-bold active:scale-[0.98] transition-all cursor-pointer"
                      >
                        <Share2 className="w-4 h-4 text-[var(--app-accent)] shrink-0" />
                        <span className="truncate">แชร์โปรไฟล์</span>
                      </button>
                    </div>
                  )}
                  {!isOfficialSystemAccount(previewProfile.handle) && (
                    <ActivityOverviewCard
                      account={previewProfile}
                      isOwner={previewProfile.id === account.id}
                      viewerAccount={account}
                      compactMobile
                    />
                  )}
                  <UserPostsSection
                    targetAccount={previewProfile}
                    viewerAccount={account}
                  />
                </div>
              </div>
            </div>
          </ViewportPortal>
        )}

        {shareCardTarget && (
          <ShareCardView
            account={shareCardTarget}
            viewerAccount={account}
            onClose={() => setShareCardTarget(null)}
            onOpenDm={(peerId) => {
              setShareCardTarget(null);
              setPreviewProfile(null);
              onOpenPeer(peerId);
            }}
          />
        )}

        {/* Re-share any profile card to another DM user */}
        {sharePickerCard && (
          <ShareToDmPickerModal
            currentAccount={account}
            sharedCard={sharePickerCard}
            onClose={() => setSharePickerCard(null)}
            onSent={(targetPeer) => {
              setSharePickerCard(null);
              setShareNotice(
                `แชร์การ์ดให้ ${targetPeer.profile.displayName || targetPeer.handle} แล้ว`
              );
            }}
          />
        )}

        {/* Full-screen shared post / task detail view */}
        {openedSharedContent && (
          <ViewportPortal lockScroll>
            <div className="fixed inset-0 z-[92] overflow-y-auto overflow-x-hidden overscroll-y-contain touch-pan-y">
              <SharedContentDetailView
                kind={openedSharedContent.kind}
                contentId={openedSharedContent.id}
                viewerAccount={account}
                onClose={() => setOpenedSharedContent(null)}
                onOpenRelated={(nextKind, nextId) =>
                  setOpenedSharedContent({ kind: nextKind, id: nextId })
                }
                onOpenProfile={(target) => {
                  const resolved =
                    typeof target === 'string' ? accountsById.get(target) ?? null : target;
                  if (resolved) {
                    setOpenedSharedContent(null);
                    setPreviewProfile(resolved);
                  }
                }}
              />
            </div>
          </ViewportPortal>
        )}

        {/* Full-screen Edit Chat Page (•••) completely replaces chat stream */}
        {showThemeSheet && (
          <DmEditChatPage
            account={account}
            peer={peer}
            chatTheme={chatTheme}
            onApplyTheme={applyChatTheme}
            onPickWallpaper={() => themeBgInputRef.current?.click()}
            onBack={() => setShowThemeSheet(false)}
            onOpenProfile={(target) => {
              setShowThemeSheet(false);
              setPreviewProfile(target);
            }}
            onNotice={(msg) => setShareNotice(msg)}
          />
        )}

        {/* Full-screen image preview lightbox with Save-to-Photos button */}
        {lightboxImage && (
          <div
            className="fixed inset-0 z-[95] bg-slate-950/92 flex flex-col items-center justify-center p-4"
            onClick={() => setLightboxImage(null)}
            role="dialog"
            aria-modal="true"
            aria-label="ดูรูปภาพ"
          >
            <div
              className="absolute top-0 left-0 right-0 flex items-center justify-end gap-2 p-4"
              style={{ paddingTop: 'calc(env(safe-area-inset-top, 0px) + 1rem)' }}
              onClick={(e) => e.stopPropagation()}
            >
              <button
                type="button"
                onClick={() => void handleSaveLightboxImage()}
                disabled={savingPhoto}
                className="h-10 px-4 rounded-full bg-white/18 hover:bg-white/28 backdrop-blur-md text-white text-[14px] font-semibold inline-flex items-center gap-2 active:scale-95 transition-all cursor-pointer"
              >
                <Download className="w-4 h-4" />
                <span>{savingPhoto ? 'กำลังบันทึก...' : 'บันทึกภาพ'}</span>
              </button>
              <button
                type="button"
                onClick={() => setLightboxImage(null)}
                aria-label="ปิด"
                className="w-10 h-10 rounded-full bg-white/18 hover:bg-white/28 backdrop-blur-md text-white flex items-center justify-center cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <img
              src={lightboxImage}
              alt="รูปภาพ"
              className="max-w-full max-h-[82dvh] rounded-2xl object-contain"
              onClick={(e) => e.stopPropagation()}
            />
          </div>
        )}
      </div>
    </ViewportPortal>
  );
}

function DmMessageBubble({
  msg,
  isMine,
  isLastMineSent,
  bubbleAccent,
  isDarkTheme,
  accountsById,
  existingPostIds,
  existingTaskIds,
  onPreviewImage,
  onOpenProfile,
  onOpenPost,
  onOpenTask,
  onLongPressReact,
  onInspectReactions,
  onRetrySend,
  onCancelSend,
}: {
  msg: DirectMessage;
  isMine: boolean;
  isLastMineSent: boolean;
  bubbleAccent: string;
  isDarkTheme: boolean;
  accountsById: Map<string, BenchamaAccount>;
  existingPostIds: Set<string>;
  existingTaskIds: Set<string>;
  onPreviewImage: (url: string) => void;
  onOpenProfile: (target: BenchamaAccount) => void;
  onOpenPost: (postId: string) => void;
  onOpenTask: (taskId: string) => void;
  onLongPressReact: (msg: DirectMessage) => void;
  onInspectReactions: (msg: DirectMessage) => void;
  onRetrySend: (msg: DirectMessage) => void;
  onCancelSend: (msg: DirectMessage) => void;
}) {
  const longPressTimerRef = useRef<number | null>(null);
  const pressStartRef = useRef<{ x: number; y: number } | null>(null);
  const longPressedRef = useRef(false);

  const clearLongPress = () => {
    if (longPressTimerRef.current !== null) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
    pressStartRef.current = null;
  };

  useEffect(() => clearLongPress, []);

  const handlePointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    longPressedRef.current = false;
    pressStartRef.current = { x: e.clientX, y: e.clientY };
    longPressTimerRef.current = window.setTimeout(() => {
      longPressedRef.current = true;
      longPressTimerRef.current = null;
      if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
        try {
          navigator.vibrate(14);
        } catch {
          // Ignore haptics errors
        }
      }
      onLongPressReact(msg);
    }, 420);
  };

  const handlePointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!pressStartRef.current) return;
    const dist = Math.hypot(
      e.clientX - pressStartRef.current.x,
      e.clientY - pressStartRef.current.y
    );
    if (dist > 10) clearLongPress();
  };

  const reactions = Array.isArray(msg.reactions) ? msg.reactions : [];
  const groupedReactions = useMemo(() => {
    const map = new Map<string, number>();
    for (const r of reactions) {
      map.set(r.emoji, (map.get(r.emoji) ?? 0) + 1);
    }
    return Array.from(map.entries())
      .map(([emoji, count]) => ({ emoji, count }))
      .sort((a, b) => b.count - a.count);
  }, [reactions]);

  const expiredImage = isDmImageExpired(msg);
  const hasVisibleImage = Boolean(msg.imageDataUrl) && !expiredImage;
  const hasSharedCard = Boolean(msg.sharedCard);
  const hasBubbleContent = Boolean(
    msg.text || msg.fileAttachment || msg.voiceAttachment
  );
  const bigEmoji =
    Boolean(msg.text) &&
    !hasVisibleImage &&
    !expiredImage &&
    !msg.fileAttachment &&
    !msg.voiceAttachment &&
    !hasSharedCard &&
    isOnlyFewEmojis(msg.text);

  return (
    <div
      className={`group flex flex-col ${isMine ? 'items-end' : 'items-start'}`}
    >
      <div
        className={`flex items-center gap-1.5 max-w-full ${
          isMine ? 'flex-row' : 'flex-row-reverse'
        }`}
      >
        {/* Subtle desktop hover reaction button */}
        <button
          type="button"
          onClick={() => onLongPressReact(msg)}
          aria-label="เพิ่มความรู้สึก"
          className="hidden sm:flex opacity-0 group-hover:opacity-100 focus:opacity-100 w-7 h-7 rounded-full bg-white/90 hover:bg-white shadow-sm text-[#64748b] hover:text-[var(--app-accent)] items-center justify-center transition-all shrink-0 cursor-pointer"
        >
          <SmilePlus className="w-4 h-4" />
        </button>

        {/* Press-and-hold interactive message body */}
        <div
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={clearLongPress}
          onPointerCancel={clearLongPress}
          onPointerLeave={clearLongPress}
          onContextMenu={(e) => {
            e.preventDefault();
            clearLongPress();
            onLongPressReact(msg);
          }}
          className="relative select-none sm:select-text max-w-full"
        >
          {msg.sharedCard ? (
            <div className="space-y-1.5">
              <DmSharedCardBubble
                card={msg.sharedCard}
                accountsById={accountsById}
                isMine={isMine}
                existingPostIds={existingPostIds}
                existingTaskIds={existingTaskIds}
                onOpenProfile={(target) => {
                  if (longPressedRef.current) {
                    longPressedRef.current = false;
                    return;
                  }
                  onOpenProfile(target);
                }}
                onOpenPost={(postId) => {
                  if (longPressedRef.current) {
                    longPressedRef.current = false;
                    return;
                  }
                  onOpenPost(postId);
                }}
                onOpenTask={(taskId) => {
                  if (longPressedRef.current) {
                    longPressedRef.current = false;
                    return;
                  }
                  onOpenTask(taskId);
                }}
              />
              {msg.text && (
                <div
                  className={`rounded-[18px] px-3.5 py-2 text-[14px] ${
                    isMine
                      ? 'text-white'
                      : 'bg-white text-[#222831] shadow-xs'
                  }`}
                  style={isMine ? { backgroundColor: bubbleAccent } : undefined}
                >
                  {msg.text}
                </div>
              )}
            </div>
          ) : (
            <div className={`flex flex-col gap-1.5 ${isMine ? 'items-end' : 'items-start'}`}>
              {/* Expired 3-day photo notice */}
              {expiredImage && (
                <div className="flex items-center gap-2.5 rounded-[20px] border border-slate-200/90 bg-white/85 backdrop-blur-sm px-4 py-3 text-[13.5px] text-[#64748b] shadow-xs">
                  <ImageOff className="w-4.5 h-4.5 text-[#94a3b8] shrink-0" />
                  <div>
                    <p className="font-semibold text-[#475569] leading-tight">
                      ไฟล์หมดอายุ
                    </p>
                    <p className="text-[11.5px] text-[#94a3b8]">
                      รูปภาพแสดงได้ 3 วัน
                    </p>
                  </div>
                </div>
              )}

              {/* Frameless image (NO chat bubble frame!) */}
              {hasVisibleImage && msg.imageDataUrl && (
                <button
                  type="button"
                  onClick={() => {
                    if (longPressedRef.current) {
                      longPressedRef.current = false;
                      return;
                    }
                    onPreviewImage(msg.imageDataUrl!);
                  }}
                  className="block overflow-hidden rounded-[22px] max-w-[260px] shadow-[0_8px_24px_rgba(15,23,42,0.16)] cursor-pointer active:scale-[0.985] transition-transform"
                >
                  <img
                    src={msg.imageDataUrl}
                    alt="รูปภาพ"
                    className="w-full h-auto max-h-[320px] object-cover block"
                  />
                </button>
              )}

              {/* Bubble for text / file / voice */}
              {hasBubbleContent && (
                <div
                  className={
                    bigEmoji
                      ? 'text-[40px] leading-tight px-1'
                      : `max-w-[82vw] sm:max-w-[440px] rounded-[22px] px-3.5 py-2.5 space-y-2 shadow-[0_2px_10px_rgba(15,23,42,0.06)] ${
                          isMine
                            ? 'text-white rounded-br-[6px]'
                            : 'bg-white text-[#222831] rounded-bl-[6px]'
                        }`
                  }
                  style={
                    isMine && !bigEmoji
                      ? { backgroundColor: bubbleAccent }
                      : undefined
                  }
                >
                  {msg.fileAttachment && (
                    <a
                      href={msg.fileAttachment.dataUrl}
                      download={msg.fileAttachment.name}
                      className={`flex items-center gap-2.5 rounded-xl px-3 py-2 text-[13px] transition-colors ${
                        isMine
                          ? 'bg-white/18 hover:bg-white/25 text-white'
                          : 'bg-[#f4f7fb] hover:bg-[#e8eff7] text-[#222831]'
                      }`}
                    >
                      <FileText className="w-4 h-4 shrink-0" />
                      <div className="min-w-0 flex-1">
                        <p className="font-semibold truncate max-w-[180px]">
                          {msg.fileAttachment.name}
                        </p>
                        <p className="text-[11px] opacity-80 tabular-nums">
                          {formatDmFileSize(msg.fileAttachment.size)}
                        </p>
                      </div>
                      <Download className="w-4 h-4 shrink-0 opacity-85" />
                    </a>
                  )}

                  {msg.voiceAttachment && (
                    <DmWaveformAudioPlayer
                      src={msg.voiceAttachment.dataUrl}
                      durationSec={msg.voiceAttachment.durationSec}
                      seedKey={msg.id}
                      isMine={isMine}
                    />
                  )}

                  {msg.text && (
                    <p
                      className={
                        bigEmoji
                          ? 'leading-none'
                          : 'text-[14.5px] leading-relaxed whitespace-pre-wrap break-words'
                      }
                    >
                      {bigEmoji ? (
                        msg.text
                      ) : (
                        <MentionText text={msg.text} accountsMap={accountsById} />
                      )}
                    </p>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Reaction summary badge tucked cleanly on the corner */}
          {groupedReactions.length > 0 && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onInspectReactions(msg);
              }}
              aria-label="ดูผู้แสดงความรู้สึก"
              className={`-mt-2.5 relative z-10 inline-flex items-center gap-0.5 rounded-full bg-white border border-slate-100 shadow-[0_4px_12px_rgba(15,23,42,0.12)] px-2 py-[2px] text-[13px] cursor-pointer active:scale-95 transition-transform ${
                isMine ? 'ml-auto mr-1 float-right' : 'ml-1'
              }`}
            >
              {groupedReactions.slice(0, 3).map((item) => (
                <span key={item.emoji} className="leading-none">
                  {item.emoji}
                </span>
              ))}
              {reactions.length > 1 && (
                <span className="ml-0.5 text-[11px] font-bold text-[#475569] tabular-nums">
                  {reactions.length}
                </span>
              )}
            </button>
          )}
        </div>
      </div>

      {isMine && msg.sendStatus === 'failed' ? (
        <div className="mt-1.5 flex flex-col items-end gap-1.5 clear-both">
          <span className="inline-flex items-center gap-1 px-1.5 text-[11.5px] font-semibold text-[#ef4444]">
            <AlertCircle className="w-3.5 h-3.5 shrink-0" />
            <span>ส่งไม่สำเร็จ</span>
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => onRetrySend(msg)}
              className="h-7 px-2.5 rounded-full bg-white hover:bg-[#f0f7ff] text-[#1e293b] shadow-sm ring-1 ring-slate-200/80 inline-flex items-center gap-1 text-[12px] font-semibold active:scale-95 transition-all cursor-pointer"
            >
              <RotateCw className="w-3 h-3 text-[var(--app-accent)]" />
              <span>ลองใหม่อีกครั้ง</span>
            </button>
            <button
              type="button"
              onClick={() => onCancelSend(msg)}
              className="h-7 px-2.5 rounded-full bg-white hover:bg-[#fff1f2] text-[#b42318] shadow-sm ring-1 ring-[#fecdd3] inline-flex items-center gap-1 text-[12px] font-semibold active:scale-95 transition-all cursor-pointer"
            >
              <Trash2 className="w-3 h-3" />
              <span>ยกเลิกการส่ง</span>
            </button>
          </div>
        </div>
      ) : (
        isMine &&
        (msg.sendStatus === 'sending' || isLastMineSent) && (
          <div
            className={`mt-1 px-1.5 flex items-center gap-1.5 text-[11px] tabular-nums clear-both ${
              isDarkTheme ? 'text-white/75' : 'text-[#7c8c9e]'
            }`}
          >
            {msg.sendStatus === 'sending' && (
              <span className="opacity-85">กำลังส่ง...</span>
            )}
            {isLastMineSent &&
              msg.sendStatus !== 'sending' &&
              (msg.readAtMs ? (
                <span
                  className={`inline-flex items-center gap-0.5 font-semibold ${
                    isDarkTheme ? 'text-white/95' : 'text-[var(--app-accent)]'
                  }`}
                >
                  <CheckCheck className="w-3.5 h-3.5 shrink-0" strokeWidth={2.4} />
                  <span>อ่านแล้ว</span>
                </span>
              ) : (
                <span className="inline-flex items-center gap-0.5">
                  <Check className="w-3.5 h-3.5 shrink-0 opacity-85" strokeWidth={2.2} />
                  <span>ส่งแล้ว</span>
                </span>
              ))}
          </div>
        )
      )}
    </div>
  );
}

function DmContentSharePicker({
  kind,
  account,
  accountsById,
  onClose,
  onSelectPost,
  onSelectTask,
}: {
  kind: 'post' | 'task';
  account: BenchamaAccount;
  accountsById: Map<string, BenchamaAccount>;
  onClose: () => void;
  onSelectPost: (post: DiscussionPost) => void;
  onSelectTask: (task: TaskItem) => void;
}) {
  const viewerSyncCode = formatRoomSyncCode(account.profile, account.handle);
  const posts = useMemo(() => (kind === 'post' ? listPosts().slice(0, 40) : []), [kind]);
  const tasks = useMemo(
    () =>
      kind === 'task'
        ? listTasks()
            .filter((t) => isTaskVisibleToRoom(t, account.id, viewerSyncCode))
            .slice(0, 40)
        : [],
    [kind, account.id, viewerSyncCode]
  );

  return (
    <ViewportPortal lockScroll>
      <div
        className="fixed inset-0 z-[92] bg-slate-900/42 backdrop-blur-[3px] flex items-end sm:items-center justify-center sm:p-6"
        role="dialog"
        aria-modal="true"
        aria-label={kind === 'post' ? 'เลือกโพสต์พูดคุย' : 'เลือกงานที่ต้องการส่ง'}
        onClick={onClose}
      >
        <div
          className="animate-benchama-sheet sm:animate-benchama-modal w-full sm:max-w-[440px] max-h-[75dvh] rounded-t-[28px] sm:rounded-[28px] bg-white shadow-[0_24px_60px_rgba(15,23,42,0.24)] flex flex-col overflow-hidden"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="sm:hidden flex justify-center pt-2.5 pb-1 shrink-0">
            <span className="w-10 h-1 rounded-full bg-slate-300" />
          </div>
          <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between gap-2 shrink-0">
            <h3 className="text-[17px] font-bold text-[#1e293b]">
              {kind === 'post' ? 'ส่งโพสต์พูดคุยเข้าแชต' : 'ส่งงานเข้าแชต'}
            </h3>
            <button
              type="button"
              onClick={onClose}
              aria-label="ปิด"
              className="w-9 h-9 rounded-full hover:bg-slate-100 text-[#64748b] flex items-center justify-center cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
          <div
            className="benchama-stagger flex-1 min-h-0 overflow-y-auto p-3.5 space-y-2"
            style={{ paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 1rem)' }}
          >
            {kind === 'post' ? (
              posts.length === 0 ? (
                <p className="py-10 text-center text-[14px] text-[#64748b]">
                  ยังไม่มีโพสต์พูดคุย
                </p>
              ) : (
                posts.map((post) => {
                  const author = accountsById.get(post.createdByAccountId);
                  const authorName =
                    author?.profile.displayName || author?.handle || 'ผู้ใช้';
                  return (
                    <button
                      key={post.id}
                      type="button"
                      onClick={() => onSelectPost(post)}
                      className="animate-benchama-card w-full p-3.5 rounded-[16px] bg-[#f4f7fb] hover:bg-[#eff6ff] border border-transparent hover:border-[#bfdbfe] text-left transition-colors cursor-pointer"
                    >
                      <p className="text-[12.5px] font-bold text-[#1e293b] flex items-center gap-1 min-w-0">
                        <span className="truncate">{authorName}</span>
                        <VerifiedBadge
                          handle={author?.handle}
                          className="w-[13px] h-[13px]"
                        />
                      </p>
                      <p className="mt-0.5 text-[13px] text-[#475569] line-clamp-2">
                        {post.text || (post.imageDataUrl ? 'รูปภาพ' : 'ไฟล์แนบ')}
                      </p>
                    </button>
                  );
                })
              )
            ) : tasks.length === 0 ? (
              <p className="py-10 text-center text-[14px] text-[#64748b]">
                ยังไม่มีงานที่สามารถแชร์ได้
              </p>
            ) : (
              tasks.map((task) => {
                const due = task.dueDate
                  ? formatThaiDateFromKey(task.dueDate, 'short')
                  : '';
                return (
                  <button
                    key={task.id}
                    type="button"
                    onClick={() => onSelectTask(task)}
                    className="animate-benchama-card w-full p-3.5 rounded-[16px] bg-[#fffdf5] hover:bg-[#fef3c7]/60 border border-[#fde68a]/80 text-left transition-colors cursor-pointer"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-[14px] font-bold text-[#1e293b] truncate">
                        {task.title}
                      </p>
                      {task.subject && (
                        <span className="shrink-0 rounded-full bg-[#fef3c7] px-2 py-0.5 text-[11px] font-semibold text-[#b45309]">
                          {task.subject}
                        </span>
                      )}
                    </div>
                    {due && (
                      <p className="mt-0.5 text-[12px] text-[#92400e] tabular-nums">
                        กำหนดส่ง: {due}
                      </p>
                    )}
                  </button>
                );
              })
            )}
          </div>
        </div>
      </div>
    </ViewportPortal>
  );
}
