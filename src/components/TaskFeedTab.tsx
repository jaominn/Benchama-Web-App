import { useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  AlertCircle,
  Check,
  Globe,
  ImagePlus,
  Plus,
  User,
  Users,
  X,
} from './AppIcons';
import { VerifiedBadge } from './VerifiedBadge';
import { ViewportPortal } from './ViewportPortal';
import {
  formatBaseRoomSyncCode,
  isModeratorDeleteAccount,
  listAllAccounts,
  resizeImageFileToDataUrl,
  subscribeAccountsUpdated,
  type BenchamaAccount,
} from '../lib/benchamaAuth';
import { useAppLanguage } from '../lib/benchamaI18n';
import {
  createTask,
  deleteTask,
  formatThaiDateTimeShort,
  getTodayDateKey,
  incrementTaskShareCount,
  isTaskVisibleToRoom,
  listTasks,
  toggleTaskCompletion,
  toggleTaskReaction,
  updateTask,
  type TaskItem,
} from '../lib/benchamaData';
import type { DmSharedCard } from '../lib/benchamaDm';
import { DATA_EVENTS } from '../lib/benchamaEvents';
import { DiscussionFeedView } from './DiscussionFeedView';
import { SpringSegmentedTabs } from './SpringSegmentedTabs';
import { FixedHeaderFadeScrim } from './FixedHeaderFadeScrim';
import { sendMentionNotifications } from './MentionTools';
import { RichTextEditor } from './RichTextTools';
import { useProfilePreview } from './ProfilePreviewContext';
import { PullToRefresh } from './PullToRefresh';
import { SharedContentDetailView } from './SharedContentDetailView';
import { ShareToDmPickerModal } from './ShareToDmPickerModal';
import { TaskCalendarView } from './TaskCalendarView';
import { UnifiedTaskCard } from './UnifiedFeedCards';

interface TaskFeedTabProps {
  account: BenchamaAccount;
}

type FeedSubTab = 'list' | 'calendar' | 'discussion';

export function TaskFeedTab({ account }: TaskFeedTabProps) {
  const { t } = useAppLanguage();
  const { openProfile } = useProfilePreview();
  const [subTab, setSubTab] = useState<FeedSubTab>('discussion');
  const [selectedDateKey, setSelectedDateKey] = useState<string>(() =>
    getTodayDateKey()
  );
  const [tasks, setTasks] = useState<TaskItem[]>(() => listTasks());
  const [accountsVersion, setAccountsVersion] = useState(0);
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [editingTaskId, setEditingTaskId] = useState<string | null>(null);
  const [isComposePostOpen, setIsComposePostOpen] = useState(false);
  const [inspectTaskId, setInspectTaskId] = useState<string | null>(null);
  const [detailTarget, setDetailTarget] = useState<{
    kind: 'post' | 'task';
    id: string;
  } | null>(null);
  const [shareTaskState, setShareTaskState] = useState<{
    taskId: string;
    card: DmSharedCard;
  } | null>(null);
  const [shareNotice, setShareNotice] = useState<string | null>(null);
  const [lightboxImage, setLightboxImage] = useState<string | null>(null);

  const [title, setTitle] = useState('');
  const [subject, setSubject] = useState('');
  const [description, setDescription] = useState('');
  const [assignedDate, setAssignedDate] = useState(() => getTodayDateKey());
  const [dueDate, setDueDate] = useState('');
  const [isPublic, setIsPublic] = useState(false);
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

  useEffect(() => {
    if (!shareNotice) return;
    const t = window.setTimeout(() => setShareNotice(null), 2600);
    return () => window.clearTimeout(t);
  }, [shareNotice]);

  const accountsList = useMemo(() => {
    return listAllAccounts();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tasks, accountsVersion, isAddOpen, isComposePostOpen, inspectTaskId, detailTarget, account]);

  const accountsMap = useMemo(() => {
    const map = new Map<string, BenchamaAccount>();
    for (const acc of accountsList) {
      map.set(acc.id, acc);
    }
    return map;
  }, [accountsList]);

  const viewerSyncCode = useMemo(
    () => formatBaseRoomSyncCode(account.profile, account.handle),
    [account.profile, account.handle]
  );

  // Room-scoped visibility: same BJM0R00C, own task, legacy task (no roomSyncCode), or public
  const visibleTasks = useMemo(
    () => tasks.filter((t) => isTaskVisibleToRoom(t, account.id, viewerSyncCode)),
    [tasks, account.id, viewerSyncCode]
  );

  const inspectedTask = useMemo(
    () => visibleTasks.find((t) => t.id === inspectTaskId) ?? null,
    [visibleTasks, inspectTaskId]
  );

  const openAddModal = (presetAssignedDate?: string) => {
    setEditingTaskId(null);
    setTitle('');
    setSubject('');
    setDescription('');
    setAssignedDate(presetAssignedDate || getTodayDateKey());
    setDueDate('');
    setIsPublic(false);
    setTaskImage(null);
    setError(null);
    setIsAddOpen(true);
  };

  const openEditModal = (task: TaskItem) => {
    setEditingTaskId(task.id);
    setTitle(task.title);
    setSubject(task.subject);
    setDescription(task.description);
    setAssignedDate(task.assignedDate);
    setDueDate(task.dueDate || '');
    setIsPublic(Boolean(task.isPublic));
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
        isPublic,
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
      roomSyncCode: viewerSyncCode,
      isPublic,
    });

    if (!res.ok) {
      setError(res.error);
      return;
    }

    sendMentionNotifications({
      text: `${title} ${description}`,
      authorAccount: account,
      sourceType: 'task',
      sourceId: res.task.id,
      excerpt: `${title}${description ? ` — ${description}` : ''}`,
      allAccounts: accountsList,
    });

    setTasks(listTasks());
    setIsAddOpen(false);
  };

  const handleToggleDone = (taskId: string) => {
    setTasks(toggleTaskCompletion(taskId, account.id));
  };

  const handleTaskReact = (taskId: string) => {
    setTasks(toggleTaskReaction(taskId, account.id));
  };

  const canModDelete = isModeratorDeleteAccount(account.handle);

  const handleDeleteTask = (taskId: string) => {
    setTasks(deleteTask(taskId, account.id, canModDelete));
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
      {/* Fixed header & segmented tab bar matching SearchUsersTab */}
      <ViewportPortal>
        <header
          className="fixed top-0 inset-x-0 z-20 pointer-events-none px-5 sm:px-6 md:px-8"
          style={{ paddingTop: 'calc(env(safe-area-inset-top, 0px) + 1.2rem)' }}
        >
          {/* Smooth theme-matched fade scrim shown as content scrolls under fixed bar */}
          <FixedHeaderFadeScrim height="10.75rem" />

          <div className="relative z-10 w-full max-w-[460px] md:max-w-[820px] lg:max-w-[1040px] mx-auto">
            <div className="flex items-center justify-between gap-4 mb-3">
              <div className="min-w-0 [text-shadow:0_1px_12px_rgba(255,255,255,0.92)]">
                <h1 className="text-[28px] sm:text-[32px] leading-tight font-bold tracking-[-0.02em] text-[#222831]">
                  {subTab === 'discussion'
                    ? t('ชุมชนเบญจมฯ', 'Benchama Community')
                    : t('งานที่แชร์ร่วมกัน', 'Shared Tasks')}
                </h1>
                <p className="text-[13.5px] sm:text-[14.5px] text-[#5c6d80] mt-0.5 tabular-nums truncate">
                  {subTab === 'discussion'
                    ? t('ชุมชน แชร์รูป ไฟล์ และชิ้นงาน', 'Community, share photos, files & tasks')
                    : t(`ทั้งหมด ${visibleTasks.length} งาน`, `${visibleTasks.length} tasks total`)}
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
                aria-label={subTab === 'discussion' ? 'โพสต์ชุมชนใหม่' : 'เพิ่มงานใหม่'}
                className="pointer-events-auto benchama-primary-btn w-[48px] h-[48px] rounded-full flex items-center justify-center shrink-0 cursor-pointer"
              >
                <Plus className="w-6 h-6" strokeWidth={2.5} />
              </button>
            </div>

            {/* Segmented pill toggle: ชุมชน | งาน | ปฏิทิน */}
            <div className="pointer-events-auto md:max-w-[520px] md:mx-auto">
              <SpringSegmentedTabs
                layout="grid"
                ariaLabel={t(
                  'สลับมุมมองชุมชน งาน และปฏิทิน',
                  'Switch between community, tasks & calendar'
                )}
                value={subTab}
                onChange={setSubTab}
                items={[
                  { id: 'discussion', label: t('ชุมชน', 'Community') },
                  { id: 'list', label: t('งาน', 'Tasks') },
                  { id: 'calendar', label: t('ปฏิทิน', 'Calendar') },
                ]}
              />
            </div>
          </div>
        </header>
      </ViewportPortal>

      <div
        className="w-full max-w-[460px] md:max-w-[820px] lg:max-w-[1040px] mx-auto px-5 sm:px-6 md:px-8 pb-28"
        style={{ paddingTop: 'calc(env(safe-area-inset-top, 0px) + 10.6rem)' }}
      >

      {/* Discussion, Calendar, or Task List */}
      <div key={subTab} className="animate-benchama-page">
      {subTab === 'discussion' ? (
        <DiscussionFeedView
          account={account}
          accountsMap={accountsMap}
          tasks={visibleTasks}
          isComposeOpen={isComposePostOpen}
          onOpenCompose={() => setIsComposePostOpen(true)}
          onCloseCompose={() => setIsComposePostOpen(false)}
        />
      ) : subTab === 'calendar' ? (
        <TaskCalendarView
          tasks={visibleTasks}
          currentAccountId={account.id}
          accountsMap={accountsMap}
          selectedDateKey={selectedDateKey}
          onSelectDateKey={setSelectedDateKey}
          onToggleDone={handleToggleDone}
          onInspectCompletions={setInspectTaskId}
          onQuickAddForDate={(dateKey) => openAddModal(dateKey)}
        />
      ) : visibleTasks.length === 0 ? (
        <section className="min-h-[48vh] flex flex-col items-center justify-center px-6 text-center">
          <div className="w-16 h-16 rounded-full bg-white/75 text-[#94a3b8] flex items-center justify-center mx-auto mb-4 shadow-sm">
            <Users className="w-7 h-7" />
          </div>
          <p className="text-[16.5px] font-bold text-[#1e293b]">
            {tasks.length > 0
              ? t(
                  'คุณไม่ได้อยู่ในระดับชั้นและห้องเดียวกัน จึงไม่สามารถเห็นงานที่แชร์ร่วมกันได้',
                  'You are not in the same class room to view these shared tasks.'
                )
              : t('ยังไม่มีงานที่แชร์ร่วมกัน', 'No shared tasks yet')}
          </p>
          <button
            type="button"
            onClick={() => openAddModal()}
            className="mt-5 benchama-primary-btn h-[42px] px-6 text-[14.5px] font-medium inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-4 h-4" strokeWidth={2.5} />
            <span>{t('เพิ่มงานแรก', 'Add first task')}</span>
          </button>
        </section>
      ) : (
        <div className="max-w-[720px] mx-auto space-y-4 benchama-stagger">
          {visibleTasks.map((task) => {
            const creator = accountsMap.get(task.createdByAccountId) ?? null;
            const isOwner = task.createdByAccountId === account.id;

            return (
              <UnifiedTaskCard
                key={task.id}
                task={task}
                creator={creator}
                viewerAccount={account}
                accountsMap={accountsMap}
                canEdit={isOwner}
                canDelete={isOwner || canModDelete}
                onOpenDetail={() => setDetailTarget({ kind: 'task', id: task.id })}
                onOpenProfile={(target) => openProfile(target)}
                onToggleLike={() => handleTaskReact(task.id)}
                onToggleDone={() => handleToggleDone(task.id)}
                onShare={(card) => setShareTaskState({ taskId: task.id, card })}
                onInspectCompletions={() => setInspectTaskId(task.id)}
                onOpenImage={(url) => setLightboxImage(url)}
                onEdit={() => openEditModal(task)}
                onDelete={() => handleDeleteTask(task.id)}
                className="animate-benchama-card sm:px-6"
              />
            );
          })}
        </div>
      )}
      </div>

      {/* Add Task Modal */}
      {isAddOpen && (
        <ViewportPortal lockScroll>
          <div
            className="animate-benchama-backdrop fixed inset-0 z-50 bg-slate-900/35 backdrop-blur-[4px] flex items-center justify-center p-4 sm:p-6 overflow-y-auto"
            role="dialog"
            aria-modal="true"
            aria-labelledby="add-task-title"
            onClick={() => setIsAddOpen(false)}
          >
            <div
              className="benchama-card animate-benchama-modal my-auto w-full max-w-[500px] max-h-[calc(100dvh-2rem)] sm:max-h-[calc(100dvh-3rem)] flex flex-col overflow-hidden"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="shrink-0 flex items-center justify-between gap-2 px-5 sm:px-6 pt-5 sm:pt-6 pb-3 bg-white relative z-10">
                <button
                  type="button"
                  onClick={() => setIsAddOpen(false)}
                  className="h-10 px-4 rounded-full text-[14.5px] font-semibold text-[#5f7690] hover:bg-slate-100 transition-colors cursor-pointer shrink-0"
                >
                  ยกเลิก
                </button>
                <h2
                  id="add-task-title"
                  className="text-[17px] sm:text-[18px] font-bold text-[#313538] truncate text-center flex-1"
                >
                  {editingTaskId ? 'แก้ไขงาน' : 'เพิ่มงานใหม่'}
                </h2>
                <button
                  type="submit"
                  form="add-task-form"
                  className="benchama-primary-btn h-10 px-5 text-[14px] font-semibold cursor-pointer shrink-0 shadow-[0_6px_18px_var(--app-accent-shadow)]"
                >
                  {editingTaskId ? 'บันทึก' : 'โพสต์'}
                </button>
              </div>

              <div
                className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-5 sm:px-6 pt-3 pb-6"
                style={{
                  WebkitMaskImage:
                    'linear-gradient(to bottom, transparent 0px, #000 18px, #000 calc(100% - 18px), transparent 100%)',
                  maskImage:
                    'linear-gradient(to bottom, transparent 0px, #000 18px, #000 calc(100% - 18px), transparent 100%)',
                }}
              >
                {error && (
                  <div
                    role="alert"
                    className="mb-4 flex items-start gap-2 rounded-2xl bg-[#fff1f2] px-4 py-3 text-[13.5px] text-[#b42318]"
                  >
                    <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
                    <span>{error}</span>
                  </div>
                )}

                <form id="add-task-form" onSubmit={handleSaveTask} noValidate className="space-y-4">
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
                  placeholder="กรอกชื่องาน"
                  className="benchama-input w-full h-[48px] px-5 text-[15px]"
                />
              </div>

              <div>
                <label
                  htmlFor="task-subject"
                  className="block text-[14px] font-medium text-[#313538] mb-1.5 pl-2"
                >
                  รายวิชา (ไม่บังคับ)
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
                  placeholder="กรอกรายวิชา"
                  className="benchama-input w-full h-[48px] px-5 text-[15px]"
                />
              </div>

              <div>
                <label
                  htmlFor="task-description"
                  className="block text-[14px] font-medium text-[#313538] mb-1.5 pl-2"
                >
                  คำอธิบาย (พิมพ์ @ เพื่อแท็กผู้ใช้)
                </label>
                <RichTextEditor
                  id="task-description"
                  value={description}
                  onChange={setDescription}
                  placeholder="รายละเอียดงาน กำหนดส่ง หรือหมายเหตุเพิ่มเติม"
                  minHeightClass="min-h-[96px]"
                  ariaLabel="คำอธิบายงาน"
                  accounts={accountsList}
                  excludeAccountId={account.id}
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

              {/* Room visibility checkbox */}
              <label className="flex items-start gap-3 rounded-2xl bg-[#f4f7fb] px-4 py-3 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={isPublic}
                  onChange={(e) => setIsPublic(e.target.checked)}
                  className="mt-0.5 w-4 h-4 rounded accent-[var(--app-accent)] shrink-0 cursor-pointer"
                />
                <div className="min-w-0">
                  <p className="text-[13.5px] font-semibold text-[#1e293b] leading-snug">
                    แสดงให้ห้องและระดับชั้นอื่นเห็น
                  </p>
                  <p className="text-[11.5px] text-[#64748b] leading-snug mt-0.5">
                    {isPublic
                      ? 'ผู้ใช้ทุกคนทุกระดับชั้นจะเห็นงานและปฏิทินนี้'
                      : `เห็นเฉพาะผู้ใช้ที่มีรหัส ${viewerSyncCode} เดียวกัน`}
                  </p>
                </div>
              </label>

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
                </form>
              </div>
            </div>
          </div>
        </ViewportPortal>
      )}

      {/* Completion List Modal ("ใครกดติ๊กว่าทำแล้วบ้าง") */}
      {inspectedTask && (
        <ViewportPortal lockScroll>
          <div
            className="animate-benchama-backdrop fixed inset-0 z-50 bg-slate-900/35 backdrop-blur-[4px] flex items-center justify-center p-4 sm:p-6 overflow-y-auto"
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
                className="w-10 h-10 rounded-full hover:bg-slate-100 flex items-center justify-center text-[#5f7690] transition-colors shrink-0 cursor-pointer"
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
                      <button
                        type="button"
                        onClick={() => openProfile(user ?? entry.accountId)}
                        className="flex items-center gap-3 min-w-0 text-left cursor-pointer hover:opacity-80 transition-opacity"
                      >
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
                          <p className="text-[15px] font-semibold text-[#313538] flex items-center gap-1.5 min-w-0">
                            <span className="truncate">{name}</span>
                            <VerifiedBadge
                              handle={handle}
                              className="w-[15px] h-[15px]"
                            />
                            {entry.accountId === account.id && (
                              <span className="text-[12.5px] font-normal text-[#607286] shrink-0">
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
                      </button>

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
      {/* Full Task / Post Detail View (with inline rich comments) */}
      {detailTarget && (
        <SharedContentDetailView
          kind={detailTarget.kind}
          contentId={detailTarget.id}
          viewerAccount={account}
          onClose={() => setDetailTarget(null)}
          onOpenRelated={(kind, id) => setDetailTarget({ kind, id })}
        />
      )}

      {/* Share Task to DM Picker */}
      {shareTaskState && (
        <ShareToDmPickerModal
          currentAccount={account}
          sharedCard={shareTaskState.card}
          onClose={() => setShareTaskState(null)}
          onCopyLink={() => {
            setShareNotice('คัดลอกลิงก์งานแล้ว');
          }}
          onSent={(peer) => {
            setTasks(incrementTaskShareCount(shareTaskState.taskId));
            setShareNotice(`แชร์งานให้ ${peer.profile.displayName || peer.handle} แล้ว`);
          }}
        />
      )}

      {shareNotice && (
        <ViewportPortal>
          <div
            role="status"
            aria-live="polite"
            className="fixed left-1/2 -translate-x-1/2 z-[95] px-4 max-w-[calc(100vw-2rem)]"
            style={{ bottom: 'calc(env(safe-area-inset-bottom, 0px) + 5.5rem)' }}
          >
            <div className="animate-benchama-modal rounded-full bg-[#166534] text-white px-4 py-2 text-[13.5px] font-semibold shadow-lg whitespace-nowrap">
              {shareNotice}
            </div>
          </div>
        </ViewportPortal>
      )}
      </div>
    </PullToRefresh>
  );
}
