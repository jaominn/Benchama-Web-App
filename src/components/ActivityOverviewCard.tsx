import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  CalendarDays,
  Check,
  ChevronRight,
  Lock,
  Pencil,
  Plus,
  Trash2,
  X,
} from './AppIcons';
import {
  formatBaseRoomSyncCode,
  isModeratorDeleteAccount,
  resolveDataVisibility,
  type BenchamaAccount,
} from '../lib/benchamaAuth';
import { ViewportPortal } from './ViewportPortal';
import {
  ATTENDANCE_META,
  ATTENDANCE_ORDER,
  deleteAttendanceRecord,
  deleteTask,
  formatThaiDateFromKey,
  formatThaiDateTimeShort,
  getMinEditableDateKey,
  getTodayAttendance,
  getTodayDateKey,
  getUserActivitySummary,
  isDateKeyEditable,
  isIsoEditable,
  MAX_EDIT_DAYS,
  toggleTaskCompletion,
  updateTask,
  upsertAttendanceForDate,
  type AttendanceRecord,
  type AttendanceStatus,
  type TaskItem,
} from '../lib/benchamaData';
import { DATA_EVENTS } from '../lib/benchamaEvents';

export type ActivityTabKey = 'attendance' | 'completed' | 'created';

const STATUS_BADGE_CLASS: Record<AttendanceStatus, string> = {
  present: 'text-[#166534]',
  absent: 'text-[#9f1239]',
  late: 'text-[#92400e]',
  holiday: 'text-[#075985]',
  other: 'text-[#5b21b6]',
};

const PASTEL_BTN: Record<
  AttendanceStatus,
  { base: string; selected: string }
> = {
  present: {
    base: 'bg-[#dcfce7] text-[#166534] hover:bg-[#c8f7d8]',
    selected: 'bg-[#bbf7d0] text-[#14532d] ring-2 ring-[#4ade80]',
  },
  absent: {
    base: 'bg-[#ffe4e6] text-[#9f1239] hover:bg-[#ffd2d7]',
    selected: 'bg-[#fecdd3] text-[#881337] ring-2 ring-[#fb7185]',
  },
  late: {
    base: 'bg-[#fef3c7] text-[#92400e] hover:bg-[#fde89f]',
    selected: 'bg-[#fde68a] text-[#78350f] ring-2 ring-[#fbbf24]',
  },
  holiday: {
    base: 'bg-[#e0f2fe] text-[#075985] hover:bg-[#cae9fd]',
    selected: 'bg-[#bae6fd] text-[#0c4a6e] ring-2 ring-[#38bdf8]',
  },
  other: {
    base: 'bg-[#ede9fe] text-[#5b21b6] hover:bg-[#e1d9fe]',
    selected: 'bg-[#ddd6fe] text-[#4c1d95] ring-2 ring-[#a78bfa]',
  },
};

interface ActivityHistoryModalProps {
  account: BenchamaAccount;
  isOwner: boolean;
  viewerAccount?: BenchamaAccount | null;
  initialTab?: ActivityTabKey;
  visibleTabs?: ActivityTabKey[];
  onClose: () => void;
  onDataChanged?: (todayRecord: AttendanceRecord | null) => void;
  onOpenDataControls?: () => void;
}

export function ActivityHistoryModal({
  account,
  isOwner,
  viewerAccount,
  initialTab = 'attendance',
  visibleTabs = ['attendance', 'completed', 'created'],
  onClose,
  onDataChanged,
  onOpenDataControls,
}: ActivityHistoryModalProps) {
  const canModDelete = isModeratorDeleteAccount(viewerAccount?.handle);
  const safeInitialTab = visibleTabs.includes(initialTab)
    ? initialTab
    : visibleTabs[0] ?? 'attendance';
  const [tab, setTab] = useState<ActivityTabKey>(safeInitialTab);
  const [version, setVersion] = useState(0);

  // Retroactive attendance form state
  const [showAttForm, setShowAttForm] = useState(false);
  const [attDate, setAttDate] = useState(() => getTodayDateKey());
  const [attStatus, setAttStatus] = useState<AttendanceStatus>('present');
  const [attReason, setAttReason] = useState('');
  const [attError, setAttError] = useState<string | null>(null);

  // Task edit state
  const [editingTaskId, setEditingTaskId] = useState<string | null>(null);
  const [taskTitle, setTaskTitle] = useState('');
  const [taskSubject, setTaskSubject] = useState('');
  const [taskDescription, setTaskDescription] = useState('');
  const [taskAssignedDate, setTaskAssignedDate] = useState('');
  const [taskDueDate, setTaskDueDate] = useState('');
  const [taskError, setTaskError] = useState<string | null>(null);

  useEffect(() => {
    const bump = () => setVersion((v) => v + 1);
    window.addEventListener(DATA_EVENTS.attendance, bump);
    window.addEventListener(DATA_EVENTS.tasks, bump);
    return () => {
      window.removeEventListener(DATA_EVENTS.attendance, bump);
      window.removeEventListener(DATA_EVENTS.tasks, bump);
    };
  }, []);

  const summary = useMemo(
    () => getUserActivitySummary(account.id),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [account.id, version]
  );

  const bumpData = () => {
    setVersion((v) => v + 1);
    onDataChanged?.(getTodayAttendance(account.id));
  };

  const openNewAttendanceEdit = (preset?: AttendanceRecord) => {
    setAttError(null);
    if (preset) {
      setAttDate(preset.dateKey);
      setAttStatus(preset.status);
      setAttReason(preset.reason);
    } else {
      setAttDate(getTodayDateKey());
      setAttStatus('present');
      setAttReason('');
    }
    setShowAttForm(true);
  };

  const handleSaveAttendance = (e: FormEvent) => {
    e.preventDefault();
    setAttError(null);
    const res = upsertAttendanceForDate({
      accountId: account.id,
      dateKey: attDate,
      status: attStatus,
      reason: attReason,
    });
    if (!res.ok) {
      setAttError(res.error);
      return;
    }
    setShowAttForm(false);
    bumpData();
  };

  const handleDeleteAttendance = (dateKey: string) => {
    const res = deleteAttendanceRecord(account.id, dateKey);
    if (!res.ok) {
      setAttError(res.error ?? `ลบข้อมูลย้อนหลังได้สูงสุด ${MAX_EDIT_DAYS} วันเท่านั้น`);
      return;
    }
    bumpData();
  };

  const handleToggleTaskDone = (taskId: string) => {
    toggleTaskCompletion(taskId, account.id);
    bumpData();
  };

  const startEditTask = (task: TaskItem) => {
    setTaskError(null);
    setEditingTaskId(task.id);
    setTaskTitle(task.title);
    setTaskSubject(task.subject);
    setTaskDescription(task.description);
    setTaskAssignedDate(task.assignedDate);
    setTaskDueDate(task.dueDate);
  };

  const handleSaveTask = (e: FormEvent) => {
    e.preventDefault();
    if (!editingTaskId) return;
    setTaskError(null);
    const res = updateTask({
      taskId: editingTaskId,
      accountId: account.id,
      title: taskTitle,
      subject: taskSubject,
      description: taskDescription,
      assignedDate: taskAssignedDate,
      dueDate: taskDueDate,
    });
    if (!res.ok) {
      setTaskError(res.error);
      return;
    }
    setEditingTaskId(null);
    bumpData();
  };

  const handleDeleteCreatedTask = (taskId: string) => {
    deleteTask(taskId, viewerAccount?.id ?? account.id, canModDelete);
    if (editingTaskId === taskId) {
      setEditingTaskId(null);
    }
    bumpData();
  };

  const displayName = account.profile.displayName || account.handle;

  return (
    <ViewportPortal lockScroll>
      <div
        className="fixed inset-0 z-[60] bg-slate-900/40 backdrop-blur-[3px] flex items-center justify-center p-4 sm:p-6 overflow-y-auto"
        role="dialog"
        aria-modal="true"
        aria-labelledby="activity-modal-title"
        onClick={onClose}
      >
        <div
          className="benchama-card animate-benchama-modal my-auto w-full max-w-[440px] h-[540px] max-h-[calc(100dvh-2rem)] sm:max-h-[calc(100dvh-3rem)] flex flex-col p-5 sm:p-6"
          onClick={(e) => e.stopPropagation()}
        >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 mb-4">
          <div className="min-w-0">
            <h2
              id="activity-modal-title"
              className="text-[19px] sm:text-[20px] font-bold text-[#2b3036] truncate"
            >
              ข้อมูลทั้งหมด · {displayName}
            </h2>
            <p className="text-[13px] text-[#5f7690] truncate">
              @{account.handle}
              {account.profile.classroom ? ` · ${account.profile.classroom}` : ''}
            </p>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            {isOwner && onOpenDataControls && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenDataControls();
                }}
                aria-label="จัดการการควบคุมข้อมูล"
                title="ควบคุมข้อมูล"
                className="w-[44px] h-[44px] rounded-full hover:bg-[#eff5ff] flex items-center justify-center text-[#5f7690] hover:text-[var(--app-accent)] transition-colors shrink-0 cursor-pointer active:scale-95"
              >
                <Lock className="w-[19px] h-[19px]" strokeWidth={2.2} />
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="ปิดหน้าต่าง"
              className="w-[44px] h-[44px] rounded-full hover:bg-slate-100 flex items-center justify-center text-[#5f7690] transition-colors shrink-0 cursor-pointer active:scale-95"
            >
              <X className="w-5 h-5" strokeWidth={2.2} />
            </button>
          </div>
        </div>

        {/* Sub-tabs */}
        {visibleTabs.length > 0 && (
        <div
          role="tablist"
          className={`grid gap-1 p-1 rounded-full bg-[#eef2f6] mb-4 ${
            visibleTabs.length === 1
              ? 'grid-cols-1'
              : visibleTabs.length === 2
                ? 'grid-cols-2'
                : 'grid-cols-3'
          }`}
        >
          {(
            [
              {
                id: 'attendance',
                label: `การมาเรียน (${summary.attendanceRecords.length})`,
              },
              {
                id: 'completed',
                label: `ทำแล้ว (${summary.completedTasks.length})`,
              },
              {
                id: 'created',
                label: `งานที่เพิ่ม (${summary.createdTasks.length})`,
              },
            ] as Array<{ id: ActivityTabKey; label: string }>
          )
            .filter((item) => visibleTabs.includes(item.id))
            .map((item) => {
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => {
                  setTab(item.id);
                  setShowAttForm(false);
                  setEditingTaskId(null);
                }}
                className={`h-[36px] px-2 rounded-full text-[12px] sm:text-[12.5px] font-semibold transition-all whitespace-nowrap truncate cursor-pointer tabular-nums ${
                  active
                    ? 'bg-white text-[#2b3036] shadow-sm'
                    : 'text-[#607286] hover:text-[#2b3036]'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>
        )}

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto pr-0.5 space-y-3">
          {/* TAB 1: Attendance */}
          {tab === 'attendance' && (
            <>
              {isOwner && !showAttForm && (
                <div className="space-y-1.5">
                  <button
                    type="button"
                    onClick={() => openNewAttendanceEdit()}
                    className="w-full h-[42px] rounded-full bg-[#e0f2fe] hover:bg-[#cfeafc] text-[#075985] text-[14px] font-medium inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer"
                  >
                    <Plus className="w-4 h-4" strokeWidth={2.5} />
                    <span>เพิ่ม / แก้ไขข้อมูลการมาเรียนย้อนหลัง</span>
                  </button>
                  <p className="text-[12px] text-center text-[#6d7e91]">
                    แก้ไขข้อมูลย้อนหลังได้สูงสุด {MAX_EDIT_DAYS} วัน
                  </p>
                </div>
              )}

              {isOwner && showAttForm && (
                <form
                  onSubmit={handleSaveAttendance}
                  className="rounded-2xl bg-[#f4f7fb] p-4 space-y-3 animate-benchama-card"
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-[14px] font-bold text-[#2b3036]">
                      บันทึก / แก้ไขการมาเรียน
                    </p>
                    <button
                      type="button"
                      onClick={() => setShowAttForm(false)}
                      className="h-[36px] px-3.5 rounded-full bg-slate-200/60 hover:bg-slate-200 text-[12.5px] font-medium text-[#475569] cursor-pointer transition-colors"
                    >
                      ยกเลิก
                    </button>
                  </div>

                  <div>
                    <label
                      htmlFor="hist-att-date"
                      className="block text-[13px] font-medium text-[#313538] mb-1"
                    >
                      วันที่ (ย้อนหลังสูงสุด {MAX_EDIT_DAYS} วัน)
                    </label>
                    <input
                      id="hist-att-date"
                      type="date"
                      min={getMinEditableDateKey()}
                      max={getTodayDateKey()}
                      value={attDate}
                      onChange={(e) => {
                        setAttDate(e.target.value);
                        setAttError(null);
                      }}
                      className="block w-full min-w-0 max-w-full box-border h-[42px] rounded-full bg-white px-4 text-[14px] text-[#24292f] focus:outline-none focus:ring-2 focus:ring-[var(--app-accent-ring)] tabular-nums appearance-none"
                    />
                  </div>

                  <div className="flex flex-wrap gap-2">
                    {ATTENDANCE_ORDER.map((status) => {
                      const active = attStatus === status;
                      return (
                        <button
                          key={status}
                          type="button"
                          onClick={() => {
                            setAttStatus(status);
                            setAttError(null);
                          }}
                          className={`h-[36px] px-3.5 rounded-full text-[13.5px] font-medium transition-all cursor-pointer ${
                            active
                              ? PASTEL_BTN[status].selected
                              : PASTEL_BTN[status].base
                          }`}
                        >
                          {ATTENDANCE_META[status].buttonLabel}
                        </button>
                      );
                    })}
                  </div>

                  {ATTENDANCE_META[attStatus].requiresReason && (
                    <div>
                      <label
                        htmlFor="hist-att-reason"
                        className="block text-[13px] font-medium text-[#313538] mb-1"
                      >
                        เหตุผล
                      </label>
                      <input
                        id="hist-att-reason"
                        type="text"
                        maxLength={200}
                        value={attReason}
                        onChange={(e) => {
                          setAttReason(e.target.value);
                          setAttError(null);
                        }}
                        placeholder="กรอกเหตุผล"
                        className="w-full h-[42px] rounded-full bg-white px-4 text-[14px] text-[#24292f] focus:outline-none focus:ring-2 focus:ring-[var(--app-accent-ring)]"
                      />
                    </div>
                  )}

                  {attError && (
                    <div className="flex items-start gap-1.5 text-[12.5px] text-[#b42318]">
                      <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                      <span>{attError}</span>
                    </div>
                  )}

                  <div className="flex justify-end">
                    <button
                      type="submit"
                      className="benchama-primary-btn h-[40px] px-6 text-[14px] font-semibold cursor-pointer shadow-[0_4px_14px_var(--app-accent-shadow)]"
                    >
                      บันทึก
                    </button>
                  </div>
                </form>
              )}

              {summary.attendanceRecords.length === 0 ? (
                <p className="py-8 text-center text-[14.5px] text-[#6d7e91]">
                  ยังไม่มีประวัติการมาเรียน
                </p>
              ) : (
                <ul className="divide-y divide-slate-100">
                  {summary.attendanceRecords.map((record) => (
                    <li
                      key={record.id}
                      className="py-3 flex items-start justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <p className="text-[14px] font-semibold text-[#2b3036] tabular-nums">
                          {formatThaiDateFromKey(record.dateKey, 'full')}
                        </p>
                        <p className="mt-0.5 text-[13.5px]">
                          <span
                            className={`font-semibold ${STATUS_BADGE_CLASS[record.status]}`}
                          >
                            {ATTENDANCE_META[record.status].label}
                          </span>
                          {record.reason && (
                            <span className="text-[#4b5b6c]">
                              {' '}
                              · {record.reason}
                            </span>
                          )}
                        </p>
                      </div>

                      {isOwner &&
                        (isDateKeyEditable(record.dateKey) ? (
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => openNewAttendanceEdit(record)}
                              aria-label="แก้ไขข้อมูลวันนี้"
                              className="w-8 h-8 rounded-full hover:bg-[#eff5ff] text-[#5f7690] hover:text-[var(--app-accent)] flex items-center justify-center cursor-pointer"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteAttendance(record.dateKey)}
                              aria-label="ลบข้อมูลวันนี้"
                              className="w-8 h-8 rounded-full hover:bg-[#fff1f2] text-[#8492a2] hover:text-[#b42318] flex items-center justify-center cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ) : (
                          <span className="text-[11.5px] text-[#8492a2] whitespace-nowrap shrink-0">
                            เกิน {MAX_EDIT_DAYS} วัน
                          </span>
                        ))}
                    </li>
                  ))}
                </ul>
              )}
            </>
          )}

          {/* TAB 2: Completed Tasks */}
          {tab === 'completed' &&
            (summary.completedTasks.length === 0 ? (
              <p className="py-8 text-center text-[14.5px] text-[#6d7e91]">
                ยังไม่มีงานที่กดติ๊กว่าทำแล้ว
              </p>
            ) : (
              <ul className="divide-y divide-slate-100">
                {summary.completedTasks.map(({ task, completedAt }) => (
                  <li
                    key={task.id}
                    className="py-3 flex items-start justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="text-[12.5px] text-[#5f7690]">
                        {task.subject.trim() && (
                          <>
                            <span>{task.subject}</span>
                            <span aria-hidden="true"> · </span>
                          </>
                        )}
                        <span>ติ๊กเมื่อ {formatThaiDateTimeShort(completedAt)}</span>
                      </p>
                      <p className="mt-0.5 text-[15px] font-semibold text-[#2b3036] break-words">
                        {task.title}
                      </p>
                    </div>
                    {isOwner ? (
                      isIsoEditable(completedAt) ? (
                        <button
                          type="button"
                          onClick={() => handleToggleTaskDone(task.id)}
                          className="h-8 px-3 rounded-full bg-[#dcfce7] hover:bg-[#ffe4e6] text-[#166534] hover:text-[#9f1239] text-[12px] font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer"
                        >
                          ยกเลิกติ๊ก
                        </button>
                      ) : (
                        <span className="text-[11.5px] text-[#8492a2] whitespace-nowrap shrink-0">
                          เกิน {MAX_EDIT_DAYS} วัน
                        </span>
                      )
                    ) : (
                      <span className="inline-flex items-center gap-1 text-[12.5px] font-medium text-[#166534] shrink-0">
                        <Check className="w-3.5 h-3.5" strokeWidth={2.8} />
                        ทำแล้ว
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            ))}

          {/* TAB 3: Created Tasks */}
          {tab === 'created' && (
            <>
              {isOwner && editingTaskId && (
                <form
                  onSubmit={handleSaveTask}
                  className="rounded-2xl bg-[#f4f7fb] p-4 space-y-2.5 animate-benchama-card"
                >
                  <div className="flex items-center justify-between">
                    <p className="text-[14px] font-bold text-[#2b3036]">
                      แก้ไขงานที่เพิ่ม
                    </p>
                    <button
                      type="button"
                      onClick={() => setEditingTaskId(null)}
                      className="text-[12.5px] text-[#607286] cursor-pointer"
                    >
                      ยกเลิก
                    </button>
                  </div>
                  <input
                    type="text"
                    value={taskTitle}
                    onChange={(e) => setTaskTitle(e.target.value)}
                    placeholder="ชื่องาน"
                    className="w-full h-[40px] rounded-full bg-white px-4 text-[14px] focus:outline-none focus:ring-2 focus:ring-[var(--app-accent-ring)]"
                  />
                  <input
                    type="text"
                    value={taskSubject}
                    onChange={(e) => setTaskSubject(e.target.value)}
                    placeholder="รายวิชา"
                    className="w-full h-[40px] rounded-full bg-white px-4 text-[14px] focus:outline-none focus:ring-2 focus:ring-[var(--app-accent-ring)]"
                  />
                  <textarea
                    rows={2}
                    value={taskDescription}
                    onChange={(e) => setTaskDescription(e.target.value)}
                    placeholder="คำอธิบาย"
                    className="w-full rounded-2xl bg-white px-4 py-2 text-[14px] resize-none focus:outline-none focus:ring-2 focus:ring-[var(--app-accent-ring)]"
                  />
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <input
                      type="date"
                      value={taskAssignedDate}
                      onChange={(e) => setTaskAssignedDate(e.target.value)}
                      className="block w-full min-w-0 max-w-full box-border h-[38px] rounded-full bg-white px-3.5 text-[12.5px] tabular-nums appearance-none"
                    />
                    <input
                      type="date"
                      value={taskDueDate}
                      onChange={(e) => setTaskDueDate(e.target.value)}
                      className="block w-full min-w-0 max-w-full box-border h-[38px] rounded-full bg-white px-3.5 text-[12.5px] tabular-nums appearance-none"
                    />
                  </div>
                  {taskError && (
                    <p className="text-[12.5px] text-[#b42318]">{taskError}</p>
                  )}
                  <div className="flex justify-end">
                    <button
                      type="submit"
                      className="benchama-primary-btn h-[40px] px-6 text-[14px] font-semibold cursor-pointer shadow-[0_4px_14px_var(--app-accent-shadow)]"
                    >
                      บันทึกงาน
                    </button>
                  </div>
                </form>
              )}

              {summary.createdTasks.length === 0 ? (
                <p className="py-8 text-center text-[14.5px] text-[#6d7e91]">
                  ยังไม่มีงานที่เพิ่มไว้
                </p>
              ) : (
                <ul className="divide-y divide-slate-100">
                  {summary.createdTasks.map((task) => (
                    <li
                      key={task.id}
                      className="py-3 flex items-start justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <p className="text-[12.5px] text-[#5f7690]">
                          {task.subject.trim() && (
                            <>
                              <span>{task.subject}</span>
                              <span aria-hidden="true"> · </span>
                            </>
                          )}
                          <span>สั่ง {formatThaiDateFromKey(task.assignedDate)}</span>
                          {task.dueDate && (
                            <>
                              <span aria-hidden="true"> · </span>
                              <span className="text-[#92400e]">
                                ส่ง {formatThaiDateFromKey(task.dueDate)}
                              </span>
                            </>
                          )}
                        </p>
                        <p className="mt-0.5 text-[15px] font-semibold text-[#2b3036] break-words">
                          {task.title}
                        </p>
                        <p className="text-[12px] text-[#7c8c9e] tabular-nums">
                          ทำแล้ว {task.completions.length} คน
                        </p>
                      </div>

                      {(isOwner || canModDelete) &&
                        (isOwner && isIsoEditable(task.createdAt) ? (
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => startEditTask(task)}
                              aria-label="แก้ไขงาน"
                              className="w-8 h-8 rounded-full hover:bg-[#eff5ff] text-[#5f7690] hover:text-[var(--app-accent)] flex items-center justify-center cursor-pointer"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteCreatedTask(task.id)}
                              aria-label="ลบงาน"
                              className="w-8 h-8 rounded-full hover:bg-[#fff1f2] text-[#8492a2] hover:text-[#b42318] flex items-center justify-center cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ) : canModDelete ? (
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => handleDeleteCreatedTask(task.id)}
                              aria-label="ลบงาน"
                              className="w-8 h-8 rounded-full hover:bg-[#fff1f2] text-[#8492a2] hover:text-[#b42318] flex items-center justify-center cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ) : (
                          <span className="text-[11.5px] text-[#8492a2] whitespace-nowrap shrink-0">
                            เกิน {MAX_EDIT_DAYS} วัน
                          </span>
                        ))}
                    </li>
                  ))}
                </ul>
              )}
            </>
          )}
        </div>

        <div className="mt-4 pt-3 border-t border-slate-100 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="benchama-primary-btn h-[40px] px-6 text-[14px] font-medium cursor-pointer"
          >
            ปิด
          </button>
        </div>
        </div>
      </div>
    </ViewportPortal>
  );
}

interface ActivityOverviewCardProps {
  account: BenchamaAccount;
  isOwner: boolean;
  viewerAccount?: BenchamaAccount | null;
  onDataChanged?: (todayRecord: AttendanceRecord | null) => void;
  onOpenDataControls?: () => void;
  reopenModalNonce?: number;
  refreshSignal?: string | number;
  compactMobile?: boolean;
  className?: string;
}

export function ActivityOverviewCard({
  account,
  isOwner,
  viewerAccount,
  onDataChanged,
  onOpenDataControls,
  reopenModalNonce = 0,
  refreshSignal,
  compactMobile = false,
  className = 'mt-3',
}: ActivityOverviewCardProps) {
  const [modalTab, setModalTab] = useState<ActivityTabKey | null>(null);
  const [localVersion, setLocalVersion] = useState(0);

  useEffect(() => {
    const bump = () => setLocalVersion((v) => v + 1);
    window.addEventListener(DATA_EVENTS.attendance, bump);
    window.addEventListener(DATA_EVENTS.tasks, bump);
    return () => {
      window.removeEventListener(DATA_EVENTS.attendance, bump);
      window.removeEventListener(DATA_EVENTS.tasks, bump);
    };
  }, []);

  const summary = useMemo(
    () => getUserActivitySummary(account.id),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [account.id, refreshSignal, localVersion]
  );

  const handleChanged = (today: AttendanceRecord | null) => {
    setLocalVersion((v) => v + 1);
    onDataChanged?.(today);
  };

  const visibility = resolveDataVisibility(account.profile.dataVisibility);
  const targetRoom = formatBaseRoomSyncCode(account.profile, account.handle);
  const viewerRoom = viewerAccount
    ? formatBaseRoomSyncCode(viewerAccount.profile, viewerAccount.handle)
    : '';
  const isSameRoom = Boolean(targetRoom && viewerRoom && targetRoom === viewerRoom);

  const canShowAttendance = isOwner || visibility.showAttendance;
  const canShowCompleted = isOwner || visibility.showCompletedTasks;
  const canShowCreated = isOwner || (visibility.showCreatedTasks && isSameRoom);

  const visibleTabs: ActivityTabKey[] = [];
  if (canShowAttendance) visibleTabs.push('attendance');
  if (canShowCompleted) visibleTabs.push('completed');
  if (canShowCreated) visibleTabs.push('created');

  const safeFirstTab = visibleTabs[0];
  useEffect(() => {
    if (!reopenModalNonce || !safeFirstTab) return;
    setModalTab(safeFirstTab);
  }, [safeFirstTab, reopenModalNonce]);

  if (visibleTabs.length === 0) {
    return null;
  }

  const firstTab = visibleTabs[0];
  const latestAttendance = canShowAttendance ? (summary.attendanceRecords[0] ?? null) : null;

  return (
    <>
      {compactMobile ? (
        <section
          className={className}
          aria-label="สรุปข้อมูลการมาเรียนและงาน"
        >
          <div className="rounded-full bg-white shadow-[0_10px_28px_rgba(34,102,184,0.09),0_2px_8px_rgba(15,23,42,0.04)] p-[9px] h-[54px] flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setModalTab(firstTab)}
              className="flex-1 min-w-0 flex items-center gap-2.5 text-left rounded-full pr-1 hover:bg-[#f2f7ff] active:scale-[0.99] transition-all cursor-pointer"
            >
              <span className="w-9 h-9 rounded-full bg-[#e0f2fe] text-[#075985] flex items-center justify-center shrink-0">
                <CalendarDays className="w-[17px] h-[17px]" strokeWidth={2.2} />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-[13px] font-bold text-[#2b3036] leading-tight truncate">
                  ข้อมูลสรุป
                </p>
                <p className="text-[11.5px] text-[#6d7e91] leading-tight mt-0.5 truncate tabular-nums">
                  {visibleTabs
                    .map((k) => {
                      if (k === 'attendance') {
                        return (
                          <span key={k}>
                            <span>มา </span>
                            <span className="font-semibold text-[#166534]">
                              {summary.counts.present}
                            </span>
                          </span>
                        );
                      }
                      if (k === 'completed') {
                        return (
                          <span key={k}>
                            <span>ทำแล้ว </span>
                            <span className="font-semibold text-[#2b3036]">
                              {summary.completedTasks.length}
                            </span>
                          </span>
                        );
                      }
                      return (
                        <span key={k}>
                          <span>เพิ่ม </span>
                          <span className="font-semibold text-[#2b3036]">
                            {summary.createdTasks.length}
                          </span>
                        </span>
                      );
                    })
                    .flatMap((el, idx) =>
                      idx === 0
                        ? [el]
                        : [
                            <span
                              key={`sep-${idx}`}
                              className="mx-1.5 text-[#c4d0dc]"
                              aria-hidden="true"
                            >
                              ·
                            </span>,
                            el,
                          ]
                    )}
                </p>
              </div>
            </button>

            {isOwner ? (
              <button
                type="button"
                onClick={() => setModalTab(firstTab)}
                aria-label="แก้ไขข้อมูลสรุป"
                className="w-9 h-9 rounded-full bg-white hover:bg-[#f2f7ff] text-[#2b3036] flex items-center justify-center shrink-0 active:scale-[0.94] transition-all cursor-pointer"
              >
                <Pencil className="w-4 h-4" strokeWidth={2.2} />
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setModalTab(firstTab)}
                aria-label="ดูข้อมูลสรุปทั้งหมด"
                className="w-9 h-9 rounded-full bg-white hover:bg-[#f2f7ff] text-[#5f7690] flex items-center justify-center shrink-0 active:scale-[0.94] transition-all cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" strokeWidth={2.2} />
              </button>
            )}
          </div>
        </section>
      ) : (
      <section
        className={`${className} benchama-card px-4 py-3 sm:px-5 sm:py-3.5`}
        aria-label="สรุปข้อมูลการมาเรียนและงาน"
      >
        <div className="flex items-center justify-between gap-2 mb-2">
          <h3 className="text-[13.5px] font-bold text-[#2b3036] inline-flex items-center gap-1.5">
            <CalendarDays className="w-3.5 h-3.5 text-[#075985]" />
            <span>ข้อมูลสรุป</span>
          </h3>
          {latestAttendance && (
            <span className="text-[11px] text-[#6d7e91] tabular-nums">
              ล่าสุด {formatThaiDateFromKey(latestAttendance.dateKey)}
            </span>
          )}
        </div>

        {/* Compact unboxed summary stats */}
        <div
          className={`grid gap-1 text-center py-1.5 px-1 rounded-[18px] bg-[#f5f8fc] ${
            visibleTabs.length === 1
              ? 'grid-cols-1'
              : visibleTabs.length === 2
                ? 'grid-cols-2'
                : 'grid-cols-3'
          }`}
        >
          {canShowAttendance && (
            <button
              type="button"
              onClick={() => setModalTab('attendance')}
              className="px-1.5 py-1 rounded-full hover:bg-white transition-colors cursor-pointer"
            >
              <p className="text-[17px] font-bold text-[#166534] tabular-nums leading-tight">
                {summary.counts.present}
              </p>
              <p className="text-[11px] text-[#5c6d80]">มาเรียน</p>
            </button>
          )}

          {canShowCompleted && (
            <button
              type="button"
              onClick={() => setModalTab('completed')}
              className="px-1.5 py-1 rounded-full hover:bg-white transition-colors cursor-pointer"
            >
              <p className="text-[17px] font-bold text-[#2b3036] tabular-nums leading-tight">
                {summary.completedTasks.length}
              </p>
              <p className="text-[11px] text-[#5c6d80]">งานที่ทำแล้ว</p>
            </button>
          )}

          {canShowCreated && (
            <button
              type="button"
              onClick={() => setModalTab('created')}
              className="px-1.5 py-1 rounded-full hover:bg-white transition-colors cursor-pointer"
            >
              <p className="text-[17px] font-bold text-[#2b3036] tabular-nums leading-tight">
                {summary.createdTasks.length}
              </p>
              <p className="text-[11px] text-[#5c6d80]">งานที่เพิ่ม</p>
            </button>
          )}
        </div>

        {canShowAttendance &&
          (summary.counts.absent > 0 ||
            summary.counts.late > 0 ||
            summary.counts.holiday > 0 ||
            summary.counts.other > 0) && (
            <p className="mt-1.5 text-[11.5px] text-[#5f7690] text-center tabular-nums">
              {[
                summary.counts.absent > 0 && `ขาด/ลา ${summary.counts.absent}`,
                summary.counts.late > 0 && `สาย/บ่าย ${summary.counts.late}`,
                summary.counts.holiday > 0 && `รร. หยุด ${summary.counts.holiday}`,
                summary.counts.other > 0 && `อื่นๆ ${summary.counts.other}`,
              ]
                .filter(Boolean)
                .join(' · ')}
            </p>
          )}

        <div className="mt-2.5 flex items-center gap-2">
          {isOwner && (
            <button
              type="button"
              onClick={() => setModalTab(firstTab)}
              className="flex-1 h-[34px] px-3 rounded-full bg-[#f0f4f8] hover:bg-[#e5ecf3] text-[12.5px] font-semibold text-[#2b3036] transition-colors whitespace-nowrap cursor-pointer"
            >
              แก้ไขข้อมูล
            </button>
          )}

          <button
            type="button"
            onClick={() => setModalTab(firstTab)}
            className="flex-1 h-[34px] px-3 rounded-full bg-[#e0f2fe] hover:bg-[#cfeafc] text-[12.5px] font-semibold text-[#075985] transition-all whitespace-nowrap cursor-pointer"
          >
            ดูข้อมูลทั้งหมด
          </button>
        </div>
      </section>
      )}

      {modalTab && (
        <ActivityHistoryModal
          account={account}
          isOwner={isOwner}
          viewerAccount={viewerAccount}
          initialTab={modalTab}
          visibleTabs={visibleTabs}
          onClose={() => setModalTab(null)}
          onDataChanged={handleChanged}
          onOpenDataControls={onOpenDataControls}
        />
      )}
    </>
  );
}
