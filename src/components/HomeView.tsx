import { useCallback, useEffect, useRef, useState } from 'react';
import { User, X } from 'lucide-react';
import { listAllAccounts, type BenchamaAccount } from '../lib/benchamaAuth';
import { getTodayAttendance, type AttendanceRecord } from '../lib/benchamaData';
import {
  getAccountSchedules,
  saveAccountSchedules,
  scanScheduleFile,
  type AccountSchedules,
} from '../lib/benchamaSchedule';
import { DATA_EVENTS } from '../lib/benchamaEvents';
import {
  getDmPreviewText,
  listAllDirectMessages,
  purgeExpiredDmImages,
  useDmUnreadCount,
} from '../lib/benchamaDm';
import type { AppThemeId } from '../lib/benchamaTheme';
import { BenchamaIdTab } from './BenchamaIdTab';
import { BottomNav, type AppTab } from './BottomNav';
import { DmTab } from './DmTab';
import { HomeTab } from './HomeTab';
import { SearchUsersTab } from './SearchUsersTab';
import { TaskFeedTab } from './TaskFeedTab';
import { ViewportPortal } from './ViewportPortal';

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
  onPreviewAppTheme: (theme: AppThemeId | null) => void;
  onAccountUpdate: (account: BenchamaAccount) => void;
  onSignOut: () => void;
}

export function HomeView({
  account,
  onPreviewAppTheme,
  onAccountUpdate,
  onSignOut,
}: HomeViewProps) {
  const [activeTab, setActiveTab] = useState<AppTab>('home');
  const [dmPeerAccountId, setDmPeerAccountId] = useState<string | null>(null);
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
  const [incomingDmToast, setIncomingDmToast] = useState<IncomingDmToast | null>(
    null
  );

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

  // Watch for newly arrived incoming DMs across all tabs
  useEffect(() => {
    hydratedAtRef.current = Date.now();
    seenDmIdsRef.current = new Set(
      listAllDirectMessages().map((m) => m.id)
    );

    const onDirectMessages = () => {
      const all = listAllDirectMessages();
      const seen = seenDmIdsRef.current;
      if (!seen) {
        seenDmIdsRef.current = new Set(all.map((m) => m.id));
        return;
      }

      // On the very first cloud hydration window (first 2.5s when starting empty),
      // seed IDs silently so old messages don't spam notifications on load.
      const isInitialBurst =
        seen.size === 0 && Date.now() - hydratedAtRef.current < 2500;
      const freshIncoming = all.filter((m) => !seen.has(m.id));
      for (const m of all) seen.add(m.id);

      if (isInitialBurst || freshIncoming.length === 0) return;

      const latest = freshIncoming
        .filter((m) => m.recipientAccountId === account.id)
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
    setDmPeerAccountId(peerAccountId);
    setActiveTab('dm');
  }, []);

  return (
    <div className="min-h-dvh w-full benchama-backdrop flex flex-col">
      <main key={activeTab} className="flex-1 w-full animate-benchama-page">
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
            onPeerChange={setDmPeerAccountId}
            onGoToSearch={() => {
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
            onSchedulesChange={handleSchedulesChange}
            onAccountUpdate={onAccountUpdate}
            onTodayRecordChange={setTodayRecord}
            onOpenDm={handleOpenDm}
            onSignOut={onSignOut}
          />
        )}
      </main>

      <BottomNav
        activeTab={activeTab}
        onChange={(tab) => {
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
            style={{ top: 'calc(env(safe-area-inset-top, 0px) + 0.75rem)' }}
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
}
