import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type KeyboardEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import {
  AlertCircle,
  BookOpen,
  CalendarCheck2,
  Check,
  CheckCheck,
  ChevronLeft,
  ChevronRight,
  Download,
  FileText,
  IdCard,
  Image as ImageIcon,
  ImageOff,
  Mic,
  MoreHorizontal,
  Paperclip,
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
} from 'lucide-react';
import {
  formatClassLabel,
  listAllAccounts,
  resizeImageFileToDataUrl,
  subscribeAccountsUpdated,
  type BenchamaAccount,
} from '../lib/benchamaAuth';
import {
  ATTENDANCE_META,
  getTodayAttendance,
} from '../lib/benchamaData';
import {
  DM_MAX_VOICE_BASE64_LEN,
  DM_MAX_VOICE_SECONDS,
  DM_THEME_PRESETS,
  buildAttendanceDmCard,
  buildNextClassDmCard,
  buildProfileDmCard,
  buildStarsDmCard,
  cancelDirectMessage,
  extractDominantAccentColor,
  formatDmFileSize,
  getDmPreviewText,
  getDmThreadId,
  getDmThreadTheme,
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
  type DirectMessage,
  type DmFileAttachment,
  type DmSharedCard,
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
import { DmEmojiModal } from './DmEmojiModal';
import {
  DmInboxCardPreview,
  DmSharedCardBubble,
} from './DmSharedCardView';
import { PullToRefresh } from './PullToRefresh';
import { ShareToDmPickerModal } from './ShareToDmPickerModal';
import { StudentIdCard3D } from './StudentIdCard3D';
import { SearchUicon } from './Uicons';
import { UserPostsSection } from './UserPostsSection';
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
  const [accountsVersion, setAccountsVersion] = useState(0);
  const [dmVersion, setDmVersion] = useState(0);
  const [starVersion, setStarVersion] = useState(0);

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
      <div className="w-full max-w-[440px] md:max-w-[760px] mx-auto px-5 sm:px-6 pt-10 sm:pt-12 md:pt-14 pb-28">
        <header className="mb-5 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h1 className="text-[28px] sm:text-[32px] leading-tight font-bold tracking-[-0.02em] text-[#222831]">
              DM
            </h1>
            <p className="mt-0.5 text-[14px] text-[#5c6d80] tabular-nums">
              {threads.length > 0 ? `${threads.length} แชท` : 'ข้อความส่วนตัว'}
            </p>
          </div>

          <button
            type="button"
            onClick={onGoToSearch}
            className="benchama-primary-btn h-[42px] px-4 text-[14px] font-semibold inline-flex items-center gap-2 shrink-0 cursor-pointer"
          >
            <SearchUicon className="w-4 h-4" strokeWidth={2.5} />
            <span>ค้นหาผู้ใช้</span>
          </button>
        </header>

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
          <ul className="space-y-2.5">
            {threads.map((thread) => {
              const peer = accountsById.get(thread.peerAccountId);
              if (!peer) return null;
              const peerName = peer.profile.displayName || peer.handle;
              const isMine = thread.lastMessage.senderAccountId === account.id;
              const sharedCard = thread.lastMessage.sharedCard ?? null;
              const preview = getDmPreviewText(thread.lastMessage);
              const unread = thread.unreadCount > 0;
              return (
                <li key={thread.threadId}>
                  <button
                    type="button"
                    onClick={() => onPeerChange(peer.id)}
                    className="benchama-card w-full px-4 py-3.5 flex items-center gap-3.5 hover:bg-[#f6f9ff] active:scale-[0.99] transition-all text-left cursor-pointer"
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
                        <p className="text-[15.5px] font-bold text-[#2b3036] truncate">
                          {peerName}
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
                                unread
                                  ? 'font-semibold text-[#2b3036]'
                                  : 'text-[#64748b]'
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
                              <span className="text-[11px] text-[#7c8c9e]">
                                ส่งแล้ว
                              </span>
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
            })}
          </ul>
        )}
      </div>
    </PullToRefresh>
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
  const endOfMessagesRef = useRef<HTMLDivElement | null>(null);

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

  const peerName = peer.profile.displayName || peer.handle;
  const peerClass = formatClassLabel(peer.profile, peer.handle);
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
        className={`fixed inset-0 z-50 flex flex-col ${
          activePreset?.bgCss || chatTheme.presetId === 'custom'
            ? ''
            : 'benchama-backdrop'
        }`}
        style={themeBgStyle}
      >
        {/* Custom uploaded wallpaper background */}
        {chatTheme.presetId === 'custom' && chatTheme.bgImageDataUrl && (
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
        )}

        <input
          ref={themeBgInputRef}
          type="file"
          accept="image/*,.heic,.heif,.jpg,.jpeg,.png,.webp"
          onChange={(e) => void handleThemeWallpaperPick(e)}
          className="sr-only"
          tabIndex={-1}
        />

        {/* Top bar */}
        <header
          className={`relative z-10 shrink-0 backdrop-blur-md border-b px-3 sm:px-5 py-2.5 transition-colors ${
            isDarkTheme
              ? 'bg-slate-900/65 border-white/15 text-white'
              : 'bg-white/88 border-slate-200/70 text-[#222831]'
          }`}
          style={{ paddingTop: 'calc(env(safe-area-inset-top, 0px) + 0.625rem)' }}
        >
          <div className="w-full max-w-[720px] mx-auto flex items-center gap-2.5">
            <button
              type="button"
              onClick={onBack}
              aria-label="กลับหน้ารวมแชท"
              className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 active:scale-[0.94] transition-all cursor-pointer ${
                isDarkTheme
                  ? 'hover:bg-white/15 text-white'
                  : 'hover:bg-slate-100 text-[#2b3036]'
              }`}
            >
              <ChevronLeft className="w-6 h-6" strokeWidth={2.2} />
            </button>

            <button
              type="button"
              onClick={() => setPreviewProfile(peer)}
              className="min-w-0 flex-1 flex items-center gap-2.5 text-left hover:opacity-85 transition-opacity cursor-pointer"
            >
              <div className="w-10 h-10 rounded-full bg-[#eef5ff] border border-[#c8dfff] flex items-center justify-center overflow-hidden shrink-0">
                {peer.profile.avatarDataUrl ? (
                  <img
                    src={peer.profile.avatarDataUrl}
                    alt={peerName}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <User className="w-5 h-5 text-[#5a9fff]" />
                )}
              </div>

              <div className="min-w-0 flex-1">
                <p
                  className={`text-[15.5px] font-bold leading-tight truncate ${
                    isDarkTheme ? 'text-white' : 'text-[#222831]'
                  }`}
                >
                  {peerName}
                </p>
                <p
                  className={`text-[12px] leading-tight truncate ${
                    isDarkTheme ? 'text-white/75' : 'text-[#64748b]'
                  }`}
                >
                  @{peer.handle}
                  {peerClass ? ` · ${peerClass}` : ''}
                </p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => setShowThemeSheet(true)}
              aria-label="ตั้งค่าธีมแชต"
              className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 active:scale-[0.94] transition-all cursor-pointer ${
                isDarkTheme
                  ? 'hover:bg-white/15 text-white'
                  : 'hover:bg-slate-100 text-[#2b3036]'
              }`}
            >
              <MoreHorizontal className="w-5 h-5" strokeWidth={2.3} />
            </button>
          </div>
        </header>

        {/* Messages stream */}
        <div
          className="relative z-10 flex-1 overflow-y-auto px-4 sm:px-5 py-4"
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
              messages.map((msg) => (
                <DmMessageBubble
                  key={msg.id}
                  msg={msg}
                  isMine={msg.senderAccountId === account.id}
                  isLastMineSent={msg.id === lastMineSentId}
                  bubbleAccent={activeAccent}
                  isDarkTheme={isDarkTheme}
                  accountsById={accountsById}
                  onPreviewImage={setLightboxImage}
                  onOpenProfile={setPreviewProfile}
                  onLongPressReact={(target) => setReactTargetMsg(target)}
                  onInspectReactions={(target) => setInspectReactionsMsg(target)}
                  onRetrySend={(target) => void retryDirectMessage(target.id)}
                  onCancelSend={(target) => cancelDirectMessage(target.id)}
                />
              ))
            )}
            <div ref={endOfMessagesRef} />
          </div>
        </div>

        {/* Share notice toast */}
        {shareNotice && (
          <div className="relative z-20 shrink-0 px-4 pb-2 flex justify-center">
            <div className="rounded-full bg-[#166534] text-white px-4 py-1.5 text-[13px] font-semibold shadow-md">
              {shareNotice}
            </div>
          </div>
        )}

        {/* Error banner */}
        {errorMsg && (
          <div className="relative z-20 shrink-0 px-4 pb-2">
            <div
              role="alert"
              className="w-full max-w-[720px] mx-auto flex items-center gap-2 rounded-2xl bg-[#fff1f2] border border-[#fecdd3] px-3.5 py-2 text-[13px] text-[#b42318]"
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

        {/* Transparent backdrop to dismiss + sheet when tapping outside */}
        {showAttachSheet && (
          <button
            type="button"
            aria-label="ปิดเมนูแนบไฟล์"
            onClick={() => setShowAttachSheet(false)}
            className="fixed inset-0 z-20 bg-transparent cursor-default"
          />
        )}

        {/* Composer */}
        <div
          className="relative z-30 shrink-0 bg-white/92 backdrop-blur-md border-t border-slate-200/70 px-3 sm:px-5 pt-2.5 pb-3"
          style={{ paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 0.75rem)' }}
        >
          <div className="w-full max-w-[720px] mx-auto relative">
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

            {/* Attach & Share BenchamaID Status Cards Sheet */}
            {showAttachSheet && (
              <div
                className="absolute bottom-full left-0 right-0 sm:right-auto sm:w-[360px] mb-2.5 rounded-[26px] bg-white p-3.5 shadow-[0_18px_46px_rgba(15,23,42,0.18)] border border-slate-100 z-40 space-y-3 animate-benchama-modal"
                role="dialog"
                aria-label="แนบไฟล์และแชร์การ์ด"
              >
                {/* Row 1: Media attachments */}
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      if (imageInputRef.current) imageInputRef.current.value = '';
                      imageInputRef.current?.click();
                    }}
                    className="h-11 px-3 rounded-2xl bg-[#f4f7fb] hover:bg-[#e8eff7] text-[#222831] text-[13.5px] font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer"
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
                    className="h-11 px-3 rounded-2xl bg-[#f4f7fb] hover:bg-[#e8eff7] text-[#222831] text-[13.5px] font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer"
                  >
                    <Paperclip className="w-4 h-4 text-[#64748b] shrink-0" />
                    <span>แนบไฟล์</span>
                  </button>
                </div>

                {/* Row 2: BenchamaID status & star cards */}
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
                      className="p-2.5 rounded-2xl bg-[#ecfdf5]/85 hover:bg-[#d1fae5]/80 disabled:opacity-60 border border-[#a7f3d0]/80 text-left flex items-center gap-2.5 transition-colors active:scale-[0.97] cursor-pointer"
                    >
                      <span className="w-9 h-9 rounded-xl bg-[#10b981] text-white flex items-center justify-center shrink-0">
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
                      className="p-2.5 rounded-2xl bg-[#eff6ff]/90 hover:bg-[#dbeafe]/85 disabled:opacity-60 border border-[#bfdbfe] text-left flex items-center gap-2.5 transition-colors active:scale-[0.97] cursor-pointer"
                    >
                      <span className="w-9 h-9 rounded-xl bg-[#2563eb] text-white flex items-center justify-center shrink-0">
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
                      className="p-2.5 rounded-2xl bg-[#f5f3ff]/90 hover:bg-[#ede9fe] disabled:opacity-60 border border-[#ddd6fe] text-left flex items-center gap-2.5 transition-colors active:scale-[0.97] cursor-pointer"
                    >
                      <span className="w-9 h-9 rounded-xl bg-[#7c3aed] text-white flex items-center justify-center shrink-0">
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
                      className="p-2.5 rounded-2xl bg-[#fffdf0] hover:bg-[#fef9c3]/80 disabled:opacity-60 border border-[#fde68a] text-left flex items-center gap-2.5 transition-colors active:scale-[0.97] cursor-pointer"
                    >
                      <span className="w-9 h-9 rounded-xl bg-white border border-[#fde68a] flex items-center justify-center shrink-0">
                        <Star
                          className="w-5 h-5"
                          fill="#facc15"
                          stroke="none"
                        />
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
            )}

            {/* Pending attachments preview */}
            {(pendingImage || pendingFile) && (
              <div className="mb-2 flex items-center gap-2 flex-wrap">
                {pendingImage && (
                  <div className="relative w-16 h-16 rounded-2xl overflow-hidden border border-slate-200 bg-slate-50">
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
                  <div className="flex items-center gap-2 rounded-2xl bg-[#f1f5f9] px-3 py-2 text-[12.5px] text-[#2b3036] max-w-full">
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

            {/* Active voice recording bar OR clean spacious input bar */}
            {isRecording ? (
              <div className="h-[48px] px-2.5 rounded-full bg-[#fff1f2] border border-[#fecdd3] flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => stopVoiceRecording(true)}
                  aria-label="ยกเลิกคลิปเสียง"
                  className="w-9 h-9 rounded-full bg-white hover:bg-rose-50 text-[#b42318] flex items-center justify-center shrink-0 cursor-pointer"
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
              <div className="flex items-end gap-1.5 rounded-[26px] bg-[#f4f7fb] border border-[#e2e8f0] pl-1.5 pr-1.5 py-1.5">
                <div className="flex items-center shrink-0 gap-0.5">
                  <button
                    type="button"
                    onClick={() => setShowAttachSheet((v) => !v)}
                    aria-label="แนบไฟล์และแชร์การ์ด"
                    className={`w-9 h-9 rounded-full flex items-center justify-center transition-all cursor-pointer ${
                      showAttachSheet
                        ? 'bg-[var(--app-accent)] text-white rotate-45'
                        : 'hover:bg-white text-[#52657a]'
                    }`}
                  >
                    <Plus className="w-5 h-5" strokeWidth={2.3} />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowAttachSheet(false);
                      setShowEmojiInsertModal(true);
                    }}
                    aria-label="เลือกอิโมจิ"
                    className="w-9 h-9 rounded-full hover:bg-white text-[#52657a] flex items-center justify-center transition-colors cursor-pointer"
                  >
                    <Smile className="w-[19px] h-[19px]" />
                  </button>
                </div>

                <textarea
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  onKeyDown={handleComposerKeyDown}
                  rows={1}
                  placeholder="พิมพ์ข้อความ..."
                  maxLength={2000}
                  className="flex-1 min-w-0 max-h-[110px] py-2 px-1 bg-transparent text-[14.5px] text-[#222831] placeholder:text-[#8492a2] resize-none focus:outline-none leading-snug"
                />

                {canSend ? (
                  <button
                    type="button"
                    onClick={() => void handleSend()}
                    disabled={sending}
                    aria-label="ส่งข้อความ"
                    className="w-9 h-9 rounded-full bg-[var(--app-accent)] hover:bg-[var(--app-accent-hover)] text-white flex items-center justify-center shrink-0 active:scale-[0.94] disabled:opacity-60 transition-all cursor-pointer"
                  >
                    <Send className="w-4 h-4 -translate-x-[0.5px]" />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => void startVoiceRecording()}
                    aria-label="อัดคลิปเสียง"
                    className="w-9 h-9 rounded-full bg-white hover:bg-[#eef5ff] text-[#2b3036] flex items-center justify-center shrink-0 shadow-xs active:scale-[0.94] transition-all cursor-pointer"
                  >
                    <Mic className="w-[18px] h-[18px]" />
                  </button>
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
                className="animate-benchama-modal max-w-[calc(100vw-2rem)] rounded-full bg-white shadow-[0_18px_42px_rgba(15,23,42,0.18)] border border-slate-100 px-2.5 py-2 flex items-center gap-1 overflow-x-auto"
                onClick={(e) => e.stopPropagation()}
              >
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
                            <p className="text-[14.5px] font-semibold text-[#2b3036] truncate">
                              {name}
                              {isMine ? ' (คุณ)' : ''}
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
                      className="pointer-events-auto w-10 h-10 rounded-full bg-white/95 hover:bg-white shadow-md flex items-center justify-center text-[#313538] cursor-pointer"
                    >
                      <X className="w-5 h-5" />
                    </button>
                  </div>
                  <StudentIdCard3D
                    account={previewProfile}
                    foilId={resolveCardFoil(previewProfile.profile.cardFoil)}
                    textureId={resolveCardTexture(previewProfile.profile.cardTexture)}
                    cardStyle={resolveCardStyle(previewProfile.profile.cardStyle)}
                  />
                  <div className="mt-3 grid grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      onClick={() => {
                        const card = buildProfileDmCard(previewProfile);
                        setPreviewProfile(null);
                        setSharePickerCard(card);
                      }}
                      className="w-full h-[46px] px-3 rounded-[20px] bg-white hover:bg-[#f0f7ff] text-[#1f2937] shadow-[0_8px_24px_rgba(34,102,184,0.08)] flex items-center justify-center gap-1.5 text-[14px] font-bold cursor-pointer"
                    >
                      <Share2 className="w-4 h-4 text-[var(--app-accent)] shrink-0" />
                      <span className="truncate">แชร์เข้า DM</span>
                    </button>
                    {previewProfile.id !== account.id && previewProfile.id !== peer.id ? (
                      <button
                        type="button"
                        onClick={() => {
                          const id = previewProfile.id;
                          setPreviewProfile(null);
                          onOpenPeer(id);
                        }}
                        className="w-full h-[46px] px-3 rounded-[20px] bg-[var(--app-accent)] hover:bg-[var(--app-accent-hover)] text-white shadow-[0_8px_24px_var(--app-accent-shadow)] flex items-center justify-center gap-1.5 text-[14px] font-bold cursor-pointer"
                      >
                        <Send className="w-4 h-4 shrink-0" />
                        <span className="truncate">เปิดแชท</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setPreviewProfile(null)}
                        className="w-full h-[46px] px-3 rounded-[20px] bg-white/85 hover:bg-white text-[#475569] flex items-center justify-center text-[14px] font-semibold cursor-pointer"
                      >
                        ปิด
                      </button>
                    )}
                  </div>
                  <ActivityOverviewCard
                    account={previewProfile}
                    isOwner={previewProfile.id === account.id}
                  />
                  <UserPostsSection
                    targetAccount={previewProfile}
                    viewerAccount={account}
                  />
                </div>
              </div>
            </div>
          </ViewportPortal>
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

        {/* Chat Theme Settings Sheet (•••) */}
        {showThemeSheet && (
          <ViewportPortal lockScroll>
            <div
              className="fixed inset-0 z-[88] bg-slate-900/42 backdrop-blur-[3px] flex items-end sm:items-center justify-center sm:p-6"
              role="dialog"
              aria-modal="true"
              aria-label="ตั้งค่าธีมแชต"
              onClick={() => setShowThemeSheet(false)}
            >
              <div
                className="animate-benchama-modal w-full max-w-[400px] rounded-t-[28px] sm:rounded-[28px] bg-white shadow-[0_24px_60px_rgba(15,23,42,0.22)] p-5 sm:p-6"
                style={{ paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 1.25rem)' }}
                onClick={(e) => e.stopPropagation()}
              >
                <div className="sm:hidden -mt-2 mb-3 flex justify-center">
                  <span className="w-10 h-1.5 rounded-full bg-slate-200" />
                </div>

                <div className="flex items-center justify-between gap-2 mb-4">
                  <h3 className="text-[19px] font-bold text-[#222831]">
                    ธีมแชต
                  </h3>
                  <button
                    type="button"
                    onClick={() => setShowThemeSheet(false)}
                    aria-label="ปิดหน้าต่าง"
                    className="w-9 h-9 rounded-full hover:bg-slate-100 text-[#5f7690] flex items-center justify-center cursor-pointer"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                <div className="grid grid-cols-4 gap-2.5 mb-4">
                  {DM_THEME_PRESETS.map((preset) => {
                    const active = chatTheme.presetId === preset.id;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() =>
                          applyChatTheme({
                            presetId: preset.id,
                            accentColor: null,
                            bgImageDataUrl: null,
                          })
                        }
                        className={`flex flex-col items-center gap-1.5 py-2 px-1 rounded-2xl transition-all active:scale-95 cursor-pointer ${
                          active ? 'bg-[#f1f5f9]' : 'hover:bg-slate-50'
                        }`}
                      >
                        <span
                          className={`w-11 h-11 rounded-full shadow-sm ${
                            active ? 'ring-2 ring-[#222831] ring-offset-2' : ''
                          }`}
                          style={{ backgroundImage: preset.swatchCss }}
                        />
                        <span className="text-[11.5px] font-semibold text-[#334155] whitespace-nowrap">
                          {preset.label}
                        </span>
                      </button>
                    );
                  })}

                  <button
                    type="button"
                    onClick={() => themeBgInputRef.current?.click()}
                    className={`flex flex-col items-center gap-1.5 py-2 px-1 rounded-2xl transition-all active:scale-95 cursor-pointer ${
                      chatTheme.presetId === 'custom' ? 'bg-[#f1f5f9]' : 'hover:bg-slate-50'
                    }`}
                  >
                    <span
                      className={`w-11 h-11 rounded-full bg-[#eef5ff] border border-dashed border-[#93c5fd] text-[var(--app-accent)] flex items-center justify-center overflow-hidden ${
                        chatTheme.presetId === 'custom'
                          ? 'ring-2 ring-[#222831] ring-offset-2 border-solid'
                          : ''
                      }`}
                    >
                      {chatTheme.bgImageDataUrl ? (
                        <img
                          src={chatTheme.bgImageDataUrl}
                          alt="ภาพพื้นหลังแชต"
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <ImageIcon className="w-5 h-5" />
                      )}
                    </span>
                    <span className="text-[11.5px] font-semibold text-[#334155] whitespace-nowrap">
                      อัปโหลด
                    </span>
                  </button>
                </div>

                {(chatTheme.presetId !== 'default' || chatTheme.bgImageDataUrl) && (
                  <button
                    type="button"
                    onClick={() =>
                      applyChatTheme({
                        presetId: 'default',
                        accentColor: null,
                        bgImageDataUrl: null,
                      })
                    }
                    className="w-full h-[42px] rounded-full border border-[#d6dfe9] bg-white hover:bg-slate-50 text-[#475569] text-[14px] font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <RotateCcw className="w-4 h-4" />
                    <span>รีเซ็ตธีมเริ่มต้น</span>
                  </button>
                )}
              </div>
            </div>
          </ViewportPortal>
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
  onPreviewImage,
  onOpenProfile,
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
  onPreviewImage: (url: string) => void;
  onOpenProfile: (target: BenchamaAccount) => void;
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
                onOpenProfile={(target) => {
                  if (longPressedRef.current) {
                    longPressedRef.current = false;
                    return;
                  }
                  onOpenProfile(target);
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
                    <div className="space-y-1 min-w-[200px]">
                      <audio
                        controls
                        preload="metadata"
                        src={msg.voiceAttachment.dataUrl}
                        className="w-full h-9 max-w-[240px]"
                      />
                      <p className="text-[11px] opacity-80 tabular-nums px-1">
                        {formatDuration(msg.voiceAttachment.durationSec)}
                      </p>
                    </div>
                  )}

                  {msg.text && (
                    <p
                      className={
                        bigEmoji
                          ? 'leading-none'
                          : 'text-[14.5px] leading-relaxed whitespace-pre-wrap break-words'
                      }
                    >
                      {msg.text}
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
        <div
          className={`mt-1 px-1.5 flex items-center gap-1.5 text-[11px] tabular-nums clear-both ${
            isDarkTheme ? 'text-white/75' : 'text-[#7c8c9e]'
          }`}
        >
          <span>{formatShortTime(msg.createdAtMs)}</span>
          {isMine && msg.sendStatus === 'sending' && (
            <span className="opacity-85">กำลังส่ง...</span>
          )}
          {isMine &&
            isLastMineSent &&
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
      )}
    </div>
  );
}
