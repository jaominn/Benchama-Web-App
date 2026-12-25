import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
} from 'react';
import {
  AlertCircle,
  Camera,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Eye,
  EyeOff,
  Image as ImageIcon,
  KeyRound,
  Lock,
  LogOut,
  Palette,
  Share2,
  Trash2,
  User,
  UserCog,
  X,
} from 'lucide-react';
import {
  ACCOUNT_RECOVERY_DAYS,
  GRADE_OPTIONS,
  ROOM_OPTIONS,
  formatClassLabel,
  formatRoomSyncCode,
  normalizeGradeChoice,
  normalizeRoomChoice,
  resizeImageFileToDataUrl,
  saveBenchamaProfile,
  softDeleteAccount,
  verifyAccountPassword,
  verifyAccountResetKey,
  type BenchamaAccount,
} from '../lib/benchamaAuth';
import type { AttendanceRecord } from '../lib/benchamaData';
import type { AccountSchedules } from '../lib/benchamaSchedule';
import {
  APP_THEMES,
  CARD_FOILS,
  CARD_STYLES,
  CARD_TEXTURES,
  resolveAppTheme,
  resolveCardFoil,
  resolveCardStyle,
  resolveCardTexture,
  type AppThemeId,
  type CardFoilId,
  type CardStyleId,
  type CardTextureId,
} from '../lib/benchamaTheme';
import { ActivityOverviewCard } from './ActivityOverviewCard';
import { ScheduleUploadSection } from './ScheduleUploadSection';
import { ShareCardView } from './ShareCardView';
import { StudentIdCard3D } from './StudentIdCard3D';
import { UserPostsSection } from './UserPostsSection';
import { ViewportPortal } from './ViewportPortal';

interface BenchamaIdTabProps {
  account: BenchamaAccount;
  todayRecord: AttendanceRecord | null;
  schedules: AccountSchedules;
  scanningStatus?: { class: boolean; exam: boolean };
  scanErrors?: { class: string | null; exam: string | null };
  onUploadSchedule?: (kind: 'class' | 'exam', file: File) => Promise<boolean>;
  onClearScanError?: (kind: 'class' | 'exam') => void;
  onPreviewAppTheme: (theme: AppThemeId | null) => void;
  onSchedulesChange: (next: AccountSchedules) => void;
  onAccountUpdate: (account: BenchamaAccount) => void;
  onTodayRecordChange?: (record: AttendanceRecord | null) => void;
  onOpenDm?: (peerAccountId: string) => void;
  onSignOut: () => void;
}

type IdSubView = 'card' | 'account';
type AccountSubView = 'menu' | 'edit' | 'customize';

export function BenchamaIdTab({
  account,
  todayRecord,
  schedules,
  scanningStatus,
  scanErrors,
  onUploadSchedule,
  onClearScanError,
  onPreviewAppTheme,
  onSchedulesChange,
  onAccountUpdate,
  onTodayRecordChange,
  onOpenDm,
  onSignOut,
}: BenchamaIdTabProps) {
  const [view, setView] = useState<IdSubView>('card');
  const [accountSubView, setAccountSubView] = useState<AccountSubView>('menu');
  const [showShareCard, setShowShareCard] = useState(false);

  const [displayName, setDisplayName] = useState(account.profile.displayName);
  const [gradeLevel, setGradeLevel] = useState(() =>
    normalizeGradeChoice(account.profile.gradeLevel || account.profile.classroom)
  );
  const [room, setRoom] = useState(() =>
    normalizeRoomChoice(account.profile.room || account.profile.classroom)
  );
  const [syncUnlocked, setSyncUnlocked] = useState(false);
  const [showUnlockModal, setShowUnlockModal] = useState(false);
  const [unlockPassword, setUnlockPassword] = useState('');
  const [showUnlockPassword, setShowUnlockPassword] = useState(false);
  const [unlockError, setUnlockError] = useState<string | null>(null);
  const [unlockChecking, setUnlockChecking] = useState(false);
  const [birthday, setBirthday] = useState(account.profile.birthday || '');
  const [bio, setBio] = useState(account.profile.bio);
  const [avatarDataUrl, setAvatarDataUrl] = useState<string | null>(
    account.profile.avatarDataUrl
  );
  const [cardBgDataUrl, setCardBgDataUrl] = useState<string | null>(
    account.profile.cardBgDataUrl ?? null
  );
  const [cardBackBgDataUrl, setCardBackBgDataUrl] = useState<string | null>(
    account.profile.cardBackBgDataUrl ?? null
  );
  const [appTheme, setAppTheme] = useState<AppThemeId>(() =>
    resolveAppTheme(account.profile.appTheme)
  );
  const [cardFoil, setCardFoil] = useState<CardFoilId>(() =>
    resolveCardFoil(account.profile.cardFoil)
  );
  const [cardTexture, setCardTexture] = useState<CardTextureId>(() =>
    resolveCardTexture(account.profile.cardTexture)
  );
  const [cardStyle, setCardStyle] = useState<CardStyleId>(() =>
    resolveCardStyle(account.profile.cardStyle)
  );
  const [error, setError] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const [toastNotice, setToastNotice] = useState<string | null>(null);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [deleteResetKey, setDeleteResetKey] = useState('');
  const [showDeleteResetKey, setShowDeleteResetKey] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [deleteChecking, setDeleteChecking] = useState(false);
  const [showSignOutConfirm, setShowSignOutConfirm] = useState(false);
  const [editingCoverSide, setEditingCoverSide] = useState<'front' | 'back' | null>(
    null
  );
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const bgFileInputRef = useRef<HTMLInputElement | null>(null);
  const backBgFileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!toastNotice) return;
    const timer = window.setTimeout(() => setToastNotice(null), 2600);
    return () => window.clearTimeout(timer);
  }, [toastNotice]);

  const syncDraftFromAccount = () => {
    setDisplayName(account.profile.displayName);
    setGradeLevel(
      normalizeGradeChoice(account.profile.gradeLevel || account.profile.classroom)
    );
    setRoom(
      normalizeRoomChoice(account.profile.room || account.profile.classroom)
    );
    setBirthday(account.profile.birthday || '');
    setBio(account.profile.bio);
    setAvatarDataUrl(account.profile.avatarDataUrl);
    setCardBgDataUrl(account.profile.cardBgDataUrl ?? null);
    setCardBackBgDataUrl(account.profile.cardBackBgDataUrl ?? null);
    setAppTheme(resolveAppTheme(account.profile.appTheme));
    setCardFoil(resolveCardFoil(account.profile.cardFoil));
    setCardTexture(resolveCardTexture(account.profile.cardTexture));
    setCardStyle(resolveCardStyle(account.profile.cardStyle));
  };

  const openAccountCenter = () => {
    syncDraftFromAccount();
    setSyncUnlocked(false);
    setShowUnlockModal(false);
    setUnlockPassword('');
    setShowUnlockPassword(false);
    setUnlockError(null);
    setError(null);
    setSavedNotice(null);
    setShowDeleteConfirm(false);
    setDeleteResetKey('');
    setShowDeleteResetKey(false);
    setDeleteError(null);
    setShowSignOutConfirm(false);
    setEditingCoverSide(null);
    setAccountSubView('menu');
    onPreviewAppTheme(null);
    setView('account');
  };

  const openDeleteModal = () => {
    setDeleteResetKey('');
    setShowDeleteResetKey(false);
    setDeleteError(null);
    setShowDeleteConfirm(true);
  };

  const handleOpenUnlockSync = () => {
    setUnlockPassword('');
    setShowUnlockPassword(false);
    setUnlockError(null);
    setShowUnlockModal(true);
  };

  const handleVerifySyncPassword = async (e: FormEvent) => {
    e.preventDefault();
    setUnlockError(null);
    setUnlockChecking(true);
    try {
      const res = await verifyAccountPassword(account.id, unlockPassword);
      if (!res.ok) {
        setUnlockError(res.error);
        return;
      }
      setSyncUnlocked(true);
      setShowUnlockModal(false);
      setUnlockPassword('');
      setSavedNotice(null);
    } finally {
      setUnlockChecking(false);
    }
  };

  const handleAvatarChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    setSavedNotice(null);
    try {
      const dataUrl = await resizeImageFileToDataUrl(file, 360);
      setAvatarDataUrl(dataUrl);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ไม่สามารถอัปโหลดรูปภาพได้');
    } finally {
      e.target.value = '';
    }
  };

  const handleCardBgChange = async (
    e: ChangeEvent<HTMLInputElement>,
    side: 'front' | 'back'
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    setSavedNotice(null);
    try {
      const dataUrl = await resizeImageFileToDataUrl(file, 720, 0.78);
      if (side === 'front') {
        setCardBgDataUrl(dataUrl);
      } else {
        setCardBackBgDataUrl(dataUrl);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ไม่สามารถอัปโหลดภาพพื้นหลังได้');
    } finally {
      e.target.value = '';
    }
  };

  const handleSave = (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSavedNotice(null);
    const res = saveBenchamaProfile(account.id, {
      displayName: displayName.trim() || account.handle,
      gradeLevel,
      room,
      birthday,
      bio,
      avatarDataUrl,
      cardBgDataUrl,
      cardBackBgDataUrl,
      appTheme,
      cardFoil,
      cardTexture,
      cardStyle,
    });
    if (!res.ok) {
      setError(res.error);
      return;
    }
    setSyncUnlocked(false);
    onPreviewAppTheme(null);
    onAccountUpdate(res.account);
    setSavedNotice('เรียบร้อยแล้ว');
    setToastNotice('เรียบร้อยแล้ว');
    setAccountSubView('menu');
  };

  const handleConfirmDeleteAccount = async (e: FormEvent) => {
    e.preventDefault();
    setDeleteError(null);
    setDeleteChecking(true);
    try {
      const verifyRes = await verifyAccountResetKey(account.id, deleteResetKey);
      if (!verifyRes.ok) {
        setDeleteError(verifyRes.error);
        return;
      }
      const res = softDeleteAccount(account.id);
      if (!res.ok) {
        setDeleteError(res.error);
        return;
      }
      setShowDeleteConfirm(false);
      setDeleteResetKey('');
      onSignOut();
    } finally {
      setDeleteChecking(false);
    }
  };

  const previewAccount = useMemo<BenchamaAccount>(() => {
    const trimmedGrade = gradeLevel.trim();
    const trimmedRoom = room.trim();
    const classroom =
      trimmedGrade && trimmedRoom
        ? `${trimmedGrade}/${trimmedRoom}`
        : trimmedGrade || (trimmedRoom ? `ห้อง ${trimmedRoom}` : '');
    return {
      ...account,
      profile: {
        ...account.profile,
        displayName: displayName.trim() || account.handle,
        gradeLevel: trimmedGrade,
        room: trimmedRoom,
        classroom,
        birthday: birthday.trim(),
        bio: bio.trim(),
        avatarDataUrl,
        cardBgDataUrl,
        cardBackBgDataUrl,
        appTheme,
        cardFoil,
        cardTexture,
        cardStyle,
      },
    };
  }, [
    account,
    appTheme,
    avatarDataUrl,
    bio,
    birthday,
    cardBackBgDataUrl,
    cardBgDataUrl,
    cardFoil,
    cardStyle,
    cardTexture,
    displayName,
    gradeLevel,
    room,
  ]);

  /* -------------------- SUB-VIEW: ศูนย์บัญชี -------------------- */
  if (view === 'account') {
    const activeFoilSwatch =
      CARD_FOILS.find((f) => f.id === cardFoil)?.swatchCss ??
      CARD_FOILS[0].swatchCss;
    const savedSyncCode = formatRoomSyncCode(account.profile, account.handle);
    const savedClassLabel = formatClassLabel(account.profile, account.handle);
    const createdAtLabel = (() => {
      const d = new Date(account.createdAt);
      if (Number.isNaN(d.getTime())) return '—';
      return new Intl.DateTimeFormat('th-TH', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      }).format(d);
    })();

    const handleBackFromSubView = () => {
      syncDraftFromAccount();
      setSyncUnlocked(false);
      setSavedNotice(null);
      setError(null);
      onPreviewAppTheme(null);
      setAccountSubView('menu');
    };

    const handleBackToCard = () => {
      setSyncUnlocked(false);
      setSavedNotice(null);
      setError(null);
      onPreviewAppTheme(null);
      setView('card');
    };

    const renderCoverTiles = () => (
      <div className="grid grid-cols-2 gap-3">
        <button
          type="button"
          onClick={() => setEditingCoverSide('front')}
          aria-label="แก้ไขภาพปกหน้า BenchamaID"
          className={`group relative aspect-[1.58/1] w-full rounded-[20px] overflow-hidden flex flex-col items-center justify-center transition-all active:scale-[0.97] cursor-pointer ${
            cardBgDataUrl
              ? 'shadow-[0_6px_18px_rgba(15,23,42,0.12)] hover:brightness-[0.98]'
              : 'bg-[#e8edf2] hover:bg-[#dfe6ee] border border-[#d6dfe8]'
          }`}
        >
          {cardBgDataUrl ? (
            <>
              <img
                src={cardBgDataUrl}
                alt="ปกหน้า BenchamaID"
                className="absolute inset-0 w-full h-full object-cover"
              />
              <span
                aria-hidden="true"
                className="absolute inset-0 bg-black/28 group-hover:bg-black/38 transition-colors"
              />
              <span className="relative z-10 text-[16px] font-semibold text-white drop-shadow-[0_1px_4px_rgba(0,0,0,0.45)]">
                ปกหน้า
              </span>
            </>
          ) : (
            <span className="relative z-10 flex flex-col items-center justify-center gap-1 text-[#5c6d80]">
              <ImageIcon className="w-5 h-5" strokeWidth={2.2} />
              <span className="text-[15.5px] font-semibold text-[#3f4d5c] leading-snug">
                ปกหน้า
              </span>
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => setEditingCoverSide('back')}
          aria-label="แก้ไขภาพปกหลัง BenchamaID"
          className={`group relative aspect-[1.58/1] w-full rounded-[20px] overflow-hidden flex flex-col items-center justify-center transition-all active:scale-[0.97] cursor-pointer ${
            cardBackBgDataUrl
              ? 'shadow-[0_6px_18px_rgba(15,23,42,0.12)] hover:brightness-[0.98]'
              : 'bg-[#e8edf2] hover:bg-[#dfe6ee] border border-[#d6dfe8]'
          }`}
        >
          {cardBackBgDataUrl ? (
            <>
              <img
                src={cardBackBgDataUrl}
                alt="ปกหลัง BenchamaID"
                className="absolute inset-0 w-full h-full object-cover"
              />
              <span
                aria-hidden="true"
                className="absolute inset-0 bg-black/28 group-hover:bg-black/38 transition-colors"
              />
              <span className="relative z-10 text-[16px] font-semibold text-white drop-shadow-[0_1px_4px_rgba(0,0,0,0.45)]">
                ปกหลัง
              </span>
            </>
          ) : (
            <span className="relative z-10 flex flex-col items-center justify-center gap-1 text-[#5c6d80]">
              <ImageIcon className="w-5 h-5" strokeWidth={2.2} />
              <span className="text-[15.5px] font-semibold text-[#3f4d5c] leading-snug">
                ปกหลัง
              </span>
            </span>
          )}
        </button>
      </div>
    );

    return (
      <div
        key={`account-${accountSubView}`}
        className="animate-benchama-page w-full max-w-[440px] md:max-w-[880px] lg:max-w-[1000px] mx-auto px-5 sm:px-6 md:px-8 pt-10 sm:pt-12 md:pt-14 pb-28"
      >
        {/* Hidden cover file inputs shared across account sub-views */}
        <input
          ref={bgFileInputRef}
          type="file"
          accept="image/*"
          onChange={(e) => handleCardBgChange(e, 'front')}
          className="hidden"
        />
        <input
          ref={backBgFileInputRef}
          type="file"
          accept="image/*"
          onChange={(e) => handleCardBgChange(e, 'back')}
          className="hidden"
        />

        <header className="flex items-center gap-2 mb-4">
          <button
            type="button"
            onClick={
              accountSubView === 'menu' ? handleBackToCard : handleBackFromSubView
            }
            aria-label="ย้อนกลับ"
            className="h-11 pl-2 pr-3 -ml-2 rounded-full inline-flex items-center gap-1 text-[15px] font-medium text-[#2b3036] hover:bg-white/70 transition-colors shrink-0 cursor-pointer"
          >
            <ChevronLeft className="w-5 h-5" strokeWidth={2.4} />
            <span>ย้อนกลับ</span>
          </button>
        </header>

        {/* ---------- HUB MENU: ศูนย์บัญชี ---------- */}
        {accountSubView === 'menu' && (
          <>
            <h1 className="text-[26px] sm:text-[28px] leading-tight font-bold tracking-[-0.02em] text-[#222831] mb-5">
              ศูนย์บัญชี
            </h1>

            <div className="grid grid-cols-1 md:grid-cols-[minmax(0,350px)_minmax(0,1fr)] lg:grid-cols-[minmax(0,400px)_minmax(0,1fr)] gap-6 md:gap-8 lg:gap-10 items-start">
              {/* Left column: live 3D BenchamaID card preview (desktop/iPad) */}
              <aside className="hidden md:block w-full md:sticky md:top-8">
                <StudentIdCard3D
                  account={account}
                  todayRecord={todayRecord}
                  foilId={resolveCardFoil(account.profile.cardFoil)}
                  textureId={resolveCardTexture(account.profile.cardTexture)}
                  cardStyle={resolveCardStyle(account.profile.cardStyle)}
                />
              </aside>

              {/* Right column: summary strip, categories, sign out */}
              <div className="min-w-0 space-y-4">
                {/* Compact Account Summary Strip */}
                <div className="benchama-card animate-benchama-card p-4 sm:p-5 flex items-center gap-3.5">
                  <div className="w-14 h-14 rounded-full bg-[#eef5ff] border-2 border-[#c8dfff] flex items-center justify-center overflow-hidden shrink-0">
                    {account.profile.avatarDataUrl ? (
                      <img
                        src={account.profile.avatarDataUrl}
                        alt={account.profile.displayName || account.handle}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <User className="w-7 h-7 text-[#5a9fff]" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-[17px] font-bold text-[#222831] truncate leading-snug">
                      {account.profile.displayName || account.handle}
                    </p>
                    <p className="text-[13.5px] text-[#5f7690] truncate">
                      @{account.handle}
                      {savedClassLabel ? ` · ${savedClassLabel}` : ''}
                    </p>
                    {savedSyncCode && (
                      <p className="mt-0.5 text-[12px] font-semibold tracking-[0.06em] text-[var(--app-accent)] tabular-nums">
                        {savedSyncCode}
                      </p>
                    )}
                  </div>
                </div>

                {/* Category Navigation Rows */}
                <div className="benchama-card animate-benchama-card overflow-hidden divide-y divide-slate-100">
                  <button
                    type="button"
                    onClick={() => {
                      syncDraftFromAccount();
                      setError(null);
                      setSavedNotice(null);
                      setAccountSubView('edit');
                    }}
                    className="w-full px-5 py-4 flex items-center gap-3.5 hover:bg-[#f6f9ff] active:bg-[#eef4ff] transition-colors text-left cursor-pointer"
                  >
                    <span className="w-11 h-11 rounded-full bg-[#eef5ff] text-[var(--app-accent)] flex items-center justify-center shrink-0">
                      <UserCog className="w-5 h-5" strokeWidth={2.1} />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-[16px] font-semibold text-[#222831] leading-snug">
                        แก้ไขข้อมูล
                      </p>
                      <p className="text-[13px] text-[#607286] truncate">
                        รูปโปรไฟล์ ชื่อ ชั้น/ห้อง สีแอป และข้อมูลบัญชี
                      </p>
                    </div>
                    <ChevronRight className="w-5 h-5 text-[#98a6b5] shrink-0" />
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      syncDraftFromAccount();
                      setError(null);
                      setSavedNotice(null);
                      setAccountSubView('customize');
                    }}
                    className="w-full px-5 py-4 flex items-center gap-3.5 hover:bg-[#f6f9ff] active:bg-[#eef4ff] transition-colors text-left cursor-pointer"
                  >
                    <span className="w-11 h-11 rounded-full bg-[#f5efff] text-[#7c3aed] flex items-center justify-center shrink-0">
                      <Palette className="w-5 h-5" strokeWidth={2.1} />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-[16px] font-semibold text-[#222831] leading-snug">
                        ปรับแต่งบัตร
                      </p>
                      <p className="text-[13px] text-[#607286] truncate">
                        รูปแบบบัตร เทกเจอร์ สีแวววาว และภาพพื้นหลัง
                      </p>
                    </div>
                    <ChevronRight className="w-5 h-5 text-[#98a6b5] shrink-0" />
                  </button>
                </div>

                {/* Sign Out button stays on the category hub */}
                <button
                  type="button"
                  onClick={() => setShowSignOutConfirm(true)}
                  className="w-full h-[50px] px-5 rounded-full bg-white hover:bg-[#f6f9ff] text-[15px] font-semibold text-[#313538] shadow-[0_10px_28px_rgba(34,102,184,0.08),0_2px_8px_rgba(15,23,42,0.04)] inline-flex items-center justify-center gap-2 transition-all active:scale-[0.98] cursor-pointer"
                >
                  <LogOut className="w-4 h-4 shrink-0" strokeWidth={2.2} />
                  <span>ออกจากระบบ</span>
                </button>
              </div>
            </div>
          </>
        )}

        {/* ---------- SUB-PAGE: แก้ไขข้อมูล ---------- */}
        {accountSubView === 'edit' && (
          <>
            <div className="flex items-center justify-between gap-4 mb-5">
              <h1 className="text-[26px] sm:text-[28px] leading-tight font-bold tracking-[-0.02em] text-[#222831]">
                แก้ไขข้อมูล
              </h1>
              <button
                type="submit"
                form="account-edit-form"
                className="benchama-primary-btn h-[42px] px-6 text-[15px] font-semibold shrink-0 cursor-pointer"
              >
                บันทึก
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-[minmax(0,350px)_minmax(0,1fr)] lg:grid-cols-[minmax(0,400px)_minmax(0,1fr)] gap-6 md:gap-8 lg:gap-10 items-start">
              {/* Left column: live 3D BenchamaID card preview (desktop/iPad) */}
              <aside className="hidden md:block w-full md:sticky md:top-8">
                <StudentIdCard3D
                  account={previewAccount}
                  todayRecord={todayRecord}
                  foilId={cardFoil}
                  textureId={cardTexture}
                  cardStyle={cardStyle}
                />
              </aside>

              {/* Right column: edit profile form + account info */}
              <div className="space-y-4 min-w-0">
                <section className="benchama-card animate-benchama-card w-full p-6 sm:p-7">
                  <h2 className="text-[18px] font-bold text-[#313538] mb-5">
                    ข้อมูลส่วนตัว
                  </h2>

                  {error && (
                    <div
                      role="alert"
                      className="mb-4 flex items-start gap-2 rounded-2xl bg-[#fff1f2] px-4 py-3 text-[13.5px] text-[#b42318]"
                    >
                      <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
                      <span>{error}</span>
                    </div>
                  )}

                  <form id="account-edit-form" onSubmit={handleSave} className="space-y-4">
                    <div className="flex items-center gap-4">
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        aria-label="เปลี่ยนรูปโปรไฟล์"
                        className="group relative w-[76px] h-[76px] rounded-full bg-[#e8edf2] border-[3px] border-[#d3dce6] flex items-center justify-center overflow-hidden shrink-0 hover:bg-[#dfe6ee] hover:border-[#c3ceda] transition-colors cursor-pointer"
                      >
                        {avatarDataUrl ? (
                          <img
                            src={avatarDataUrl}
                            alt="ตัวอย่างรูปโปรไฟล์"
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <span
                            aria-hidden="true"
                            className="benchama-upload-icon w-8 h-8 block"
                          />
                        )}
                        <span className="absolute inset-0 bg-black/0 group-hover:bg-black/25 flex items-center justify-center transition-colors">
                          <Camera className="w-5 h-5 text-white opacity-0 group-hover:opacity-100 transition-opacity" />
                        </span>
                      </button>

                      <div className="flex flex-col gap-1.5">
                        <button
                          type="button"
                          onClick={() => fileInputRef.current?.click()}
                          className="text-[14px] font-medium text-[#1477ff] hover:underline text-left cursor-pointer"
                        >
                          เปลี่ยนรูปโปรไฟล์
                        </button>
                        {avatarDataUrl && (
                          <button
                            type="button"
                            onClick={() => {
                              setAvatarDataUrl(null);
                              setSavedNotice(null);
                            }}
                            className="text-[13px] text-[#6d7c8e] hover:text-[#b42318] text-left cursor-pointer"
                          >
                            ลบรูปภาพ
                          </button>
                        )}
                      </div>

                      <input
                        ref={fileInputRef}
                        type="file"
                        accept="image/*"
                        onChange={handleAvatarChange}
                        className="hidden"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="center-display-name"
                        className="block text-[14px] font-medium text-[#313538] mb-1.5 pl-2"
                      >
                        ตั้งชื่อของคุณ
                      </label>
                      <input
                        id="center-display-name"
                        type="text"
                        maxLength={60}
                        value={displayName}
                        onChange={(e) => {
                          setDisplayName(e.target.value);
                          setSavedNotice(null);
                        }}
                        placeholder="ตั้งชื่อของคุณ"
                        className="benchama-input w-full h-[48px] px-5 text-[15px]"
                      />
                    </div>

                    {/* ซิงค์ข้อมูล: ระดับชั้น & ห้อง (ต้องยืนยันรหัสผ่านก่อนแก้ไข) */}
                    <div className="rounded-[22px] bg-[#f4f7fb] p-4 space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="text-[14px] font-semibold text-[#2b3036]">
                            ซิงค์ข้อมูล
                          </span>
                          <span className="text-[12.5px] font-bold tracking-[0.04em] text-[var(--app-accent)] tabular-nums truncate">
                            {formatRoomSyncCode({ gradeLevel, room }, account.handle) || 'ยังไม่ระบุ'}
                          </span>
                        </div>

                        {!syncUnlocked ? (
                          <button
                            type="button"
                            onClick={handleOpenUnlockSync}
                            className="h-8 px-3 rounded-full bg-white hover:bg-[#eef4fb] text-[12.5px] font-medium text-[#2b3036] shadow-[0_2px_8px_rgba(15,23,42,0.06)] inline-flex items-center gap-1.5 shrink-0 cursor-pointer active:scale-[0.96] transition-all"
                          >
                            <Lock className="w-3.5 h-3.5 text-[#5f7690]" />
                            <span>ปลดล็อกเพื่อแก้ไข</span>
                          </button>
                        ) : (
                          <span className="text-[12px] font-medium text-[#166534] shrink-0">
                            ปลดล็อกแล้ว
                          </span>
                        )}
                      </div>

                      <div className="grid grid-cols-2 gap-3">
                        <div className="min-w-0">
                          <label
                            htmlFor="center-grade"
                            className="block text-[13px] font-medium text-[#4b5b6c] mb-1 pl-1.5"
                          >
                            ระดับชั้น
                          </label>
                          <div className="relative">
                            <select
                              id="center-grade"
                              value={gradeLevel}
                              disabled={!syncUnlocked}
                              onChange={(e) => {
                                setGradeLevel(e.target.value);
                                setSavedNotice(null);
                              }}
                              className={`benchama-input w-full h-[46px] pl-4 pr-9 text-[15px] appearance-none transition-colors ${
                                syncUnlocked
                                  ? 'bg-white cursor-pointer'
                                  : 'bg-[#e7ecf2] text-[#607286] cursor-not-allowed opacity-90'
                              }`}
                            >
                              <option value="">เลือกระดับชั้น</option>
                              {GRADE_OPTIONS.map((opt) => (
                                <option key={opt} value={opt}>
                                  {opt}
                                </option>
                              ))}
                            </select>
                            <ChevronDown
                              aria-hidden="true"
                              className="w-4 h-4 text-[#6d7e91] pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2"
                            />
                          </div>
                        </div>

                        <div className="min-w-0">
                          <label
                            htmlFor="center-room"
                            className="block text-[13px] font-medium text-[#4b5b6c] mb-1 pl-1.5"
                          >
                            ห้อง
                          </label>
                          <div className="relative">
                            <select
                              id="center-room"
                              value={room}
                              disabled={!syncUnlocked}
                              onChange={(e) => {
                                setRoom(e.target.value);
                                setSavedNotice(null);
                              }}
                              className={`benchama-input w-full h-[46px] pl-4 pr-9 text-[15px] tabular-nums appearance-none transition-colors ${
                                syncUnlocked
                                  ? 'bg-white cursor-pointer'
                                  : 'bg-[#e7ecf2] text-[#607286] cursor-not-allowed opacity-90'
                              }`}
                            >
                              <option value="">เลือกห้อง</option>
                              {ROOM_OPTIONS.map((opt) => (
                                <option key={opt} value={opt}>
                                  ห้อง {opt}
                                </option>
                              ))}
                            </select>
                            <ChevronDown
                              aria-hidden="true"
                              className="w-4 h-4 text-[#6d7e91] pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2"
                            />
                          </div>
                        </div>
                      </div>

                      <p className="text-[12px] leading-snug text-[#6d7e91] pl-1">
                        {syncUnlocked
                          ? 'เลือกเสร็จแล้วกด “บันทึก” ด้านบนเพื่ออัปเดตโค้ดห้องบน BenchamaID'
                          : 'ต้องยืนยันรหัสผ่านบัญชีก่อนจึงจะเปลี่ยนระดับชั้นและห้องได้'}
                      </p>
                    </div>

                    <div className="min-w-0">
                      <label
                        htmlFor="center-birthday"
                        className="block text-[14px] font-medium text-[#313538] mb-1.5 pl-2"
                      >
                        วันเกิด
                      </label>
                      <input
                        id="center-birthday"
                        type="date"
                        value={birthday}
                        onChange={(e) => {
                          setBirthday(e.target.value);
                          setSavedNotice(null);
                        }}
                        className="benchama-input block w-full min-w-0 max-w-full box-border h-[48px] px-4 text-[15px] tabular-nums appearance-none"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="center-bio"
                        className="block text-[14px] font-medium text-[#313538] mb-1.5 pl-2"
                      >
                        คำอธิบาย
                      </label>
                      <textarea
                        id="center-bio"
                        rows={3}
                        maxLength={160}
                        value={bio}
                        onChange={(e) => {
                          setBio(e.target.value);
                          setSavedNotice(null);
                        }}
                        placeholder="เพิ่มคำอธิบายเกี่ยวกับตัวคุณ"
                        className="w-full rounded-[20px] bg-[#e8edf2] px-5 py-3 text-[15px] text-[#24292f] placeholder:text-[#8492a2] resize-none focus:outline-none focus:bg-[#eef3f7] focus:ring-[2.5px] focus:ring-[#1477ff]/35 transition-colors"
                      />
                    </div>
                  </form>
                </section>

                {/* ข้อมูลบัญชี & ปุ่มลบบัญชี (อยู่ด้านในข้อมูลบัญชี) */}
                <section className="benchama-card animate-benchama-card w-full p-6 sm:p-7">
                  <h2 className="text-[18px] font-bold text-[#313538] mb-4">
                    ข้อมูลบัญชี
                  </h2>

                  <dl className="divide-y divide-slate-100 text-[14.5px]">
                    <div className="py-3 flex items-center justify-between gap-4">
                      <dt className="text-[#607286]">ชื่อผู้ใช้</dt>
                      <dd className="font-semibold text-[#222831] truncate">
                        @{account.handle}
                      </dd>
                    </div>
                    <div className="py-3 flex items-center justify-between gap-4">
                      <dt className="text-[#607286]">ระดับชั้น / ห้อง</dt>
                      <dd className="font-medium text-[#222831] tabular-nums">
                        {savedClassLabel || 'ยังไม่ระบุ'}
                      </dd>
                    </div>
                    <div className="py-3 flex items-center justify-between gap-4">
                      <dt className="text-[#607286]">โค้ดห้องซิงค์</dt>
                      <dd className="font-bold tracking-[0.05em] text-[var(--app-accent)] tabular-nums">
                        {savedSyncCode || 'ยังไม่ระบุ'}
                      </dd>
                    </div>
                    <div className="py-3 flex items-center justify-between gap-4">
                      <dt className="text-[#607286]">วันที่สร้างบัญชี</dt>
                      <dd className="font-medium text-[#222831] tabular-nums">
                        {createdAtLabel}
                      </dd>
                    </div>
                    <div className="py-3 flex items-center justify-between gap-4">
                      <dt className="text-[#607286]">คีย์สำหรับรีเซ็ตรหัส</dt>
                      <dd className="font-medium text-[#166534] inline-flex items-center gap-1.5">
                        <KeyRound className="w-3.5 h-3.5" />
                        <span>ตั้งค่าแล้ว</span>
                      </dd>
                    </div>
                  </dl>

                  <div className="mt-5 pt-4 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                    <p className="text-[12.5px] leading-snug text-[#6d7e91]">
                      การลบบัญชีต้องกรอกคีย์สำหรับรีเซ็ตรหัสที่ตั้งไว้เพื่อยืนยันตัวตน
                    </p>
                    <button
                      type="button"
                      onClick={openDeleteModal}
                      className="h-[42px] px-5 rounded-full border border-[#f2c4c8] bg-white hover:bg-[#fff1f2] text-[14.5px] font-medium text-[#b42318] inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap active:scale-[0.97] shrink-0 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4 shrink-0" />
                      <span>ลบบัญชี</span>
                    </button>
                  </div>
                </section>
              </div>
            </div>
          </>
        )}

        {/* ---------- SUB-PAGE: ปรับแต่งบัตร ---------- */}
        {accountSubView === 'customize' && (
          <>
            <div className="flex items-center justify-between gap-4 mb-5">
              <h1 className="text-[26px] sm:text-[28px] leading-tight font-bold tracking-[-0.02em] text-[#222831]">
                ปรับแต่งบัตร
              </h1>
              <button
                type="submit"
                form="account-customize-form"
                className="benchama-primary-btn h-[42px] px-6 text-[15px] font-semibold shrink-0 cursor-pointer"
              >
                บันทึก
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-[minmax(0,350px)_minmax(0,1fr)] lg:grid-cols-[minmax(0,400px)_minmax(0,1fr)] gap-6 md:gap-8 lg:gap-10 items-start">
              {/* Centered live 3D card preview on mobile AND sticky left on iPad/desktop */}
              <aside className="w-full max-w-[360px] mx-auto md:max-w-none md:sticky md:top-8">
                <StudentIdCard3D
                  account={previewAccount}
                  todayRecord={todayRecord}
                  foilId={cardFoil}
                  textureId={cardTexture}
                  cardStyle={cardStyle}
                />
              </aside>

              {/* Card customization controls */}
              <section className="benchama-card animate-benchama-card w-full p-6 sm:p-7">
                {error && (
                  <div
                    role="alert"
                    className="mb-4 flex items-start gap-2 rounded-2xl bg-[#fff1f2] px-4 py-3 text-[13.5px] text-[#b42318]"
                  >
                    <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
                    <span>{error}</span>
                  </div>
                )}

                <form id="account-customize-form" onSubmit={handleSave} className="space-y-6">
                  {/* 0. รูปโปรไฟล์ */}
                  <div className="pb-5 border-b border-slate-100">
                    <p className="text-[15px] font-bold text-[#222831] mb-3 pl-0.5">
                      รูปโปรไฟล์
                    </p>
                    <div className="flex items-center gap-4">
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        aria-label="เปลี่ยนรูปโปรไฟล์"
                        className="group relative w-[72px] h-[72px] rounded-full bg-[#e8edf2] border-[3px] border-[#d3dce6] flex items-center justify-center overflow-hidden shrink-0 hover:bg-[#dfe6ee] hover:border-[#c3ceda] transition-colors cursor-pointer"
                      >
                        {avatarDataUrl ? (
                          <img
                            src={avatarDataUrl}
                            alt="ตัวอย่างรูปโปรไฟล์"
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <span
                            aria-hidden="true"
                            className="benchama-upload-icon w-7 h-7 block"
                          />
                        )}
                        <span className="absolute inset-0 bg-black/0 group-hover:bg-black/25 flex items-center justify-center transition-colors">
                          <Camera className="w-5 h-5 text-white opacity-0 group-hover:opacity-100 transition-opacity" />
                        </span>
                      </button>

                      <div className="flex flex-col gap-1.5">
                        <button
                          type="button"
                          onClick={() => fileInputRef.current?.click()}
                          className="h-9 px-4 rounded-full bg-[#eef5ff] hover:bg-[#e0eeff] text-[13.5px] font-semibold text-[#0b5ed7] transition-colors cursor-pointer w-fit"
                        >
                          เปลี่ยนรูปโปรไฟล์
                        </button>
                        {avatarDataUrl && (
                          <button
                            type="button"
                            onClick={() => {
                              setAvatarDataUrl(null);
                              setSavedNotice(null);
                            }}
                            className="text-[13px] text-[#6d7c8e] hover:text-[#b42318] text-left pl-1 cursor-pointer w-fit"
                          >
                            ลบรูปภาพ
                          </button>
                        )}
                      </div>

                      <input
                        ref={fileInputRef}
                        type="file"
                        accept="image/*"
                        onChange={handleAvatarChange}
                        className="hidden"
                      />
                    </div>
                  </div>

                  {/* 1. รูปแบบบัตร (3 options: แบบเดิม, แบบตั๋ว, แบบบิลล์) */}
                  <div>
                    <p className="text-[15px] font-bold text-[#222831] mb-3 pl-0.5">
                      รูปแบบบัตร
                    </p>
                    <div className="grid grid-cols-3 gap-2.5 sm:gap-3">
                      {CARD_STYLES.map((styleOpt) => {
                        const active = cardStyle === styleOpt.id;
                        const shapeClass =
                          styleOpt.id === 'ticket'
                            ? 'student-id-shape--ticket-sm'
                            : styleOpt.id === 'receipt'
                            ? 'student-id-shape--receipt-sm'
                            : 'rounded-[11px]';

                        return (
                          <button
                            key={styleOpt.id}
                            type="button"
                            onClick={() => {
                              setCardStyle(styleOpt.id);
                              setSavedNotice(null);
                            }}
                            aria-pressed={active}
                            className={`rounded-[20px] p-2.5 sm:p-3 flex flex-col items-center gap-2 border-2 transition-all active:scale-[0.96] cursor-pointer text-center ${
                              active
                                ? 'border-[var(--app-accent)] bg-[#f4f8ff]'
                                : 'border-transparent bg-[#f4f7fb] hover:bg-[#ebf1f7]'
                            }`}
                          >
                            <span className="student-id-shaped-wrap w-full max-w-[92px] block">
                              <span
                                className={`relative block w-full aspect-[1.52/1] overflow-hidden ${shapeClass}`}
                                style={{ background: activeFoilSwatch }}
                              >
                                <span
                                  aria-hidden="true"
                                  className="absolute inset-0 bg-white/35"
                                />
                                <span
                                  aria-hidden="true"
                                  className={`absolute left-2 top-2 w-4 h-4 rounded-full bg-white/85 ${
                                    styleOpt.id === 'ticket' ? 'left-3' : ''
                                  }`}
                                />
                                <span
                                  aria-hidden="true"
                                  className={`absolute left-2 right-3 h-1 rounded-full bg-slate-700/25 ${
                                    styleOpt.id === 'receipt'
                                      ? 'bottom-3.5'
                                      : 'bottom-2.5'
                                  } ${styleOpt.id === 'ticket' ? 'left-3' : ''}`}
                                />
                                {styleOpt.id === 'receipt' && (
                                  <span
                                    aria-hidden="true"
                                    className="absolute left-2 right-2 bottom-2 border-t border-dashed border-slate-700/40"
                                  />
                                )}
                              </span>
                            </span>
                            <span className="leading-tight">
                              <span className="block text-[13.5px] font-semibold text-[#222831]">
                                {styleOpt.label}
                              </span>
                              <span className="block text-[11px] text-[#607286] mt-0.5 hidden sm:block">
                                {styleOpt.description}
                              </span>
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* 2. เทกเจอร์บัตร */}
                  <div className="pt-5 border-t border-slate-100">
                    <p className="text-[15px] font-bold text-[#222831] mb-3 pl-0.5">
                      เทกเจอร์บัตร
                    </p>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                      {CARD_TEXTURES.map((tex) => {
                        const active = cardTexture === tex.id;
                        return (
                          <button
                            key={tex.id}
                            type="button"
                            onClick={() => {
                              setCardTexture(tex.id);
                              setSavedNotice(null);
                            }}
                            aria-pressed={active}
                            className={`rounded-[18px] p-2 border-2 flex flex-col items-center gap-1.5 transition-all active:scale-[0.96] cursor-pointer ${
                              active
                                ? 'border-[var(--app-accent)] bg-[#f4f8ff]'
                                : 'border-transparent bg-[#f4f7fb] hover:bg-[#ebf1f7]'
                            }`}
                          >
                            <span
                              className="relative w-full h-11 rounded-[12px] overflow-hidden block shadow-[inset_0_1px_2px_rgba(255,255,255,0.85)]"
                              style={{ background: activeFoilSwatch }}
                            >
                              <span
                                aria-hidden="true"
                                className="absolute inset-0 bg-white/30"
                              />
                              <span
                                aria-hidden="true"
                                className={`absolute inset-0 student-id-texture student-id-texture--${tex.id}`}
                              />
                              {active && (
                                <span className="absolute right-1.5 top-1.5 w-4 h-4 rounded-full bg-[#222831] text-white flex items-center justify-center">
                                  <Check className="w-2.5 h-2.5" strokeWidth={3} />
                                </span>
                              )}
                            </span>
                            <span className="text-[12.5px] font-medium text-[#2b3036] leading-tight">
                              {tex.label}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* 3. สีแวววาว BenchamaID */}
                  <div className="pt-5 border-t border-slate-100">
                    <p className="text-[15px] font-bold text-[#222831] mb-3 pl-0.5">
                      สีบัตรแวววาว
                    </p>
                    <div className="flex flex-wrap gap-2.5">
                      {CARD_FOILS.map((foil) => {
                        const active = cardFoil === foil.id;
                        return (
                          <button
                            key={foil.id}
                            type="button"
                            onClick={() => {
                              setCardFoil(foil.id);
                              setSavedNotice(null);
                            }}
                            aria-label={`สีแวววาว ${foil.label}`}
                            aria-pressed={active}
                            title={foil.label}
                            className={`w-10 h-10 rounded-full flex items-center justify-center transition-transform active:scale-[0.92] cursor-pointer shadow-[inset_0_1px_2px_rgba(255,255,255,0.85)] ${
                              active
                                ? 'ring-2 ring-offset-2 ring-[#313538] scale-105'
                                : 'hover:scale-105'
                            }`}
                            style={{ background: foil.swatchCss }}
                          >
                            {active && (
                              <Check
                                className="w-4 h-4 text-[#24292f]"
                                strokeWidth={3}
                              />
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* 4. ภาพพื้นหลัง BenchamaID (ปกหน้า / ปกหลัง) */}
                  <div className="pt-5 border-t border-slate-100 space-y-2.5">
                    <p className="text-[15px] font-bold text-[#222831] pl-0.5">
                      ภาพพื้นหลังบัตร
                    </p>
                    {renderCoverTiles()}
                  </div>

                  {/* 5. สีแอป */}
                  <div className="pt-5 border-t border-slate-100">
                    <p className="text-[15px] font-bold text-[#222831] mb-3 pl-0.5">
                      สีแอป
                    </p>
                    <div className="flex flex-wrap gap-2.5">
                      {APP_THEMES.map((theme) => {
                        const active = appTheme === theme.id;
                        return (
                          <button
                            key={theme.id}
                            type="button"
                            onClick={() => {
                              setAppTheme(theme.id);
                              onPreviewAppTheme(theme.id);
                            }}
                            aria-label={`สีแอป ${theme.label}`}
                            aria-pressed={active}
                            title={theme.label}
                            className={`w-10 h-10 rounded-full flex items-center justify-center transition-transform active:scale-[0.92] cursor-pointer ${
                              active
                                ? 'ring-2 ring-offset-2 ring-[#313538] scale-105'
                                : 'hover:scale-105'
                            }`}
                            style={{ backgroundColor: theme.swatch }}
                          >
                            {active && (
                              <Check
                                className="w-4 h-4 text-white drop-shadow-sm"
                                strokeWidth={3}
                              />
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </form>
              </section>
            </div>
          </>
        )}

        {/* Centered Responsive Save Confirmation Popup ("เรียบร้อยแล้ว") */}
        {toastNotice && (
          <ViewportPortal>
            <div
              role="status"
              aria-live="polite"
              className="fixed inset-0 z-[80] flex items-center justify-center p-5 pointer-events-none"
            >
              <div className="animate-benchama-modal rounded-3xl bg-[#166534] text-white px-7 py-4 shadow-[0_18px_40px_rgba(22,101,52,0.32)] flex items-center gap-2.5 text-[15px] font-semibold max-w-[calc(100vw-2.5rem)]">
                <CheckCircle2 className="w-5 h-5 shrink-0" strokeWidth={2.5} />
                <span>{toastNotice}</span>
              </div>
            </div>
          </ViewportPortal>
        )}

        {/* Password Confirmation Modal to unlock ซิงค์ข้อมูล */}
        {showUnlockModal && (
          <ViewportPortal lockScroll>
            <div
              className="fixed inset-0 z-[75] bg-slate-900/40 backdrop-blur-[3px] flex items-center justify-center p-4 sm:p-6 overflow-y-auto"
              role="dialog"
              aria-modal="true"
              aria-labelledby="unlock-sync-title"
              onClick={() => setShowUnlockModal(false)}
            >
              <form
                onSubmit={handleVerifySyncPassword}
                className="benchama-card animate-benchama-modal my-auto w-full max-w-[380px] p-6"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="flex items-center justify-between gap-3 mb-2">
                  <h3
                    id="unlock-sync-title"
                    className="text-[19px] font-bold text-[#2b3036]"
                  >
                    ยืนยันรหัสผ่าน
                  </h3>
                  <button
                    type="button"
                    onClick={() => setShowUnlockModal(false)}
                    aria-label="ปิดหน้าต่าง"
                    className="w-9 h-9 rounded-full flex items-center justify-center text-[#5f7690] hover:bg-slate-100 hover:text-[#2b3036] transition-colors cursor-pointer"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                <p className="text-[14px] leading-relaxed text-[#4b5b6c] mb-4">
                  กรอกรหัสผ่านบัญชี @{account.handle} เพื่อปลดล็อกการแก้ไขระดับชั้นและห้อง
                </p>

                {unlockError && (
                  <div
                    role="alert"
                    className="mb-3.5 flex items-start gap-2 rounded-2xl bg-[#fff1f2] px-3.5 py-2.5 text-[13px] text-[#b42318]"
                  >
                    <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
                    <span>{unlockError}</span>
                  </div>
                )}

                <div className="relative">
                  <input
                    type={showUnlockPassword ? 'text' : 'password'}
                    autoFocus
                    value={unlockPassword}
                    onChange={(e) => {
                      setUnlockPassword(e.target.value);
                      if (unlockError) setUnlockError(null);
                    }}
                    placeholder="รหัสผ่านของคุณ"
                    className="benchama-input w-full h-[46px] pl-4 pr-11 text-[15px]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowUnlockPassword((v) => !v)}
                    aria-label={showUnlockPassword ? 'ซ่อนรหัสผ่าน' : 'แสดงรหัสผ่าน'}
                    className="w-9 h-9 rounded-full flex items-center justify-center text-[#6d7e91] hover:text-[#2b3036] absolute right-1.5 top-1/2 -translate-y-1/2 cursor-pointer"
                  >
                    {showUnlockPassword ? (
                      <EyeOff className="w-4 h-4" />
                    ) : (
                      <Eye className="w-4 h-4" />
                    )}
                  </button>
                </div>

                <div className="mt-5 flex items-center justify-end gap-2.5">
                  <button
                    type="button"
                    onClick={() => setShowUnlockModal(false)}
                    className="h-[40px] px-4 rounded-full text-[14px] font-medium text-[#5f7690] hover:bg-slate-100 transition-colors cursor-pointer"
                  >
                    ยกเลิก
                  </button>
                  <button
                    type="submit"
                    disabled={unlockChecking}
                    className="benchama-primary-btn h-[40px] px-5 text-[14px] font-medium cursor-pointer"
                  >
                    {unlockChecking ? 'กำลังตรวจ...' : 'ยืนยัน'}
                  </button>
                </div>
              </form>
            </div>
          </ViewportPortal>
        )}

        {/* Sign Out Confirmation Modal */}
        {showSignOutConfirm && (
          <ViewportPortal lockScroll>
            <div
              className="fixed inset-0 z-[70] bg-slate-900/40 backdrop-blur-[3px] flex items-center justify-center p-4 sm:p-6 overflow-y-auto"
              role="dialog"
              aria-modal="true"
              aria-labelledby="signout-confirm-title"
              onClick={() => setShowSignOutConfirm(false)}
            >
              <div
                className="benchama-card animate-benchama-modal my-auto w-full max-w-[380px] max-h-[calc(100dvh-2rem)] overflow-y-auto p-6"
                onClick={(e) => e.stopPropagation()}
              >
                <h3
                  id="signout-confirm-title"
                  className="text-[19px] font-bold text-[#2b3036]"
                >
                  ยืนยันออกจากระบบ?
                </h3>
                <p className="mt-2 text-[14px] leading-relaxed text-[#4b5b6c]">
                  คุณต้องการออกจากบัญชีนี้ใช่หรือไม่ สามารถกลับเข้ามาใช้งานได้ทุกเมื่อ
                </p>

                <div className="mt-5 flex items-center justify-end gap-2.5">
                  <button
                    type="button"
                    onClick={() => setShowSignOutConfirm(false)}
                    className="h-[40px] px-4 rounded-full text-[14px] font-medium text-[#5f7690] hover:bg-slate-100 transition-colors cursor-pointer"
                  >
                    ยกเลิก
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowSignOutConfirm(false);
                      onSignOut();
                    }}
                    className="benchama-primary-btn h-[40px] px-5 text-[14px] font-medium cursor-pointer"
                  >
                    ออกจากระบบ
                  </button>
                </div>
              </div>
            </div>
          </ViewportPortal>
        )}

        {/* Cover Editor Modal (Front / Back) */}
        {editingCoverSide && (() => {
          const isFront = editingCoverSide === 'front';
          const currentUrl = isFront ? cardBgDataUrl : cardBackBgDataUrl;
          const label = isFront ? 'ปกหน้า' : 'ปกหลัง';
          const triggerUpload = () => {
            if (isFront) {
              bgFileInputRef.current?.click();
            } else {
              backBgFileInputRef.current?.click();
            }
          };
          const handleRemoveCover = () => {
            if (isFront) {
              setCardBgDataUrl(null);
            } else {
              setCardBackBgDataUrl(null);
            }
            setSavedNotice(null);
            setEditingCoverSide(null);
          };

          return (
            <ViewportPortal lockScroll>
              <div
                className="fixed inset-0 z-[70] bg-slate-900/40 backdrop-blur-[3px] flex items-center justify-center p-4 sm:p-6 overflow-y-auto"
                role="dialog"
                aria-modal="true"
                aria-labelledby="cover-editor-title"
                onClick={() => setEditingCoverSide(null)}
              >
                <div
                  className="benchama-card animate-benchama-modal my-auto w-full max-w-[380px] max-h-[calc(100dvh-2rem)] sm:max-h-[calc(100dvh-3rem)] overflow-y-auto p-5 sm:p-6"
                  onClick={(e) => e.stopPropagation()}
                >
                  <div className="flex items-center justify-between gap-3 mb-4">
                    <h3
                      id="cover-editor-title"
                      className="text-[19px] font-bold text-[#2b3036]"
                    >
                      แก้ไข{label}
                    </h3>
                    <button
                      type="button"
                      onClick={() => setEditingCoverSide(null)}
                      aria-label="ปิดหน้าต่าง"
                      className="w-9 h-9 rounded-full flex items-center justify-center text-[#5f7690] hover:bg-slate-100 hover:text-[#2b3036] transition-colors cursor-pointer"
                    >
                      <X className="w-5 h-5" />
                    </button>
                  </div>

                  {/* Large Preview */}
                  <button
                    type="button"
                    onClick={triggerUpload}
                    aria-label={`เลือกรูป${label}`}
                    className={`group relative aspect-[1.58/1] w-full rounded-[22px] overflow-hidden flex flex-col items-center justify-center cursor-pointer transition-all active:scale-[0.985] ${
                      currentUrl
                        ? 'shadow-[0_8px_24px_rgba(15,23,42,0.12)]'
                        : 'bg-[#e8edf2] hover:bg-[#dfe6ee] border border-[#d6dfe8]'
                    }`}
                  >
                    {currentUrl ? (
                      <>
                        <img
                          src={currentUrl}
                          alt={`ตัวอย่าง${label} BenchamaID`}
                          className="absolute inset-0 w-full h-full object-cover"
                        />
                        <span
                          aria-hidden="true"
                          className="absolute inset-0 bg-black/0 group-hover:bg-black/25 transition-colors flex items-center justify-center"
                        >
                          <Camera className="w-7 h-7 text-white opacity-0 group-hover:opacity-100 transition-opacity drop-shadow" />
                        </span>
                      </>
                    ) : (
                      <span className="flex flex-col items-center justify-center gap-1.5 text-[#5c6d80]">
                        <ImageIcon className="w-7 h-7" strokeWidth={2.1} />
                        <span className="text-[16px] font-semibold text-[#3f4d5c]">
                          เพิ่มรูป{label}
                        </span>
                      </span>
                    )}
                  </button>

                  {/* Actions */}
                  <div className="mt-5 flex flex-col gap-2.5">
                    <button
                      type="button"
                      onClick={triggerUpload}
                      className="w-full h-[46px] px-5 rounded-full border border-[var(--app-accent-soft)] bg-[var(--app-accent)] hover:bg-[var(--app-accent-hover)] text-white text-[15px] font-medium inline-flex items-center justify-center gap-2 transition-colors active:scale-[0.98] shadow-[0_4px_14px_var(--app-accent-shadow)] cursor-pointer"
                    >
                      <Camera className="w-4 h-4" strokeWidth={2.2} />
                      <span>{currentUrl ? 'เปลี่ยนรูปภาพ' : 'เลือกรูปภาพ'}</span>
                    </button>

                    {currentUrl && (
                      <button
                        type="button"
                        onClick={handleRemoveCover}
                        className="w-full h-[44px] px-5 rounded-full border border-[#f2c4c8] bg-white hover:bg-[#fff1f2] text-[#b42318] text-[14.5px] font-medium inline-flex items-center justify-center gap-2 transition-colors active:scale-[0.98] cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" strokeWidth={2.2} />
                        <span>ลบรูปเดิม</span>
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </ViewportPortal>
          );
        })()}

        {/* Delete Account Confirmation Modal (requires Reset Key + 3-day recovery policy) */}
        {showDeleteConfirm && (
          <ViewportPortal lockScroll>
            <div
              className="fixed inset-0 z-[75] bg-slate-900/40 backdrop-blur-[3px] flex items-center justify-center p-4 sm:p-6 overflow-y-auto"
              role="dialog"
              aria-modal="true"
              aria-labelledby="delete-account-title"
              onClick={() => setShowDeleteConfirm(false)}
            >
              <form
                onSubmit={handleConfirmDeleteAccount}
                className="benchama-card animate-benchama-modal my-auto w-full max-w-[380px] max-h-[calc(100dvh-2rem)] overflow-y-auto p-6"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="flex items-center justify-between gap-3">
                  <h3
                    id="delete-account-title"
                    className="text-[19px] font-bold text-[#2b3036]"
                  >
                    ยืนยันการลบบัญชี?
                  </h3>
                  <button
                    type="button"
                    onClick={() => setShowDeleteConfirm(false)}
                    aria-label="ปิดหน้าต่าง"
                    className="w-9 h-9 rounded-full flex items-center justify-center text-[#5f7690] hover:bg-slate-100 hover:text-[#2b3036] transition-colors cursor-pointer"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                <p className="mt-2 text-[14px] leading-relaxed text-[#4b5b6c]">
                  เมื่อยืนยันแล้ว บัญชีของคุณจะถูกซ่อนจากผู้อื่นและสามารถกู้คืนได้ภายใน{' '}
                  <span className="font-semibold text-[#b42318]">
                    {ACCOUNT_RECOVERY_DAYS} วัน
                  </span>{' '}
                  โดยการเข้าสู่ระบบอีกครั้ง หากพ้นกำหนดข้อมูลจะถูกลบถาวร
                </p>

                <div className="mt-4">
                  <label
                    htmlFor="delete-reset-key"
                    className="block text-[13.5px] font-medium text-[#313538] mb-1.5 pl-1"
                  >
                    กรอกคีย์สำหรับรีเซ็ตรหัสที่ตั้งไว้เพื่อลบบัญชี
                  </label>
                  <div className="relative">
                    <KeyRound
                      aria-hidden="true"
                      className="w-4 h-4 text-[#6d7e91] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none"
                    />
                    <input
                      id="delete-reset-key"
                      type={showDeleteResetKey ? 'text' : 'password'}
                      autoFocus
                      value={deleteResetKey}
                      onChange={(e) => {
                        setDeleteResetKey(e.target.value);
                        if (deleteError) setDeleteError(null);
                      }}
                      placeholder="คีย์สำหรับรีเซ็ตรหัส"
                      className="benchama-input w-full h-[46px] pl-10 pr-11 text-[15px]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowDeleteResetKey((v) => !v)}
                      aria-label={showDeleteResetKey ? 'ซ่อนคีย์' : 'แสดงคีย์'}
                      className="w-9 h-9 rounded-full flex items-center justify-center text-[#6d7e91] hover:text-[#2b3036] absolute right-1.5 top-1/2 -translate-y-1/2 cursor-pointer"
                    >
                      {showDeleteResetKey ? (
                        <EyeOff className="w-4 h-4" />
                      ) : (
                        <Eye className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                </div>

                {deleteError && (
                  <div
                    role="alert"
                    className="mt-3 flex items-start gap-2 rounded-2xl bg-[#fff1f2] px-3.5 py-2.5 text-[13px] text-[#b42318]"
                  >
                    <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
                    <span>{deleteError}</span>
                  </div>
                )}

                <div className="mt-5 flex items-center justify-end gap-2.5">
                  <button
                    type="button"
                    onClick={() => setShowDeleteConfirm(false)}
                    className="h-[40px] px-4 rounded-full text-[14px] font-medium text-[#5f7690] hover:bg-slate-100 transition-colors cursor-pointer"
                  >
                    ยกเลิก
                  </button>
                  <button
                    type="submit"
                    disabled={deleteChecking || !deleteResetKey.trim()}
                    className="h-[40px] px-5 rounded-full bg-[#dc2626] hover:bg-[#b91c1c] disabled:opacity-50 disabled:cursor-not-allowed text-white text-[14px] font-medium transition-colors cursor-pointer"
                  >
                    {deleteChecking ? 'กำลังตรวจ...' : 'ยืนยันลบบัญชี'}
                  </button>
                </div>
              </form>
            </div>
          </ViewportPortal>
        )}
      </div>
    );
  }

  /* -------------------- MAIN VIEW: BenchamaID -------------------- */
  return (
    <div
      key="card"
      className="animate-benchama-page w-full max-w-[440px] md:max-w-[880px] lg:max-w-[1000px] mx-auto px-5 sm:px-6 md:px-8 pt-10 sm:pt-12 md:pt-14 pb-28"
    >
      <header className="mb-6">
        <h1 className="text-[28px] sm:text-[32px] leading-tight font-bold tracking-[-0.02em] text-[#222831]">
          BenchamaID
        </h1>
      </header>

      <div className="grid grid-cols-1 md:grid-cols-[minmax(0,360px)_minmax(0,1fr)] lg:grid-cols-[minmax(0,400px)_minmax(0,1fr)] gap-3.5 md:gap-8 lg:gap-10 items-start">
        {/* Left column: 3D BenchamaID card + actions + summary + schedules */}
        <div className="min-w-0 md:sticky md:top-8">
          {/* 1. Interactive 3D Holographic BenchamaID Card */}
          <StudentIdCard3D
            account={account}
            todayRecord={todayRecord}
            foilId={resolveCardFoil(account.profile.cardFoil)}
            textureId={resolveCardTexture(account.profile.cardTexture)}
            cardStyle={resolveCardStyle(account.profile.cardStyle)}
          />

          {/* 2. Account Edit & Share Card Action Row */}
          <div className="mt-3.5 grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={openAccountCenter}
              className="h-[50px] px-4 rounded-full bg-white hover:bg-[#f2f7ff] text-[#2b3036] text-[15px] font-medium shadow-[0_10px_28px_rgba(34,102,184,0.09),0_2px_8px_rgba(15,23,42,0.04)] active:scale-[0.97] transition-all duration-150 inline-flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer"
            >
              <User className="w-[17px] h-[17px] text-[#313538] shrink-0" strokeWidth={2.2} />
              <span>ศูนย์บัญชี</span>
            </button>

            <button
              type="button"
              onClick={() => setShowShareCard(true)}
              className="h-[50px] px-4 rounded-full bg-white hover:bg-[#f2f7ff] text-[#2b3036] text-[15px] font-medium shadow-[0_10px_28px_rgba(34,102,184,0.09),0_2px_8px_rgba(15,23,42,0.04)] active:scale-[0.97] transition-all duration-150 inline-flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer"
            >
              <Share2 className="w-[17px] h-[17px] text-[#313538] shrink-0" strokeWidth={2.2} />
              <span>แชร์การ์ด</span>
            </button>
          </div>

          {/* 3. Activity Summary (long capsule + round edit button on mobile, iPad & desktop) */}
          <ActivityOverviewCard
            account={account}
            isOwner
            compactMobile
            className="mt-3"
            onDataChanged={onTodayRecordChange}
            refreshSignal={todayRecord?.updatedAt}
          />

          {/* 4. Class & Exam Schedules (two side-by-side capsules on mobile, iPad & desktop) */}
          <ScheduleUploadSection
            profile={account.profile}
            schedules={schedules}
            compactMobile
            className="mt-3"
            onSchedulesChange={onSchedulesChange}
            scanningStatus={scanningStatus}
            scanErrors={scanErrors}
            onUploadSchedule={onUploadSchedule}
            onClearScanError={onClearScanError}
          />
        </div>

        {/* Right column: User's authored Tasks & Discussion Posts only */}
        <div className="min-w-0">
          <UserPostsSection
            targetAccount={account}
            viewerAccount={account}
            className="mt-0"
          />
        </div>
      </div>

      {/* Share Card full-screen animated gradient overlay */}
      {showShareCard && (
        <ShareCardView
          account={account}
          todayRecord={todayRecord}
          onClose={() => setShowShareCard(false)}
          onOpenDm={onOpenDm}
        />
      )}

      {/* Centered Responsive Save Confirmation Popup ("เรียบร้อยแล้ว") after closing Account Center */}
      {toastNotice && (
        <ViewportPortal>
          <div
            role="status"
            aria-live="polite"
            className="fixed inset-0 z-[80] flex items-center justify-center p-5 pointer-events-none"
          >
            <div className="animate-benchama-modal rounded-3xl bg-[#166534] text-white px-7 py-4 shadow-[0_18px_40px_rgba(22,101,52,0.32)] flex items-center gap-2.5 text-[15px] font-semibold max-w-[calc(100vw-2.5rem)]">
              <CheckCircle2 className="w-5 h-5 shrink-0" strokeWidth={2.5} />
              <span>{toastNotice}</span>
            </div>
          </div>
        </ViewportPortal>
      )}
    </div>
  );
}
