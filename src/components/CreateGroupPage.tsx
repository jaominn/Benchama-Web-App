import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
  type KeyboardEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import {
  AlertCircle,
  Camera,
  Check,
  ChevronLeft,
  ChevronRight,
  Download,
  FileText,
  Mic,
  MoreHorizontal,
  Palette,
  Paperclip,
  PencilLine,
  Send,
  Smile,
  SmilePlus,
  Trash2,
  User,
  UserPlus,
  Users,
  X,
} from './AppIcons';
import {
  formatClassLabel,
  listAllAccounts,
  resizeImageFileToDataUrl,
  subscribeAccountsUpdated,
  type BenchamaAccount,
} from '../lib/benchamaAuth';
import {
  DM_MAX_VOICE_BASE64_LEN,
  DM_MAX_VOICE_SECONDS,
  DM_THEME_PRESETS,
  extractDominantAccentColor,
  formatDmFileSize,
  readDmFileAsDataUrl,
  saveDmImageToPhotos,
  type DmFileAttachment,
  type DmThreadTheme,
} from '../lib/benchamaDm';
import {
  GROUPS_UPDATED_EVENT,
  addDmGroupMembers,
  createDmGroup,
  deleteDmGroup,
  deleteDmGroupMessage,
  getDmGroupById,
  getDmGroupMemberDisplayName,
  getDmGroupMemberNickname,
  getDmGroupTheme,
  sendDmGroupMessage,
  toggleDmGroupMessageReaction,
  updateDmGroupInfo,
  updateDmGroupNicknames,
  updateDmGroupTheme,
  type DmGroupChat,
  type DmGroupMessage,
} from '../lib/benchamaGroups';
import { useAppLanguage } from '../lib/benchamaI18n';
import {
  getUserReactionPrefs,
  recordRecentEmoji,
  subscribeReactionPrefs,
  type UserReactionPrefs,
} from '../lib/benchamaReactions';
import { isBlockedByMe, isBlockedByTarget } from '../lib/benchamaSocial';
import { useAnimatedClose } from '../lib/useAnimatedClose';
import { DmEmojiModal } from './DmEmojiModal';
import { DmThemePickerOverlay } from './DmEditChatPage';
import { DmThemeBackdrop } from './DmThemeBackdrop';
import { SearchUicon } from './Uicons';
import { VerifiedBadge } from './VerifiedBadge';
import { ViewportPortal } from './ViewportPortal';

interface CreateGroupPageProps {
  account: BenchamaAccount;
  onBack: () => void;
  onCreated: (group: DmGroupChat) => void;
}

function formatShortTime(ms: number): string {
  const d = new Date(ms);
  const now = new Date();
  const sameDay =
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate();
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  if (sameDay) return `${hh}:${mm}`;
  const months = [
    'ม.ค.',
    'ก.พ.',
    'มี.ค.',
    'เม.ย.',
    'พ.ค.',
    'มิ.ย.',
    'ก.ค.',
    'ส.ค.',
    'ก.ย.',
    'ต.ค.',
    'พ.ย.',
    'ธ.ค.',
  ];
  return `${d.getDate()} ${months[d.getMonth()]} ${hh}:${mm}`;
}

function formatDuration(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

function pickSupportedAudioMime(): string {
  if (typeof MediaRecorder === 'undefined') return '';
  for (const mime of ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg']) {
    try {
      if (MediaRecorder.isTypeSupported(mime)) return mime;
    } catch {
      // Ignore
    }
  }
  return '';
}

export function CreateGroupPage({
  account,
  onBack,
  onCreated,
}: CreateGroupPageProps) {
  const { t } = useAppLanguage();
  const { isClosing, triggerClose } = useAnimatedClose(onBack);
  const [groupName, setGroupName] = useState('');
  const [avatarDataUrl, setAvatarDataUrl] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [accountsVersion, setAccountsVersion] = useState(0);
  const avatarInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    return subscribeAccountsUpdated(() => setAccountsVersion((v) => v + 1));
  }, []);

  const candidates = useMemo(() => {
    const q = query.trim().toLowerCase();
    return listAllAccounts()
      .filter((acc) => {
        if (acc.id === account.id) return false;
        if (isBlockedByMe(account.id, acc.id) || isBlockedByTarget(account.id, acc.id)) {
          return false;
        }
        if (!q) return true;
        const name = (acc.profile.displayName || '').toLowerCase();
        const handle = (acc.handle || '').toLowerCase();
        const room = formatClassLabel(acc.profile).toLowerCase();
        return name.includes(q) || handle.includes(q) || room.includes(q);
      })
      .sort((a, b) =>
        (a.profile.displayName || a.handle).localeCompare(
          b.profile.displayName || b.handle,
          'th'
        )
      );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [account.id, query, accountsVersion]);

  const accountsMap = useMemo(() => {
    const m = new Map<string, BenchamaAccount>();
    for (const acc of listAllAccounts()) {
      m.set(acc.id, acc);
    }
    return m;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [accountsVersion]);

  const toggleMember = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
    if (error) setError(null);
  };

  const handleAvatarPick = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const url = await resizeImageFileToDataUrl(file, 720, 0.85);
      setAvatarDataUrl(url);
    } catch {
      setError('ไม่สามารถอัปโหลดรูปกลุ่มได้');
    }
  };

  const handleCreate = () => {
    const trimmed = groupName.trim();
    if (!trimmed) {
      setError(t('กรุณาตั้งชื่อกลุ่ม', 'Please enter a group name'));
      return;
    }
    if (selectedIds.length === 0) {
      setError(t('กรุณาเลือกสมาชิกอย่างน้อย 1 คน', 'Please select at least 1 member'));
      return;
    }
    const created = createDmGroup({
      name: trimmed,
      memberIds: selectedIds,
      createdByAccountId: account.id,
      creatorName: account.profile.displayName || account.handle,
      avatarDataUrl,
    });
    onCreated(created);
  };

  return (
    <ViewportPortal lockScroll>
      <div
        className={`fixed inset-0 z-[74] flex flex-col overflow-hidden benchama-backdrop ${
          isClosing ? 'animate-benchama-slide-right-exit' : 'animate-benchama-slide-right'
        }`}
      >
        {/* Header */}
        <header
          className="relative z-10 shrink-0 px-5 sm:px-6 pb-3"
          style={{ paddingTop: 'calc(env(safe-area-inset-top, 0px) + 1.2rem)' }}
        >
          <div className="w-full max-w-[440px] md:max-w-[760px] mx-auto space-y-3">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <button
                  type="button"
                  onClick={triggerClose}
                  aria-label={t('ย้อนกลับ', 'Back')}
                  className="w-[46px] h-[46px] rounded-full bg-white text-[#1e293b] shadow-[0_2px_6px_rgba(15,23,42,0.04),0_8px_22px_-3px_rgba(15,23,42,0.09)] ring-1 ring-white/80 hover:bg-[#f8fbff] active:scale-[0.92] flex items-center justify-center shrink-0 transition cursor-pointer"
                >
                  <ChevronLeft className="w-5 h-5" strokeWidth={2.4} />
                </button>
                <div className="min-w-0">
                  <h1 className="text-[24px] font-bold tracking-[-0.02em] text-[#222831] leading-tight truncate">
                    {t('สร้างกลุ่ม', 'Create Group')}
                  </h1>
                  <p className="text-[12.5px] text-[#5c6d80] truncate">
                    {t(`เลือกสมาชิกแล้ว ${selectedIds.length} คน`, `${selectedIds.length} selected`)}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={handleCreate}
                className="benchama-primary-btn h-[44px] px-5 text-[14px] font-semibold shrink-0 cursor-pointer"
              >
                {t('สร้าง', 'Create')}
              </button>
            </div>

            {/* Group avatar & name */}
            <div className="benchama-card p-3.5 space-y-2.5">
              <div className="flex items-center gap-3">
                <input
                  ref={avatarInputRef}
                  type="file"
                  accept="image/*,.heic,.heif,.jpg,.jpeg,.png,.webp"
                  onChange={(e) => void handleAvatarPick(e)}
                  className="sr-only"
                  tabIndex={-1}
                />
                <button
                  type="button"
                  onClick={() => avatarInputRef.current?.click()}
                  aria-label="เลือกรูปกลุ่ม"
                  className="relative w-12 h-12 rounded-full bg-[var(--app-accent-tint)] text-[var(--app-accent)] flex items-center justify-center overflow-hidden shrink-0 ring-1 ring-black/5 cursor-pointer hover:opacity-90 active:scale-95 transition"
                >
                  {avatarDataUrl ? (
                    <img
                      src={avatarDataUrl}
                      alt=""
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <Camera className="w-5 h-5" />
                  )}
                </button>
                <input
                  type="text"
                  value={groupName}
                  onChange={(e) => {
                    setGroupName(e.target.value);
                    if (error) setError(null);
                  }}
                  maxLength={50}
                  autoComplete="off"
                  placeholder={t('ระบุชื่อกลุ่ม', 'Enter group name')}
                  className="flex-1 min-w-0 h-[46px] px-4 rounded-full bg-[#f4f7fb] text-[14.5px] text-[#1e293b] placeholder:text-[#94a3b8] outline-none focus:ring-2 focus:ring-[var(--app-accent-ring)]"
                />
              </div>

              {selectedIds.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {selectedIds.map((id) => {
                    const member = accountsMap.get(id);
                    if (!member) return null;
                    return (
                      <button
                        key={id}
                        type="button"
                        onClick={() => toggleMember(id)}
                        className="h-8 pl-2.5 pr-2 rounded-full bg-[var(--app-accent-tint)] text-[var(--app-accent)] text-[12.5px] font-semibold inline-flex items-center gap-1 cursor-pointer hover:opacity-85"
                      >
                        <span className="truncate max-w-[120px]">
                          {member.profile.displayName || member.handle}
                        </span>
                        <X className="w-3.5 h-3.5 shrink-0" />
                      </button>
                    );
                  })}
                </div>
              )}
              {error && (
                <p className="text-[12.5px] text-[#e11d48] font-medium px-1">{error}</p>
              )}
            </div>

            {/* Search members */}
            <div className="relative">
              <SearchUicon
                className="w-[18px] h-[18px] text-[#7c8ea2] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none"
                strokeWidth={2.2}
              />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                autoComplete="off"
                placeholder={t('ค้นหาสมาชิกเพื่อเพิ่มเข้ากลุ่ม...', 'Search members to add...')}
                className="w-full h-[46px] pl-11 pr-10 rounded-full bg-white/95 text-[14.5px] text-[#1e293b] placeholder:text-[#94a3b8] shadow-[0_2px_6px_rgba(15,23,42,0.04),0_8px_22px_-3px_var(--app-card-shadow)] ring-1 ring-white outline-none focus:ring-2 focus:ring-[var(--app-accent-ring)]"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  aria-label={t('ล้างคำค้นหา', 'Clear search')}
                  className="w-7 h-7 rounded-full bg-[#eff2f6] text-[#64748b] absolute right-2.5 top-1/2 -translate-y-1/2 flex items-center justify-center cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>
        </header>

        {/* Member selection list */}
        <main
          className="flex-1 min-h-0 overflow-y-auto px-5 sm:px-6 pt-1"
          style={{ paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 2rem)' }}
        >
          <div className="w-full max-w-[440px] md:max-w-[760px] mx-auto">
            {candidates.length === 0 ? (
              <div className="benchama-card px-6 py-10 text-center">
                <p className="text-[14.5px] text-[#64748b]">
                  {t('ไม่พบบัญชีที่ค้นหา', 'No matching accounts')}
                </p>
              </div>
            ) : (
              <ul className="benchama-card overflow-hidden divide-y divide-slate-100">
                {candidates.map((person) => {
                  const checked = selectedIds.includes(person.id);
                  const classLabel = formatClassLabel(person.profile);
                  return (
                    <li key={person.id}>
                      <button
                        type="button"
                        onClick={() => toggleMember(person.id)}
                        className="w-full px-4 py-3 flex items-center gap-3 text-left hover:bg-[#f8fafc] active:bg-[#f1f5f9] transition-colors cursor-pointer"
                      >
                        <span className="w-11 h-11 rounded-full overflow-hidden bg-[#eef2f6] text-[#64748b] flex items-center justify-center shrink-0">
                          {person.profile.avatarDataUrl ? (
                            <img
                              src={person.profile.avatarDataUrl}
                              alt=""
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <User className="w-5 h-5" />
                          )}
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="text-[15px] font-bold text-[#1e293b] flex items-center gap-1 min-w-0">
                            <span className="truncate">
                              {person.profile.displayName || person.handle}
                            </span>
                            <VerifiedBadge handle={person.handle} className="w-4 h-4 shrink-0" />
                          </p>
                          <p className="text-[12.5px] text-[#64748b] truncate">
                            @{person.handle}
                            {classLabel ? ` · ${classLabel}` : ''}
                          </p>
                        </div>
                        <span
                          className={`w-6 h-6 rounded-full flex items-center justify-center shrink-0 border-2 transition-all ${
                            checked
                              ? 'bg-[var(--app-accent)] border-[var(--app-accent)] text-white'
                              : 'border-[#cbd5e1] bg-white'
                          }`}
                        >
                          {checked && <Check className="w-3.5 h-3.5" strokeWidth={3} />}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </main>
      </div>
    </ViewportPortal>
  );
}

interface GroupChatOverlayProps {
  account: BenchamaAccount;
  group: DmGroupChat;
  accountsById: Map<string, BenchamaAccount>;
  onBack: () => void;
}

export function GroupChatOverlay({
  account,
  group,
  accountsById,
  onBack,
}: GroupChatOverlayProps) {
  const { t } = useAppLanguage();
  const { isClosing, triggerClose } = useAnimatedClose(onBack);
  const [currentGroup, setCurrentGroup] = useState<DmGroupChat>(group);
  const [slideDone, setSlideDone] = useState(false);

  const [text, setText] = useState('');
  const [pendingImage, setPendingImage] = useState<string | null>(null);
  const [pendingFile, setPendingFile] = useState<DmFileAttachment | null>(null);
  const [showEmojiInsertModal, setShowEmojiInsertModal] = useState(false);
  const [showEditSheet, setShowEditSheet] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [lightboxImage, setLightboxImage] = useState<string | null>(null);
  const [savingPhoto, setSavingPhoto] = useState(false);

  // Reactions
  const [prefs, setPrefs] = useState<UserReactionPrefs>(() =>
    getUserReactionPrefs(account.id)
  );
  const [reactTargetMsg, setReactTargetMsg] = useState<DmGroupMessage | null>(null);
  const [fullReactTargetMsg, setFullReactTargetMsg] = useState<DmGroupMessage | null>(
    null
  );

  // Voice recording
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
  const wallpaperInputRef = useRef<HTMLInputElement | null>(null);
  const endRef = useRef<HTMLDivElement | null>(null);
  const [viewportBox, setViewportBox] = useState<{
    top: number;
    height: number;
    keyboardOpen: boolean;
  } | null>(null);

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
    const id = window.setTimeout(() => setSlideDone(true), 320);
    return () => window.clearTimeout(id);
  }, []);

  useEffect(() => {
    setCurrentGroup(group);
  }, [group]);

  useEffect(() => {
    const sync = () => {
      const latest = getDmGroupById(group.id);
      if (latest) setCurrentGroup(latest);
    };
    window.addEventListener(GROUPS_UPDATED_EVENT, sync);
    return () => window.removeEventListener(GROUPS_UPDATED_EVENT, sync);
  }, [group.id]);

  useEffect(() => {
    setPrefs(getUserReactionPrefs(account.id));
    return subscribeReactionPrefs(account.id, setPrefs);
  }, [account.id]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'auto', block: 'end' });
  }, [group.id]);

  useEffect(() => {
    if (currentGroup.messages.length === 0) return;
    endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [currentGroup.messages.length]);

  useEffect(() => {
    if (!errorMsg) return;
    const timer = window.setTimeout(() => setErrorMsg(null), 3500);
    return () => window.clearTimeout(timer);
  }, [errorMsg]);

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(null), 2400);
    return () => window.clearTimeout(timer);
  }, [notice]);

  const stopStreamAndTimer = () => {
    if (recordTimerRef.current !== null) {
      window.clearInterval(recordTimerRef.current);
      recordTimerRef.current = null;
    }
    mediaStreamRef.current?.getTracks().forEach((tr) => tr.stop());
    mediaStreamRef.current = null;
  };

  useEffect(() => () => stopStreamAndTimer(), []);

  const chatTheme = getDmGroupTheme(currentGroup);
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

  const actorDisplayName = getDmGroupMemberDisplayName(currentGroup, account);

  const applyTheme = (nextTheme: DmThreadTheme) => {
    const label =
      nextTheme.presetId === 'custom'
        ? 'ภาพพื้นหลังกำหนดเอง'
        : DM_THEME_PRESETS.find((p) => p.id === nextTheme.presetId)?.label ?? 'เริ่มต้น';
    const updated = updateDmGroupTheme({
      groupId: currentGroup.id,
      actorAccountId: account.id,
      actorName: actorDisplayName,
      theme: nextTheme,
      themeLabel: label,
    });
    if (updated) setCurrentGroup(updated);
  };

  const handleWallpaperPick = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const dataUrl = await resizeImageFileToDataUrl(file, 1080, 0.8);
      const accentColor = await extractDominantAccentColor(dataUrl);
      applyTheme({
        presetId: 'custom',
        accentColor,
        bgImageDataUrl: dataUrl,
      });
      setNotice('เปลี่ยนธีมสีจากภาพพื้นหลังแล้ว');
    } catch {
      setErrorMsg('ไม่สามารถโหลดรูปพื้นหลังได้');
    }
  };

  const handleImagePick = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const url = await resizeImageFileToDataUrl(file, 1024, 0.84);
      setPendingImage(url);
    } catch {
      setErrorMsg('ไม่สามารถโหลดรูปภาพได้');
    }
  };

  const handleFilePick = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const attachment = await readDmFileAsDataUrl(file);
      setPendingFile(attachment);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'ไม่สามารถแนบไฟล์ได้');
    }
  };

  const handleSend = () => {
    if (!text.trim() && !pendingImage && !pendingFile) return;
    const updated = sendDmGroupMessage({
      groupId: currentGroup.id,
      senderAccountId: account.id,
      text,
      imageDataUrl: pendingImage,
      fileAttachment: pendingFile,
    });
    if (updated) {
      setCurrentGroup(updated);
      setText('');
      setPendingImage(null);
      setPendingFile(null);
    }
  };

  const handleComposerKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const startVoiceRecording = async () => {
    if (isRecording) return;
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
        if (ev.data && ev.data.size > 0) recordChunksRef.current.push(ev.data);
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
          const updated = sendDmGroupMessage({
            groupId: currentGroup.id,
            senderAccountId: account.id,
            text: '',
            voiceAttachment: {
              mimeType: recMime.split(';')[0] || 'audio/webm',
              durationSec: duration,
              dataUrl,
            },
          });
          if (updated) setCurrentGroup(updated);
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

  const handleApplyReaction = (msg: DmGroupMessage, emoji: string) => {
    const clean = emoji.trim();
    if (!clean) return;
    recordRecentEmoji(account.id, clean);
    const updated = toggleDmGroupMessageReaction(
      currentGroup.id,
      msg.id,
      account.id,
      clean
    );
    if (updated) setCurrentGroup(updated);
    setReactTargetMsg(null);
  };

  const handleSaveLightboxImage = async () => {
    if (!lightboxImage || savingPhoto) return;
    setSavingPhoto(true);
    try {
      const mode = await saveDmImageToPhotos(lightboxImage);
      setNotice(mode === 'shared' ? 'พร้อมบันทึกลงรูปภาพแล้ว' : 'บันทึกภาพแล้ว');
    } catch {
      setErrorMsg('ไม่สามารถบันทึกภาพได้ กรุณาลองใหม่');
    } finally {
      setSavingPhoto(false);
    }
  };

  const canSend = Boolean(text.trim() || pendingImage || pendingFile);
  const recentFiltered = prefs.recentEmojis
    .filter((e) => !prefs.quickEmojis.includes(e))
    .slice(0, 2);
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
        }fixed inset-x-0 top-0 bottom-0 z-[72] flex flex-col overflow-hidden ${
          activePreset?.bgCss || chatTheme.presetId === 'custom'
            ? ''
            : 'benchama-backdrop'
        }`}
        style={themeBgStyle}
      >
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
          ref={wallpaperInputRef}
          type="file"
          accept="image/*,.heic,.heif,.jpg,.jpeg,.png,.webp"
          onChange={(e) => void handleWallpaperPick(e)}
          className="sr-only"
          tabIndex={-1}
        />

        {/* Floating Pill Header matching DM Chat */}
        <header
          className="relative z-20 shrink-0 pointer-events-none px-4 sm:px-5 pb-2"
          style={{ paddingTop: 'calc(env(safe-area-inset-top, 0px) + 1.15rem)' }}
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
              onClick={() => setShowEditSheet(true)}
              className={`pointer-events-auto flex-1 min-w-0 h-[48px] flex items-center gap-2.5 text-left pl-1.5 pr-4 rounded-full transition-all active:scale-[0.985] cursor-pointer shadow-[0_6px_18px_rgba(15,23,42,0.1)] ${
                isDarkTheme
                  ? 'bg-slate-900/60 hover:bg-slate-900/75 text-white'
                  : 'bg-white/92 hover:bg-white text-[#222831]'
              }`}
            >
              <span className="w-9 h-9 rounded-full bg-[#eef5ff] border border-[#c8dfff] text-[var(--app-accent)] flex items-center justify-center overflow-hidden shrink-0">
                {currentGroup.avatarDataUrl ? (
                  <img
                    src={currentGroup.avatarDataUrl}
                    alt={currentGroup.name}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <Users className="w-4.5 h-4.5" />
                )}
              </span>

              <div className="min-w-0 flex-1">
                <p
                  className={`text-[14.5px] font-bold leading-tight truncate ${
                    isDarkTheme ? 'text-white' : 'text-[#222831]'
                  }`}
                >
                  {currentGroup.name}
                </p>
                <p
                  className={`text-[11.5px] leading-tight truncate tabular-nums ${
                    isDarkTheme ? 'text-white/75' : 'text-[#64748b]'
                  }`}
                >
                  {t(
                    `สมาชิก ${currentGroup.memberIds.length} คน`,
                    `${currentGroup.memberIds.length} members`
                  )}
                </p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => setShowEditSheet(true)}
              aria-label={t('แก้ไขกลุ่ม', 'Group settings')}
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
        <div className="relative z-10 flex-1 min-h-0 overflow-y-auto overscroll-contain px-4 sm:px-5 pt-6 pb-12 benchama-edge-fade-y">
          <div className="w-full max-w-[720px] mx-auto space-y-3">
            {currentGroup.messages.length === 0 ? (
              <div className="py-16 text-center">
                <p
                  className={`text-[14px] ${
                    isDarkTheme ? 'text-white/80' : 'text-[#64748b]'
                  }`}
                >
                  {t('เริ่มส่งข้อความในกลุ่มนี้', 'Say hi to the group')}
                </p>
              </div>
            ) : (
              currentGroup.messages.map((msg, idx) => {
                const prev = idx > 0 ? currentGroup.messages[idx - 1] : null;
                const showTime =
                  !prev || msg.createdAtMs - prev.createdAtMs > 3 * 60 * 1000;
                const sender = accountsById.get(msg.senderAccountId);
                const isMine = msg.senderAccountId === account.id;
                const senderDisplayName = getDmGroupMemberDisplayName(
                  currentGroup,
                  sender
                );
                return (
                  <div key={msg.id} className="space-y-1.5">
                    {showTime && (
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
                      <GroupMessageBubble
                        msg={msg}
                        isMine={isMine}
                        sender={sender}
                        senderDisplayName={senderDisplayName}
                        bubbleAccent={activeAccent}
                        isDarkTheme={isDarkTheme}
                        onPreviewImage={setLightboxImage}
                        onLongPressReact={(target) => setReactTargetMsg(target)}
                      />
                    )}
                  </div>
                );
              })
            )}
            <div ref={endRef} />
          </div>
        </div>

        {/* Floating Frosted-Glass Capsule Composer matching DM Chat */}
        <div
          className="relative z-30 shrink-0 pointer-events-none px-3.5 sm:px-5 pt-1"
          style={{
            paddingBottom: isKeyboardOpen
              ? '8px'
              : 'calc(env(safe-area-inset-bottom, 0px) + 0.85rem)',
          }}
        >
          <div className="w-full max-w-[720px] mx-auto relative pointer-events-auto">
            {notice && (
              <div className="absolute bottom-full inset-x-0 mb-2 flex justify-center pointer-events-none">
                <div className="rounded-full bg-[#166534] text-white px-4 py-1.5 text-[13px] font-semibold shadow-lg">
                  {notice}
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
                    aria-label="ปิด"
                    className="p-0.5 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            )}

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

            {isRecording ? (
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
                  <span className="w-2.5 h-2.5 rounded-full bg-[#ef4444] shrink-0" />
                  <span className="text-[14px] font-semibold text-[#b42318] tabular-nums">
                    {formatDuration(recordSeconds)} / {formatDuration(DM_MAX_VOICE_SECONDS)}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => stopVoiceRecording(false)}
                  aria-label="ส่งคลิปเสียง"
                  className="w-9 h-9 rounded-full text-white flex items-center justify-center shrink-0 active:scale-[0.94] transition-all cursor-pointer"
                  style={{ backgroundColor: activeAccent }}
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
                  enterKeyHint="send"
                  autoComplete="off"
                  placeholder={t('ส่งข้อความถึงกลุ่ม...', 'Message group...')}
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
                    onClick={handleSend}
                    aria-label="ส่งข้อความ"
                    className="w-9 h-9 rounded-full text-white flex items-center justify-center shrink-0 active:scale-[0.92] transition-all cursor-pointer shadow-sm"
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
                      onClick={() => setShowEmojiInsertModal(true)}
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
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      aria-label="แนบไฟล์"
                      className={`w-9 h-9 rounded-full flex items-center justify-center active:scale-[0.92] transition-all cursor-pointer ${
                        isDarkTheme
                          ? 'text-white/90 hover:bg-white/15'
                          : 'text-[#1e293b] hover:bg-black/6'
                      }`}
                    >
                      <Paperclip className="w-[18px] h-[18px]" strokeWidth={2} />
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Emoji insert modal */}
        {showEmojiInsertModal && (
          <DmEmojiModal
            currentAccountId={account.id}
            mode="insert"
            onSelect={(emoji) => {
              setText((prev) => prev + emoji);
              recordRecentEmoji(account.id, emoji);
              setShowEmojiInsertModal(false);
            }}
            onClose={() => setShowEmojiInsertModal(false)}
          />
        )}

        {/* Long-press reaction / delete sheet */}
        {reactTargetMsg && (
          <ViewportPortal lockScroll>
            <div
              className="fixed inset-0 z-[85] bg-slate-900/35 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-4"
              onClick={() => setReactTargetMsg(null)}
            >
              <div
                onClick={(e) => e.stopPropagation()}
                className="animate-benchama-modal w-full max-w-[340px] rounded-[28px] bg-white shadow-[0_24px_60px_rgba(15,23,42,0.28)] p-4 space-y-3"
              >
                <div className="flex items-center justify-between gap-1">
                  {[...prefs.quickEmojis.slice(0, 5), ...recentFiltered].map((emoji) => (
                    <button
                      key={emoji}
                      type="button"
                      onClick={() => handleApplyReaction(reactTargetMsg, emoji)}
                      className="w-10 h-10 rounded-full hover:bg-slate-100 text-[22px] flex items-center justify-center active:scale-90 transition cursor-pointer"
                    >
                      {emoji}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => {
                      setFullReactTargetMsg(reactTargetMsg);
                      setReactTargetMsg(null);
                    }}
                    aria-label="เลือกอิโมจิเพิ่มเติม"
                    className="w-10 h-10 rounded-full bg-slate-100 hover:bg-slate-200 text-[#475569] flex items-center justify-center cursor-pointer"
                  >
                    <SmilePlus className="w-5 h-5" />
                  </button>
                </div>

                {reactTargetMsg.senderAccountId === account.id && (
                  <button
                    type="button"
                    onClick={() => {
                      const updated = deleteDmGroupMessage(
                        currentGroup.id,
                        reactTargetMsg.id
                      );
                      if (updated) setCurrentGroup(updated);
                      setReactTargetMsg(null);
                    }}
                    className="w-full h-[42px] rounded-full bg-[#fff1f2] hover:bg-[#ffe4e6] text-[#b42318] text-[14px] font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                    <span>ลบข้อความนี้</span>
                  </button>
                )}
              </div>
            </div>
          </ViewportPortal>
        )}

        {fullReactTargetMsg && (
          <DmEmojiModal
            currentAccountId={account.id}
            mode="react"
            activeEmoji={
              fullReactTargetMsg.reactions?.find((r) => r.accountId === account.id)
                ?.emoji ?? null
            }
            onSelect={(emoji) => handleApplyReaction(fullReactTargetMsg, emoji)}
            onClose={() => setFullReactTargetMsg(null)}
          />
        )}

        {/* Group Edit Chat Overlay */}
        {showEditSheet && (
          <GroupEditChatOverlay
            account={account}
            group={currentGroup}
            accountsById={accountsById}
            chatTheme={chatTheme}
            isDarkTheme={isDarkTheme}
            themeBgStyle={themeBgStyle}
            animationKey={activePreset?.animationKey}
            onApplyTheme={applyTheme}
            onPickWallpaper={() => wallpaperInputRef.current?.click()}
            onGroupUpdated={(next) => setCurrentGroup(next)}
            onDeleted={() => {
              setShowEditSheet(false);
              triggerClose();
            }}
            onNotice={(msg) => setNotice(msg)}
            onBack={() => setShowEditSheet(false)}
          />
        )}

        {/* Lightbox */}
        {lightboxImage && (
          <div
            className="fixed inset-0 z-[95] bg-slate-950/92 flex flex-col items-center justify-center p-4"
            onClick={() => setLightboxImage(null)}
            role="dialog"
            aria-modal="true"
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
                className="h-10 px-4 rounded-full bg-white/18 hover:bg-white/28 backdrop-blur-md text-white text-[14px] font-semibold inline-flex items-center gap-2 cursor-pointer"
              >
                <Download className="w-4 h-4" />
                <span>{savingPhoto ? 'กำลังบันทึก...' : 'บันทึกภาพ'}</span>
              </button>
              <button
                type="button"
                onClick={() => setLightboxImage(null)}
                aria-label="ปิด"
                className="w-10 h-10 rounded-full bg-white/18 hover:bg-white/28 text-white flex items-center justify-center cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <img
              src={lightboxImage}
              alt="รูปภาพ"
              className="max-w-full max-h-[82vh] rounded-2xl object-contain"
              onClick={(e) => e.stopPropagation()}
            />
          </div>
        )}
      </div>
    </ViewportPortal>
  );
}

function GroupMessageBubble({
  msg,
  isMine,
  sender,
  senderDisplayName,
  bubbleAccent,
  isDarkTheme,
  onPreviewImage,
  onLongPressReact,
}: {
  msg: DmGroupMessage;
  isMine: boolean;
  sender?: BenchamaAccount;
  senderDisplayName: string;
  bubbleAccent: string;
  isDarkTheme: boolean;
  onPreviewImage: (url: string) => void;
  onLongPressReact: (msg: DmGroupMessage) => void;
}) {
  const timerRef = useRef<number | null>(null);
  const startRef = useRef<{ x: number; y: number } | null>(null);

  const clearTimer = () => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    startRef.current = null;
  };

  useEffect(() => clearTimer, []);

  const handlePointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    startRef.current = { x: e.clientX, y: e.clientY };
    timerRef.current = window.setTimeout(() => {
      timerRef.current = null;
      onLongPressReact(msg);
    }, 420);
  };

  const handlePointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!startRef.current) return;
    if (Math.hypot(e.clientX - startRef.current.x, e.clientY - startRef.current.y) > 10) {
      clearTimer();
    }
  };

  const groupedReactions = useMemo(() => {
    const map = new Map<string, number>();
    for (const r of msg.reactions ?? []) {
      map.set(r.emoji, (map.get(r.emoji) ?? 0) + 1);
    }
    return Array.from(map.entries()).map(([emoji, count]) => ({ emoji, count }));
  }, [msg.reactions]);

  return (
    <div className={`group flex items-end gap-2 ${isMine ? 'justify-end' : 'justify-start'}`}>
      {!isMine && (
        <span className="w-7 h-7 rounded-full bg-[#eef5ff] border border-white/80 overflow-hidden flex items-center justify-center shrink-0 mb-0.5">
          {sender?.profile.avatarDataUrl ? (
            <img
              src={sender.profile.avatarDataUrl}
              alt=""
              className="w-full h-full object-cover"
            />
          ) : (
            <User className="w-3.5 h-3.5 text-[#5a9fff]" />
          )}
        </span>
      )}

      <div className={`flex flex-col max-w-[78%] ${isMine ? 'items-end' : 'items-start'}`}>
        {!isMine && (
          <span
            className={`text-[11.5px] font-medium mb-0.5 px-2 flex items-center gap-1 ${
              isDarkTheme ? 'text-white/80' : 'text-[#52657a]'
            }`}
          >
            <span className="truncate">{senderDisplayName}</span>
            <VerifiedBadge handle={sender?.handle} className="w-3 h-3 shrink-0" />
          </span>
        )}

        <div
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={clearTimer}
          onPointerCancel={clearTimer}
          onPointerLeave={clearTimer}
          onContextMenu={(e) => {
            e.preventDefault();
            clearTimer();
            onLongPressReact(msg);
          }}
          className="relative space-y-1.5 select-none sm:select-text"
        >
          {msg.imageDataUrl && (
            <button
              type="button"
              onClick={() => onPreviewImage(msg.imageDataUrl!)}
              className="block rounded-[20px] overflow-hidden shadow-md cursor-pointer"
            >
              <img
                src={msg.imageDataUrl}
                alt="รูปภาพ"
                className="max-w-[260px] max-h-[300px] w-auto h-auto object-cover block"
              />
            </button>
          )}

          {(msg.text || msg.fileAttachment || msg.voiceAttachment) && (
            <div
              className={`rounded-[20px] px-4 py-2.5 text-[14.5px] leading-relaxed whitespace-pre-wrap break-words shadow-[0_3px_12px_rgba(15,23,42,0.08)] ${
                isMine
                  ? 'text-white rounded-br-[6px]'
                  : isDarkTheme
                    ? 'bg-slate-900/72 text-white backdrop-blur-md rounded-bl-[6px]'
                    : 'bg-white/95 text-[#1e293b] rounded-bl-[6px]'
              }`}
              style={isMine ? { backgroundColor: bubbleAccent } : undefined}
            >
              {msg.voiceAttachment && (
                <audio
                  controls
                  src={msg.voiceAttachment.dataUrl}
                  className="max-w-[220px] h-8"
                />
              )}
              {msg.fileAttachment && (
                <a
                  href={msg.fileAttachment.dataUrl}
                  download={msg.fileAttachment.name}
                  className={`flex items-center gap-2 rounded-xl px-2.5 py-2 mb-1 text-[13px] font-medium ${
                    isMine ? 'bg-white/18 text-white' : 'bg-slate-100 text-[#1e293b]'
                  }`}
                >
                  <FileText className="w-4 h-4 shrink-0" />
                  <span className="truncate max-w-[160px]">
                    {msg.fileAttachment.name}
                  </span>
                </a>
              )}
              {msg.text}
            </div>
          )}

          {groupedReactions.length > 0 && (
            <div
              className={`flex items-center gap-1 flex-wrap ${
                isMine ? 'justify-end' : 'justify-start'
              }`}
            >
              {groupedReactions.map((g) => (
                <span
                  key={g.emoji}
                  className="px-2 py-0.5 rounded-full bg-white shadow-sm ring-1 ring-black/5 text-[12px] inline-flex items-center gap-1 text-[#334155]"
                >
                  <span>{g.emoji}</span>
                  {g.count > 1 && <span className="font-semibold tabular-nums">{g.count}</span>}
                </span>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function GroupEditChatOverlay({
  account,
  group,
  accountsById,
  chatTheme,
  isDarkTheme,
  themeBgStyle,
  animationKey,
  onApplyTheme,
  onPickWallpaper,
  onGroupUpdated,
  onDeleted,
  onNotice,
  onBack,
}: {
  account: BenchamaAccount;
  group: DmGroupChat;
  accountsById: Map<string, BenchamaAccount>;
  chatTheme: DmThreadTheme;
  isDarkTheme: boolean;
  themeBgStyle: React.CSSProperties;
  animationKey?: string;
  onApplyTheme: (theme: DmThreadTheme) => void;
  onPickWallpaper: () => void;
  onGroupUpdated: (next: DmGroupChat) => void;
  onDeleted: () => void;
  onNotice: (msg: string) => void;
  onBack: () => void;
}) {
  const { isClosing, triggerClose } = useAnimatedClose(onBack);
  const [themeOpen, setThemeOpen] = useState(false);
  const [showNicknameModal, setShowNicknameModal] = useState(false);
  const [showRenameModal, setShowRenameModal] = useState(false);
  const [showAddMembers, setShowAddMembers] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [renameInput, setRenameInput] = useState(group.name);
  const [nickDrafts, setNickDrafts] = useState<Record<string, string>>({});
  const avatarInputRef = useRef<HTMLInputElement | null>(null);

  const actorName = getDmGroupMemberDisplayName(group, account);
  const activePreset =
    chatTheme.presetId !== 'custom'
      ? DM_THEME_PRESETS.find((p) => p.id === chatTheme.presetId) ?? DM_THEME_PRESETS[0]
      : null;

  const openNicknamesModal = () => {
    const initial: Record<string, string> = {};
    for (const mid of group.memberIds) {
      initial[mid] = getDmGroupMemberNickname(group, mid);
    }
    setNickDrafts(initial);
    setShowNicknameModal(true);
  };

  const handleSaveNicknames = (e: FormEvent) => {
    e.preventDefault();
    const updated = updateDmGroupNicknames({
      groupId: group.id,
      actorAccountId: account.id,
      actorName,
      nicknames: nickDrafts,
      accountsById,
    });
    if (updated) {
      onGroupUpdated(updated);
      onNotice('บันทึกชื่อเล่นในกลุ่มแล้ว');
    }
    setShowNicknameModal(false);
  };

  const handleSaveRename = (e: FormEvent) => {
    e.preventDefault();
    const updated = updateDmGroupInfo({
      groupId: group.id,
      actorAccountId: account.id,
      actorName,
      name: renameInput,
    });
    if (updated) {
      onGroupUpdated(updated);
      onNotice('เปลี่ยนชื่อกลุ่มแล้ว');
    }
    setShowRenameModal(false);
  };

  const handleAvatarChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const url = await resizeImageFileToDataUrl(file, 720, 0.85);
      const updated = updateDmGroupInfo({
        groupId: group.id,
        actorAccountId: account.id,
        actorName,
        avatarDataUrl: url,
      });
      if (updated) {
        onGroupUpdated(updated);
        onNotice('อัปเดตรูปกลุ่มแล้ว');
      }
    } catch {
      onNotice('ไม่สามารถอัปโหลดรูปกลุ่มได้');
    }
  };

  const addableCandidates = useMemo(
    () =>
      listAllAccounts().filter(
        (acc) =>
          !group.memberIds.includes(acc.id) &&
          !isBlockedByMe(account.id, acc.id) &&
          !isBlockedByTarget(account.id, acc.id)
      ),
    [group.memberIds, account.id]
  );

  return (
    <div
      className={`${
        isClosing ? 'animate-benchama-slide-right-exit' : 'animate-benchama-slide-right'
      } fixed inset-0 z-[76] flex flex-col overflow-hidden ${
        activePreset?.bgCss || chatTheme.presetId === 'custom'
          ? ''
          : 'benchama-backdrop'
      }`}
      style={themeBgStyle}
    >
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
            className="pointer-events-none fixed inset-0 bg-slate-950/35"
          />
        </>
      ) : (
        <DmThemeBackdrop animationKey={activePreset?.animationKey} />
      )}

      <header
        className="relative z-20 shrink-0 pointer-events-none px-5 sm:px-6 pb-2"
        style={{ paddingTop: 'calc(env(safe-area-inset-top, 0px) + 1.2rem)' }}
      >
        <div className="relative w-full max-w-[540px] mx-auto min-h-[56px] flex items-center justify-between">
          <button
            type="button"
            onClick={triggerClose}
            aria-label="กลับไปแชตกลุ่ม"
            className={`pointer-events-auto w-[48px] h-[48px] rounded-full flex items-center justify-center shrink-0 active:scale-[0.94] transition-all cursor-pointer shadow-[0_6px_18px_rgba(15,23,42,0.12)] ${
              isDarkTheme
                ? 'bg-slate-900/60 hover:bg-slate-900/80 text-white'
                : 'bg-white/95 hover:bg-white text-[#2b3036]'
            }`}
          >
            <ChevronLeft className="w-6 h-6" strokeWidth={2.3} />
          </button>
          <h2
            className={`pointer-events-none absolute left-1/2 -translate-x-1/2 max-w-[calc(100%-128px)] text-[18px] sm:text-[20px] font-bold tracking-[-0.01em] truncate text-center ${
              isDarkTheme
                ? 'text-white drop-shadow-[0_1px_6px_rgba(0,0,0,0.45)]'
                : 'text-[#1e293b] drop-shadow-[0_1px_4px_rgba(255,255,255,0.8)]'
            }`}
          >
            แก้ไขแชตกลุ่ม
          </h2>
          <div className="w-[48px] shrink-0" aria-hidden="true" />
        </div>
      </header>

      <div
        className="relative z-10 flex-1 min-h-0 overflow-y-auto px-5 sm:px-6 pt-3"
        style={{ paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 2rem)' }}
      >
        <div className="w-full max-w-[540px] mx-auto space-y-4">
          {/* Group summary card */}
          <div className="rounded-[28px] bg-white/95 backdrop-blur-md shadow-[0_16px_42px_rgba(15,23,42,0.12)] p-6 text-center">
            <input
              ref={avatarInputRef}
              type="file"
              accept="image/*,.heic,.heif,.jpg,.jpeg,.png,.webp"
              onChange={(e) => void handleAvatarChange(e)}
              className="sr-only"
              tabIndex={-1}
            />
            <button
              type="button"
              onClick={() => avatarInputRef.current?.click()}
              className="relative w-24 h-24 mx-auto mb-3.5 rounded-full bg-[#eef5ff] border-4 border-white shadow-[0_8px_22px_rgba(15,23,42,0.14)] flex items-center justify-center overflow-hidden cursor-pointer active:scale-95 transition"
              aria-label="เปลี่ยนรูปกลุ่ม"
            >
              {group.avatarDataUrl ? (
                <img
                  src={group.avatarDataUrl}
                  alt={group.name}
                  className="w-full h-full object-cover"
                />
              ) : (
                <Users className="w-10 h-10 text-[#5a9fff]" />
              )}
            </button>
            <h3 className="text-[22px] font-bold text-[#1e293b] leading-tight break-words">
              {group.name}
            </h3>
            <p className="mt-1 text-[13.5px] text-[#52657a] tabular-nums">
              สมาชิก {group.memberIds.length} คน
            </p>
            <div className="mt-4 flex justify-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setRenameInput(group.name);
                  setShowRenameModal(true);
                }}
                className="h-[42px] px-4 rounded-full bg-[#eef5ff] hover:bg-[#dcebff] text-[#1477ff] text-[13.5px] font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <PencilLine className="w-4 h-4" />
                <span>เปลี่ยนชื่อกลุ่ม</span>
              </button>
              <button
                type="button"
                onClick={() => setShowAddMembers(true)}
                className="h-[42px] px-4 rounded-full bg-[#f1f5f9] hover:bg-[#e2e8f0] text-[#1e293b] text-[13.5px] font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <UserPlus className="w-4 h-4" />
                <span>เพิ่มสมาชิก</span>
              </button>
            </div>
          </div>

          {/* Controls */}
          <div className="rounded-[28px] bg-white/95 backdrop-blur-md shadow-[0_14px_38px_rgba(15,23,42,0.1)] p-2.5 space-y-1">
            <button
              type="button"
              onClick={() => setThemeOpen(true)}
              className="w-full px-3.5 py-3.5 rounded-[18px] hover:bg-[#f4f7fb] flex items-center gap-3.5 text-left transition cursor-pointer"
            >
              <span
                className="w-10 h-10 rounded-full shrink-0 shadow-xs ring-1 ring-black/5 flex items-center justify-center text-white"
                style={{
                  backgroundImage:
                    chatTheme.presetId === 'custom' && chatTheme.bgImageDataUrl
                      ? `url(${chatTheme.bgImageDataUrl})`
                      : activePreset?.swatchCss ||
                        'linear-gradient(135deg, #bae6fd 0%, #3b82f6 100%)',
                  backgroundSize: 'cover',
                  backgroundPosition: 'center',
                }}
              >
                <Palette className="w-4.5 h-4.5 drop-shadow-[0_1px_2px_rgba(0,0,0,0.4)]" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-[15px] font-semibold text-[#1e293b]">
                  เปลี่ยนธีมแชต
                </p>
                <p className="text-[12.5px] text-[#64748b] truncate">
                  {chatTheme.presetId === 'custom'
                    ? 'ภาพพื้นหลังกำหนดเอง'
                    : `${activePreset?.label ?? 'ตามแอป'}`}
                </p>
              </div>
              <ChevronRight className="w-5 h-5 text-[#94a3b8] shrink-0" />
            </button>

            <button
              type="button"
              onClick={openNicknamesModal}
              className="w-full px-3.5 py-3.5 rounded-[18px] hover:bg-[#f4f7fb] flex items-center gap-3.5 text-left transition cursor-pointer"
            >
              <span className="w-10 h-10 rounded-full bg-[#f5f3ff] text-[#7c3aed] flex items-center justify-center shrink-0">
                <PencilLine className="w-4.5 h-4.5" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-[15px] font-semibold text-[#1e293b]">
                  เปลี่ยนชื่อในกลุ่ม
                </p>
                <p className="text-[12.5px] text-[#64748b] truncate">
                  เปลี่ยนชื่อของคุณและสมาชิกในกลุ่ม
                </p>
              </div>
              <ChevronRight className="w-5 h-5 text-[#94a3b8] shrink-0" />
            </button>

            <button
              type="button"
              onClick={() => setConfirmDelete(true)}
              className="w-full px-3.5 py-3.5 rounded-[18px] hover:bg-[#fff1f2] flex items-center gap-3.5 text-left transition cursor-pointer"
            >
              <span className="w-10 h-10 rounded-full bg-[#ffe4e6] text-[#be123c] flex items-center justify-center shrink-0">
                <Trash2 className="w-4.5 h-4.5" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-[15px] font-semibold text-[#be123c]">ลบกลุ่มแชต</p>
                <p className="text-[12.5px] text-[#64748b] truncate">
                  ลบประวัติแชตกลุ่มนี้
                </p>
              </div>
              <ChevronRight className="w-5 h-5 text-[#94a3b8] shrink-0" />
            </button>
          </div>

          {/* Members list */}
          <div className="rounded-[28px] bg-white/95 backdrop-blur-md shadow-[0_14px_38px_rgba(15,23,42,0.1)] overflow-hidden">
            <div className="px-5 pt-4 pb-2">
              <h4 className="text-[14px] font-bold text-[#1e293b]">
                สมาชิก ({group.memberIds.length})
              </h4>
            </div>
            <ul className="divide-y divide-slate-100">
              {group.memberIds.map((mid) => {
                const member = accountsById.get(mid);
                const label = getDmGroupMemberDisplayName(group, member);
                const nick = getDmGroupMemberNickname(group, mid);
                const real = member?.profile.displayName || member?.handle || 'สมาชิก';
                return (
                  <li key={mid} className="px-5 py-3 flex items-center gap-3">
                    <span className="w-10 h-10 rounded-full bg-[#eef5ff] overflow-hidden flex items-center justify-center shrink-0">
                      {member?.profile.avatarDataUrl ? (
                        <img
                          src={member.profile.avatarDataUrl}
                          alt=""
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <User className="w-4.5 h-4.5 text-[#5a9fff]" />
                      )}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-[14.5px] font-bold text-[#1e293b] flex items-center gap-1 min-w-0">
                        <span className="truncate">
                          {label}
                          {mid === account.id ? ' (คุณ)' : ''}
                        </span>
                        <VerifiedBadge handle={member?.handle} className="w-3.5 h-3.5" />
                      </p>
                      <p className="text-[12px] text-[#64748b] truncate">
                        {nick ? `ชื่อจริง: ${real}` : member ? `@${member.handle}` : ''}
                      </p>
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>
        </div>
      </div>

      {/* Rename Group Modal */}
      {showRenameModal && (
        <ViewportPortal lockScroll>
          <div
            className="fixed inset-0 z-[90] bg-slate-900/45 backdrop-blur-[3px] flex items-center justify-center p-4"
            onClick={() => setShowRenameModal(false)}
          >
            <form
              onSubmit={handleSaveRename}
              onClick={(e) => e.stopPropagation()}
              className="benchama-card animate-benchama-modal w-full max-w-[360px] p-5 space-y-4 bg-white"
            >
              <h3 className="text-[18px] font-bold text-[#1e293b]">เปลี่ยนชื่อกลุ่ม</h3>
              <input
                type="text"
                maxLength={50}
                value={renameInput}
                onChange={(e) => setRenameInput(e.target.value)}
                placeholder="ระบุชื่อกลุ่ม"
                className="benchama-input w-full h-[46px] px-4 text-[14.5px]"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowRenameModal(false)}
                  className="h-[40px] px-4 rounded-full bg-slate-100 text-[#475569] text-[14px] font-semibold cursor-pointer"
                >
                  ยกเลิก
                </button>
                <button
                  type="submit"
                  className="benchama-primary-btn h-[40px] px-5 text-[14px] font-semibold cursor-pointer"
                >
                  บันทึก
                </button>
              </div>
            </form>
          </div>
        </ViewportPortal>
      )}

      {/* Nicknames Popup Modal (Self + all members) */}
      {showNicknameModal && (
        <ViewportPortal lockScroll>
          <div
            className="fixed inset-0 z-[90] bg-slate-900/45 backdrop-blur-[3px] flex items-center justify-center p-4"
            onClick={() => setShowNicknameModal(false)}
          >
            <form
              onSubmit={handleSaveNicknames}
              onClick={(e) => e.stopPropagation()}
              className="benchama-card animate-benchama-modal w-full max-w-[390px] max-h-[82dvh] flex flex-col p-5 bg-white"
            >
              <div className="flex items-center justify-between gap-2 mb-3">
                <div>
                  <h3 className="text-[18px] font-bold text-[#1e293b]">
                    เปลี่ยนชื่อในกลุ่ม
                  </h3>
                  <p className="text-[12.5px] text-[#64748b]">
                    ระบบจะแจ้งเตือนในแชตเมื่อเปลี่ยนชื่อ
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowNicknameModal(false)}
                  aria-label="ปิดหน้าต่าง"
                  className="w-10 h-10 rounded-full hover:bg-slate-100 text-[#64748b] flex items-center justify-center shrink-0 cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <div className="flex-1 min-h-0 overflow-y-auto space-y-3 pr-1">
                {group.memberIds.map((mid) => {
                  const member = accountsById.get(mid);
                  const real = member?.profile.displayName || member?.handle || 'สมาชิก';
                  const isSelf = mid === account.id;
                  return (
                    <div key={mid} className="space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[13px] font-semibold text-[#334155] truncate">
                          {isSelf ? 'ชื่อของคุณ' : real}
                        </span>
                        {(nickDrafts[mid] ?? '').trim() && (
                          <button
                            type="button"
                            onClick={() =>
                              setNickDrafts((prev) => ({ ...prev, [mid]: '' }))
                            }
                            className="text-[12px] font-semibold text-[#64748b] hover:text-[#1e293b] cursor-pointer"
                          >
                            รีเซ็ต
                          </button>
                        )}
                      </div>
                      <input
                        type="text"
                        maxLength={40}
                        value={nickDrafts[mid] ?? ''}
                        onChange={(e) =>
                          setNickDrafts((prev) => ({ ...prev, [mid]: e.target.value }))
                        }
                        placeholder={real}
                        className="benchama-input w-full h-[44px] px-4 text-[14px]"
                      />
                    </div>
                  );
                })}
              </div>
              <div className="flex justify-end gap-2 pt-4">
                <button
                  type="button"
                  onClick={() => setShowNicknameModal(false)}
                  className="h-[42px] px-4 rounded-full bg-slate-100 text-[#475569] text-[14px] font-semibold cursor-pointer"
                >
                  ยกเลิก
                </button>
                <button
                  type="submit"
                  className="benchama-primary-btn h-[42px] px-5 text-[14px] font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Check className="w-4 h-4" />
                  <span>บันทึก</span>
                </button>
              </div>
            </form>
          </div>
        </ViewportPortal>
      )}

      {/* Add Members Modal */}
      {showAddMembers && (
        <ViewportPortal lockScroll>
          <div
            className="fixed inset-0 z-[90] bg-slate-900/45 backdrop-blur-[3px] flex items-center justify-center p-4"
            onClick={() => setShowAddMembers(false)}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="benchama-card animate-benchama-modal w-full max-w-[380px] max-h-[75dvh] flex flex-col p-5 bg-white"
            >
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-[18px] font-bold text-[#1e293b]">เพิ่มสมาชิก</h3>
                <button
                  type="button"
                  onClick={() => setShowAddMembers(false)}
                  aria-label="ปิดหน้าต่าง"
                  className="w-10 h-10 rounded-full hover:bg-slate-100 text-[#64748b] flex items-center justify-center shrink-0 cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              {addableCandidates.length === 0 ? (
                <p className="py-6 text-center text-[13.5px] text-[#64748b]">
                  ไม่มีสมาชิกเพิ่มเติม
                </p>
              ) : (
                <ul className="overflow-y-auto divide-y divide-slate-100">
                  {addableCandidates.map((person) => (
                    <li key={person.id} className="py-2.5 flex items-center gap-3">
                      <span className="w-9 h-9 rounded-full bg-[#eef5ff] overflow-hidden flex items-center justify-center shrink-0">
                        {person.profile.avatarDataUrl ? (
                          <img
                            src={person.profile.avatarDataUrl}
                            alt=""
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <User className="w-4 h-4 text-[#5a9fff]" />
                        )}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="text-[14px] font-bold text-[#1e293b] truncate">
                          {person.profile.displayName || person.handle}
                        </p>
                        <p className="text-[12px] text-[#64748b] truncate">
                          @{person.handle}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          const updated = addDmGroupMembers({
                            groupId: group.id,
                            actorAccountId: account.id,
                            actorName,
                            memberIds: [person.id],
                            accountsById,
                          });
                          if (updated) onGroupUpdated(updated);
                          setShowAddMembers(false);
                          onNotice('เพิ่มสมาชิกเข้ากลุ่มแล้ว');
                        }}
                        className="benchama-primary-btn h-8 px-3.5 text-[12.5px] font-semibold cursor-pointer"
                      >
                        เพิ่ม
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </ViewportPortal>
      )}

      {/* Delete Confirm Modal */}
      {confirmDelete && (
        <ViewportPortal lockScroll>
          <div
            className="fixed inset-0 z-[92] bg-slate-900/45 backdrop-blur-[3px] flex items-center justify-center p-4"
            onClick={() => setConfirmDelete(false)}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="benchama-card animate-benchama-modal w-full max-w-[340px] p-5 bg-white text-center space-y-4"
            >
              <h3 className="text-[17px] font-bold text-[#1e293b]">
                ลบกลุ่ม "{group.name}"?
              </h3>
              <p className="text-[13.5px] text-[#64748b]">
                ประวัติข้อความในกลุ่มนี้จะถูกลบออกทั้งหมด
              </p>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmDelete(false)}
                  className="h-[42px] rounded-full bg-slate-100 text-[#475569] text-[14px] font-semibold cursor-pointer"
                >
                  ยกเลิก
                </button>
                <button
                  type="button"
                  onClick={() => {
                    deleteDmGroup(group.id);
                    window.dispatchEvent(new CustomEvent(GROUPS_UPDATED_EVENT));
                    onDeleted();
                  }}
                  className="h-[42px] rounded-full bg-[#e11d48] text-white text-[14px] font-semibold cursor-pointer"
                >
                  ลบกลุ่ม
                </button>
              </div>
            </div>
          </div>
        </ViewportPortal>
      )}

      {themeOpen && (
        <DmThemePickerOverlay
          chatTheme={chatTheme}
          isDarkTheme={isDarkTheme}
          themeBgStyle={themeBgStyle}
          animationKey={animationKey}
          onApplyTheme={onApplyTheme}
          onPickWallpaper={onPickWallpaper}
          onBack={() => setThemeOpen(false)}
        />
      )}
    </div>
  );
}
