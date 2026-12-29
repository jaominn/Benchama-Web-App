import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type CSSProperties,
  type KeyboardEvent,
  type PointerEvent as ReactPointerEvent,
  type TouchEvent as ReactTouchEvent,
} from 'react';
import {
  AlertCircle,
  Archive,
  BookOpen,
  CalendarCheck2,
  Camera,
  Check,
  CheckCheck,
  ChevronLeft,
  ChevronRight,
  Download,
  FileText,
  IdCard,
  Image as ImageIcon,
  ImageOff,
  LogOut,
  Mic,
  MoreHorizontal,
  Paperclip,
  Pencil,
  Pin,
  PinOff,
  Plus,
  Reply,
  RotateCw,
  Send,
  Smile,
  SmilePlus,
  Star,
  Trash2,
  User,
  Users,
  X,
} from './AppIcons';
import {
  formatClassLabel,
  isAccountActiveNow,
  isOfficialSystemAccount,
  listAllAccounts,
  resizeImageFileToDataUrl,
  subscribeAccountsUpdated,
  type BenchamaAccount,
} from '../lib/benchamaAuth';
import { useAppLanguage } from '../lib/benchamaI18n';
import { useAnimatedClose } from '../lib/useAnimatedClose';
import {
  ATTENDANCE_META,
  getTodayAttendance,
  listTasks,
} from '../lib/benchamaData';
import { listPosts } from '../lib/benchamaDiscussion';
import {
  DM_MAX_PINNED_PEERS,
  DM_MAX_VOICE_BASE64_LEN,
  DM_MAX_VOICE_SECONDS,
  DM_THEME_PRESETS,
  buildAttendanceDmCard,
  buildDmReplyRef,
  buildNextClassDmCard,
  buildProfileDmCard,
  buildStarsDmCard,
  canDeleteDirectMessage,
  canEditDirectMessage,
  cancelDirectMessage,
  deleteDirectMessage,
  editDirectMessage,
  extractDominantAccentColor,
  formatDmFileSize,
  getDmDisplayName,
  getDmPreviewText,
  getDmThreadId,
  getDmThreadNickname,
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
  sendDmSystemMessage,
  toggleArchiveDmPeer,
  toggleDirectMessageReaction,
  togglePinDmPeer,
  type DirectMessage,
  type DmFileAttachment,
  type DmReplyRef,
  type DmSharedCard,
  type DmThreadSummary,
  type DmThreadTheme,
} from '../lib/benchamaDm';
import { DATA_EVENTS } from '../lib/benchamaEvents';
import { listKnowledgeItems } from '../lib/benchamaKnowledge';
import {
  canSeeOnlineDot,
  isBlockedByMe,
  isBlockedByTarget,
  unblockUser,
} from '../lib/benchamaSocial';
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
  GROUPS_UPDATED_EVENT,
  leaveDmGroup,
  listGroupsForAccount,
  toggleArchiveDmGroup,
  type DmGroupChat,
} from '../lib/benchamaGroups';
import { CreateGroupPage, GroupChatOverlay } from './CreateGroupPage';
import { DiscoverPeoplePage } from './DiscoverPeoplePage';
import { DmEditChatPage } from './DmEditChatPage';
import { DmEmojiModal } from './DmEmojiModal';
import {
  DmInboxCardPreview,
  DmSharedCardBubble,
} from './DmSharedCardView';
import { DmThemeBackdrop } from './DmThemeBackdrop';
import { DmWaveformAudioPlayer } from './DmWaveformAudioPlayer';
import { FixedHeaderFadeScrim } from './FixedHeaderFadeScrim';
import { KnowledgeDetailPage } from './KnowledgeDetailPage';
import { MentionText } from './MentionTools';
import { useProfilePreview } from './ProfilePreviewContext';
import { PullToRefresh } from './PullToRefresh';
import { ShareCardView } from './ShareCardView';
import { ShareToDmPickerModal } from './ShareToDmPickerModal';
import { SharedContentDetailView } from './SharedContentDetailView';
import { SearchUicon } from './Uicons';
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
  const [actionGroup, setActionGroup] = useState<DmGroupChat | null>(null);
  const [confirmLeaveGroupId, setConfirmLeaveGroupId] = useState<string | null>(null);
  const [inboxNotice, setInboxNotice] = useState<string | null>(null);
  const [showDiscoverPeople, setShowDiscoverPeople] = useState(false);
  const [showCreateGroup, setShowCreateGroup] = useState(false);
  const [activeGroupId, setActiveGroupId] = useState<string | null>(null);
  const [groupsVersion, setGroupsVersion] = useState(0);

  useEffect(() => {
    return subscribeAccountsUpdated(() => setAccountsVersion((v) => v + 1));
  }, []);

  useEffect(() => {
    const onGroups = () => setGroupsVersion((v) => v + 1);
    window.addEventListener(GROUPS_UPDATED_EVENT, onGroups);
    return () => window.removeEventListener(GROUPS_UPDATED_EVENT, onGroups);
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

  const groups = useMemo<DmGroupChat[]>(() => {
    return listGroupsForAccount(account.id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [account.id, groupsVersion]);

  const activeGroup = useMemo(
    () => (activeGroupId ? groups.find((g) => g.id === activeGroupId) ?? null : null),
    [groups, activeGroupId]
  );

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

  if (activeGroup) {
    return (
      <GroupChatOverlay
        account={account}
        group={activeGroup}
        accountsById={accountsById}
        onBack={() => setActiveGroupId(null)}
      />
    );
  }

  const totalChatCount = threads.length + groups.length;

  return (
    <PullToRefresh
      onRefresh={() => {
        setDmVersion((v) => v + 1);
        setGroupsVersion((v) => v + 1);
      }}
    >
      <ViewportPortal>
        <header
          className="fixed top-0 inset-x-0 z-20 pointer-events-none px-5 sm:px-6"
          style={{ paddingTop: 'calc(env(safe-area-inset-top, 0px) + 1.2rem)' }}
        >
          <FixedHeaderFadeScrim height="6.75rem" />
          <div className="relative z-10 w-full max-w-[440px] md:max-w-[760px] mx-auto flex items-center justify-between gap-3">
            <div className="min-w-0 [text-shadow:0_1px_12px_rgba(255,255,255,0.92)]">
              <h1 className="text-[28px] sm:text-[32px] leading-tight font-bold tracking-[-0.02em] text-[#222831]">
                {t('ข้อความ', 'Messages')}
              </h1>
              <p className="mt-0.5 text-[13.5px] text-[#5c6d80] tabular-nums">
                {totalChatCount > 0
                  ? t(`${totalChatCount} แชท`, `${totalChatCount} chats`)
                  : t('ส่งข้อความส่วนตัว', 'Direct messages')}
              </p>
            </div>

            <div className="pointer-events-auto flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setShowCreateGroup(true)}
                aria-label={t('สร้างกลุ่ม', 'Create Group')}
                title={t('สร้างกลุ่ม', 'Create Group')}
                className="w-[48px] h-[48px] rounded-full bg-white text-[#1e293b] shadow-[0_2px_6px_rgba(15,23,42,0.04),0_8px_22px_-3px_rgba(15,23,42,0.09)] ring-1 ring-white/80 hover:bg-[#f8fbff] active:scale-[0.92] transition-all duration-200 inline-flex items-center justify-center shrink-0 cursor-pointer"
              >
                <Users className="w-[21px] h-[21px]" strokeWidth={2.2} />
              </button>

              <button
                type="button"
                onClick={() => setShowDiscoverPeople(true)}
                aria-label={t('ค้นพบผู้คน', 'Discover People')}
                title={t('ค้นพบผู้คน', 'Discover People')}
                className="benchama-primary-btn w-[48px] h-[48px] inline-flex items-center justify-center shrink-0 cursor-pointer shadow-[0_8px_22px_var(--app-accent-shadow)]"
              >
                <SearchUicon className="w-[21px] h-[21px]" strokeWidth={2.5} />
              </button>
            </div>
          </div>
        </header>
      </ViewportPortal>

      <div
        className="w-full max-w-[440px] md:max-w-[760px] mx-auto px-5 sm:px-6 pb-28"
        style={{ paddingTop: 'calc(env(safe-area-inset-top, 0px) + 6.85rem)' }}
      >
        {totalChatCount === 0 ? (
          <div className="min-h-[55vh] flex flex-col items-center justify-center px-6 text-center">
            <span className="w-16 h-16 rounded-full bg-white/75 text-[#94a3b8] flex items-center justify-center mx-auto mb-4 shadow-sm">
              <Send className="w-7 h-7" strokeWidth={1.8} />
            </span>
            <p className="text-[17px] font-bold text-[#1e293b]">
              {t('ยังไม่มีข้อความ', 'No messages yet')}
            </p>
            <div className="mt-5 flex items-center justify-center">
              <button
                type="button"
                onClick={() => setShowDiscoverPeople(true)}
                className="benchama-primary-btn h-[48px] px-6 text-[14.5px] font-semibold inline-flex items-center gap-2 cursor-pointer shadow-[0_8px_22px_var(--app-accent-shadow)]"
              >
                <SearchUicon className="w-[18px] h-[18px]" strokeWidth={2.4} />
                <span>{t('ค้นพบผู้คน', 'Discover People')}</span>
              </button>
            </div>
          </div>
        ) : (
          <ul className="space-y-2.5 benchama-stagger">
            {groups.map((grp) => (
              <GroupInboxRow
                key={grp.id}
                accountId={account.id}
                group={grp}
                accountsById={accountsById}
                onOpen={() => setActiveGroupId(grp.id)}
                onOpenActions={() => {
                  setConfirmLeaveGroupId(null);
                  setActionGroup(grp);
                }}
              />
            ))}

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

      {showDiscoverPeople && (
        <DiscoverPeoplePage
          account={account}
          onBack={() => setShowDiscoverPeople(false)}
          onStartChat={(peerId) => {
            setShowDiscoverPeople(false);
            onPeerChange(peerId);
          }}
        />
      )}

      {showCreateGroup && (
        <CreateGroupPage
          account={account}
          onBack={() => setShowCreateGroup(false)}
          onCreated={(created) => {
            setShowCreateGroup(false);
            setGroupsVersion((v) => v + 1);
            setActiveGroupId(created.id);
          }}
        />
      )}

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
                    className="w-10 h-10 rounded-full hover:bg-slate-100 text-[#64748b] flex items-center justify-center shrink-0 cursor-pointer"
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
                    const res = toggleArchiveDmPeer(account.id, actionThread.peerAccountId);
                    setActionThread(null);
                    setInboxNotice(
                      res.archived
                        ? 'จัดเก็บแชทแล้ว ดูได้ที่กิจกรรมภายในแอป'
                        : 'นำออกจากที่จัดเก็บแล้ว'
                    );
                  }}
                  className="w-full h-[46px] px-4 rounded-full bg-[#f4f7fb] hover:bg-[#e8eff7] text-[#1e293b] text-[14.5px] font-semibold flex items-center gap-3 transition-colors cursor-pointer"
                >
                  <Archive className="w-4.5 h-4.5 text-[#475569] shrink-0" />
                  <span>จัดเก็บแชท</span>
                </button>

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

      {/* Long-press / right-click Group Actions Sheet (Archive & Leave Group) */}
      {actionGroup && (() => {
        const confirmingLeave = confirmLeaveGroupId === actionGroup.id;
        return (
          <ViewportPortal lockScroll>
            <div
              className="animate-benchama-backdrop fixed inset-0 z-[88] bg-slate-900/40 backdrop-blur-[4px] flex items-end sm:items-center justify-center sm:p-6"
              role="dialog"
              aria-modal="true"
              aria-label={`จัดการกลุ่ม ${actionGroup.name}`}
              onClick={() => {
                setActionGroup(null);
                setConfirmLeaveGroupId(null);
              }}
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
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="w-10 h-10 rounded-full bg-[var(--app-accent-tint)] text-[var(--app-accent)] flex items-center justify-center overflow-hidden shrink-0">
                      {actionGroup.avatarDataUrl ? (
                        <img
                          src={actionGroup.avatarDataUrl}
                          alt={actionGroup.name}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <Users className="w-5 h-5" />
                      )}
                    </span>
                    <div className="min-w-0">
                      <p className="text-[16px] font-bold text-[#1e293b] truncate">
                        {actionGroup.name}
                      </p>
                      <p className="text-[12.5px] text-[#64748b] truncate">
                        สมาชิก {actionGroup.memberIds.length} คน
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setActionGroup(null);
                      setConfirmLeaveGroupId(null);
                    }}
                    aria-label="ปิด"
                    className="w-10 h-10 rounded-full hover:bg-slate-100 text-[#64748b] flex items-center justify-center cursor-pointer shrink-0"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    const res = toggleArchiveDmGroup(actionGroup.id, account.id);
                    setActionGroup(null);
                    setConfirmLeaveGroupId(null);
                    setInboxNotice(
                      res.archived
                        ? 'จัดเก็บแชทกลุ่มแล้ว ดูได้ที่กิจกรรมภายในแอป'
                        : 'นำออกจากที่จัดเก็บแล้ว'
                    );
                  }}
                  className="w-full h-[46px] px-4 rounded-full bg-[#f4f7fb] hover:bg-[#e8eff7] text-[#1e293b] text-[14.5px] font-semibold flex items-center gap-3 transition-colors cursor-pointer"
                >
                  <Archive className="w-4.5 h-4.5 text-[#475569] shrink-0" />
                  <span>จัดเก็บแชท</span>
                </button>

                {!confirmingLeave ? (
                  <button
                    type="button"
                    onClick={() => setConfirmLeaveGroupId(actionGroup.id)}
                    className="w-full h-[46px] px-4 rounded-full bg-[#fff1f2] hover:bg-[#ffe4e6] text-[#b42318] text-[14.5px] font-semibold flex items-center gap-3 transition-colors cursor-pointer"
                  >
                    <LogOut className="w-4.5 h-4.5 shrink-0" />
                    <span>ออกจากกลุ่ม</span>
                  </button>
                ) : (
                  <div className="rounded-[20px] bg-[#fff1f2] border border-[#fecdd3] p-3 space-y-2.5">
                    <p className="text-[13px] font-semibold text-[#9f1239] text-center">
                      ยืนยันออกจากกลุ่ม &ldquo;{actionGroup.name}&rdquo; หรือไม่?
                    </p>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => setConfirmLeaveGroupId(null)}
                        className="h-9 rounded-full bg-white text-[#334155] text-[13px] font-semibold cursor-pointer"
                      >
                        ยกเลิก
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const myName = account.profile.displayName || account.handle;
                          leaveDmGroup(actionGroup.id, account.id, myName);
                          if (activeGroupId === actionGroup.id) setActiveGroupId(null);
                          setActionGroup(null);
                          setConfirmLeaveGroupId(null);
                          setInboxNotice(`ออกจากกลุ่ม ${actionGroup.name} แล้ว`);
                        }}
                        className="h-9 rounded-full bg-[#e11d48] hover:bg-[#be123c] text-white text-[13px] font-bold cursor-pointer"
                      >
                        ยืนยันออก
                      </button>
                    </div>
                  </div>
                )}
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

function GroupInboxRow({
  accountId,
  group,
  accountsById,
  onOpen,
  onOpenActions,
}: {
  accountId: string;
  group: DmGroupChat;
  accountsById: Map<string, BenchamaAccount>;
  onOpen: () => void;
  onOpenActions: () => void;
}) {
  const { t } = useAppLanguage();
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

  const lastMsg = group.messages[group.messages.length - 1];
  const lastSender = lastMsg ? accountsById.get(lastMsg.senderAccountId) : null;
  const lastSenderLabel = lastMsg
    ? lastMsg.isSystem
      ? ''
      : lastMsg.senderAccountId === accountId
        ? 'คุณ: '
        : `${lastSender?.profile.displayName || lastSender?.handle || 'สมาชิก'}: `
    : '';
  const previewText = lastMsg
    ? lastMsg.isSystem
      ? lastMsg.text
      : lastMsg.text.trim()
        ? `${lastSenderLabel}${lastMsg.text.trim()}`
        : lastMsg.voiceAttachment
          ? `${lastSenderLabel}คลิปเสียง`
          : lastMsg.imageDataUrl
            ? `${lastSenderLabel}รูปภาพ`
            : lastMsg.fileAttachment
              ? `${lastSenderLabel}ไฟล์: ${lastMsg.fileAttachment.name}`
              : t(
                  `กลุ่ม · สมาชิก ${group.memberIds.length} คน`,
                  `Group · ${group.memberIds.length} members`
                )
    : t(
        `กลุ่ม · สมาชิก ${group.memberIds.length} คน`,
        `Group · ${group.memberIds.length} members`
      );

  return (
    <li>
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
        className="w-full benchama-card animate-benchama-card px-4 py-3.5 flex items-center gap-3.5 text-left hover:bg-[#fcfdff] active:scale-[0.99] transition cursor-pointer select-none sm:select-text"
      >
        <span className="w-12 h-12 rounded-full bg-[var(--app-accent-tint)] text-[var(--app-accent)] flex items-center justify-center overflow-hidden shrink-0 ring-1 ring-black/5">
          {group.avatarDataUrl ? (
            <img
              src={group.avatarDataUrl}
              alt={group.name}
              className="w-full h-full object-cover"
            />
          ) : (
            <Users className="w-5 h-5" />
          )}
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[15.5px] font-bold text-[#1e293b] truncate">
              {group.name}
            </p>
            <span className="text-[11.5px] text-[#94a3b8] shrink-0 tabular-nums">
              {formatShortTime(lastMsg?.createdAtMs ?? group.createdAtMs)}
            </span>
          </div>
          <p className="text-[13px] text-[#64748b] truncate mt-0.5">
            {previewText}
          </p>
        </div>
        <ChevronRight className="w-4.5 h-4.5 text-[#94a3b8] shrink-0" />
      </button>
    </li>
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
        <div className="relative w-12 h-12 shrink-0">
          <div className="w-12 h-12 rounded-full bg-[#eef5ff] border-2 border-[#c8dfff] flex items-center justify-center overflow-hidden">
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
          {canSeeOnlineDot(accountId, peer, true) && (
            <span
              title="กำลังใช้งานอยู่"
              className="absolute right-0 bottom-0 w-3.5 h-3.5 rounded-full bg-[#22c55e] ring-2 ring-white"
            />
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
  const { t } = useAppLanguage();
  const { isClosing, triggerClose } = useAnimatedClose(onBack);
  const [text, setText] = useState('');
  const [pendingImage, setPendingImage] = useState<string | null>(null);
  const [pendingFile, setPendingFile] = useState<DmFileAttachment | null>(null);
  const [showEmojiInsertModal, setShowEmojiInsertModal] = useState(false);
  const [showAttachSheet, setShowAttachSheet] = useState(false);
  const [attachMenuStyle, setAttachMenuStyle] = useState<CSSProperties | null>(null);
  const [openedSharedContent, setOpenedSharedContent] = useState<{
    kind: 'post' | 'task' | 'knowledge';
    id: string;
  } | null>(null);
  const [contentVersion, setContentVersion] = useState(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [replyingTo, setReplyingTo] = useState<DmReplyRef | null>(null);
  const [editingMsg, setEditingMsg] = useState<DirectMessage | null>(null);
  const [highlightedMsgId, setHighlightedMsgId] = useState<string | null>(null);
  const [lightboxImage, setLightboxImage] = useState<string | null>(null);
  const [savingPhoto, setSavingPhoto] = useState(false);
  const composerInputRef = useRef<HTMLTextAreaElement | null>(null);
  const highlightTimerRef = useRef<number | null>(null);

  // Per-thread chat theme
  const threadId = useMemo(
    () => getDmThreadId(account.id, peer.id),
    [account.id, peer.id]
  );
  const [chatTheme, setChatTheme] = useState<DmThreadTheme>(() =>
    getDmThreadTheme(getDmThreadId(account.id, peer.id))
  );
  const [showThemeSheet, setShowThemeSheet] = useState(false);
  const [blockVersion, setBlockVersion] = useState(0);
  const themeBgInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setChatTheme(getDmThreadTheme(threadId));
  }, [threadId]);

  useEffect(() => {
    const onBlocks = () => setBlockVersion((v) => v + 1);
    window.addEventListener(DATA_EVENTS.blocks, onBlocks);
    return () => window.removeEventListener(DATA_EVENTS.blocks, onBlocks);
  }, []);

  const blockedByMe = isBlockedByMe(account.id, peer.id);
  const blockedByTarget = isBlockedByTarget(account.id, peer.id);
  const isBlockedEitherWay = blockedByMe || blockedByTarget;
  void blockVersion;

  const applyChatTheme = (next: DmThreadTheme) => {
    if (isBlockedEitherWay) {
      setErrorMsg('ไม่สามารถเปลี่ยนธีมแชตขณะถูกบล็อคได้');
      return;
    }
    const prev = chatTheme;
    const changed =
      prev.presetId !== next.presetId || prev.bgImageDataUrl !== next.bgImageDataUrl;
    setChatTheme(next);
    saveDmThreadTheme(threadId, next);
    if (changed) {
      const myActorName =
        getDmThreadNickname(threadId, account.id) ||
        account.profile.displayName ||
        account.handle;
      const presetLabel =
        next.presetId === 'custom'
          ? 'ภาพพื้นหลังกำหนดเอง'
          : DM_THEME_PRESETS.find((p) => p.id === next.presetId)?.label ?? 'เริ่มต้น';
      void sendDmSystemMessage(
        account.id,
        peer.id,
        `${myActorName} เปลี่ยนธีมแชตเป็น ${presetLabel}`
      );
    }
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
  const { openProfile: setPreviewProfile } = useProfilePreview();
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

  // Track iOS/mobile visualViewport so header stays locked at top & composer sits flush above keyboard
  const [viewportBox, setViewportBox] = useState<{
    top: number;
    height: number;
    keyboardOpen: boolean;
  } | null>(null);
  const [slideDone, setSlideDone] = useState(false);

  useEffect(() => {
    const id = window.setTimeout(() => setSlideDone(true), 420);
    return () => window.clearTimeout(id);
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.visualViewport) return;
    const vv = window.visualViewport;
    const syncViewport = () => {
      const keyboardOpen = window.innerHeight - vv.height > 110;
      setViewportBox({
        top: Math.max(0, Math.round(vv.offsetTop)),
        height: Math.round(vv.height),
        keyboardOpen,
      });
    };
    syncViewport();
    vv.addEventListener('resize', syncViewport);
    vv.addEventListener('scroll', syncViewport);
    window.addEventListener('resize', syncViewport);
    return () => {
      vv.removeEventListener('resize', syncViewport);
      vv.removeEventListener('scroll', syncViewport);
      window.removeEventListener('resize', syncViewport);
    };
  }, []);

  useEffect(() => {
    const bump = () => setContentVersion((v) => v + 1);
    window.addEventListener(DATA_EVENTS.posts, bump);
    window.addEventListener(DATA_EVENTS.tasks, bump);
    window.addEventListener(DATA_EVENTS.knowledge, bump);
    return () => {
      window.removeEventListener(DATA_EVENTS.posts, bump);
      window.removeEventListener(DATA_EVENTS.tasks, bump);
      window.removeEventListener(DATA_EVENTS.knowledge, bump);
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

  const knowledgeById = useMemo(() => {
    void contentVersion;
    return new Map(listKnowledgeItems().map((k) => [k.id, k] as const));
  }, [contentVersion]);

  const existingKnowledgeIds = useMemo(
    () => new Set(knowledgeById.keys()),
    [knowledgeById]
  );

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
    endOfMessagesRef.current?.scrollIntoView({ behavior: 'auto', block: 'end' });
    const id = window.requestAnimationFrame(() => {
      endOfMessagesRef.current?.scrollIntoView({ behavior: 'auto', block: 'end' });
    });
    return () => window.cancelAnimationFrame(id);
  }, [peer.id]);

  useEffect(() => {
    if (messages.length === 0) return;
    endOfMessagesRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages.length]);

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

  useEffect(() => {
    return () => {
      if (highlightTimerRef.current !== null) {
        window.clearTimeout(highlightTimerRef.current);
      }
    };
  }, []);

  const scrollToMessage = (messageId: string) => {
    const el = document.querySelector(`[data-dm-msg-id="${messageId}"]`);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      setHighlightedMsgId(messageId);
      if (highlightTimerRef.current !== null) {
        window.clearTimeout(highlightTimerRef.current);
      }
      highlightTimerRef.current = window.setTimeout(() => {
        setHighlightedMsgId(null);
      }, 1700);
    }
  };

  const startReply = (msg: DirectMessage) => {
    if (msg.isSystem || isBlockedEitherWay) return;
    const senderLabel =
      msg.senderAccountId === account.id
        ? 'คุณ'
        : getDmDisplayName(account.id, peer, threadId);
    setEditingMsg(null);
    setReplyingTo(buildDmReplyRef(msg, senderLabel));
    window.setTimeout(() => composerInputRef.current?.focus(), 40);
  };

  const startEdit = (msg: DirectMessage) => {
    if (!canEditDirectMessage(msg, account.id) || isBlockedEitherWay) return;
    setReplyingTo(null);
    setPendingImage(null);
    setPendingFile(null);
    setEditingMsg(msg);
    setText(msg.text);
    window.setTimeout(() => composerInputRef.current?.focus(), 40);
  };

  const cancelComposeMode = () => {
    if (editingMsg) {
      setEditingMsg(null);
      setText('');
    }
    setReplyingTo(null);
  };

  const handleSend = async () => {
    if (sending || isBlockedEitherWay) return;
    if (editingMsg) {
      if (!text.trim()) {
        setErrorMsg('ข้อความต้องไม่ว่างเปล่า');
        return;
      }
      setSending(true);
      try {
        const res = await editDirectMessage(editingMsg.id, account.id, text);
        if (res.ok) {
          setEditingMsg(null);
          setText('');
          setShareNotice('แก้ไขข้อความแล้ว');
        } else {
          setErrorMsg(res.error || 'แก้ไขข้อความไม่สำเร็จ');
        }
      } finally {
        setSending(false);
      }
      return;
    }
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
        replyTo: replyingTo,
      });
      if (sent) {
        setText('');
        setPendingImage(null);
        setPendingFile(null);
        setReplyingTo(null);
      } else {
        setErrorMsg('ไม่สามารถส่งข้อความถึงผู้ใช้นี้ได้');
      }
    } catch {
      setErrorMsg('ส่งข้อความไม่สำเร็จ กรุณาลองใหม่');
    } finally {
      setSending(false);
    }
  };

  const handleSendSharedCard = async (card: DmSharedCard) => {
    if (sending || isBlockedEitherWay) return;
    setSending(true);
    setShowAttachSheet(false);
    try {
      const sent = await sendDirectMessage({
        senderAccountId: account.id,
        recipientAccountId: peer.id,
        text: '',
        sharedCard: card,
        replyTo: replyingTo,
      });
      if (!sent) {
        setErrorMsg('ไม่สามารถส่งการ์ดถึงผู้ใช้นี้ได้');
      } else {
        setReplyingTo(null);
      }
    } catch {
      setErrorMsg('ส่งการ์ดไม่สำเร็จ กรุณาลองใหม่');
    } finally {
      setSending(false);
    }
  };

  const handleComposerKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Escape' && (replyingTo || editingMsg)) {
      e.preventDefault();
      cancelComposeMode();
      return;
    }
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
    if (isRecording || sending || isBlockedEitherWay) return;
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

  const peerName = getDmDisplayName(account.id, peer, threadId);
  const peerClass = formatClassLabel(peer.profile, peer.handle);
  const peerActiveNow = isAccountActiveNow(peer) && !isBlockedEitherWay;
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
  const isKeyboardOpen = Boolean(viewportBox?.keyboardOpen);

  // Match document/body background while DM thread is open so no blue bar shows behind the translucent iOS keyboard
  useEffect(() => {
    const prevHtmlBg = document.documentElement.style.backgroundColor;
    const prevBodyBg = document.body?.style.backgroundColor ?? '';
    const fillBg = isDarkTheme ? '#0f172a' : '#ffffff';
    document.documentElement.style.backgroundColor = fillBg;
    if (document.body) {
      document.body.style.backgroundColor = fillBg;
    }
    return () => {
      document.documentElement.style.backgroundColor = prevHtmlBg;
      if (document.body) {
        document.body.style.backgroundColor = prevBodyBg;
      }
    };
  }, [isDarkTheme]);

  const themeBgStyle: React.CSSProperties = {
    ...(chatTheme.presetId === 'custom'
      ? { backgroundColor: '#0f172a' }
      : activePreset?.bgCss
        ? { backgroundImage: activePreset.bgCss }
        : undefined),
    ...(viewportBox
      ? {
          top: `${viewportBox.top}px`,
          height: `${viewportBox.height}px`,
          bottom: 'auto',
        }
      : undefined),
  };

  return (
    <ViewportPortal lockScroll>
      <div
        className={`${
          isClosing
            ? 'animate-benchama-slide-right-exit '
            : slideDone
              ? ''
              : 'animate-benchama-slide-right '
        }fixed inset-x-0 top-0 bottom-0 z-50 flex flex-col overflow-hidden ${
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

        {/* Fixed top profile header locked inside visualViewport column */}
        <header
          className="relative z-20 shrink-0 pointer-events-none px-5 sm:px-6 pb-2 transition-colors"
          style={{ paddingTop: 'calc(env(safe-area-inset-top, 0px) + 1.2rem)' }}
        >
          <div className="w-full max-w-[720px] mx-auto min-h-[56px] flex items-center gap-2.5">
            <button
              type="button"
              onClick={triggerClose}
              aria-label={t('กลับหน้ารวมแชท', 'Back to messages')}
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
              className={`pointer-events-auto flex-1 min-w-0 h-[48px] flex items-center gap-2.5 text-left pl-1.5 pr-4 rounded-full backdrop-blur-xl transition-all active:scale-[0.985] cursor-pointer shadow-[0_8px_24px_-4px_rgba(15,23,42,0.12)] ${
                isDarkTheme
                  ? 'bg-slate-900/58 hover:bg-slate-900/75 text-white ring-1 ring-white/15'
                  : 'bg-white/88 hover:bg-white text-[#222831] ring-1 ring-white/90'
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
                      <span>{t('กำลังใช้งาน', 'Active now')}</span>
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
              aria-label={t('แก้ไขแชต', 'Chat settings')}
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
          className="relative z-10 flex-1 min-h-0 overflow-y-auto overflow-x-hidden overscroll-contain px-4 sm:px-5 pt-6 pb-12 benchama-edge-fade-y"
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
                  {t(`เริ่มส่งข้อความถึง ${peerName}`, `Say hi to ${peerName}`)}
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
                    {msg.isSystem ? (
                      <div className="py-1 flex justify-center">
                        <span
                          className={`text-[12px] font-medium px-3.5 py-1 rounded-full text-center max-w-[88%] ${
                            isDarkTheme
                              ? 'bg-black/32 text-white/90 backdrop-blur-xs'
                              : 'bg-white/75 text-[#475569] shadow-[0_1px_4px_rgba(15,23,42,0.06)] backdrop-blur-xs'
                          }`}
                        >
                          {msg.text}
                        </span>
                      </div>
                    ) : (
                      <DmMessageBubble
                        msg={msg}
                        currentAccountId={account.id}
                        isMine={msg.senderAccountId === account.id}
                        isLastMineSent={msg.id === lastMineSentId}
                        isHighlighted={highlightedMsgId === msg.id}
                        bubbleAccent={activeAccent}
                        isDarkTheme={isDarkTheme}
                        accountsById={accountsById}
                        existingPostIds={existingPostIds}
                        existingTaskIds={existingTaskIds}
                        existingKnowledgeIds={existingKnowledgeIds}
                        onPreviewImage={setLightboxImage}
                        onOpenProfile={setPreviewProfile}
                        onOpenPost={(postId) => setOpenedSharedContent({ kind: 'post', id: postId })}
                        onOpenTask={(taskId) => setOpenedSharedContent({ kind: 'task', id: taskId })}
                        onOpenKnowledge={(knowledgeId) =>
                          setOpenedSharedContent({ kind: 'knowledge', id: knowledgeId })
                        }
                        onLongPressReact={(target) => setReactTargetMsg(target)}
                        onInspectReactions={(target) => setInspectReactionsMsg(target)}
                        onRetrySend={(target) => void retryDirectMessage(target.id)}
                        onCancelSend={(target) => cancelDirectMessage(target.id)}
                        onQuickReply={startReply}
                        onStartEdit={startEdit}
                        onJumpToMessage={scrollToMessage}
                        canReply={!isBlockedEitherWay}
                      />
                    )}
                  </div>
                );
              })
            )}
            <div ref={endOfMessagesRef} />
          </div>
        </div>

        {/* Share notice toast and error banner moved inside composer column so they stay anchored above the keyboard */}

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
                  <span>{t('รูปภาพ', 'Photo')}</span>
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
                  <span>{t('แนบไฟล์', 'File')}</span>
                </button>
              </div>

              {/* Row 2: BenchamaID status & star cards */}
              <div className="pt-2.5 border-t border-slate-100">
                <p className="text-[12px] font-semibold text-[#64748b] mb-2 pl-1">
                  {t('แชร์สถานะและข้อมูล BenchamaID', 'Share BenchamaID cards')}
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

        {/* Floating Frosted-Glass Capsule Composer anchored flush above keyboard */}
        <div
          className="relative z-30 shrink-0 pointer-events-none px-3.5 sm:px-5 pt-1"
          style={{
            paddingBottom: isKeyboardOpen
              ? '8px'
              : 'calc(env(safe-area-inset-bottom, 0px) + 0.85rem)',
          }}
        >
          <div className="w-full max-w-[720px] mx-auto relative pointer-events-auto">
            {shareNotice && (
              <div className="absolute bottom-full inset-x-0 mb-2 flex justify-center pointer-events-none">
                <div className="rounded-full bg-[#166534] text-white px-4 py-1.5 text-[13px] font-semibold shadow-lg">
                  {shareNotice}
                </div>
              </div>
            )}
            {errorMsg && (
              <div className="absolute bottom-full inset-x-0 mb-2 pointer-events-auto">
                <div
                  role="alert"
                  className="w-full flex items-center gap-2 rounded-2xl bg-[#fff1f2] border border-[#fecdd3] px-3.5 py-2 text-[13px] text-[#b42318] shadow-md"
                >
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span className="flex-1">{errorMsg}</span>
                  <button
                    type="button"
                    onClick={() => setErrorMsg(null)}
                    aria-label={t('ปิด', 'Close')}
                    className="p-0.5 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            )}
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

            {/* Active Reply / Edit context bar above composer */}
            {(editingMsg || replyingTo) && (
              <div
                className={`mb-2 rounded-[20px] px-3.5 py-2.5 backdrop-blur-xl flex items-center gap-2.5 shadow-[0_8px_24px_-6px_rgba(15,23,42,0.16)] border ${
                  isDarkTheme
                    ? 'bg-slate-900/72 border-white/18 text-white'
                    : 'bg-white/90 border-white/90 text-[#1e293b]'
                }`}
              >
                <span
                  className="w-1 self-stretch rounded-full shrink-0"
                  style={{ backgroundColor: activeAccent }}
                />
                <span
                  className="w-7 h-7 rounded-full flex items-center justify-center shrink-0 text-white"
                  style={{ backgroundColor: activeAccent }}
                >
                  {editingMsg ? (
                    <Pencil className="w-3.5 h-3.5" strokeWidth={2.4} />
                  ) : (
                    <Reply className="w-3.5 h-3.5" strokeWidth={2.4} />
                  )}
                </span>
                <div className="min-w-0 flex-1">
                  <p
                    className="text-[11.5px] font-bold leading-tight truncate"
                    style={{ color: isDarkTheme ? '#93c5fd' : activeAccent }}
                  >
                    {editingMsg
                      ? 'กำลังแก้ไขข้อความ'
                      : `ตอบกลับถึง ${replyingTo?.senderName ?? ''}`}
                  </p>
                  <p
                    className={`text-[12.5px] truncate leading-snug ${
                      isDarkTheme ? 'text-white/75' : 'text-[#64748b]'
                    }`}
                  >
                    {editingMsg ? editingMsg.text : replyingTo?.text || 'ข้อความแนบสื่อ'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={cancelComposeMode}
                  aria-label="ยกเลิก"
                  className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 cursor-pointer transition-colors ${
                    isDarkTheme
                      ? 'hover:bg-white/15 text-white/80'
                      : 'hover:bg-slate-100 text-[#64748b]'
                  }`}
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            )}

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
            ) : blockedByMe ? (
              <div className="min-h-[50px] pl-4 pr-2 py-1.5 rounded-full bg-white/92 backdrop-blur-xl border border-rose-200 shadow-[0_12px_32px_rgba(15,23,42,0.14)] flex items-center justify-between gap-2.5">
                <span className="text-[13px] font-semibold text-[#b42318] truncate">
                  คุณบล็อคผู้ใช้นี้แล้ว จึงส่งข้อความไม่ได้
                </span>
                <button
                  type="button"
                  onClick={() => {
                    unblockUser(account.id, peer.id);
                    setShareNotice(`ปลดบล็อค ${peerName} แล้ว`);
                  }}
                  className="h-[36px] px-3.5 rounded-full bg-[#15803d] hover:bg-[#166534] text-white text-[12.5px] font-semibold shrink-0 active:scale-95 transition cursor-pointer"
                >
                  ปลดบล็อค
                </button>
              </div>
            ) : blockedByTarget ? (
              <div className="h-[48px] px-4 rounded-full bg-white/92 backdrop-blur-xl border border-slate-200/80 shadow-[0_12px_32px_rgba(15,23,42,0.14)] flex items-center justify-center gap-2 text-[13.5px] font-semibold text-[#64748b]">
                <span>ไม่สามารถส่งข้อความถึงผู้ใช้นี้ได้</span>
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
                className={`flex items-end gap-1.5 rounded-[28px] pl-1.5 pr-2 py-1.5 backdrop-blur-2xl transition-all ${
                  isDarkTheme
                    ? 'bg-slate-900/50 border border-white/22 shadow-[0_16px_40px_rgba(0,0,0,0.38)]'
                    : 'bg-white/78 border border-white/95 shadow-[0_14px_36px_-4px_rgba(15,23,42,0.16)]'
                }`}
              >
                {/* Left circular Camera/Photo button matching screenshot 3 */}
                <button
                  type="button"
                  onClick={() => imageInputRef.current?.click()}
                  aria-label="เลือกรูปภาพ"
                  disabled={Boolean(editingMsg)}
                  className="w-9 h-9 rounded-full text-white flex items-center justify-center shrink-0 active:scale-[0.92] disabled:opacity-45 transition-transform cursor-pointer shadow-sm"
                  style={{ backgroundColor: activeAccent }}
                >
                  <Camera className="w-[18px] h-[18px]" strokeWidth={2.2} />
                </button>

                <textarea
                  ref={composerInputRef}
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  onKeyDown={handleComposerKeyDown}
                  rows={1}
                  enterKeyHint="send"
                  autoComplete="off"
                  placeholder={
                    editingMsg
                      ? t('แก้ไขข้อความ...', 'Edit message...')
                      : replyingTo
                        ? t('เขียนคำตอบกลับ...', 'Write a reply...')
                        : t('ส่งข้อความ...', 'Message...')
                  }
                  maxLength={2000}
                  className={`flex-1 min-w-0 max-h-[110px] py-[7px] px-1.5 bg-transparent text-[15px] resize-none focus:outline-none leading-snug ${
                    isDarkTheme
                      ? 'text-white placeholder:text-white/55'
                      : 'text-[#1e293b] placeholder:text-[#64748b]/75'
                  }`}
                />

                {canSend || editingMsg ? (
                  <button
                    type="button"
                    onClick={() => void handleSend()}
                    disabled={sending || (Boolean(editingMsg) && !text.trim())}
                    aria-label={editingMsg ? 'บันทึกการแก้ไข' : 'ส่งข้อความ'}
                    className="w-9 h-9 rounded-full text-white flex items-center justify-center shrink-0 active:scale-[0.92] disabled:opacity-50 transition-all cursor-pointer shadow-sm"
                    style={{ backgroundColor: activeAccent }}
                  >
                    {editingMsg ? (
                      <Check className="w-4.5 h-4.5" strokeWidth={2.6} />
                    ) : (
                      <Send className="w-4 h-4 -translate-x-[0.5px]" />
                    )}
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

                {/* Quick action pills: Reply, Edit (within 3h), Delete (within 3h) */}
                <div className="animate-benchama-modal flex items-center justify-center gap-2 flex-wrap">
                  {!reactTargetMsg.isSystem && (
                    <button
                      type="button"
                      onClick={() => {
                        const target = reactTargetMsg;
                        setReactTargetMsg(null);
                        startReply(target);
                      }}
                      className="h-10 px-4 rounded-full bg-white hover:bg-[#f0f7ff] text-[#1e293b] shadow-[0_12px_30px_rgba(15,23,42,0.18)] border border-slate-100 inline-flex items-center gap-2 text-[13.5px] font-semibold active:scale-95 transition-all cursor-pointer"
                    >
                      <Reply className="w-4 h-4 text-[var(--app-accent)]" />
                      <span>ตอบกลับ</span>
                    </button>
                  )}

                  {canEditDirectMessage(reactTargetMsg, account.id) && (
                    <button
                      type="button"
                      onClick={() => {
                        const target = reactTargetMsg;
                        setReactTargetMsg(null);
                        startEdit(target);
                      }}
                      className="h-10 px-4 rounded-full bg-white hover:bg-[#f0f7ff] text-[#1e293b] shadow-[0_12px_30px_rgba(15,23,42,0.18)] border border-slate-100 inline-flex items-center gap-2 text-[13.5px] font-semibold active:scale-95 transition-all cursor-pointer"
                    >
                      <Pencil className="w-4 h-4 text-[#0284c7]" />
                      <span>แก้ไข</span>
                    </button>
                  )}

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
                      className="h-10 px-4 rounded-full bg-white hover:bg-[#fff1f2] text-[#b42318] shadow-[0_12px_30px_rgba(15,23,42,0.18)] border border-[#fecdd3] inline-flex items-center gap-2 text-[13.5px] font-semibold active:scale-95 transition-all cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                      <span>ลบ</span>
                    </button>
                  )}
                </div>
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
                    className="w-10 h-10 rounded-full flex items-center justify-center text-[#5f7690] hover:bg-slate-100 shrink-0 cursor-pointer"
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

        {shareCardTarget && (
          <ShareCardView
            account={shareCardTarget}
            viewerAccount={account}
            onClose={() => setShareCardTarget(null)}
            onOpenDm={(peerId) => {
              setShareCardTarget(null);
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
              setShareNotice(
                `แชร์การ์ดให้ ${targetPeer.profile.displayName || targetPeer.handle} แล้ว`
              );
            }}
          />
        )}

        {/* Full-screen shared post / task / knowledge detail view */}
        {openedSharedContent &&
          (openedSharedContent.kind === 'knowledge' ? (
            (() => {
              const targetKnowledge = knowledgeById.get(openedSharedContent.id);
              if (!targetKnowledge) return null;
              return (
                <KnowledgeDetailPage
                  item={targetKnowledge}
                  account={account}
                  onClose={() => setOpenedSharedContent(null)}
                  onDeleted={() => setOpenedSharedContent(null)}
                />
              );
            })()
          ) : (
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
          ))}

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
              style={{ paddingTop: 'calc(env(safe-area-inset-top, 0px) + 1.35rem)' }}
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
  currentAccountId,
  isMine,
  isLastMineSent,
  isHighlighted,
  bubbleAccent,
  isDarkTheme,
  accountsById,
  existingPostIds,
  existingTaskIds,
  existingKnowledgeIds,
  onPreviewImage,
  onOpenProfile,
  onOpenPost,
  onOpenTask,
  onOpenKnowledge,
  onLongPressReact,
  onInspectReactions,
  onRetrySend,
  onCancelSend,
  onQuickReply,
  onStartEdit,
  onJumpToMessage,
  canReply = true,
}: {
  msg: DirectMessage;
  currentAccountId: string;
  isMine: boolean;
  isLastMineSent: boolean;
  isHighlighted: boolean;
  bubbleAccent: string;
  isDarkTheme: boolean;
  accountsById: Map<string, BenchamaAccount>;
  existingPostIds: Set<string>;
  existingTaskIds: Set<string>;
  existingKnowledgeIds: Set<string>;
  onPreviewImage: (url: string) => void;
  onOpenProfile: (target: BenchamaAccount) => void;
  onOpenPost: (postId: string) => void;
  onOpenTask: (taskId: string) => void;
  onOpenKnowledge: (knowledgeId: string) => void;
  onLongPressReact: (msg: DirectMessage) => void;
  onInspectReactions: (msg: DirectMessage) => void;
  onRetrySend: (msg: DirectMessage) => void;
  onCancelSend: (msg: DirectMessage) => void;
  onQuickReply: (msg: DirectMessage) => void;
  onStartEdit: (msg: DirectMessage) => void;
  onJumpToMessage: (messageId: string) => void;
  canReply?: boolean;
}) {
  const longPressTimerRef = useRef<number | null>(null);
  const pressStartRef = useRef<{ x: number; y: number } | null>(null);
  const longPressedRef = useRef(false);

  const SWIPE_TRIGGER_PX = 50;
  const SWIPE_MAX_PX = 74;
  const [swipeOffset, setSwipeOffset] = useState(0);
  const [isSwiping, setIsSwiping] = useState(false);
  const [swipeReady, setSwipeReady] = useState(false);
  const swipedRef = useRef(false);
  const swipeTimerRef = useRef<number | null>(null);
  const swipeRef = useRef<{
    startX: number;
    startY: number;
    axis: 'pending' | 'horizontal' | 'vertical';
    ready: boolean;
  } | null>(null);

  const clearLongPress = () => {
    if (longPressTimerRef.current !== null) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
    pressStartRef.current = null;
  };

  useEffect(() => {
    return () => {
      clearLongPress();
      if (swipeTimerRef.current !== null) {
        window.clearTimeout(swipeTimerRef.current);
      }
    };
  }, []);

  const triggerHaptic = (ms = 12) => {
    if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      try {
        navigator.vibrate(ms);
      } catch {
        // Ignore haptics errors
      }
    }
  };

  const handleTouchStart = (e: ReactTouchEvent<HTMLDivElement>) => {
    if (!canReply || e.touches.length !== 1) return;
    const touch = e.touches[0];
    swipeRef.current = {
      startX: touch.clientX,
      startY: touch.clientY,
      axis: 'pending',
      ready: false,
    };
  };

  const handleTouchMove = (e: ReactTouchEvent<HTMLDivElement>) => {
    const st = swipeRef.current;
    if (!st || !canReply || e.touches.length !== 1) return;
    const touch = e.touches[0];
    const dx = touch.clientX - st.startX;
    const dy = touch.clientY - st.startY;

    if (st.axis === 'pending') {
      if (Math.abs(dy) > 10 && Math.abs(dy) >= Math.abs(dx)) {
        st.axis = 'vertical';
        return;
      }
      // Incoming messages swipe right (dx > 0); outgoing messages swipe left (dx < 0)
      const isRightDirection = isMine ? dx < -10 : dx > 10;
      if (isRightDirection && Math.abs(dx) > Math.abs(dy) * 1.2) {
        st.axis = 'horizontal';
        clearLongPress();
        setIsSwiping(true);
      } else if (Math.abs(dx) > 14 && !isRightDirection) {
        st.axis = 'vertical';
        return;
      } else {
        return;
      }
    }

    if (st.axis !== 'horizontal') return;

    const rawPull = Math.max(0, isMine ? -dx : dx);
    const damped =
      rawPull <= SWIPE_TRIGGER_PX
        ? rawPull
        : SWIPE_TRIGGER_PX + (rawPull - SWIPE_TRIGGER_PX) * 0.32;
    const clamped = Math.min(SWIPE_MAX_PX, damped);
    setSwipeOffset(isMine ? -clamped : clamped);

    const nextReady = rawPull >= SWIPE_TRIGGER_PX;
    if (nextReady !== st.ready) {
      st.ready = nextReady;
      setSwipeReady(nextReady);
      if (nextReady) triggerHaptic(12);
    }
  };

  const finishSwipe = (shouldTrigger: boolean) => {
    const st = swipeRef.current;
    swipeRef.current = null;
    const didSwipe = Boolean(st && st.axis === 'horizontal');
    const reachedThreshold = Boolean(shouldTrigger && st?.ready);

    if (didSwipe) {
      swipedRef.current = true;
      if (swipeTimerRef.current !== null) window.clearTimeout(swipeTimerRef.current);
      swipeTimerRef.current = window.setTimeout(() => {
        swipedRef.current = false;
        swipeTimerRef.current = null;
      }, 220);
    }

    setIsSwiping(false);
    setSwipeOffset(0);
    setSwipeReady(false);

    if (reachedThreshold && canReply) {
      onQuickReply(msg);
    }
  };

  const handlePointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    longPressedRef.current = false;
    pressStartRef.current = { x: e.clientX, y: e.clientY };
    longPressTimerRef.current = window.setTimeout(() => {
      longPressedRef.current = true;
      longPressTimerRef.current = null;
      triggerHaptic(14);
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

  const swipeProgress = Math.min(1, Math.abs(swipeOffset) / SWIPE_TRIGGER_PX);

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

  const canEditThis = canEditDirectMessage(msg, currentAccountId);

  return (
    <div
      data-dm-msg-id={msg.id}
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={() => finishSwipe(true)}
      onTouchCancel={() => finishSwipe(false)}
      onClickCapture={(e) => {
        if (swipedRef.current) {
          e.preventDefault();
          e.stopPropagation();
        }
      }}
      className={`group relative touch-pan-y flex flex-col transition-all duration-300 ${
        isMine ? 'items-end' : 'items-start'
      } ${isHighlighted ? 'scale-[1.015]' : ''}`}
    >
      {/* Floating Swipe-to-Reply indicator behind the sliding message */}
      {canReply && swipeProgress > 0.04 && (
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute top-1/2 -translate-y-1/2 z-0 flex items-center justify-center ${
            isMine ? 'right-1' : 'left-1'
          }`}
          style={{
            opacity: Math.min(1, swipeProgress * 1.15),
            transform: `translate3d(0, -50%, 0) scale(${
              swipeReady ? 1.12 : 0.48 + swipeProgress * 0.52
            })`,
            transition: isSwiping
              ? 'background-color 140ms ease, color 140ms ease, transform 140ms cubic-bezier(0.22, 1, 0.36, 1)'
              : 'opacity 180ms ease, transform 220ms cubic-bezier(0.22, 1, 0.36, 1)',
          }}
        >
          <span
            className={`w-9 h-9 rounded-full flex items-center justify-center shadow-[0_6px_16px_-4px_rgba(15,23,42,0.22)] transition-colors duration-150 ${
              swipeReady
                ? 'bg-[var(--app-accent)] text-white ring-2 ring-white/80'
                : isDarkTheme
                  ? 'bg-white/22 text-white backdrop-blur-md ring-1 ring-white/25'
                  : 'bg-white/95 text-[#475569] ring-1 ring-black/[0.06]'
            }`}
          >
            <Reply className="w-4 h-4" strokeWidth={2.5} />
          </span>
        </div>
      )}

      <div
        className={`relative z-10 flex items-center gap-1.5 max-w-full ${
          isMine ? 'flex-row' : 'flex-row-reverse'
        }`}
        style={{
          transform:
            swipeOffset !== 0 ? `translate3d(${swipeOffset}px, 0, 0)` : undefined,
          transition: isSwiping
            ? 'none'
            : 'transform 260ms cubic-bezier(0.22, 1, 0.36, 1)',
        }}
      >
        {/* Subtle desktop hover quick-action pill (Reply / Edit / React) */}
        <div className="hidden sm:flex opacity-0 group-hover:opacity-100 focus-within:opacity-100 items-center gap-0.5 rounded-full bg-white/92 backdrop-blur-md shadow-[0_6px_18px_-4px_rgba(15,23,42,0.16)] ring-1 ring-black/[0.04] p-0.5 transition-all shrink-0">
          <button
            type="button"
            onClick={() => onQuickReply(msg)}
            aria-label="ตอบกลับข้อความ"
            title="ตอบกลับ"
            className="w-7 h-7 rounded-full hover:bg-slate-100 text-[#64748b] hover:text-[var(--app-accent)] flex items-center justify-center transition-colors cursor-pointer"
          >
            <Reply className="w-3.5 h-3.5" />
          </button>
          {canEditThis && (
            <button
              type="button"
              onClick={() => onStartEdit(msg)}
              aria-label="แก้ไขข้อความ"
              title="แก้ไข"
              className="w-7 h-7 rounded-full hover:bg-slate-100 text-[#64748b] hover:text-[#0284c7] flex items-center justify-center transition-colors cursor-pointer"
            >
              <Pencil className="w-3.5 h-3.5" />
            </button>
          )}
          <button
            type="button"
            onClick={() => onLongPressReact(msg)}
            aria-label="เพิ่มความรู้สึก"
            title="แสดงความรู้สึก"
            className="w-7 h-7 rounded-full hover:bg-slate-100 text-[#64748b] hover:text-[var(--app-accent)] flex items-center justify-center transition-colors cursor-pointer"
          >
            <SmilePlus className="w-3.5 h-3.5" />
          </button>
        </div>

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
          className={`relative select-none sm:select-text max-w-full rounded-[24px] transition-shadow duration-300 ${
            isHighlighted
              ? 'ring-3 ring-[var(--app-accent)]/60 shadow-[0_0_24px_var(--app-accent-shadow)]'
              : ''
          }`}
        >
          {/* Quoted reply preview pill above sharedCard or bubble */}
          {msg.replyTo && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onJumpToMessage(msg.replyTo!.id);
              }}
              className={`mb-1 flex items-center gap-2 max-w-[78vw] sm:max-w-[380px] rounded-[16px] px-3 py-1.5 text-left transition-all active:scale-[0.98] cursor-pointer ${
                isMine ? 'ml-auto' : 'mr-auto'
              } ${
                isDarkTheme
                  ? 'bg-white/14 hover:bg-white/20 text-white/90 border border-white/15 backdrop-blur-md'
                  : 'bg-white/75 hover:bg-white/95 text-[#334155] border border-slate-200/70 shadow-2xs backdrop-blur-md'
              }`}
            >
              <span
                className="w-1 h-7 rounded-full shrink-0"
                style={{ backgroundColor: isDarkTheme ? '#93c5fd' : bubbleAccent }}
              />
              <div className="min-w-0 flex-1">
                <p className="text-[11px] font-bold leading-tight truncate flex items-center gap-1 opacity-90">
                  <Reply className="w-3 h-3 shrink-0" />
                  <span className="truncate">{msg.replyTo.senderName}</span>
                </p>
                <p className="text-[12px] truncate opacity-80 leading-snug">
                  {msg.replyTo.text ||
                    (msg.replyTo.hasImage
                      ? 'รูปภาพ'
                      : msg.replyTo.hasVoice
                        ? 'คลิปเสียง'
                        : msg.replyTo.hasFile
                          ? 'ไฟล์แนบ'
                          : 'ข้อความ')}
                </p>
              </div>
            </button>
          )}

          {msg.sharedCard ? (
            <div className="space-y-1.5">
              <DmSharedCardBubble
                card={msg.sharedCard}
                accountsById={accountsById}
                isMine={isMine}
                existingPostIds={existingPostIds}
                existingTaskIds={existingTaskIds}
                existingKnowledgeIds={existingKnowledgeIds}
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
                onOpenKnowledge={(knowledgeId) => {
                  if (longPressedRef.current) {
                    longPressedRef.current = false;
                    return;
                  }
                  onOpenKnowledge(knowledgeId);
                }}
              />
              {msg.text && (
                <div
                  className={`rounded-[18px] px-3.5 py-2 text-[14px] ${
                    isMine
                      ? 'text-white shadow-[0_6px_18px_-6px_rgba(15,23,42,0.28)]'
                      : 'bg-white text-[#222831] shadow-[0_2px_10px_rgba(15,23,42,0.06)] ring-1 ring-black/[0.04]'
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
                  className="block overflow-hidden rounded-[22px] max-w-[260px] shadow-[0_10px_28px_-6px_rgba(15,23,42,0.22)] ring-1 ring-black/5 cursor-pointer active:scale-[0.985] transition-transform"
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
                      ? 'text-[42px] leading-tight px-1'
                      : `max-w-[82vw] sm:max-w-[440px] rounded-[22px] px-4 py-2.5 space-y-2 ${
                          isMine
                            ? 'text-white rounded-br-[7px] shadow-[0_8px_22px_-8px_rgba(15,23,42,0.32)]'
                            : 'bg-white/96 text-[#1e293b] rounded-bl-[7px] shadow-[0_4px_16px_-4px_rgba(15,23,42,0.08)] ring-1 ring-black/[0.04]'
                        }`
                  }
                  style={
                    isMine && !bigEmoji
                      ? { backgroundColor: bubbleAccent }
                      : undefined
                  }
                >
                  {msg.fileAttachment &&
                    msg.fileAttachment.dataUrl.startsWith('data:') && (
                      <a
                        href={msg.fileAttachment.dataUrl}
                        download={msg.fileAttachment.name}
                        rel="noopener noreferrer"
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
                    <div className="space-y-0.5">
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
                      {msg.editedAt && !bigEmoji && (
                        <p
                          className={`text-[10.5px] leading-none text-right pt-0.5 ${
                            isMine ? 'text-white/75' : 'text-[#94a3b8]'
                          }`}
                        >
                          (แก้ไขแล้ว)
                        </p>
                      )}
                    </div>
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

