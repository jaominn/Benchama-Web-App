import { useCallback, useEffect, useRef, useState } from 'react';
import type { BenchamaAccount } from '../lib/benchamaAuth';
import { getTodayAttendance, type AttendanceRecord } from '../lib/benchamaData';
import {
  getAccountSchedules,
  saveAccountSchedules,
  scanScheduleFile,
  type AccountSchedules,
} from '../lib/benchamaSchedule';
import { DATA_EVENTS } from '../lib/benchamaEvents';
import type { AppThemeId } from '../lib/benchamaTheme';
import { BenchamaIdTab } from './BenchamaIdTab';
import { BottomNav, type AppTab } from './BottomNav';
import { HomeTab } from './HomeTab';
import { SearchUsersTab } from './SearchUsersTab';
import { TaskFeedTab } from './TaskFeedTab';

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

  useEffect(() => {
    accountIdRef.current = account.id;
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

        {activeTab === 'search' && (
          <SearchUsersTab
            account={account}
            todayRecord={todayRecord}
            onTodayRecordChange={setTodayRecord}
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
            onSignOut={onSignOut}
          />
        )}
      </main>

      <BottomNav activeTab={activeTab} onChange={setActiveTab} />
    </div>
  );
}
