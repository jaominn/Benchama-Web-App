import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  Bell,
  Bookmark,
  BookOpen,
  CalendarDays,
  Check,
  ChevronRight,
  History,
  Newspaper,
  Pencil,
  Plus,
  ShieldCheck,
  Sparkles,
  Trash2,
  Users,
  X,
} from './AppIcons';
import {
  GRADE_OPTIONS,
  ROOM_OPTIONS,
  type BenchamaAccount,
} from '../lib/benchamaAuth';
import {
  createAnnouncement,
  deleteAnnouncement,
  isAnnouncementAdmin,
  listAnnouncements,
  updateAnnouncement,
  type AnnouncementItem,
} from '../lib/benchamaAnnouncements';
import { DATA_EVENTS } from '../lib/benchamaEvents';
import { useAppLanguage } from '../lib/benchamaI18n';
import {
  ATTENDANCE_META,
  ATTENDANCE_ORDER,
  type AttendanceRecord,
  type AttendanceStatus,
  formatThaiDate,
  formatThaiDateFromKey,
  formatThaiDateTimeShort,
  formatThaiTime,
  getTodayDateKey,
  saveTodayAttendance,
} from '../lib/benchamaData';
import {
  deleteSchoolHoliday,
  evaluateAttendanceVisibility,
  isBenchamaOfficialAdmin,
  listSchoolHolidays,
  saveSchoolHoliday,
  type SchoolHolidayMode,
  type SchoolHolidayRule,
  type SchoolHolidayScope,
} from '../lib/benchamaHolidays';
import {
  filterExamsForStudent,
  getActiveScheduleDisplay,
  getDayTimelineSlots,
  getNextExam,
  getTodayExams,
  THAI_DAY_NAMES,
  type AccountSchedules,
  type ClassScheduleEntry,
} from '../lib/benchamaSchedule';
import { ActivityHistoryModal } from './ActivityOverviewCard';
import { AddToHomeScreenBanner } from './AddToHomeScreenBanner';
import { BenchamaEmblem } from './BenchamaHeader';
import { FixedHeaderFadeScrim } from './FixedHeaderFadeScrim';
import { NotificationBellButton } from './NotificationsCenter';
import { PullToRefresh } from './PullToRefresh';
import { ClassEntryEditModal } from './ScheduleUploadSection';
import { VerifiedBadge } from './VerifiedBadge';
import { ViewportPortal } from './ViewportPortal';
import { LearningView } from './LearningView';
import { HomeNewsSection, NewsModal } from './NewsView';
import {
  listKnowledgeItems,
  type KnowledgeCategory,
} from '../lib/benchamaKnowledge';
import type { NewsSource } from '../lib/benchamaNews';

function formatTeacherLabel(teacher?: string): string {
  const clean = (teacher ?? '').trim();
  if (!clean) return '';
  if (/^(ครู|อ\.|อาจารย์|ดร\.|ผศ\.|รศ\.|ศ\.)/.test(clean)) {
    return clean;
  }
  return `ครู${clean}`;
}

function getTimeGreeting(
  now: Date,
  lang: 'th' | 'en' = 'th',
  isHolidayOrWeekend = false
): string {
  const minutes = now.getHours() * 60 + now.getMinutes();
  // 05:30 (330) - 08:30 (510)
  if (minutes >= 330 && minutes <= 510)
    return lang === 'en' ? 'Good morning!' : 'สวัสดีตอนเช้าอันสดใส!';
  // 08:31 (511) - 12:00 (720)
  if (minutes >= 511 && minutes <= 720) {
    if (isHolidayOrWeekend) {
      return lang === 'en'
        ? 'Happy relaxing holiday!'
        : 'สวัสดี! วันหยุดที่แสนสุขสบาย';
    }
    return lang === 'en' ? 'Have a great class!' : 'สวัสดี! เรียนให้สนุกนะ!';
  }
  // 12:01 (721) - 17:29 (1049)
  if (minutes >= 721 && minutes < 1050)
    return lang === 'en' ? 'Good afternoon!' : 'สวัสดีตอนบ่าย!';
  // 17:30 (1050) - 18:30 (1110)
  if (minutes >= 1050 && minutes <= 1110)
    return lang === 'en' ? 'Good evening!' : 'สวัสดีตอนเย็น!';
  // 18:31 - 05:29
  return lang === 'en' ? 'Good night!' : 'ฝันดีนะ!';
}

interface HomeTabProps {
  account: BenchamaAccount;
  todayRecord: AttendanceRecord | null;
  schedules: AccountSchedules;
  onRecordChange: (record: AttendanceRecord | null) => void;
  onSchedulesChange?: (next: AccountSchedules) => void;
  onRefresh?: () => void | Promise<void>;
  onGoToBenchamaId?: () => void;
}

export function HomeTab({
  account,
  todayRecord,
  schedules,
  onRecordChange,
  onSchedulesChange,
  onRefresh,
  onGoToBenchamaId,
}: HomeTabProps) {
  const [pendingStatus, setPendingStatus] = useState<AttendanceStatus | null>(null);
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [now, setNow] = useState(() => new Date());
  const [showHistoryModal, setShowHistoryModal] = useState(false);
  const [showClassDetailModal, setShowClassDetailModal] = useState(false);
  const [showExamDetailModal, setShowExamDetailModal] = useState(false);
  const [editingClassEntry, setEditingClassEntry] =
    useState<ClassScheduleEntry | null>(null);
  const [holidays, setHolidays] = useState<SchoolHolidayRule[]>(() =>
    listSchoolHolidays()
  );
  const [showHolidayManager, setShowHolidayManager] = useState(false);
  const [showLearningView, setShowLearningView] = useState(false);
  const [learningInitialTab, setLearningInitialTab] =
    useState<KnowledgeCategory>('camp');
  const [knowledgeVersion, setKnowledgeVersion] = useState(0);
  const [activeNewsSource, setActiveNewsSource] = useState<NewsSource | null>(null);
  const [announcements, setAnnouncements] = useState<AnnouncementItem[]>(() =>
    listAnnouncements()
  );
  const [showAnnouncementModal, setShowAnnouncementModal] = useState(false);
  const [editingAnnouncement, setEditingAnnouncement] =
    useState<AnnouncementItem | null>(null);
  const [confirmDeleteAnnouncementId, setConfirmDeleteAnnouncementId] = useState<
    string | null
  >(null);

  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 60_000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    const onKnowledge = () => setKnowledgeVersion((v) => v + 1);
    window.addEventListener(DATA_EVENTS.knowledge, onKnowledge);
    return () => window.removeEventListener(DATA_EVENTS.knowledge, onKnowledge);
  }, []);

  const knowledgeCounts = useMemo(() => {
    void knowledgeVersion;
    const all = listKnowledgeItems();
    return {
      camp: all.filter((i) => i.category === 'camp').length,
      exam: all.filter((i) => i.category === 'exam').length,
      community: all.filter((i) => i.category === 'community').length,
    };
  }, [knowledgeVersion]);

  const openLearningTab = (tab: KnowledgeCategory) => {
    setLearningInitialTab(tab);
    setShowLearningView(true);
  };

  useEffect(() => {
    const sync = () => setHolidays(listSchoolHolidays());
    window.addEventListener(DATA_EVENTS.holidays, sync);
    return () => window.removeEventListener(DATA_EVENTS.holidays, sync);
  }, []);

  useEffect(() => {
    const sync = () => setAnnouncements(listAnnouncements());
    window.addEventListener(DATA_EVENTS.announcements, sync);
    return () => window.removeEventListener(DATA_EVENTS.announcements, sync);
  }, []);

  const filteredExamData = useMemo(
    () =>
      schedules.examSchedule
        ? filterExamsForStudent(schedules.examSchedule.entries, account.profile)
        : null,
    [schedules.examSchedule, account.profile]
  );

  const todayExams = useMemo(
    () =>
      filteredExamData ? getTodayExams(filteredExamData.entries, now) : [],
    [filteredExamData, now]
  );

  const isExamDay = todayExams.length > 0;

  const scheduleDisplay = useMemo(
    () =>
      schedules.classSchedule
        ? getActiveScheduleDisplay(schedules.classSchedule.entries, now)
        : null,
    [schedules.classSchedule, now]
  );

  const modalTimelineSlots = useMemo(
    () =>
      scheduleDisplay && schedules.classSchedule
        ? getDayTimelineSlots(
            schedules.classSchedule.entries,
            scheduleDisplay.dayOfWeek,
            { isToday: scheduleDisplay.dayOffset === 0, now }
          )
        : [],
    [scheduleDisplay, schedules.classSchedule, now]
  );

  const nextExam = useMemo(
    () =>
      filteredExamData ? getNextExam(filteredExamData.entries, now) : null,
    [filteredExamData, now]
  );

  const handleSaveEditedClass = (saved: ClassScheduleEntry) => {
    if (!schedules.classSchedule || !onSchedulesChange) {
      setEditingClassEntry(null);
      return;
    }
    const nextEntries = schedules.classSchedule.entries
      .map((item) => (item.id === saved.id ? saved : item))
      .sort((a, b) =>
        a.dayOfWeek !== b.dayOfWeek
          ? a.dayOfWeek - b.dayOfWeek
          : a.startTime.localeCompare(b.startTime)
      );
    const uniqueSubjects = Array.from(
      new Set(nextEntries.map((item) => item.subject.trim()).filter(Boolean))
    );
    onSchedulesChange({
      ...schedules,
      classSchedule: {
        ...schedules.classSchedule,
        subjects: uniqueSubjects,
        entries: nextEntries,
      },
    });
    setEditingClassEntry(null);
  };

  const handleDeleteEditedClass = (entryId: string) => {
    if (!schedules.classSchedule || !onSchedulesChange) {
      setEditingClassEntry(null);
      return;
    }
    const nextEntries = schedules.classSchedule.entries.filter(
      (item) => item.id !== entryId
    );
    const uniqueSubjects = Array.from(
      new Set(nextEntries.map((item) => item.subject.trim()).filter(Boolean))
    );
    onSchedulesChange({
      ...schedules,
      classSchedule: {
        ...schedules.classSchedule,
        subjects: uniqueSubjects,
        entries: nextEntries,
      },
    });
    setEditingClassEntry(null);
  };

  const displayName = account.profile.displayName || account.handle;
  const activeStatus = pendingStatus ?? todayRecord?.status ?? null;

  const handleSelectStatus = (status: AttendanceStatus) => {
    setError(null);
    const meta = ATTENDANCE_META[status];

    if (!meta.requiresReason) {
      const res = saveTodayAttendance({
        accountId: account.id,
        status,
        reason: '',
      });
      if (res.ok) {
        setPendingStatus(null);
        setReason('');
        onRecordChange(res.record);
      }
      return;
    }

    // Status requires a reason (ขาด/ลา, มาสาย/บ่าย, อื่นๆ)
    setPendingStatus(status);
    if (todayRecord && todayRecord.status === status) {
      setReason(todayRecord.reason);
    } else {
      setReason('');
    }
  };

  const handleReasonSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!pendingStatus) return;
    setError(null);

    const res = saveTodayAttendance({
      accountId: account.id,
      status: pendingStatus,
      reason,
    });

    if (!res.ok) {
      setError(res.error);
      return;
    }

    onRecordChange(res.record);
    setPendingStatus(null);
    setReason('');
  };

  const handleCancelReason = () => {
    setPendingStatus(null);
    setReason('');
    setError(null);
  };

  const isOfficialHolidayAdmin = isBenchamaOfficialAdmin(account.handle);
  const canManageAnnouncements = isAnnouncementAdmin(account.handle);
  const hasUploadedClassSchedule = Boolean(
    schedules.classSchedule && schedules.classSchedule.entries.length > 0
  );
  const pinScheduleTop = hasUploadedClassSchedule || isExamDay;
  const attendanceVisibility = useMemo(
    () =>
      evaluateAttendanceVisibility(
        now,
        account.profile,
        account.handle,
        holidays
      ),
    [now, account.profile, account.handle, holidays]
  );
  const showAttendanceCard = attendanceVisibility.show;

  const { lang, t } = useAppLanguage();
  const handlePullRefresh = () => {
    setNow(new Date());
    setHolidays(listSchoolHolidays());
    setAnnouncements(listAnnouncements());
    return onRefresh?.();
  };

  const renderScheduleSection = (className = '') => (
    <section
      className={`${className} w-full min-w-0 space-y-3`}
      aria-label="คาบเรียนและสอบถัดไป"
    >
      {isExamDay ? (
        (() => {
          const activeOrNext =
            todayExams.find((t) => t.status === 'ongoing') ??
            todayExams.find((t) => t.status === 'upcoming') ??
            todayExams[todayExams.length - 1];
          return (
            <button
              type="button"
              onClick={() => setShowExamDetailModal(true)}
              aria-label="ดูรายละเอียดตารางสอบวันนี้ทั้งหมด"
              className="group w-full text-left benchama-card animate-benchama-card px-6 py-5 sm:px-7 sm:py-6 hover:bg-[#fafcff] active:scale-[0.99] transition-all cursor-pointer"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h3 className="text-[24px] sm:text-[26px] leading-[1.2] font-bold tracking-[-0.02em] text-[#222831] truncate">
                    {activeOrNext.entry.subject}
                  </h3>
                  <p className="mt-1 text-[16px] text-[#3d4650] tabular-nums">
                    {activeOrNext.entry.startTime} - {activeOrNext.entry.endTime}
                  </p>
                </div>
                <ChevronRight className="w-5 h-5 text-[#b0bcc9] group-hover:text-[#5c6d80] shrink-0 mt-1.5 transition-colors" />
              </div>
            </button>
          );
        })()
      ) : (
        <>
          {scheduleDisplay ? (
            <button
              type="button"
              onClick={() => setShowClassDetailModal(true)}
              aria-label="ดูรายละเอียดคาบเรียนทั้งหมดหรือแก้ไข"
              className="group w-full text-left benchama-card animate-benchama-card px-6 py-5 sm:px-7 sm:py-6 hover:bg-[#fafcff] active:scale-[0.99] transition-all cursor-pointer"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
                    <h3 className="text-[25px] sm:text-[27px] leading-[1.18] font-bold tracking-[-0.02em] text-[#222831]">
                      {scheduleDisplay.current.subject}
                    </h3>
                    {scheduleDisplay.current.teacher && (
                      <span className="text-[16px] sm:text-[17px] font-medium text-[#313538]">
                        {formatTeacherLabel(scheduleDisplay.current.teacher)}
                      </span>
                    )}
                  </div>
                  <p className="mt-1 text-[16px] text-[#3d4650] tabular-nums">
                    {scheduleDisplay.current.kind === 'dismissed'
                      ? `จบคาบสุดท้าย ${scheduleDisplay.current.startTime} น.`
                      : `${scheduleDisplay.current.startTime} - ${scheduleDisplay.current.endTime}`}
                  </p>
                </div>
                <ChevronRight className="w-5 h-5 text-[#b0bcc9] group-hover:text-[#5c6d80] shrink-0 mt-1.5 transition-colors" />
              </div>

              {scheduleDisplay.next &&
                scheduleDisplay.current.kind !== 'dismissed' && (
                  <p className="mt-4 text-[15px] text-[#2e3338] truncate">
                    <span>คาบถัดไป {scheduleDisplay.next.subject}</span>
                    {scheduleDisplay.next.teacher && (
                      <span>
                        {' '}
                        - {formatTeacherLabel(scheduleDisplay.next.teacher)}
                      </span>
                    )}
                  </p>
                )}
            </button>
          ) : !hasUploadedClassSchedule ? (
            <button
              type="button"
              onClick={onGoToBenchamaId}
              className="w-full text-left benchama-card animate-benchama-card px-5 py-4 sm:px-6 sm:py-5 flex items-center gap-3.5 hover:bg-[#fafcff] active:scale-[0.99] transition-all cursor-pointer"
            >
              <span className="w-[44px] h-[44px] rounded-full bg-[#eef5ff] text-[var(--app-accent)] flex items-center justify-center shrink-0">
                <BookOpen className="w-5 h-5" strokeWidth={2.2} />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-[12.5px] font-medium text-[#5f7690]">
                  {t('คาบถัดไป', 'Next Class')}
                </p>
                <p className="mt-0.5 text-[14.5px] font-semibold text-[#2b3036]">
                  {t(
                    'กรุณาอัปโหลดตารางเรียนใน BenchamaID',
                    'Upload your class schedule in BenchamaID'
                  )}
                </p>
              </div>
              <ChevronRight className="w-5 h-5 text-[#98a6b5] shrink-0" />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setShowClassDetailModal(true)}
              className="w-full text-left benchama-card animate-benchama-card px-5 py-4 sm:px-6 sm:py-5 flex items-center gap-3.5 hover:bg-[#fafcff] active:scale-[0.99] transition-all cursor-pointer"
            >
              <span className="w-[44px] h-[44px] rounded-full bg-[#e0f2fe] text-[#075985] flex items-center justify-center shrink-0">
                <BookOpen className="w-5 h-5" strokeWidth={2.2} />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-[12.5px] font-medium text-[#075985]">
                  {t('คาบถัดไป', 'Next Class')}
                </p>
                <p className="mt-0.5 text-[14.5px] font-semibold text-[#2b3036]">
                  {t('ไม่พบคาบเรียนถัดไปในตาราง', 'No upcoming classes today')}
                </p>
              </div>
              <ChevronRight className="w-5 h-5 text-[#98a6b5] shrink-0" />
            </button>
          )}

          {nextExam && (
            <button
              type="button"
              onClick={() => setShowExamDetailModal(true)}
              aria-label="ดูรายละเอียดตารางสอบ"
              className="group w-full text-left benchama-card animate-benchama-card px-6 py-4 sm:px-7 sm:py-5 hover:bg-[#fafcff] active:scale-[0.99] transition-all cursor-pointer"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h3 className="text-[19px] font-bold tracking-[-0.015em] text-[#222831] truncate">
                    {nextExam.entry.subject}
                  </h3>
                  <p className="mt-0.5 text-[14.5px] text-[#3d4650] tabular-nums">
                    {nextExam.dateLabel} · {nextExam.entry.startTime} -{' '}
                    {nextExam.entry.endTime}
                  </p>
                </div>
                <ChevronRight className="w-5 h-5 text-[#b0bcc9] group-hover:text-[#5c6d80] shrink-0 mt-1 transition-colors" />
              </div>
            </button>
          )}
        </>
      )}
    </section>
  );

  return (
    <PullToRefresh onRefresh={handlePullRefresh}>
      {/* Fixed greeting header matching other tabs */}
      <ViewportPortal>
        <header
          className="fixed top-0 inset-x-0 z-20 pointer-events-none px-5 sm:px-6 md:px-8"
          style={{ paddingTop: 'calc(env(safe-area-inset-top, 0px) + 1.2rem)' }}
        >
          <FixedHeaderFadeScrim height="11rem" />
          <div className="relative z-10 w-full max-w-[440px] md:max-w-[820px] lg:max-w-[1040px] mx-auto">
            <div className="flex items-start justify-between gap-3">
              <BenchamaEmblem className="h-[60px] sm:h-[68px] w-auto mb-1.5 drop-shadow-[0_4px_12px_rgba(255,193,7,0.16)]" />
              <div className="flex items-center gap-2.5 mt-1 shrink-0 pointer-events-auto">
                {canManageAnnouncements && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingAnnouncement(null);
                      setShowAnnouncementModal(true);
                    }}
                    aria-label={t('เพิ่มประกาศ', 'Add announcement')}
                    title={t('เพิ่มประกาศ', 'Add announcement')}
                    className="w-[48px] h-[48px] rounded-full bg-white text-[#1e293b] shadow-[0_2px_6px_rgba(15,23,42,0.04),0_8px_22px_-3px_rgba(15,23,42,0.09)] ring-1 ring-white/80 hover:bg-[#f8fbff] active:scale-[0.9] transition-all duration-200 flex items-center justify-center shrink-0 cursor-pointer"
                  >
                    <Plus className="w-[22px] h-[22px]" strokeWidth={2.2} />
                  </button>
                )}
                <NotificationBellButton />
              </div>
            </div>
            <h1 className="text-[28px] sm:text-[32px] leading-[1.2] font-bold tracking-[-0.02em] text-[#222831] break-words [text-shadow:0_1px_12px_rgba(255,255,255,0.92)]">
              {getTimeGreeting(
                now,
                lang,
                !attendanceVisibility.show || todayRecord?.status === 'holiday'
              )}{' '}
              <span className="inline-flex items-center gap-1.5 align-baseline">
                <span>{displayName}</span>
                <span className="pointer-events-auto inline-flex items-center">
                  <VerifiedBadge
                    handle={account.handle}
                    className="w-6 h-6 sm:w-7 sm:h-7"
                  />
                </span>
              </span>
            </h1>
            <p className="mt-1 text-[15px] sm:text-[16px] text-[#5c6d80] [text-shadow:0_1px_10px_rgba(255,255,255,0.88)]">
              {t(
                'เกียรติเลื่องลือ คือผลงาน การฝึกฝน',
                'Benchamarachuthit School Community'
              )}
            </p>
          </div>
        </header>
      </ViewportPortal>

      <div
        className="w-full max-w-[440px] md:max-w-[820px] lg:max-w-[1040px] mx-auto px-5 sm:px-6 md:px-8 pb-28 space-y-4 md:space-y-5"
        style={{ paddingTop: 'calc(env(safe-area-inset-top, 0px) + 11.35rem)' }}
      >
        {/* Add to Home Screen bar (auto-hidden when already opened from Home Screen) */}
        <AddToHomeScreenBanner />

        {/* Top Priority: Official Announcements (hidden when empty) */}
        {announcements.length > 0 && (
          <section className="space-y-2.5" aria-label={t('ประกาศทางการ', 'Official Announcements')}>
            <div className="flex items-center justify-between gap-2 px-1">
              <h2 className="text-[19px] font-bold text-[#1e293b] leading-none">
                {t('ประกาศ', 'Announcements')}
              </h2>
            </div>

            <div
              className={
                announcements.length > 1
                  ? 'grid grid-cols-1 md:grid-cols-2 gap-3.5 items-stretch'
                  : 'space-y-3'
              }
            >
              {announcements.map((ann) => {
                const isConfirming = confirmDeleteAnnouncementId === ann.id;
                const d = new Date(ann.createdAt);
                const validDate = !Number.isNaN(d.getTime());
                const formattedTimestamp = validDate
                  ? (() => {
                      const sameYear = d.getFullYear() === now.getFullYear();
                      const datePart = new Intl.DateTimeFormat(
                        lang === 'en' ? 'en-US' : 'th-TH',
                        sameYear
                          ? { day: 'numeric', month: 'short' }
                          : { day: 'numeric', month: 'short', year: 'numeric' }
                      ).format(d);
                      const timePart = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
                      return `${datePart} • ${timePart}`;
                    })()
                  : '';
                const shortAuthor =
                  ann.authorHandle === 'publicrelations'
                    ? 'PRBJ'
                    : ann.authorHandle === 'studentcouncil'
                      ? 'สภานักเรียนฯ'
                      : ann.authorHandle === 'benchamarachuthit'
                        ? 'เบญจมราชูทิศ'
                        : ann.authorDisplayName;

                return (
                  <article
                    key={ann.id}
                    className="animate-benchama-card h-full bg-white rounded-[32px] px-6 py-5 sm:px-7 sm:py-6 shadow-[0_2px_10px_rgba(15,23,42,0.03),0_12px_28px_-4px_var(--app-card-shadow)]"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <h3 className="text-[19px] sm:text-[21px] font-bold text-[#063567] leading-snug tracking-[-0.01em] break-words">
                          <span>{ann.title}</span>
                          <span className="mx-1.5 text-[#063567]/75 font-semibold">•</span>
                          <span className="whitespace-nowrap inline-flex items-center gap-1.5 align-baseline">
                            <span>{shortAuthor}</span>
                            <VerifiedBadge
                              handle={ann.authorHandle}
                              className="w-[19px] h-[19px] shrink-0 translate-y-[-1px]"
                            />
                          </span>
                        </h3>

                        {ann.body && (
                          <p className="mt-1.5 text-[15px] sm:text-[16px] text-[#355c82] leading-relaxed whitespace-pre-line break-words">
                            {ann.body}
                          </p>
                        )}

                        {formattedTimestamp && (
                          <p className="mt-2.5 text-[13px] font-medium text-[#46698a] tabular-nums">
                            {formattedTimestamp}
                          </p>
                        )}
                      </div>

                      {canManageAnnouncements && (
                        <div className="flex items-center gap-1.5 shrink-0 pt-0.5">
                          <button
                            type="button"
                            onClick={() => {
                              setConfirmDeleteAnnouncementId(null);
                              setEditingAnnouncement(ann);
                              setShowAnnouncementModal(true);
                            }}
                            aria-label="แก้ไขประกาศ"
                            className="w-9 h-9 rounded-full bg-[#f5f6f8] hover:bg-[#eaedf2] text-[#313538] flex items-center justify-center cursor-pointer transition-colors"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          {isConfirming ? (
                            <button
                              type="button"
                              onClick={() => {
                                deleteAnnouncement(ann.id, account.handle);
                                setConfirmDeleteAnnouncementId(null);
                              }}
                              className="h-9 px-3 rounded-full bg-[#e11d48] text-white text-[12px] font-bold cursor-pointer"
                            >
                              ยืนยันลบ
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteAnnouncementId(ann.id)}
                              aria-label="ลบประกาศ"
                              className="w-9 h-9 rounded-full bg-[#f5f6f8] hover:bg-[#ffe4e6] text-[#313538] hover:text-[#be123c] flex items-center justify-center cursor-pointer transition-colors"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          </section>
        )}

        {/* Top Priority #2: Move uploaded class schedule (or active exam day) to the very top of Home */}
        {pinScheduleTop && renderScheduleSection()}

        <div className="flex flex-col gap-4 md:grid md:grid-cols-2 md:gap-6 md:items-stretch">
          {/* Left column on iPad: Featured news hero (50% width, flush height with right column) */}
          <div className="contents md:flex md:flex-col md:gap-5 md:min-w-0 md:min-h-0">
            <div className="order-1 w-full min-w-0 md:flex-1 md:flex md:flex-col md:min-h-0">
              <HomeNewsSection onOpenSource={(src) => setActiveNewsSource(src)} />
            </div>

            <section
              className="order-4 w-full min-w-0 md:hidden space-y-2.5"
              aria-label={t('การเรียนรู้', 'Learning')}
            >
              <div className="flex items-center justify-between gap-2 px-1">
                <h2 className="text-[17.5px] font-bold text-[#1e293b] leading-none">
                  {t('การเรียนรู้', 'Learning')}
                </h2>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => openLearningTab('camp')}
                  className="group benchama-capsule w-full h-[62px] pl-[9px] pr-3.5 flex items-center gap-2.5 min-w-0 text-left cursor-pointer"
                >
                  <span className="w-[44px] h-[44px] rounded-full bg-[#e0f2fe] text-[#075985] flex items-center justify-center shrink-0">
                    <Sparkles className="w-5 h-5" strokeWidth={2.2} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-[14px] font-bold text-[#2b3036] leading-tight truncate">
                      {t('คลังค่าย', 'Camps')}
                    </span>
                    <span className="block text-[11.5px] text-[#6d7e91] leading-tight mt-0.5 truncate tabular-nums">
                      {t(`${knowledgeCounts.camp} รายการ`, `${knowledgeCounts.camp} items`)}
                    </span>
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => openLearningTab('exam')}
                  className="group benchama-capsule w-full h-[62px] pl-[9px] pr-3.5 flex items-center gap-2.5 min-w-0 text-left cursor-pointer"
                >
                  <span className="w-[44px] h-[44px] rounded-full bg-[#f3e8ff] text-[#6d28d9] flex items-center justify-center shrink-0">
                    <Bookmark className="w-5 h-5" strokeWidth={2.2} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-[14px] font-bold text-[#2b3036] leading-tight truncate">
                      {t('คลังข้อสอบ', 'Exams')}
                    </span>
                    <span className="block text-[11.5px] text-[#6d7e91] leading-tight mt-0.5 truncate tabular-nums">
                      {t(`${knowledgeCounts.exam} รายการ`, `${knowledgeCounts.exam} items`)}
                    </span>
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => openLearningTab('community')}
                  className="col-span-2 benchama-capsule h-[62px] pl-[9px] pr-5 text-left cursor-pointer flex items-center justify-between gap-3 min-w-0"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="w-[44px] h-[44px] rounded-full bg-[#dcfce7] text-[#166534] flex items-center justify-center shrink-0">
                      <Users className="w-5 h-5" strokeWidth={2.2} />
                    </span>
                    <div className="min-w-0">
                      <p className="text-[14px] font-bold text-[#2b3036] leading-tight flex items-center gap-1.5 truncate">
                        <span>{t('จากชุมชน', 'From Community')}</span>
                        <span className="text-[11.5px] font-semibold text-[#166534] tabular-nums">
                          · {t(`${knowledgeCounts.community} รายการ`, `${knowledgeCounts.community} items`)}
                        </span>
                      </p>
                      <p className="text-[11.5px] text-[#6d7e91] leading-tight mt-0.5 truncate">
                        {t('แชร์ค่าย · ข้อสอบ · แหล่งเรียนรู้จากเพื่อนๆ', 'Camps, exams & notes shared by students')}
                      </p>
                    </div>
                  </div>
                  <ChevronRight className="w-5 h-5 text-[#94a3b8] shrink-0" />
                </button>
              </div>
            </section>
          </div>

          {/* Right column on iPad (50% width): News Channels, Learning Hub, Attendance, Schedule — aligned flush top & bottom */}
          <div className="contents md:flex md:flex-col md:justify-between md:gap-5 md:min-w-0">
            {/* Attendance card (Mon-Fri default, controlled by @benchamarachuthit holiday overrides) */}
            {showAttendanceCard ? (
            <section className="order-2 md:order-3 w-full min-w-0 benchama-card animate-benchama-card px-6 py-6 sm:px-7 sm:py-7">
            <div className="flex items-baseline justify-between gap-3 mb-4">
              <h2 className="text-[21px] sm:text-[22px] font-semibold tracking-[-0.01em] text-[#2e3338]">
                {t('วันนี้มาเรียนไหม?', 'Attending today?')}
              </h2>
              <span className="text-[12.5px] text-[#6d7e91] whitespace-nowrap shrink-0">
                {lang === 'en'
                  ? now.toLocaleDateString('en-US', {
                      weekday: 'short',
                      month: 'short',
                      day: 'numeric',
                    })
                  : formatThaiDate(now)}
              </span>
            </div>

            <div className="flex flex-wrap gap-2.5">
              {ATTENDANCE_ORDER.map((status) => {
                const meta = ATTENDANCE_META[status];
                const isSelected = activeStatus === status;
                const isConfirmed =
                  todayRecord?.status === status && pendingStatus === null;

                const pastelStyles: Record<
                  AttendanceStatus,
                  { base: string; selected: string }
                > = {
                  present: {
                    base: 'bg-[#dcfce7] hover:bg-[#c8f7d8] text-[#166534] shadow-[0_1px_2px_rgba(15,23,42,0.03),0_3px_8px_-2px_rgba(22,163,74,0.1)] focus-visible:ring-[#4ade80]/55',
                    selected:
                      'bg-[#bbf7d0] text-[#14532d] ring-2 ring-[#4ade80]/80 ring-offset-2 ring-offset-white shadow-[0_2px_6px_rgba(22,163,74,0.14),0_8px_18px_-4px_rgba(74,222,128,0.28)]',
                  },
                  absent: {
                    base: 'bg-[#ffe4e6] hover:bg-[#ffd2d7] text-[#9f1239] shadow-[0_1px_2px_rgba(15,23,42,0.03),0_3px_8px_-2px_rgba(225,29,72,0.1)] focus-visible:ring-[#fb7185]/55',
                    selected:
                      'bg-[#fecdd3] text-[#881337] ring-2 ring-[#fb7185]/80 ring-offset-2 ring-offset-white shadow-[0_2px_6px_rgba(225,29,72,0.14),0_8px_18px_-4px_rgba(251,113,133,0.26)]',
                  },
                  late: {
                    base: 'bg-[#fef3c7] hover:bg-[#fde89f] text-[#92400e] shadow-[0_1px_2px_rgba(15,23,42,0.03),0_3px_8px_-2px_rgba(217,119,6,0.1)] focus-visible:ring-[#fbbf24]/55',
                    selected:
                      'bg-[#fde68a] text-[#78350f] ring-2 ring-[#fbbf24]/85 ring-offset-2 ring-offset-white shadow-[0_2px_6px_rgba(217,119,6,0.14),0_8px_18px_-4px_rgba(251,191,36,0.28)]',
                  },
                  holiday: {
                    base: 'bg-[#e0f2fe] hover:bg-[#cae9fd] text-[#075985] shadow-[0_1px_2px_rgba(15,23,42,0.03),0_3px_8px_-2px_rgba(2,132,199,0.1)] focus-visible:ring-[#38bdf8]/55',
                    selected:
                      'bg-[#bae6fd] text-[#0c4a6e] ring-2 ring-[#38bdf8]/80 ring-offset-2 ring-offset-white shadow-[0_2px_6px_rgba(2,132,199,0.14),0_8px_18px_-4px_rgba(56,189,248,0.28)]',
                  },
                  other: {
                    base: 'bg-[#ede9fe] hover:bg-[#e1d9fe] text-[#5b21b6] shadow-[0_1px_2px_rgba(15,23,42,0.03),0_3px_8px_-2px_rgba(124,58,237,0.1)] focus-visible:ring-[#a78bfa]/55',
                    selected:
                      'bg-[#ddd6fe] text-[#4c1d95] ring-2 ring-[#a78bfa]/80 ring-offset-2 ring-offset-white shadow-[0_2px_6px_rgba(124,58,237,0.14),0_8px_18px_-4px_rgba(167,139,250,0.28)]',
                  },
                };

                const baseClasses =
                  'h-[42px] px-5 rounded-full text-[15px] font-medium inline-flex items-center justify-center gap-1.5 transition-all duration-200 whitespace-nowrap shrink-0 benchama-press focus-visible:outline-none focus-visible:ring-2 cursor-pointer';

                return (
                  <button
                    key={status}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => handleSelectStatus(status)}
                    className={`${baseClasses} ${
                      isSelected
                        ? pastelStyles[status].selected
                        : pastelStyles[status].base
                    }`}
                  >
                    {isConfirmed && <Check className="w-4 h-4 shrink-0" strokeWidth={2.6} />}
                    <span>{t(meta.buttonLabel, meta.buttonLabelEn)}</span>
                  </button>
                );
              })}
            </div>

        {/* Reason input box when selecting ขาด/ลา, มาสาย/บ่าย, or อื่นๆ */}
        {pendingStatus && ATTENDANCE_META[pendingStatus].requiresReason && (
          <form
            onSubmit={handleReasonSubmit}
            className="mt-5 pt-4 border-t border-slate-100 space-y-3"
          >
            <div>
              <label
                htmlFor="attendance-reason"
                className="block text-[14px] font-medium text-[#313538] mb-2 pl-1"
              >
                {t(
                  `ระบุเหตุผล (${ATTENDANCE_META[pendingStatus].buttonLabel})`,
                  `Reason (${ATTENDANCE_META[pendingStatus].buttonLabelEn})`
                )}
              </label>
              <textarea
                id="attendance-reason"
                rows={2}
                maxLength={200}
                autoFocus
                value={reason}
                onChange={(e) => {
                  setReason(e.target.value);
                  if (error) setError(null);
                }}
                placeholder={t('กรอกรายละเอียดเพิ่มเติม', 'Add more details')}
                className="w-full rounded-[18px] bg-[#e8edf2] px-4 py-3 text-[15px] text-[#24292f] placeholder:text-[#8492a2] resize-none focus:outline-none focus:bg-[#eef3f7] focus:ring-[2.5px] focus:ring-[#1477ff]/35 transition-colors"
              />
            </div>

            {error && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-2xl bg-[#fff1f2] px-3.5 py-2.5 text-[13.5px] text-[#b42318]"
              >
                <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <div className="flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={handleCancelReason}
                className="h-[38px] px-4 rounded-full text-[14px] font-medium text-[#5f7690] hover:bg-slate-100 transition-colors cursor-pointer"
              >
                {t('ยกเลิก', 'Cancel')}
              </button>
              <button
                type="submit"
                className="benchama-primary-btn h-[38px] px-5 text-[14px] font-medium cursor-pointer"
              >
                {t('บันทึกเหตุผล', 'Save reason')}
              </button>
            </div>
          </form>
        )}

        {/* Saved summary line */}
        {todayRecord && !pendingStatus && (
          <div className="mt-5 pt-4 border-t border-slate-100 flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[14px] text-[#313538]">
                <span className="text-[#6d7e91]">{t('บันทึกวันนี้ · ', 'Today · ')}</span>
                <span
                  className={`font-semibold ${
                    todayRecord.status === 'present'
                      ? 'text-[#166534]'
                      : todayRecord.status === 'absent'
                        ? 'text-[#9f1239]'
                        : todayRecord.status === 'late'
                          ? 'text-[#92400e]'
                          : todayRecord.status === 'holiday'
                            ? 'text-[#075985]'
                            : 'text-[#5b21b6]'
                  }`}
                >
                  {t(
                    ATTENDANCE_META[todayRecord.status].label,
                    ATTENDANCE_META[todayRecord.status].labelEn
                  )}
                </span>
                <span className="text-[#6d7e91]">
                  {' '}
                  · {formatThaiTime(todayRecord.updatedAt)}{lang === 'en' ? '' : ' น.'}
                </span>
              </p>
              {todayRecord.reason && (
                <p className="mt-1 text-[14px] text-[#4b5b6c] break-words">
                  {t(`เหตุผล: ${todayRecord.reason}`, `Reason: ${todayRecord.reason}`)}
                </p>
              )}
            </div>
          </div>
        )}

        {/* Retroactive attendance & activity edit button */}
        {!pendingStatus && (
          <div
            className={`${
              todayRecord ? 'mt-3.5 pt-3' : 'mt-5 pt-3.5'
            } border-t border-slate-100 space-y-2`}
          >
            <button
              type="button"
              onClick={() => setShowHistoryModal(true)}
              className="w-full h-[40px] px-4 rounded-full bg-[#f4f7fb] hover:bg-[#e8eff7] shadow-[0_1px_2px_rgba(15,23,42,0.03),0_4px_10px_-2px_rgba(15,23,42,0.04)] text-[13.5px] font-medium text-[#2b3036] inline-flex items-center justify-center gap-2 transition-all benchama-press cursor-pointer"
            >
              <History className="w-4 h-4 text-[var(--app-accent)] shrink-0" strokeWidth={2.2} />
              <span>{t('แก้ไขข้อมูลเกี่ยวกับการมาเรียน', 'Edit attendance records')}</span>
            </button>
            {isOfficialHolidayAdmin && (
              <button
                type="button"
                onClick={() => setShowHolidayManager(true)}
                className="w-full h-[40px] px-4 rounded-full bg-[#eef5ff] hover:bg-[#dfeaff] shadow-[0_1px_2px_rgba(29,78,216,0.04),0_4px_10px_-2px_rgba(29,78,216,0.06)] text-[13.5px] font-semibold text-[#1d4ed8] inline-flex items-center justify-center gap-2 transition-all benchama-press cursor-pointer"
              >
                <CalendarDays className="w-4 h-4 shrink-0" strokeWidth={2.2} />
                <span>{t('จัดการวันหยุด / วันที่แสดงคำถาม', 'Manage holidays & attendance prompt')}</span>
              </button>
            )}
          </div>
        )}
      </section>
        ) : isOfficialHolidayAdmin ? (
          <section className="order-2 md:order-3 w-full min-w-0 benchama-card animate-benchama-card px-6 py-5 sm:px-7 sm:py-6">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 text-[12.5px] font-semibold text-[#1d4ed8]">
                  <ShieldCheck className="w-4 h-4 shrink-0" />
                  <span>บัญชีทางการ @benchamarachuthit</span>
                </div>
                <h2 className="mt-1 text-[18px] font-bold text-[#222831]">
                  วันนี้ซ่อนคำถาม &ldquo;วันนี้มาเรียนไหม?&rdquo;
                </h2>
                <p className="mt-0.5 text-[13.5px] text-[#5c6d80]">
                  {attendanceVisibility.matchedRule?.title
                    ? `กำหนดการ: ${attendanceVisibility.matchedRule.title}`
                    : attendanceVisibility.isWeekend
                      ? 'วันเสาร์ - อาทิตย์ (ซ่อนอัตโนมัติ)'
                      : 'กำหนดให้ซ่อนสำหรับบัญชีนี้วันนี้'}
                </p>
              </div>
              <span className="text-[12.5px] text-[#6d7e91] whitespace-nowrap shrink-0">
                {formatThaiDate(now)}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setShowHolidayManager(true)}
              className="mt-4 w-full h-[42px] px-4 rounded-full bg-[#eef5ff] hover:bg-[#dfeaff] shadow-[0_1px_2px_rgba(29,78,216,0.04),0_4px_10px_-2px_rgba(29,78,216,0.06)] text-[14px] font-semibold text-[#1d4ed8] inline-flex items-center justify-center gap-2 transition-all benchama-press cursor-pointer"
            >
              <CalendarDays className="w-4 h-4 shrink-0" strokeWidth={2.2} />
              <span>จัดการวันหยุด / วันที่แสดงคำถาม</span>
            </button>
          </section>
        ) : null}

      {!pinScheduleTop && renderScheduleSection('order-3 md:order-4')}

            {/* iPad / Desktop Right Column: 2+1 Capsule Bento for News Channels & Learning Hub */}
            <div className="hidden md:contents">
              <section className="md:order-1 space-y-2.5" aria-label={t('ช่องทางข่าวสาร', 'News Channels')}>
                <div className="h-[48px] flex items-center justify-between gap-2 px-1 shrink-0">
                  <h2 className="text-[18px] font-bold text-[#1e293b] leading-none">
                    {t('ช่องทางข่าวสาร', 'News Channels')}
                  </h2>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => setActiveNewsSource('school')}
                    className="benchama-capsule h-[62px] pl-[9px] pr-4 flex items-center gap-3 min-w-0 text-left cursor-pointer"
                  >
                    <span className="w-[44px] h-[44px] rounded-full bg-[#e0f2fe] text-[#075985] flex items-center justify-center shrink-0">
                      <Newspaper className="w-5 h-5" strokeWidth={2.2} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-[14px] font-bold text-[#2b3036] leading-tight truncate">
                        {t('ข่าวสารเบญจม', 'School News')}
                      </span>
                      <span className="block text-[11.5px] text-[#6d7e91] leading-tight mt-0.5 truncate">
                        {t('เพจโรงเรียน', 'Official page')}
                      </span>
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setActiveNewsSource('council')}
                    className="benchama-capsule h-[62px] pl-[9px] pr-4 flex items-center gap-3 min-w-0 text-left cursor-pointer"
                  >
                    <span className="w-[44px] h-[44px] rounded-full bg-[#fef3c7] text-[#92400e] flex items-center justify-center shrink-0">
                      <Newspaper className="w-5 h-5" strokeWidth={2.2} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-[14px] font-bold text-[#2b3036] leading-tight truncate">
                        {t('สภานักเรียนฯ', 'Council')}
                      </span>
                      <span className="block text-[11.5px] text-[#6d7e91] leading-tight mt-0.5 truncate">
                        {t('กิจกรรมนักเรียน', 'Student council')}
                      </span>
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setActiveNewsSource('pr')}
                    className="col-span-2 benchama-capsule h-[62px] pl-[9px] pr-5 text-left cursor-pointer flex items-center justify-between gap-3 min-w-0"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="w-[44px] h-[44px] rounded-full bg-[#dcfce7] text-[#166534] flex items-center justify-center shrink-0">
                        <Newspaper className="w-5 h-5" strokeWidth={2.2} />
                      </span>
                      <div className="min-w-0">
                        <p className="text-[14px] font-bold text-[#2b3036] leading-tight truncate">
                          {t('ข่าวสารประชาสัมพันธ์', 'Public Relations')}
                        </p>
                        <p className="text-[11.5px] text-[#6d7e91] leading-tight mt-0.5 truncate">
                          {t('งานประชาสัมพันธ์ โรงเรียนเบญจมราชูทิศ', 'Benchamarachuthit PR Club')}
                        </p>
                      </div>
                    </div>
                    <ChevronRight className="w-5 h-5 text-[#94a3b8] shrink-0" />
                  </button>
                </div>
              </section>

              <section className="md:order-2 space-y-2.5" aria-label={t('การเรียนรู้', 'Learning Hub')}>
                <div className="h-9 flex items-center justify-between gap-2 px-1 shrink-0">
                  <h2 className="text-[18px] font-bold text-[#1e293b] leading-none">
                    {t('การเรียนรู้', 'Learning Hub')}
                  </h2>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => openLearningTab('camp')}
                    className="group benchama-capsule w-full h-[62px] pl-[9px] pr-4 flex items-center gap-3 min-w-0 text-left cursor-pointer"
                  >
                    <span className="w-[44px] h-[44px] rounded-full bg-[#e0f2fe] text-[#075985] flex items-center justify-center shrink-0">
                      <Sparkles className="w-5 h-5" strokeWidth={2.2} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-[14px] font-bold text-[#2b3036] leading-tight truncate">
                        {t('คลังค่าย', 'Camps')}
                      </span>
                      <span className="block text-[11.5px] text-[#6d7e91] leading-tight mt-0.5 truncate tabular-nums">
                        {t(`${knowledgeCounts.camp} รายการ`, `${knowledgeCounts.camp} items`)}
                      </span>
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => openLearningTab('exam')}
                    className="group benchama-capsule w-full h-[62px] pl-[9px] pr-4 flex items-center gap-3 min-w-0 text-left cursor-pointer"
                  >
                    <span className="w-[44px] h-[44px] rounded-full bg-[#f3e8ff] text-[#6d28d9] flex items-center justify-center shrink-0">
                      <Bookmark className="w-5 h-5" strokeWidth={2.2} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-[14px] font-bold text-[#2b3036] leading-tight truncate">
                        {t('คลังข้อสอบ', 'Exams')}
                      </span>
                      <span className="block text-[11.5px] text-[#6d7e91] leading-tight mt-0.5 truncate tabular-nums">
                        {t(`${knowledgeCounts.exam} รายการ`, `${knowledgeCounts.exam} items`)}
                      </span>
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => openLearningTab('community')}
                    className="col-span-2 benchama-capsule h-[62px] pl-[9px] pr-5 text-left cursor-pointer flex items-center justify-between gap-3 min-w-0"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="w-[44px] h-[44px] rounded-full bg-[#dcfce7] text-[#166534] flex items-center justify-center shrink-0">
                        <Users className="w-5 h-5" strokeWidth={2.2} />
                      </span>
                      <div className="min-w-0">
                        <p className="text-[14px] font-bold text-[#2b3036] leading-tight flex items-center gap-1.5 truncate">
                          <span>{t('จากชุมชน', 'From Community')}</span>
                          <span className="text-[11.5px] font-semibold text-[#166534] tabular-nums">
                            · {t(`${knowledgeCounts.community} รายการ`, `${knowledgeCounts.community} items`)}
                          </span>
                        </p>
                        <p className="text-[11.5px] text-[#6d7e91] leading-tight mt-0.5 truncate">
                          {t('แชร์ค่าย · ข้อสอบ · แหล่งเรียนรู้จากเพื่อนๆ', 'Camps, exams & notes shared by students')}
                        </p>
                      </div>
                    </div>
                    <ChevronRight className="w-5 h-5 text-[#94a3b8] shrink-0" />
                  </button>
                </div>
              </section>
            </div>
          </div>
        </div>

      {/* Full Class Detail & Quick Edit Modal */}
      {showClassDetailModal && (
        <ViewportPortal lockScroll>
          <div
            className="fixed inset-0 z-[65] bg-slate-900/40 backdrop-blur-[3px] flex items-center justify-center p-4 sm:p-6 overflow-y-auto"
            role="dialog"
            aria-modal="true"
            aria-labelledby="class-detail-title"
            onClick={() => setShowClassDetailModal(false)}
          >
            <div
              className="benchama-card animate-benchama-modal my-auto w-full max-w-[440px] max-h-[calc(100dvh-2rem)] sm:max-h-[calc(100dvh-3rem)] flex flex-col p-5 sm:p-6"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-start justify-between gap-3 mb-4">
                <div className="min-w-0">
                  <h3
                    id="class-detail-title"
                    className="text-[19px] font-bold text-[#2b3036]"
                  >
                    ตารางเรียน
                    {scheduleDisplay && scheduleDisplay.dayOffset > 0
                      ? ` · ${THAI_DAY_NAMES[scheduleDisplay.dayOfWeek]}`
                      : 'วันนี้'}
                  </h3>
                  {schedules.classSchedule?.classLabel && (
                    <p className="mt-0.5 text-[13px] text-[#5c6d80]">
                      ชั้น {schedules.classSchedule.classLabel}
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setShowClassDetailModal(false)}
                  aria-label="ปิดหน้าต่าง"
                  className="w-9 h-9 rounded-full flex items-center justify-center text-[#5f7690] hover:bg-slate-100 hover:text-[#2b3036] transition-colors shrink-0 cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="overflow-y-auto -mx-1 px-1 flex-1">
                {modalTimelineSlots.length === 0 ? (
                  <p className="py-8 text-center text-[14px] text-[#6d7e91]">
                    ไม่มีคาบเรียนในวันนี้
                  </p>
                ) : (
                  <ul className="divide-y divide-slate-100">
                    {modalTimelineSlots.map((slot) => (
                      <li
                        key={slot.id}
                        className={`py-3 flex items-center justify-between gap-3 ${
                          slot.status === 'past' ? 'opacity-55' : ''
                        }`}
                      >
                        <div className="min-w-0 flex-1">
                          <p className="text-[15px] text-[#222831] truncate">
                            {slot.kind === 'class' && slot.period && (
                              <span className="text-[13px] text-[#6d7e91] tabular-nums mr-1.5">
                                คาบ {slot.period}
                              </span>
                            )}
                            <span
                              className={
                                slot.status === 'ongoing'
                                  ? 'font-bold text-[var(--app-accent)]'
                                  : slot.kind === 'lunch' ||
                                      slot.kind === 'homeroom' ||
                                      slot.kind === 'dismissed'
                                    ? 'font-semibold text-[#4b5b6c]'
                                    : 'font-semibold'
                              }
                            >
                              {slot.subject}
                            </span>
                            {slot.teacher && (
                              <span className="text-[13.5px] text-[#4b5b6c] ml-1.5">
                                {formatTeacherLabel(slot.teacher)}
                              </span>
                            )}
                          </p>
                          <p className="mt-0.5 text-[13px] text-[#5c6d80] tabular-nums">
                            {slot.kind === 'dismissed'
                              ? `ตั้งแต่ ${slot.startTime} น.`
                              : `${slot.startTime} - ${slot.endTime} น.`}
                            {slot.room ? ` · ห้อง ${slot.room}` : ''}
                          </p>
                        </div>

                        {slot.kind === 'class' &&
                          slot.entry &&
                          onSchedulesChange && (
                            <button
                              type="button"
                              onClick={() => setEditingClassEntry(slot.entry!)}
                              aria-label={`แก้ไข ${slot.subject}`}
                              className="w-9 h-9 rounded-full border border-[#dce4ed] bg-white hover:bg-[#f2f7ff] text-[#4b5b6c] hover:text-[var(--app-accent)] flex items-center justify-center shrink-0 transition-colors cursor-pointer"
                            >
                              <Pencil className="w-4 h-4" />
                            </button>
                          )}
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              {onGoToBenchamaId && (
                <div className="mt-4 pt-3.5 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => {
                      setShowClassDetailModal(false);
                      onGoToBenchamaId();
                    }}
                    className="w-full h-[44px] px-4 rounded-full border border-[#d6dfe9] bg-white hover:bg-[#f4f7fb] text-[14px] font-medium text-[#2b3036] transition-colors cursor-pointer"
                  >
                    จัดการตารางเรียนทั้งหมดใน BenchamaID
                  </button>
                </div>
              )}
            </div>
          </div>
        </ViewportPortal>
      )}

      {/* Full Exam Detail Modal */}
      {showExamDetailModal && (
        <ViewportPortal lockScroll>
          <div
            className="fixed inset-0 z-[65] bg-slate-900/40 backdrop-blur-[3px] flex items-center justify-center p-4 sm:p-6 overflow-y-auto"
            role="dialog"
            aria-modal="true"
            aria-labelledby="exam-detail-title"
            onClick={() => setShowExamDetailModal(false)}
          >
            <div
              className="benchama-card animate-benchama-modal my-auto w-full max-w-[440px] max-h-[calc(100dvh-2rem)] sm:max-h-[calc(100dvh-3rem)] flex flex-col p-5 sm:p-6"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-start justify-between gap-3 mb-4">
                <div className="min-w-0">
                  <h3
                    id="exam-detail-title"
                    className="text-[19px] font-bold text-[#2b3036]"
                  >
                    {isExamDay ? 'ตารางสอบวันนี้' : 'ตารางสอบที่กำลังจะมาถึง'}
                    {filteredExamData?.studentClass
                      ? ` · ${filteredExamData.studentClass.label}`
                      : ''}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setShowExamDetailModal(false)}
                  aria-label="ปิดหน้าต่าง"
                  className="w-9 h-9 rounded-full flex items-center justify-center text-[#5f7690] hover:bg-slate-100 hover:text-[#2b3036] transition-colors shrink-0 cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="overflow-y-auto -mx-1 px-1 flex-1">
                {isExamDay ? (
                  <ul className="divide-y divide-slate-100">
                    {todayExams.map(({ entry, status }) => (
                      <li
                        key={entry.id}
                        className={`py-3 flex items-center justify-between gap-3 ${
                          status === 'past' ? 'opacity-55' : ''
                        }`}
                      >
                        <div className="min-w-0">
                          <p
                            className={`text-[15px] truncate ${
                              status === 'ongoing'
                                ? 'font-bold text-[#92400e]'
                                : 'font-semibold text-[#222831]'
                            }`}
                          >
                            {entry.subject}
                          </p>
                          <p className="mt-0.5 text-[13px] text-[#5c6d80] tabular-nums">
                            {entry.startTime} - {entry.endTime} น.
                            {entry.room ? ` · ห้อง ${entry.room}` : ''}
                            {entry.note ? ` · ${entry.note}` : ''}
                          </p>
                        </div>
                        <span className="text-[12px] font-medium text-[#6d7e91] whitespace-nowrap shrink-0">
                          {status === 'ongoing'
                            ? 'กำลังสอบ'
                            : status === 'upcoming'
                              ? 'รอสอบ'
                              : 'สอบแล้ว'}
                        </span>
                      </li>
                    ))}
                  </ul>
                ) : nextExam ? (
                  <div className="py-2">
                    <p className="text-[18px] font-bold text-[#222831]">
                      {nextExam.entry.subject}
                    </p>
                    <p className="mt-1 text-[14px] text-[#4b5b6c] tabular-nums">
                      {nextExam.dateLabel} · {nextExam.entry.startTime} -{' '}
                      {nextExam.entry.endTime} น.
                    </p>
                    {(nextExam.entry.room || nextExam.entry.note) && (
                      <p className="mt-1 text-[13.5px] text-[#5c6d80]">
                        {nextExam.entry.room
                          ? `ห้อง ${nextExam.entry.room}`
                          : ''}
                        {nextExam.entry.room && nextExam.entry.note
                          ? ' · '
                          : ''}
                        {nextExam.entry.note ?? ''}
                      </p>
                    )}
                    <p className="mt-1.5 text-[13px] text-[#92400e] font-medium">
                      {nextExam.daysUntilLabel}
                    </p>
                  </div>
                ) : null}

                {filteredExamData?.hasGroupMetadata &&
                  !filteredExamData.studentClass && (
                    <p className="mt-3 text-[12.5px] text-[#92400e]">
                      กรอกระดับชั้น/ห้องในโปรไฟล์หรือคำอธิบาย BenchamaID
                      เพื่อกรองเฉพาะระดับชั้นของคุณ
                    </p>
                  )}
              </div>

              {onGoToBenchamaId && (
                <div className="mt-4 pt-3.5 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => {
                      setShowExamDetailModal(false);
                      onGoToBenchamaId();
                    }}
                    className="w-full h-[44px] px-4 rounded-full border border-[#d6dfe9] bg-white hover:bg-[#f4f7fb] text-[14px] font-medium text-[#2b3036] transition-colors cursor-pointer"
                  >
                    ดูหรือแก้ไขตารางสอบใน BenchamaID
                  </button>
                </div>
              )}
            </div>
          </div>
        </ViewportPortal>
      )}

      {/* Direct Class Entry Edit Modal launched from Home detail modal */}
      {editingClassEntry && (
        <ClassEntryEditModal
          entry={editingClassEntry}
          onClose={() => setEditingClassEntry(null)}
          onSave={handleSaveEditedClass}
          onDelete={() => handleDeleteEditedClass(editingClassEntry.id)}
        />
      )}

      {showHistoryModal && (
        <ActivityHistoryModal
          account={account}
          isOwner
          initialTab="attendance"
          onClose={() => setShowHistoryModal(false)}
          onDataChanged={(record) => onRecordChange(record)}
        />
      )}

      {isOfficialHolidayAdmin && showHolidayManager && (
        <SchoolHolidayManagerModal
          accountId={account.id}
          defaultDateKey={getTodayDateKey(now)}
          rules={holidays}
          onRulesChange={setHolidays}
          onClose={() => setShowHolidayManager(false)}
        />
      )}

      {showLearningView && (
        <LearningView
          account={account}
          initialTab={learningInitialTab}
          onClose={() => setShowLearningView(false)}
        />
      )}

      {activeNewsSource && (
        <NewsModal
          source={activeNewsSource}
          onClose={() => setActiveNewsSource(null)}
        />
      )}

      {canManageAnnouncements && showAnnouncementModal && (
        <AnnouncementComposerModal
          account={account}
          editing={editingAnnouncement}
          onSaved={() => {
            setAnnouncements(listAnnouncements());
            setShowAnnouncementModal(false);
            setEditingAnnouncement(null);
          }}
          onClose={() => {
            setShowAnnouncementModal(false);
            setEditingAnnouncement(null);
          }}
        />
      )}
      </div>
    </PullToRefresh>
  );
}

function AnnouncementComposerModal({
  account,
  editing,
  onSaved,
  onClose,
}: {
  account: BenchamaAccount;
  editing: AnnouncementItem | null;
  onSaved: () => void;
  onClose: () => void;
}) {
  const { t } = useAppLanguage();
  const [title, setTitle] = useState(editing?.title ?? '');
  const [body, setBody] = useState(editing?.body ?? '');
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    const authorDisplayName = account.profile.displayName || `@${account.handle}`;
    if (editing) {
      const res = updateAnnouncement({
        id: editing.id,
        title,
        body,
        editorHandle: account.handle,
        editorDisplayName: authorDisplayName,
      });
      if (!res.ok) {
        setError(res.error);
        return;
      }
      onSaved();
      return;
    }
    const res = createAnnouncement({
      title,
      body,
      authorAccountId: account.id,
      authorHandle: account.handle,
      authorDisplayName,
    });
    if (!res.ok) {
      setError(res.error);
      return;
    }
    onSaved();
  };

  return (
    <ViewportPortal lockScroll>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="announcement-modal-title"
        onClick={onClose}
        className="animate-benchama-backdrop fixed inset-0 z-[95] bg-slate-900/45 backdrop-blur-[3px] flex items-center justify-center p-4 sm:p-6 overflow-y-auto"
      >
        <form
          id="announcement-composer-form"
          onSubmit={handleSubmit}
          onClick={(e) => e.stopPropagation()}
          className="benchama-card animate-benchama-modal w-full max-w-[440px] max-h-[calc(100dvh-2rem)] sm:max-h-[calc(100dvh-3rem)] overflow-y-auto p-5 sm:p-6 space-y-4 my-auto"
        >
          <div className="space-y-1">
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={onClose}
                className="h-10 px-4 rounded-full text-[14.5px] font-semibold text-[#5f7690] hover:bg-slate-100 transition-colors cursor-pointer shrink-0"
              >
                {t('ยกเลิก', 'Cancel')}
              </button>
              <h3
                id="announcement-modal-title"
                className="text-[17px] sm:text-[18px] font-bold text-[#313538] truncate text-center flex-1"
              >
                {editing
                  ? t('แก้ไขประกาศ', 'Edit announcement')
                  : t('เพิ่มประกาศใหม่', 'New announcement')}
              </h3>
              <button
                type="submit"
                className="benchama-primary-btn h-10 px-5 text-[14px] font-semibold cursor-pointer shrink-0 shadow-[0_6px_18px_var(--app-accent-shadow)]"
              >
                {editing
                  ? t('บันทึก', 'Save')
                  : t('ประกาศ', 'Publish')}
              </button>
            </div>
            <p className="text-[12px] text-[#6d7e91] text-center">
              {t(
                'แสดงไว้บนสุดของหน้าหลักสำหรับทุกคน',
                'Pinned at the top of Home for everyone'
              )}
            </p>
          </div>

          <div className="space-y-3">
            <div>
              <label
                htmlFor="ann-title"
                className="block text-[13.5px] font-semibold text-[#334155] mb-1.5 pl-1"
              >
                {t('หัวข้อประกาศ', 'Title')}
              </label>
              <input
                id="ann-title"
                type="text"
                maxLength={140}
                autoFocus
                value={title}
                onChange={(e) => {
                  setTitle(e.target.value);
                  if (error) setError(null);
                }}
                placeholder={t(
                  'กรอกหัวข้อประกาศ',
                  'Enter announcement title'
                )}
                className="w-full h-[46px] px-4 rounded-full bg-[#f1f5f9] text-[14.5px] text-[#1e293b] placeholder:text-[#8492a2] focus:outline-none focus:ring-2 focus:ring-[var(--app-accent-ring)]"
              />
            </div>

            <div>
              <label
                htmlFor="ann-body"
                className="block text-[13.5px] font-semibold text-[#334155] mb-1.5 pl-1"
              >
                {t('รายละเอียด (ไม่บังคับ)', 'Details (optional)')}
              </label>
              <textarea
                id="ann-body"
                rows={4}
                maxLength={1000}
                value={body}
                onChange={(e) => setBody(e.target.value)}
                placeholder={t(
                  'เขียนรายละเอียดเพิ่มเติม วันที่ หรือลิงก์ที่เกี่ยวข้อง...',
                  'Add details, dates, or helpful links...'
                )}
                className="w-full px-4 py-3 rounded-[20px] bg-[#f1f5f9] text-[14.5px] text-[#1e293b] placeholder:text-[#8492a2] resize-none focus:outline-none focus:ring-2 focus:ring-[var(--app-accent-ring)]"
              />
            </div>
          </div>

          {error && (
            <p className="flex items-center gap-1.5 text-[13px] font-medium text-[#be123c] px-1">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </p>
          )}
        </form>
      </div>
    </ViewportPortal>
  );
}

interface SchoolHolidayManagerModalProps {
  accountId: string;
  defaultDateKey: string;
  rules: SchoolHolidayRule[];
  onRulesChange: (next: SchoolHolidayRule[]) => void;
  onClose: () => void;
}

function SchoolHolidayManagerModal({
  accountId,
  defaultDateKey,
  rules,
  onRulesChange,
  onClose,
}: SchoolHolidayManagerModalProps) {
  const [dateKey, setDateKey] = useState(defaultDateKey);
  const [mode, setMode] = useState<SchoolHolidayMode>('hide');
  const [scope, setScope] = useState<SchoolHolidayScope>('all');
  const [selectedGrades, setSelectedGrades] = useState<string[]>([]);
  const [activeRoomGrade, setActiveRoomGrade] = useState<string>('ม.4');
  const [selectedRooms, setSelectedRooms] = useState<string[]>([]);
  const [title, setTitle] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  const toggleGrade = (grade: string) => {
    setFormError(null);
    setSelectedGrades((prev) =>
      prev.includes(grade) ? prev.filter((g) => g !== grade) : [...prev, grade]
    );
  };

  const toggleRoom = (roomToken: string) => {
    setFormError(null);
    setSelectedRooms((prev) =>
      prev.includes(roomToken)
        ? prev.filter((r) => r !== roomToken)
        : [...prev, roomToken]
    );
  };

  const handleSaveRule = (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const targets =
      scope === 'grade'
        ? selectedGrades
        : scope === 'room'
          ? selectedRooms
          : [];
    const res = saveSchoolHoliday({
      dateKey,
      mode,
      scope,
      targets,
      title,
      createdByAccountId: accountId,
    });
    if (!res.ok) {
      setFormError(res.error);
      return;
    }
    onRulesChange(res.rules);
    setTitle('');
    setSelectedGrades([]);
    setSelectedRooms([]);
  };

  return (
    <ViewportPortal lockScroll>
      <div
        className="fixed inset-0 z-[75] bg-slate-900/45 backdrop-blur-[3px] flex items-center justify-center p-4 sm:p-6 overflow-y-auto"
        role="dialog"
        aria-modal="true"
        aria-labelledby="holiday-manager-title"
        onClick={onClose}
      >
        <div
          className="benchama-card animate-benchama-modal my-auto w-full max-w-[480px] max-h-[calc(100dvh-2rem)] sm:max-h-[calc(100dvh-3rem)] flex flex-col p-5 sm:p-6"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="flex items-start justify-between gap-3 mb-4 shrink-0">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-[12px] font-semibold text-[#1d4ed8]">
                <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                <span>เฉพาะ @benchamarachuthit และ @studentcouncil</span>
              </div>
              <h3
                id="holiday-manager-title"
                className="mt-0.5 text-[19px] font-bold text-[#222831]"
              >
                จัดการวันหยุดและวันที่แสดงคำถามมาเรียน
              </h3>
              <p className="mt-0.5 text-[12.5px] text-[#5c6d80]">
                ค่าเริ่มต้นแสดง จ.-ศ. และซ่อน ส.-อา. สามารถเพิ่มวันหยุดหรือเปิดแสดงเฉพาะชั้น/ห้องได้
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="ปิดหน้าต่าง"
              className="w-9 h-9 rounded-full flex items-center justify-center text-[#5f7690] hover:bg-slate-100 hover:text-[#2b3036] transition-colors shrink-0 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="overflow-y-auto overflow-x-hidden -mx-1 px-1 flex-1 space-y-5">
            <form
              onSubmit={handleSaveRule}
              className="rounded-[22px] bg-[#f4f7fb] p-4 space-y-3.5"
            >
              <div>
                <label
                  htmlFor="holiday-date-input"
                  className="block text-[13px] font-semibold text-[#313538] mb-1.5"
                >
                  วันที่
                </label>
                <input
                  id="holiday-date-input"
                  type="date"
                  value={dateKey}
                  onChange={(e) => {
                    setDateKey(e.target.value);
                    if (formError) setFormError(null);
                  }}
                  className="w-full h-[42px] rounded-full bg-white border border-[#dce4ed] px-4 text-[14.5px] text-[#222831] focus:outline-none focus:ring-2 focus:ring-[var(--app-accent-ring)]"
                />
              </div>

              <div>
                <p className="text-[13px] font-semibold text-[#313538] mb-1.5">
                  การแสดงแถบ &ldquo;วันนี้มาเรียนไหม?&rdquo;
                </p>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setMode('hide')}
                    className={`h-[40px] px-3 rounded-full text-[13px] font-semibold transition-all cursor-pointer ${
                      mode === 'hide'
                        ? 'bg-[#ffe4e6] text-[#9f1239] ring-2 ring-[#fb7185]'
                        : 'bg-white text-[#4b5b6c] hover:bg-slate-50'
                    }`}
                  >
                    ซ่อน (วันหยุด / กิจกรรม)
                  </button>
                  <button
                    type="button"
                    onClick={() => setMode('show')}
                    className={`h-[40px] px-3 rounded-full text-[13px] font-semibold transition-all cursor-pointer ${
                      mode === 'show'
                        ? 'bg-[#dcfce7] text-[#166534] ring-2 ring-[#4ade80]'
                        : 'bg-white text-[#4b5b6c] hover:bg-slate-50'
                    }`}
                  >
                    บังคับแสดง (เรียนชดเชย)
                  </button>
                </div>
              </div>

              <div>
                <p className="text-[13px] font-semibold text-[#313538] mb-1.5">
                  กลุ่มเป้าหมาย
                </p>
                <div className="grid grid-cols-3 gap-1.5">
                  {(
                    [
                      ['all', 'ทั้งโรงเรียน'],
                      ['grade', 'ระบุระดับชั้น'],
                      ['room', 'ระบุห้องเรียน'],
                    ] as const
                  ).map(([value, label]) => (
                    <button
                      key={value}
                      type="button"
                      onClick={() => {
                        setScope(value);
                        if (formError) setFormError(null);
                      }}
                      className={`h-[38px] px-2.5 rounded-full text-[13px] font-semibold transition-all cursor-pointer ${
                        scope === value
                          ? 'bg-[var(--app-accent)] text-white shadow-sm'
                          : 'bg-white text-[#4b5b6c] hover:bg-slate-50'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              {scope === 'grade' && (
                <div>
                  <p className="text-[12.5px] font-medium text-[#5c6d80] mb-1.5">
                    เลือกระดับชั้น (เลือกได้หลายชั้น)
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {GRADE_OPTIONS.map((g) => {
                      const active = selectedGrades.includes(g);
                      return (
                        <button
                          key={g}
                          type="button"
                          onClick={() => toggleGrade(g)}
                          className={`h-[34px] px-3.5 rounded-full text-[13px] font-semibold transition-all cursor-pointer ${
                            active
                              ? 'bg-[#1d4ed8] text-white'
                              : 'bg-white text-[#313538] border border-[#dce4ed] hover:bg-[#eef5ff]'
                          }`}
                        >
                          {g}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {scope === 'room' && (
                <div className="space-y-2.5">
                  <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                    {GRADE_OPTIONS.map((g) => (
                      <button
                        key={g}
                        type="button"
                        onClick={() => setActiveRoomGrade(g)}
                        className={`h-[32px] px-3 rounded-full text-[12.5px] font-semibold shrink-0 transition-colors cursor-pointer ${
                          activeRoomGrade === g
                            ? 'bg-[#222831] text-white'
                            : 'bg-white text-[#4b5b6c] border border-[#dce4ed]'
                        }`}
                      >
                        {g}
                      </button>
                    ))}
                  </div>
                  <div className="grid grid-cols-4 gap-1.5">
                    {ROOM_OPTIONS.map((roomNum) => {
                      const token = `${activeRoomGrade}/${roomNum}`;
                      const shortLabel = `${activeRoomGrade.replace('ม.', '')}/${roomNum}`;
                      const active = selectedRooms.includes(token);
                      return (
                        <button
                          key={token}
                          type="button"
                          onClick={() => toggleRoom(token)}
                          className={`h-[34px] rounded-full text-[12.5px] font-semibold tabular-nums transition-all cursor-pointer ${
                            active
                              ? 'bg-[#1d4ed8] text-white'
                              : 'bg-white text-[#313538] border border-[#dce4ed] hover:bg-[#eef5ff]'
                          }`}
                        >
                          {shortLabel}
                        </button>
                      );
                    })}
                  </div>
                  {selectedRooms.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {selectedRooms.map((token) => (
                        <button
                          key={token}
                          type="button"
                          onClick={() => toggleRoom(token)}
                          className="h-[28px] px-2.5 rounded-full bg-[#dbeafe] text-[#1e40af] text-[12px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <span>{token}</span>
                          <X className="w-3 h-3" />
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}

              <div>
                <label
                  htmlFor="holiday-title-input"
                  className="block text-[13px] font-semibold text-[#313538] mb-1.5"
                >
                  หมายเหตุ (ไม่บังคับ)
                </label>
                <input
                  id="holiday-title-input"
                  type="text"
                  maxLength={120}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="ระบุชื่อวันหยุดหรือหมายเหตุ"
                  className="w-full h-[40px] rounded-full bg-white border border-[#dce4ed] px-4 text-[14px] text-[#222831] placeholder:text-[#8492a2] focus:outline-none focus:ring-2 focus:ring-[var(--app-accent-ring)]"
                />
              </div>

              {formError && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-2xl bg-[#fff1f2] px-3.5 py-2.5 text-[13px] text-[#b42318]"
                >
                  <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
                  <span>{formError}</span>
                </div>
              )}

              <button
                type="submit"
                className="benchama-primary-btn w-full h-[42px] px-5 text-[14px] font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-4 h-4 shrink-0" />
                <span>บันทึกกำหนดการ</span>
              </button>
            </form>

            <div>
              <h4 className="text-[14px] font-bold text-[#222831] mb-2.5">
                รายการที่กำหนดไว้ ({rules.length})
              </h4>
              {rules.length === 0 ? (
                <p className="py-5 text-center text-[13.5px] text-[#6d7e91]">
                  ยังไม่มีกำหนดการพิเศษ (ใช้ค่าเริ่มต้น จ.-ศ.)
                </p>
              ) : (
                <ul className="space-y-2.5">
                  {rules.map((r) => (
                    <li
                      key={r.id}
                      className="rounded-[20px] border border-[#e6edf5] bg-white px-4 py-3 flex items-start justify-between gap-3"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-[14px] font-bold text-[#222831]">
                            {formatThaiDateFromKey(r.dateKey, 'full') || r.dateKey}
                          </span>
                          <span
                            className={`px-2.5 py-0.5 rounded-full text-[11.5px] font-semibold ${
                              r.mode === 'hide'
                                ? 'bg-[#ffe4e6] text-[#9f1239]'
                                : 'bg-[#dcfce7] text-[#166534]'
                            }`}
                          >
                            {r.mode === 'hide' ? 'ซ่อนคำถาม' : 'แสดงคำถาม'}
                          </span>
                        </div>
                        <p className="mt-1 text-[12.5px] font-medium text-[#4b5b6c]">
                          {r.scope === 'all'
                            ? 'ทั้งโรงเรียน'
                            : r.scope === 'grade'
                              ? `ระดับชั้น: ${r.targets.join(', ')}`
                              : `ห้องเรียน: ${r.targets.join(', ')}`}
                        </p>
                        {r.title && (
                          <p className="mt-0.5 text-[12.5px] text-[#6d7e91] break-words">
                            {r.title}
                          </p>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => onRulesChange(deleteSchoolHoliday(r.id))}
                        aria-label="ลบกำหนดการนี้"
                        className="w-8 h-8 rounded-full text-[#9f1239] hover:bg-[#ffe4e6] flex items-center justify-center shrink-0 transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </div>
      </div>
    </ViewportPortal>
  );
}

