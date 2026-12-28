import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
  type RefObject,
} from 'react';
import {
  AlertCircle,
  ClipboardList,
  FileText,
  IdCard,
  ImagePlus,
  Lock,
  Paperclip,
  Star,
  Trash2,
  X,
} from './AppIcons';
import {
  formatBaseRoomSyncCode,
  isModeratorDeleteAccount,
  listAllAccounts,
  resizeImageFileToDataUrl,
  resolveDataVisibility,
  subscribeAccountsUpdated,
  type BenchamaAccount,
} from '../lib/benchamaAuth';
import {
  deleteTask,
  getTodayDateKey,
  incrementTaskShareCount,
  listTasks,
  toggleTaskCompletion,
  toggleTaskReaction,
  updateTask,
  type TaskItem,
} from '../lib/benchamaData';
import { DATA_EVENTS } from '../lib/benchamaEvents';
import {
  deletePost,
  fileToPostAttachment,
  formatFileSize,
  incrementPostShareCount,
  listPosts,
  togglePostReaction,
  updatePost,
  votePostPoll,
  type DiscussionPost,
  type PostAttachedCard,
  type PostFileAttachment,
} from '../lib/benchamaDiscussion';
import type { DmSharedCard } from '../lib/benchamaDm';
import { RichTextEditor } from './RichTextTools';
import { useProfilePreview } from './ProfilePreviewContext';
import { SpringSegmentedTabs } from './SpringSegmentedTabs';
import { UnifiedPostCard, UnifiedTaskCard } from './UnifiedFeedCards';
import { ViewportPortal } from './ViewportPortal';
import { setScrollMaskOverride } from './FixedHeaderFadeScrim';
import { SharedContentDetailView } from './SharedContentDetailView';
import { ShareToDmPickerModal } from './ShareToDmPickerModal';

interface UserPostsSectionProps {
  targetAccount: BenchamaAccount;
  viewerAccount: BenchamaAccount;
  className?: string;
  enableStickyBar?: boolean;
  scrollContainerRef?: RefObject<HTMLElement | null>;
  scrollContainerEl?: HTMLElement | null;
  stickyOffsetPx?: number;
  portalZClass?: string;
  onStickyChange?: (stuck: boolean) => void;
}

type ProfileFeedTab = 'tasks' | 'discussion';

export function UserPostsSection({
  targetAccount,
  viewerAccount,
  className = 'mt-3.5',
  enableStickyBar = false,
  scrollContainerRef,
  scrollContainerEl,
  stickyOffsetPx = 77.6,
  portalZClass = 'z-[15]',
  onStickyChange,
}: UserPostsSectionProps) {
  const { openProfile } = useProfilePreview();
  const isOwner = targetAccount.id === viewerAccount.id;
  const visibility = resolveDataVisibility(targetAccount.profile.dataVisibility);
  const targetRoom = formatBaseRoomSyncCode(targetAccount.profile, targetAccount.handle);
  const viewerRoom = formatBaseRoomSyncCode(viewerAccount.profile, viewerAccount.handle);
  const isSameRoom = Boolean(targetRoom && viewerRoom && targetRoom === viewerRoom);
  const showTasksTab = isOwner || visibility.showCreatedTasks;
  const canViewTasksContent = isOwner || (visibility.showCreatedTasks && isSameRoom);
  const isDifferentRoomBlocked = !isOwner && showTasksTab && !isSameRoom;
  const canViewPosts = isOwner || visibility.showPosts;

  const [subTab, setSubTab] = useState<ProfileFeedTab>(() =>
    canViewTasksContent ? 'tasks' : canViewPosts ? 'discussion' : 'tasks'
  );
  const effectiveSubTab: ProfileFeedTab =
    subTab === 'tasks' && !showTasksTab
      ? 'discussion'
      : subTab === 'discussion' && !canViewPosts
        ? 'tasks'
        : subTab;

  const [tasks, setTasks] = useState<TaskItem[]>(() => listTasks());
  const [posts, setPosts] = useState<DiscussionPost[]>(() => listPosts());
  const [accountsVersion, setAccountsVersion] = useState(0);
  const [detailTarget, setDetailTarget] = useState<{
    kind: 'post' | 'task';
    id: string;
  } | null>(null);
  const [shareState, setShareState] = useState<{
    kind: 'post' | 'task';
    id: string;
    card: DmSharedCard;
  } | null>(null);

  // Edit task popup state
  const [editingTaskId, setEditingTaskId] = useState<string | null>(null);
  const [editTaskTitle, setEditTaskTitle] = useState('');
  const [editTaskSubject, setEditTaskSubject] = useState('');
  const [editTaskDescription, setEditTaskDescription] = useState('');
  const [editTaskAssignedDate, setEditTaskAssignedDate] = useState(() => getTodayDateKey());
  const [editTaskDueDate, setEditTaskDueDate] = useState('');
  const [editTaskIsPublic, setEditTaskIsPublic] = useState(false);
  const [editTaskError, setEditTaskError] = useState<string | null>(null);

  // Edit post popup state
  const [editingPostId, setEditingPostId] = useState<string | null>(null);
  const [editPostText, setEditPostText] = useState('');
  const [editPostImage, setEditPostImage] = useState<string | null>(null);
  const [editPostFile, setEditPostFile] = useState<PostFileAttachment | null>(null);
  const [editPostTaskId, setEditPostTaskId] = useState<string | null>(null);
  const [editPostCard, setEditPostCard] = useState<PostAttachedCard | null>(null);
  const [showEditTaskPicker, setShowEditTaskPicker] = useState(false);
  const [editPostError, setEditPostError] = useState<string | null>(null);
  const editPostImgInputRef = useRef<HTMLInputElement | null>(null);
  const editPostFileInputRef = useRef<HTMLInputElement | null>(null);

  const sentinelRef = useRef<HTMLDivElement | null>(null);
  const isStuckRef = useRef(false);
  const [isBarStuck, setIsBarStuck] = useState(false);
  const [pinnedMetrics, setPinnedMetrics] = useState<{
    left: number;
    width: number;
    top: number;
  } | null>(null);

  useEffect(() => {
    if (!enableStickyBar) {
      setIsBarStuck(false);
      isStuckRef.current = false;
      return;
    }

    const hasCustomScroller = Boolean(scrollContainerEl || scrollContainerRef);
    const scrollEl =
      scrollContainerEl ??
      scrollContainerRef?.current ??
      document.querySelector<HTMLElement>('[data-app-scroll="true"]');

    const measureSafeTop = () => {
      const probe = document.createElement('div');
      probe.style.cssText =
        'position:fixed;top:0;left:0;height:env(safe-area-inset-top, 0px);visibility:hidden;pointer-events:none;';
      document.body.appendChild(probe);
      const h = probe.getBoundingClientRect().height || 0;
      probe.remove();
      return h;
    };

    let safeTop = measureSafeTop();
    let rafId: number | null = null;

    const updateBounds = () => {
      const sentinel = sentinelRef.current;
      if (!sentinel) return;
      const rect = sentinel.getBoundingClientRect();
      const top = safeTop + stickyOffsetPx;
      setPinnedMetrics((prev) =>
        prev &&
        Math.abs(prev.left - rect.left) < 0.5 &&
        Math.abs(prev.width - rect.width) < 0.5 &&
        Math.abs(prev.top - top) < 0.5
          ? prev
          : { left: rect.left, width: rect.width, top }
      );
    };

    const checkThreshold = () => {
      rafId = null;
      const sentinel = sentinelRef.current;
      if (!sentinel) return;
      const rect = sentinel.getBoundingClientRect();
      const threshold = safeTop + stickyOffsetPx;
      const stuck = rect.top <= threshold;

      if (stuck !== isStuckRef.current) {
        isStuckRef.current = stuck;
        if (stuck) {
          updateBounds();
        }
        setIsBarStuck(stuck);
        if (onStickyChange) {
          onStickyChange(stuck);
        } else if (!hasCustomScroller) {
          if (stuck) {
            setScrollMaskOverride({ start: '8.0rem', end: '9.35rem' });
          } else {
            setScrollMaskOverride({ start: null, end: null });
          }
        }
      }
    };

    const scheduleCheck = () => {
      if (rafId !== null) return;
      rafId = window.requestAnimationFrame(checkThreshold);
    };

    const onResize = () => {
      safeTop = measureSafeTop();
      updateBounds();
      scheduleCheck();
    };

    updateBounds();
    checkThreshold();

    const scroller: EventTarget = scrollEl ?? window;
    scroller.addEventListener('scroll', scheduleCheck, { passive: true });
    window.addEventListener('resize', onResize, { passive: true });
    const ro =
      typeof ResizeObserver !== 'undefined' && sentinelRef.current
        ? new ResizeObserver(() => {
            updateBounds();
            scheduleCheck();
          })
        : null;
    if (ro && sentinelRef.current) {
      ro.observe(sentinelRef.current);
    }

    return () => {
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      scroller.removeEventListener('scroll', scheduleCheck);
      window.removeEventListener('resize', onResize);
      ro?.disconnect();
      if (isStuckRef.current) {
        isStuckRef.current = false;
        setIsBarStuck(false);
        if (onStickyChange) {
          onStickyChange(false);
        } else if (!hasCustomScroller) {
          setScrollMaskOverride({ start: null, end: null });
        }
      }
    };
  }, [
    enableStickyBar,
    detailTarget,
    scrollContainerRef,
    scrollContainerEl,
    stickyOffsetPx,
    onStickyChange,
    showTasksTab,
    canViewPosts,
  ]);

  useEffect(() => {
    const onTasks = () => setTasks(listTasks());
    const onPosts = () => setPosts(listPosts());
    window.addEventListener(DATA_EVENTS.tasks, onTasks);
    window.addEventListener(DATA_EVENTS.posts, onPosts);
    const unsubAcc = subscribeAccountsUpdated(() =>
      setAccountsVersion((v) => v + 1)
    );
    return () => {
      window.removeEventListener(DATA_EVENTS.tasks, onTasks);
      window.removeEventListener(DATA_EVENTS.posts, onPosts);
      unsubAcc();
    };
  }, []);

  const accountsMap = useMemo(() => {
    const map = new Map<string, BenchamaAccount>();
    for (const acc of listAllAccounts()) {
      map.set(acc.id, acc);
    }
    map.set(viewerAccount.id, viewerAccount);
    map.set(targetAccount.id, targetAccount);
    return map;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [targetAccount, viewerAccount, tasks, posts, accountsVersion]);

  const tasksMap = useMemo(() => {
    const map = new Map<string, TaskItem>();
    for (const t of tasks) map.set(t.id, t);
    return map;
  }, [tasks]);

  const accountsList = useMemo(() => Array.from(accountsMap.values()), [accountsMap]);
  const canModDelete = isModeratorDeleteAccount(viewerAccount.handle);
  const selectedEditAttachedTask = editPostTaskId
    ? tasksMap.get(editPostTaskId) ?? null
    : null;

  const userTasks = useMemo(
    () =>
      canViewTasksContent
        ? tasks.filter((t) => t.createdByAccountId === targetAccount.id)
        : [],
    [tasks, targetAccount.id, canViewTasksContent]
  );

  const userPosts = useMemo(
    () => posts.filter((p) => p.createdByAccountId === targetAccount.id),
    [posts, targetAccount.id]
  );

  const authorName = targetAccount.profile.displayName || targetAccount.handle;

  const handleToggleDone = (taskId: string) => {
    setTasks(toggleTaskCompletion(taskId, viewerAccount.id));
  };

  const handleTaskReact = (taskId: string) => {
    setTasks(toggleTaskReaction(taskId, viewerAccount.id));
  };

  const handlePostReact = (postId: string) => {
    setPosts(togglePostReaction(postId, viewerAccount.id));
  };

  const handleStartEditTask = (task: TaskItem) => {
    setEditingTaskId(task.id);
    setEditTaskTitle(task.title);
    setEditTaskSubject(task.subject);
    setEditTaskDescription(task.description);
    setEditTaskAssignedDate(task.assignedDate);
    setEditTaskDueDate(task.dueDate || '');
    setEditTaskIsPublic(Boolean(task.isPublic));
    setEditTaskError(null);
  };

  const handleSaveEditTask = (e: FormEvent) => {
    e.preventDefault();
    if (!editingTaskId) return;
    setEditTaskError(null);
    const res = updateTask({
      taskId: editingTaskId,
      accountId: viewerAccount.id,
      title: editTaskTitle,
      subject: editTaskSubject,
      description: editTaskDescription,
      assignedDate: editTaskAssignedDate,
      dueDate: editTaskDueDate,
      isPublic: editTaskIsPublic,
    });
    if (!res.ok) {
      setEditTaskError(res.error);
      return;
    }
    setTasks(res.tasks);
    setEditingTaskId(null);
  };

  const handleDeleteTask = (taskId: string) => {
    setTasks(deleteTask(taskId, viewerAccount.id, canModDelete));
  };

  const handleStartEditPost = (post: DiscussionPost) => {
    setEditingPostId(post.id);
    setEditPostText(post.text);
    setEditPostImage(post.imageDataUrl);
    setEditPostFile(post.fileAttachment);
    setEditPostTaskId(post.attachedTaskId);
    setEditPostCard(post.attachedCard ?? null);
    setShowEditTaskPicker(false);
    setEditPostError(null);
  };

  const handleEditPostImagePick = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setEditPostError(null);
    try {
      const dataUrl = await resizeImageFileToDataUrl(file, 760, 0.78);
      setEditPostImage(dataUrl);
    } catch (err) {
      setEditPostError(
        err instanceof Error ? err.message : 'ไม่สามารถอัปโหลดรูปภาพได้'
      );
    }
  };

  const handleEditPostFilePick = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setEditPostError(null);
    try {
      const att = await fileToPostAttachment(file);
      setEditPostFile(att);
    } catch (err) {
      setEditPostError(err instanceof Error ? err.message : 'ไม่สามารถแนบไฟล์ได้');
    }
  };

  const handleSaveEditPost = (e: FormEvent) => {
    e.preventDefault();
    if (!editingPostId) return;
    setEditPostError(null);
    const res = updatePost({
      postId: editingPostId,
      accountId: viewerAccount.id,
      text: editPostText,
      imageDataUrl: editPostImage,
      fileAttachment: editPostFile,
      attachedTaskId: editPostTaskId,
      attachedCard: editPostCard,
    });
    if (!res.ok) {
      setEditPostError(res.error);
      return;
    }
    setPosts(res.posts);
    setEditingPostId(null);
  };

  const handleDeletePost = (postId: string) => {
    setPosts(deletePost(postId, viewerAccount.id, canModDelete));
  };

  if (!showTasksTab && !canViewPosts) {
    return null;
  }

  const segmentedBar =
    showTasksTab && canViewPosts ? (
      <SpringSegmentedTabs
        layout="grid"
        size="md"
        ariaLabel="สลับมุมมองงานและพูดคุยของผู้ใช้"
        value={effectiveSubTab}
        onChange={setSubTab}
        items={[
          {
            id: 'tasks',
            label: 'งาน',
            count: canViewTasksContent ? userTasks.length : undefined,
          },
          { id: 'discussion', label: 'พูดคุย', count: userPosts.length },
        ]}
      />
    ) : (
      <div className="p-1.5 rounded-full bg-[#e5ebf1]/95 backdrop-blur-md shadow-[0_2px_6px_rgba(15,23,42,0.04),0_8px_22px_-3px_rgba(34,102,184,0.09)] select-none">
        <div className="h-[42px] rounded-full bg-[var(--app-accent-soft)] shadow-[0_3px_10px_var(--app-accent-shadow)] text-white text-[15px] font-semibold flex items-center justify-center tabular-nums">
          {showTasksTab
            ? canViewTasksContent
              ? `งาน (${userTasks.length})`
              : 'งาน'
            : `พูดคุย (${userPosts.length})`}
        </div>
      </div>
    );

  return (
    <section className={className} aria-label="โพสต์และงานของผู้ใช้">
      {/* Segmented pill toggle matching TaskFeedTab: งาน | พูดคุย */}
      {enableStickyBar ? (
        <>
          <div
            ref={sentinelRef}
            className={`mb-3 transition-opacity duration-75 ${
              isBarStuck ? 'opacity-0 pointer-events-none' : 'opacity-100'
            }`}
          >
            {segmentedBar}
          </div>
          {isBarStuck && !detailTarget && pinnedMetrics && pinnedMetrics.width > 0 && (
            <ViewportPortal>
              <div
                className={`fixed ${portalZClass} pointer-events-auto shadow-[0_8px_24px_rgba(15,23,42,0.08)] rounded-full`}
                style={{
                  top: `${pinnedMetrics.top}px`,
                  left: `${pinnedMetrics.left}px`,
                  width: `${pinnedMetrics.width}px`,
                }}
              >
                {segmentedBar}
              </div>
            </ViewportPortal>
          )}
        </>
      ) : (
        <div className="mb-3">{segmentedBar}</div>
      )}

      {effectiveSubTab === 'tasks' ? (
        isDifferentRoomBlocked ? (
          <div className="benchama-card px-5 py-10 flex flex-col items-center justify-center text-center gap-2.5">
            <span className="w-11 h-11 rounded-full bg-[#f1f5f9] text-[#64748b] flex items-center justify-center">
              <Lock className="w-5 h-5" />
            </span>
            <p className="text-[15px] font-bold text-[#1e293b]">
              คุณไม่ได้อยู่ในระดับชั้นเดียวกัน
            </p>
          </div>
        ) : userTasks.length === 0 ? (
          <div className="px-4 py-10 text-center">
            <p className="text-[14px] text-[#5c6d80]">
              ยังไม่มีงานที่ {authorName} เพิ่มไว้
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {userTasks.map((task) => {
              const isTaskOwner = task.createdByAccountId === viewerAccount.id;
              return (
                <UnifiedTaskCard
                  key={task.id}
                  task={task}
                  creator={targetAccount}
                  viewerAccount={viewerAccount}
                  accountsMap={accountsMap}
                  canEdit={isTaskOwner}
                  canDelete={isTaskOwner || canModDelete}
                  onOpenDetail={() => setDetailTarget({ kind: 'task', id: task.id })}
                  onOpenProfile={(target) => openProfile(target)}
                  onToggleLike={() => handleTaskReact(task.id)}
                  onToggleDone={() => handleToggleDone(task.id)}
                  onShare={(card) =>
                    setShareState({ kind: 'task', id: task.id, card })
                  }
                  onEdit={() => handleStartEditTask(task)}
                  onDelete={() => handleDeleteTask(task.id)}
                />
              );
            })}
          </div>
        )
      ) : userPosts.length === 0 ? (
        <div className="px-4 py-10 text-center">
          <p className="text-[14px] text-[#5c6d80]">
            ยังไม่มีโพสต์พูดคุยจาก {authorName}
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {userPosts.map((post) => {
            const attachedTask = post.attachedTaskId
              ? tasksMap.get(post.attachedTaskId) ?? null
              : null;
            const isPostOwner = post.createdByAccountId === viewerAccount.id;

            return (
              <UnifiedPostCard
                key={post.id}
                post={post}
                author={targetAccount}
                viewerAccount={viewerAccount}
                accountsMap={accountsMap}
                attachedTask={attachedTask}
                canEdit={isPostOwner}
                canDelete={isPostOwner || canModDelete}
                onOpenDetail={() => setDetailTarget({ kind: 'post', id: post.id })}
                onOpenProfile={(target) => openProfile(target)}
                onOpenTaskDetail={(taskId) =>
                  setDetailTarget({ kind: 'task', id: taskId })
                }
                onToggleLike={() => handlePostReact(post.id)}
                onVotePoll={(optionId) =>
                  setPosts(votePostPoll(post.id, optionId, viewerAccount.id))
                }
                onShare={(card) =>
                  setShareState({ kind: 'post', id: post.id, card })
                }
                onEdit={() => handleStartEditPost(post)}
                onDelete={() => handleDeletePost(post.id)}
              />
            );
          })}
        </div>
      )}

      {/* Edit Task Popup Modal */}
      {editingTaskId && (
        <ViewportPortal lockScroll>
          <div
            className="animate-benchama-backdrop fixed inset-0 z-[96] bg-slate-900/35 backdrop-blur-[4px] flex items-center justify-center p-4 sm:p-6 overflow-y-auto"
            role="dialog"
            aria-modal="true"
            aria-labelledby="profile-edit-task-title"
            onClick={() => setEditingTaskId(null)}
          >
            <div
              className="benchama-card animate-benchama-modal my-auto w-full max-w-[500px] max-h-[calc(100dvh-2rem)] sm:max-h-[calc(100dvh-3rem)] overflow-y-auto p-5 sm:p-6"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between gap-2 mb-5">
                <button
                  type="button"
                  onClick={() => setEditingTaskId(null)}
                  className="h-10 px-4 rounded-full text-[14.5px] font-semibold text-[#5f7690] hover:bg-slate-100 transition-colors cursor-pointer shrink-0"
                >
                  ยกเลิก
                </button>
                <h2
                  id="profile-edit-task-title"
                  className="text-[17px] sm:text-[18px] font-bold text-[#313538] truncate text-center flex-1"
                >
                  แก้ไขรายละเอียดงาน
                </h2>
                <button
                  type="submit"
                  form="profile-edit-task-form"
                  className="benchama-primary-btn h-10 px-5 text-[14px] font-semibold cursor-pointer shrink-0 shadow-[0_6px_18px_var(--app-accent-shadow)]"
                >
                  บันทึก
                </button>
              </div>

              {editTaskError && (
                <div
                  role="alert"
                  className="mb-4 flex items-start gap-2 rounded-2xl bg-[#fff1f2] px-4 py-3 text-[13.5px] text-[#b42318]"
                >
                  <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
                  <span>{editTaskError}</span>
                </div>
              )}

              <form id="profile-edit-task-form" onSubmit={handleSaveEditTask} noValidate className="space-y-4">
                <div>
                  <label
                    htmlFor="profile-task-title"
                    className="block text-[14px] font-medium text-[#313538] mb-1.5 pl-2"
                  >
                    ชื่องาน
                  </label>
                  <input
                    id="profile-task-title"
                    type="text"
                    maxLength={120}
                    autoFocus
                    value={editTaskTitle}
                    onChange={(e) => {
                      setEditTaskTitle(e.target.value);
                      if (editTaskError) setEditTaskError(null);
                    }}
                    placeholder="กรอกชื่องาน"
                    className="benchama-input w-full h-[48px] px-5 text-[15px]"
                  />
                </div>

                <div>
                  <label
                    htmlFor="profile-task-subject"
                    className="block text-[14px] font-medium text-[#313538] mb-1.5 pl-2"
                  >
                    รายวิชา (ไม่บังคับ)
                  </label>
                  <input
                    id="profile-task-subject"
                    type="text"
                    maxLength={80}
                    value={editTaskSubject}
                    onChange={(e) => {
                      setEditTaskSubject(e.target.value);
                      if (editTaskError) setEditTaskError(null);
                    }}
                    placeholder="กรอกรายวิชา"
                    className="benchama-input w-full h-[48px] px-5 text-[15px]"
                  />
                </div>

                <div>
                  <label
                    htmlFor="profile-task-desc"
                    className="block text-[14px] font-medium text-[#313538] mb-1.5 pl-2"
                  >
                    คำอธิบาย (พิมพ์ @ เพื่อแท็กผู้ใช้)
                  </label>
                  <RichTextEditor
                    id="profile-task-desc"
                    value={editTaskDescription}
                    onChange={setEditTaskDescription}
                    placeholder="รายละเอียดงาน กำหนดส่ง หรือหมายเหตุเพิ่มเติม"
                    minHeightClass="min-h-[96px]"
                    ariaLabel="คำอธิบายงาน"
                    accounts={accountsList}
                    excludeAccountId={viewerAccount.id}
                  />
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div className="min-w-0">
                    <label
                      htmlFor="profile-task-assigned"
                      className="block text-[13px] sm:text-[13.5px] font-medium text-[#313538] mb-1.5 pl-1.5 truncate"
                    >
                      วันที่สั่งงาน
                    </label>
                    <input
                      id="profile-task-assigned"
                      type="date"
                      value={editTaskAssignedDate}
                      onChange={(e) => {
                        setEditTaskAssignedDate(e.target.value);
                        if (editTaskError) setEditTaskError(null);
                      }}
                      className="benchama-input block w-full min-w-0 max-w-full box-border h-[44px] sm:h-[46px] px-2.5 sm:px-3.5 text-[12.5px] sm:text-[14px] tabular-nums appearance-none"
                    />
                  </div>

                  <div className="min-w-0">
                    <label
                      htmlFor="profile-task-due"
                      className="block text-[13px] sm:text-[13.5px] font-medium text-[#313538] mb-1.5 pl-1.5 truncate"
                    >
                      กำหนดส่ง
                    </label>
                    <input
                      id="profile-task-due"
                      type="date"
                      min={editTaskAssignedDate || undefined}
                      value={editTaskDueDate}
                      onChange={(e) => {
                        setEditTaskDueDate(e.target.value);
                        if (editTaskError) setEditTaskError(null);
                      }}
                      className="benchama-input block w-full min-w-0 max-w-full box-border h-[44px] sm:h-[46px] px-2.5 sm:px-3.5 text-[12.5px] sm:text-[14px] tabular-nums appearance-none"
                    />
                  </div>
                </div>

                <label className="flex items-start gap-3 rounded-2xl bg-[#f4f7fb] px-4 py-3 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={editTaskIsPublic}
                    onChange={(e) => setEditTaskIsPublic(e.target.checked)}
                    className="mt-0.5 w-4 h-4 rounded accent-[var(--app-accent)] shrink-0 cursor-pointer"
                  />
                  <div className="min-w-0">
                    <p className="text-[13.5px] font-semibold text-[#1e293b] leading-snug">
                      แสดงให้ห้องและระดับชั้นอื่นเห็น
                    </p>
                    <p className="text-[11.5px] text-[#64748b] leading-snug mt-0.5">
                      {editTaskIsPublic
                        ? 'ผู้ใช้ทุกคนทุกระดับชั้นจะเห็นงานและปฏิทินนี้'
                        : `เห็นเฉพาะผู้ใช้ที่มีรหัส ${viewerRoom || formatBaseRoomSyncCode(viewerAccount.profile, viewerAccount.handle)} เดียวกัน`}
                    </p>
                  </div>
                </label>

              </form>
            </div>
          </div>
        </ViewportPortal>
      )}

      {/* Edit Post Popup Modal */}
      {editingPostId && (
        <ViewportPortal lockScroll>
          <div
            className="animate-benchama-backdrop fixed inset-0 z-[96] bg-slate-900/35 backdrop-blur-[4px] flex items-center justify-center p-4 sm:p-6 overflow-y-auto"
            role="dialog"
            aria-modal="true"
            aria-labelledby="profile-edit-post-title"
            onClick={() => setEditingPostId(null)}
          >
            <div
              className="benchama-card animate-benchama-modal my-auto w-full max-w-[520px] max-h-[calc(100dvh-2rem)] sm:max-h-[calc(100dvh-3rem)] overflow-y-auto p-5 sm:p-6"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between gap-2 mb-4">
                <button
                  type="button"
                  onClick={() => setEditingPostId(null)}
                  className="h-10 px-4 rounded-full text-[14.5px] font-semibold text-[#5f7690] hover:bg-slate-100 transition-colors cursor-pointer shrink-0"
                >
                  ยกเลิก
                </button>
                <h2
                  id="profile-edit-post-title"
                  className="text-[17px] sm:text-[18px] font-bold text-[#313538] truncate text-center flex-1"
                >
                  แก้ไขโพสต์พูดคุย
                </h2>
                <button
                  type="submit"
                  form="profile-edit-post-form"
                  className="benchama-primary-btn h-10 px-5 text-[14px] font-semibold cursor-pointer shrink-0 shadow-[0_6px_18px_var(--app-accent-shadow)]"
                >
                  บันทึก
                </button>
              </div>

              {editPostError && (
                <div
                  role="alert"
                  className="mb-3.5 flex items-start gap-2 rounded-2xl bg-[#fff1f2] px-4 py-3 text-[13.5px] text-[#b42318]"
                >
                  <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
                  <span>{editPostError}</span>
                </div>
              )}

              <input
                ref={editPostImgInputRef}
                type="file"
                accept="image/*"
                onChange={(e) => void handleEditPostImagePick(e)}
                className="hidden"
              />
              <input
                ref={editPostFileInputRef}
                type="file"
                onChange={(e) => void handleEditPostFilePick(e)}
                className="hidden"
              />

              <form id="profile-edit-post-form" onSubmit={handleSaveEditPost} className="space-y-3.5">
                <RichTextEditor
                  value={editPostText}
                  onChange={(next) => {
                    setEditPostText(next);
                    if (editPostError) setEditPostError(null);
                  }}
                  placeholder="อยากคุยเรื่องอะไรหรือแชร์อะไรดี? (พิมพ์ @ เพื่อแท็กเพื่อน)"
                  minHeightClass="min-h-[116px]"
                  autoFocus
                  ariaLabel="เนื้อหาโพสต์"
                  accounts={accountsList}
                  excludeAccountId={viewerAccount.id}
                />

                {editPostImage && (
                  <div className="relative overflow-hidden rounded-2xl bg-[#f4f7fb]">
                    <img
                      src={editPostImage}
                      alt="ตัวอย่างรูปภาพที่แนบ"
                      className="w-full max-h-[200px] object-cover"
                    />
                    <button
                      type="button"
                      onClick={() => setEditPostImage(null)}
                      aria-label="ลบรูปภาพที่แนบ"
                      className="absolute top-2 right-2 w-8 h-8 rounded-full bg-black/55 hover:bg-black/75 text-white flex items-center justify-center cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                )}

                {editPostFile && (
                  <div className="flex items-center justify-between gap-2 rounded-2xl bg-[#f4f7fb] px-3.5 py-2.5">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <FileText className="w-4 h-4 text-[var(--app-accent)] shrink-0" />
                      <div className="min-w-0">
                        <p className="text-[13px] font-medium text-[#2b3036] truncate">
                          {editPostFile.name}
                        </p>
                        <p className="text-[11px] text-[#6d7e91] tabular-nums">
                          {formatFileSize(editPostFile.size)}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setEditPostFile(null)}
                      aria-label="ลบไฟล์ที่แนบ"
                      className="w-7 h-7 rounded-full hover:bg-white flex items-center justify-center text-[#6d7e91] hover:text-[#b42318] cursor-pointer shrink-0"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                )}

                {selectedEditAttachedTask && (
                  <div className="flex items-center justify-between gap-2 rounded-2xl bg-[#f5f9ff] border border-[#dce9fb] px-3.5 py-2.5">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <ClipboardList className="w-4 h-4 text-[var(--app-accent)] shrink-0" />
                      <div className="min-w-0">
                        <p className="text-[11px] font-medium text-[var(--app-accent)]">
                          {selectedEditAttachedTask.subject}
                        </p>
                        <p className="text-[13.5px] font-semibold text-[#2b3036] truncate">
                          {selectedEditAttachedTask.title}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setEditPostTaskId(null)}
                      aria-label="ลบงานที่แนบ"
                      className="w-7 h-7 rounded-full hover:bg-white flex items-center justify-center text-[#6d7e91] hover:text-[#b42318] cursor-pointer shrink-0"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                )}

                {showEditTaskPicker && (
                  <div className="animate-benchama-card rounded-[24px] bg-[#f4f7fb] p-2.5 space-y-1.5 max-h-[180px] overflow-y-auto">
                    <p className="text-[12.5px] font-semibold text-[#5f7690] px-1.5 mb-1">
                      เลือกงานจากหน้างานมาแนบในโพสต์
                    </p>
                    {tasks.length === 0 ? (
                      <p className="text-[13px] text-[#7c8c9e] text-center py-3">
                        ยังไม่มีงานในหน้างาน
                      </p>
                    ) : (
                      tasks.map((t) => {
                        const active = editPostTaskId === t.id;
                        return (
                          <button
                            key={t.id}
                            type="button"
                            onClick={() => {
                              setEditPostTaskId(active ? null : t.id);
                              setShowEditTaskPicker(false);
                            }}
                            className={`w-full text-left px-3 py-2 rounded-[14px] transition-colors cursor-pointer ${
                              active
                                ? 'bg-[var(--app-accent-tint)] text-[var(--app-accent)]'
                                : 'bg-white hover:bg-[#eef5ff] text-[#2b3036]'
                            }`}
                          >
                            <p className="text-[11px] text-[#5f7690]">{t.subject}</p>
                            <p className="text-[13.5px] font-semibold truncate">{t.title}</p>
                          </button>
                        );
                      })
                    )}
                  </div>
                )}

                {editPostCard && (
                  <div className="flex items-center justify-between gap-2 rounded-2xl bg-[#f5f3ff] border border-[#ddd6fe] px-3.5 py-2.5">
                    <div className="flex items-center gap-2.5 min-w-0">
                      {editPostCard === 'stars' ? (
                        <Star className="w-4 h-4 text-[#eab308] shrink-0" fill="#facc15" />
                      ) : (
                        <IdCard className="w-4 h-4 text-[#7c3aed] shrink-0" />
                      )}
                      <p className="text-[13px] font-semibold text-[#312e81] truncate">
                        {editPostCard === 'stars'
                          ? 'แนบการ์ดดาวของคุณแล้ว'
                          : 'แนบการ์ด BenchamaID ของคุณแล้ว'}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setEditPostCard(null)}
                      aria-label="ลบการ์ดที่แนบ"
                      className="w-7 h-7 rounded-full hover:bg-white flex items-center justify-center text-[#6d7e91] hover:text-[#b42318] cursor-pointer shrink-0"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => editPostImgInputRef.current?.click()}
                    className="h-[42px] px-4 rounded-full bg-[#f4f7fb] hover:bg-[#e8eff7] text-[13.5px] font-medium text-[#313538] inline-flex items-center gap-1.5 active:scale-95 transition-all cursor-pointer"
                  >
                    <ImagePlus className="w-[18px] h-[18px] text-[var(--app-accent)]" />
                    <span>รูปภาพ</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => editPostFileInputRef.current?.click()}
                    className="h-[42px] px-4 rounded-full bg-[#f4f7fb] hover:bg-[#e8eff7] text-[13.5px] font-medium text-[#313538] inline-flex items-center gap-1.5 active:scale-95 transition-all cursor-pointer"
                  >
                    <Paperclip className="w-[18px] h-[18px] text-[var(--app-accent)]" />
                    <span>แนบไฟล์</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowEditTaskPicker((prev) => !prev)}
                    className="h-[42px] px-4 rounded-full bg-[#f4f7fb] hover:bg-[#e8eff7] text-[13.5px] font-medium text-[#313538] inline-flex items-center gap-1.5 active:scale-95 transition-all cursor-pointer"
                  >
                    <ClipboardList className="w-[18px] h-[18px] text-[var(--app-accent)]" />
                    <span>แนบงาน</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setEditPostCard((prev) => (prev === 'profile' ? null : 'profile'))
                    }
                    className={`h-[42px] px-4 rounded-full text-[13.5px] font-medium inline-flex items-center gap-1.5 active:scale-95 transition-all cursor-pointer ${
                      editPostCard === 'profile'
                        ? 'bg-[#ede9fe] text-[#6d28d9] ring-1 ring-[#c4b5fd]'
                        : 'bg-[#f4f7fb] hover:bg-[#e8eff7] text-[#313538]'
                    }`}
                  >
                    <IdCard className="w-[18px] h-[18px]" />
                    <span>การ์ด ID</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setEditPostCard((prev) => (prev === 'stars' ? null : 'stars'))
                    }
                    className={`h-[42px] px-4 rounded-full text-[13.5px] font-medium inline-flex items-center gap-1.5 active:scale-95 transition-all cursor-pointer ${
                      editPostCard === 'stars'
                        ? 'bg-[#fef9c3] text-[#854d0e] ring-1 ring-[#fde047]'
                        : 'bg-[#f4f7fb] hover:bg-[#e8eff7] text-[#313538]'
                    }`}
                  >
                    <Star className="w-[18px] h-[18px]" fill="#facc15" stroke="#ca8a04" />
                    <span>การ์ดดาว</span>
                  </button>
                </div>

              </form>
            </div>
          </div>
        </ViewportPortal>
      )}

      {detailTarget && (
        <SharedContentDetailView
          kind={detailTarget.kind}
          contentId={detailTarget.id}
          viewerAccount={viewerAccount}
          onClose={() => setDetailTarget(null)}
          onOpenRelated={(nextKind, nextId) =>
            setDetailTarget({ kind: nextKind, id: nextId })
          }
        />
      )}

      {shareState && (
        <ShareToDmPickerModal
          currentAccount={viewerAccount}
          sharedCard={shareState.card}
          title={shareState.kind === 'post' ? 'แชร์โพสต์ไปยังข้อความ' : 'แชร์งานไปยังข้อความ'}
          onClose={() => setShareState(null)}
          onSent={() => {
            if (shareState.kind === 'post') {
              incrementPostShareCount(shareState.id);
              setPosts(listPosts());
            } else {
              incrementTaskShareCount(shareState.id);
              setTasks(listTasks());
            }
          }}
        />
      )}
    </section>
  );
}
