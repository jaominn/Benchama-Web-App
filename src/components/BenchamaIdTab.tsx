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
  Award,
  Bell,
  Camera,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Eye,
  EyeOff,
  FileText,
  Globe,
  Image as ImageIcon,
  Info,
  KeyRound,
  Link2,
  Lock,
  LogOut,
  Palette,
  Pencil,
  Settings,
  Share2,
  ShieldCheck,
  Sparkles,
  Trash2,
  User,
  UserCog,
  X,
} from './AppIcons';
import {
  ACCOUNT_RECOVERY_DAYS,
  GRADE_OPTIONS,
  ROOM_OPTIONS,
  adminResetAccountPassword,
  changeAccountPassword,
  changeAccountResetKey,
  changeAccountUsername,
  cleanHandle,
  formatBaseRoomSyncCode,
  formatClassLabel,
  getAccountGrantedBadges,
  hasAnyBadge,
  hasVerifiedCheckmarkBadge,
  isBadgeManagerAccount,
  isOfficialSystemAccount,
  isSpecialNaAccount,
  isWarningVisibleOnCard,
  normalizeGradeChoice,
  normalizeRoomChoice,
  resizeImageFileToDataUrl,
  resolveAccountBadge,
  saveBenchamaProfile,
  softDeleteAccount,
  submitWarningAppeal,
  verifyAccountPassword,
  verifyAccountPasswordAndResetKey,
  verifyAccountResetKey,
  type BenchamaAccount,
  type WarningEntry,
} from '../lib/benchamaAuth';
import type { AttendanceRecord } from '../lib/benchamaData';
import { APP_VERSION_LABEL } from '../lib/appVersion';
import { useAppLanguage } from '../lib/benchamaI18n';
import type { AccountSchedules } from '../lib/benchamaSchedule';
import { NotificationBellButton } from './NotificationsCenter';
import {
  APP_BG_TEXTURES,
  APP_LANGUAGES,
  APP_THEMES,
  CARD_FOILS,
  CARD_STYLES,
  CARD_TEXTURES,
  isBadgeOnlyCardFoil,
  resolveAppBgTexture,
  resolveAppLanguage,
  resolveAppTheme,
  resolveCardFoil,
  resolveCardStyle,
  resolveCardTexture,
  type AppBgTextureId,
  type AppLanguage,
  type AppThemeId,
  type CardFoilId,
  type CardStyleId,
  type CardTextureId,
} from '../lib/benchamaTheme';
import { AccountVerificationPanel } from './AccountVerificationPanel';
import { ActivityOverviewCard } from './ActivityOverviewCard';
import { AppActivityPanel } from './AppActivityPanel';
import { DataControlsPanel } from './DataControlsPanel';
import { FixedHeaderFadeScrim } from './FixedHeaderFadeScrim';
import { DATA_EVENTS } from '../lib/benchamaEvents';
import {
  LEGAL_DOCUMENTS,
  LEGAL_PENDING_MESSAGE_EN,
  LEGAL_PENDING_MESSAGE_TH,
  isConfiguredLegalUrl,
} from '../lib/benchamaLegal';
import { getFollowCounts } from '../lib/benchamaSocial';
import { FollowListModal, type FollowListMode } from './FollowListModal';
import { useProfilePreview } from './ProfilePreviewContext';
import { NotificationSettingsPanel } from './NotificationSettingsPanel';
import { ScheduleUploadSection } from './ScheduleUploadSection';
import { ShareCardView } from './ShareCardView';
import { StudentIdCard3D } from './StudentIdCard3D';
import { UserPostsSection } from './UserPostsSection';
import { VerifiedBadge } from './VerifiedBadge';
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
  onPreviewAppBgTexture: (texture: AppBgTextureId | null) => void;
  onPreviewAppLanguage: (lang: AppLanguage | null) => void;
  onSchedulesChange: (next: AccountSchedules) => void;
  onAccountUpdate: (account: BenchamaAccount) => void;
  onTodayRecordChange?: (record: AttendanceRecord | null) => void;
  onOpenDm?: (peerAccountId: string) => void;
  onSignOut: () => void;
  openAccountSubViewIntent?: {
    subView: 'notifications';
    nonce: number;
    fromNotifications?: boolean;
  } | null;
  onConsumeAccountSubViewIntent?: () => void;
  onReturnToNotifications?: () => void;
  initialView?: 'card' | 'account';
  onClose?: () => void;
  adminManager?: { id: string; handle: string } | null;
}

type IdSubView = 'card' | 'account';
type AccountSubView =
  | 'menu'
  | 'edit'
  | 'customize'
  | 'security'
  | 'security-password'
  | 'security-reset-key'
  | 'notifications'
  | 'data-controls'
  | 'general'
  | 'verification'
  | 'activity'
  | 'about';

export function BenchamaIdTab({
  account,
  todayRecord,
  schedules,
  scanningStatus,
  scanErrors,
  onUploadSchedule,
  onClearScanError,
  onPreviewAppTheme,
  onPreviewAppBgTexture,
  onPreviewAppLanguage,
  onSchedulesChange,
  onAccountUpdate,
  onTodayRecordChange,
  onOpenDm,
  onSignOut,
  openAccountSubViewIntent,
  onConsumeAccountSubViewIntent,
  onReturnToNotifications,
  initialView,
  onClose,
  adminManager,
}: BenchamaIdTabProps) {
  const { t } = useAppLanguage();
  const isAdminManaging = Boolean(
    adminManager && isBadgeManagerAccount(adminManager.handle)
  );
  const [view, setView] = useState<IdSubView>(initialView ?? 'card');
  const [accountSubView, setAccountSubView] = useState<AccountSubView>('menu');
  const [notifReturnToCenter, setNotifReturnToCenter] = useState(false);
  const [dataControlsReturnToSummary, setDataControlsReturnToSummary] = useState(false);
  const [reopenActivitySummaryNonce, setReopenActivitySummaryNonce] = useState(0);
  const [isClosingLayer1, setIsClosingLayer1] = useState(false);
  const [isClosingLayer2, setIsClosingLayer2] = useState(false);
  const [isClosingLayer3, setIsClosingLayer3] = useState(false);
  const layer1CloseTimerRef = useRef<number | null>(null);
  const layer2CloseTimerRef = useRef<number | null>(null);
  const layer3CloseTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (layer1CloseTimerRef.current !== null) {
        window.clearTimeout(layer1CloseTimerRef.current);
      }
      if (layer2CloseTimerRef.current !== null) {
        window.clearTimeout(layer2CloseTimerRef.current);
      }
      if (layer3CloseTimerRef.current !== null) {
        window.clearTimeout(layer3CloseTimerRef.current);
      }
    };
  }, []);

  const clearLayerCloseTimers = () => {
    if (layer1CloseTimerRef.current !== null) {
      window.clearTimeout(layer1CloseTimerRef.current);
      layer1CloseTimerRef.current = null;
    }
    if (layer2CloseTimerRef.current !== null) {
      window.clearTimeout(layer2CloseTimerRef.current);
      layer2CloseTimerRef.current = null;
    }
    if (layer3CloseTimerRef.current !== null) {
      window.clearTimeout(layer3CloseTimerRef.current);
      layer3CloseTimerRef.current = null;
    }
    setIsClosingLayer1(false);
    setIsClosingLayer2(false);
    setIsClosingLayer3(false);
  };

  useEffect(() => {
    if (!openAccountSubViewIntent) return;
    clearLayerCloseTimers();
    setView('account');
    setAccountSubView(openAccountSubViewIntent.subView);
    setNotifReturnToCenter(Boolean(openAccountSubViewIntent.fromNotifications));
    onConsumeAccountSubViewIntent?.();
  }, [openAccountSubViewIntent, onConsumeAccountSubViewIntent]);
  const [showShareCard, setShowShareCard] = useState(false);
  const [showCardPreview, setShowCardPreview] = useState(false);

  const [displayName, setDisplayName] = useState(account.profile.displayName);
  const [usernameDraft, setUsernameDraft] = useState(account.handle);
  const [editingUsername, setEditingUsername] = useState(false);
  const [usernameBusy, setUsernameBusy] = useState(false);
  const [usernameError, setUsernameError] = useState<string | null>(null);
  const [gradeLevel, setGradeLevel] = useState(() =>
    normalizeGradeChoice(account.profile.gradeLevel || account.profile.classroom, account.handle)
  );
  const [room, setRoom] = useState(() =>
    normalizeRoomChoice(account.profile.room || account.profile.classroom, account.handle)
  );
  const [syncUnlocked, setSyncUnlocked] = useState(isAdminManaging);
  const [showUnlockModal, setShowUnlockModal] = useState(false);
  const [unlockPassword, setUnlockPassword] = useState('');
  const [showUnlockPassword, setShowUnlockPassword] = useState(false);
  const [unlockError, setUnlockError] = useState<string | null>(null);
  const [unlockChecking, setUnlockChecking] = useState(false);
  const [customSyncCode, setCustomSyncCode] = useState(account.profile.customSyncCode ?? '');
  const [customButtonLabel, setCustomButtonLabel] = useState(account.profile.customButtonLabel ?? '');
  const [customButtonUrl, setCustomButtonUrl] = useState(account.profile.customButtonUrl ?? '');
  const [teacherRoleTitle, setTeacherRoleTitle] = useState<'ครูประจำชั้น' | 'ครูที่ปรึกษา'>(
    account.profile.teacherRoleTitle || 'ครูประจำชั้น'
  );
  const [directSubViewReturnToCard, setDirectSubViewReturnToCard] = useState(false);
  const [hasSeenCustomize, setHasSeenCustomize] = useState<boolean>(() => {
    try {
      return localStorage.getItem(`benchamaid_seen_customize_${account.id}`) === '1';
    } catch {
      return false;
    }
  });
  useEffect(() => {
    try {
      setHasSeenCustomize(
        localStorage.getItem(`benchamaid_seen_customize_${account.id}`) === '1'
      );
    } catch {
      setHasSeenCustomize(false);
    }
  }, [account.id]);
  const { openProfile } = useProfilePreview();
  const [followListMode, setFollowListMode] = useState<FollowListMode | null>(null);
  const [followVersion, setFollowVersion] = useState(0);

  useEffect(() => {
    const bump = () => setFollowVersion((v) => v + 1);
    window.addEventListener(DATA_EVENTS.follows, bump);
    window.addEventListener(DATA_EVENTS.blocks, bump);
    return () => {
      window.removeEventListener(DATA_EVENTS.follows, bump);
      window.removeEventListener(DATA_EVENTS.blocks, bump);
    };
  }, []);

  const ownFollowCounts = useMemo(() => {
    void followVersion;
    return getFollowCounts(account.id);
  }, [account.id, followVersion]);

  const [activeWarningModal, setActiveWarningModal] = useState<WarningEntry | null>(null);
  const [appealReason, setAppealReason] = useState('');
  const [appealError, setAppealError] = useState<string | null>(null);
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
  const [appBgTexture, setAppBgTexture] = useState<AppBgTextureId>(() =>
    resolveAppBgTexture(account.profile.appBgTexture)
  );
  const [appLanguage, setAppLanguage] = useState<AppLanguage>(() =>
    resolveAppLanguage(account.profile.appLanguage)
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
  // Security sub-page states
  const [pwStep, setPwStep] = useState<'verify' | 'create'>(() =>
    isAdminManaging ? 'create' : 'verify'
  );
  const [secCurrentPw, setSecCurrentPw] = useState('');
  const [secConfirmCurrentPw, setSecConfirmCurrentPw] = useState('');
  const [secResetKey, setSecResetKey] = useState('');
  const [secNewPw, setSecNewPw] = useState('');
  const [secConfirmPw, setSecConfirmPw] = useState('');
  const [showSecPw, setShowSecPw] = useState(false);
  const [secPwError, setSecPwError] = useState<string | null>(null);
  const [secPwBusy, setSecPwBusy] = useState(false);
  const [rkCurrentPw, setRkCurrentPw] = useState('');
  const [rkConfirmPw, setRkConfirmPw] = useState('');
  const [rkOldKey, setRkOldKey] = useState('');
  const [rkNewKey, setRkNewKey] = useState('');
  const [showRkFields, setShowRkFields] = useState(false);
  const [rkError, setRkError] = useState<string | null>(null);
  const [rkBusy, setRkBusy] = useState(false);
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
    setUsernameDraft(account.handle);
    setEditingUsername(false);
    setUsernameError(null);
    setGradeLevel(
      normalizeGradeChoice(account.profile.gradeLevel || account.profile.classroom, account.handle)
    );
    setRoom(
      normalizeRoomChoice(account.profile.room || account.profile.classroom, account.handle)
    );
    setCustomSyncCode(account.profile.customSyncCode ?? '');
    setCustomButtonLabel(account.profile.customButtonLabel ?? '');
    setCustomButtonUrl(account.profile.customButtonUrl ?? '');
    setTeacherRoleTitle(account.profile.teacherRoleTitle || 'ครูประจำชั้น');
    setBio(account.profile.bio);
    setAvatarDataUrl(account.profile.avatarDataUrl);
    setCardBgDataUrl(account.profile.cardBgDataUrl ?? null);
    setCardBackBgDataUrl(account.profile.cardBackBgDataUrl ?? null);
    setAppTheme(resolveAppTheme(account.profile.appTheme));
    setAppBgTexture(resolveAppBgTexture(account.profile.appBgTexture));
    setAppLanguage(resolveAppLanguage(account.profile.appLanguage));
    setCardFoil(resolveCardFoil(account.profile.cardFoil));
    setCardTexture(resolveCardTexture(account.profile.cardTexture));
    setCardStyle(resolveCardStyle(account.profile.cardStyle));
  };

  const resetSecurityDrafts = () => {
    setPwStep('verify');
    setSecCurrentPw('');
    setSecConfirmCurrentPw('');
    setSecResetKey('');
    setSecNewPw('');
    setSecConfirmPw('');
    setShowSecPw(false);
    setSecPwError(null);
    setRkCurrentPw('');
    setRkConfirmPw('');
    setRkOldKey('');
    setRkNewKey('');
    setShowRkFields(false);
    setRkError(null);
  };

  const openAccountCenter = () => {
    clearLayerCloseTimers();
    syncDraftFromAccount();
    resetSecurityDrafts();
    setSyncUnlocked(isAdminManaging);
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
    setNotifReturnToCenter(false);
    setDataControlsReturnToSummary(false);
    setDirectSubViewReturnToCard(false);
    setAccountSubView('menu');
    onPreviewAppTheme(null);
    onPreviewAppBgTexture(null);
    onPreviewAppLanguage(null);
    setView('account');
  };

  const closeLayer1 = () => {
    if (isClosingLayer1) return;
    setIsClosingLayer1(true);
    layer1CloseTimerRef.current = window.setTimeout(() => {
      layer1CloseTimerRef.current = null;
      setIsClosingLayer1(false);
      if (onClose) {
        onClose();
        return;
      }
      resetSecurityDrafts();
      setSyncUnlocked(isAdminManaging);
      setSavedNotice(null);
      setError(null);
      onPreviewAppTheme(null);
      onPreviewAppBgTexture(null);
      onPreviewAppLanguage(null);
      setView('card');
      setAccountSubView('menu');
    }, 280);
  };

  const closeLayer2 = (revertDrafts = true) => {
    if (isClosingLayer2) return;
    setIsClosingLayer2(true);
    layer2CloseTimerRef.current = window.setTimeout(() => {
      layer2CloseTimerRef.current = null;
      setIsClosingLayer2(false);
      setSyncUnlocked(revertDrafts ? isAdminManaging : false);
      setSavedNotice(null);
      setError(null);
      onPreviewAppTheme(null);
      onPreviewAppBgTexture(null);
      onPreviewAppLanguage(null);
      if (revertDrafts) {
        syncDraftFromAccount();
        resetSecurityDrafts();
      }
      if (notifReturnToCenter) {
        setNotifReturnToCenter(false);
        setView('card');
        setAccountSubView('menu');
        onReturnToNotifications?.();
        return;
      }
      if (dataControlsReturnToSummary) {
        setDataControlsReturnToSummary(false);
        setView('card');
        setAccountSubView('menu');
        setReopenActivitySummaryNonce(Date.now());
        return;
      }
      if (directSubViewReturnToCard) {
        setDirectSubViewReturnToCard(false);
        setView('card');
        setAccountSubView('menu');
        return;
      }
      setAccountSubView('menu');
    }, 280);
  };

  const closeLayer3 = (resetDrafts = true) => {
    if (isClosingLayer3) return;
    setIsClosingLayer3(true);
    layer3CloseTimerRef.current = window.setTimeout(() => {
      layer3CloseTimerRef.current = null;
      setIsClosingLayer3(false);
      if (resetDrafts) {
        resetSecurityDrafts();
      }
      setAccountSubView('security');
    }, 280);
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

  const handleSaveUsernameOnly = async () => {
    setUsernameError(null);
    setError(null);
    setSavedNotice(null);
    setUsernameBusy(true);
    try {
      const res = await changeAccountUsername({
        accountId: account.id,
        newUsername: usernameDraft,
      });
      if (!res.ok) {
        setUsernameError(res.error);
        return;
      }
      setUsernameDraft(res.account.handle);
      setEditingUsername(false);
      onAccountUpdate(res.account);
      setToastNotice(t('เปลี่ยนชื่อผู้ใช้เรียบร้อยแล้ว', 'Username updated'));
    } finally {
      setUsernameBusy(false);
    }
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setUsernameError(null);
    setSavedNotice(null);

    let activeAccount = account;
    const desiredHandle = cleanHandle(usernameDraft);
    if (editingUsername || desiredHandle !== account.handle) {
      setUsernameBusy(true);
      try {
        const userRes = await changeAccountUsername({
          accountId: account.id,
          newUsername: usernameDraft,
        });
        if (!userRes.ok) {
          setUsernameError(userRes.error);
          setError(userRes.error);
          return;
        }
        activeAccount = userRes.account;
        setUsernameDraft(activeAccount.handle);
        setEditingUsername(false);
      } finally {
        setUsernameBusy(false);
      }
    }

    const res = saveBenchamaProfile(activeAccount.id, {
      displayName: displayName.trim() || activeAccount.handle,
      gradeLevel,
      room,
      birthday: '',
      studentId: '',
      showStudentIdOnCard: false,
      bio,
      avatarDataUrl,
      cardBgDataUrl,
      cardBackBgDataUrl,
      appTheme,
      appBgTexture,
      appLanguage,
      cardFoil:
        isBadgeOnlyCardFoil(cardFoil) && !hasVerifiedCheckmarkBadge(activeAccount)
          ? resolveCardFoil(activeAccount.profile.cardFoil)
          : cardFoil,
      cardTexture,
      cardStyle,
      teacherRoleTitle,
      customSyncCode: hasAnyBadge(activeAccount) ? customSyncCode.trim() : activeAccount.profile.customSyncCode,
      customButtonLabel: hasVerifiedCheckmarkBadge(activeAccount) ? customButtonLabel.trim() : activeAccount.profile.customButtonLabel,
      customButtonUrl: hasVerifiedCheckmarkBadge(activeAccount) ? customButtonUrl.trim() : activeAccount.profile.customButtonUrl,
    });
    if (!res.ok) {
      setError(res.error);
      return;
    }
    setSyncUnlocked(false);
    onPreviewAppTheme(null);
    onPreviewAppBgTexture(null);
    onPreviewAppLanguage(null);
    onAccountUpdate(res.account);
    setSavedNotice(appLanguage === 'en' ? 'Saved' : 'เรียบร้อยแล้ว');
    setToastNotice(appLanguage === 'en' ? 'Saved' : 'เรียบร้อยแล้ว');
    closeLayer2(false);
  };

  const handleVerifyPasswordStepSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSecPwError(null);
    setSecPwBusy(true);
    try {
      const res = await verifyAccountPasswordAndResetKey({
        accountId: account.id,
        currentPassword: secCurrentPw,
        confirmPassword: secConfirmCurrentPw,
        resetKey: secResetKey,
      });
      if (!res.ok) {
        setSecPwError(res.error);
        return;
      }
      setSecNewPw('');
      setSecConfirmPw('');
      setPwStep('create');
    } finally {
      setSecPwBusy(false);
    }
  };

  const handleChangePasswordSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSecPwError(null);
    setSecPwBusy(true);
    try {
      if (isAdminManaging && adminManager) {
        const res = await adminResetAccountPassword({
          adminAccountId: adminManager.id,
          adminHandle: adminManager.handle,
          targetAccountId: account.id,
          newPassword: secNewPw,
          confirmPassword: secConfirmPw,
        });
        if (!res.ok) {
          setSecPwError(res.error);
          return;
        }
        onAccountUpdate(res.account);
        closeLayer3(true);
        setToastNotice(t('เปลี่ยนรหัสผ่านให้ผู้ใช้เรียบร้อยแล้ว', 'Password updated for user'));
        return;
      }
      const res = await changeAccountPassword({
        accountId: account.id,
        currentPassword: secCurrentPw,
        resetKey: secResetKey,
        newPassword: secNewPw,
        confirmPassword: secConfirmPw,
      });
      if (!res.ok) {
        setSecPwError(res.error);
        return;
      }
      onAccountUpdate(res.account);
      closeLayer3(true);
      setToastNotice(t('เปลี่ยนรหัสผ่านเรียบร้อยแล้ว', 'Password updated'));
    } finally {
      setSecPwBusy(false);
    }
  };

  const handleChangeResetKeySubmit = async (e: FormEvent) => {
    e.preventDefault();
    setRkError(null);
    setRkBusy(true);
    try {
      const res = await changeAccountResetKey({
        accountId: account.id,
        currentPassword: rkCurrentPw,
        confirmPassword: rkConfirmPw,
        currentResetKey: rkOldKey,
        newResetKey: rkNewKey,
      });
      if (!res.ok) {
        setRkError(res.error);
        return;
      }
      onAccountUpdate(res.account);
      closeLayer3(true);
      setToastNotice(t('เปลี่ยนคีย์ความปลอดภัยเรียบร้อยแล้ว', 'Security key updated'));
    } finally {
      setRkBusy(false);
    }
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
    const previewHandle = cleanHandle(usernameDraft) || account.handle;
    const isSpecialNa = isSpecialNaAccount(previewHandle);
    const trimmedGrade = isSpecialNa ? 'N' : gradeLevel.trim();
    const trimmedRoom = isSpecialNa ? 'A' : room.trim();
    const classroom = isSpecialNa
      ? 'N/A'
      : trimmedGrade && trimmedRoom
        ? `${trimmedGrade}/${trimmedRoom}`
        : trimmedGrade || (trimmedRoom ? `ห้อง ${trimmedRoom}` : '');
    return {
      ...account,
      handle: previewHandle,
      username: previewHandle.toLowerCase(),
      profile: {
        ...account.profile,
        displayName: displayName.trim() || previewHandle,
        gradeLevel: trimmedGrade,
        room: trimmedRoom,
        classroom,
        birthday: '',
        studentId: '',
        showStudentIdOnCard: false,
        bio: bio.trim(),
        avatarDataUrl,
        cardBgDataUrl,
        cardBackBgDataUrl,
        appTheme,
        cardFoil,
        cardTexture,
        cardStyle,
        teacherRoleTitle,
        customSyncCode: hasAnyBadge(account) ? customSyncCode.trim() : account.profile.customSyncCode,
      },
    };
  }, [
    account,
    appTheme,
    avatarDataUrl,
    bio,
    cardBackBgDataUrl,
    cardBgDataUrl,
    cardFoil,
    cardStyle,
    cardTexture,
    displayName,
    gradeLevel,
    room,
    teacherRoleTitle,
    customSyncCode,
    usernameDraft,
  ]);

  const activeFoilSwatch =
    CARD_FOILS.find((f) => f.id === cardFoil)?.swatchCss ??
    CARD_FOILS[0].swatchCss;
  const savedSyncCode = formatBaseRoomSyncCode(account.profile, account.handle);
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

  const isSecurityDeepView =
    accountSubView === 'security-password' || accountSubView === 'security-reset-key';
  const showAccountLayer1 =
    view === 'account' &&
    !directSubViewReturnToCard &&
    !notifReturnToCenter &&
    !dataControlsReturnToSummary;
  const showAccountLayer2 = view === 'account' && accountSubView !== 'menu';
  const showAccountLayer3 = view === 'account' && isSecurityDeepView;
  const level2SubView = isSecurityDeepView ? 'security' : accountSubView;

  const level2Title =
    level2SubView === 'edit'
      ? t('แก้ไขข้อมูล', 'Edit Profile')
      : level2SubView === 'customize'
        ? t('ปรับแต่งบัตร', 'Customize Card')
        : level2SubView === 'security'
          ? t('รหัสผ่านและความปลอดภัย', 'Password & Security')
          : level2SubView === 'notifications'
            ? t('การแจ้งเตือน', 'Notifications')
            : level2SubView === 'data-controls'
              ? t('ควบคุมข้อมูล', 'Data Controls')
              : level2SubView === 'verification'
                ? t('การยืนยันบัญชี', 'Account Verification')
                : level2SubView === 'activity'
                  ? t('กิจกรรมภายในแอป', 'App Activity')
                  : level2SubView === 'about'
                    ? t('เกี่ยวกับแอป', 'About App')
                    : t('การตั้งค่าทั่วไป', 'General Settings');

  const level2SaveFormId =
    level2SubView === 'edit'
      ? 'account-edit-form'
      : level2SubView === 'customize'
        ? 'account-customize-form'
        : level2SubView === 'general'
          ? 'account-general-form'
          : null;

  const layer3Title =
    accountSubView === 'security-password'
      ? pwStep === 'create'
        ? t('สร้างรหัสผ่านใหม่', 'Create New Password')
        : t('เปลี่ยนรหัสผ่าน', 'Change Password')
      : t('เปลี่ยนคีย์ความปลอดภัย', 'Change Security Key');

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
    <>
      {view === 'account' && (
        <>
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

          {/* ---------- LAYER 1: HUB MENU (ศูนย์บัญชี) ---------- */}
          {showAccountLayer1 && (
            <ViewportPortal lockScroll>
              <div
                className={`${
                  isClosingLayer1
                    ? 'animate-benchama-slide-right-exit'
                    : 'animate-benchama-slide-right'
                } fixed inset-0 ${
                  onClose ? 'z-[106]' : 'z-[70]'
                } benchama-backdrop flex flex-col overflow-hidden`}
              >
                <header
                  className="relative z-30 shrink-0 pointer-events-none px-5 sm:px-6 md:px-8 pb-3"
                  style={{ paddingTop: 'calc(env(safe-area-inset-top, 0px) + 0.75rem)' }}
                >
                  <FixedHeaderFadeScrim height="6.25rem" />
                  <div className="relative z-10 w-full max-w-[440px] md:max-w-[820px] lg:max-w-[1040px] mx-auto min-h-[56px] flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={closeLayer1}
                      aria-label={t('ย้อนกลับ', 'Back')}
                      className="pointer-events-auto w-[48px] h-[48px] rounded-full bg-white/92 hover:bg-white shadow-[0_2px_6px_rgba(15,23,42,0.04),0_8px_22px_-3px_rgba(15,23,42,0.09)] flex items-center justify-center text-[#2b3036] benchama-press transition-all shrink-0 cursor-pointer"
                    >
                      <ChevronLeft className="w-6 h-6" strokeWidth={2.3} />
                    </button>

                    <h1 className="pointer-events-none absolute left-1/2 -translate-x-1/2 max-w-[calc(100%-176px)] sm:max-w-[calc(100%-220px)] text-[18px] sm:text-[20px] font-bold tracking-[-0.015em] text-[#222831] truncate text-center [text-shadow:0_1px_10px_rgba(255,255,255,0.92)]">
                      {t('ศูนย์บัญชี', 'Account Center')}
                    </h1>

                    <div className="w-[48px] shrink-0" aria-hidden="true" />
                  </div>
                </header>

                <div className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden overscroll-y-contain touch-pan-y pt-2 pb-28 benchama-edge-fade-y">
                  <div className="w-full max-w-[440px] md:max-w-[820px] lg:max-w-[1040px] mx-auto px-5 sm:px-6 md:px-8">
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

              {/* Right column: interactive profile banner, categories, sign out */}
              <div className="min-w-0 space-y-3 benchama-stagger">
                {/* Tappable Profile Banner -> opens live 3D Card Preview */}
                <button
                  type="button"
                  onClick={() => setShowCardPreview(true)}
                  aria-label={t('แตะเพื่อดูตัวอย่างบัตร BenchamaID', 'Tap to preview BenchamaID card')}
                  className="group w-full benchama-capsule animate-benchama-card p-2.5 pr-4 flex items-center gap-3.5 text-left cursor-pointer"
                >
                  <div className="w-13 h-13 rounded-full bg-[#f5f6f8] border border-[#e6eaef] flex items-center justify-center overflow-hidden shrink-0 transition-transform duration-200 group-hover:scale-[1.03]">
                    {account.profile.avatarDataUrl ? (
                      <img
                        src={account.profile.avatarDataUrl}
                        alt={account.profile.displayName || account.handle}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <User className="w-6 h-6 text-[#64748b]" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-[16.5px] font-bold text-[#222831] flex items-center gap-1.5 min-w-0 leading-snug">
                      <span className="truncate">
                        {account.profile.displayName || account.handle}
                      </span>
                      <VerifiedBadge
                        handle={account.handle}
                        className="w-[17px] h-[17px]"
                      />
                    </p>
                    <p className="text-[13px] text-[#64748b] truncate">
                      @{account.handle}
                      {savedClassLabel ? ` · ${savedClassLabel}` : ''}
                      {savedSyncCode ? ` · ${savedSyncCode}` : ''}
                    </p>
                  </div>
                  <span className="h-9 px-3.5 rounded-full bg-[#f5f6f8] text-[#313538] text-[12.5px] font-semibold inline-flex items-center gap-1.5 shrink-0 transition-colors group-hover:bg-[#eceff3]">
                    <Eye className="w-4 h-4" />
                    <span className="hidden sm:inline">{t('ดูบัตร', 'Card')}</span>
                  </span>
                </button>

                {/* Category Navigation Groups (International Standard) */}
                <div className="space-y-4">
                  {/* Account */}
                  <section className="space-y-1.5">
                    <h2 className="px-2 text-[12.5px] font-bold tracking-[0.02em] text-[#475569]">
                      {t('บัญชี', 'Account')}
                    </h2>
                    <div className="benchama-card animate-benchama-card overflow-hidden divide-y divide-slate-100">
                      <button
                        type="button"
                        onClick={() => {
                          syncDraftFromAccount();
                          setError(null);
                          setSavedNotice(null);
                          setAccountSubView('edit');
                        }}
                        className="w-full px-4 sm:px-5 py-3.5 flex items-center gap-3.5 text-left hover:bg-[#f8fafc] active:bg-[#f1f5f9] transition-colors cursor-pointer"
                      >
                        <span className="w-[44px] h-[44px] rounded-full bg-[#f5f6f8] text-[#313538] flex items-center justify-center shrink-0">
                          <UserCog className="w-5 h-5" />
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="text-[15.5px] font-semibold text-[#222831] leading-snug">
                            {t('แก้ไขข้อมูล', 'Edit Profile')}
                          </p>
                          <p className="text-[12.5px] text-[#64748b] truncate">
                            {t(
                              'รูปโปรไฟล์ ชื่อ ชั้น/ห้อง และข้อมูลบัญชี',
                              'Avatar, display name, class & account info'
                            )}
                          </p>
                        </div>
                        <ChevronRight className="w-5 h-5 text-[#94a3b8] shrink-0" />
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setError(null);
                          setSavedNotice(null);
                          setAccountSubView('verification');
                        }}
                        className="w-full px-4 sm:px-5 py-3.5 flex items-center gap-3.5 text-left hover:bg-[#f8fafc] active:bg-[#f1f5f9] transition-colors cursor-pointer"
                      >
                        <span className="w-[44px] h-[44px] rounded-full bg-[#f5f6f8] text-[#313538] flex items-center justify-center shrink-0">
                          <Award className="w-5 h-5" />
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="text-[15.5px] font-semibold text-[#222831] leading-snug">
                            {t('การยืนยันบัญชี', 'Account Verification')}
                          </p>
                          <p className="text-[12.5px] text-[#64748b] truncate">
                            {t(
                              'เหรียญตราและเครื่องหมายยืนยันบัญชี',
                              'Badges and verified credentials'
                            )}
                          </p>
                        </div>
                        <ChevronRight className="w-5 h-5 text-[#94a3b8] shrink-0" />
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          syncDraftFromAccount();
                          setError(null);
                          setSavedNotice(null);
                          setAccountSubView('customize');
                        }}
                        className="w-full px-4 sm:px-5 py-3.5 flex items-center gap-3.5 text-left hover:bg-[#f8fafc] active:bg-[#f1f5f9] transition-colors cursor-pointer"
                      >
                        <span className="w-[44px] h-[44px] rounded-full bg-[#f5f6f8] text-[#313538] flex items-center justify-center shrink-0">
                          <Palette className="w-5 h-5" />
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="text-[15.5px] font-semibold text-[#222831] leading-snug">
                            {t('ปรับแต่งบัตร', 'Customize Card')}
                          </p>
                          <p className="text-[12.5px] text-[#64748b] truncate">
                            {t(
                              'รูปแบบบัตร เทกเจอร์ สีแวววาว และภาพพื้นหลัง',
                              'Card style, texture, foil & cover image'
                            )}
                          </p>
                        </div>
                        <ChevronRight className="w-5 h-5 text-[#94a3b8] shrink-0" />
                      </button>
                    </div>
                  </section>

                  {/* Security & Privacy */}
                  <section className="space-y-1.5">
                    <h2 className="px-2 text-[12.5px] font-bold tracking-[0.02em] text-[#475569]">
                      {t('ความปลอดภัยและความเป็นส่วนตัว', 'Security & Privacy')}
                    </h2>
                    <div className="benchama-card animate-benchama-card overflow-hidden divide-y divide-slate-100">
                      <button
                        type="button"
                        onClick={() => {
                          resetSecurityDrafts();
                          setError(null);
                          setSavedNotice(null);
                          setAccountSubView('security');
                        }}
                        className="w-full px-4 sm:px-5 py-3.5 flex items-center gap-3.5 text-left hover:bg-[#f8fafc] active:bg-[#f1f5f9] transition-colors cursor-pointer"
                      >
                        <span className="w-[44px] h-[44px] rounded-full bg-[#f5f6f8] text-[#313538] flex items-center justify-center shrink-0">
                          <ShieldCheck className="w-5 h-5" />
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="text-[15.5px] font-semibold text-[#222831] leading-snug">
                            {t('รหัสผ่านและความปลอดภัย', 'Password & Security')}
                          </p>
                          <p className="text-[12.5px] text-[#64748b] truncate">
                            {t(
                              'เปลี่ยนรหัสผ่าน และเปลี่ยนคีย์สำหรับรีเซ็ตรหัส',
                              'Change password and recovery reset key'
                            )}
                          </p>
                        </div>
                        <ChevronRight className="w-5 h-5 text-[#94a3b8] shrink-0" />
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setError(null);
                          setSavedNotice(null);
                          setDataControlsReturnToSummary(false);
                          setAccountSubView('data-controls');
                        }}
                        className="w-full px-4 sm:px-5 py-3.5 flex items-center gap-3.5 text-left hover:bg-[#f8fafc] active:bg-[#f1f5f9] transition-colors cursor-pointer"
                      >
                        <span className="w-[44px] h-[44px] rounded-full bg-[#f5f6f8] text-[#313538] flex items-center justify-center shrink-0">
                          <Lock className="w-5 h-5" />
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="text-[15.5px] font-semibold text-[#222831] leading-snug">
                            {t('ควบคุมข้อมูล', 'Data Controls')}
                          </p>
                          <p className="text-[12.5px] text-[#64748b] truncate">
                            {t(
                              'เลือกแสดงหรือซ่อน มาเรียน งาน และโพสต์บนโปรไฟล์',
                              'Control visibility of attendance, tasks & posts'
                            )}
                          </p>
                        </div>
                        <ChevronRight className="w-5 h-5 text-[#94a3b8] shrink-0" />
                      </button>
                    </div>
                  </section>

                  {/* General */}
                  <section className="space-y-1.5">
                    <h2 className="px-2 text-[12.5px] font-bold tracking-[0.02em] text-[#475569]">
                      {t('ทั่วไป', 'General')}
                    </h2>
                    <div className="benchama-card animate-benchama-card overflow-hidden divide-y divide-slate-100">
                      <button
                        type="button"
                        onClick={() => {
                          syncDraftFromAccount();
                          setError(null);
                          setSavedNotice(null);
                          setAccountSubView('general');
                        }}
                        className="w-full px-4 sm:px-5 py-3.5 flex items-center gap-3.5 text-left hover:bg-[#f8fafc] active:bg-[#f1f5f9] transition-colors cursor-pointer"
                      >
                        <span className="w-[44px] h-[44px] rounded-full bg-[#f5f6f8] text-[#313538] flex items-center justify-center shrink-0">
                          <Settings className="w-5 h-5" />
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="text-[15.5px] font-semibold text-[#222831] leading-snug">
                            {t('การตั้งค่าทั่วไป', 'General Settings')}
                          </p>
                          <p className="text-[12.5px] text-[#64748b] truncate">
                            {t(
                              'ระบบสีแอป เทคเจอร์พื้นหลังเคลื่อนไหว และภาษา',
                              'App theme, animated background & language'
                            )}
                          </p>
                        </div>
                        <ChevronRight className="w-5 h-5 text-[#94a3b8] shrink-0" />
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setError(null);
                          setSavedNotice(null);
                          setNotifReturnToCenter(false);
                          setAccountSubView('notifications');
                        }}
                        className="w-full px-4 sm:px-5 py-3.5 flex items-center gap-3.5 text-left hover:bg-[#f8fafc] active:bg-[#f1f5f9] transition-colors cursor-pointer"
                      >
                        <span className="w-[44px] h-[44px] rounded-full bg-[#f5f6f8] text-[#313538] flex items-center justify-center shrink-0">
                          <Bell className="w-5 h-5" />
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="text-[15.5px] font-semibold text-[#222831] leading-snug">
                            {t('การแจ้งเตือน', 'Notifications')}
                          </p>
                          <p className="text-[12.5px] text-[#64748b] truncate">
                            {t(
                              'เปิด/ปิดการแจ้งเตือน แท็ก ดาว ความคิดเห็น และแชต',
                              'Manage alerts for mentions, stars, comments & DMs'
                            )}
                          </p>
                        </div>
                        <ChevronRight className="w-5 h-5 text-[#94a3b8] shrink-0" />
                      </button>

                      {!isAdminManaging && (
                        <button
                          type="button"
                          onClick={() => {
                            setError(null);
                            setSavedNotice(null);
                            setAccountSubView('activity');
                          }}
                          className="w-full px-4 sm:px-5 py-3.5 flex items-center gap-3.5 text-left hover:bg-[#f8fafc] active:bg-[#f1f5f9] transition-colors cursor-pointer"
                        >
                          <span className="w-[44px] h-[44px] rounded-full bg-[#f5f6f8] text-[#313538] flex items-center justify-center shrink-0">
                            <Sparkles className="w-5 h-5" />
                          </span>
                          <div className="min-w-0 flex-1">
                            <p className="text-[15.5px] font-semibold text-[#222831] leading-snug">
                              {t('กิจกรรมภายในแอป', 'App Activity')}
                            </p>
                            <p className="text-[12.5px] text-[#64748b] truncate">
                              {t(
                                'คอลเลกชัน ถูกใจ คอมเมนต์ โพสต์ และแชทที่จัดเก็บ',
                                'Collections, likes, comments, posts & archived chats'
                              )}
                            </p>
                          </div>
                          <ChevronRight className="w-5 h-5 text-[#94a3b8] shrink-0" />
                        </button>
                      )}
                    </div>
                  </section>

                  {/* Standalone: About App (no category label) */}
                  <div className="benchama-card animate-benchama-card overflow-hidden">
                    <button
                      type="button"
                      onClick={() => {
                        setError(null);
                        setSavedNotice(null);
                        setAccountSubView('about');
                      }}
                      className="w-full px-4 sm:px-5 py-3.5 flex items-center gap-3.5 text-left hover:bg-[#f8fafc] active:bg-[#f1f5f9] transition-colors cursor-pointer"
                    >
                      <span className="w-[44px] h-[44px] rounded-full bg-[#f5f6f8] text-[#313538] flex items-center justify-center shrink-0">
                        <Info className="w-5 h-5" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="text-[15.5px] font-semibold text-[#222831] leading-snug">
                          {t('เกี่ยวกับแอป', 'About App')}
                        </p>
                        <p className="text-[12.5px] text-[#64748b] truncate">
                          {t(
                            'เงื่อนไขความเป็นส่วนตัวและความปลอดภัย และข้อตกลงการใช้งาน',
                            'Privacy & security policy and terms of use'
                          )}
                        </p>
                      </div>
                      <ChevronRight className="w-5 h-5 text-[#94a3b8] shrink-0" />
                    </button>
                  </div>
                </div>

                {/* Sign Out button stays on the category hub */}
                <button
                  type="button"
                  onClick={() => setShowSignOutConfirm(true)}
                  className="benchama-capsule w-full h-[52px] px-5 text-[15px] font-semibold text-[#313538] inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  <LogOut className="w-4 h-4 shrink-0" strokeWidth={2.2} />
                  <span>{t('ออกจากระบบ', 'Sign Out')}</span>
                </button>

                <p className="pt-1 text-center text-[12.5px] font-medium tracking-[0.04em] text-[#7a8b9e] select-none">
                  {t('เวอร์ชัน', 'Version')} {APP_VERSION_LABEL}
                </p>
              </div>
                    </div>
                  </div>
                </div>
              </div>
            </ViewportPortal>
          )}

          {/* ---------- LAYER 2: ACCOUNT SUB-VIEWS ---------- */}
          {showAccountLayer2 && (
            <ViewportPortal lockScroll>
              <div
                className={`${
                  isClosingLayer2
                    ? 'animate-benchama-slide-right-exit'
                    : 'animate-benchama-slide-right'
                } fixed inset-0 ${
                  onClose ? 'z-[108]' : notifReturnToCenter ? 'z-[90]' : 'z-[72]'
                } benchama-backdrop flex flex-col overflow-hidden`}
              >
                <header
                  className="relative z-30 shrink-0 pointer-events-none px-5 sm:px-6 md:px-8 pb-3"
                  style={{ paddingTop: 'calc(env(safe-area-inset-top, 0px) + 0.75rem)' }}
                >
                  <FixedHeaderFadeScrim height="6.25rem" />
                  <div className="relative z-10 w-full max-w-[440px] md:max-w-[820px] lg:max-w-[1040px] mx-auto min-h-[56px] flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => closeLayer2(true)}
                      aria-label={t('ย้อนกลับ', 'Back')}
                      className="pointer-events-auto w-[48px] h-[48px] rounded-full bg-white/92 hover:bg-white shadow-[0_2px_6px_rgba(15,23,42,0.04),0_8px_22px_-3px_rgba(15,23,42,0.09)] flex items-center justify-center text-[#2b3036] benchama-press transition-all shrink-0 cursor-pointer"
                    >
                      <ChevronLeft className="w-6 h-6" strokeWidth={2.3} />
                    </button>

                    <h1 className="pointer-events-none absolute left-1/2 -translate-x-1/2 max-w-[calc(100%-176px)] sm:max-w-[calc(100%-220px)] text-[18px] sm:text-[20px] font-bold tracking-[-0.015em] text-[#222831] truncate text-center [text-shadow:0_1px_10px_rgba(255,255,255,0.92)]">
                      {level2Title}
                    </h1>

                    {level2SaveFormId ? (
                      <button
                        type="submit"
                        form={level2SaveFormId}
                        disabled={isClosingLayer2}
                        className="pointer-events-auto benchama-primary-btn h-[48px] px-5 sm:px-6 text-[15px] font-semibold shrink-0 cursor-pointer whitespace-nowrap shadow-[0_6px_18px_var(--app-accent-shadow)]"
                      >
                        {t('บันทึก', 'Save')}
                      </button>
                    ) : (
                      <div className="w-[48px] shrink-0" aria-hidden="true" />
                    )}
                  </div>
                </header>

                <div className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden overscroll-y-contain touch-pan-y pt-2 pb-28 benchama-edge-fade-y">
                  <div className="w-full max-w-[440px] md:max-w-[820px] lg:max-w-[1040px] mx-auto px-5 sm:px-6 md:px-8">
                    {/* ---------- SUB-PAGE: แก้ไขข้อมูล ---------- */}
                    {level2SubView === 'edit' && (
                      <>
            <div className="grid grid-cols-1 md:grid-cols-[minmax(0,350px)_minmax(0,1fr)] lg:grid-cols-[minmax(0,400px)_minmax(0,1fr)] gap-6 md:gap-8 lg:gap-10 items-start">
              {/* Left column: live 3D BenchamaID card preview (desktop/iPad) */}
              <aside className="hidden md:block w-full md:sticky md:top-24">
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
                    {(() => {
                      const isSpecialNa = isSpecialNaAccount(cleanHandle(usernameDraft) || account.handle);
                      const effectiveGrade = isSpecialNa ? 'N' : gradeLevel;
                      const effectiveRoom = isSpecialNa ? 'A' : room;
                      const canEditSync = syncUnlocked && !isSpecialNa;
                      return (
                        <div className="rounded-[20px] bg-[#f4f7fb] p-4 space-y-3">
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2 min-w-0">
                              <span className="text-[14px] font-semibold text-[#2b3036]">
                                ซิงค์ข้อมูล
                              </span>
                              <span className="text-[12.5px] font-bold tracking-[0.04em] text-[var(--app-accent)] tabular-nums truncate">
                                {formatBaseRoomSyncCode(
                                  { gradeLevel: effectiveGrade, room: effectiveRoom },
                                  cleanHandle(usernameDraft) || account.handle
                                ) || 'ยังไม่ระบุ'}
                              </span>
                            </div>

                            {isSpecialNa ? (
                              <span className="text-[12px] font-medium text-[#5f7690] shrink-0">
                                ไม่แสดงบนการ์ด
                              </span>
                            ) : !syncUnlocked ? (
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
                                  value={effectiveGrade}
                                  disabled={!canEditSync}
                                  onChange={(e) => {
                                    setGradeLevel(e.target.value);
                                    setSavedNotice(null);
                                  }}
                                  className={`benchama-input w-full h-[46px] pl-4 pr-9 text-[15px] appearance-none transition-colors ${
                                    canEditSync
                                      ? 'bg-white cursor-pointer'
                                      : 'bg-[#e7ecf2] text-[#607286] cursor-not-allowed opacity-90'
                                  }`}
                                >
                                  <option value="">เลือกระดับชั้น</option>
                                  {isSpecialNa && <option value="N">N</option>}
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
                                  value={effectiveRoom}
                                  disabled={!canEditSync}
                                  onChange={(e) => {
                                    setRoom(e.target.value);
                                    setSavedNotice(null);
                                  }}
                                  className={`benchama-input w-full h-[46px] pl-4 pr-9 text-[15px] tabular-nums appearance-none transition-colors ${
                                    canEditSync
                                      ? 'bg-white cursor-pointer'
                                      : 'bg-[#e7ecf2] text-[#607286] cursor-not-allowed opacity-90'
                                  }`}
                                >
                                  <option value="">เลือกห้อง</option>
                                  {isSpecialNa && <option value="A">A</option>}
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
                            {isSpecialNa
                              ? 'บัญชีนี้กำหนดระดับชั้นเป็น N และห้องเรียนเป็น A (ไม่แสดงบนการ์ด BenchamaID)'
                              : syncUnlocked
                                ? 'เลือกเสร็จแล้วกด “บันทึก” ด้านบนเพื่ออัปเดตโค้ดห้องบน BenchamaID'
                                : 'ต้องยืนยันรหัสผ่านบัญชีก่อนจึงจะเปลี่ยนระดับชั้นและห้องได้'}
                          </p>

                          {(resolveAccountBadge(account) === 'teacher' ||
                            getAccountGrantedBadges(account).includes('teacher')) && (
                            <div className="pt-2 border-t border-slate-200/70 space-y-2">
                              <p className="text-[12.5px] font-semibold text-[#1e293b]">
                                ตำแหน่งที่แสดงบนการ์ด (สำหรับตราครู)
                              </p>
                              <div className="grid grid-cols-2 gap-2">
                                {(['ครูประจำชั้น', 'ครูที่ปรึกษา'] as const).map((roleOption) => {
                                  const isSelected = teacherRoleTitle === roleOption;
                                  return (
                                    <button
                                      key={roleOption}
                                      type="button"
                                      onClick={() => {
                                        setTeacherRoleTitle(roleOption);
                                        setSavedNotice(null);
                                      }}
                                      className={`h-10 rounded-full px-3 text-[13.5px] font-bold transition-all cursor-pointer ${
                                        isSelected
                                          ? 'bg-[var(--app-accent)] text-white shadow-xs'
                                          : 'bg-white text-[#475569] border border-slate-200 hover:bg-slate-50'
                                      }`}
                                    >
                                      {roleOption}
                                    </button>
                                  );
                                })}
                              </div>
                            </div>
                          )}

                          {hasAnyBadge(account) && (
                            <div className="pt-2 border-t border-slate-200/70 space-y-1.5">
                              <label
                                htmlFor="custom-sync-code-input"
                                className="flex items-center gap-1.5 text-[12.5px] font-semibold text-[#1e293b]"
                              >
                                <Award className="w-3.5 h-3.5 text-[#ca8a04]" />
                                <span>ข้อความรหัสบนการ์ด (สิทธิพิเศษผู้ถือเหรียญตรา)</span>
                              </label>
                              <input
                                id="custom-sync-code-input"
                                type="text"
                                maxLength={28}
                                value={customSyncCode}
                                onChange={(e) => {
                                  setCustomSyncCode(e.target.value);
                                  setSavedNotice(null);
                                }}
                                placeholder="กรอกรหัสที่ต้องการแสดงบนการ์ด"
                                className="benchama-input w-full h-[42px] px-4 text-[14px] bg-white"
                              />
                              <p className="text-[11.5px] text-[#64748b] pl-1">
                                ระบบซิงค์งานและชั้นเรียนจะยังคงอ้างอิงรหัสเดิม ({formatBaseRoomSyncCode({ gradeLevel: effectiveGrade, room: effectiveRoom }, cleanHandle(usernameDraft) || account.handle) || 'ม.N/A'}) เสมอ
                              </p>
                            </div>
                          )}
                        </div>
                      );
                    })()}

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

                    {hasVerifiedCheckmarkBadge(account) && (
                      <div className="pt-2 border-t border-slate-200/70 space-y-3">
                        <div className="flex items-start gap-2.5">
                          <span className="w-7 h-7 rounded-full bg-amber-50 border border-amber-200/80 flex items-center justify-center text-amber-600 shrink-0 mt-0.5">
                            <Link2 className="w-4 h-4" />
                          </span>
                          <div>
                            <p className="text-[13.5px] font-bold text-[#1e293b]">
                              ปุ่มลิงก์บนโปรไฟล์ (สิทธิ์บัญชีที่มีติ๊กถูก)
                            </p>
                            <p className="text-[12px] text-[#64748b]">
                              สามารถกำหนดข้อความบนปุ่มและลิงก์ปลายทาง เพื่อแสดงเป็นปุ่มกดบนหน้าโปรไฟล์ของคุณ
                            </p>
                          </div>
                        </div>

                        <div className="space-y-2.5">
                          <div>
                            <label
                              htmlFor="center-button-label"
                              className="block text-[12.5px] font-semibold text-[#313538] mb-1 pl-1"
                            >
                              ข้อความบนปุ่ม
                            </label>
                            <input
                              id="center-button-label"
                              type="text"
                              maxLength={30}
                              value={customButtonLabel}
                              onChange={(e) => {
                                setCustomButtonLabel(e.target.value);
                                setSavedNotice(null);
                              }}
                              placeholder="กรอกข้อความบนปุ่ม"
                              className="benchama-input w-full h-[42px] px-4 text-[14px] bg-[#e8edf2] focus:bg-[#eef3f7]"
                            />
                          </div>

                          <div>
                            <label
                              htmlFor="center-button-url"
                              className="block text-[12.5px] font-semibold text-[#313538] mb-1 pl-1"
                            >
                              ลิงก์ปลายทาง (URL)
                            </label>
                            <input
                              id="center-button-url"
                              type="url"
                              maxLength={300}
                              value={customButtonUrl}
                              onChange={(e) => {
                                setCustomButtonUrl(e.target.value);
                                setSavedNotice(null);
                              }}
                              placeholder="https://..."
                              className="benchama-input w-full h-[42px] px-4 text-[14px] bg-[#e8edf2] focus:bg-[#eef3f7]"
                            />
                          </div>
                        </div>
                      </div>
                    )}
                  </form>
                </section>

                {/* ข้อมูลบัญชี & ปุ่มลบบัญชี (อยู่ด้านในข้อมูลบัญชี) */}
                <section className="benchama-card animate-benchama-card w-full p-6 sm:p-7">
                  <h2 className="text-[18px] font-bold text-[#313538] mb-4">
                    ข้อมูลบัญชี
                  </h2>

                  <dl className="divide-y divide-slate-100 text-[14.5px]">
                    <div className="py-3">
                      <div className="flex items-center justify-between gap-3">
                        <dt className="text-[#607286] shrink-0">
                          {t('ชื่อผู้ใช้', 'Username')}
                        </dt>
                        {!editingUsername ? (
                          <div className="flex items-center gap-2 min-w-0">
                            <dd className="font-semibold text-[#222831] truncate">
                              @{account.handle}
                            </dd>
                            <button
                              type="button"
                              onClick={() => {
                                setUsernameDraft(account.handle);
                                setUsernameError(null);
                                setEditingUsername(true);
                              }}
                              className="h-8 px-3 rounded-full bg-[#eef5ff] hover:bg-[#dfeeff] text-[12.5px] font-semibold text-[var(--app-accent)] inline-flex items-center gap-1 shrink-0 active:scale-[0.96] transition-all cursor-pointer"
                            >
                              <Pencil className="w-3.5 h-3.5" strokeWidth={2.2} />
                              <span>{t('แก้ไข', 'Edit')}</span>
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              setUsernameDraft(account.handle);
                              setUsernameError(null);
                              setEditingUsername(false);
                            }}
                            className="text-[12.5px] font-medium text-[#607286] hover:text-[#222831] cursor-pointer"
                          >
                            {t('ยกเลิก', 'Cancel')}
                          </button>
                        )}
                      </div>

                      {editingUsername && (
                        <div className="mt-2.5 space-y-2 animate-benchama-card">
                          <div className="flex items-center gap-2">
                            <div className="relative flex-1 min-w-0">
                              <span
                                aria-hidden="true"
                                className="absolute left-4 top-1/2 -translate-y-1/2 text-[15px] font-semibold text-[#5f7690] pointer-events-none"
                              >
                                @
                              </span>
                              <input
                                id="center-username"
                                type="text"
                                maxLength={40}
                                value={usernameDraft}
                                autoComplete="username"
                                autoCapitalize="none"
                                spellCheck={false}
                                onChange={(e) => {
                                  setUsernameDraft(e.target.value.toLowerCase());
                                  setUsernameError(null);
                                  setSavedNotice(null);
                                }}
                                placeholder="username"
                                className="benchama-input w-full h-[44px] pl-8 pr-4 text-[15px] text-[#222831]"
                              />
                            </div>
                            <button
                              type="button"
                              disabled={usernameBusy}
                              onClick={() => void handleSaveUsernameOnly()}
                              className="benchama-primary-btn h-[44px] px-4 text-[13.5px] font-semibold shrink-0 cursor-pointer disabled:opacity-60"
                            >
                              {usernameBusy
                                ? t('กำลังบันทึก...', 'Saving...')
                                : t('บันทึก', 'Save')}
                            </button>
                          </div>
                          {usernameError ? (
                            <p role="alert" className="text-[12.5px] text-[#b42318] pl-1">
                              {usernameError}
                            </p>
                          ) : (
                            <p className="text-[12px] text-[#6d7e91] pl-1">
                              {t(
                                'ใช้ได้เฉพาะตัวอักษรอังกฤษ ตัวเลข . _ - (อย่างน้อย 3 ตัว) แก้ไขได้โดยไม่ต้องกรอกรหัสผ่าน',
                                'Letters, numbers, . _ - (min 3 chars). No password required.'
                              )}
                            </p>
                          )}
                        </div>
                      )}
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
        {level2SubView === 'customize' && (
          <>
            <div className="grid grid-cols-1 md:grid-cols-[minmax(0,350px)_minmax(0,1fr)] lg:grid-cols-[minmax(0,400px)_minmax(0,1fr)] gap-6 md:gap-8 lg:gap-10 items-start">
              {/* Centered live 3D card preview on mobile AND sticky left on iPad/desktop */}
              <aside className="w-full max-w-[360px] mx-auto md:max-w-none md:sticky md:top-24">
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
                              : styleOpt.id === 'minimal'
                                ? 'student-id-shape--stub-sm'
                                : styleOpt.id === 'frame'
                                  ? 'student-id-shape--stamp-sm'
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
                                {styleOpt.id === 'frame' && (
                                  <span
                                    aria-hidden="true"
                                    className="absolute inset-[5px] border border-dashed border-slate-700/30 rounded-[2px]"
                                  />
                                )}
                                <span
                                  aria-hidden="true"
                                  className={`absolute top-2 w-4 h-4 rounded-full bg-white/85 ${
                                    styleOpt.id === 'ticket' || styleOpt.id === 'minimal'
                                      ? 'left-3'
                                      : styleOpt.id === 'frame'
                                        ? 'left-2.5 top-2.5 w-3.5 h-3.5'
                                        : 'left-2'
                                  }`}
                                />
                                <span
                                  aria-hidden="true"
                                  className={`absolute right-3 h-1 rounded-full bg-slate-700/25 ${
                                    styleOpt.id === 'receipt'
                                      ? 'bottom-3.5 left-2'
                                      : styleOpt.id === 'minimal'
                                        ? 'bottom-[42%] left-3'
                                        : styleOpt.id === 'ticket'
                                          ? 'bottom-2.5 left-3'
                                          : styleOpt.id === 'frame'
                                            ? 'bottom-3 left-2.5'
                                            : 'bottom-2.5 left-2'
                                  }`}
                                />
                                {styleOpt.id === 'receipt' && (
                                  <span
                                    aria-hidden="true"
                                    className="absolute left-2 right-2 bottom-2 border-t border-dashed border-slate-700/40"
                                  />
                                )}
                                {styleOpt.id === 'minimal' && (
                                  <span
                                    aria-hidden="true"
                                    className="absolute left-2 right-2 top-[66%] border-t border-dashed border-slate-700/45"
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
                  <div className="pt-5 border-t border-slate-100 space-y-3.5">
                    <div>
                      <p className="text-[15px] font-bold text-[#222831] mb-3 pl-0.5">
                        สีบัตรแวววาว
                      </p>
                      <div className="flex flex-wrap gap-2.5">
                        {CARD_FOILS.filter((f) => !f.badgeOnly).map((foil) => {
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
                              className={`relative w-10 h-10 rounded-full flex items-center justify-center transition-transform shadow-[inset_0_1px_2px_rgba(255,255,255,0.85)] active:scale-[0.92] cursor-pointer hover:scale-105 ${
                                active
                                  ? 'ring-2 ring-offset-2 ring-[#313538] scale-105'
                                  : ''
                              }`}
                              style={{ background: foil.swatchCss }}
                            >
                              {active ? (
                                <Check
                                  className="w-4 h-4 text-[#24292f]"
                                  strokeWidth={3}
                                />
                              ) : null}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Exclusive card foils for verified checkmark accounts */}
                    {(() => {
                      const exclusiveFoils = CARD_FOILS.filter((f) => f.badgeOnly);
                      if (exclusiveFoils.length === 0) return null;
                      const unlocked = hasVerifiedCheckmarkBadge(account);
                      return (
                        <div className="rounded-[20px] bg-[#f4f8ff] border border-[#dbeafe] p-3.5">
                          <div className="flex items-center justify-between gap-2 mb-2.5">
                            <p className="text-[13px] font-bold text-[#1e3a8a] flex items-center gap-1.5">
                              <CheckCircle2 className="w-4 h-4 text-[#2563eb] shrink-0" />
                              <span>
                                {t(
                                  'ธีมการ์ดเฉพาะบัญชีที่มีติ๊กถูก',
                                  'Verified Account Exclusive'
                                )}
                              </span>
                            </p>
                            {!unlocked && (
                              <span className="inline-flex items-center gap-1 text-[11.5px] font-semibold text-[#64748b] shrink-0">
                                <Lock className="w-3 h-3" />
                                <span>{t('เฉพาะบัญชีติ๊กถูก', 'Verified only')}</span>
                              </span>
                            )}
                          </div>
                          <div className="flex flex-wrap gap-2.5">
                            {exclusiveFoils.map((foil) => {
                              const active = cardFoil === foil.id;
                              return (
                                <button
                                  key={foil.id}
                                  type="button"
                                  disabled={!unlocked}
                                  onClick={() => {
                                    if (!unlocked) return;
                                    setCardFoil(foil.id);
                                    setSavedNotice(null);
                                  }}
                                  aria-label={`สีแวววาวพิเศษ ${foil.label}`}
                                  aria-pressed={active}
                                  title={
                                    unlocked
                                      ? foil.label
                                      : 'เฉพาะบัญชีที่มีเครื่องหมายติ๊กถูกยืนยัน'
                                  }
                                  className={`group flex items-center gap-2.5 pr-3.5 pl-1.5 py-1.5 rounded-full border-2 transition-all ${
                                    unlocked
                                      ? active
                                        ? 'border-[#2563eb] bg-white shadow-[0_4px_12px_rgba(37,99,235,0.16)] cursor-pointer active:scale-[0.97]'
                                        : 'border-white/90 bg-white/80 hover:bg-white cursor-pointer active:scale-[0.97]'
                                      : 'border-transparent bg-white/55 opacity-60 cursor-not-allowed'
                                  }`}
                                >
                                  <span
                                    className="relative w-8 h-8 rounded-full flex items-center justify-center shadow-[inset_0_1px_2px_rgba(255,255,255,0.85)] shrink-0"
                                    style={{ background: foil.swatchCss }}
                                  >
                                    {active ? (
                                      <Check
                                        className="w-3.5 h-3.5 text-[#1e293b]"
                                        strokeWidth={3}
                                      />
                                    ) : !unlocked ? (
                                      <Lock className="w-3.5 h-3.5 text-[#1e293b]/80" />
                                    ) : null}
                                  </span>
                                  <span className="text-[12.5px] font-semibold text-[#1e293b] whitespace-nowrap">
                                    {foil.label}
                                  </span>
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })()}
                  </div>

                  {/* 4. ภาพพื้นหลัง BenchamaID (ปกหน้า / ปกหลัง) */}
                  <div className="pt-5 border-t border-slate-100 space-y-2.5">
                    <p className="text-[15px] font-bold text-[#222831] pl-0.5">
                      {t('ภาพพื้นหลังบัตร', 'Card Background Image')}
                    </p>
                    {renderCoverTiles()}
                  </div>
                </form>
              </section>
            </div>
          </>
        )}

        {/* ---------- SUB-PAGE: รหัสผ่านและความปลอดภัย (2 หมวดหมู่) ---------- */}
        {level2SubView === 'security' && (
          <div className="max-w-[560px] mx-auto benchama-card animate-benchama-card overflow-hidden divide-y divide-slate-100">
            <button
              type="button"
              onClick={() => {
                resetSecurityDrafts();
                setPwStep(isAdminManaging ? 'create' : 'verify');
                setAccountSubView('security-password');
              }}
              className="w-full px-4 sm:px-5 py-3.5 flex items-center gap-3.5 text-left hover:bg-[#f8fafc] active:bg-[#f1f5f9] transition-colors cursor-pointer"
            >
              <span className="w-[44px] h-[44px] rounded-full bg-[#f5f6f8] text-[#313538] flex items-center justify-center shrink-0">
                <Lock className="w-5 h-5" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-[15.5px] font-semibold text-[#222831] leading-snug">
                  {t('เปลี่ยนรหัสผ่าน', 'Change Password')}
                </p>
                <p className="text-[12.5px] text-[#64748b] truncate">
                  {t(
                    'ยืนยันรหัสผ่านเดิมและคีย์ความปลอดภัยเพื่อตั้งรหัสใหม่',
                    'Verify current password and security key'
                  )}
                </p>
              </div>
              <ChevronRight className="w-5 h-5 text-[#94a3b8] shrink-0" />
            </button>

            <button
              type="button"
              onClick={() => {
                resetSecurityDrafts();
                setAccountSubView('security-reset-key');
              }}
              className="w-full px-4 sm:px-5 py-3.5 flex items-center gap-3.5 text-left hover:bg-[#f8fafc] active:bg-[#f1f5f9] transition-colors cursor-pointer"
            >
              <span className="w-[44px] h-[44px] rounded-full bg-[#f5f6f8] text-[#313538] flex items-center justify-center shrink-0">
                <KeyRound className="w-5 h-5" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-[15.5px] font-semibold text-[#222831] leading-snug">
                  {t('เปลี่ยนคีย์ความปลอดภัย', 'Change Security Key')}
                </p>
                <p className="text-[12.5px] text-[#64748b] truncate">
                  {t(
                    'ใช้รหัสผ่านและคีย์เดิมเพื่อเปลี่ยนเป็นคีย์ใหม่',
                    'Verify password and current key to set a new key'
                  )}
                </p>
              </div>
              <ChevronRight className="w-5 h-5 text-[#94a3b8] shrink-0" />
            </button>
          </div>
        )}

        {/* ---------- SUB-PAGE: การตั้งค่าทั่วไป ---------- */}
        {level2SubView === 'general' && (
          <form
            id="account-general-form"
            onSubmit={handleSave}
            className="max-w-[600px] mx-auto space-y-4"
          >
            {error && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-2xl bg-[#fff1f2] px-4 py-3 text-[13.5px] text-[#b42318]"
              >
                <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            {/* 1. ระบบสีแอป */}
            <section className="benchama-card animate-benchama-card w-full p-6 sm:p-7">
              <div className="flex items-center gap-3 mb-4">
                <span className="w-10 h-10 rounded-full bg-[#f5f6f8] text-[#313538] flex items-center justify-center shrink-0">
                  <Palette className="w-[19px] h-[19px]" />
                </span>
                <div className="min-w-0">
                  <h2 className="text-[17px] font-bold text-[#222831] leading-snug">
                    {t('ระบบสีแอป', 'App Color Theme')}
                  </h2>
                  <p className="text-[12.5px] text-[#607286]">
                    {t('เลือกโทนสีหลักสำหรับหน้าตาแอปของคุณ', 'Choose the accent color theme for your app')}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap gap-3">
                {APP_THEMES.map((theme) => {
                  const active = appTheme === theme.id;
                  return (
                    <button
                      key={theme.id}
                      type="button"
                      onClick={() => {
                        setAppTheme(theme.id);
                        onPreviewAppTheme(theme.id);
                        setSavedNotice(null);
                      }}
                      aria-label={theme.label}
                      aria-pressed={active}
                      className={`h-11 pl-2 pr-4 rounded-full flex items-center gap-2 border-2 transition-all active:scale-[0.96] cursor-pointer ${
                        active
                          ? 'border-[var(--app-accent)] bg-[#f4f8ff]'
                          : 'border-transparent bg-[#f4f7fb] hover:bg-[#ebf1f7]'
                      }`}
                    >
                      <span
                        className="w-7 h-7 rounded-full flex items-center justify-center shrink-0 shadow-[inset_0_1px_2px_rgba(255,255,255,0.5)]"
                        style={{ background: theme.swatchCss ?? theme.swatch }}
                      >
                        {active ? (
                          <Check className="w-3.5 h-3.5 text-white drop-shadow-sm" strokeWidth={3} />
                        ) : null}
                      </span>
                      <span className="text-[13.5px] font-semibold text-[#2b3036] whitespace-nowrap">
                        {theme.label}
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* 2. เทคเจอร์ของพื้นหลังแอป (3 แบบเคลื่อนไหว + พื้นเรียบ) */}
            <section className="benchama-card animate-benchama-card w-full p-6 sm:p-7">
              <div className="flex items-center gap-3 mb-4">
                <span className="w-10 h-10 rounded-full bg-[#f5f6f8] text-[#313538] flex items-center justify-center shrink-0">
                  <Sparkles className="w-[19px] h-[19px]" />
                </span>
                <div className="min-w-0">
                  <h2 className="text-[17px] font-bold text-[#222831] leading-snug">
                    {t('เทคเจอร์ของพื้นหลังแอป', 'Background Texture')}
                  </h2>
                  <p className="text-[12.5px] text-[#607286]">
                    {t(
                      'เลือกพื้นหลังเคลื่อนไหวได้ 5 แบบ หรือแบบพื้นเรียบ',
                      'Pick from 5 animated backgrounds or clean mode'
                    )}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                {APP_BG_TEXTURES.map((tex) => {
                  const active = appBgTexture === tex.id;
                  return (
                    <button
                      key={tex.id}
                      type="button"
                      onClick={() => {
                        setAppBgTexture(tex.id);
                        onPreviewAppBgTexture(tex.id);
                        setSavedNotice(null);
                      }}
                      aria-pressed={active}
                      className={`rounded-[22px] p-2.5 border-2 flex flex-col gap-2 text-left transition-all active:scale-[0.97] cursor-pointer ${
                        active
                          ? 'border-[var(--app-accent)] bg-[#f4f8ff]'
                          : 'border-transparent bg-[#f4f7fb] hover:bg-[#ebf1f7]'
                      }`}
                    >
                      <div
                        className={`benchama-bg-preview w-full h-20 rounded-[14px] relative ${
                          tex.id !== 'none' ? `benchama-bg-preview--${tex.id}` : ''
                        }`}
                      >
                        {active && (
                          <span className="absolute right-2 top-2 w-5 h-5 rounded-full bg-[#222831] text-white flex items-center justify-center shadow-sm">
                            <Check className="w-3 h-3" strokeWidth={3} />
                          </span>
                        )}
                      </div>
                      <div className="px-1 pb-0.5">
                        <p className="text-[13.5px] font-bold text-[#222831] leading-tight">
                          {t(tex.labelTh, tex.labelEn)}
                        </p>
                        <p className="text-[11.5px] text-[#607286] mt-0.5 leading-snug">
                          {t(tex.descTh, tex.descEn)}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* 3. ภาษา (ไทย / English) */}
            <section className="benchama-card animate-benchama-card w-full p-6 sm:p-7">
              <div className="flex items-center gap-3 mb-4">
                <span className="w-10 h-10 rounded-full bg-[#f5f6f8] text-[#313538] flex items-center justify-center shrink-0">
                  <Globe className="w-[19px] h-[19px]" />
                </span>
                <div className="min-w-0">
                  <h2 className="text-[17px] font-bold text-[#222831] leading-snug">
                    {t('ภาษา', 'Language')}
                  </h2>
                  <p className="text-[12.5px] text-[#607286]">
                    {t('เลือกภาษาที่แสดงผลในแอป', 'Choose your display language')}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                {APP_LANGUAGES.map((langOpt) => {
                  const active = appLanguage === langOpt.id;
                  return (
                    <button
                      key={langOpt.id}
                      type="button"
                      onClick={() => {
                        setAppLanguage(langOpt.id);
                        onPreviewAppLanguage(langOpt.id);
                        setSavedNotice(null);
                      }}
                      aria-pressed={active}
                      className={`rounded-[20px] px-4 py-3.5 border-2 flex items-center justify-between gap-2 transition-all active:scale-[0.97] cursor-pointer text-left ${
                        active
                          ? 'border-[var(--app-accent)] bg-[#f4f8ff]'
                          : 'border-transparent bg-[#f4f7fb] hover:bg-[#ebf1f7]'
                      }`}
                    >
                      <div className="min-w-0">
                        <p className="text-[15px] font-bold text-[#222831] leading-tight">
                          {langOpt.label}
                        </p>
                        <p className="text-[12px] text-[#607286] mt-0.5">
                          {langOpt.sublabel}
                        </p>
                      </div>
                      {active && (
                        <span className="w-6 h-6 rounded-full bg-[var(--app-accent)] text-white flex items-center justify-center shrink-0">
                          <Check className="w-3.5 h-3.5" strokeWidth={3} />
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </section>
          </form>
        )}

        {/* ---------- SUB-PAGE: การแจ้งเตือน ---------- */}
        {level2SubView === 'notifications' && (
          <NotificationSettingsPanel accountId={account.id} />
        )}

        {/* ---------- SUB-PAGE: ควบคุมข้อมูล ---------- */}
        {level2SubView === 'data-controls' && (
          <DataControlsPanel
            account={account}
            onAccountUpdate={onAccountUpdate}
          />
        )}

        {/* ---------- SUB-PAGE: การยืนยันบัญชี ---------- */}
        {level2SubView === 'verification' && (
          <AccountVerificationPanel
            account={account}
            onAccountUpdate={onAccountUpdate}
            onShowToast={setToastNotice}
          />
        )}

        {/* ---------- SUB-PAGE: กิจกรรมภายในแอป ---------- */}
        {level2SubView === 'activity' && (
          <AppActivityPanel account={account} onOpenDm={onOpenDm} />
        )}

        {/* ---------- SUB-PAGE: เกี่ยวกับแอป ---------- */}
        {level2SubView === 'about' && (
          <div className="space-y-4">
            <div className="benchama-card animate-benchama-card overflow-hidden divide-y divide-slate-100">
              {LEGAL_DOCUMENTS.map((doc) => {
                const configured = isConfiguredLegalUrl(doc.url);
                const Icon = doc.id === 'privacy' ? ShieldCheck : FileText;
                const rowClass =
                  'w-full px-4 sm:px-5 py-4 flex items-center gap-3.5 text-left hover:bg-[#f8fafc] active:bg-[#f1f5f9] transition-colors cursor-pointer';
                const rowContent = (
                  <>
                    <span className="w-[44px] h-[44px] rounded-full bg-[#f5f6f8] text-[#313538] flex items-center justify-center shrink-0">
                      <Icon className="w-5 h-5" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-[15.5px] font-semibold text-[#222831] leading-snug">
                        {t(doc.labelTh, doc.labelEn)}
                      </p>
                      <p className="text-[12.5px] text-[#64748b] leading-snug mt-0.5">
                        {t(doc.descriptionTh, doc.descriptionEn)}
                      </p>
                    </div>
                    <ExternalLink className="w-[18px] h-[18px] text-[#94a3b8] shrink-0" />
                  </>
                );

                return configured ? (
                  <a
                    key={doc.id}
                    href={doc.url.trim()}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={rowClass}
                  >
                    {rowContent}
                  </a>
                ) : (
                  <button
                    key={doc.id}
                    type="button"
                    onClick={() =>
                      setToastNotice(
                        t(LEGAL_PENDING_MESSAGE_TH, LEGAL_PENDING_MESSAGE_EN)
                      )
                    }
                    className={rowClass}
                  >
                    {rowContent}
                  </button>
                );
              })}
            </div>

            <p className="text-center text-[12.5px] font-medium tracking-[0.04em] text-[#7a8b9e] select-none">
              {t('เวอร์ชัน', 'Version')} {APP_VERSION_LABEL}
            </p>
          </div>
        )}
                  </div>
                </div>
              </div>
            </ViewportPortal>
          )}

          {/* ---------- LAYER 3: SECURITY DEEP SUB-VIEWS ---------- */}
          {showAccountLayer3 && (
            <ViewportPortal lockScroll>
              <div
                className={`${
                  isClosingLayer3
                    ? 'animate-benchama-slide-right-exit'
                    : 'animate-benchama-slide-right'
                } fixed inset-0 ${
                  onClose ? 'z-[110]' : 'z-[74]'
                } benchama-backdrop flex flex-col overflow-hidden`}
              >
                <header
                  className="relative z-30 shrink-0 pointer-events-none px-5 sm:px-6 md:px-8 pb-3"
                  style={{ paddingTop: 'calc(env(safe-area-inset-top, 0px) + 0.75rem)' }}
                >
                  <FixedHeaderFadeScrim height="6.25rem" />
                  <div className="relative z-10 w-full max-w-[440px] md:max-w-[820px] lg:max-w-[1040px] mx-auto min-h-[56px] flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        if (
                          accountSubView === 'security-password' &&
                          pwStep === 'create' &&
                          !isAdminManaging
                        ) {
                          setSecPwError(null);
                          setPwStep('verify');
                          return;
                        }
                        closeLayer3(true);
                      }}
                      aria-label={t('ย้อนกลับ', 'Back')}
                      className="pointer-events-auto w-[48px] h-[48px] rounded-full bg-white/92 hover:bg-white shadow-[0_2px_6px_rgba(15,23,42,0.04),0_8px_22px_-3px_rgba(15,23,42,0.09)] flex items-center justify-center text-[#2b3036] benchama-press transition-all shrink-0 cursor-pointer"
                    >
                      <ChevronLeft className="w-6 h-6" strokeWidth={2.3} />
                    </button>

                    <h1 className="pointer-events-none absolute left-1/2 -translate-x-1/2 max-w-[calc(100%-176px)] sm:max-w-[calc(100%-220px)] text-[18px] sm:text-[20px] font-bold tracking-[-0.015em] text-[#222831] truncate text-center [text-shadow:0_1px_10px_rgba(255,255,255,0.92)]">
                      {layer3Title}
                    </h1>

                    <div className="w-[48px] shrink-0" aria-hidden="true" />
                  </div>
                </header>

                <div className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden overscroll-y-contain touch-pan-y pt-2 pb-28 benchama-edge-fade-y">
                  <div className="w-full max-w-[440px] md:max-w-[820px] lg:max-w-[1040px] mx-auto px-5 sm:px-6 md:px-8">
                    {accountSubView === 'security-password' && (
                      <div className="max-w-[560px] mx-auto space-y-4">
                        <section className="benchama-card animate-benchama-card w-full p-6 sm:p-7">
                          <div className="flex items-center gap-3 mb-4">
                            <span className="w-10 h-10 rounded-full bg-[#f5f6f8] text-[#313538] flex items-center justify-center shrink-0">
                              <Lock className="w-[19px] h-[19px]" />
                            </span>
                            <div className="min-w-0">
                              <h2 className="text-[17.5px] font-bold text-[#222831] leading-snug">
                                {pwStep === 'verify'
                                  ? t('ยืนยันตัวตนก่อนเปลี่ยนรหัสผ่าน', 'Verify Identity')
                                  : t('สร้างรหัสผ่านใหม่', 'Create New Password')}
                              </h2>
                              <p className="text-[12.5px] text-[#607286]">
                                {pwStep === 'verify'
                                  ? t(
                                      'ขั้นที่ 1 จาก 2 · กรอกรหัสผ่านเดิม ยืนยันรหัสผ่าน และคีย์รักษาความปลอดภัย',
                                      'Step 1 of 2 · Enter current password, confirm, and security key'
                                    )
                                  : t(
                                      'ขั้นที่ 2 จาก 2 · ตั้งรหัสผ่านใหม่สำหรับเข้าสู่ระบบ',
                                      'Step 2 of 2 · Set a new password for your account'
                                    )}
                              </p>
                            </div>
                          </div>

                          {secPwError && (
                            <div
                              role="alert"
                              className="mb-4 flex items-start gap-2 rounded-2xl bg-[#fff1f2] px-4 py-3 text-[13.5px] text-[#b42318]"
                            >
                              <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
                              <span>{secPwError}</span>
                            </div>
                          )}

                          {pwStep === 'verify' ? (
                            <form onSubmit={handleVerifyPasswordStepSubmit} className="space-y-3.5">
                              <div>
                                <label
                                  htmlFor="sec-current-pw"
                                  className="block text-[13.5px] font-medium text-[#313538] mb-1.5 pl-2"
                                >
                                  {t('รหัสผ่านเดิม', 'Current password')}
                                </label>
                                <div className="relative">
                                  <input
                                    id="sec-current-pw"
                                    type={showSecPw ? 'text' : 'password'}
                                    value={secCurrentPw}
                                    onChange={(e) => {
                                      setSecCurrentPw(e.target.value);
                                      if (secPwError) setSecPwError(null);
                                    }}
                                    placeholder={t('กรอกรหัสผ่านเดิม', 'Enter current password')}
                                    className="benchama-input w-full h-[46px] pl-4 pr-11 text-[15px]"
                                  />
                                  <button
                                    type="button"
                                    onClick={() => setShowSecPw((v) => !v)}
                                    aria-label={showSecPw ? t('ซ่อนข้อมูล', 'Hide fields') : t('แสดงข้อมูล', 'Show fields')}
                                    className="w-9 h-9 rounded-full flex items-center justify-center text-[#6d7e91] hover:text-[#2b3036] absolute right-1.5 top-1/2 -translate-y-1/2 cursor-pointer"
                                  >
                                    {showSecPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                                  </button>
                                </div>
                              </div>

                              <div>
                                <label
                                  htmlFor="sec-confirm-current-pw"
                                  className="block text-[13.5px] font-medium text-[#313538] mb-1.5 pl-2"
                                >
                                  {t('ยืนยันรหัสผ่าน', 'Confirm password')}
                                </label>
                                <input
                                  id="sec-confirm-current-pw"
                                  type={showSecPw ? 'text' : 'password'}
                                  value={secConfirmCurrentPw}
                                  onChange={(e) => {
                                    setSecConfirmCurrentPw(e.target.value);
                                    if (secPwError) setSecPwError(null);
                                  }}
                                  placeholder={t('กรอกรหัสผ่านเดิมอีกครั้ง', 'Re-enter current password')}
                                  className="benchama-input w-full h-[46px] px-4 text-[15px]"
                                />
                              </div>

                              <div>
                                <label
                                  htmlFor="sec-reset-key"
                                  className="block text-[13.5px] font-medium text-[#313538] mb-1.5 pl-2"
                                >
                                  {t('คีย์รักษาความปลอดภัย', 'Security key')}
                                </label>
                                <input
                                  id="sec-reset-key"
                                  type={showSecPw ? 'text' : 'password'}
                                  value={secResetKey}
                                  onChange={(e) => {
                                    setSecResetKey(e.target.value);
                                    if (secPwError) setSecPwError(null);
                                  }}
                                  placeholder={t('กรอกคีย์รักษาความปลอดภัย', 'Enter security key')}
                                  className="benchama-input w-full h-[46px] px-4 text-[15px]"
                                />
                              </div>

                              <div className="pt-1 flex justify-end">
                                <button
                                  type="submit"
                                  disabled={secPwBusy}
                                  className="benchama-primary-btn h-[42px] px-6 text-[14.5px] font-semibold cursor-pointer"
                                >
                                  {secPwBusy
                                    ? t('กำลังตรวจสอบ...', 'Verifying...')
                                    : t('ถัดไป', 'Continue')}
                                </button>
                              </div>
                            </form>
                          ) : (
                            <form onSubmit={handleChangePasswordSubmit} className="space-y-3.5">
                              <div className="rounded-2xl bg-[#ecfdf5] text-[#065f46] px-4 py-2.5 text-[13px] font-medium flex items-center gap-2">
                                <ShieldCheck className="w-4 h-4 shrink-0" />
                                <span>{t('ยืนยันตัวตนสำเร็จแล้ว ตั้งรหัสผ่านใหม่ได้เลย', 'Verified — create your new password')}</span>
                              </div>

                              <div>
                                <label
                                  htmlFor="sec-new-pw"
                                  className="block text-[13.5px] font-medium text-[#313538] mb-1.5 pl-2"
                                >
                                  {t('รหัสผ่านใหม่', 'New password')}
                                </label>
                                <div className="relative">
                                  <input
                                    id="sec-new-pw"
                                    type={showSecPw ? 'text' : 'password'}
                                    value={secNewPw}
                                    onChange={(e) => {
                                      setSecNewPw(e.target.value);
                                      if (secPwError) setSecPwError(null);
                                    }}
                                    placeholder={t('อย่างน้อย 4 ตัวอักษร', 'At least 4 characters')}
                                    className="benchama-input w-full h-[46px] pl-4 pr-11 text-[15px]"
                                  />
                                  <button
                                    type="button"
                                    onClick={() => setShowSecPw((v) => !v)}
                                    aria-label={showSecPw ? t('ซ่อนรหัสผ่าน', 'Hide password') : t('แสดงรหัสผ่าน', 'Show password')}
                                    className="w-9 h-9 rounded-full flex items-center justify-center text-[#6d7e91] hover:text-[#2b3036] absolute right-1.5 top-1/2 -translate-y-1/2 cursor-pointer"
                                  >
                                    {showSecPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                                  </button>
                                </div>
                              </div>

                              <div>
                                <label
                                  htmlFor="sec-confirm-pw"
                                  className="block text-[13.5px] font-medium text-[#313538] mb-1.5 pl-2"
                                >
                                  {t('ยืนยันรหัสผ่านใหม่', 'Confirm new password')}
                                </label>
                                <input
                                  id="sec-confirm-pw"
                                  type={showSecPw ? 'text' : 'password'}
                                  value={secConfirmPw}
                                  onChange={(e) => {
                                    setSecConfirmPw(e.target.value);
                                    if (secPwError) setSecPwError(null);
                                  }}
                                  placeholder={t('กรอกรหัสผ่านใหม่อีกครั้ง', 'Re-enter new password')}
                                  className="benchama-input w-full h-[46px] px-4 text-[15px]"
                                />
                              </div>

                              <div className="pt-1 flex justify-end gap-2">
                                {!isAdminManaging && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setSecPwError(null);
                                      setPwStep('verify');
                                    }}
                                    className="h-[48px] px-5 rounded-full bg-[#f4f7fb] hover:bg-[#e8eff7] text-[14.5px] font-semibold text-[#475569] cursor-pointer"
                                  >
                                    {t('ย้อนกลับ', 'Back')}
                                  </button>
                                )}
                                <button
                                  type="submit"
                                  disabled={secPwBusy}
                                  className="benchama-primary-btn h-[48px] px-6 text-[15px] font-semibold cursor-pointer shadow-[0_6px_18px_var(--app-accent-shadow)]"
                                >
                                  {secPwBusy
                                    ? t('กำลังบันทึก...', 'Saving...')
                                    : t('บันทึกรหัสผ่านใหม่', 'Save Password')}
                                </button>
                              </div>
                            </form>
                          )}
                        </section>
                      </div>
                    )}

                    {accountSubView === 'security-reset-key' && (
                      <div className="max-w-[560px] mx-auto space-y-4">
                        <section className="benchama-card animate-benchama-card w-full p-6 sm:p-7">
                          <div className="flex items-center gap-3 mb-4">
                            <span className="w-10 h-10 rounded-full bg-[#f5f6f8] text-[#313538] flex items-center justify-center shrink-0">
                              <KeyRound className="w-[19px] h-[19px]" />
                            </span>
                            <div className="min-w-0">
                              <h2 className="text-[17.5px] font-bold text-[#222831] leading-snug">
                                {t('เปลี่ยนคีย์ความปลอดภัย', 'Change Security Key')}
                              </h2>
                              <p className="text-[12.5px] text-[#607286]">
                                {t(
                                  'กรอกรหัสผ่าน ยืนยันรหัสผ่าน คีย์เดิม และคีย์ใหม่',
                                  'Enter password, confirm password, old key, and new key'
                                )}
                              </p>
                            </div>
                          </div>

                          {rkError && (
                            <div
                              role="alert"
                              className="mb-4 flex items-start gap-2 rounded-2xl bg-[#fff1f2] px-4 py-3 text-[13.5px] text-[#b42318]"
                            >
                              <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
                              <span>{rkError}</span>
                            </div>
                          )}

                          <form onSubmit={handleChangeResetKeySubmit} className="space-y-3.5">
                            <div>
                              <label
                                htmlFor="rk-current-pw"
                                className="block text-[13.5px] font-medium text-[#313538] mb-1.5 pl-2"
                              >
                                {t('รหัสผ่าน', 'Password')}
                              </label>
                              <div className="relative">
                                <input
                                  id="rk-current-pw"
                                  type={showRkFields ? 'text' : 'password'}
                                  value={rkCurrentPw}
                                  onChange={(e) => {
                                    setRkCurrentPw(e.target.value);
                                    if (rkError) setRkError(null);
                                  }}
                                  placeholder={t('กรอกรหัสผ่านปัจจุบัน', 'Enter current password')}
                                  className="benchama-input w-full h-[46px] pl-4 pr-11 text-[15px]"
                                />
                                <button
                                  type="button"
                                  onClick={() => setShowRkFields((v) => !v)}
                                  aria-label={showRkFields ? t('ซ่อนข้อมูล', 'Hide fields') : t('แสดงข้อมูล', 'Show fields')}
                                  className="w-9 h-9 rounded-full flex items-center justify-center text-[#6d7e91] hover:text-[#2b3036] absolute right-1.5 top-1/2 -translate-y-1/2 cursor-pointer"
                                >
                                  {showRkFields ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                                </button>
                              </div>
                            </div>

                            <div>
                              <label
                                htmlFor="rk-confirm-pw"
                                className="block text-[13.5px] font-medium text-[#313538] mb-1.5 pl-2"
                              >
                                {t('ยืนยันรหัสผ่าน', 'Confirm password')}
                              </label>
                              <input
                                id="rk-confirm-pw"
                                type={showRkFields ? 'text' : 'password'}
                                value={rkConfirmPw}
                                onChange={(e) => {
                                  setRkConfirmPw(e.target.value);
                                  if (rkError) setRkError(null);
                                }}
                                placeholder={t('กรอกรหัสผ่านอีกครั้ง', 'Re-enter current password')}
                                className="benchama-input w-full h-[46px] px-4 text-[15px]"
                              />
                            </div>

                            <div>
                              <label
                                htmlFor="rk-old-key"
                                className="block text-[13.5px] font-medium text-[#313538] mb-1.5 pl-2"
                              >
                                {t('คีย์เดิม', 'Current key')}
                              </label>
                              <input
                                id="rk-old-key"
                                type={showRkFields ? 'text' : 'password'}
                                value={rkOldKey}
                                onChange={(e) => {
                                  setRkOldKey(e.target.value);
                                  if (rkError) setRkError(null);
                                }}
                                placeholder={t('กรอกคีย์ความปลอดภัยเดิม', 'Enter current security key')}
                                className="benchama-input w-full h-[46px] px-4 text-[15px]"
                              />
                            </div>

                            <div>
                              <label
                                htmlFor="rk-new-key"
                                className="block text-[13.5px] font-medium text-[#313538] mb-1.5 pl-2"
                              >
                                {t('คีย์ใหม่', 'New key')}
                              </label>
                              <input
                                id="rk-new-key"
                                type={showRkFields ? 'text' : 'password'}
                                value={rkNewKey}
                                onChange={(e) => {
                                  setRkNewKey(e.target.value);
                                  if (rkError) setRkError(null);
                                }}
                                placeholder={t('อย่างน้อย 4 ตัวอักษร', 'At least 4 characters')}
                                className="benchama-input w-full h-[46px] px-4 text-[15px]"
                              />
                            </div>

                            <div className="pt-1 flex justify-end">
                              <button
                                type="submit"
                                disabled={rkBusy}
                                className="benchama-primary-btn h-[48px] px-6 text-[15px] font-semibold cursor-pointer shadow-[0_6px_18px_var(--app-accent-shadow)]"
                              >
                                {rkBusy
                                  ? t('กำลังบันทึก...', 'Saving...')
                                  : t('บันทึกคีย์ใหม่', 'Update Security Key')}
                              </button>
                            </div>
                          </form>
                        </section>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </ViewportPortal>
          )}

          {/* Interactive 3D BenchamaID Card Preview Modal (Full-Focus Card Only) */}
          {showCardPreview && (
            <ViewportPortal lockScroll>
              <div
                role="dialog"
                aria-modal="true"
                aria-label={t('พรีวิวบัตร BenchamaID', 'BenchamaID Card Preview')}
                onClick={() => setShowCardPreview(false)}
                className="animate-benchama-backdrop fixed inset-0 z-[120] bg-slate-950/55 backdrop-blur-md flex flex-col items-center justify-center p-5 sm:p-8"
              >
                <button
                  type="button"
                  onClick={() => setShowCardPreview(false)}
                  aria-label={t('ปิดพรีวิว', 'Close preview')}
                  className="fixed right-5 z-20 w-10 h-10 rounded-full bg-white/18 hover:bg-white/28 text-white backdrop-blur-md flex items-center justify-center active:scale-[0.94] transition-all cursor-pointer"
                  style={{ top: 'max(1.25rem, calc(env(safe-area-inset-top, 0px) + 0.75rem))' }}
                >
                  <X className="w-5 h-5" />
                </button>

                <div
                  onClick={(e) => e.stopPropagation()}
                  className="animate-benchama-card-preview w-full max-w-[390px]"
                >
                  <StudentIdCard3D
                    account={account}
                    todayRecord={todayRecord}
                    foilId={resolveCardFoil(account.profile.cardFoil)}
                    textureId={resolveCardTexture(account.profile.cardTexture)}
                    cardStyle={resolveCardStyle(account.profile.cardStyle)}
                  />
                </div>
              </div>
            </ViewportPortal>
          )}

        {/* Password Confirmation Modal to unlock ซิงค์ข้อมูล */}
        {showUnlockModal && (
          <ViewportPortal lockScroll>
            <div
              className="fixed inset-0 z-[120] bg-slate-900/40 backdrop-blur-[3px] flex items-center justify-center p-4 sm:p-6 overflow-y-auto"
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
              className="fixed inset-0 z-[118] bg-slate-900/40 backdrop-blur-[3px] flex items-center justify-center p-4 sm:p-6 overflow-y-auto"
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
                className="fixed inset-0 z-[118] bg-slate-900/40 backdrop-blur-[3px] flex items-center justify-center p-4 sm:p-6 overflow-y-auto"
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
              className="fixed inset-0 z-[120] bg-slate-900/40 backdrop-blur-[3px] flex items-center justify-center p-4 sm:p-6 overflow-y-auto"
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
        </>
      )}

      {/* -------------------- MAIN VIEW: BenchamaID -------------------- */}
      {!onClose && (
        <div
          key="card"
          className="animate-benchama-page w-full max-w-[440px] md:max-w-[820px] lg:max-w-[1040px] mx-auto px-5 sm:px-6 md:px-8 pb-28"
          style={{ paddingTop: 'calc(env(safe-area-inset-top, 0px) + 5.75rem)' }}
        >
      <ViewportPortal>
        <header
          className="fixed top-0 inset-x-0 z-20 pointer-events-none px-5 sm:px-6 md:px-8"
          style={{ paddingTop: 'calc(env(safe-area-inset-top, 0px) + 0.75rem)' }}
        >
          <FixedHeaderFadeScrim height="6.25rem" />
          <div className="relative z-10 w-full max-w-[440px] md:max-w-[820px] lg:max-w-[1040px] mx-auto min-h-[56px] flex items-center justify-between gap-3">
            <h1 className="text-[28px] sm:text-[32px] leading-tight font-bold tracking-[-0.02em] text-[#222831] [text-shadow:0_1px_12px_rgba(255,255,255,0.92)]">
              BenchamaID
            </h1>
            <div className="flex items-center gap-2 pointer-events-auto shrink-0">
              <button
                type="button"
                onClick={() => {
                  try {
                    localStorage.setItem(`benchamaid_seen_customize_${account.id}`, '1');
                  } catch {
                    // Ignore storage error
                  }
                  setHasSeenCustomize(true);
                  clearLayerCloseTimers();
                  syncDraftFromAccount();
                  resetSecurityDrafts();
                  setSavedNotice(null);
                  setError(null);
                  setDirectSubViewReturnToCard(true);
                  setAccountSubView('customize');
                  setView('account');
                }}
                aria-label={t('ปรับแต่งการ์ด', 'Customize Card')}
                title={t('ปรับแต่งการ์ด', 'Customize Card')}
                className="relative w-[48px] h-[48px] rounded-full bg-white text-[#1e293b] shadow-[0_2px_6px_rgba(15,23,42,0.04),0_8px_22px_-3px_rgba(15,23,42,0.09)] ring-1 ring-white/80 hover:bg-[#f8fbff] active:scale-[0.9] transition-all duration-200 flex items-center justify-center shrink-0 cursor-pointer"
              >
                <Palette className="w-[21px] h-[21px]" strokeWidth={2.2} />
                {!hasSeenCustomize && (
                  <span
                    aria-hidden="true"
                    className="absolute top-2 right-2.5 w-[10px] h-[10px] rounded-full bg-[#ef4444] ring-2 ring-white shadow-sm"
                  />
                )}
              </button>

              {getAccountGrantedBadges(account).length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    clearLayerCloseTimers();
                    syncDraftFromAccount();
                    resetSecurityDrafts();
                    setSavedNotice(null);
                    setError(null);
                    setDirectSubViewReturnToCard(true);
                    setAccountSubView('verification');
                    setView('account');
                  }}
                  aria-label={t('เหรียญตรา', 'Badges')}
                  title={t('เหรียญตรา', 'Badges')}
                  className="relative w-[48px] h-[48px] rounded-full bg-white text-[#1e293b] shadow-[0_2px_6px_rgba(15,23,42,0.04),0_8px_22px_-3px_rgba(15,23,42,0.09)] ring-1 ring-white/80 hover:bg-[#f8fbff] active:scale-[0.9] transition-all duration-200 flex items-center justify-center shrink-0 cursor-pointer"
                >
                  <Award className="w-[21px] h-[21px]" strokeWidth={2.2} />
                </button>
              )}

              <NotificationBellButton />
            </div>
          </div>
        </header>
      </ViewportPortal>

      <div className="grid grid-cols-1 md:grid-cols-[minmax(0,360px)_minmax(0,1fr)] lg:grid-cols-[minmax(0,400px)_minmax(0,1fr)] gap-3.5 md:gap-8 lg:gap-10 items-start">
        {/* Left column: 3D BenchamaID card + actions + summary + schedules */}
        <div className="min-w-0 md:sticky md:top-24">
          {/* Owner-only Warning Banner (hidden once appealed, or shown max 1 day if unappealed) */}
          {!isAdminManaging && (() => {
            const visibleWarnings = (account.profile.warnings ?? []).filter((w) =>
              isWarningVisibleOnCard(w)
            );
            if (visibleWarnings.length === 0) return null;
            const latestWarning = [...visibleWarnings].sort(
              (a, b) => b.givenAt.localeCompare(a.givenAt)
            )[0];
            return (
              <button
                type="button"
                onClick={() => {
                  setActiveWarningModal(latestWarning);
                  setAppealReason(latestWarning.appealReason ?? '');
                  setAppealError(null);
                }}
                className="mb-3 w-full text-left rounded-[22px] bg-[#fff1f2] border border-[#fecdd3] px-4 py-3 flex items-start gap-2.5 shadow-xs active:scale-[0.99] transition cursor-pointer"
              >
                <AlertCircle className="w-5 h-5 text-[#e11d48] shrink-0 mt-0.5" />
                <div className="min-w-0 flex-1">
                  <p className="text-[13.5px] font-bold text-[#9f1239]">
                    บัญชีของคุณได้รับคำเตือน ({visibleWarnings.length})
                  </p>
                  <p className="text-[12.5px] text-[#be123c] truncate">
                    {latestWarning.message || 'แตะเพื่ออ่านรายละเอียดหรือยื่นอุทธรณ์'}
                  </p>
                </div>
                <span className="text-[11.5px] font-bold text-[#9f1239] bg-white/80 px-2.5 py-1 rounded-full shrink-0">
                  ดู/อุทธรณ์
                </span>
              </button>
            );
          })()}

          {/* 1. Interactive 3D Holographic BenchamaID Card */}
          <StudentIdCard3D
            account={account}
            todayRecord={todayRecord}
            foilId={resolveCardFoil(account.profile.cardFoil)}
            textureId={resolveCardTexture(account.profile.cardTexture)}
            cardStyle={resolveCardStyle(account.profile.cardStyle)}
          />

          {/* Clickable Followers & Following counts on own BenchamaID */}
          <div className="mt-2.5 flex items-center justify-center">
            <div className="inline-flex items-center gap-2 h-[32px] px-3.5 rounded-full bg-white/45 backdrop-blur-sm border border-white/60 text-[12.5px] font-medium text-[#334155]">
              <button
                type="button"
                onClick={() => setFollowListMode('followers')}
                className="hover:text-[var(--app-accent)] transition-colors cursor-pointer benchama-press"
              >
                <strong className="font-semibold text-[#0f172a] tabular-nums">{ownFollowCounts.followers}</strong>{' '}
                {t('ผู้ติดตาม', 'Followers')}
              </button>
              <span className="text-slate-400/70">·</span>
              <button
                type="button"
                onClick={() => setFollowListMode('following')}
                className="hover:text-[var(--app-accent)] transition-colors cursor-pointer benchama-press"
              >
                <strong className="font-semibold text-[#0f172a] tabular-nums">{ownFollowCounts.following}</strong>{' '}
                {t('กำลังติดตาม', 'Following')}
              </button>
            </div>
          </div>

          {/* 2. Account Edit & Share Card Action Row */}
          <div className="mt-3.5 grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={openAccountCenter}
              className="benchama-capsule h-[54px] pl-[9px] pr-4 text-[#2b3036] text-[13.5px] font-bold flex items-center gap-2.5 min-w-0 text-left cursor-pointer"
            >
              <span className="w-9 h-9 rounded-full bg-[#f5f6f8] text-[#313538] flex items-center justify-center shrink-0">
                <User className="w-[17px] h-[17px]" />
              </span>
              <span className="min-w-0 flex-1 truncate">
                {t('ศูนย์บัญชี', 'Account Center')}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setShowShareCard(true)}
              className="benchama-capsule h-[54px] pl-[9px] pr-4 text-[#2b3036] text-[13.5px] font-bold flex items-center gap-2.5 min-w-0 text-left cursor-pointer"
            >
              <span className="w-9 h-9 rounded-full bg-[#f5f6f8] text-[#313538] flex items-center justify-center shrink-0">
                <Share2 className="w-[17px] h-[17px]" />
              </span>
              <span className="min-w-0 flex-1 truncate">
                {t('แชร์โปรไฟล์', 'Share Profile')}
              </span>
            </button>
          </div>

          {/* 3. Activity Summary (long capsule + round edit button on mobile, iPad & desktop) */}
          {!isOfficialSystemAccount(account.handle) && (
            <ActivityOverviewCard
              account={account}
              isOwner
              compactMobile
              className="mt-3"
              onDataChanged={onTodayRecordChange}
              refreshSignal={todayRecord?.updatedAt}
              reopenModalNonce={reopenActivitySummaryNonce}
              onOpenDataControls={() => {
                clearLayerCloseTimers();
                setError(null);
                setSavedNotice(null);
                setDataControlsReturnToSummary(true);
                setNotifReturnToCenter(false);
                setView('account');
                setAccountSubView('data-controls');
              }}
            />
          )}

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
            enableStickyBar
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

      {/* Owner-only Warning Detail & Appeal Modal */}
      {activeWarningModal && (
        <ViewportPortal lockScroll>
          <div
            role="dialog"
            aria-modal="true"
            onClick={() => setActiveWarningModal(null)}
            className="fixed inset-0 z-[100] bg-slate-900/45 backdrop-blur-[3px] flex items-center justify-center p-4"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="benchama-card w-full max-w-[400px] p-5 space-y-3"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="text-[17px] font-bold text-[#9f1239]">
                    รายละเอียดคำเตือนจากผู้ดูแลระบบ
                  </h3>
                  <p className="text-[12px] text-[#64748b] mt-0.5">
                    โดย @{activeWarningModal.givenByHandle}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveWarningModal(null)}
                  aria-label="ปิด"
                  className="w-8 h-8 rounded-full flex items-center justify-center text-slate-500 hover:bg-slate-100 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="rounded-2xl bg-[#fff1f2] p-3.5 text-[14px] text-[#881337] whitespace-pre-wrap">
                {activeWarningModal.message}
              </div>
              <div className="space-y-2 pt-1">
                <label className="block text-[13px] font-semibold text-[#1e293b]">
                  ยื่นอุทธรณ์คำเตือน
                </label>
                <textarea
                  rows={3}
                  maxLength={500}
                  value={appealReason}
                  onChange={(e) => setAppealReason(e.target.value)}
                  placeholder="อธิบายเหตุผลเพื่อขอให้ผู้ดูแลระบบพิจารณาอีกครั้ง..."
                  className="w-full rounded-2xl bg-[#e8edf2] p-3 text-[13.5px] text-[#1e293b] focus:outline-none focus:ring-2 focus:ring-[var(--app-accent-ring)] resize-none"
                />
                {appealError && (
                  <p className="text-[12.5px] text-[#b42318]">{appealError}</p>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setAppealError(null);
                    const res = submitWarningAppeal(
                      account.id,
                      activeWarningModal.id,
                      appealReason
                    );
                    if (!res.ok) {
                      setAppealError(res.error);
                      return;
                    }
                    onAccountUpdate(res.account);
                    setActiveWarningModal(null);
                    setToastNotice('ส่งคำอุทธรณ์ไปยังผู้ดูแลระบบแล้ว');
                  }}
                  className="benchama-primary-btn w-full h-11 text-[14px] font-bold cursor-pointer"
                >
                  {activeWarningModal.appealStatus === 'pending'
                    ? 'อัปเดตคำอุทธรณ์'
                    : 'ส่งคำอุทธรณ์'}
                </button>
              </div>
            </div>
          </div>
        </ViewportPortal>
      )}

      {followListMode && (
        <FollowListModal
          targetAccount={account}
          viewerAccount={account}
          initialMode={followListMode}
          onSelectUser={(u) => {
            setFollowListMode(null);
            if (u.id !== account.id) openProfile(u);
          }}
          onClose={() => setFollowListMode(null)}
        />
      )}
        </div>
      )}

      {/* Centered Responsive Save Confirmation Popup ("เรียบร้อยแล้ว") */}
      {toastNotice && (
        <ViewportPortal>
          <div
            role="status"
            aria-live="polite"
            className="fixed inset-0 z-[125] flex items-center justify-center p-5 pointer-events-none"
          >
            <div className="animate-benchama-modal rounded-3xl bg-[#166534] text-white px-7 py-4 shadow-[0_18px_40px_rgba(22,101,52,0.32)] flex items-center gap-2.5 text-[15px] font-semibold max-w-[calc(100vw-2.5rem)]">
              <CheckCircle2 className="w-5 h-5 shrink-0" strokeWidth={2.5} />
              <span>{toastNotice}</span>
            </div>
          </div>
        </ViewportPortal>
      )}
    </>
  );
}
