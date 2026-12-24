import { useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  AlertCircle,
  Check,
  ImagePlus,
  MoreHorizontal,
  Pencil,
  Plus,
  Trash2,
  User,
  Users,
  X,
} from 'lucide-react';
import { ViewportPortal } from './ViewportPortal';
import {
  listAllAccounts,
  resizeImageFileToDataUrl,
  subscribeAccountsUpdated,
  type BenchamaAccount,
} from '../lib/benchamaAuth';
import {
  createTask,
  deleteTask,
  formatThaiDateFromKey,
  formatThaiDateTimeShort,
  getTodayDateKey,
  listTasks,
  toggleTaskCompletion,
  toggleTaskReaction,
  updateTask,
  type TaskItem,
} from '../lib/benchamaData';
import { DATA_EVENTS } from '../lib/benchamaEvents';
import { DiscussionFeedView } from './DiscussionFeedView';
import { EmojiReactionControl } from './EmojiReactionBar';
import { PullToRefresh } from './PullToRefresh';
import { TaskCalendarView } from './TaskCalendarView';

interface TaskFeedTabProps {
  account: BenchamaAccount;
}

type FeedSubTab = 'list' | 'calendar' | 'discussion';

export function TaskFeedTab({ account }: TaskFeedTabProps) {
  const [subTab, setSubTab] = useState<FeedSubTab>('list');
  const [selectedDateKey, setSelectedDateKey] = useState<string>(() =>
    getTodayDateKey()
  );
  const [tasks, setTasks] = useState<TaskItem[]>(() => listTasks());
  const [accountsVersion, setAccountsVersion] = useState(0);
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [editingTaskId, setEditingTaskId] = useState<string | null>(null);
  const [openMenuTaskId, setOpenMenuTaskId] = useState<string | null>(null);
  const [isComposePostOpen, setIsComposePostOpen] = useState(false);
  const [inspectTaskId, setInspectTaskId] = useState<string | null>(null);
  const [lightboxImage, setLightboxImage] = useState<string | null>(null);

  const [title, setTitle] = useState('');
  const [subject, setSubject] = useState('');
  const [description, setDescription] = useState('');
  const [assignedDate, setAssignedDate] = useState(() => getTodayDateKey());
  const [dueDate, setDueDate] = useState('');
  const [taskImage, setTaskImage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const taskImageInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const onTasks = () => setTasks(listTasks());
    window.addEventListener(DATA_EVENTS.tasks, onTasks);
    const unsubAcc = subscribeAccountsUpdated(() => {
      setAccountsVersion((v) => v + 1);
    });
    return () => {
      window.removeEventListener(DATA_EVENTS.tasks, onTasks);
      unsubAcc();
    };
  }, []);

  const accountsMap = useMemo(() => {
    const map = new Map<string, BenchamaAccount>();
    for (const acc of listAllAccounts()) {
      map.set(acc.id, acc);
    }
    return map;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tasks, accountsVersion, isAddOpen, isComposePostOpen, inspectTaskId, account]);

  const inspectedTask = useMemo(
    () => tasks.find((t) => t.id === inspectTaskId) ?? null,
    [tasks, inspectTaskId]
  );

  const openAddModal = (presetAssignedDate?: string) => {
    setEditingTaskId(null);
    setTitle('');
    setSubject('');
    setDescription('');
    setAssignedDate(presetAssignedDate || getTodayDateKey());
    setDueDate('');
    setTaskImage(null);
    setError(null);
    setIsAddOpen(true);
  };

  const openEditModal = (task: TaskItem) => {
    setOpenMenuTaskId(null);
    setEditingTaskId(task.id);
    setTitle(task.title);
    setSubject(task.subject);
    setDescription(task.description);
    setAssignedDate(task.assignedDate);
    setDueDate(task.dueDate || '');
    setTaskImage(task.imageDataUrl ?? null);
    setError(null);
    setIsAddOpen(true);
  };

  const handleTaskImagePick = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    try {
      const dataUrl = await resizeImageFileToDataUrl(file, 760, 0.78);
      setTaskImage(dataUrl);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ไม่สามารถอัปโหลดรูปภาพได้');
    } finally {
      e.target.value = '';
    }
  };

  const handleSaveTask = (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    if (editingTaskId) {
      const res = updateTask({
        taskId: editingTaskId,
        accountId: account.id,
        title,
        subject,
        description,
        assignedDate,
        dueDate,
      });
      if (!res.ok) {
        setError(res.error);
        return;
      }
      setTasks(res.tasks);
      setEditingTaskId(null);
      setIsAddOpen(false);
      return;
    }

    const res = createTask({
      title,
      subject,
      description,
      assignedDate,
      dueDate,
      imageDataUrl: taskImage,
      createdByAccountId: account.id,
    });

    if (!res.ok) {
      setError(res.error);
      return;
    }

    setTasks(listTasks());
    setIsAddOpen(false);
  };

  const handleToggleDone = (taskId: string) => {
    setTasks(toggleTaskCompletion(taskId, account.id));
  };

  const handleTaskReact = (taskId: string, emoji: string) => {
    setTasks(toggleTaskReaction(taskId, account.id, emoji));
  };

  const handleDeleteTask = (taskId: string) => {
    setOpenMenuTaskId(null);
    setTasks(deleteTask(taskId, account.id));
    if (inspectTaskId === taskId) {
      setInspectTaskId(null);
    }
  };

  const handlePullRefresh = () => {
    setTasks(listTasks());
    setAccountsVersion((v) => v + 1);
    window.dispatchEvent(new CustomEvent(DATA_EVENTS.posts));
  };

  return (
    <PullToRefresh onRefresh={handlePullRefresh}>
      <div className="w-full max-w-[460px] md:max-w-[700px] lg:max-w-[780px] mx-auto px-5 sm:px-6 md:px-8 pt-12 sm:pt-14 pb-28">
      {/* Header */}
      <header className="flex items-center justify-between gap-4 mb-5">
        <div className="min-w-0">
          <h1 className="text-[28px] sm:text-[30px] leading-tight font-bold tracking-[-0.02em] text-[#222831]">
            ฟีดงาน
          </h1>
          <p className="text-[14.5px] text-[#5c6d80] mt-0.5 tabular-nums">
            {subTab === 'discussion'
              ? 'พูดคุย แชร์รูป ไฟล์ และชิ้นงาน'
              : `ทั้งหมด ${tasks.length} งาน`}
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            if (subTab === 'discussion') {
              setIsComposePostOpen(true);
            } else {
              openAddModal(subTab === 'calendar' ? selectedDateKey : undefined);
            }
          }}
          aria-label={subTab === 'discussion' ? 'โพสต์พูดคุยใหม่' : 'เพิ่มงานใหม่'}
          className="benchama-primary-btn w-[48px] h-[48px] flex items-center justify-center shrink-0 cursor-pointer"
        >
          <Plus className="w-6 h-6" strokeWidth={2.5} />
        </button>
      </header>

      {/* Segmented pill toggle: งาน | ปฏิทิน | พูดคุย */}
      <div
        role="tablist"
        aria-label="สลับมุมมองงาน ปฏิทิน และพูดคุย"
        className="relative grid grid-cols-3 p-1.5 rounded-full bg-[#e5ebf1] mb-5 select-none"
      >
        <span
          aria-hidden="true"
          className={`pointer-events-none absolute top-1.5 bottom-1.5 left-1.5 w-[calc((100%-12px)/3)] rounded-full bg-[var(--app-accent-soft)] shadow-[0_3px_10px_var(--app-accent-shadow)] transition-transform duration-[440ms] ease-[cubic-bezier(0.22,1.3,0.36,1)] ${
            subTab === 'calendar'
              ? 'translate-x-full'
              : subTab === 'discussion'
                ? 'translate-x-[200%]'
                : 'translate-x-0'
          }`}
        />
        <button
          type="button"
          role="tab"
          aria-selected={subTab === 'list'}
          onClick={() => setSubTab('list')}
          className={`relative z-10 h-[42px] rounded-full text-[15px] font-semibold transition-colors duration-150 whitespace-nowrap cursor-pointer ${
            subTab === 'list' ? 'text-white' : 'text-[#313538] hover:text-[var(--app-accent)]'
          }`}
        >
          งาน
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={subTab === 'calendar'}
          onClick={() => setSubTab('calendar')}
          className={`relative z-10 h-[42px] rounded-full text-[15px] font-semibold transition-colors duration-150 whitespace-nowrap cursor-pointer ${
            subTab === 'calendar' ? 'text-white' : 'text-[#313538] hover:text-[var(--app-accent)]'
          }`}
        >
          ปฏิทิน
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={subTab === 'discussion'}
          onClick={() => setSubTab('discussion')}
          className={`relative z-10 h-[42px] rounded-full text-[15px] font-semibold transition-colors duration-150 whitespace-nowrap cursor-pointer ${
            subTab === 'discussion' ? 'text-white' : 'text-[#313538] hover:text-[var(--app-accent)]'
          }`}
        >
          พูดคุย
        </button>
      </div>

      {/* Discussion, Calendar, or Task List */}
      {subTab === 'discussion' ? (
        <DiscussionFeedView
          account={account}
          accountsMap={accountsMap}
          tasks={tasks}
          isComposeOpen={isComposePostOpen}
          onOpenCompose={() => setIsComposePostOpen(true)}
          onCloseCompose={() => setIsComposePostOpen(false)}
        />
      ) : subTab === 'calendar' ? (
        <TaskCalendarView
          tasks={tasks}
          currentAccountId={account.id}
          accountsMap={accountsMap}
          selectedDateKey={selectedDateKey}
          onSelectDateKey={setSelectedDateKey}
          onToggleDone={handleToggleDone}
          onInspectCompletions={setInspectTaskId}
          onQuickAddForDate={(dateKey) => openAddModal(dateKey)}
        />
      ) : tasks.length === 0 ? (
        <section className="benchama-card animate-benchama-card px-6 py-10 text-center">
          <p className="text-[17px] font-semibold text-[#313538]">
            ยังไม่มีงานในฟีด
          </p>
          <button
            type="button"
            onClick={() => openAddModal()}
            className="mt-5 benchama-primary-btn h-[42px] px-6 text-[14.5px] font-medium inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-4 h-4" strokeWidth={2.5} />
            <span>เพิ่มงานแรก</span>
          </button>
        </section>
      ) : (
        <div className="space-y-4">
          {tasks.map((task) => {
            const creator = accountsMap.get(task.createdByAccountId);
            const creatorName =
              creator?.profile.displayName || creator?.handle || 'ผู้ใช้';
            const isDoneByMe = task.completions.some(
              (c) => c.accountId === account.id
            );
            const isOwner = task.createdByAccountId === account.id;
            const previewCompletions = task.completions.slice(0, 3);

            return (
              <article
                key={task.id}
                className="benchama-card animate-benchama-card px-5 py-5 sm:px-6 sm:py-5"
              >
                {/* Author avatar + name + soft blue subject & due-date tags */}
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3 min-w-0 flex-1">
                    <div className="w-11 h-11 rounded-full bg-[#e8edf2] border border-[#d3dce6] flex items-center justify-center overflow-hidden shrink-0">
                      {creator?.profile.avatarDataUrl ? (
                        <img
                          src={creator.profile.avatarDataUrl}
                          alt={creatorName}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <User className="w-5 h-5 text-[#5c6d80]" />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-[15px] font-semibold text-[#7c8c9e] truncate leading-snug">
                        {creatorName}
                      </p>
                      <div className="mt-1 flex flex-wrap items-center gap-1.5">
                        <span className="px-3 py-0.5 rounded-full bg-[#dceeff] text-[#1e3a5f] text-[13px] font-medium">
                          {task.subject}
                        </span>
                        <span className="px-3 py-0.5 rounded-full bg-[#dceeff] text-[#1e3a5f] text-[13px] font-medium tabular-nums">
                          {task.dueDate
                            ? formatThaiDateFromKey(task.dueDate)
                            : 'ไม่มีกำหนดส่ง'}
                        </span>
                      </div>
                    </div>
                  </div>

                  {isOwner && (
                    <div className="relative shrink-0">
                      <button
                        type="button"
                        onClick={() =>
                          setOpenMenuTaskId((prev) =>
                            prev === task.id ? null : task.id
                          )
                        }
                        aria-label={`จัดการงาน ${task.title}`}
                        aria-expanded={openMenuTaskId === task.id}
                        className="w-9 h-9 -mr-1.5 -mt-1 rounded-full flex items-center justify-center text-[#8492a2] hover:text-[#2b3036] hover:bg-slate-100 transition-colors cursor-pointer"
                      >
                        <MoreHorizontal className="w-[19px] h-[19px]" />
                      </button>

                      {openMenuTaskId === task.id && (
                        <>
                          <div
                            className="fixed inset-0 z-30"
                            onClick={() => setOpenMenuTaskId(null)}
                          />
                          <div
                            role="menu"
                            className="absolute right-0 top-9 z-40 min-w-[144px] rounded-2xl bg-white border border-slate-100 shadow-[0_12px_30px_rgba(15,23,42,0.14)] p-1.5 space-y-0.5"
                          >
                            <button
                              type="button"
                              role="menuitem"
                              onClick={() => openEditModal(task)}
                              className="w-full h-9 px-3 rounded-xl flex items-center gap-2 text-[13.5px] font-medium text-[#2b3036] hover:bg-[#f2f7ff] transition-colors cursor-pointer"
                            >
                              <Pencil className="w-4 h-4 text-[#5f7690]" />
                              <span>แก้ไข</span>
                            </button>
                            <button
                              type="button"
                              role="menuitem"
                              onClick={() => handleDeleteTask(task.id)}
                              className="w-full h-9 px-3 rounded-xl flex items-center gap-2 text-[13.5px] font-medium text-[#b42318] hover:bg-[#fff1f2] transition-colors cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
                              <span>ลบทิ้ง</span>
                            </button>
                          </div>
                        </>
                      )}
                    </div>
                  )}
                </div>

                <h2 className="mt-3.5 text-[18px] leading-snug font-bold text-[#2b3036] break-words">
                  {task.title}
                </h2>

                {task.description && (
                  <p className="mt-1.5 text-[14.5px] leading-relaxed text-[#4b5b6c] whitespace-pre-wrap break-words">
                    {task.description}
                  </p>
                )}

                {task.imageDataUrl && (
                  <button
                    type="button"
                    onClick={() => setLightboxImage(task.imageDataUrl ?? null)}
                    className="mt-3 block w-full overflow-hidden rounded-2xl bg-[#f4f7fb] cursor-pointer"
                  >
                    <img
                      src={task.imageDataUrl}
                      alt={`รูปภาพประกอบงาน ${task.title}`}
                      className="w-full max-h-[260px] object-cover hover:scale-[1.01] transition-transform"
                    />
                  </button>
                )}

                <p className="mt-2.5 text-[12.5px] text-[#6e7e91] tabular-nums">
                  <span>สั่งงาน {formatThaiDateFromKey(task.assignedDate)}</span>
                  <span aria-hidden="true"> · </span>
                  <span>เพิ่มเมื่อ {formatThaiDateTimeShort(task.createdAt)}</span>
                  {task.editedAt && (
                    <span className="text-[#8492a2]"> (แก้ไขแล้ว)</span>
                  )}
                </p>

                {/* Single footer row matching design: tick done + emoji button | completed count */}
                <div className="mt-4 pt-3.5 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2.5">
                  <div className="flex items-center gap-2 min-w-0 flex-wrap">
                    <button
                      type="button"
                      onClick={() => handleToggleDone(task.id)}
                      aria-pressed={isDoneByMe}
                      className={`h-[40px] px-4 rounded-full text-[14px] font-medium inline-flex items-center gap-2 transition-all duration-150 active:scale-[0.97] whitespace-nowrap shrink-0 cursor-pointer ${
                        isDoneByMe
                          ? 'bg-[#16a34a] text-white shadow-[0_3px_10px_rgba(22,163,74,0.25)]'
                          : 'bg-[#eef5ff] hover:bg-[#e1eeff] text-[#1477ff]'
                      }`}
                    >
                      <span
                        className={`w-5 h-5 rounded-full flex items-center justify-center ${
                          isDoneByMe
                            ? 'bg-white/25'
                            : 'border-[2px] border-[#1477ff]/60'
                        }`}
                      >
                        {isDoneByMe && <Check className="w-3.5 h-3.5" strokeWidth={3} />}
                      </span>
                      <span>{isDoneByMe ? 'ทำแล้ว' : 'ติ๊กว่าทำแล้ว'}</span>
                    </button>

                    <EmojiReactionControl
                      currentAccountId={account.id}
                      reactions={task.reactions}
                      accountsMap={accountsMap}
                      onReact={(emoji) => handleTaskReact(task.id, emoji)}
                    />
                  </div>

                  <button
                    type="button"
                    onClick={() => setInspectTaskId(task.id)}
                    className="h-[40px] px-2.5 rounded-full hover:bg-slate-100 inline-flex items-center gap-1.5 text-[13.5px] font-medium text-[#4e6073] transition-colors whitespace-nowrap shrink-0 cursor-pointer tabular-nums"
                  >
                    {previewCompletions.length > 0 ? (
                      <span className="flex -space-x-2">
                        {previewCompletions.map((c) => {
                          const user = accountsMap.get(c.accountId);
                          return (
                            <span
                              key={c.accountId}
                              className="w-6 h-6 rounded-full bg-[#eef5ff] border-2 border-white flex items-center justify-center overflow-hidden shrink-0"
                            >
                              {user?.profile.avatarDataUrl ? (
                                <img
                                  src={user.profile.avatarDataUrl}
                                  alt={user.profile.displayName || user.handle}
                                  className="w-full h-full object-cover"
                                />
                              ) : (
                                <User className="w-3.5 h-3.5 text-[#5a9fff]" />
                              )}
                            </span>
                          );
                        })}
                      </span>
                    ) : (
                      <Users className="w-4 h-4 text-[#7c8c9e]" />
                    )}
                    <span>ทำแล้ว {task.completions.length} คน</span>
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Add Task Modal */}
      {isAddOpen && (
        <ViewportPortal lockScroll>
          <div
            className="fixed inset-0 z-50 bg-slate-900/35 backdrop-blur-[2px] flex items-center justify-center p-4 sm:p-6 overflow-y-auto"
            role="dialog"
            aria-modal="true"
            aria-labelledby="add-task-title"
            onClick={() => setIsAddOpen(false)}
          >
            <div
              className="benchama-card animate-benchama-modal my-auto w-full max-w-[420px] max-h-[calc(100dvh-2rem)] sm:max-h-[calc(100dvh-3rem)] overflow-y-auto p-6 sm:p-7"
              onClick={(e) => e.stopPropagation()}
            >
            <div className="flex items-center justify-between gap-3 mb-5">
              <h2
                id="add-task-title"
                className="text-[20px] font-bold text-[#313538]"
              >
                {editingTaskId ? 'แก้ไขรายละเอียดงาน' : 'เพิ่มงานใหม่'}
              </h2>
              <button
                type="button"
                onClick={() => setIsAddOpen(false)}
                aria-label="ปิดหน้าต่าง"
                className="w-9 h-9 rounded-full hover:bg-slate-100 flex items-center justify-center text-[#5f7690] transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {error && (
              <div
                role="alert"
                className="mb-4 flex items-start gap-2 rounded-2xl bg-[#fff1f2] px-4 py-3 text-[13.5px] text-[#b42318]"
              >
                <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <form onSubmit={handleSaveTask} noValidate className="space-y-4">
              <div>
                <label
                  htmlFor="task-title"
                  className="block text-[14px] font-medium text-[#313538] mb-1.5 pl-2"
                >
                  ชื่องาน
                </label>
                <input
                  id="task-title"
                  type="text"
                  maxLength={120}
                  autoFocus
                  value={title}
                  onChange={(e) => {
                    setTitle(e.target.value);
                    if (error) setError(null);
                  }}
                  placeholder="เช่น แบบฝึกหัดบทที่ 4"
                  className="benchama-input w-full h-[48px] px-5 text-[15px]"
                />
              </div>

              <div>
                <label
                  htmlFor="task-subject"
                  className="block text-[14px] font-medium text-[#313538] mb-1.5 pl-2"
                >
                  รายวิชา
                </label>
                <input
                  id="task-subject"
                  type="text"
                  maxLength={80}
                  value={subject}
                  onChange={(e) => {
                    setSubject(e.target.value);
                    if (error) setError(null);
                  }}
                  placeholder="เช่น คณิตศาสตร์"
                  className="benchama-input w-full h-[48px] px-5 text-[15px]"
                />
              </div>

              <div>
                <label
                  htmlFor="task-description"
                  className="block text-[14px] font-medium text-[#313538] mb-1.5 pl-2"
                >
                  คำอธิบาย
                </label>
                <textarea
                  id="task-description"
                  rows={3}
                  maxLength={600}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="รายละเอียดงาน กำหนดส่ง หรือหมายเหตุเพิ่มเติม"
                  className="w-full rounded-[20px] bg-[#e8edf2] px-5 py-3 text-[15px] text-[#24292f] placeholder:text-[#8492a2] resize-none focus:outline-none focus:bg-[#eef3f7] focus:ring-[2.5px] focus:ring-[#1477ff]/35 transition-colors"
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div className="min-w-0">
                  <label
                    htmlFor="task-assigned-date"
                    className="block text-[13px] sm:text-[13.5px] font-medium text-[#313538] mb-1.5 pl-1.5 truncate"
                  >
                    วันที่สั่งงาน
                  </label>
                  <input
                    id="task-assigned-date"
                    type="date"
                    value={assignedDate}
                    onChange={(e) => {
                      setAssignedDate(e.target.value);
                      if (error) setError(null);
                    }}
                    className="benchama-input block w-full min-w-0 max-w-full box-border h-[44px] sm:h-[46px] px-2.5 sm:px-3.5 text-[12.5px] sm:text-[14px] tabular-nums appearance-none"
                  />
                </div>

                <div className="min-w-0">
                  <label
                    htmlFor="task-due-date"
                    className="block text-[13px] sm:text-[13.5px] font-medium text-[#313538] mb-1.5 pl-1.5 truncate"
                  >
                    กำหนดส่ง
                  </label>
                  <input
                    id="task-due-date"
                    type="date"
                    min={assignedDate || undefined}
                    value={dueDate}
                    onChange={(e) => {
                      setDueDate(e.target.value);
                      if (error) setError(null);
                    }}
                    className="benchama-input block w-full min-w-0 max-w-full box-border h-[44px] sm:h-[46px] px-2.5 sm:px-3.5 text-[12.5px] sm:text-[14px] tabular-nums appearance-none"
                  />
                </div>
              </div>

              {/* Optional Task Image Upload (create only) */}
              {!editingTaskId && (
                <div>
                  <p className="block text-[13.5px] font-medium text-[#313538] mb-1.5 pl-2">
                    รูปภาพประกอบ (ไม่บังคับ)
                  </p>
                  {taskImage ? (
                    <div className="relative overflow-hidden rounded-2xl bg-[#f4f7fb]">
                      <img
                        src={taskImage}
                        alt="ตัวอย่างรูปภาพงาน"
                        className="w-full max-h-[180px] object-cover"
                      />
                      <button
                        type="button"
                        onClick={() => setTaskImage(null)}
                        aria-label="ลบรูปภาพ"
                        className="absolute top-2 right-2 w-8 h-8 rounded-full bg-black/55 hover:bg-black/75 text-white flex items-center justify-center cursor-pointer"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => taskImageInputRef.current?.click()}
                      className="w-full h-[46px] px-4 rounded-full bg-[#f4f7fb] hover:bg-[#e8eff7] text-[14px] font-medium text-[#313538] inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
                    >
                      <ImagePlus className="w-4 h-4 text-[var(--app-accent)]" />
                      <span>อัปโหลดรูปภาพก่อนโพสต์</span>
                    </button>
                  )}
                  <input
                    ref={taskImageInputRef}
                    type="file"
                    accept="image/*"
                    onChange={handleTaskImagePick}
                    className="hidden"
                  />
                </div>
              )}

              <div className="pt-2 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setIsAddOpen(false)}
                  className="h-[42px] px-5 rounded-full text-[14.5px] font-medium text-[#5f7690] hover:bg-slate-100 transition-colors cursor-pointer"
                >
                  ยกเลิก
                </button>
                <button
                  type="submit"
                  className="benchama-primary-btn h-[42px] px-6 text-[14.5px] font-medium cursor-pointer"
                >
                  {editingTaskId ? 'บันทึกการแก้ไข' : 'เพิ่มงาน'}
                </button>
              </div>
            </form>
            </div>
          </div>
        </ViewportPortal>
      )}

      {/* Completion List Modal ("ใครกดติ๊กว่าทำแล้วบ้าง") */}
      {inspectedTask && (
        <ViewportPortal lockScroll>
          <div
            className="fixed inset-0 z-50 bg-slate-900/35 backdrop-blur-[2px] flex items-center justify-center p-4 sm:p-6 overflow-y-auto"
            role="dialog"
            aria-modal="true"
            aria-labelledby="task-completions-title"
            onClick={() => setInspectTaskId(null)}
          >
            <div
              className="benchama-card animate-benchama-modal my-auto w-full max-w-[400px] p-6 sm:p-7 max-h-[calc(100dvh-2rem)] sm:max-h-[calc(100dvh-3rem)] flex flex-col"
              onClick={(e) => e.stopPropagation()}
            >
            <div className="flex items-start justify-between gap-3 mb-4">
              <div className="min-w-0">
                <h2
                  id="task-completions-title"
                  className="text-[19px] font-bold text-[#313538]"
                >
                  คนที่ทำเสร็จแล้ว ({inspectedTask.completions.length})
                </h2>
                <p className="text-[13.5px] text-[#607286] truncate mt-0.5">
                  {inspectedTask.title}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setInspectTaskId(null)}
                aria-label="ปิดหน้าต่าง"
                className="w-9 h-9 rounded-full hover:bg-slate-100 flex items-center justify-center text-[#5f7690] transition-colors shrink-0 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {inspectedTask.completions.length === 0 ? (
              <div className="py-8 text-center">
                <p className="text-[15px] text-[#607286]">
                  ยังไม่มีใครกดติ๊กว่าทำเสร็จ
                </p>
              </div>
            ) : (
              <ul className="divide-y divide-slate-100 overflow-y-auto pr-1">
                {inspectedTask.completions.map((entry) => {
                  const user = accountsMap.get(entry.accountId);
                  const name = user?.profile.displayName || user?.handle || 'ผู้ใช้';
                  const handle = user?.handle ?? '';
                  return (
                    <li
                      key={entry.accountId}
                      className="py-3 flex items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-10 h-10 rounded-full bg-[#eef5ff] border-2 border-[#c8dfff] flex items-center justify-center overflow-hidden shrink-0">
                          {user?.profile.avatarDataUrl ? (
                            <img
                              src={user.profile.avatarDataUrl}
                              alt={name}
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <User className="w-5 h-5 text-[#5a9fff]" />
                          )}
                        </div>
                        <div className="min-w-0">
                          <p className="text-[15px] font-semibold text-[#313538] truncate">
                            {name}
                            {entry.accountId === account.id && (
                              <span className="text-[12.5px] font-normal text-[#607286]">
                                {' '}
                                (คุณ)
                              </span>
                            )}
                          </p>
                          {handle && (
                            <p className="text-[13px] text-[#6d7e91] truncate">
                              @{handle}
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="text-right shrink-0">
                        <span className="inline-flex items-center gap-1 text-[12.5px] font-medium text-[#15803d]">
                          <Check className="w-3.5 h-3.5" strokeWidth={2.8} />
                          ทำแล้ว
                        </span>
                        <p className="text-[11.5px] text-[#7c8c9e] tabular-nums">
                          {formatThaiDateTimeShort(entry.completedAt)}
                        </p>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}

            <div className="mt-5 pt-3 border-t border-slate-100 flex justify-end">
              <button
                type="button"
                onClick={() => setInspectTaskId(null)}
                className="benchama-primary-btn h-[40px] px-6 text-[14px] font-medium cursor-pointer"
              >
                ปิด
              </button>
              </div>
            </div>
          </div>
        </ViewportPortal>
      )}
      {/* Full Task Image Lightbox */}
      {lightboxImage && (
        <ViewportPortal lockScroll>
          <div
            className="fixed inset-0 z-[70] bg-black/80 backdrop-blur-[2px] flex items-center justify-center p-4"
            role="dialog"
            aria-modal="true"
            onClick={() => setLightboxImage(null)}
          >
            <button
              type="button"
              onClick={() => setLightboxImage(null)}
              aria-label="ปิดรูปภาพ"
              className="absolute top-4 right-4 w-10 h-10 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
            <img
              src={lightboxImage}
              alt="รูปภาพขนาดเต็ม"
              onClick={(e) => e.stopPropagation()}
              className="max-w-full max-h-[86vh] rounded-2xl object-contain"
            />
          </div>
        </ViewportPortal>
      )}
      </div>
    </PullToRefresh>
  );
}
