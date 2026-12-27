import { useMemo, useState } from 'react';
import { Check, ChevronLeft, ChevronRight, Globe, Plus, Users } from './AppIcons';
import type { BenchamaAccount } from '../lib/benchamaAuth';
import {
  formatThaiDateFromKey,
  getTodayDateKey,
  parseDateKeyLocal,
  type TaskItem,
} from '../lib/benchamaData';
import { useProfilePreview } from './ProfilePreviewContext';
import { VerifiedBadge } from './VerifiedBadge';

interface TaskCalendarViewProps {
  tasks: TaskItem[];
  currentAccountId: string;
  accountsMap: Map<string, BenchamaAccount>;
  selectedDateKey: string;
  onSelectDateKey: (dateKey: string) => void;
  onToggleDone: (taskId: string) => void;
  onInspectCompletions: (taskId: string) => void;
  onQuickAddForDate: (dateKey: string) => void;
}

const THAI_WEEKDAYS = ['อา', 'จ', 'อ', 'พ', 'พฤ', 'ศ', 'ส'];

function formatMonthYearThai(year: number, monthIndex: number): string {
  return new Intl.DateTimeFormat('th-TH', {
    month: 'long',
    year: 'numeric',
  }).format(new Date(year, monthIndex, 1));
}

function buildDateKey(year: number, monthIndex: number, day: number): string {
  return `${year}-${String(monthIndex + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

export function TaskCalendarView({
  tasks,
  currentAccountId,
  accountsMap,
  selectedDateKey,
  onSelectDateKey,
  onToggleDone,
  onInspectCompletions,
  onQuickAddForDate,
}: TaskCalendarViewProps) {
  const { openProfile } = useProfilePreview();
  const todayKey = useMemo(() => getTodayDateKey(), []);
  const initialDate = parseDateKeyLocal(selectedDateKey) ?? new Date();
  const [viewYear, setViewYear] = useState(initialDate.getFullYear());
  const [viewMonth, setViewMonth] = useState(initialDate.getMonth());

  const dateMarkers = useMemo(() => {
    const map = new Map<string, { assigned: boolean; due: boolean }>();
    for (const task of tasks) {
      if (task.assignedDate) {
        const cur = map.get(task.assignedDate) ?? { assigned: false, due: false };
        map.set(task.assignedDate, { ...cur, assigned: true });
      }
      if (task.dueDate) {
        const cur = map.get(task.dueDate) ?? { assigned: false, due: false };
        map.set(task.dueDate, { ...cur, due: true });
      }
    }
    return map;
  }, [tasks]);

  const calendarCells = useMemo(() => {
    const firstDayWeekday = new Date(viewYear, viewMonth, 1).getDay();
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    const cells: Array<{ day: number | null; dateKey: string | null }> = [];

    for (let i = 0; i < firstDayWeekday; i += 1) {
      cells.push({ day: null, dateKey: null });
    }
    for (let d = 1; d <= daysInMonth; d += 1) {
      cells.push({ day: d, dateKey: buildDateKey(viewYear, viewMonth, d) });
    }
    while (cells.length % 7 !== 0) {
      cells.push({ day: null, dateKey: null });
    }
    return cells;
  }, [viewYear, viewMonth]);

  const selectedDayTasks = useMemo(() => {
    return tasks
      .filter(
        (t) =>
          t.assignedDate === selectedDateKey || t.dueDate === selectedDateKey
      )
      .sort((a, b) => {
        const aDue = a.dueDate === selectedDateKey ? 0 : 1;
        const bDue = b.dueDate === selectedDateKey ? 0 : 1;
        return aDue - bDue;
      });
  }, [tasks, selectedDateKey]);

  const goPrevMonth = () => {
    if (viewMonth === 0) {
      setViewYear((y) => y - 1);
      setViewMonth(11);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const goNextMonth = () => {
    if (viewMonth === 11) {
      setViewYear((y) => y + 1);
      setViewMonth(0);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const goToday = () => {
    const now = new Date();
    setViewYear(now.getFullYear());
    setViewMonth(now.getMonth());
    onSelectDateKey(todayKey);
  };

  const isViewingCurrentMonth =
    viewYear === new Date().getFullYear() &&
    viewMonth === new Date().getMonth();

  return (
    <div className="grid grid-cols-1 md:grid-cols-12 gap-4 md:gap-5 lg:gap-6 items-start">
      {/* Calendar Card */}
      <section className="md:col-span-7 benchama-card animate-benchama-card px-4 py-5 sm:px-5 sm:py-6">
        <div className="flex items-center justify-between gap-2 mb-4 px-1">
          <button
            type="button"
            onClick={goPrevMonth}
            aria-label="เดือนก่อนหน้า"
            className="w-10 h-10 rounded-full hover:bg-[#eff5ff] flex items-center justify-center text-[#313538] transition-colors cursor-pointer"
          >
            <ChevronLeft className="w-5 h-5" strokeWidth={2.4} />
          </button>

          <div className="flex items-center gap-2 min-w-0">
            <h2 className="text-[17px] sm:text-[18px] font-bold text-[#2b3036] whitespace-nowrap">
              {formatMonthYearThai(viewYear, viewMonth)}
            </h2>
            {!isViewingCurrentMonth && (
              <button
                type="button"
                onClick={goToday}
                className="text-[12.5px] font-medium text-[#1477ff] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
              >
                วันนี้
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={goNextMonth}
            aria-label="เดือนถัดไป"
            className="w-10 h-10 rounded-full hover:bg-[#eff5ff] flex items-center justify-center text-[#313538] transition-colors cursor-pointer"
          >
            <ChevronRight className="w-5 h-5" strokeWidth={2.4} />
          </button>
        </div>

        {/* Weekday headers */}
        <div className="grid grid-cols-7 text-center mb-1.5">
          {THAI_WEEKDAYS.map((dayName, idx) => (
            <div
              key={dayName}
              className={`text-[12.5px] font-semibold py-1 ${
                idx === 0
                  ? 'text-[#c24141]'
                  : idx === 6
                    ? 'text-[#4c6ef5]'
                    : 'text-[#6d7e91]'
              }`}
            >
              {dayName}
            </div>
          ))}
        </div>

        {/* Day grid */}
        <div className="grid grid-cols-7 gap-y-1 text-center">
          {calendarCells.map((cell, idx) => {
            if (!cell.day || !cell.dateKey) {
              return <div key={`empty-${idx}`} className="h-[46px]" />;
            }

            const markers = dateMarkers.get(cell.dateKey);
            const isSelected = cell.dateKey === selectedDateKey;
            const isToday = cell.dateKey === todayKey;

            return (
              <button
                key={cell.dateKey}
                type="button"
                onClick={() => onSelectDateKey(cell.dateKey!)}
                aria-pressed={isSelected}
                aria-label={`${formatThaiDateFromKey(cell.dateKey, 'full')}${
                  markers?.assigned ? ' มีวันสั่งงาน' : ''
                }${markers?.due ? ' มีกำหนดส่งงาน' : ''}`}
                className={`h-[46px] mx-auto w-[44px] rounded-full flex flex-col items-center justify-center gap-0.5 transition-all duration-150 active:scale-[0.93] cursor-pointer tabular-nums ${
                  isSelected
                    ? 'bg-[var(--app-accent-soft)] text-white font-bold shadow-[0_3px_10px_var(--app-accent-shadow)]'
                    : isToday
                      ? 'bg-[var(--app-accent-tint)] text-[var(--app-accent)] font-bold ring-1.5 ring-[var(--app-accent-ring)]'
                      : 'text-[#2e343a] hover:bg-[#f2f6fb] font-medium'
                }`}
              >
                <span className="text-[14.5px] leading-none">{cell.day}</span>
                <span className="h-[6px] flex items-center justify-center gap-1">
                  {markers?.assigned && (
                    <span
                      className={`w-[5px] h-[5px] rounded-full ${
                        isSelected ? 'bg-white' : 'bg-[#1477ff]'
                      }`}
                    />
                  )}
                  {markers?.due && (
                    <span
                      className={`w-[5px] h-[5px] rounded-full ${
                        isSelected ? 'bg-[#fff3cd]' : 'bg-[#f59e0b]'
                      }`}
                    />
                  )}
                </span>
              </button>
            );
          })}
        </div>

        {/* Clean legend */}
        <div className="mt-4 pt-3.5 border-t border-slate-100 flex items-center justify-center gap-5 text-[12.5px] text-[#5c6d80]">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-[7px] h-[7px] rounded-full bg-[#1477ff]" />
            <span>สั่งงาน</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-[7px] h-[7px] rounded-full bg-[#f59e0b]" />
            <span>กำหนดส่ง</span>
          </span>
        </div>
      </section>

      {/* Selected Day Agenda */}
      <section className="md:col-span-5 benchama-card animate-benchama-card px-5 py-5 sm:px-6 sm:py-5">
        <div className="flex items-center justify-between gap-3 mb-4">
          <h3 className="text-[16px] sm:text-[17px] font-bold text-[#2b3036] min-w-0 truncate">
            {formatThaiDateFromKey(selectedDateKey, 'full')}
          </h3>
          <button
            type="button"
            onClick={() => onQuickAddForDate(selectedDateKey)}
            className="text-[13.5px] font-medium text-[#1477ff] hover:underline inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4" strokeWidth={2.5} />
            <span>เพิ่มงาน</span>
          </button>
        </div>

        {selectedDayTasks.length === 0 ? (
          <p className="py-5 text-center text-[14.5px] text-[#6d7e91]">
            ไม่มีวันสั่งงานหรือกำหนดส่งงานในวันนี้
          </p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {selectedDayTasks.map((task) => {
              const isAssignedToday = task.assignedDate === selectedDateKey;
              const isDueToday = task.dueDate === selectedDateKey;
              const isDoneByMe = task.completions.some(
                (c) => c.accountId === currentAccountId
              );
              const creator = accountsMap.get(task.createdByAccountId);
              const creatorName =
                creator?.profile.displayName || creator?.handle || 'ผู้ใช้';

              return (
                <li key={task.id} className="py-3.5 first:pt-1 last:pb-1">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      {(isDueToday || isAssignedToday || task.subject.trim()) && (
                        <p className="text-[12.5px] font-medium text-[#5f7690]">
                          {isDueToday && (
                            <span className="text-[#c27803] font-semibold">
                              กำหนดส่ง
                            </span>
                          )}
                          {isDueToday && isAssignedToday && (
                            <span aria-hidden="true"> · </span>
                          )}
                          {isAssignedToday && (
                            <span className="text-[#1477ff] font-semibold">
                              สั่งงาน
                            </span>
                          )}
                          {task.subject.trim() && (
                            <>
                              {(isDueToday || isAssignedToday) && (
                                <span aria-hidden="true"> · </span>
                              )}
                              <span>{task.subject}</span>
                            </>
                          )}
                        </p>
                      )}
                      <p className="mt-0.5 text-[16px] font-bold text-[#2b3036] break-words">
                        {task.title}
                      </p>
                      <p className="mt-0.5 text-[12.5px] text-[#7c8c9e] flex flex-wrap items-center gap-x-1">
                        <span>โดย</span>
                        <button
                          type="button"
                          onClick={() => openProfile(task.createdByAccountId)}
                          className="font-medium text-[#5f7690] hover:text-[var(--app-accent)] hover:underline cursor-pointer inline-flex items-center gap-1"
                        >
                          <span>{creatorName}</span>
                          <VerifiedBadge
                            handle={accountsMap.get(task.createdByAccountId)?.handle}
                            className="w-[13px] h-[13px]"
                          />
                        </button>
                        {task.isPublic && (
                          <span
                            title="สาธารณะ"
                            aria-label="สาธารณะ"
                            className="inline-flex items-center gap-0.5 text-[11.5px] font-medium text-[#047857]"
                          >
                            <Globe className="w-3.5 h-3.5" />
                          </span>
                        )}
                        {task.assignedDate && !isAssignedToday && (
                          <> · สั่ง {formatThaiDateFromKey(task.assignedDate)}</>
                        )}
                        {task.dueDate && !isDueToday && (
                          <> · ส่ง {formatThaiDateFromKey(task.dueDate)}</>
                        )}
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => onToggleDone(task.id)}
                      aria-label={isDoneByMe ? 'ยกเลิกทำแล้ว' : 'ติ๊กว่าทำแล้ว'}
                      aria-pressed={isDoneByMe}
                      className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
                        isDoneByMe
                          ? 'bg-[#16a34a] text-white'
                          : 'bg-[#eef5ff] text-[#1477ff] hover:bg-[#e1eeff]'
                      }`}
                    >
                      <Check className="w-4 h-4" strokeWidth={2.8} />
                    </button>
                  </div>

                  <div className="mt-2">
                    <button
                      type="button"
                      onClick={() => onInspectCompletions(task.id)}
                      className="inline-flex items-center gap-1.5 text-[12.5px] font-medium text-[#5c6d80] hover:text-[#1477ff] transition-colors cursor-pointer tabular-nums"
                    >
                      <Users className="w-3.5 h-3.5" />
                      <span>ทำแล้ว {task.completions.length} คน</span>
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
