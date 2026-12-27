import { useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  AlertCircle,
  Check,
  Globe,
  ImagePlus,
  MessageCircle,
  MoreHorizontal,
  Pencil,
  Plus,
  Share2,
  Trash2,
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
  formatThaiDateFromKey,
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
import { buildTaskDmCard, type DmSharedCard } from '../lib/benchamaDm';
import { DATA_EVENTS } from '../lib/benchamaEvents';
import { DiscussionFeedView } from './DiscussionFeedView';
import { HeartLikeControl } from './EmojiReactionBar';
import { FixedHeaderFadeScrim } from './FixedHeaderFadeScrim';
import { sendMentionNotifications } from './MentionTools';
import { RichTextEditor, TruncatableRichText } from './RichTextTools';
import { useProfilePreview } from './ProfilePreviewContext';
import { PullToRefresh } from './PullToRefresh';
import { SharedContentDetailView } from './SharedContentDetailView';
import { ShareToDmPickerModal } from './ShareToDmPickerModal';
import { TaskCalendarView } from './TaskCalendarView';

interface TaskFeedTabProps {
  account: BenchamaAccount;
}

type FeedSubTab = 'list' | 'calendar' | 'discussion';

export function TaskFeedTab({ account }: TaskFeedTabProps) {
  const { t } = useAppLanguage();
  const { openProfile } = useProfilePreview();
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
    setOpenMenuTaskId(null);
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
    setOpenMenuTaskId(null);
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
          style={{ paddingTop: 'calc(env(safe-area-inset-top, 0px) + 0.75rem)' }}
        >
          {/* Smooth theme-matched fade scrim shown as content scrolls under fixed bar */}
          <FixedHeaderFadeScrim height="10.75rem" />

          <div className="relative z-10 w-full max-w-[460px] md:max-w-[700px] lg:max-w-[780px] mx-auto">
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
                className="pointer-events-auto benchama-primary-btn w-[48px] h-[48px] rounded-full flex items-center justify-center shrink-0 cursor-pointer shadow-[0_8px_22px_var(--app-accent-shadow)]"
              >
                <Plus className="w-6 h-6" strokeWidth={2.5} />
              </button>
            </div>

            {/* Segmented pill toggle: งาน | ปฏิทิน | ชุมชน */}
            <div
              role="tablist"
              aria-label="สลับมุมมองงาน ปฏิทิน และชุมชน"
              className="pointer-events-auto relative grid grid-cols-3 p-1.5 rounded-full bg-[#e5ebf1]/95 backdrop-blur-md shadow-[0_8px_24px_rgba(34,102,184,0.09),0_2px_8px_rgba(15,23,42,0.04)] select-none"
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
                {t('งาน', 'Tasks')}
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
                ชุมชน
              </button>
            </div>
          </div>
        </header>
      </ViewportPortal>

      <div
        className="w-full max-w-[460px] md:max-w-[700px] lg:max-w-[780px] mx-auto px-5 sm:px-6 md:px-8 pb-28"
        style={{ paddingTop: 'calc(env(safe-area-inset-top, 0px) + 9.75rem)' }}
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
            {tasks.length > 0 && !viewerSyncCode
              ? 'คุณไม่ได้อยู่ในระดับชั้นและห้องเดียวกัน จึงไม่สามารถเห็นงานที่แชร์ร่วมกันได้'
              : tasks.length > 0
                ? 'คุณไม่ได้อยู่ในระดับชั้นและห้องเดียวกัน จึงไม่สามารถเห็นงานที่แชร์ร่วมกันได้'
                : 'ยังไม่มีงานที่แชร์ร่วมกัน'}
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
        <div className="space-y-4 benchama-stagger">
          {visibleTasks.map((task) => {
            const creator = accountsMap.get(task.createdByAccountId);
            const creatorName =
              creator?.profile.displayName || creator?.handle || 'ผู้ใช้';
            const isDoneByMe = task.completions.some(
              (c) => c.accountId === account.id
            );
            const isOwner = task.createdByAccountId === account.id;
            const previewCompletions = task.completions.slice(0, 3);
            const commentCount = task.comments?.length ?? 0;
            const shareCount = task.shareCount ?? 0;

            return (
              <article
                key={task.id}
                onClick={(e) => {
                  const target = e.target as HTMLElement | null;
                  if (
                    target?.closest(
                      'button, a, input, textarea, select, label, [role="button"], [role="menu"], form'
                    )
                  ) {
                    return;
                  }
                  const sel = window.getSelection();
                  if (sel && sel.type === 'Range' && sel.toString().length > 0) {
                    return;
                  }
                  setDetailTarget({ kind: 'task', id: task.id });
                }}
                className="benchama-card animate-benchama-card px-5 py-5 sm:px-6 sm:py-5 cursor-pointer"
              >
                {/* Author avatar + name + soft blue subject & due-date tags */}
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3 min-w-0 flex-1">
                    <button
                      type="button"
                      onClick={() => openProfile(creator ?? task.createdByAccountId)}
                      aria-label={`ดูโปรไฟล์ ${creatorName}`}
                      className="w-11 h-11 rounded-full bg-[#e8edf2] border border-[#d3dce6] flex items-center justify-center overflow-hidden shrink-0 cursor-pointer hover:ring-2 hover:ring-[var(--app-accent-soft)] transition-all"
                    >
                      {creator?.profile.avatarDataUrl ? (
                        <img
                          src={creator.profile.avatarDataUrl}
                          alt={creatorName}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <User className="w-5 h-5 text-[#5c6d80]" />
                      )}
                    </button>
                    <div className="min-w-0 flex-1">
                      <button
                        type="button"
                        onClick={() => openProfile(creator ?? task.createdByAccountId)}
                        className="text-[15px] font-semibold text-[#7c8c9e] hover:text-[var(--app-accent)] hover:underline underline-offset-2 leading-snug cursor-pointer text-left inline-flex items-center gap-1 max-w-full min-w-0"
                      >
                        <span className="truncate">{creatorName}</span>
                        <VerifiedBadge
                          handle={creator?.handle}
                          className="w-[14px] h-[14px]"
                        />
                      </button>
                      {(task.subject.trim() || task.dueDate || task.isPublic) && (
                        <div className="mt-1 flex flex-wrap items-center gap-1.5">
                          {task.subject.trim() && (
                            <span className="px-3 py-0.5 rounded-full bg-[#dceeff] text-[#1e3a5f] text-[13px] font-medium">
                              {task.subject}
                            </span>
                          )}
                          {task.dueDate && (
                            <span className="px-3 py-0.5 rounded-full bg-[#dceeff] text-[#1e3a5f] text-[13px] font-medium tabular-nums">
                              {formatThaiDateFromKey(task.dueDate)}
                            </span>
                          )}
                          {task.isPublic && (
                            <span
                              title="สาธารณะ"
                              aria-label="สาธารณะ"
                              className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-[#ecfdf5] text-[#047857]"
                            >
                              <Globe className="w-3.5 h-3.5" />
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                  </div>

                  {(isOwner || canModDelete) && (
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
                            onClick={(e) => {
                              e.stopPropagation();
                              setOpenMenuTaskId(null);
                            }}
                          />
                          <div
                            role="menu"
                            className="animate-benchama-modal origin-top-right absolute right-0 top-9 z-40 min-w-[148px] rounded-[22px] bg-white border border-slate-100 shadow-[0_14px_34px_rgba(15,23,42,0.14)] p-1.5 space-y-0.5"
                          >
                            {isOwner && (
                              <button
                                type="button"
                                role="menuitem"
                                onClick={() => openEditModal(task)}
                                className="w-full h-9 px-3 rounded-full flex items-center gap-2 text-[13.5px] font-medium text-[#2b3036] hover:bg-[#f2f7ff] transition-colors cursor-pointer"
                              >
                                <Pencil className="w-4 h-4 text-[#5f7690]" />
                                <span>แก้ไข</span>
                              </button>
                            )}
                            <button
                              type="button"
                              role="menuitem"
                              onClick={() => handleDeleteTask(task.id)}
                              className="w-full h-9 px-3 rounded-full flex items-center gap-2 text-[13.5px] font-medium text-[#b42318] hover:bg-[#fff1f2] transition-colors cursor-pointer"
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
                  <TruncatableRichText
                    text={task.description}
                    accountsMap={accountsMap}
                    className="mt-1.5 text-[14.5px] text-[#4b5b6c]"
                    onSeeMore={() => setDetailTarget({ kind: 'task', id: task.id })}
                  />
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

                {task.editedAt && (
                  <p className="mt-2.5 text-[12px] text-[#8492a2]">แก้ไขแล้ว</p>
                )}

                {/* Single footer row: 1st heart, 2nd icon-only tick, 3rd comment, 4th share | completed count */}
                <div className="mt-4 pt-3.5 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2.5">
                  <div className="flex items-center gap-2 min-w-0 flex-wrap">
                    <HeartLikeControl
                      currentAccountId={account.id}
                      reactions={task.reactions}
                      accountsMap={accountsMap}
                      ownerAccountId={task.createdByAccountId}
                      onToggleLike={() => handleTaskReact(task.id)}
                    />

                    <button
                      type="button"
                      onClick={() => handleToggleDone(task.id)}
                      aria-pressed={isDoneByMe}
                      aria-label={isDoneByMe ? 'ยกเลิกติ๊กว่าทำแล้ว' : 'ติ๊กว่าทำแล้ว'}
                      title={isDoneByMe ? 'ทำแล้ว' : 'ติ๊กว่าทำแล้ว'}
                      className={`w-[40px] h-[40px] rounded-full inline-flex items-center justify-center transition-all duration-150 active:scale-[0.92] shrink-0 cursor-pointer ${
                        isDoneByMe
                          ? 'bg-[#16a34a] text-white shadow-[0_3px_10px_rgba(22,163,74,0.25)]'
                          : 'bg-[#eef5ff] hover:bg-[#e1eeff] text-[#1477ff]'
                      }`}
                    >
                      <Check className="w-[18px] h-[18px]" strokeWidth={2.8} />
                    </button>

                    <button
                      type="button"
                      onClick={() => setDetailTarget({ kind: 'task', id: task.id })}
                      aria-label={
                        commentCount > 0 ? `ความคิดเห็น ${commentCount}` : 'ความคิดเห็น'
                      }
                      className="h-[40px] min-w-[40px] px-3 rounded-full bg-[#f4f7fb] hover:bg-[#e8eff7] inline-flex items-center justify-center gap-1.5 text-[13.5px] font-medium text-[#4b5b6c] active:scale-95 transition-all cursor-pointer tabular-nums whitespace-nowrap shrink-0"
                    >
                      <MessageCircle className="w-[18px] h-[18px] shrink-0" strokeWidth={2.1} />
                      {commentCount > 0 && <span>{commentCount}</span>}
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        const card = buildTaskDmCard({
                          taskId: task.id,
                          authorAccountId: task.createdByAccountId,
                          authorName: creatorName,
                          authorHandle: creator?.handle || 'user',
                          title: task.title,
                          subject: task.subject,
                          description: task.description,
                          assignedDate: task.assignedDate,
                          dueDate: task.dueDate,
                        });
                        setShareTaskState({ taskId: task.id, card });
                      }}
                      aria-label={
                        shareCount > 0 ? `แชร์งาน (${shareCount})` : 'แชร์งาน'
                      }
                      className="h-[40px] min-w-[40px] px-3 rounded-full bg-[#f4f7fb] hover:bg-[#e8eff7] inline-flex items-center justify-center gap-1.5 text-[13.5px] font-medium text-[#4b5b6c] active:scale-95 transition-all cursor-pointer tabular-nums whitespace-nowrap shrink-0"
                    >
                      <Share2 className="w-[18px] h-[18px] shrink-0" strokeWidth={2.1} />
                      {shareCount > 0 && <span>{shareCount}</span>}
                    </button>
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
              className="benchama-card animate-benchama-modal my-auto w-full max-w-[500px] max-h-[calc(100dvh-2rem)] sm:max-h-[calc(100dvh-3rem)] overflow-y-auto p-5 sm:p-6"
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
                className="w-[44px] h-[44px] rounded-full hover:bg-slate-100 flex items-center justify-center text-[#5f7690] transition-colors cursor-pointer active:scale-95"
              >
                <X className="w-5 h-5" strokeWidth={2.2} />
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
                  placeholder="เช่น คณิตศาสตร์"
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

              <div className="pt-2 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setIsAddOpen(false)}
                  className="h-[48px] px-5 rounded-full text-[14.5px] font-semibold text-[#5f7690] hover:bg-slate-100 transition-colors cursor-pointer"
                >
                  ยกเลิก
                </button>
                <button
                  type="submit"
                  className="benchama-primary-btn h-[48px] px-6 text-[15px] font-semibold cursor-pointer shadow-[0_6px_18px_var(--app-accent-shadow)]"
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
        <ViewportPortal lockScroll>
          <div className="fixed inset-0 z-[85] overflow-hidden benchama-backdrop">
            <SharedContentDetailView
              kind={detailTarget.kind}
              contentId={detailTarget.id}
              viewerAccount={account}
              onClose={() => setDetailTarget(null)}
              onOpenRelated={(kind, id) => setDetailTarget({ kind, id })}
            />
          </div>
        </ViewportPortal>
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
            setShareTaskState(null);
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
