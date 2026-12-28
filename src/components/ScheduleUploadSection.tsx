import { useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  AlertCircle,
  BookOpen,
  CalendarClock,
  ChevronDown,
  ChevronUp,
  FileText,
  LayoutGrid,
  List,
  Loader2,
  Pencil,
  Plus,
  Trash2,
  Upload,
  X,
} from './AppIcons';
import type { BenchamaProfile } from '../lib/benchamaAuth';
import {
  THAI_DAY_NAMES,
  THAI_DAY_SHORT,
  filterExamsForStudent,
  scanScheduleFile,
  type AccountSchedules,
  type ClassScheduleEntry,
  type ExamScheduleEntry,
} from '../lib/benchamaSchedule';
import { formatThaiDateFromKey } from '../lib/benchamaData';
import { ViewportPortal } from './ViewportPortal';

interface ScheduleUploadSectionProps {
  profile: BenchamaProfile;
  schedules: AccountSchedules;
  onSchedulesChange: (next: AccountSchedules) => void;
  scanningStatus?: { class: boolean; exam: boolean };
  scanErrors?: { class: string | null; exam: string | null };
  onUploadSchedule?: (kind: 'class' | 'exam', file: File) => Promise<boolean>;
  onClearScanError?: (kind: 'class' | 'exam') => void;
  compactMobile?: boolean;
  className?: string;
}

export function ScheduleUploadSection({
  profile,
  schedules,
  onSchedulesChange,
  scanningStatus,
  scanErrors,
  onUploadSchedule,
  onClearScanError,
  compactMobile = false,
  className = 'mt-3.5',
}: ScheduleUploadSectionProps) {
  const classInputRef = useRef<HTMLInputElement | null>(null);
  const examInputRef = useRef<HTMLInputElement | null>(null);

  const [localScanningKind, setLocalScanningKind] = useState<'class' | 'exam' | null>(
    null
  );
  const [localErrorKind, setLocalErrorKind] = useState<{
    kind: 'class' | 'exam';
    message: string;
  } | null>(null);

  const isScanningClass = scanningStatus?.class ?? localScanningKind === 'class';
  const isScanningExam = scanningStatus?.exam ?? localScanningKind === 'exam';
  const classError =
    scanErrors?.class ??
    (localErrorKind?.kind === 'class' ? localErrorKind.message : null);
  const examError =
    scanErrors?.exam ??
    (localErrorKind?.kind === 'exam' ? localErrorKind.message : null);
  const [expandClass, setExpandClass] = useState(false);
  const [classViewMode, setClassViewMode] = useState<'table' | 'list'>('table');
  const [expandExam, setExpandExam] = useState(false);
  const [showAllExamGrades, setShowAllExamGrades] = useState(false);
  const [editingClassEntry, setEditingClassEntry] = useState<
    ClassScheduleEntry | 'new' | null
  >(null);
  const [newEntrySlot, setNewEntrySlot] = useState<{
    dayOfWeek: number;
    period?: number;
    startTime: string;
    endTime: string;
  } | null>(null);
  const [confirmDeleteClass, setConfirmDeleteClass] = useState(false);
  const [mobileModalKind, setMobileModalKind] = useState<'class' | 'exam' | null>(null);
  const [compactBetaNotice, setCompactBetaNotice] = useState<'class' | 'exam' | null>(null);
  const [cardBetaNotice, setCardBetaNotice] = useState<'class' | 'exam' | null>(null);

  const examFilter = useMemo(
    () =>
      schedules.examSchedule
        ? filterExamsForStudent(schedules.examSchedule.entries, profile)
        : null,
    [schedules.examSchedule, profile]
  );

  const updateClassEntries = (nextEntries: ClassScheduleEntry[]) => {
    const base = schedules.classSchedule ?? {
      fileName: 'ตารางเรียนที่เพิ่มเอง',
      mimeType: 'manual',
      previewDataUrl: null,
      uploadedAt: new Date().toISOString(),
      subjects: [],
      entries: [],
    };
    const sorted = [...nextEntries].sort((a, b) =>
      a.dayOfWeek !== b.dayOfWeek
        ? a.dayOfWeek - b.dayOfWeek
        : a.startTime.localeCompare(b.startTime)
    );
    const uniqueSubjects = Array.from(
      new Set(sorted.map((e) => e.subject.trim()).filter(Boolean))
    );
    onSchedulesChange({
      ...schedules,
      classSchedule: {
        ...base,
        subjects: uniqueSubjects,
        entries: sorted,
      },
    });
  };

  const handleSaveClassEntry = (saved: ClassScheduleEntry) => {
    const currentEntries = schedules.classSchedule?.entries ?? [];
    if (editingClassEntry === 'new') {
      updateClassEntries([...currentEntries, saved]);
      setExpandClass(true);
    } else {
      updateClassEntries(
        currentEntries.map((item) => (item.id === saved.id ? saved : item))
      );
    }
    setEditingClassEntry(null);
    setNewEntrySlot(null);
  };

  const handleDeleteClassEntry = (entryId: string) => {
    if (!schedules.classSchedule) return;
    updateClassEntries(
      schedules.classSchedule.entries.filter((item) => item.id !== entryId)
    );
    setEditingClassEntry(null);
    setNewEntrySlot(null);
  };

  const openFilePicker = (kind: 'class' | 'exam') => {
    const input = kind === 'class' ? classInputRef.current : examInputRef.current;
    if (!input) return;
    // Reset before opening picker (safer than clearing synchronously inside onChange on iOS WebKit PWAs)
    input.value = '';
    input.click();
  };

  const handleUpload = async (
    kind: 'class' | 'exam',
    e: ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (onUploadSchedule) {
      const ok = await onUploadSchedule(kind, file);
      if (ok) {
        if (kind === 'class') setExpandClass(true);
        else setExpandExam(true);
      }
      return;
    }

    setLocalErrorKind(null);
    setLocalScanningKind(kind);

    try {
      if (kind === 'class') {
        const scanned = await scanScheduleFile('class', file);
        onSchedulesChange({
          ...schedules,
          classSchedule: scanned,
        });
        setExpandClass(scanned.entries.length > 0);
      } else {
        const scanned = await scanScheduleFile('exam', file);
        onSchedulesChange({
          ...schedules,
          examSchedule: scanned,
        });
        setExpandExam(scanned.entries.length > 0);
      }
    } catch (err) {
      setLocalErrorKind({
        kind,
        message:
          err instanceof Error
            ? err.message
            : 'ไม่สามารถสแกนไฟล์ได้ กรุณาลองใหม่อีกครั้ง',
      });
    } finally {
      setLocalScanningKind(null);
    }
  };

  const handleDelete = (kind: 'class' | 'exam') => {
    onClearScanError?.(kind);
    setLocalErrorKind((prev) => (prev?.kind === kind ? null : prev));
    if (kind === 'class') {
      setExpandClass(false);
      onSchedulesChange({ ...schedules, classSchedule: null });
    } else {
      setExpandExam(false);
      onSchedulesChange({ ...schedules, examSchedule: null });
    }
  };

  const classSch = schedules.classSchedule;
  const examSch = schedules.examSchedule;

  const classStatusLabel = isScanningClass
    ? 'กำลังสแกน...'
    : classSch
      ? `${classSch.entries.length} คาบ`
      : 'อัปโหลด';

  const examCountForLabel =
    examFilter?.isFiltered && examFilter.studentClass
      ? examFilter.entries.length
      : examSch?.entries.length ?? 0;

  const examStatusLabel = isScanningExam
    ? 'กำลังสแกน...'
    : examSch
      ? `${examCountForLabel} รอบสอบ`
      : 'อัปโหลด';

  const renderClassContent = (onCloseModal?: () => void) => {
    const isWideTableModal = Boolean(
      onCloseModal && classSch && !isScanningClass && expandClass && classViewMode === 'table'
    );
    return (
    <div
      className={
        onCloseModal
          ? `benchama-card animate-benchama-modal my-auto w-full ${
              isWideTableModal
                ? 'max-w-[960px] h-[min(640px,calc(100dvh-2rem))] sm:h-[min(640px,calc(100dvh-3rem))]'
                : 'max-w-[440px] h-[540px] max-h-[calc(100dvh-2rem)] sm:max-h-[calc(100dvh-3rem)]'
            } flex flex-col p-5 sm:p-6 transition-[max-width,height] duration-200`
          : 'benchama-card p-5 sm:p-6'
      }
      onClick={onCloseModal ? (e) => e.stopPropagation() : undefined}
    >
      <div className="flex items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="w-9 h-9 rounded-full bg-[#e0f2fe] text-[#075985] flex items-center justify-center shrink-0">
            <BookOpen className="w-[18px] h-[18px]" strokeWidth={2.2} />
          </span>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 min-w-0">
              <h2 className="text-[16px] font-bold text-[#2b3036] leading-tight truncate">
                ตารางเรียน
              </h2>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setCardBetaNotice((prev) => (prev === 'class' ? null : 'class'));
                }}
                aria-expanded={cardBetaNotice === 'class'}
                aria-label="ข้อมูลเวอร์ชันทดสอบ ตารางเรียน"
                className="px-1.5 py-[2px] rounded-[6px] bg-[#dcfce7] hover:bg-[#bbf7d0] border border-[#86efac] text-[#15803d] text-[9.5px] font-bold tracking-[0.04em] leading-none shrink-0 cursor-pointer active:scale-95 transition"
              >
                BETA
              </button>
            </div>
            {classSch ? (
              <p className="text-[12.5px] text-[#5f7690] truncate tabular-nums">
                {classSch.classLabel ? `ชั้น ม.${classSch.classLabel.replace(/^ม\.?/, '')} · ` : ''}
                พบ {classSch.subjects.length} วิชา · {classSch.entries.length} คาบ
              </p>
            ) : (
              <p className="text-[12.5px] text-[#7c8c9e] truncate">
                อัปโหลดภาพหรือ PDF เพื่อสแกนรายวิชา
              </p>
            )}
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {classSch && !isScanningClass && (
            <button
              type="button"
              onClick={() => setConfirmDeleteClass(true)}
              aria-label="ลบตารางเรียน"
              className="h-9 px-3 rounded-full text-[13px] font-medium text-[#b42318] hover:bg-[#fff1f2] inline-flex items-center gap-1 transition-colors shrink-0 cursor-pointer"
            >
              <Trash2 className="w-4 h-4" />
              <span>ลบออก</span>
            </button>
          )}
          {onCloseModal && (
            <button
              type="button"
              onClick={onCloseModal}
              aria-label="ปิดหน้าต่าง"
              className="w-9 h-9 rounded-full hover:bg-slate-100 flex items-center justify-center text-[#5f7690] transition-colors shrink-0 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          )}
        </div>
      </div>

      {cardBetaNotice === 'class' && (
        <div
          role="status"
          className="mt-3 rounded-[16px] bg-[#dcfce7] border border-[#86efac] px-3.5 py-2.5 flex items-center justify-between gap-2 text-[12.5px] font-semibold text-[#166534] shrink-0"
        >
          <span>ยังเป็นเวอร์ชันทดสอบอยู่</span>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setCardBetaNotice(null);
            }}
            aria-label="ปิดข้อความเวอร์ชันทดสอบ"
            className="w-6 h-6 rounded-full hover:bg-[#bbf7d0] flex items-center justify-center text-[#166534] shrink-0 cursor-pointer transition-colors"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      <div className={onCloseModal ? 'flex-1 overflow-y-auto pr-0.5 flex flex-col mt-4' : 'mt-4'}>
        {classError && (
          <div
            role="alert"
            className="mb-3.5 flex items-start gap-2 rounded-2xl bg-[#fff1f2] px-3.5 py-2.5 text-[13px] text-[#b42318]"
          >
            <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
            <span>{classError}</span>
          </div>
        )}

        {isScanningClass ? (
          <div className="flex-1 min-h-[120px] rounded-2xl bg-[var(--app-accent-tint)] flex items-center justify-center gap-2.5 text-[14px] font-medium text-[var(--app-accent)]">
            <Loader2 className="w-4 h-4 animate-spin" />
            <span>กำลังสแกนรายวิชาจากตารางเรียน...</span>
          </div>
        ) : !classSch ? (
          <div className={onCloseModal ? 'flex-1 flex flex-col gap-2.5' : 'flex flex-col gap-2.5'}>
            <button
              type="button"
              onClick={() => openFilePicker('class')}
              className={`${
                onCloseModal ? 'flex-1 min-h-[140px] flex-col' : 'h-[52px]'
              } w-full rounded-2xl border border-dashed border-[var(--app-accent-soft)] bg-[var(--app-accent-tint)] hover:brightness-95 text-[var(--app-accent)] text-[14.5px] font-medium flex items-center justify-center gap-2 transition-all cursor-pointer`}
            >
              <Upload className={onCloseModal ? 'w-6 h-6' : 'w-4 h-4'} strokeWidth={2.2} />
              <span>อัปโหลดตารางเรียน</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setNewEntrySlot(null);
                setEditingClassEntry('new');
              }}
              className="h-[42px] w-full rounded-full border border-[#d6dfe8] bg-white hover:bg-[#f4f7fb] text-[13.5px] font-medium text-[#313538] inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
            >
              <Plus className="w-4 h-4" strokeWidth={2.2} />
              <span>หรือเพิ่มคาบเรียนด้วยตนเอง</span>
            </button>
          </div>
        ) : (
          <div className="space-y-3">
            <div className="flex items-center gap-3 rounded-[24px] bg-[#f4f7fb] p-3">
              {classSch.previewDataUrl ? (
                <img
                  src={classSch.previewDataUrl}
                  alt="ตัวอย่างตารางเรียน"
                  className="w-12 h-12 rounded-[12px] object-cover shrink-0 border border-white"
                />
              ) : (
                <span className="w-12 h-12 rounded-[12px] bg-white text-[var(--app-accent)] flex items-center justify-center shrink-0">
                  <FileText className="w-5 h-5" />
                </span>
              )}
              <div className="min-w-0 flex-1">
                <p className="text-[13.5px] font-semibold text-[#2b3036] truncate">
                  {classSch.fileName}
                </p>
                <button
                  type="button"
                  onClick={() => openFilePicker('class')}
                  className="text-[12.5px] font-medium text-[var(--app-accent)] hover:underline cursor-pointer"
                >
                  เปลี่ยนไฟล์ใหม่
                </button>
              </div>
            </div>

            {classSch.subjects.length > 0 && (
              <p className="text-[13px] leading-relaxed text-[#4b5b6c]">
                <span className="font-semibold text-[#313538]">รายวิชา: </span>
                {classSch.subjects.join(' · ')}
              </p>
            )}

            <div className="flex items-center gap-2 flex-wrap">
              <button
                type="button"
                onClick={() => setExpandClass((prev) => !prev)}
                className="inline-flex items-center gap-1 text-[13px] font-medium text-[var(--app-accent)] hover:underline cursor-pointer"
              >
                <span>
                  {expandClass
                    ? 'ซ่อนตารางเรียน'
                    : `ดู/แก้ไขตารางเรียน (${classSch.entries.length} คาบ)`}
                </span>
                {expandClass ? (
                  <ChevronUp className="w-4 h-4" />
                ) : (
                  <ChevronDown className="w-4 h-4" />
                )}
              </button>

              <div className="ml-auto flex items-center gap-2">
                <div
                  className="inline-flex items-center rounded-full bg-[#eef2f7] p-0.5"
                  role="tablist"
                  aria-label="รูปแบบการแสดงตารางเรียน"
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={classViewMode === 'table'}
                    onClick={() => {
                      setClassViewMode('table');
                      setExpandClass(true);
                    }}
                    className={`h-7 px-2.5 rounded-full text-[12px] font-medium inline-flex items-center gap-1 transition-all cursor-pointer ${
                      classViewMode === 'table'
                        ? 'bg-white text-[#2b3036] shadow-[0_1px_4px_rgba(15,23,42,0.08)]'
                        : 'text-[#5f7690] hover:text-[#2b3036]'
                    }`}
                  >
                    <LayoutGrid className="w-3.5 h-3.5" />
                    <span>ตาราง</span>
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={classViewMode === 'list'}
                    onClick={() => {
                      setClassViewMode('list');
                      setExpandClass(true);
                    }}
                    className={`h-7 px-2.5 rounded-full text-[12px] font-medium inline-flex items-center gap-1 transition-all cursor-pointer ${
                      classViewMode === 'list'
                        ? 'bg-white text-[#2b3036] shadow-[0_1px_4px_rgba(15,23,42,0.08)]'
                        : 'text-[#5f7690] hover:text-[#2b3036]'
                    }`}
                  >
                    <List className="w-3.5 h-3.5" />
                    <span>รายการ</span>
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setExpandClass(true);
                    setNewEntrySlot(null);
                    setEditingClassEntry('new');
                  }}
                  className="h-8 px-3 rounded-full border border-[#d6dfe8] bg-white hover:bg-[#f4f7fb] text-[12.5px] font-medium text-[#313538] inline-flex items-center gap-1 transition-colors cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" strokeWidth={2.5} />
                  <span>เพิ่มคาบ</span>
                </button>
              </div>
            </div>

            {expandClass &&
              (classViewMode === 'table' ? (
                <ClassScheduleTable
                  entries={classSch.entries}
                  onEdit={(entry) => {
                    setNewEntrySlot(null);
                    setEditingClassEntry(entry);
                  }}
                  onAddSlot={(slot) => {
                    setNewEntrySlot(slot);
                    setEditingClassEntry('new');
                  }}
                />
              ) : (
                <ClassEntriesList
                  entries={classSch.entries}
                  onEdit={(entry) => {
                    setNewEntrySlot(null);
                    setEditingClassEntry(entry);
                  }}
                  onDelete={(entryId) => handleDeleteClassEntry(entryId)}
                />
              ))}
          </div>
        )}
      </div>

      {onCloseModal && (
        <div className="mt-4 pt-3 border-t border-slate-100 flex justify-end shrink-0">
          <button
            type="button"
            onClick={onCloseModal}
            className="benchama-primary-btn h-[40px] px-6 text-[14px] font-medium cursor-pointer"
          >
            ปิด
          </button>
        </div>
      )}
    </div>
    );
  };

  const renderExamContent = (onCloseModal?: () => void) => (
    <div
      className={
        onCloseModal
          ? 'benchama-card animate-benchama-modal my-auto w-full max-w-[440px] h-[540px] max-h-[calc(100dvh-2rem)] sm:max-h-[calc(100dvh-3rem)] flex flex-col p-5 sm:p-6'
          : 'benchama-card p-5 sm:p-6'
      }
      onClick={onCloseModal ? (e) => e.stopPropagation() : undefined}
    >
      <div className="flex items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="w-9 h-9 rounded-full bg-[#fef3c7] text-[#92400e] flex items-center justify-center shrink-0">
            <CalendarClock className="w-[18px] h-[18px]" strokeWidth={2.2} />
          </span>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 min-w-0">
              <h2 className="text-[16px] font-bold text-[#2b3036] leading-tight truncate">
                ตารางสอบ
              </h2>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setCardBetaNotice((prev) => (prev === 'exam' ? null : 'exam'));
                }}
                aria-expanded={cardBetaNotice === 'exam'}
                aria-label="ข้อมูลเวอร์ชันทดสอบ ตารางสอบ"
                className="px-1.5 py-[2px] rounded-[6px] bg-[#dcfce7] hover:bg-[#bbf7d0] border border-[#86efac] text-[#15803d] text-[9.5px] font-bold tracking-[0.04em] leading-none shrink-0 cursor-pointer active:scale-95 transition"
              >
                BETA
              </button>
            </div>
            {examSch ? (
              <p className="text-[12.5px] text-[#5f7690] truncate tabular-nums">
                {examFilter?.isFiltered && examFilter.studentClass
                  ? `เฉพาะ ${examFilter.studentClass.label} · ${examFilter.entries.length} รอบสอบ`
                  : `พบ ${examSch.subjects.length} วิชา · ${examSch.entries.length} รอบสอบ`}
              </p>
            ) : (
              <p className="text-[12.5px] text-[#7c8c9e] truncate">
                อัปโหลดภาพหรือ PDF เพื่อสแกนวันและเวลาสอบ
              </p>
            )}
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {examSch && !isScanningExam && (
            <button
              type="button"
              onClick={() => handleDelete('exam')}
              aria-label="ลบตารางสอบ"
              className="h-9 px-3 rounded-full text-[13px] font-medium text-[#b42318] hover:bg-[#fff1f2] inline-flex items-center gap-1 transition-colors shrink-0 cursor-pointer"
            >
              <Trash2 className="w-4 h-4" />
              <span>ลบออก</span>
            </button>
          )}
          {onCloseModal && (
            <button
              type="button"
              onClick={onCloseModal}
              aria-label="ปิดหน้าต่าง"
              className="w-9 h-9 rounded-full hover:bg-slate-100 flex items-center justify-center text-[#5f7690] transition-colors shrink-0 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          )}
        </div>
      </div>

      {cardBetaNotice === 'exam' && (
        <div
          role="status"
          className="mt-3 rounded-[16px] bg-[#dcfce7] border border-[#86efac] px-3.5 py-2.5 flex items-center justify-between gap-2 text-[12.5px] font-semibold text-[#166534] shrink-0"
        >
          <span>ยังเป็นเวอร์ชันทดสอบอยู่</span>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setCardBetaNotice(null);
            }}
            aria-label="ปิดข้อความเวอร์ชันทดสอบ"
            className="w-6 h-6 rounded-full hover:bg-[#bbf7d0] flex items-center justify-center text-[#166534] shrink-0 cursor-pointer transition-colors"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      <div className={onCloseModal ? 'flex-1 overflow-y-auto pr-0.5 flex flex-col mt-4' : 'mt-4'}>
        {examError && (
          <div
            role="alert"
            className="mb-3.5 flex items-start gap-2 rounded-2xl bg-[#fff1f2] px-3.5 py-2.5 text-[13px] text-[#b42318]"
          >
            <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
            <span>{examError}</span>
          </div>
        )}

        {isScanningExam ? (
          <div className="flex-1 min-h-[120px] rounded-2xl bg-[#fffbeb] flex items-center justify-center gap-2.5 text-[14px] font-medium text-[#92400e]">
            <Loader2 className="w-4 h-4 animate-spin" />
            <span>กำลังสแกนรายวิชาจากตารางสอบ...</span>
          </div>
        ) : !examSch ? (
          <button
            type="button"
            onClick={() => openFilePicker('exam')}
            className={`${
              onCloseModal ? 'flex-1 min-h-[140px] flex-col' : 'h-[52px]'
            } w-full rounded-2xl border border-dashed border-[#f5d07a] bg-[#fffbeb] hover:bg-[#fef3c7] text-[#92400e] text-[14.5px] font-medium flex items-center justify-center gap-2 transition-colors cursor-pointer`}
          >
            <Upload className={onCloseModal ? 'w-6 h-6' : 'w-4 h-4'} strokeWidth={2.2} />
            <span>อัปโหลดตารางสอบ</span>
          </button>
        ) : (
          <div className="space-y-3">
            <div className="flex items-center gap-3 rounded-[24px] bg-[#f4f7fb] p-3">
              {examSch.previewDataUrl ? (
                <img
                  src={examSch.previewDataUrl}
                  alt="ตัวอย่างตารางสอบ"
                  className="w-12 h-12 rounded-[12px] object-cover shrink-0 border border-white"
                />
              ) : (
                <span className="w-12 h-12 rounded-[12px] bg-white text-[#92400e] flex items-center justify-center shrink-0">
                  <FileText className="w-5 h-5" />
                </span>
              )}
              <div className="min-w-0 flex-1">
                <p className="text-[13.5px] font-semibold text-[#2b3036] truncate">
                  {examSch.fileName}
                </p>
                <button
                  type="button"
                  onClick={() => openFilePicker('exam')}
                  className="text-[12.5px] font-medium text-[var(--app-accent)] hover:underline cursor-pointer"
                >
                  เปลี่ยนไฟล์ใหม่
                </button>
              </div>
            </div>

            {examFilter?.hasGroupMetadata && !examFilter.studentClass && (
              <p className="text-[12.5px] text-[#92400e] bg-[#fffbeb] rounded-xl px-3 py-2">
                กรอกระดับชั้น/ห้องในคำอธิบายหรือโปรไฟล์ BenchamaID เพื่อให้ระบบแสดงเฉพาะตารางสอบของชั้นคุณ
              </p>
            )}

            {examSch.entries.length > 0 && (() => {
              const displayedEntries =
                showAllExamGrades || !examFilter?.isFiltered
                  ? examSch.entries
                  : examFilter.entries;
              const displayedSubjects = Array.from(
                new Set(displayedEntries.map((e) => e.subject))
              );
              return (
                <div className="space-y-2.5">
                  {displayedSubjects.length > 0 && (
                    <p className="text-[13px] leading-relaxed text-[#4b5b6c]">
                      <span className="font-semibold text-[#313538]">
                        วิชาที่สอบ:{' '}
                      </span>
                      {displayedSubjects.join(' · ')}
                    </p>
                  )}

                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <button
                      type="button"
                      onClick={() => setExpandExam((prev) => !prev)}
                      className="inline-flex items-center gap-1 text-[13px] font-medium text-[#92400e] hover:underline cursor-pointer"
                    >
                      <span>
                        {expandExam ? 'ซ่อนตารางสอบ' : 'ดูตารางสอบทั้งหมด'}
                      </span>
                      {expandExam ? (
                        <ChevronUp className="w-4 h-4" />
                      ) : (
                        <ChevronDown className="w-4 h-4" />
                      )}
                    </button>

                    {examFilter?.isFiltered && examFilter.studentClass && (
                      <button
                        type="button"
                        onClick={() => setShowAllExamGrades((v) => !v)}
                        className="text-[12px] font-medium text-[#5f7690] hover:text-[#2b3036] hover:underline cursor-pointer"
                      >
                        {showAllExamGrades
                          ? `เฉพาะ ${examFilter.studentClass.label}`
                          : 'ดูทุกระดับชั้น'}
                      </button>
                    )}
                  </div>

                  {expandExam && (
                    <ExamEntriesList
                      entries={displayedEntries}
                      showClassGroup={showAllExamGrades || !examFilter?.isFiltered}
                    />
                  )}
                </div>
              );
            })()}
          </div>
        )}
      </div>

      {onCloseModal && (
        <div className="mt-4 pt-3 border-t border-slate-100 flex justify-end shrink-0">
          <button
            type="button"
            onClick={onCloseModal}
            className="benchama-primary-btn h-[40px] px-6 text-[14px] font-medium cursor-pointer"
          >
            ปิด
          </button>
        </div>
      )}
    </div>
  );

  return (
    <section className={className} aria-label="ตารางเรียนและตารางสอบ">
      {/* Shared file inputs (sr-only instead of display:none for reliable iOS/Android standalone PWA pickers) */}
      <input
        ref={classInputRef}
        type="file"
        accept="image/*,application/pdf,.pdf,.heic,.heif,.jpg,.jpeg,.png,.webp"
        onChange={(e) => void handleUpload('class', e)}
        className="sr-only"
        tabIndex={-1}
      />
      <input
        ref={examInputRef}
        type="file"
        accept="image/*,application/pdf,.pdf,.heic,.heif,.jpg,.jpeg,.png,.webp"
        onChange={(e) => void handleUpload('exam', e)}
        className="sr-only"
        tabIndex={-1}
      />

      {/* Two compact capsules side by side (mobile, iPad & desktop when compactMobile is enabled) */}
      {compactMobile ? (
        <div className="space-y-2.5">
          <div className="grid grid-cols-2 gap-3">
            <div
              role="button"
              tabIndex={0}
              onClick={() => {
                setCardBetaNotice(null);
                setMobileModalKind('class');
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  setCardBetaNotice(null);
                  setMobileModalKind('class');
                }
              }}
              className="h-[54px] pl-[9px] pr-3.5 rounded-full bg-white hover:bg-[#f7fbff] shadow-[0_10px_28px_rgba(34,102,184,0.09),0_2px_8px_rgba(15,23,42,0.04)] flex items-center gap-2.5 min-w-0 text-left active:scale-[0.97] transition-all cursor-pointer"
            >
              <span className="w-9 h-9 rounded-full bg-[#e0f2fe] text-[#075985] flex items-center justify-center shrink-0">
                {isScanningClass ? (
                  <Loader2 className="w-[17px] h-[17px] animate-spin" />
                ) : (
                  <BookOpen className="w-[17px] h-[17px]" strokeWidth={2.2} />
                )}
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-1 min-w-0">
                  <span className="text-[13px] font-bold text-[#2b3036] leading-tight truncate">
                    ตารางเรียน
                  </span>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setCompactBetaNotice((prev) => (prev === 'class' ? null : 'class'));
                    }}
                    aria-expanded={compactBetaNotice === 'class'}
                    aria-label="ข้อมูลเวอร์ชันทดสอบ ตารางเรียน"
                    className="px-1.5 py-[2px] rounded-[6px] bg-[#dcfce7] hover:bg-[#bbf7d0] border border-[#86efac] text-[#15803d] text-[9px] font-bold tracking-[0.03em] leading-none shrink-0 cursor-pointer active:scale-95 transition"
                  >
                    BETA
                  </button>
                </span>
                <span className="block text-[11.5px] text-[#6d7e91] leading-tight mt-0.5 truncate tabular-nums">
                  {classStatusLabel}
                </span>
              </span>
            </div>

            <div
              role="button"
              tabIndex={0}
              onClick={() => {
                setCardBetaNotice(null);
                setMobileModalKind('exam');
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  setCardBetaNotice(null);
                  setMobileModalKind('exam');
                }
              }}
              className="h-[54px] pl-[9px] pr-3.5 rounded-full bg-white hover:bg-[#fffdf5] shadow-[0_10px_28px_rgba(34,102,184,0.09),0_2px_8px_rgba(15,23,42,0.04)] flex items-center gap-2.5 min-w-0 text-left active:scale-[0.97] transition-all cursor-pointer"
            >
              <span className="w-9 h-9 rounded-full bg-[#fef3c7] text-[#92400e] flex items-center justify-center shrink-0">
                {isScanningExam ? (
                  <Loader2 className="w-[17px] h-[17px] animate-spin" />
                ) : (
                  <CalendarClock className="w-[17px] h-[17px]" strokeWidth={2.2} />
                )}
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-1 min-w-0">
                  <span className="text-[13px] font-bold text-[#2b3036] leading-tight truncate">
                    ตารางสอบ
                  </span>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setCompactBetaNotice((prev) => (prev === 'exam' ? null : 'exam'));
                    }}
                    aria-expanded={compactBetaNotice === 'exam'}
                    aria-label="ข้อมูลเวอร์ชันทดสอบ ตารางสอบ"
                    className="px-1.5 py-[2px] rounded-[6px] bg-[#dcfce7] hover:bg-[#bbf7d0] border border-[#86efac] text-[#15803d] text-[9px] font-bold tracking-[0.03em] leading-none shrink-0 cursor-pointer active:scale-95 transition"
                  >
                    BETA
                  </button>
                </span>
                <span className="block text-[11.5px] text-[#6d7e91] leading-tight mt-0.5 truncate tabular-nums">
                  {examStatusLabel}
                </span>
              </span>
            </div>
          </div>

          {compactBetaNotice && (
            <div
              role="status"
              className="rounded-[18px] bg-[#dcfce7] border border-[#86efac] px-3.5 py-2.5 flex items-center justify-between gap-2 text-[12.5px] font-semibold text-[#166534] animate-benchama-modal"
            >
              <span>
                {compactBetaNotice === 'class' ? 'ตารางเรียน' : 'ตารางสอบ'}: ยังเป็นเวอร์ชันทดสอบอยู่
              </span>
              <button
                type="button"
                onClick={() => setCompactBetaNotice(null)}
                aria-label="ปิดข้อความเวอร์ชันทดสอบ"
                className="w-6 h-6 rounded-full hover:bg-[#bbf7d0] flex items-center justify-center text-[#166534] shrink-0 cursor-pointer transition-colors"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          {renderClassContent()}
          {renderExamContent()}
        </div>
      )}

      {/* Schedule detail & upload modal (exact same frame as ActivityHistoryModal) */}
      {mobileModalKind && (
        <ViewportPortal lockScroll>
          <div
            className="fixed inset-0 z-[60] bg-slate-900/40 backdrop-blur-[3px] flex items-center justify-center p-4 sm:p-6 overflow-y-auto"
            role="dialog"
            aria-modal="true"
            aria-label={mobileModalKind === 'class' ? 'ตารางเรียน' : 'ตารางสอบ'}
            onClick={() => {
              setCardBetaNotice(null);
              setMobileModalKind(null);
            }}
          >
            {mobileModalKind === 'class'
              ? renderClassContent(() => {
                  setCardBetaNotice(null);
                  setMobileModalKind(null);
                })
              : renderExamContent(() => {
                  setCardBetaNotice(null);
                  setMobileModalKind(null);
                })}
          </div>
        </ViewportPortal>
      )}

      {/* Delete entire class schedule confirm popup */}
      {confirmDeleteClass && (
        <ViewportPortal lockScroll>
          <div
            className="fixed inset-0 z-[70] bg-slate-900/40 backdrop-blur-[3px] flex items-center justify-center p-4 sm:p-6 overflow-y-auto"
            role="dialog"
            aria-modal="true"
            aria-labelledby="delete-class-schedule-title"
            onClick={() => setConfirmDeleteClass(false)}
          >
            <div
              className="benchama-card animate-benchama-modal my-auto w-full max-w-[380px] max-h-[calc(100dvh-2rem)] overflow-y-auto p-6"
              onClick={(e) => e.stopPropagation()}
            >
              <h3
                id="delete-class-schedule-title"
                className="text-[19px] font-bold text-[#2b3036]"
              >
                ยืนยันลบตารางเรียน?
              </h3>
              <p className="mt-2 text-[14px] leading-relaxed text-[#4b5b6c]">
                ต้องการลบตารางเรียนที่อัปโหลดไว้ทั้งหมดใช่หรือไม่ สามารถอัปโหลดใหม่ได้ทุกเมื่อ
              </p>
              <div className="mt-5 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setConfirmDeleteClass(false)}
                  className="h-[40px] px-4 rounded-full border border-[#d6dfe9] bg-white hover:bg-slate-50 text-[14px] font-medium text-[#313538] transition-colors cursor-pointer"
                >
                  ยกเลิก
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setConfirmDeleteClass(false);
                    handleDelete('class');
                  }}
                  className="h-[40px] px-5 rounded-full bg-[#dc2626] hover:bg-[#b91c1c] text-white text-[14px] font-medium transition-colors cursor-pointer"
                >
                  ลบออก
                </button>
              </div>
            </div>
          </div>
        </ViewportPortal>
      )}

      {/* Add / Edit Class Period Modal */}
      {editingClassEntry && (
        <ClassEntryEditModal
          entry={editingClassEntry === 'new' ? null : editingClassEntry}
          initialSlot={editingClassEntry === 'new' ? newEntrySlot : null}
          onClose={() => {
            setEditingClassEntry(null);
            setNewEntrySlot(null);
          }}
          onSave={handleSaveClassEntry}
          onDelete={
            editingClassEntry === 'new'
              ? undefined
              : () => handleDeleteClassEntry(editingClassEntry.id)
          }
        />
      )}
    </section>
  );
}

function ClassEntriesList({
  entries,
  onEdit,
  onDelete,
}: {
  entries: ClassScheduleEntry[];
  onEdit: (entry: ClassScheduleEntry) => void;
  onDelete: (entryId: string) => void;
}) {
  if (entries.length === 0) {
    return (
      <p className="mt-2 rounded-2xl bg-[#f8fafc] px-4 py-4 text-center text-[13px] text-[#6d7e91]">
        ยังไม่มีคาบเรียน กด “เพิ่มคาบ” ด้านบนเพื่อเพิ่มข้อมูลได้
      </p>
    );
  }

  return (
    <ul className="mt-2 divide-y divide-slate-100 rounded-2xl bg-[#f8fafc] px-3.5 py-1 max-h-[290px] overflow-y-auto">
      {entries.map((entry) => (
        <li
          key={entry.id}
          className="py-2.5 flex items-center justify-between gap-2 text-[13px]"
        >
          <div className="min-w-0 flex-1">
            <p className="font-semibold text-[#2b3036] truncate">
              {THAI_DAY_SHORT[entry.dayOfWeek]}
              {entry.period ? ` คาบ ${entry.period}` : ''} · {entry.subject}
            </p>
            <p className="text-[12px] text-[#6d7e91] truncate tabular-nums">
              {entry.startTime}–{entry.endTime} น.
              {entry.room ? ` · ห้อง ${entry.room}` : ''}
              {entry.teacher ? ` · ${entry.teacher}` : ''}
            </p>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => onEdit(entry)}
              aria-label={`แก้ไข ${entry.subject}`}
              className="w-8 h-8 rounded-full hover:bg-white text-[#5f7690] hover:text-[var(--app-accent)] flex items-center justify-center transition-colors cursor-pointer"
            >
              <Pencil className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => onDelete(entry.id)}
              aria-label={`ลบ ${entry.subject}`}
              className="w-8 h-8 rounded-full hover:bg-[#fff1f2] text-[#8492a2] hover:text-[#b42318] flex items-center justify-center transition-colors cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
        </li>
      ))}
    </ul>
  );
}

const DAY_CELL_STYLE: Record<number, { label: string; bg: string; text: string }> = {
  1: { label: 'จันทร์', bg: 'bg-[#fef9c3]', text: 'text-[#854d0e]' },
  2: { label: 'อังคาร', bg: 'bg-[#fce7f3]', text: 'text-[#9d174d]' },
  3: { label: 'พุธ', bg: 'bg-[#dcfce7]', text: 'text-[#166534]' },
  4: { label: 'พฤหัสบดี', bg: 'bg-[#ffedd5]', text: 'text-[#9a3412]' },
  5: { label: 'ศุกร์', bg: 'bg-[#e0f2fe]', text: 'text-[#075985]' },
  6: { label: 'เสาร์', bg: 'bg-[#f3e8ff]', text: 'text-[#6b21a8]' },
  0: { label: 'อาทิตย์', bg: 'bg-[#fee2e2]', text: 'text-[#991b1b]' },
};

function hhmmToMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return 0;
  return h * 60 + m;
}

interface TimetableColumn {
  key: string;
  period?: number;
  startTime: string;
  endTime: string;
}

function ClassScheduleTable({
  entries,
  onEdit,
  onAddSlot,
}: {
  entries: ClassScheduleEntry[];
  onEdit: (entry: ClassScheduleEntry) => void;
  onAddSlot: (slot: {
    dayOfWeek: number;
    period?: number;
    startTime: string;
    endTime: string;
  }) => void;
}) {
  const { columns, days, cellMap } = useMemo(() => {
    const colMap = new Map<string, TimetableColumn>();
    const presentDays = new Set<number>([1, 2, 3, 4, 5]);
    const map = new Map<string, ClassScheduleEntry[]>();

    for (const entry of entries) {
      presentDays.add(entry.dayOfWeek);
      const colKey =
        entry.period !== undefined && Number.isInteger(entry.period) && entry.period > 0
          ? `p:${entry.period}`
          : `t:${entry.startTime}-${entry.endTime}`;

      if (!colMap.has(colKey)) {
        colMap.set(colKey, {
          key: colKey,
          period: entry.period,
          startTime: entry.startTime,
          endTime: entry.endTime,
        });
      }

      const cellKey = `${entry.dayOfWeek}|${colKey}`;
      const existing = map.get(cellKey);
      if (existing) {
        existing.push(entry);
      } else {
        map.set(cellKey, [entry]);
      }
    }

    const sortedCols = Array.from(colMap.values()).sort((a, b) => {
      if (a.period !== undefined && b.period !== undefined && a.period !== b.period) {
        return a.period - b.period;
      }
      return hhmmToMinutes(a.startTime) - hhmmToMinutes(b.startTime);
    });

    const orderedDays = [1, 2, 3, 4, 5, 6, 0].filter((d) => presentDays.has(d));
    return { columns: sortedCols, days: orderedDays, cellMap: map };
  }, [entries]);

  if (entries.length === 0 || columns.length === 0) {
    return (
      <p className="mt-2 rounded-2xl bg-[#f8fafc] px-4 py-6 text-center text-[13px] text-[#6d7e91]">
        ยังไม่มีคาบเรียน กด “เพิ่มคาบ” ด้านบนเพื่อเริ่มสร้างตารางเรียน
      </p>
    );
  }

  const now = new Date();
  const todayDow = now.getDay();
  const nowMinutes = now.getHours() * 60 + now.getMinutes();

  return (
    <div className="mt-1 space-y-1.5">
      <div className="overflow-x-auto rounded-2xl border border-slate-200/80 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
        <table className="w-full border-collapse text-center">
          <thead>
            <tr className="bg-[#f8fafc] border-b border-slate-200/80">
              <th className="sticky left-0 z-10 bg-[#f8fafc] border-r border-slate-200/80 px-2.5 py-2 text-[11.5px] font-bold text-[#334155] whitespace-nowrap min-w-[74px]">
                คาบที่
              </th>
              {columns.map((col, idx) => (
                <th
                  key={col.key}
                  className="border-r last:border-r-0 border-slate-200/70 px-1.5 py-1.5 text-[12px] font-bold text-[#2b3036] tabular-nums min-w-[82px]"
                >
                  {col.period ?? idx + 1}
                </th>
              ))}
            </tr>
            <tr className="bg-[#fefce8]/70 border-b border-slate-200/80">
              <th className="sticky left-0 z-10 bg-[#fefce8] border-r border-slate-200/80 px-2.5 py-1.5 text-[11px] font-semibold text-[#64748b] whitespace-nowrap">
                เวลา
              </th>
              {columns.map((col) => (
                <th
                  key={col.key}
                  className="border-r last:border-r-0 border-slate-200/70 px-1 py-1.5 text-[10px] font-medium text-[#64748b] whitespace-nowrap tabular-nums"
                >
                  {col.startTime}–{col.endTime}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {days.map((day) => {
              const style = DAY_CELL_STYLE[day] ?? DAY_CELL_STYLE[1];
              const isToday = day === todayDow;
              return (
                <tr key={day} className="border-b last:border-b-0 border-slate-100">
                  <th
                    scope="row"
                    className={`sticky left-0 z-10 border-r border-slate-200/80 px-2 py-2.5 text-[12px] font-bold whitespace-nowrap ${style.bg} ${style.text} ${
                      isToday ? 'shadow-[inset_3px_0_0_var(--app-accent)]' : ''
                    }`}
                  >
                    {style.label}
                  </th>
                  {columns.map((col) => {
                    const slotEntries = cellMap.get(`${day}|${col.key}`) ?? [];
                    if (slotEntries.length === 0) {
                      return (
                        <td
                          key={col.key}
                          className="border-r last:border-r-0 border-slate-100 p-0.5 align-middle"
                        >
                          <button
                            type="button"
                            onClick={() =>
                              onAddSlot({
                                dayOfWeek: day,
                                period: col.period,
                                startTime: col.startTime,
                                endTime: col.endTime,
                              })
                            }
                            aria-label={`เพิ่มคาบ${style.label} ${col.startTime}-${col.endTime}`}
                            className="group w-full min-h-[58px] rounded-xl flex items-center justify-center hover:bg-[var(--app-accent-tint)] transition-colors cursor-pointer"
                          >
                            <Plus className="w-3.5 h-3.5 text-slate-300 opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100 group-hover:text-[var(--app-accent)] transition-opacity" />
                          </button>
                        </td>
                      );
                    }

                    return (
                      <td
                        key={col.key}
                        className="border-r last:border-r-0 border-slate-100 p-0.5 align-top"
                      >
                        <div className="flex flex-col gap-0.5">
                          {slotEntries.map((entry) => {
                            const isOngoing =
                              isToday &&
                              nowMinutes >= hhmmToMinutes(entry.startTime) &&
                              nowMinutes < hhmmToMinutes(entry.endTime);
                            return (
                              <button
                                key={entry.id}
                                type="button"
                                onClick={() => onEdit(entry)}
                                className={`w-full min-h-[58px] rounded-xl px-1.5 py-1.5 flex flex-col items-center justify-center gap-0.5 text-center transition-colors cursor-pointer ${
                                  isOngoing
                                    ? 'bg-[var(--app-accent-tint)] ring-1 ring-inset ring-[var(--app-accent)]'
                                    : 'hover:bg-[#f4f7fb]'
                                }`}
                              >
                                <span className="text-[11.5px] font-bold text-[#2b3036] leading-tight break-words max-w-[92px]">
                                  {entry.subject}
                                </span>
                                {entry.room && (
                                  <span className="text-[10px] font-medium text-[#5f7690] leading-tight truncate max-w-[86px]">
                                    {entry.room}
                                  </span>
                                )}
                                {entry.teacher && (
                                  <span className="text-[10px] text-[#7c8c9e] leading-tight truncate max-w-[86px]">
                                    {entry.teacher}
                                  </span>
                                )}
                              </button>
                            );
                          })}
                        </div>
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="text-[11.5px] text-[#7c8c9e] px-1">
        แตะช่องวิชาเพื่อแก้ไข หรือแตะช่องว่างเพื่อเพิ่มคาบเรียน
      </p>
    </div>
  );
}

export function ClassEntryEditModal({
  entry,
  initialSlot,
  onClose,
  onSave,
  onDelete,
}: {
  entry: ClassScheduleEntry | null;
  initialSlot?: {
    dayOfWeek: number;
    period?: number;
    startTime: string;
    endTime: string;
  } | null;
  onClose: () => void;
  onSave: (saved: ClassScheduleEntry) => void;
  onDelete?: () => void;
}) {
  const [dayOfWeek, setDayOfWeek] = useState(
    entry?.dayOfWeek ?? initialSlot?.dayOfWeek ?? 1
  );
  const [period, setPeriod] = useState(
    entry?.period
      ? String(entry.period)
      : initialSlot?.period
        ? String(initialSlot.period)
        : ''
  );
  const [startTime, setStartTime] = useState(
    entry?.startTime ?? initialSlot?.startTime ?? '08:30'
  );
  const [endTime, setEndTime] = useState(
    entry?.endTime ?? initialSlot?.endTime ?? '09:20'
  );
  const [subject, setSubject] = useState(entry?.subject ?? '');
  const [room, setRoom] = useState(entry?.room ?? '');
  const [teacher, setTeacher] = useState(entry?.teacher ?? '');
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const cleanSubject = subject.trim();
    if (!cleanSubject) {
      setError('กรุณากรอกรหัสหรือชื่อวิชา');
      return;
    }
    if (!startTime || !endTime) {
      setError('กรุณาระบุเวลาเริ่มและเวลาเลิก');
      return;
    }
    if (startTime >= endTime) {
      setError('เวลาเลิกต้องช้ากว่าเวลาเริ่ม');
      return;
    }
    const periodNum = Number(period);
    onSave({
      id: entry?.id ?? `cls_manual_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      dayOfWeek,
      ...(Number.isInteger(periodNum) && periodNum >= 1 && periodNum <= 15
        ? { period: periodNum }
        : {}),
      startTime,
      endTime,
      subject: cleanSubject,
      room: room.trim(),
      teacher: teacher.trim(),
    });
  };

  return (
    <ViewportPortal lockScroll>
      <div
        className="fixed inset-0 z-[70] bg-slate-900/40 backdrop-blur-[3px] flex items-center justify-center p-4 sm:p-6 overflow-y-auto"
        role="dialog"
        aria-modal="true"
        aria-labelledby="class-edit-modal-title"
        onClick={onClose}
      >
        <div
          className="benchama-card animate-benchama-modal my-auto w-full max-w-[440px] max-h-[calc(100dvh-2rem)] sm:max-h-[calc(100dvh-3rem)] overflow-y-auto p-5 sm:p-6"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="flex items-center justify-between gap-3 mb-4">
            <h3
              id="class-edit-modal-title"
              className="text-[19px] font-bold text-[#2b3036]"
            >
              {entry ? 'แก้ไขคาบเรียน' : 'เพิ่มคาบเรียน'}
            </h3>
            <button
              type="button"
              onClick={onClose}
              aria-label="ปิดหน้าต่าง"
              className="w-[44px] h-[44px] rounded-full flex items-center justify-center text-[#5f7690] hover:bg-slate-100 hover:text-[#2b3036] transition-colors cursor-pointer active:scale-95"
            >
              <X className="w-5 h-5" strokeWidth={2.2} />
            </button>
          </div>

          {error && (
            <div
              role="alert"
              className="mb-3.5 flex items-start gap-2 rounded-2xl bg-[#fff1f2] px-3.5 py-2.5 text-[13px] text-[#b42318]"
            >
              <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-3.5">
            <div className="grid grid-cols-3 gap-2.5">
              <div className="col-span-2 min-w-0">
                <label
                  htmlFor="edit-class-day"
                  className="block text-[13px] font-medium text-[#313538] mb-1 pl-1.5"
                >
                  วัน
                </label>
                <select
                  id="edit-class-day"
                  value={dayOfWeek}
                  onChange={(e) => setDayOfWeek(Number(e.target.value))}
                  className="benchama-input w-full h-[44px] px-3.5 text-[14px]"
                >
                  {[1, 2, 3, 4, 5, 6, 0].map((d) => (
                    <option key={d} value={d}>
                      {THAI_DAY_NAMES[d]}
                    </option>
                  ))}
                </select>
              </div>
              <div className="min-w-0">
                <label
                  htmlFor="edit-class-period"
                  className="block text-[13px] font-medium text-[#313538] mb-1 pl-1.5"
                >
                  คาบที่
                </label>
                <input
                  id="edit-class-period"
                  type="number"
                  min={1}
                  max={15}
                  value={period}
                  onChange={(e) => setPeriod(e.target.value)}
                  placeholder="1"
                  className="benchama-input w-full h-[44px] px-3.5 text-[14px] tabular-nums"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div className="min-w-0">
                <label
                  htmlFor="edit-class-start"
                  className="block text-[13px] font-medium text-[#313538] mb-1 pl-1.5"
                >
                  เวลาเริ่ม
                </label>
                <input
                  id="edit-class-start"
                  type="time"
                  value={startTime}
                  onChange={(e) => {
                    setStartTime(e.target.value);
                    if (error) setError(null);
                  }}
                  className="benchama-input block w-full min-w-0 max-w-full box-border h-[44px] px-3 text-[13.5px] tabular-nums appearance-none"
                />
              </div>
              <div className="min-w-0">
                <label
                  htmlFor="edit-class-end"
                  className="block text-[13px] font-medium text-[#313538] mb-1 pl-1.5"
                >
                  เวลาเลิก
                </label>
                <input
                  id="edit-class-end"
                  type="time"
                  value={endTime}
                  onChange={(e) => {
                    setEndTime(e.target.value);
                    if (error) setError(null);
                  }}
                  className="benchama-input block w-full min-w-0 max-w-full box-border h-[44px] px-3 text-[13.5px] tabular-nums appearance-none"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="edit-class-subject"
                className="block text-[13px] font-medium text-[#313538] mb-1 pl-1.5"
              >
                รหัส/ชื่อวิชา
              </label>
              <input
                id="edit-class-subject"
                type="text"
                maxLength={80}
                value={subject}
                onChange={(e) => {
                  setSubject(e.target.value);
                  if (error) setError(null);
                }}
                placeholder="ระบุรหัสหรือชื่อวิชา"
                className="benchama-input w-full h-[44px] px-4 text-[14.5px]"
              />
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div className="min-w-0">
                <label
                  htmlFor="edit-class-room"
                  className="block text-[13px] font-medium text-[#313538] mb-1 pl-1.5"
                >
                  ห้องเรียน
                </label>
                <input
                  id="edit-class-room"
                  type="text"
                  maxLength={40}
                  value={room}
                  onChange={(e) => setRoom(e.target.value)}
                  placeholder="ระบุห้องเรียน"
                  className="benchama-input w-full h-[44px] px-3.5 text-[14px]"
                />
              </div>
              <div className="min-w-0">
                <label
                  htmlFor="edit-class-teacher"
                  className="block text-[13px] font-medium text-[#313538] mb-1 pl-1.5"
                >
                  ครูผู้สอน
                </label>
                <input
                  id="edit-class-teacher"
                  type="text"
                  maxLength={50}
                  value={teacher}
                  onChange={(e) => setTeacher(e.target.value)}
                  placeholder="ระบุชื่อครูผู้สอน"
                  className="benchama-input w-full h-[44px] px-3.5 text-[14px]"
                />
              </div>
            </div>

            <div className="pt-2 flex flex-col gap-2">
              <button
                type="submit"
                className="w-full h-[48px] px-5 rounded-full border border-[var(--app-accent-soft)] bg-[var(--app-accent)] hover:bg-[var(--app-accent-hover)] text-white text-[15px] font-semibold shadow-[0_4px_14px_var(--app-accent-shadow)] transition-colors active:scale-[0.98] cursor-pointer"
              >
                บันทึก
              </button>

              {onDelete && (
                <button
                  type="button"
                  onClick={onDelete}
                  className="w-full h-[48px] px-5 rounded-full border border-[#f2c4c8] bg-white hover:bg-[#fff1f2] text-[#b42318] text-[14.5px] font-semibold inline-flex items-center justify-center gap-1.5 transition-colors active:scale-[0.98] cursor-pointer"
                >
                  <Trash2 className="w-4.5 h-4.5" />
                  <span>ลบคาบนี้</span>
                </button>
              )}
            </div>
          </form>
        </div>
      </div>
    </ViewportPortal>
  );
}

function ExamEntriesList({
  entries,
  showClassGroup,
}: {
  entries: ExamScheduleEntry[];
  showClassGroup: boolean;
}) {
  return (
    <ul className="mt-3 divide-y divide-slate-100 rounded-2xl bg-[#fffdf5] px-3.5 py-1 max-h-[260px] overflow-y-auto">
      {entries.map((entry) => (
        <li
          key={entry.id}
          className="py-2.5 flex items-baseline justify-between gap-3 text-[13px]"
        >
          <div className="min-w-0">
            <p className="font-semibold text-[#2b3036] truncate">
              {entry.subject}
              {entry.note && (
                <span className="ml-1.5 text-[11.5px] font-normal text-[#7c8c9e]">
                  ({entry.note})
                </span>
              )}
            </p>
            <p className="text-[12px] text-[#6d7e91] truncate">
              {formatThaiDateFromKey(entry.date, 'short')}
              {entry.room ? ` · ห้อง ${entry.room}` : ''}
              {showClassGroup &&
                entry.classGroups &&
                entry.classGroups.length > 0 &&
                !entry.classGroups.includes('all') &&
                ` · ชั้น ${entry.classGroups.join(', ')}`}
            </p>
          </div>
          <span className="text-[12px] text-[#92400e] font-medium whitespace-nowrap shrink-0 tabular-nums">
            {entry.startTime}–{entry.endTime}
          </span>
        </li>
      ))}
    </ul>
  );
}
