import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
  type KeyboardEvent as ReactKeyboardEvent,
} from 'react';
import {
  AlertCircle,
  Check,
  ChevronLeft,
  ClipboardList,
  Download,
  FileText,
  Globe,
  Heart,
  IdCard,
  ImagePlus,
  MessageCircle,
  MessageSquareText,
  MoreHorizontal,
  Paperclip,
  Pencil,
  Plus,
  Reply,
  Send,
  Share2,
  Star,
  Trash2,
  User,
  Users,
  X,
} from './AppIcons';
import {
  formatBaseRoomSyncCode,
  formatClassLabel,
  isModeratorDeleteAccount,
  listAllAccounts,
  resizeImageFileToDataUrl,
  subscribeAccountsUpdated,
  type BenchamaAccount,
} from '../lib/benchamaAuth';
import {
  addTaskComment,
  deleteTask,
  deleteTaskComment,
  formatThaiDateFromKey,
  formatThaiDateTimeShort,
  getTodayDateKey,
  incrementTaskShareCount,
  listTasks,
  toggleHideTaskComment,
  toggleTaskCommentReaction,
  toggleTaskCompletion,
  toggleTaskReaction,
  updateTask,
  updateTaskComment,
  upsertTaskFromCloud,
  type TaskItem,
} from '../lib/benchamaData';
import {
  addPostComment,
  deletePost,
  deletePostComment,
  fileToPostAttachment,
  formatFileSize,
  incrementPostShareCount,
  listPosts,
  toggleCommentReaction,
  toggleHidePostComment,
  togglePostReaction,
  updatePost,
  updatePostComment,
  upsertPostFromCloud,
  type DiscussionPost,
  type PostAttachedCard,
  type PostCommentReplyRef,
  type PostFileAttachment,
} from '../lib/benchamaDiscussion';
import {
  subscribePostByIdFromCloud,
  subscribeTaskByIdFromCloud,
} from '../lib/benchamaCloudSync';
import {
  buildPostDmCard,
  buildProfileDmCard,
  buildStarsDmCard,
  buildTaskDmCard,
  type DmSharedCard,
} from '../lib/benchamaDm';
import { DATA_EVENTS } from '../lib/benchamaEvents';
import { VerifiedBadge } from './VerifiedBadge';
import { DmSharedCardBubble } from './DmSharedCardView';
import { HeartLikeControl } from './EmojiReactionBar';
import { MentionSuggestions, sendMentionNotifications } from './MentionTools';
import { RichCommentsSection } from './RichCommentsSection';
import { RichTextContent, RichTextEditor } from './RichTextTools';
import { useAnimatedClose } from '../lib/useAnimatedClose';
import { useProfilePreview } from './ProfilePreviewContext';
import { ShareToDmPickerModal } from './ShareToDmPickerModal';
import { ViewportPortal } from './ViewportPortal';

interface SharedContentDetailViewProps {
  kind: 'post' | 'task';
  contentId: string;
  viewerAccount: BenchamaAccount | null;
  countShareOnLoad?: boolean;
  standalonePage?: boolean;
  zIndexClass?: string;
  onClose: () => void;
  onOpenProfile?: (accountOrId: BenchamaAccount | string) => void;
  onOpenRelated?: (kind: 'post' | 'task', id: string) => void;
}

const DETAIL_CONTENT_MASK_GRADIENT =
  'linear-gradient(to bottom, transparent 0px, rgba(0, 0, 0, 0.55) 5px, #000 12px, #000 calc(100% - 12px), rgba(0, 0, 0, 0.55) calc(100% - 5px), transparent 100%)';

export function SharedContentDetailView({
  kind,
  contentId,
  viewerAccount,
  countShareOnLoad = false,
  standalonePage = false,
  zIndexClass = 'z-[92]',
  onClose,
  onOpenProfile,
  onOpenRelated,
}: SharedContentDetailViewProps) {
  const { isClosing, triggerClose } = useAnimatedClose(onClose);
  const handleClose = standalonePage ? onClose : triggerClose;
  const { openProfile: ctxOpenProfile } = useProfilePreview();
  const handleOpenProfile = (target: BenchamaAccount | string | null | undefined) => {
    if (!target || !viewerAccount) return;
    if (onOpenProfile) {
      onOpenProfile(target);
    } else {
      ctxOpenProfile(target);
    }
  };

  const [posts, setPosts] = useState<DiscussionPost[]>(() => listPosts());
  const [tasks, setTasks] = useState<TaskItem[]>(() => listTasks());
  const [accountsVersion, setAccountsVersion] = useState(0);
  const [showShareModal, setShowShareModal] = useState(false);
  const [showCompletions, setShowCompletions] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [lightboxImage, setLightboxImage] = useState<string | null>(null);
  const [openOwnerMenu, setOpenOwnerMenu] = useState(false);
  const [fallbackDetailTarget, setFallbackDetailTarget] = useState<{
    kind: 'post' | 'task';
    id: string;
  } | null>(null);
  const commentsSectionRef = useRef<HTMLDivElement | null>(null);
  const shareCountedRef = useRef<string | null>(null);

  // Floating bottom comment composer state
  const [draftText, setDraftText] = useState('');
  const [draftCursorPos, setDraftCursorPos] = useState(0);
  const [draftImage, setDraftImage] = useState<string | null>(null);
  const [draftFile, setDraftFile] = useState<PostFileAttachment | null>(null);
  const [draftTaskId, setDraftTaskId] = useState<string | null>(null);
  const [draftCard, setDraftCard] = useState<PostAttachedCard | null>(null);
  const [showAttachMenu, setShowAttachMenu] = useState(false);
  const [showCommentTaskPicker, setShowCommentTaskPicker] = useState(false);
  const [draftError, setDraftError] = useState<string | null>(null);
  const [replyingTo, setReplyingTo] = useState<PostCommentReplyRef | null>(null);
  const commentInputRef = useRef<HTMLTextAreaElement | null>(null);
  const imgInputRef = useRef<HTMLInputElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Edit Post popup modal state
  const [isEditPostOpen, setIsEditPostOpen] = useState(false);
  const [editPostText, setEditPostText] = useState('');
  const [editPostImage, setEditPostImage] = useState<string | null>(null);
  const [editPostFile, setEditPostFile] = useState<PostFileAttachment | null>(null);
  const [editPostTaskId, setEditPostTaskId] = useState<string | null>(null);
  const [editPostCard, setEditPostCard] = useState<PostAttachedCard | null>(null);
  const [showEditPostTaskPicker, setShowEditPostTaskPicker] = useState(false);
  const [editPostError, setEditPostError] = useState<string | null>(null);
  const editPostImgInputRef = useRef<HTMLInputElement | null>(null);
  const editPostFileInputRef = useRef<HTMLInputElement | null>(null);

  // Edit Task popup modal state
  const [isEditTaskOpen, setIsEditTaskOpen] = useState(false);
  const [editTaskTitle, setEditTaskTitle] = useState('');
  const [editTaskSubject, setEditTaskSubject] = useState('');
  const [editTaskDescription, setEditTaskDescription] = useState('');
  const [editTaskAssignedDate, setEditTaskAssignedDate] = useState(() => getTodayDateKey());
  const [editTaskDueDate, setEditTaskDueDate] = useState('');
  const [editTaskIsPublic, setEditTaskIsPublic] = useState(false);
  const [editTaskError, setEditTaskError] = useState<string | null>(null);

  useEffect(() => {
    const syncPosts = () => setPosts(listPosts());
    const syncTasks = () => setTasks(listTasks());
    const unsubAcc = subscribeAccountsUpdated(() => setAccountsVersion((v) => v + 1));
    window.addEventListener(DATA_EVENTS.posts, syncPosts);
    window.addEventListener(DATA_EVENTS.tasks, syncTasks);

    const unsubDoc =
      kind === 'post'
        ? subscribePostByIdFromCloud(contentId, (cloudPost) => {
            if (cloudPost) upsertPostFromCloud(cloudPost);
          })
        : subscribeTaskByIdFromCloud(contentId, (cloudTask) => {
            if (cloudTask) upsertTaskFromCloud(cloudTask);
          });

    return () => {
      unsubAcc();
      unsubDoc();
      window.removeEventListener(DATA_EVENTS.posts, syncPosts);
      window.removeEventListener(DATA_EVENTS.tasks, syncTasks);
    };
  }, [kind, contentId]);

  useEffect(() => {
    if (!notice) return;
    const t = window.setTimeout(() => setNotice(null), 2600);
    return () => window.clearTimeout(t);
  }, [notice]);

  useEffect(() => {
    setReplyingTo(null);
  }, [kind, contentId]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (
        e.key === 'Escape' &&
        !showShareModal &&
        !lightboxImage &&
        !isEditPostOpen &&
        !isEditTaskOpen &&
        !showCommentTaskPicker &&
        !fallbackDetailTarget
      ) {
        if (replyingTo) {
          setReplyingTo(null);
          return;
        }
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [
    onClose,
    replyingTo,
    showShareModal,
    lightboxImage,
    isEditPostOpen,
    isEditTaskOpen,
    showCommentTaskPicker,
    fallbackDetailTarget,
  ]);

  const { accountsList, accountsMap } = useMemo(() => {
    void accountsVersion;
    const list = listAllAccounts();
    const map = new Map<string, BenchamaAccount>();
    for (const acc of list) map.set(acc.id, acc);
    return { accountsList: list, accountsMap: map };
  }, [accountsVersion]);

  const tasksMap = useMemo(() => {
    const map = new Map<string, TaskItem>();
    for (const t of tasks) map.set(t.id, t);
    return map;
  }, [tasks]);

  const post = useMemo(
    () => (kind === 'post' ? posts.find((p) => p.id === contentId) ?? null : null),
    [kind, posts, contentId]
  );

  const task = useMemo(
    () => (kind === 'task' ? tasks.find((t) => t.id === contentId) ?? null : null),
    [kind, tasks, contentId]
  );

  const attachedTask = useMemo(() => {
    if (!post?.attachedTaskId) return null;
    return tasksMap.get(post.attachedTaskId) ?? null;
  }, [post?.attachedTaskId, tasksMap]);

  const selectedDraftTask = draftTaskId ? tasksMap.get(draftTaskId) ?? null : null;
  const selectedEditPostTask = editPostTaskId
    ? tasksMap.get(editPostTaskId) ?? null
    : null;

  const canModDelete = Boolean(
    viewerAccount && isModeratorDeleteAccount(viewerAccount.handle)
  );
  const viewerSyncCode = viewerAccount
    ? formatBaseRoomSyncCode(viewerAccount.profile, viewerAccount.handle)
    : '';

  const shareCard: DmSharedCard | null = useMemo(() => {
    if (kind === 'post' && post) {
      const author = accountsMap.get(post.createdByAccountId);
      return buildPostDmCard({
        postId: post.id,
        authorAccountId: post.createdByAccountId,
        authorName: author?.profile.displayName || author?.handle || 'ผู้ใช้',
        authorHandle: author?.handle || 'user',
        text: post.text,
        hasImage: Boolean(post.imageDataUrl),
        hasFile: Boolean(post.fileAttachment),
        createdAt: post.createdAt,
      });
    }
    if (kind === 'task' && task) {
      const author = accountsMap.get(task.createdByAccountId);
      return buildTaskDmCard({
        taskId: task.id,
        authorAccountId: task.createdByAccountId,
        authorName: author?.profile.displayName || author?.handle || 'ผู้ใช้',
        authorHandle: author?.handle || 'user',
        title: task.title,
        subject: task.subject,
        description: task.description,
        assignedDate: task.assignedDate,
        dueDate: task.dueDate,
      });
    }
    return null;
  }, [kind, post, task, accountsMap]);

  // Count share once per session when someone opens this post/task via a shared link URL
  const loadedEntityExists = kind === 'post' ? Boolean(post) : Boolean(task);
  useEffect(() => {
    if (!countShareOnLoad || !loadedEntityExists) return;
    const key = `${kind}:${contentId}`;
    if (shareCountedRef.current === key) return;
    shareCountedRef.current = key;
    const storageKey = `benchamaid_shared_visit_${key}`;
    try {
      if (sessionStorage.getItem(storageKey)) return;
      sessionStorage.setItem(storageKey, '1');
    } catch {
      // Ignore storage restrictions
    }
    if (kind === 'post') {
      setPosts(incrementPostShareCount(contentId));
    } else {
      setTasks(incrementTaskShareCount(contentId));
    }
  }, [countShareOnLoad, loadedEntityExists, kind, contentId]);

  const openTaskDetail = (taskId: string) => {
    if (onOpenRelated) {
      onOpenRelated('task', taskId);
    } else {
      setFallbackDetailTarget({ kind: 'task', id: taskId });
    }
  };

  const scrollToComments = () => {
    commentsSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    window.setTimeout(() => {
      commentInputRef.current?.focus();
    }, 280);
  };

  const countUniqueLikes = (reactions: { accountId: string }[] | undefined) => {
    if (!reactions || reactions.length === 0) return 0;
    return new Set(reactions.map((r) => r.accountId).filter(Boolean)).size;
  };

  const handlePickCommentImage = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setDraftError('กรุณาเลือกไฟล์รูปภาพเท่านั้น');
      return;
    }
    try {
      const dataUrl = await resizeImageFileToDataUrl(file, 760, 0.76);
      setDraftImage(dataUrl);
      setDraftError(null);
    } catch {
      setDraftError('ไม่สามารถอ่านไฟล์รูปภาพได้');
    }
  };

  const handlePickCommentFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const att = await fileToPostAttachment(file);
      setDraftFile(att);
      setDraftError(null);
    } catch (err) {
      setDraftError(err instanceof Error ? err.message : 'ไม่สามารถแนบไฟล์ได้');
    }
  };

  const canSendComment = Boolean(
    viewerAccount &&
      (draftText.trim() || draftImage || draftFile || draftTaskId || draftCard)
  );

  const handleSendComment = (e?: FormEvent) => {
    if (e) e.preventDefault();
    if (!viewerAccount || !canSendComment) return;
    const cleanText = draftText.trim();
    const activeReply = replyingTo;

    if (kind === 'post' && post) {
      const res = addPostComment({
        postId: post.id,
        accountId: viewerAccount.id,
        text: cleanText,
        imageDataUrl: draftImage,
        fileAttachment: draftFile,
        attachedTaskId: draftTaskId,
        attachedCard: draftCard,
        replyTo: activeReply,
      });
      if (res.ok) setPosts(res.posts);
    } else if (kind === 'task' && task) {
      const res = addTaskComment({
        taskId: task.id,
        accountId: viewerAccount.id,
        text: cleanText,
        imageDataUrl: draftImage,
        fileAttachment: draftFile,
        attachedTaskId: draftTaskId,
        attachedCard: draftCard,
        replyTo: activeReply,
      });
      if (res.ok) setTasks(res.tasks);
    } else {
      return;
    }

    if (cleanText) {
      sendMentionNotifications({
        text: cleanText,
        authorAccount: viewerAccount,
        sourceType: 'comment',
        sourceId: contentId,
        excerpt: `${kind === 'task' ? 'งาน: ' : ''}${cleanText}`,
        allAccounts: accountsList,
      });
    }

    setDraftText('');
    setDraftCursorPos(0);
    setDraftImage(null);
    setDraftFile(null);
    setDraftTaskId(null);
    setDraftCard(null);
    setReplyingTo(null);
    setShowAttachMenu(false);
    setDraftError(null);
    if (!activeReply) {
      window.setTimeout(() => {
        commentsSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
      }, 80);
    }
  };

  const handleComposerKeyDown = (e: ReactKeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSendComment();
    }
  };

  // Post Edit / Delete handlers
  const handleOpenEditPost = () => {
    if (!post) return;
    setOpenOwnerMenu(false);
    setEditPostText(post.text);
    setEditPostImage(post.imageDataUrl);
    setEditPostFile(post.fileAttachment);
    setEditPostTaskId(post.attachedTaskId);
    setEditPostCard(post.attachedCard ?? null);
    setShowEditPostTaskPicker(false);
    setEditPostError(null);
    setIsEditPostOpen(true);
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
    if (!viewerAccount || !post) return;
    setEditPostError(null);
    const res = updatePost({
      postId: post.id,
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
    setIsEditPostOpen(false);
  };

  const handleDeleteCurrentPost = () => {
    if (!viewerAccount || !post) return;
    setOpenOwnerMenu(false);
    setPosts(deletePost(post.id, viewerAccount.id, canModDelete));
    onClose();
  };

  // Task Edit / Delete handlers
  const handleOpenEditTask = () => {
    if (!task) return;
    setOpenOwnerMenu(false);
    setEditTaskTitle(task.title);
    setEditTaskSubject(task.subject);
    setEditTaskDescription(task.description);
    setEditTaskAssignedDate(task.assignedDate);
    setEditTaskDueDate(task.dueDate || '');
    setEditTaskIsPublic(Boolean(task.isPublic));
    setEditTaskError(null);
    setIsEditTaskOpen(true);
  };

  const handleSaveEditTask = (e: FormEvent) => {
    e.preventDefault();
    if (!viewerAccount || !task) return;
    setEditTaskError(null);
    const res = updateTask({
      taskId: task.id,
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
    setIsEditTaskOpen(false);
  };

  const handleDeleteCurrentTask = () => {
    if (!viewerAccount || !task) return;
    setOpenOwnerMenu(false);
    setTasks(deleteTask(task.id, viewerAccount.id, canModDelete));
    onClose();
  };

  const isMissing = (kind === 'post' && !post) || (kind === 'task' && !task);
  const headerTitle = kind === 'post' ? 'โพสต์' : 'รายละเอียดงาน';

  const mainContent = (
    <main
      className={`benchama-backdrop relative h-dvh w-full flex flex-col overflow-hidden ${
        standalonePage
          ? ''
          : isClosing
            ? 'animate-benchama-slide-right-exit'
            : 'animate-benchama-slide-right'
      }`}
    >
      {/* Unmasked Non-Scrolling Top Header Bar */}
      <header
        className="relative z-30 shrink-0 px-5 sm:px-6"
        style={{
          paddingTop: 'calc(env(safe-area-inset-top, 0px) + 1.2rem)',
          paddingBottom: '0.5rem',
        }}
      >
        <div className="relative z-10 w-full max-w-[680px] mx-auto min-h-[48px] flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={handleClose}
            aria-label="ย้อนกลับ"
            className="w-[46px] h-[46px] rounded-full bg-white/92 hover:bg-white shadow-[0_6px_18px_rgba(15,23,42,0.1)] text-[#2b3036] flex items-center justify-center active:scale-[0.94] transition-all shrink-0 cursor-pointer"
          >
            <ChevronLeft className="w-6 h-6" strokeWidth={2.3} />
          </button>

          <div className="pointer-events-none absolute left-1/2 -translate-x-1/2 max-w-[calc(100%-120px)] flex items-center justify-center gap-1.5 min-w-0 [text-shadow:0_1px_12px_rgba(255,255,255,0.92)]">
            {kind === 'post' ? (
              <MessageSquareText className="w-4 h-4 text-[#2563eb] shrink-0" />
            ) : (
              <ClipboardList className="w-4 h-4 text-[#2563eb] shrink-0" />
            )}
            <h1 className="text-[17px] sm:text-[18px] font-bold text-[#1e293b] truncate">
              {headerTitle}
            </h1>
          </div>

          <span className="w-[46px] shrink-0" aria-hidden="true" />
        </div>
      </header>

      {/* Scrollable Content Region ONLY (bounded strictly between header & bottom comment bar) */}
      <div
        className="relative z-10 flex-1 min-h-0 flex flex-col"
        style={{
          WebkitMaskImage: DETAIL_CONTENT_MASK_GRADIENT,
          maskImage: DETAIL_CONTENT_MASK_GRADIENT,
        }}
      >
        <div className="flex-1 min-h-0 w-full overflow-y-auto overflow-x-hidden overscroll-y-contain touch-pan-y">
          <div
            className="w-full max-w-[680px] mx-auto px-4 sm:px-6 pt-4"
            style={{
              paddingBottom:
                viewerAccount && !isMissing
                  ? '1.25rem'
                  : 'calc(env(safe-area-inset-bottom, 0px) + 2rem)',
            }}
          >
            {isMissing ? (
              <div className="benchama-card animate-benchama-card p-8 text-center">
                <div className="w-14 h-14 mx-auto rounded-full bg-slate-100 text-[#64748b] flex items-center justify-center mb-4">
                  <Trash2 className="w-7 h-7" strokeWidth={1.9} />
                </div>
                <h2 className="text-[20px] font-bold text-[#1e293b]">
                  {kind === 'post' ? 'โพสต์นี้ถูกลบไปแล้ว' : 'งานนี้ถูกลบไปแล้ว'}
                </h2>
                <p className="mt-2 text-[14px] text-[#64748b] leading-relaxed">
                  เจ้าของอาจลบเนื้อหานี้ออกไปแล้ว หรือลิงก์อาจไม่ถูกต้อง
                </p>
                <button
                  type="button"
                  onClick={handleClose}
                  className="benchama-primary-btn mt-6 h-[44px] px-7 text-[15px] font-semibold cursor-pointer"
                >
                  {viewerAccount ? 'กลับสู่หน้าเดิม' : 'เข้าสู่ระบบ BenchamaID'}
                </button>
              </div>
            ) : kind === 'post' && post ? (
              (() => {
                const author = accountsMap.get(post.createdByAccountId) ?? null;
                const authorName =
                  author?.profile.displayName || author?.handle || 'ผู้ใช้';
                const likeCount = countUniqueLikes(post.reactions);
                const isPostOwner = Boolean(
                  viewerAccount && post.createdByAccountId === viewerAccount.id
                );

                return (
                  <div className="space-y-4">
                    <article className="benchama-card animate-benchama-card px-5 py-5 sm:px-6">
                      <div className="flex items-start justify-between gap-3">
                        <button
                          type="button"
                          disabled={!viewerAccount}
                          onClick={() =>
                            handleOpenProfile(author ?? post.createdByAccountId)
                          }
                          className={`flex items-center gap-3 min-w-0 text-left ${
                            viewerAccount
                              ? 'cursor-pointer hover:opacity-85 transition-opacity'
                              : 'cursor-default'
                          }`}
                        >
                          <div className="w-10 h-10 rounded-full bg-[#eef5ff] border-2 border-[#c8dfff] flex items-center justify-center overflow-hidden shrink-0">
                            {author?.profile.avatarDataUrl ? (
                              <img
                                src={author.profile.avatarDataUrl}
                                alt={authorName}
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              <User className="w-5 h-5 text-[#5a9fff]" />
                            )}
                          </div>
                          <div className="min-w-0">
                            <p className="text-[15px] font-bold text-[#2b3036] hover:text-[var(--app-accent)] flex items-center gap-1 min-w-0 leading-tight">
                              <span className="truncate">{authorName}</span>
                              <VerifiedBadge
                                handle={author?.handle}
                                className="w-[15px] h-[15px]"
                              />
                              {author && formatClassLabel(author.profile, author.handle) && (
                                <span className="text-[12.5px] font-normal text-[#607286] shrink-0">
                                  · {formatClassLabel(author.profile, author.handle)}
                                </span>
                              )}
                            </p>
                            <p className="text-[12px] text-[#6e7e91] tabular-nums">
                              @{author?.handle || 'user'} ·{' '}
                              {formatThaiDateTimeShort(post.createdAt)}
                              {post.editedAt && (
                                <span className="text-[#8492a2]"> (แก้ไขแล้ว)</span>
                              )}
                            </p>
                          </div>
                        </button>

                        {viewerAccount && (isPostOwner || canModDelete) && (
                          <div className="relative shrink-0">
                            <button
                              type="button"
                              onClick={() => setOpenOwnerMenu((v) => !v)}
                              aria-label="จัดการโพสต์"
                              aria-expanded={openOwnerMenu}
                              className="w-9 h-9 -mr-1.5 -mt-1 rounded-full flex items-center justify-center text-[#8492a2] hover:text-[#2b3036] hover:bg-slate-100 transition-colors cursor-pointer"
                            >
                              <MoreHorizontal className="w-[19px] h-[19px]" />
                            </button>

                            {openOwnerMenu && (
                              <>
                                <div
                                  className="fixed inset-0 z-30"
                                  onClick={() => setOpenOwnerMenu(false)}
                                />
                                <div
                                  role="menu"
                                  className="animate-benchama-modal origin-top-right absolute right-0 top-9 z-40 min-w-[148px] rounded-[22px] bg-white border border-slate-100 shadow-[0_14px_34px_rgba(15,23,42,0.14)] p-1.5 space-y-0.5"
                                >
                                  {isPostOwner && (
                                    <button
                                      type="button"
                                      role="menuitem"
                                      onClick={handleOpenEditPost}
                                      className="w-full h-9 px-3 rounded-full flex items-center gap-2 text-[13.5px] font-medium text-[#2b3036] hover:bg-[#f2f7ff] transition-colors cursor-pointer"
                                    >
                                      <Pencil className="w-4 h-4 text-[#5f7690]" />
                                      <span>แก้ไข</span>
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    role="menuitem"
                                    onClick={handleDeleteCurrentPost}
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

                      {post.text && (
                        <RichTextContent
                          text={post.text}
                          accountsMap={accountsMap}
                          className="mt-3 text-[15px] text-[#2e353d]"
                        />
                      )}

                      {post.imageDataUrl && (
                        <button
                          type="button"
                          onClick={() => setLightboxImage(post.imageDataUrl)}
                          className="mt-3 block w-full overflow-hidden rounded-2xl bg-[#f4f7fb] cursor-zoom-in"
                        >
                          <img
                            src={post.imageDataUrl}
                            alt="รูปภาพประกอบโพสต์"
                            className="w-full max-h-[520px] object-contain mx-auto"
                          />
                        </button>
                      )}

                      {post.fileAttachment &&
                        post.fileAttachment.dataUrl.startsWith('data:') && (
                          <a
                            href={post.fileAttachment.dataUrl}
                            download={post.fileAttachment.name}
                            rel="noopener noreferrer"
                            className="mt-3 flex items-center justify-between gap-3 rounded-2xl bg-[#f4f7fb] hover:bg-[#ebf1f8] px-4 py-3 transition-colors"
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <span className="w-9 h-9 rounded-full bg-white text-[var(--app-accent)] flex items-center justify-center shrink-0 shadow-sm">
                                <FileText className="w-4 h-4" />
                              </span>
                              <div className="min-w-0">
                                <p className="text-[13.5px] font-semibold text-[#2b3036] truncate">
                                  {post.fileAttachment.name}
                                </p>
                                <p className="text-[11.5px] text-[#6d7e91] tabular-nums">
                                  {formatFileSize(post.fileAttachment.size)}
                                </p>
                              </div>
                            </div>
                            <Download className="w-4 h-4 text-[#5f7690] shrink-0" />
                          </a>
                        )}

                      {post.attachedTaskId && (
                        <div className="mt-3">
                          {attachedTask ? (
                            <button
                              type="button"
                              onClick={() => openTaskDetail(attachedTask.id)}
                              className="w-full text-left rounded-2xl bg-[#f5f9ff] hover:bg-[#ebf3ff] border border-[#dce9fb] px-4 py-3 transition-colors cursor-pointer"
                            >
                              <div className="flex items-start gap-2.5">
                                <span className="w-8 h-8 rounded-full bg-white text-[var(--app-accent)] flex items-center justify-center shrink-0 mt-0.5 shadow-sm">
                                  <ClipboardList className="w-4 h-4" />
                                </span>
                                <div className="min-w-0 flex-1">
                                  <p className="text-[11.5px] font-medium text-[var(--app-accent)]">
                                    งานที่แนบ
                                    {attachedTask.subject.trim()
                                      ? ` · ${attachedTask.subject}`
                                      : ''}
                                  </p>
                                  <p className="text-[14.5px] font-bold text-[#2b3036] break-words">
                                    {attachedTask.title}
                                  </p>
                                  <p className="text-[12px] text-[#5f7690] tabular-nums">
                                    {attachedTask.dueDate
                                      ? `กำหนดส่ง ${formatThaiDateFromKey(attachedTask.dueDate)}`
                                      : `สั่งงาน ${formatThaiDateFromKey(attachedTask.assignedDate)}`}
                                    {' · '}ทำแล้ว {attachedTask.completions.length} คน
                                  </p>
                                </div>
                              </div>
                            </button>
                          ) : (
                            <div className="rounded-2xl bg-[#f5f9ff] border border-[#dce9fb] px-4 py-3">
                              <p className="text-[13px] text-[#6d7e91]">
                                งานที่แนบไว้ถูกลบออกจากหน้างานแล้ว
                              </p>
                            </div>
                          )}
                        </div>
                      )}

                      {post.attachedCard && author && (
                        <div className="mt-3 flex justify-start">
                          <DmSharedCardBubble
                            card={
                              post.attachedCard === 'stars'
                                ? buildStarsDmCard(author)
                                : buildProfileDmCard(author)
                            }
                            accountsById={accountsMap}
                            isMine={false}
                            onOpenProfile={
                              viewerAccount
                                ? (target) => handleOpenProfile(target)
                                : undefined
                            }
                          />
                        </div>
                      )}

                      <div className="mt-3.5 pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2 flex-wrap">
                          {viewerAccount ? (
                            <HeartLikeControl
                              currentAccountId={viewerAccount.id}
                              reactions={post.reactions}
                              accountsMap={accountsMap}
                              ownerAccountId={post.createdByAccountId}
                              onToggleLike={() =>
                                setPosts(togglePostReaction(post.id, viewerAccount.id))
                              }
                              onOpenProfile={handleOpenProfile}
                            />
                          ) : (
                            <span className="h-[36px] px-3 rounded-full bg-[#f4f7fb] inline-flex items-center gap-1.5 text-[13.5px] font-medium text-[#4b5b6c] tabular-nums">
                              <Heart weight="fill" className="w-[16px] h-[16px] text-[#ef4444]" />
                              <span>{likeCount}</span>
                            </span>
                          )}

                          <button
                            type="button"
                            onClick={scrollToComments}
                            aria-label={
                              post.comments.length > 0
                                ? `ความคิดเห็น ${post.comments.length}`
                                : 'ความคิดเห็น'
                            }
                            className="h-[40px] min-w-[40px] px-3 rounded-full bg-[#f4f7fb] hover:bg-[#e8eff7] inline-flex items-center justify-center gap-1.5 text-[13.5px] font-medium text-[#4b5b6c] active:scale-95 transition-all cursor-pointer tabular-nums whitespace-nowrap shrink-0"
                          >
                            <MessageCircle className="w-[18px] h-[18px] shrink-0" strokeWidth={2.1} />
                            {post.comments.length > 0 && <span>{post.comments.length}</span>}
                          </button>

                          {viewerAccount && (
                            <button
                              type="button"
                              onClick={() => setShowShareModal(true)}
                              aria-label={
                                (post.shareCount ?? 0) > 0
                                  ? `แชร์โพสต์ (${post.shareCount})`
                                  : 'แชร์โพสต์'
                              }
                              className="h-[40px] min-w-[40px] px-3 rounded-full bg-[#f4f7fb] hover:bg-[#e8eff7] inline-flex items-center justify-center gap-1.5 text-[13.5px] font-medium text-[#4b5b6c] active:scale-95 transition-all cursor-pointer tabular-nums whitespace-nowrap shrink-0"
                            >
                              <Share2 className="w-[18px] h-[18px] shrink-0" strokeWidth={2.1} />
                              {(post.shareCount ?? 0) > 0 && (
                                <span>{post.shareCount}</span>
                              )}
                            </button>
                          )}
                        </div>
                      </div>
                    </article>

                    <div ref={commentsSectionRef}>
                      <RichCommentsSection
                        sourceType="post"
                        sourceId={post.id}
                        ownerAccountId={post.createdByAccountId}
                        viewerAccount={viewerAccount}
                        comments={post.comments}
                        accountsList={accountsList}
                        accountsMap={accountsMap}
                        tasksMap={tasksMap}
                        hideComposer
                        activeReplyCommentId={replyingTo?.commentId ?? null}
                        onReplyComment={(target) => {
                          setReplyingTo(target);
                          window.requestAnimationFrame(() => {
                            commentInputRef.current?.focus();
                          });
                        }}
                        onAddComment={(payload) => {
                          if (!viewerAccount) return;
                          const res = addPostComment({
                            postId: post.id,
                            accountId: viewerAccount.id,
                            text: payload.text,
                            imageDataUrl: payload.imageDataUrl,
                            fileAttachment: payload.fileAttachment,
                            attachedTaskId: payload.attachedTaskId,
                            attachedCard: payload.attachedCard,
                            replyTo: payload.replyTo,
                          });
                          if (res.ok) setPosts(res.posts);
                        }}
                        onUpdateComment={(commentId, payload) => {
                          if (!viewerAccount) return;
                          const res = updatePostComment({
                            postId: post.id,
                            commentId,
                            accountId: viewerAccount.id,
                            text: payload.text,
                            imageDataUrl: payload.imageDataUrl,
                            fileAttachment: payload.fileAttachment,
                            attachedTaskId: payload.attachedTaskId,
                            attachedCard: payload.attachedCard,
                          });
                          if (res.ok) setPosts(res.posts);
                        }}
                        onDeleteComment={(commentId) => {
                          if (!viewerAccount) return;
                          setPosts(
                            deletePostComment(
                              post.id,
                              commentId,
                              viewerAccount.id,
                              canModDelete
                            )
                          );
                        }}
                        onToggleHideComment={(commentId) => {
                          if (!viewerAccount) return;
                          setPosts(
                            toggleHidePostComment({
                              postId: post.id,
                              commentId,
                              accountId: viewerAccount.id,
                            })
                          );
                        }}
                        onReactComment={(commentId) => {
                          if (!viewerAccount) return;
                          setPosts(
                            toggleCommentReaction(post.id, commentId, viewerAccount.id)
                          );
                        }}
                        onOpenImage={(url) => setLightboxImage(url)}
                        onOpenProfile={handleOpenProfile}
                        onOpenTask={openTaskDetail}
                      />
                    </div>
                  </div>
                );
              })()
            ) : task ? (
              (() => {
                const creator = accountsMap.get(task.createdByAccountId) ?? null;
                const creatorName =
                  creator?.profile.displayName || creator?.handle || 'ผู้ใช้';
                const isDoneByMe = viewerAccount
                  ? task.completions.some((c) => c.accountId === viewerAccount.id)
                  : false;
                const previewCompletions = task.completions.slice(0, 3);
                const taskComments = task.comments ?? [];
                const likeCount = countUniqueLikes(task.reactions);
                const isTaskOwner = Boolean(
                  viewerAccount && task.createdByAccountId === viewerAccount.id
                );

                return (
                  <div className="space-y-4">
                    <article className="benchama-card animate-benchama-card px-5 py-5 sm:px-6 sm:py-5">
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-start gap-3 min-w-0 flex-1">
                          <button
                            type="button"
                            disabled={!viewerAccount}
                            onClick={() =>
                              handleOpenProfile(creator ?? task.createdByAccountId)
                            }
                            aria-label={`ดูโปรไฟล์ ${creatorName}`}
                            className={`w-11 h-11 rounded-full bg-[#e8edf2] border border-[#d3dce6] flex items-center justify-center overflow-hidden shrink-0 ${
                              viewerAccount
                                ? 'cursor-pointer hover:ring-2 hover:ring-[var(--app-accent-soft)] transition-all'
                                : 'cursor-default'
                            }`}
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
                              disabled={!viewerAccount}
                              onClick={() =>
                                handleOpenProfile(creator ?? task.createdByAccountId)
                              }
                              className={`text-[15px] font-semibold text-[#7c8c9e] leading-snug text-left inline-flex items-center gap-1 max-w-full min-w-0 ${
                                viewerAccount
                                  ? 'hover:text-[var(--app-accent)] hover:underline underline-offset-2 cursor-pointer'
                                  : 'cursor-default'
                              }`}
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

                        {viewerAccount && (isTaskOwner || canModDelete) && (
                          <div className="relative shrink-0">
                            <button
                              type="button"
                              onClick={() => setOpenOwnerMenu((v) => !v)}
                              aria-label={`จัดการงาน ${task.title}`}
                              aria-expanded={openOwnerMenu}
                              className="w-9 h-9 -mr-1.5 -mt-1 rounded-full flex items-center justify-center text-[#8492a2] hover:text-[#2b3036] hover:bg-slate-100 transition-colors cursor-pointer"
                            >
                              <MoreHorizontal className="w-[19px] h-[19px]" />
                            </button>

                            {openOwnerMenu && (
                              <>
                                <div
                                  className="fixed inset-0 z-30"
                                  onClick={() => setOpenOwnerMenu(false)}
                                />
                                <div
                                  role="menu"
                                  className="animate-benchama-modal origin-top-right absolute right-0 top-9 z-40 min-w-[148px] rounded-[22px] bg-white border border-slate-100 shadow-[0_14px_34px_rgba(15,23,42,0.14)] p-1.5 space-y-0.5"
                                >
                                  {isTaskOwner && (
                                    <button
                                      type="button"
                                      role="menuitem"
                                      onClick={handleOpenEditTask}
                                      className="w-full h-9 px-3 rounded-full flex items-center gap-2 text-[13.5px] font-medium text-[#2b3036] hover:bg-[#f2f7ff] transition-colors cursor-pointer"
                                    >
                                      <Pencil className="w-4 h-4 text-[#5f7690]" />
                                      <span>แก้ไข</span>
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    role="menuitem"
                                    onClick={handleDeleteCurrentTask}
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

                      <h2 className="mt-3.5 text-[18px] sm:text-[19px] leading-snug font-bold text-[#2b3036] break-words">
                        {task.title}
                      </h2>

                      {task.description && (
                        <RichTextContent
                          text={task.description}
                          accountsMap={accountsMap}
                          className="mt-1.5 text-[14.5px] text-[#4b5b6c]"
                        />
                      )}

                      {task.imageDataUrl && (
                        <button
                          type="button"
                          onClick={() => setLightboxImage(task.imageDataUrl ?? null)}
                          className="mt-3 block w-full overflow-hidden rounded-2xl bg-[#f4f7fb] cursor-zoom-in"
                        >
                          <img
                            src={task.imageDataUrl}
                            alt={`รูปภาพประกอบงาน ${task.title}`}
                            className="w-full max-h-[520px] object-contain mx-auto"
                          />
                        </button>
                      )}

                      {task.editedAt && (
                        <p className="mt-2.5 text-[12px] text-[#8492a2]">แก้ไขแล้ว</p>
                      )}

                      {/* Footer: 1st heart, 2nd icon-only tick, 3rd comment, 4th share | completions */}
                      <div className="mt-4 pt-3.5 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2.5">
                        <div className="flex items-center gap-2 min-w-0 flex-wrap">
                          {viewerAccount ? (
                            <HeartLikeControl
                              currentAccountId={viewerAccount.id}
                              reactions={task.reactions}
                              accountsMap={accountsMap}
                              ownerAccountId={task.createdByAccountId}
                              onToggleLike={() =>
                                setTasks(toggleTaskReaction(task.id, viewerAccount.id))
                              }
                              onOpenProfile={handleOpenProfile}
                            />
                          ) : (
                            <span className="h-[36px] px-3 rounded-full bg-[#f4f7fb] inline-flex items-center gap-1.5 text-[13.5px] font-medium text-[#4b5b6c] tabular-nums">
                              <Heart weight="fill" className="w-[16px] h-[16px] text-[#ef4444]" />
                              <span>{likeCount}</span>
                            </span>
                          )}

                          {viewerAccount && (
                            <button
                              type="button"
                              onClick={() =>
                                setTasks(toggleTaskCompletion(task.id, viewerAccount.id))
                              }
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
                          )}

                          <button
                            type="button"
                            onClick={scrollToComments}
                            aria-label={
                              taskComments.length > 0
                                ? `ความคิดเห็น ${taskComments.length}`
                                : 'ความคิดเห็น'
                            }
                            className="h-[40px] min-w-[40px] px-3 rounded-full bg-[#f4f7fb] hover:bg-[#e8eff7] inline-flex items-center justify-center gap-1.5 text-[13.5px] font-medium text-[#4b5b6c] active:scale-95 transition-all cursor-pointer tabular-nums whitespace-nowrap shrink-0"
                          >
                            <MessageCircle className="w-[18px] h-[18px] shrink-0" strokeWidth={2.1} />
                            {taskComments.length > 0 && <span>{taskComments.length}</span>}
                          </button>

                          {viewerAccount && (
                            <button
                              type="button"
                              onClick={() => setShowShareModal(true)}
                              aria-label={
                                (task.shareCount ?? 0) > 0
                                  ? `แชร์งาน (${task.shareCount})`
                                  : 'แชร์งาน'
                              }
                              className="h-[40px] min-w-[40px] px-3 rounded-full bg-[#f4f7fb] hover:bg-[#e8eff7] inline-flex items-center justify-center gap-1.5 text-[13.5px] font-medium text-[#4b5b6c] active:scale-95 transition-all cursor-pointer tabular-nums whitespace-nowrap shrink-0"
                            >
                              <Share2 className="w-[18px] h-[18px] shrink-0" strokeWidth={2.1} />
                              {(task.shareCount ?? 0) > 0 && (
                                <span>{task.shareCount}</span>
                              )}
                            </button>
                          )}
                        </div>

                        <button
                          type="button"
                          onClick={() => setShowCompletions((v) => !v)}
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

                      {showCompletions && (
                        <div className="mt-3 rounded-2xl bg-[#f8fafc] border border-slate-100 p-3.5">
                          {task.completions.length === 0 ? (
                            <p className="text-[13px] text-[#64748b] text-center py-2">
                              ยังไม่มีผู้ทำเสร็จ
                            </p>
                          ) : (
                            <ul className="space-y-2">
                              {task.completions.map((c) => {
                                const acc = accountsMap.get(c.accountId);
                                const name =
                                  acc?.profile.displayName || acc?.handle || 'ผู้ใช้';
                                return (
                                  <li key={c.accountId}>
                                    <button
                                      type="button"
                                      disabled={!viewerAccount}
                                      onClick={() =>
                                        handleOpenProfile(acc ?? c.accountId)
                                      }
                                      className={`w-full flex items-center gap-2.5 text-left rounded-full px-2 py-1.5 ${
                                        viewerAccount
                                          ? 'hover:bg-white cursor-pointer'
                                          : 'cursor-default'
                                      }`}
                                    >
                                      <div className="w-8 h-8 rounded-full bg-[#eef5ff] border border-[#c8dfff] flex items-center justify-center overflow-hidden shrink-0">
                                        {acc?.profile.avatarDataUrl ? (
                                          <img
                                            src={acc.profile.avatarDataUrl}
                                            alt={name}
                                            className="w-full h-full object-cover"
                                          />
                                        ) : (
                                          <User className="w-4 h-4 text-[#5a9fff]" />
                                        )}
                                      </div>
                                      <div className="min-w-0 flex-1">
                                        <p className="text-[13.5px] font-semibold text-[#1e293b] flex items-center gap-1 min-w-0">
                                          <span className="truncate">{name}</span>
                                          <VerifiedBadge
                                            handle={acc?.handle}
                                            className="w-[14px] h-[14px]"
                                          />
                                        </p>
                                        <p className="text-[11.5px] text-[#64748b] tabular-nums">
                                          {formatThaiDateTimeShort(c.completedAt)}
                                        </p>
                                      </div>
                                    </button>
                                  </li>
                                );
                              })}
                            </ul>
                          )}
                        </div>
                      )}
                    </article>

                    <div ref={commentsSectionRef}>
                      <RichCommentsSection
                        sourceType="task"
                        sourceId={task.id}
                        ownerAccountId={task.createdByAccountId}
                        viewerAccount={viewerAccount}
                        comments={taskComments}
                        accountsList={accountsList}
                        accountsMap={accountsMap}
                        tasksMap={tasksMap}
                        hideComposer
                        activeReplyCommentId={replyingTo?.commentId ?? null}
                        onReplyComment={(target) => {
                          setReplyingTo(target);
                          window.requestAnimationFrame(() => {
                            commentInputRef.current?.focus();
                          });
                        }}
                        onAddComment={(payload) => {
                          if (!viewerAccount) return;
                          const res = addTaskComment({
                            taskId: task.id,
                            accountId: viewerAccount.id,
                            text: payload.text,
                            imageDataUrl: payload.imageDataUrl,
                            fileAttachment: payload.fileAttachment,
                            attachedTaskId: payload.attachedTaskId,
                            attachedCard: payload.attachedCard,
                            replyTo: payload.replyTo,
                          });
                          if (res.ok) setTasks(res.tasks);
                        }}
                        onUpdateComment={(commentId, payload) => {
                          if (!viewerAccount) return;
                          const res = updateTaskComment({
                            taskId: task.id,
                            commentId,
                            accountId: viewerAccount.id,
                            text: payload.text,
                            imageDataUrl: payload.imageDataUrl,
                            fileAttachment: payload.fileAttachment,
                            attachedTaskId: payload.attachedTaskId,
                            attachedCard: payload.attachedCard,
                          });
                          if (res.ok) setTasks(res.tasks);
                        }}
                        onDeleteComment={(commentId) => {
                          if (!viewerAccount) return;
                          setTasks(
                            deleteTaskComment(
                              task.id,
                              commentId,
                              viewerAccount.id,
                              canModDelete
                            )
                          );
                        }}
                        onToggleHideComment={(commentId) => {
                          if (!viewerAccount) return;
                          setTasks(
                            toggleHideTaskComment({
                              taskId: task.id,
                              commentId,
                              accountId: viewerAccount.id,
                            })
                          );
                        }}
                        onReactComment={(commentId) => {
                          if (!viewerAccount) return;
                          setTasks(
                            toggleTaskCommentReaction(
                              task.id,
                              commentId,
                              viewerAccount.id
                            )
                          );
                        }}
                        onOpenImage={(url) => setLightboxImage(url)}
                        onOpenProfile={handleOpenProfile}
                        onOpenTask={openTaskDetail}
                      />
                    </div>
                  </div>
                );
              })()
            ) : null}
          </div>
        </div>
      </div>

      {/* Non-Scrolling Floating Frosted-Glass Bottom Nav Comment Bar */}
      {viewerAccount && !isMissing && (
        <div
          className="relative z-30 shrink-0 px-3.5 sm:px-5 pt-1.5"
          style={{ paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 0.85rem)' }}
        >
          <div className="w-full max-w-[680px] mx-auto relative">
            <input
              ref={imgInputRef}
              type="file"
              accept="image/*"
              onChange={(e) => void handlePickCommentImage(e)}
              className="sr-only"
              tabIndex={-1}
            />
            <input
              ref={fileInputRef}
              type="file"
              onChange={(e) => void handlePickCommentFile(e)}
              className="sr-only"
              tabIndex={-1}
            />

            {/* Mention suggestions above capsule */}
            <MentionSuggestions
              text={draftText}
              cursorPos={draftCursorPos}
              accounts={accountsList}
              excludeAccountId={viewerAccount.id}
              position="above"
              onSelect={(next, cur) => {
                setDraftText(next);
                setDraftCursorPos(cur);
                window.requestAnimationFrame(() => {
                  commentInputRef.current?.focus();
                  commentInputRef.current?.setSelectionRange(cur, cur);
                });
              }}
            />

            {/* (+) Attachment Floating Picker Menu */}
            {showAttachMenu && (
              <>
                <div
                  className="fixed inset-0 z-20"
                  onClick={() => setShowAttachMenu(false)}
                />
                <div
                  role="menu"
                  aria-label="เลือกสิ่งที่ต้องการแนบ"
                  className="animate-benchama-modal origin-bottom-right absolute right-0 bottom-full mb-2.5 z-30 w-[198px] rounded-[24px] bg-white/98 border border-slate-200/70 shadow-[0_16px_40px_rgba(15,23,42,0.16)] p-1.5 space-y-1"
                >
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setShowAttachMenu(false);
                      imgInputRef.current?.click();
                    }}
                    className="w-full h-10 px-3 rounded-full flex items-center gap-2.5 text-[13.5px] font-medium text-[#1e293b] hover:bg-[#eff6ff] transition-colors cursor-pointer"
                  >
                    <span className="w-7 h-7 rounded-full bg-[#eff6ff] text-[var(--app-accent)] flex items-center justify-center shrink-0">
                      <ImagePlus className="w-4 h-4" />
                    </span>
                    <span>รูปภาพ</span>
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setShowAttachMenu(false);
                      setShowCommentTaskPicker(true);
                    }}
                    className={`w-full h-10 px-3 rounded-full flex items-center gap-2.5 text-[13.5px] font-medium transition-colors cursor-pointer ${
                      draftTaskId
                        ? 'bg-[#eff6ff] text-[var(--app-accent)]'
                        : 'text-[#1e293b] hover:bg-[#eff6ff]'
                    }`}
                  >
                    <span className="w-7 h-7 rounded-full bg-[#eff6ff] text-[var(--app-accent)] flex items-center justify-center shrink-0">
                      <ClipboardList className="w-4 h-4" />
                    </span>
                    <span>งาน</span>
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setShowAttachMenu(false);
                      fileInputRef.current?.click();
                    }}
                    className="w-full h-10 px-3 rounded-full flex items-center gap-2.5 text-[13.5px] font-medium text-[#1e293b] hover:bg-[#eff6ff] transition-colors cursor-pointer"
                  >
                    <span className="w-7 h-7 rounded-full bg-[#eff6ff] text-[var(--app-accent)] flex items-center justify-center shrink-0">
                      <Paperclip className="w-4 h-4" />
                    </span>
                    <span>ไฟล์</span>
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setShowAttachMenu(false);
                      setDraftCard((prev) => (prev === 'profile' ? null : 'profile'));
                    }}
                    className={`w-full h-10 px-3 rounded-full flex items-center gap-2.5 text-[13.5px] font-medium transition-colors cursor-pointer ${
                      draftCard === 'profile'
                        ? 'bg-[#ede9fe] text-[#6d28d9]'
                        : 'text-[#1e293b] hover:bg-[#f5f3ff]'
                    }`}
                  >
                    <span className="w-7 h-7 rounded-full bg-[#f5f3ff] text-[#7c3aed] flex items-center justify-center shrink-0">
                      <IdCard className="w-4 h-4" />
                    </span>
                    <span>การ์ด</span>
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setShowAttachMenu(false);
                      setDraftCard((prev) => (prev === 'stars' ? null : 'stars'));
                    }}
                    className={`w-full h-10 px-3 rounded-full flex items-center gap-2.5 text-[13.5px] font-medium transition-colors cursor-pointer ${
                      draftCard === 'stars'
                        ? 'bg-[#fef9c3] text-[#854d0e]'
                        : 'text-[#1e293b] hover:bg-[#fefce8]'
                    }`}
                  >
                    <span className="w-7 h-7 rounded-full bg-[#fef9c3] text-[#ca8a04] flex items-center justify-center shrink-0">
                      <Star className="w-4 h-4" fill="#facc15" stroke="#ca8a04" />
                    </span>
                    <span>ดาว</span>
                  </button>
                </div>
              </>
            )}

            {/* Active Reply context bar floating above capsule */}
            {replyingTo && (
              <div className="mb-2 flex items-center justify-between gap-2.5 rounded-[20px] bg-white/96 border border-slate-200/70 shadow-[0_8px_24px_rgba(15,23,42,0.1)] px-3.5 py-2 animate-benchama-card">
                <div className="flex items-center gap-2 min-w-0 flex-1">
                  <span className="w-7 h-7 rounded-full bg-[var(--app-accent-tint)] text-[var(--app-accent)] flex items-center justify-center shrink-0">
                    <Reply className="w-3.5 h-3.5" strokeWidth={2.4} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-[12px] font-bold text-[var(--app-accent)] truncate leading-tight">
                      กำลังตอบกลับ {replyingTo.authorName}
                    </p>
                    {replyingTo.text && (
                      <p className="text-[12px] text-[#5f7690] truncate leading-tight mt-0.5">
                        {replyingTo.text}
                      </p>
                    )}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setReplyingTo(null)}
                  aria-label="ยกเลิกการตอบกลับ"
                  className="w-7 h-7 rounded-full hover:bg-slate-100 text-[#64748b] flex items-center justify-center shrink-0 cursor-pointer transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            )}

            {/* Error or Pending attachments floating cleanly above capsule */}
            {(draftError || draftImage || draftFile || selectedDraftTask || draftCard) && (
              <div className="mb-2 flex items-center gap-2 flex-wrap px-1">
                {draftError && (
                  <div className="flex items-center gap-1.5 rounded-full bg-[#fff1f2] border border-[#fecdd3] px-3 py-1.5 text-[12px] font-medium text-[#b42318] shadow-sm">
                    <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                    <span>{draftError}</span>
                  </div>
                )}
                {draftImage && (
                  <div className="relative w-14 h-14 rounded-2xl overflow-hidden border border-white/80 bg-white shadow-md">
                    <img
                      src={draftImage}
                      alt="รูปที่แนบ"
                      className="w-full h-full object-cover"
                    />
                    <button
                      type="button"
                      onClick={() => setDraftImage(null)}
                      aria-label="ลบรูปที่แนบ"
                      className="absolute top-1 right-1 w-5 h-5 rounded-full bg-slate-900/75 text-white flex items-center justify-center cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                )}
                {draftFile && (
                  <div className="flex items-center gap-2 rounded-full bg-white/92 backdrop-blur-md px-3 py-1.5 text-[12.5px] text-[#2b3036] max-w-full shadow-md border border-white/80">
                    <FileText className="w-3.5 h-3.5 text-[var(--app-accent)] shrink-0" />
                    <span className="truncate max-w-[160px] font-medium">
                      {draftFile.name}
                    </span>
                    <span className="text-[11px] text-[#64748b] shrink-0">
                      {formatFileSize(draftFile.size)}
                    </span>
                    <button
                      type="button"
                      onClick={() => setDraftFile(null)}
                      aria-label="ลบไฟล์ที่แนบ"
                      className="w-5 h-5 rounded-full hover:bg-slate-200 flex items-center justify-center shrink-0 cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                )}
                {selectedDraftTask && (
                  <div className="flex items-center gap-2 rounded-full bg-white/92 backdrop-blur-md px-3 py-1.5 text-[12.5px] text-[#1e3a5f] max-w-full shadow-md border border-[#cfe2ff]">
                    <ClipboardList className="w-3.5 h-3.5 text-[var(--app-accent)] shrink-0" />
                    <span className="truncate max-w-[180px] font-semibold">
                      {selectedDraftTask.title}
                    </span>
                    <button
                      type="button"
                      onClick={() => setDraftTaskId(null)}
                      aria-label="ลบงานที่แนบ"
                      className="w-5 h-5 rounded-full hover:bg-slate-200 flex items-center justify-center shrink-0 cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                )}
                {draftCard && (
                  <div className="flex items-center gap-2 rounded-full bg-white/92 backdrop-blur-md px-3 py-1.5 text-[12.5px] text-[#312e81] max-w-full shadow-md border border-[#ddd6fe]">
                    {draftCard === 'stars' ? (
                      <Star className="w-3.5 h-3.5 text-[#eab308] shrink-0" fill="#facc15" />
                    ) : (
                      <IdCard className="w-3.5 h-3.5 text-[#7c3aed] shrink-0" />
                    )}
                    <span className="font-semibold">
                      {draftCard === 'stars' ? 'การ์ดดาว' : 'การ์ด ID'}
                    </span>
                    <button
                      type="button"
                      onClick={() => setDraftCard(null)}
                      aria-label="ลบการ์ดที่แนบ"
                      className="w-5 h-5 rounded-full hover:bg-slate-200 flex items-center justify-center shrink-0 cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                )}
              </div>
            )}

            <form
              onSubmit={handleSendComment}
              className="flex items-end gap-1.5 rounded-full pl-1.5 pr-1.5 py-1.5 bg-white/94 border border-white/90 shadow-[0_12px_34px_rgba(15,23,42,0.14)]"
            >
              {/* Viewer Profile Avatar on the Left */}
              <div className="w-9 h-9 rounded-full bg-[#eef5ff] border border-[#c8dfff] flex items-center justify-center overflow-hidden shrink-0">
                {viewerAccount.profile.avatarDataUrl ? (
                  <img
                    src={viewerAccount.profile.avatarDataUrl}
                    alt={viewerAccount.profile.displayName || viewerAccount.handle}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <User className="w-4 h-4 text-[#5a9fff]" />
                )}
              </div>

              <textarea
                ref={commentInputRef}
                value={draftText}
                onChange={(e) => {
                  setDraftText(e.target.value);
                  setDraftCursorPos(e.target.selectionStart ?? e.target.value.length);
                  if (draftError) setDraftError(null);
                }}
                onKeyUp={(e) =>
                  setDraftCursorPos(e.currentTarget.selectionStart ?? draftText.length)
                }
                onClick={(e) =>
                  setDraftCursorPos(e.currentTarget.selectionStart ?? draftText.length)
                }
                onKeyDown={handleComposerKeyDown}
                rows={1}
                placeholder={
                  replyingTo
                    ? `ตอบกลับ ${replyingTo.authorName}...`
                    : 'เพิ่มความคิดเห็น... (พิมพ์ @ แท็กเพื่อน)'
                }
                maxLength={1000}
                className="flex-1 min-w-0 max-h-[104px] py-[7px] px-1.5 bg-transparent text-[14.5px] text-[#1e293b] placeholder:text-[#64748b]/80 resize-none focus:outline-none leading-snug"
              />

              {/* (+) Attachment Menu Button near Send */}
              <button
                type="button"
                onClick={() => setShowAttachMenu((v) => !v)}
                aria-label="แนบรูป งาน ไฟล์ การ์ด หรือดาว"
                aria-expanded={showAttachMenu}
                className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 active:scale-[0.92] transition-all cursor-pointer ${
                  showAttachMenu
                    ? 'bg-[var(--app-accent-tint)] text-[var(--app-accent)] rotate-45'
                    : 'bg-[#f1f5f9] hover:bg-[#e2e8f0] text-[#334155]'
                }`}
              >
                <Plus className="w-[18px] h-[18px]" strokeWidth={2.4} />
              </button>

              <button
                type="submit"
                disabled={!canSendComment}
                aria-label="ส่งความคิดเห็น"
                className="w-9 h-9 rounded-full bg-[var(--app-accent)] hover:bg-[var(--app-accent-hover)] disabled:opacity-40 text-white flex items-center justify-center shrink-0 active:scale-[0.92] transition-all cursor-pointer shadow-sm"
              >
                <Send className="w-4 h-4 -translate-x-[0.5px]" />
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Comment Task Picker Modal */}
      {showCommentTaskPicker && (
        <ViewportPortal lockScroll>
          <div
            className="animate-benchama-backdrop fixed inset-0 z-[110] bg-slate-900/35 backdrop-blur-[4px] flex items-center justify-center p-4 sm:p-6 overflow-y-auto"
            role="dialog"
            aria-modal="true"
            aria-label="เลือกงานที่จะแนบในความคิดเห็น"
            onClick={() => setShowCommentTaskPicker(false)}
          >
            <div
              className="benchama-card animate-benchama-modal my-auto w-full max-w-[440px] max-h-[calc(100dvh-3rem)] flex flex-col p-5"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between gap-2 mb-3">
                <h2 className="text-[18px] font-bold text-[#1e293b]">
                  เลือกงานมาแนบ
                </h2>
                <button
                  type="button"
                  onClick={() => setShowCommentTaskPicker(false)}
                  aria-label="ปิดหน้าต่าง"
                  className="w-10 h-10 rounded-full hover:bg-slate-100 flex items-center justify-center text-[#5f7690] shrink-0 cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              {tasks.length === 0 ? (
                <p className="py-8 text-center text-[14px] text-[#64748b]">
                  ยังไม่มีงานในหน้างาน
                </p>
              ) : (
                <div className="space-y-2 overflow-y-auto pr-1">
                  {tasks.map((t) => {
                    const active = draftTaskId === t.id;
                    return (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => {
                          setDraftTaskId(active ? null : t.id);
                          setShowCommentTaskPicker(false);
                        }}
                        className={`w-full text-left px-4 py-3 rounded-2xl border transition-colors cursor-pointer ${
                          active
                            ? 'bg-[#eff6ff] border-[#bfdbfe] text-[var(--app-accent)]'
                            : 'bg-[#f8fafc] hover:bg-[#eff6ff] border-slate-100 text-[#1e293b]'
                        }`}
                      >
                        {t.subject.trim() && (
                          <p className="text-[11.5px] font-medium text-[var(--app-accent)]">
                            {t.subject}
                          </p>
                        )}
                        <p className="text-[14px] font-bold truncate">{t.title}</p>
                        <p className="text-[11.5px] text-[#64748b] tabular-nums mt-0.5">
                          {t.dueDate
                            ? `กำหนดส่ง ${formatThaiDateFromKey(t.dueDate)}`
                            : `สั่งงาน ${formatThaiDateFromKey(t.assignedDate)}`}
                        </p>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </ViewportPortal>
      )}

      {/* Owner Edit Post Popup Modal */}
      {viewerAccount && isEditPostOpen && post && (
        <ViewportPortal lockScroll>
          <div
            className="animate-benchama-backdrop fixed inset-0 z-[110] bg-slate-900/35 backdrop-blur-[4px] flex items-center justify-center p-4 sm:p-6 overflow-y-auto"
            role="dialog"
            aria-modal="true"
            aria-labelledby="detail-edit-post-title"
            onClick={() => setIsEditPostOpen(false)}
          >
            <div
              className="benchama-card animate-benchama-modal my-auto w-full max-w-[520px] max-h-[calc(100dvh-2rem)] sm:max-h-[calc(100dvh-3rem)] overflow-y-auto p-5 sm:p-6"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between gap-2 mb-4">
                <button
                  type="button"
                  onClick={() => setIsEditPostOpen(false)}
                  className="h-10 px-4 rounded-full text-[14.5px] font-semibold text-[#5f7690] hover:bg-slate-100 transition-colors cursor-pointer shrink-0"
                >
                  ยกเลิก
                </button>
                <h2
                  id="detail-edit-post-title"
                  className="text-[17px] sm:text-[18px] font-bold text-[#313538] truncate text-center flex-1"
                >
                  แก้ไขโพสต์
                </h2>
                <button
                  type="submit"
                  form="detail-edit-post-form"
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

              <form id="detail-edit-post-form" onSubmit={handleSaveEditPost} className="space-y-3.5">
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

                {selectedEditPostTask && (
                  <div className="flex items-center justify-between gap-2 rounded-2xl bg-[#f5f9ff] border border-[#dce9fb] px-3.5 py-2.5">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <ClipboardList className="w-4 h-4 text-[var(--app-accent)] shrink-0" />
                      <div className="min-w-0">
                        <p className="text-[11px] font-medium text-[var(--app-accent)]">
                          {selectedEditPostTask.subject}
                        </p>
                        <p className="text-[13.5px] font-semibold text-[#2b3036] truncate">
                          {selectedEditPostTask.title}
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

                {showEditPostTaskPicker && (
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
                              setShowEditPostTaskPicker(false);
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
                    onClick={() => setShowEditPostTaskPicker((prev) => !prev)}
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

      {/* Owner Edit Task Popup Modal */}
      {viewerAccount && isEditTaskOpen && task && (
        <ViewportPortal lockScroll>
          <div
            className="animate-benchama-backdrop fixed inset-0 z-[110] bg-slate-900/35 backdrop-blur-[4px] flex items-center justify-center p-4 sm:p-6 overflow-y-auto"
            role="dialog"
            aria-modal="true"
            aria-labelledby="detail-edit-task-title"
            onClick={() => setIsEditTaskOpen(false)}
          >
            <div
              className="benchama-card animate-benchama-modal my-auto w-full max-w-[500px] max-h-[calc(100dvh-2rem)] sm:max-h-[calc(100dvh-3rem)] overflow-y-auto p-5 sm:p-6"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between gap-2 mb-5">
                <button
                  type="button"
                  onClick={() => setIsEditTaskOpen(false)}
                  className="h-10 px-4 rounded-full text-[14.5px] font-semibold text-[#5f7690] hover:bg-slate-100 transition-colors cursor-pointer shrink-0"
                >
                  ยกเลิก
                </button>
                <h2
                  id="detail-edit-task-title"
                  className="text-[17px] sm:text-[18px] font-bold text-[#313538] truncate text-center flex-1"
                >
                  แก้ไขรายละเอียดงาน
                </h2>
                <button
                  type="submit"
                  form="detail-edit-task-form"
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

              <form id="detail-edit-task-form" onSubmit={handleSaveEditTask} noValidate className="space-y-4">
                <div>
                  <label
                    htmlFor="detail-task-title"
                    className="block text-[14px] font-medium text-[#313538] mb-1.5 pl-2"
                  >
                    ชื่องาน
                  </label>
                  <input
                    id="detail-task-title"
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
                    htmlFor="detail-task-subject"
                    className="block text-[14px] font-medium text-[#313538] mb-1.5 pl-2"
                  >
                    รายวิชา (ไม่บังคับ)
                  </label>
                  <input
                    id="detail-task-subject"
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
                    htmlFor="detail-task-desc"
                    className="block text-[14px] font-medium text-[#313538] mb-1.5 pl-2"
                  >
                    คำอธิบาย (พิมพ์ @ เพื่อแท็กผู้ใช้)
                  </label>
                  <RichTextEditor
                    id="detail-task-desc"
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
                      htmlFor="detail-task-assigned"
                      className="block text-[13px] sm:text-[13.5px] font-medium text-[#313538] mb-1.5 pl-1.5 truncate"
                    >
                      วันที่สั่งงาน
                    </label>
                    <input
                      id="detail-task-assigned"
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
                      htmlFor="detail-task-due"
                      className="block text-[13px] sm:text-[13.5px] font-medium text-[#313538] mb-1.5 pl-1.5 truncate"
                    >
                      กำหนดส่ง
                    </label>
                    <input
                      id="detail-task-due"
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
                        : `เห็นเฉพาะผู้ใช้ที่มีรหัส ${viewerSyncCode} เดียวกัน`}
                    </p>
                  </div>
                </label>

              </form>
            </div>
          </div>
        </ViewportPortal>
      )}

      {/* Fallback nested detail view when opened without parent onOpenRelated */}
      {fallbackDetailTarget && (
        <SharedContentDetailView
          kind={fallbackDetailTarget.kind}
          contentId={fallbackDetailTarget.id}
          viewerAccount={viewerAccount}
          zIndexClass="z-[105]"
          onClose={() => setFallbackDetailTarget(null)}
          onOpenProfile={handleOpenProfile}
          onOpenRelated={(nextKind, nextId) =>
            setFallbackDetailTarget({ kind: nextKind, id: nextId })
          }
        />
      )}

      {/* Share modal */}
      {viewerAccount && showShareModal && shareCard && (
        <ShareToDmPickerModal
          currentAccount={viewerAccount}
          sharedCard={shareCard}
          onClose={() => setShowShareModal(false)}
          onCopyLink={() => {
            setNotice('คัดลอกลิงก์แล้ว');
          }}
          onSent={(peer) => {
            if (kind === 'post' && post) {
              setPosts(incrementPostShareCount(post.id));
            } else if (kind === 'task' && task) {
              setTasks(incrementTaskShareCount(task.id));
            }
            setNotice(
              `แชร์${kind === 'post' ? 'โพสต์' : 'งาน'}ให้ ${
                peer.profile.displayName || peer.handle
              } แล้ว`
            );
          }}
        />
      )}

      {/* Lightbox */}
      {lightboxImage && (
        <ViewportPortal lockScroll>
          <div
            className="fixed inset-0 z-[120] bg-slate-950/90 backdrop-blur-sm flex items-center justify-center p-4"
            onClick={() => setLightboxImage(null)}
            role="dialog"
            aria-modal="true"
            aria-label="ดูรูปขนาดเต็ม"
          >
            <button
              type="button"
              onClick={() => setLightboxImage(null)}
              aria-label="ปิด"
              className="fixed top-4 right-4 z-[121] w-10 h-10 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center cursor-pointer"
              style={{ top: 'calc(env(safe-area-inset-top, 0px) + 1.35rem)' }}
            >
              <X className="w-5 h-5" />
            </button>
            <img
              src={lightboxImage}
              alt="รูปขนาดเต็ม"
              className="max-w-full max-h-[88dvh] rounded-2xl object-contain"
              onClick={(e) => e.stopPropagation()}
            />
          </div>
        </ViewportPortal>
      )}

      {/* Toast */}
      {notice && (
        <ViewportPortal>
          <div
            role="status"
            aria-live="polite"
            className="fixed left-1/2 -translate-x-1/2 z-[125] px-4 max-w-[calc(100vw-2rem)]"
            style={{
              bottom: viewerAccount
                ? 'calc(env(safe-area-inset-bottom, 0px) + 5.25rem)'
                : 'calc(env(safe-area-inset-bottom, 0px) + 2rem)',
            }}
          >
            <div className="animate-benchama-modal rounded-full bg-[#166534] text-white px-4 py-2 text-[13.5px] font-semibold shadow-lg whitespace-nowrap">
              {notice}
            </div>
          </div>
        </ViewportPortal>
      )}
    </main>
  );

  if (standalonePage) {
    return mainContent;
  }

  return (
    <ViewportPortal lockScroll>
      <div className={`fixed inset-0 ${zIndexClass} overflow-hidden`}>
        {mainContent}
      </div>
    </ViewportPortal>
  );
}
