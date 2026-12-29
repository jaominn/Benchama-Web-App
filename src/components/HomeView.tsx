import { useCallback, useEffect, useRef, useState } from 'react';
import { User, X } from './AppIcons';
import { listAllAccounts, type BenchamaAccount } from '../lib/benchamaAuth';
import { getTodayAttendance, type AttendanceRecord } from '../lib/benchamaData';
import {
  getAccountSchedules,
  saveAccountSchedules,
  scanScheduleFile,
  type AccountSchedules,
} from '../lib/benchamaSchedule';
import { DATA_EVENTS } from '../lib/benchamaEvents';
import { getNotificationPrefs } from '../lib/benchamaNotificationPrefs';
import {
  getDmPreviewText,
  isDmMessageUnreadFor,
  listAllDirectMessages,
  purgeExpiredDmImages,
  readLastReadMap,
  useDmUnreadCount,
} from '../lib/benchamaDm';
import type {
  AppBgTextureId,
  AppLanguage,
  AppThemeId,
} from '../lib/benchamaTheme';
import { BenchamaIdTab } from './BenchamaIdTab';
import { BottomNav, type AppTab } from './BottomNav';
import { DmTab } from './DmTab';
import { HomeTab } from './HomeTab';
import { updateAccountLastActive } from '../lib/benchamaCloudSync';
import { NotificationsProvider } from './NotificationsCenter';
import { ProfilePreviewProvider } from './ProfilePreviewContext';
import { SearchUsersTab } from './SearchUsersTab';
import { TaskFeedTab } from './TaskFeedTab';
import { ViewportPortal } from './ViewportPortal';
import { SCROLL_MASK_EVENT, type ScrollMaskDetail } from './FixedHeaderFadeScrim';

const TAB_DEFAULT_SCROLL_MASKS: Record<AppTab, { start: string; end: string }> = {
  home: { start: '9.2rem', end: '10.75rem' },
  feed: { start: '8.45rem', end: '10.0rem' },
  search: { start: '8.05rem', end: '9.6rem' },
  dm: { start: '4.8rem', end: '6.25rem' },
  id: { start: '4.7rem', end: '6.05rem' },
};

interface IncomingDmToast {
  id: string;
  senderId: string;
  senderName: string;
  senderAvatar: string | null;
  preview: string;
}

function playIncomingDmChime(): void {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(660, now);
    osc.frequency.exponentialRampToValueAtTime(880, now + 0.11);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.07, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.24);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.26);
    window.setTimeout(() => {
      void ctx.close().catch(() => undefined);
    }, 400);
  } catch {
    // Ignore audio autoplay restrictions
  }
}

interface HomeViewProps {
  account: BenchamaAccount;
  activeAppBgTexture: AppBgTextureId;
  onPreviewAppTheme: (theme: AppThemeId | null) => void;
  onPreviewAppBgTexture: (texture: AppBgTextureId | null) => void;
  onPreviewAppLanguage: (lang: AppLanguage | null) => void;
  onAccountUpdate: (account: BenchamaAccount) => void;
  onSignOut: () => void;
}

export function HomeView({
  account,
  activeAppBgTexture,
  onPreviewAppTheme,
  onPreviewAppBgTexture,
  onPreviewAppLanguage,
  onAccountUpdate,
  onSignOut,
}: HomeViewProps) {
  const [activeTab, setActiveTab] = useState<AppTab>('home');
  const [dmPeerAccountId, setDmPeerAccountId] = useState<string | null>(null);
  const [accountSubViewIntent, setAccountSubViewIntent] = useState<{
    subView: 'notifications';
    nonce: number;
    fromNotifications?: boolean;
  } | null>(null);
  const returnTabAfterNotifRef = useRef<AppTab>('home');
  const returnToNotifOnDmCloseRef = useRef(false);
  const [reopenNotifNonce, setReopenNotifNonce] = useState(0);
  const [closeNotifNonce, setCloseNotifNonce] = useState(0);
  const unreadDmCount = useDmUnreadCount(account.id);
  const [todayRecord, setTodayRecord] = useState<AttendanceRecord | null>(() =>
    getTodayAttendance(account.id)
  );
  const [schedules, setSchedules] = useState<AccountSchedules>(() =>
    getAccountSchedules(account.id)
  );
  const [scanningStatus, setScanningStatus] = useState<{
    class: boolean;
    exam: boolean;
  }>({ class: false, exam: false });
  const [scanErrors, setScanErrors] = useState<{
    class: string | null;
    exam: string | null;
  }>({ class: null, exam: null });
  const accountIdRef = useRef(account.id);
  const activeTabRef = useRef<AppTab>(activeTab);
  const dmPeerRef = useRef<string | null>(dmPeerAccountId);
  const seenDmIdsRef = useRef<Set<string> | null>(null);
  const hydratedAtRef = useRef<number>(Date.now());
  const mainScrollRef = useRef<HTMLElement | null>(null);
  const [scrollMaskOverride, setScrollMaskOverride] =
    useState<ScrollMaskDetail | null>(null);
  const [incomingDmToast, setIncomingDmToast] = useState<IncomingDmToast | null>(
    null
  );

  useEffect(() => {
    const onMask = (event: Event) => {
      const detail = (event as CustomEvent<ScrollMaskDetail>).detail;
      if (!detail) return;
      if (detail.disabled) {
        setScrollMaskOverride(detail);
        return;
      }
      if (detail.start === null && detail.end === null) {
        setScrollMaskOverride(null);
        return;
      }
      setScrollMaskOverride(detail);
    };
    window.addEventListener(SCROLL_MASK_EVENT, onMask);
    return () => window.removeEventListener(SCROLL_MASK_EVENT, onMask);
  }, []);

  useEffect(() => {
    setScrollMaskOverride(null);
    if (mainScrollRef.current) {
      mainScrollRef.current.scrollTop = 0;
    }
  }, [activeTab]);

  useEffect(() => {
    accountIdRef.current = account.id;
  }, [account.id]);

  useEffect(() => {
    activeTabRef.current = activeTab;
  }, [activeTab]);

  useEffect(() => {
    dmPeerRef.current = dmPeerAccountId;
  }, [dmPeerAccountId]);

  useEffect(() => {
    if (!incomingDmToast) return;
    const t = window.setTimeout(() => setIncomingDmToast(null), 4500);
    return () => window.clearTimeout(t);
  }, [incomingDmToast]);

  // Periodically purge DM images older than 3 days
  useEffect(() => {
    purgeExpiredDmImages();
    const timer = window.setInterval(() => {
      purgeExpiredDmImages();
    }, 60 * 1000);
    return () => window.clearInterval(timer);
  }, []);

  // Presence heartbeat: update lastActiveAt every 60s while app tab is visible
  useEffect(() => {
    let lastSentAt = 0;
    const ping = (force = false) => {
      if (document.visibilityState !== 'visible') return;
      const now = Date.now();
      if (!force && now - lastSentAt < 50_000) return;
      lastSentAt = now;
      void updateAccountLastActive(account.id);
    };
    ping(true);
    const interval = window.setInterval(() => ping(false), 60_000);
    const onVisibility = () => {
      if (document.visibilityState === 'visible') ping(false);
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [account.id]);

  // Watch for newly arrived incoming DMs across all tabs (never re-alert read or sent messages)
  useEffect(() => {
    const seenStorageKey = `benchamaid_dm_notified_v1_${account.id}`;
    const loadSeen = (): Set<string> => {
      const base = new Set(listAllDirectMessages().map((m) => m.id));
      try {
        const raw = localStorage.getItem(seenStorageKey);
        if (raw) {
          const arr = JSON.parse(raw) as unknown;
          if (Array.isArray(arr)) {
            for (const id of arr) {
              if (typeof id === 'string') base.add(id);
            }
          }
        }
      } catch {
        // Ignore
      }
      return base;
    };
    const persistSeen = (set: Set<string>) => {
      try {
        const arr = Array.from(set).slice(-300);
        localStorage.setItem(seenStorageKey, JSON.stringify(arr));
      } catch {
        // Ignore
      }
    };

    hydratedAtRef.current = Date.now();
    const initialSeen = loadSeen();
    seenDmIdsRef.current = initialSeen;
    persistSeen(initialSeen);

    const onDirectMessages = () => {
      const all = listAllDirectMessages();
      const seen = seenDmIdsRef.current;
      if (!seen) {
        const nextSet = new Set(all.map((m) => m.id));
        seenDmIdsRef.current = nextSet;
        persistSeen(nextSet);
        return;
      }

      // First cloud hydration window (4s after mount): record IDs silently
      const isInitialBurst = Date.now() - hydratedAtRef.current < 4000;
      const freshIncoming = all.filter((m) => !seen.has(m.id));
      if (freshIncoming.length > 0) {
        for (const m of freshIncoming) seen.add(m.id);
        persistSeen(seen);
      }

      if (isInitialBurst || freshIncoming.length === 0) return;

      const readMap = readLastReadMap(account.id);
      const latest = freshIncoming
        .filter((m) => isDmMessageUnreadFor(m, account.id, readMap))
        .filter(
          (m) =>
            !(
              activeTabRef.current === 'dm' &&
              dmPeerRef.current === m.senderAccountId
            )
        )
        .filter((m) => Date.now() - m.createdAtMs < 2 * 60 * 1000)
        .sort((a, b) => b.createdAtMs - a.createdAtMs)[0];

      if (!latest) return;

      const prefs = getNotificationPrefs(account.id);
      if (!prefs.enabled) return;
      if (latest.sharedCard?.kind === 'mention' ? !prefs.mentions : !prefs.dms) return;

      const sender = listAllAccounts().find(
        (u) => u.id === latest.senderAccountId
      );
      setIncomingDmToast({
        id: latest.id,
        senderId: latest.senderAccountId,
        senderName: sender?.profile.displayName || sender?.handle || 'ข้อความใหม่',
        senderAvatar: sender?.profile.avatarDataUrl ?? null,
        preview: getDmPreviewText(latest) || 'ส่งข้อความถึงคุณ',
      });
      playIncomingDmChime();
    };

    window.addEventListener(DATA_EVENTS.directMessages, onDirectMessages);
    return () => {
      window.removeEventListener(DATA_EVENTS.directMessages, onDirectMessages);
    };
  }, [account.id]);

  useEffect(() => {
    setTodayRecord(getTodayAttendance(account.id));
    setSchedules(getAccountSchedules(account.id));
    const onAttendance = () => {
      setTodayRecord(getTodayAttendance(account.id));
    };
    const onSchedules = (event: Event) => {
      const detail = (event as CustomEvent<{ accountId?: string }>).detail;
      if (!detail?.accountId || detail.accountId === account.id) {
        setSchedules(getAccountSchedules(account.id));
      }
    };
    window.addEventListener(DATA_EVENTS.attendance, onAttendance);
    window.addEventListener(DATA_EVENTS.schedules, onSchedules);
    return () => {
      window.removeEventListener(DATA_EVENTS.attendance, onAttendance);
      window.removeEventListener(DATA_EVENTS.schedules, onSchedules);
    };
  }, [account.id]);

  const handleSchedulesChange = useCallback(
    (next: AccountSchedules) => {
      setSchedules(next);
      saveAccountSchedules(account.id, next);
    },
    [account.id]
  );

  const handleUploadSchedule = useCallback(
    async (kind: 'class' | 'exam', file: File): Promise<boolean> => {
      const targetAccountId = account.id;
      setScanErrors((prev) => ({ ...prev, [kind]: null }));
      setScanningStatus((prev) => ({ ...prev, [kind]: true }));

      try {
        const scanned = await scanScheduleFile(kind, file);
        // Save even if user switched tabs while scanning
        if (accountIdRef.current === targetAccountId) {
          setSchedules((prev) => {
            const next: AccountSchedules =
              kind === 'class'
                ? {
                    ...prev,
                    classSchedule: scanned as AccountSchedules['classSchedule'],
                  }
                : {
                    ...prev,
                    examSchedule: scanned as AccountSchedules['examSchedule'],
                  };
            saveAccountSchedules(targetAccountId, next);
            return next;
          });
        } else {
          const latest = getAccountSchedules(targetAccountId);
          const next: AccountSchedules =
            kind === 'class'
              ? {
                  ...latest,
                  classSchedule: scanned as AccountSchedules['classSchedule'],
                }
              : {
                  ...latest,
                  examSchedule: scanned as AccountSchedules['examSchedule'],
                };
          saveAccountSchedules(targetAccountId, next);
        }
        return true;
      } catch (err) {
        if (accountIdRef.current === targetAccountId) {
          setScanErrors((prev) => ({
            ...prev,
            [kind]:
              err instanceof Error
                ? err.message
                : 'ไม่สามารถสแกนไฟล์ได้ กรุณาลองใหม่อีกครั้ง',
          }));
        }
        return false;
      } finally {
        if (accountIdRef.current === targetAccountId) {
          setScanningStatus((prev) => ({ ...prev, [kind]: false }));
        }
      }
    },
    [account.id]
  );

  const handleClearScanError = useCallback((kind: 'class' | 'exam') => {
    setScanErrors((prev) => ({ ...prev, [kind]: null }));
  }, []);

  const handleRefreshHome = useCallback(() => {
    setTodayRecord(getTodayAttendance(account.id));
    setSchedules(getAccountSchedules(account.id));
  }, [account.id]);

  const handleOpenDm = useCallback((peerAccountId: string) => {
    returnToNotifOnDmCloseRef.current = false;
    setCloseNotifNonce(Date.now());
    setDmPeerAccountId(peerAccountId);
    setActiveTab('dm');
  }, []);

  const handleOpenDmFromNotification = useCallback((peerAccountId: string) => {
    returnTabAfterNotifRef.current = activeTabRef.current;
    returnToNotifOnDmCloseRef.current = true;
    setDmPeerAccountId(peerAccountId);
    setActiveTab('dm');
  }, []);

  const handleDmPeerChange = useCallback((nextPeerId: string | null) => {
    setDmPeerAccountId(nextPeerId);
    if (nextPeerId === null && returnToNotifOnDmCloseRef.current) {
      returnToNotifOnDmCloseRef.current = false;
      setActiveTab(returnTabAfterNotifRef.current);
      setReopenNotifNonce(Date.now());
    }
  }, []);

  return (
    <ProfilePreviewProvider
      currentAccount={account}
      todayRecord={todayRecord}
      onTodayRecordChange={setTodayRecord}
      onOpenDm={handleOpenDm}
      onOpenOwnProfile={() => {
        returnToNotifOnDmCloseRef.current = false;
        setCloseNotifNonce(Date.now());
        setDmPeerAccountId(null);
        setActiveTab('id');
      }}
    >
    <NotificationsProvider
      account={account}
      onOpenDm={handleOpenDm}
      onOpenDmFromNotification={handleOpenDmFromNotification}
      reopenNonce={reopenNotifNonce}
      closeNonce={closeNotifNonce}
      onOpenOwnProfile={() => {
        returnToNotifOnDmCloseRef.current = false;
        setDmPeerAccountId(null);
        setActiveTab('id');
      }}
      onOpenNotificationSettings={() => {
        returnTabAfterNotifRef.current = activeTabRef.current;
        setDmPeerAccountId(null);
        setActiveTab('id');
        setAccountSubViewIntent({
          subView: 'notifications',
          nonce: Date.now(),
          fromNotifications: true,
        });
      }}
    >
    {(() => {
      const baseMask = TAB_DEFAULT_SCROLL_MASKS[activeTab];
      const isDmThreadOpen = activeTab === 'dm' && dmPeerAccountId !== null;
      const maskDisabled = isDmThreadOpen || Boolean(scrollMaskOverride?.disabled);
      const maskStart = scrollMaskOverride?.start ?? baseMask.start;
      const maskEnd = scrollMaskOverride?.end ?? baseMask.end;
      const maskGradient = maskDisabled
        ? undefined
        : `linear-gradient(to bottom, transparent 0px, transparent calc(env(safe-area-inset-top, 0px) + ${maskStart}), rgba(0, 0, 0, 0.08) calc(env(safe-area-inset-top, 0px) + ${maskStart} + ((${maskEnd} - ${maskStart}) * 0.18)), rgba(0, 0, 0, 0.32) calc(env(safe-area-inset-top, 0px) + ${maskStart} + ((${maskEnd} - ${maskStart}) * 0.42)), rgba(0, 0, 0, 0.72) calc(env(safe-area-inset-top, 0px) + ${maskStart} + ((${maskEnd} - ${maskStart}) * 0.70)), rgba(0, 0, 0, 0.94) calc(env(safe-area-inset-top, 0px) + ${maskStart} + ((${maskEnd} - ${maskStart}) * 0.88)), #000 calc(env(safe-area-inset-top, 0px) + ${maskEnd}), #000 calc(100% - env(safe-area-inset-bottom, 0px) - 5.2rem), rgba(0, 0, 0, 0.92) calc(100% - env(safe-area-inset-bottom, 0px) - 4.4rem), rgba(0, 0, 0, 0.68) calc(100% - env(safe-area-inset-bottom, 0px) - 3.45rem), rgba(0, 0, 0, 0.34) calc(100% - env(safe-area-inset-bottom, 0px) - 2.35rem), rgba(0, 0, 0, 0.1) calc(100% - env(safe-area-inset-bottom, 0px) - 1.15rem), transparent 100%)`;

      return (
    <div className="relative h-dvh w-full benchama-backdrop flex flex-col overflow-hidden">
      <main
        ref={mainScrollRef}
        key={activeTab}
        data-app-scroll="true"
        className="fixed inset-0 z-10 overflow-y-auto overflow-x-clip overscroll-y-contain animate-benchama-page"
        style={
          maskGradient
            ? {
                WebkitMaskImage: maskGradient,
                maskImage: maskGradient,
              }
            : undefined
        }
      >
        {activeTab === 'home' && (
          <HomeTab
            account={account}
            todayRecord={todayRecord}
            schedules={schedules}
            onRecordChange={setTodayRecord}
            onSchedulesChange={handleSchedulesChange}
            onRefresh={handleRefreshHome}
            onGoToBenchamaId={() => setActiveTab('id')}
          />
        )}

        {activeTab === 'feed' && <TaskFeedTab account={account} />}

        {activeTab === 'dm' && (
          <DmTab
            account={account}
            initialPeerAccountId={dmPeerAccountId}
            onPeerChange={handleDmPeerChange}
            onGoToSearch={() => {
              returnToNotifOnDmCloseRef.current = false;
              setDmPeerAccountId(null);
              setActiveTab('search');
            }}
          />
        )}

        {activeTab === 'search' && (
          <SearchUsersTab
            account={account}
            todayRecord={todayRecord}
            onTodayRecordChange={setTodayRecord}
            onOpenDm={handleOpenDm}
          />
        )}

        {activeTab === 'id' && (
          <BenchamaIdTab
            account={account}
            todayRecord={todayRecord}
            schedules={schedules}
            scanningStatus={scanningStatus}
            scanErrors={scanErrors}
            onUploadSchedule={handleUploadSchedule}
            onClearScanError={handleClearScanError}
            onPreviewAppTheme={onPreviewAppTheme}
            onPreviewAppBgTexture={onPreviewAppBgTexture}
            onPreviewAppLanguage={onPreviewAppLanguage}
            onSchedulesChange={handleSchedulesChange}
            onAccountUpdate={onAccountUpdate}
            onTodayRecordChange={setTodayRecord}
            onOpenDm={handleOpenDm}
            onSignOut={onSignOut}
            openAccountSubViewIntent={accountSubViewIntent}
            onConsumeAccountSubViewIntent={() => setAccountSubViewIntent(null)}
            onReturnToNotifications={() => {
              setActiveTab(returnTabAfterNotifRef.current);
              setReopenNotifNonce(Date.now());
            }}
          />
        )}
      </main>

      <BottomNav
        activeTab={activeTab}
        onChange={(tab) => {
          returnToNotifOnDmCloseRef.current = false;
          if (tab !== 'dm') setDmPeerAccountId(null);
          setActiveTab(tab);
        }}
        unreadDmCount={unreadDmCount}
      />

      {incomingDmToast && (
        <ViewportPortal>
          <div
            role="status"
            aria-live="polite"
            className="fixed left-1/2 -translate-x-1/2 z-[95] w-[calc(100%-2rem)] max-w-[390px] pointer-events-auto"
            style={{ top: 'calc(env(safe-area-inset-top, 0px) + 1.2rem)' }}
          >
            <div className="animate-benchama-modal rounded-[24px] bg-white/95 backdrop-blur-xl shadow-[0_16px_42px_rgba(15,23,42,0.18),0_2px_10px_rgba(20,119,255,0.12)] ring-1 ring-slate-200/70 p-2.5 flex items-center gap-3">
              <button
                type="button"
                onClick={() => {
                  const senderId = incomingDmToast.senderId;
                  setIncomingDmToast(null);
                  handleOpenDm(senderId);
                }}
                className="flex-1 min-w-0 flex items-center gap-3 text-left cursor-pointer active:scale-[0.99] transition-transform"
              >
                <div className="w-11 h-11 rounded-full bg-[#eef5ff] border-2 border-[#c8dfff] flex items-center justify-center overflow-hidden shrink-0">
                  {incomingDmToast.senderAvatar ? (
                    <img
                      src={incomingDmToast.senderAvatar}
                      alt={incomingDmToast.senderName}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <User className="w-5 h-5 text-[#5a9fff]" />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-[14.5px] font-bold text-[#1e293b] truncate leading-snug">
                    {incomingDmToast.senderName}
                  </p>
                  <p className="text-[13px] text-[#475569] truncate leading-snug">
                    {incomingDmToast.preview}
                  </p>
                </div>
              </button>
              <button
                type="button"
                onClick={() => setIncomingDmToast(null)}
                aria-label="ปิดการแจ้งเตือน"
                className="w-8 h-8 rounded-full hover:bg-slate-100 text-[#64748b] flex items-center justify-center shrink-0 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        </ViewportPortal>
      )}
    </div>
      );
    })()}
    </NotificationsProvider>
    </ProfilePreviewProvider>
  );
}
