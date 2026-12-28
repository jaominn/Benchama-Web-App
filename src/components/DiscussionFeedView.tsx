import { useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  AlertCircle,
  ClipboardList,
  Download,
  FileText,
  IdCard,
  ImagePlus,
  List,
  MessageCircle,
  MoreHorizontal,
  Paperclip,
  Pencil,
  Plus,
  Share2,
  Star,
  Trash2,
  User,
  X,
} from './AppIcons';
import { DmSharedCardBubble } from './DmSharedCardView';
import { HeartLikeControl } from './EmojiReactionBar';
import { sendMentionNotifications } from './MentionTools';
import { RichTextEditor, TruncatableRichText } from './RichTextTools';
import { useProfilePreview } from './ProfilePreviewContext';
import { SharedContentDetailView } from './SharedContentDetailView';
import { ShareToDmPickerModal } from './ShareToDmPickerModal';
import { VerifiedBadge } from './VerifiedBadge';
import { ViewportPortal } from './ViewportPortal';
import {
  isModeratorDeleteAccount,
  resizeImageFileToDataUrl,
  type BenchamaAccount,
} from '../lib/benchamaAuth';
import {
  formatThaiDateFromKey,
  formatThaiDateTimeShort,
  type TaskItem,
} from '../lib/benchamaData';
import {
  buildPostDmCard,
  buildProfileDmCard,
  buildStarsDmCard,
  type DmSharedCard,
} from '../lib/benchamaDm';
import { DATA_EVENTS } from '../lib/benchamaEvents';
import {
  createPost,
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

interface DiscussionFeedViewProps {
  account: BenchamaAccount;
  accountsMap: Map<string, BenchamaAccount>;
  tasks: TaskItem[];
  isComposeOpen: boolean;
  onOpenCompose: () => void;
  onCloseCompose: () => void;
}

export function DiscussionFeedView({
  account,
  accountsMap,
  tasks,
  isComposeOpen,
  onOpenCompose,
  onCloseCompose,
}: DiscussionFeedViewProps) {
  const { openProfile } = useProfilePreview();
  const [posts, setPosts] = useState<DiscussionPost[]>(() => listPosts());
  const [detailTarget, setDetailTarget] = useState<{
    kind: 'post' | 'task';
    id: string;
  } | null>(null);
  const [sharePostState, setSharePostState] = useState<{
    postId: string;
    card: DmSharedCard;
  } | null>(null);
  const [shareNotice, setShareNotice] = useState<string | null>(null);
  const [lightboxImage, setLightboxImage] = useState<string | null>(null);
  const [openMenuPostId, setOpenMenuPostId] = useState<string | null>(null);
  const [editingPostId, setEditingPostId] = useState<string | null>(null);

  // Compose / Edit modal state
  const [postText, setPostText] = useState('');
  const [postImage, setPostImage] = useState<string | null>(null);
  const [postFile, setPostFile] = useState<PostFileAttachment | null>(null);
  const [attachedTaskId, setAttachedTaskId] = useState<string | null>(null);
  const [attachedCard, setAttachedCard] = useState<PostAttachedCard | null>(null);
  const [pollQuestion, setPollQuestion] = useState('');
  const [pollOptions, setPollOptions] = useState<
    { id: string; text: string; color: string; votes?: string[] }[]
  >([
    { id: 'opt_1', text: '', color: '#3b82f6', votes: [] },
    { id: 'opt_2', text: '', color: '#10b981', votes: [] },
  ]);
  const [showPollCreator, setShowPollCreator] = useState(false);
  const [showTaskPicker, setShowTaskPicker] = useState(false);
  const [composeError, setComposeError] = useState<string | null>(null);

  const imageInputRef = useRef<HTMLInputElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const onPosts = () => setPosts(listPosts());
    window.addEventListener(DATA_EVENTS.posts, onPosts);
    return () => window.removeEventListener(DATA_EVENTS.posts, onPosts);
  }, []);

  useEffect(() => {
    if (!shareNotice) return;
    const t = window.setTimeout(() => setShareNotice(null), 2600);
    return () => window.clearTimeout(t);
  }, [shareNotice]);

  // Reset form when opening create compose modal after closing an edit or fresh open
  useEffect(() => {
    if (isComposeOpen && !editingPostId) {
      setPostText('');
      setPostImage(null);
      setPostFile(null);
      setAttachedTaskId(null);
      setAttachedCard(null);
      setPollQuestion('');
      setPollOptions([
        { id: 'opt_1', text: '', color: '#3b82f6' },
        { id: 'opt_2', text: '', color: '#10b981' },
      ]);
      setShowPollCreator(false);
      setShowTaskPicker(false);
      setComposeError(null);
    }
  }, [isComposeOpen, editingPostId]);

  const accountsList = useMemo(() => Array.from(accountsMap.values()), [accountsMap]);

  const tasksMap = useMemo(() => {
    const map = new Map<string, TaskItem>();
    for (const t of tasks) map.set(t.id, t);
    return map;
  }, [tasks]);

  const selectedTask = attachedTaskId ? tasksMap.get(attachedTaskId) ?? null : null;
  const isPostModalOpen = isComposeOpen || Boolean(editingPostId);

  const resetAndCloseCompose = () => {
    setEditingPostId(null);
    setPostText('');
    setPostImage(null);
    setPostFile(null);
    setAttachedTaskId(null);
    setAttachedCard(null);
    setPollQuestion('');
    setPollOptions([
      { id: 'opt_1', text: '', color: '#3b82f6' },
      { id: 'opt_2', text: '', color: '#10b981' },
    ]);
    setShowPollCreator(false);
    setShowTaskPicker(false);
    setComposeError(null);
    if (isComposeOpen) onCloseCompose();
  };

  const handleImagePick = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setComposeError(null);
    try {
      const dataUrl = await resizeImageFileToDataUrl(file, 760, 0.78);
      setPostImage(dataUrl);
    } catch (err) {
      setComposeError(
        err instanceof Error ? err.message : 'ไม่สามารถอัปโหลดรูปภาพได้'
      );
    } finally {
      e.target.value = '';
    }
  };

  const handleFilePick = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setComposeError(null);
    try {
      const att = await fileToPostAttachment(file);
      setPostFile(att);
    } catch (err) {
      setComposeError(err instanceof Error ? err.message : 'ไม่สามารถแนบไฟล์ได้');
    } finally {
      e.target.value = '';
    }
  };

  const handleSubmitPostModal = (e: FormEvent) => {
    e.preventDefault();
    setComposeError(null);

    const validOptions = pollOptions
      .map((o) => ({
        id: o.id,
        text: o.text.trim(),
        color: o.color || '#3b82f6',
        votes: Array.isArray(o.votes) ? o.votes : [],
      }))
      .filter((o) => o.text.length > 0);
    const poll = showPollCreator && validOptions.length >= 2 ? {
      question: pollQuestion.trim(),
      options: validOptions,
    } : null;

    if (showPollCreator && validOptions.length < 2) {
      setComposeError('กรุณาใส่ตัวเลือกโพลอย่างน้อย 2 ตัวเลือก');
      return;
    }

    if (editingPostId) {
      const res = updatePost({
        postId: editingPostId,
        accountId: account.id,
        text: postText,
        imageDataUrl: postImage,
        fileAttachment: postFile,
        attachedTaskId,
        attachedCard,
        poll,
      });
      if (!res.ok) {
        setComposeError(res.error);
        return;
      }
      setPosts(res.posts);
      resetAndCloseCompose();
      return;
    }

    const res = createPost({
      createdByAccountId: account.id,
      text: postText,
      imageDataUrl: postImage,
      fileAttachment: postFile,
      attachedTaskId,
      attachedCard,
      poll,
    });
    if (!res.ok) {
      setComposeError(res.error);
      return;
    }
    sendMentionNotifications({
      text: postText,
      authorAccount: account,
      sourceType: 'post',
      sourceId: res.post.id,
      excerpt: postText,
      allAccounts: accountsList,
    });
    setPosts(listPosts());
    resetAndCloseCompose();
  };

  const canModDelete = isModeratorDeleteAccount(account.handle);

  const handleDeletePost = (postId: string) => {
    setOpenMenuPostId(null);
    setPosts(deletePost(postId, account.id, canModDelete));
  };

  const handleStartEditPost = (post: DiscussionPost) => {
    setOpenMenuPostId(null);
    setEditingPostId(post.id);
    setPostText(post.text);
    setPostImage(post.imageDataUrl);
    setPostFile(post.fileAttachment);
    setAttachedTaskId(post.attachedTaskId);
    setAttachedCard(post.attachedCard ?? null);
    setPollQuestion(post.poll?.question || '');
    setPollOptions(
      post.poll?.options && post.poll.options.length > 0
        ? post.poll.options.map((o) => ({
            id: o.id,
            text: o.text,
            color: o.color || '#3b82f6',
            votes: Array.isArray(o.votes) ? o.votes : [],
          }))
        : [
            { id: 'opt_1', text: '', color: '#3b82f6', votes: [] },
            { id: 'opt_2', text: '', color: '#10b981', votes: [] },
          ]
    );
    setShowPollCreator(Boolean(post.poll));
    setShowTaskPicker(false);
    setComposeError(null);
  };

  const handleReact = (postId: string) => {
    setPosts(togglePostReaction(postId, account.id));
  };

  const displayName = account.profile.displayName || account.handle;

  return (
    <div className="space-y-4">
      {/* Quick compose card */}
      <button
        type="button"
        onClick={onOpenCompose}
        className="w-full md:max-w-[560px] md:mx-auto benchama-card animate-benchama-card px-5 py-4 flex items-center gap-3 text-left hover:bg-[#fafcff] benchama-press transition-all cursor-pointer"
      >
        <div className="w-10 h-10 rounded-full bg-[#eef5ff] border-2 border-[#c8dfff] flex items-center justify-center overflow-hidden shrink-0">
          {account.profile.avatarDataUrl ? (
            <img
              src={account.profile.avatarDataUrl}
              alt={displayName}
              className="w-full h-full object-cover"
            />
          ) : (
            <User className="w-5 h-5 text-[#5a9fff]" />
          )}
        </div>
        <span className="flex-1 text-[14.5px] text-[#7c8c9e] truncate">
          แชร์เรื่องราว แนบรูป ไฟล์ หรือชิ้นงาน...
        </span>
        <span className="w-9 h-9 rounded-full bg-[#f4f7fb] text-[var(--app-accent)] flex items-center justify-center shrink-0">
          <ImagePlus className="w-4 h-4" strokeWidth={2.2} />
        </span>
      </button>

      {/* Post list */}
      {posts.length === 0 ? (
        <section className="min-h-[42vh] flex flex-col items-center justify-center px-6 text-center">
          <div className="w-16 h-16 rounded-full bg-white/75 text-[#94a3b8] flex items-center justify-center mx-auto mb-4 shadow-sm">
            <MessageCircle className="w-7 h-7" />
          </div>
          <p className="text-[17px] font-bold text-[#1e293b]">
            ยังไม่มีโพสต์ในชุมชน
          </p>
          <button
            type="button"
            onClick={onOpenCompose}
            className="mt-5 benchama-primary-btn h-[42px] px-6 text-[14.5px] font-medium inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-4 h-4" strokeWidth={2.5} />
            <span>เพิ่มโพสต์แรก</span>
          </button>
        </section>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-start benchama-stagger">
          {posts.map((post) => {
          const author = accountsMap.get(post.createdByAccountId);
          const authorName =
            author?.profile.displayName || author?.handle || 'ผู้ใช้';
          const isOwner = post.createdByAccountId === account.id;
          const attachedTask = post.attachedTaskId
            ? tasksMap.get(post.attachedTaskId) ?? null
            : null;
          const shareCount = post.shareCount ?? 0;

          return (
            <article
              key={post.id}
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
                setDetailTarget({ kind: 'post', id: post.id });
              }}
              className="benchama-card animate-benchama-card px-5 py-5 sm:px-6 cursor-pointer"
            >
              {/* Author Header */}
              <div className="flex items-start justify-between gap-3">
                <button
                  type="button"
                  onClick={() => openProfile(author ?? post.createdByAccountId)}
                  className="flex items-center gap-3 min-w-0 text-left cursor-pointer hover:opacity-85 transition-opacity"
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
                      {author?.profile.classroom && (
                        <span className="text-[12.5px] font-normal text-[#607286] shrink-0">
                          · {author.profile.classroom}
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

                {(isOwner || canModDelete) && (
                  <div className="relative shrink-0">
                    <button
                      type="button"
                      onClick={() =>
                        setOpenMenuPostId((prev) =>
                          prev === post.id ? null : post.id
                        )
                      }
                      aria-label="จัดการโพสต์"
                      aria-expanded={openMenuPostId === post.id}
                      className="w-8 h-8 -mr-1 -mt-1 rounded-full flex items-center justify-center text-[#8492a2] hover:text-[#2b3036] hover:bg-slate-100 transition-colors cursor-pointer"
                    >
                      <MoreHorizontal className="w-[18px] h-[18px]" />
                    </button>

                    {openMenuPostId === post.id && (
                      <>
                        <div
                          className="fixed inset-0 z-30"
                          onClick={(e) => {
                            e.stopPropagation();
                            setOpenMenuPostId(null);
                          }}
                        />
                        <div
                          role="menu"
                          className="animate-benchama-modal origin-top-right absolute right-0 top-8 z-40 min-w-[144px] rounded-[22px] bg-white border border-slate-100 shadow-[0_14px_34px_rgba(15,23,42,0.14)] p-1.5 space-y-0.5"
                        >
                          {isOwner && (
                            <button
                              type="button"
                              role="menuitem"
                              onClick={() => handleStartEditPost(post)}
                              className="w-full h-9 px-3 rounded-[16px] flex items-center gap-2 text-[13.5px] font-medium text-[#2b3036] hover:bg-[#f2f7ff] transition-colors cursor-pointer"
                            >
                              <Pencil className="w-4 h-4 text-[#5f7690]" />
                              <span>แก้ไข</span>
                            </button>
                          )}
                          <button
                            type="button"
                            role="menuitem"
                            onClick={() => handleDeletePost(post.id)}
                            className="w-full h-9 px-3 rounded-[16px] flex items-center gap-2 text-[13.5px] font-medium text-[#b42318] hover:bg-[#fff1f2] transition-colors cursor-pointer"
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

              {/* Post Body Text */}
              {post.text && (
                <TruncatableRichText
                  text={post.text}
                  accountsMap={accountsMap}
                  className="mt-3 text-[15px] text-[#2e353d]"
                  onSeeMore={() => setDetailTarget({ kind: 'post', id: post.id })}
                />
              )}

              {/* Attached Image */}
              {post.imageDataUrl && (
                <button
                  type="button"
                  onClick={() => setLightboxImage(post.imageDataUrl)}
                  className="mt-3 block w-full overflow-hidden rounded-2xl bg-[#f4f7fb] cursor-pointer"
                >
                  <img
                    src={post.imageDataUrl}
                    alt="รูปภาพประกอบโพสต์"
                    className="w-full max-h-[320px] object-cover hover:scale-[1.01] transition-transform"
                  />
                </button>
              )}

              {/* Attached File */}
              {post.fileAttachment && post.fileAttachment.dataUrl.startsWith('data:') && (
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

              {/* Attached Task Preview (clickable to open Task Detail) */}
              {post.attachedTaskId && (
                <div className="mt-3">
                  {attachedTask ? (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setDetailTarget({ kind: 'task', id: attachedTask.id });
                      }}
                      className="block w-full text-left rounded-2xl bg-[#f5f9ff] hover:bg-[#ebf3ff] border border-[#dce9fb] px-4 py-3 transition-colors cursor-pointer"
                    >
                      <div className="flex items-start gap-2.5">
                        <span className="w-8 h-8 rounded-full bg-white text-[var(--app-accent)] flex items-center justify-center shrink-0 mt-0.5 shadow-sm">
                          <ClipboardList className="w-4 h-4" />
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="text-[11.5px] font-medium text-[var(--app-accent)]">
                            งานที่แนบ{attachedTask.subject.trim() ? ` · ${attachedTask.subject}` : ''}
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

              {/* Poll Display */}
              {post.poll && post.poll.options && post.poll.options.length > 0 && (
                <div className="mt-3.5 rounded-2xl bg-[#f8fafc] border border-slate-200/80 p-4 space-y-3">
                  {post.poll.question && (
                    <p className="text-[14.5px] font-bold text-[#1e293b]">
                      {post.poll.question}
                    </p>
                  )}
                  <div className="space-y-2">
                    {post.poll.options.map((opt) => {
                      const totalVotes = post.poll!.options.reduce((acc, o) => acc + (o.votes?.length || 0), 0);
                      const optVotes = opt.votes?.length || 0;
                      const percentage = totalVotes > 0 ? Math.round((optVotes / totalVotes) * 100) : 0;
                      const hasVotedThis = opt.votes?.includes(account.id);
                      const highlightColor = opt.color || '#3b82f6';
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => {
                            setPosts(votePostPoll(post.id, opt.id, account.id));
                          }}
                          className={`relative w-full text-left overflow-hidden rounded-xl border px-3.5 py-2.5 transition-all cursor-pointer ${
                            hasVotedThis
                              ? 'border-[var(--app-accent)] bg-[var(--app-accent-tint)] shadow-xs'
                              : 'border-slate-200 bg-white hover:bg-slate-50'
                          }`}
                        >
                          <div
                            className="absolute inset-y-0 left-0 opacity-15 transition-all duration-300"
                            style={{ width: `${percentage}%`, backgroundColor: highlightColor }}
                          />
                          <div className="relative flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2.5 min-w-0">
                              <span
                                className="w-3 h-3 rounded-full shrink-0 shadow-xs"
                                style={{ backgroundColor: highlightColor }}
                              />
                              <span className="text-[13.5px] font-medium text-[#1e293b] truncate">
                                {opt.text}
                              </span>
                              {hasVotedThis && (
                                <span className="text-[11px] font-semibold text-[var(--app-accent)] shrink-0">
                                  (คุณโหวตแล้ว)
                                </span>
                              )}
                            </div>
                            <div className="text-[12.5px] font-bold text-[#64748b] tabular-nums shrink-0">
                              {optVotes} เสียง ({percentage}%)
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Attached BenchamaID / Star Card Preview */}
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
                    onOpenProfile={(target) => openProfile(target)}
                  />
                </div>
              )}

              {/* Reactions, Comments Popup & Share Summary Bar */}
              <div className="mt-3.5 pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
                <HeartLikeControl
                  currentAccountId={account.id}
                  reactions={post.reactions}
                  accountsMap={accountsMap}
                  ownerAccountId={post.createdByAccountId}
                  onToggleLike={() => handleReact(post.id)}
                />

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setDetailTarget({ kind: 'post', id: post.id })}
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
                  <button
                    type="button"
                    onClick={() => {
                      const card = buildPostDmCard({
                        postId: post.id,
                        authorAccountId: post.createdByAccountId,
                        authorName,
                        authorHandle: author?.handle || 'user',
                        text: post.text,
                        hasImage: Boolean(post.imageDataUrl),
                        hasFile: Boolean(post.fileAttachment),
                        createdAt: post.createdAt,
                      });
                      setSharePostState({ postId: post.id, card });
                    }}
                    aria-label={
                      shareCount > 0 ? `แชร์โพสต์ (${shareCount})` : 'แชร์โพสต์'
                    }
                    className="h-[40px] min-w-[40px] px-3 rounded-full bg-[#f4f7fb] hover:bg-[#e8eff7] inline-flex items-center justify-center gap-1.5 text-[13.5px] font-medium text-[#4b5b6c] active:scale-95 transition-all cursor-pointer tabular-nums whitespace-nowrap shrink-0"
                  >
                    <Share2 className="w-[18px] h-[18px] shrink-0" strokeWidth={2.1} />
                    {shareCount > 0 && <span>{shareCount}</span>}
                  </button>
                </div>
              </div>
            </article>
          );
        })}
        </div>
      )}

      {/* Compose / Edit Post Modal */}
      {isPostModalOpen && (
        <ViewportPortal lockScroll>
          <div
            className="fixed inset-0 z-50 bg-slate-900/35 backdrop-blur-[2px] flex items-center justify-center p-4 sm:p-6 overflow-y-auto"
            role="dialog"
            aria-modal="true"
            aria-labelledby="compose-post-title"
            onClick={resetAndCloseCompose}
          >
            <div
              className="benchama-card animate-benchama-modal my-auto w-full max-w-[520px] max-h-[calc(100dvh-2rem)] sm:max-h-[calc(100dvh-3rem)] overflow-y-auto p-5 sm:p-6"
              onClick={(e) => e.stopPropagation()}
            >
            <div className="flex items-center justify-between gap-2 mb-4">
              <button
                type="button"
                onClick={resetAndCloseCompose}
                className="h-10 px-4 rounded-full text-[14.5px] font-semibold text-[#5f7690] hover:bg-slate-100 transition-colors cursor-pointer shrink-0"
              >
                ยกเลิก
              </button>
              <h2
                id="compose-post-title"
                className="text-[17px] sm:text-[18px] font-bold text-[#313538] truncate text-center flex-1"
              >
                {editingPostId ? 'แก้ไขโพสต์' : 'โพสต์ชุมชนใหม่'}
              </h2>
              <button
                type="submit"
                form="compose-post-form"
                className="benchama-primary-btn h-10 px-5 text-[14px] font-semibold cursor-pointer shrink-0"
              >
                {editingPostId ? 'บันทึก' : 'โพสต์'}
              </button>
            </div>

            {composeError && (
              <div
                role="alert"
                className="mb-3.5 flex items-start gap-2 rounded-2xl bg-[#fff1f2] px-4 py-3 text-[13.5px] text-[#b42318]"
              >
                <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
                <span>{composeError}</span>
              </div>
            )}

            <form id="compose-post-form" onSubmit={handleSubmitPostModal} className="space-y-3.5">
              <RichTextEditor
                value={postText}
                onChange={(next) => {
                  setPostText(next);
                  if (composeError) setComposeError(null);
                }}
                placeholder="อยากคุยเรื่องอะไรหรือแชร์อะไรดี? (พิมพ์ @ เพื่อแท็กเพื่อน)"
                minHeightClass="min-h-[116px]"
                autoFocus
                ariaLabel="เนื้อหาโพสต์"
                accounts={accountsList}
                excludeAccountId={account.id}
              />

              {/* Attached Image Preview */}
              {postImage && (
                <div className="relative overflow-hidden rounded-2xl bg-[#f4f7fb]">
                  <img
                    src={postImage}
                    alt="ตัวอย่างรูปภาพที่แนบ"
                    className="w-full max-h-[200px] object-cover"
                  />
                  <button
                    type="button"
                    onClick={() => setPostImage(null)}
                    aria-label="ลบรูปภาพที่แนบ"
                    className="absolute top-2 right-2 w-8 h-8 rounded-full bg-black/55 hover:bg-black/75 text-white flex items-center justify-center cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              )}

              {/* Attached File Chip */}
              {postFile && (
                <div className="flex items-center justify-between gap-2 rounded-2xl bg-[#f4f7fb] px-3.5 py-2.5">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <FileText className="w-4 h-4 text-[var(--app-accent)] shrink-0" />
                    <div className="min-w-0">
                      <p className="text-[13px] font-medium text-[#2b3036] truncate">
                        {postFile.name}
                      </p>
                      <p className="text-[11px] text-[#6d7e91] tabular-nums">
                        {formatFileSize(postFile.size)}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setPostFile(null)}
                    aria-label="ลบไฟล์ที่แนบ"
                    className="w-7 h-7 rounded-full hover:bg-white flex items-center justify-center text-[#6d7e91] hover:text-[#b42318] cursor-pointer shrink-0"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              )}

              {/* Attached Task Chip */}
              {selectedTask && (
                <div className="flex items-center justify-between gap-2 rounded-2xl bg-[#f5f9ff] border border-[#dce9fb] px-3.5 py-2.5">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <ClipboardList className="w-4 h-4 text-[var(--app-accent)] shrink-0" />
                    <div className="min-w-0">
                      <p className="text-[11px] font-medium text-[var(--app-accent)]">
                        {selectedTask.subject}
                      </p>
                      <p className="text-[13.5px] font-semibold text-[#2b3036] truncate">
                        {selectedTask.title}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setAttachedTaskId(null)}
                    aria-label="ลบงานที่แนบ"
                    className="w-7 h-7 rounded-full hover:bg-white flex items-center justify-center text-[#6d7e91] hover:text-[#b42318] cursor-pointer shrink-0"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              )}

              {/* Task Picker List */}
              {showTaskPicker && (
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
                      const active = attachedTaskId === t.id;
                      return (
                        <button
                          key={t.id}
                          type="button"
                          onClick={() => {
                            setAttachedTaskId(active ? null : t.id);
                            setShowTaskPicker(false);
                          }}
                          className={`w-full text-left px-3 py-2 rounded-[14px] transition-colors cursor-pointer ${
                            active
                              ? 'bg-[var(--app-accent-tint)] text-[var(--app-accent)]'
                              : 'bg-white hover:bg-[#eef5ff] text-[#2b3036]'
                          }`}
                        >
                          <p className="text-[11px] text-[#5f7690]">
                            {t.subject}
                          </p>
                          <p className="text-[13.5px] font-semibold truncate">
                            {t.title}
                          </p>
                        </button>
                      );
                    })
                  )}
                </div>
              )}

              {/* Attached Card Preview Chip */}
              {attachedCard && (
                <div className="flex items-center justify-between gap-2 rounded-2xl bg-[#f5f3ff] border border-[#ddd6fe] px-3.5 py-2.5">
                  <div className="flex items-center gap-2.5 min-w-0">
                    {attachedCard === 'stars' ? (
                      <Star className="w-4 h-4 text-[#eab308] shrink-0" fill="#facc15" />
                    ) : (
                      <IdCard className="w-4 h-4 text-[#7c3aed] shrink-0" />
                    )}
                    <p className="text-[13px] font-semibold text-[#312e81] truncate">
                      {attachedCard === 'stars'
                        ? 'แนบการ์ดดาวของคุณแล้ว'
                        : 'แนบการ์ด BenchamaID ของคุณแล้ว'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setAttachedCard(null)}
                    aria-label="ลบการ์ดที่แนบ"
                    className="w-7 h-7 rounded-full hover:bg-white flex items-center justify-center text-[#6d7e91] hover:text-[#b42318] cursor-pointer shrink-0"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              )}

              {/* Poll Creator Panel */}
              {showPollCreator && (
                <div className="animate-benchama-card rounded-[24px] bg-[#f8fafc] border border-slate-200/80 p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="w-7 h-7 rounded-full bg-[var(--app-accent-tint)] text-[var(--app-accent)] flex items-center justify-center">
                        <List className="w-4 h-4" />
                      </span>
                      <span className="text-[13.5px] font-bold text-[#1e293b]">
                        สร้างโพลสำรวจความคิดเห็น
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowPollCreator(false)}
                      aria-label="ปิดโพล"
                      className="w-7 h-7 rounded-full hover:bg-slate-200/60 flex items-center justify-center text-[#64748b] hover:text-[#b42318] cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  <input
                    type="text"
                    maxLength={200}
                    value={pollQuestion}
                    onChange={(e) => setPollQuestion(e.target.value)}
                    placeholder="หัวข้อคำถามโพล (ไม่บังคับ)"
                    className="benchama-input w-full h-[42px] px-4 text-[13.5px] bg-white"
                  />

                  <div className="space-y-2.5">
                    {pollOptions.map((opt, idx) => {
                      const presetColors = [
                        '#3b82f6',
                        '#10b981',
                        '#f59e0b',
                        '#ef4444',
                        '#8b5cf6',
                        '#ec4899',
                        '#06b6d4',
                      ];
                      return (
                        <div
                          key={opt.id}
                          className="rounded-[18px] bg-white border border-slate-200/75 p-2.5 space-y-2"
                        >
                          <div className="flex items-center gap-2">
                            <span
                              className="w-3.5 h-3.5 rounded-full shrink-0 shadow-xs"
                              style={{ backgroundColor: opt.color || '#3b82f6' }}
                            />
                            <input
                              type="text"
                              maxLength={120}
                              value={opt.text}
                              onChange={(e) => {
                                const val = e.target.value;
                                setPollOptions((prev) =>
                                  prev.map((item) =>
                                    item.id === opt.id ? { ...item, text: val } : item
                                  )
                                );
                                if (composeError) setComposeError(null);
                              }}
                              placeholder={`ตัวเลือกที่ ${idx + 1}`}
                              className="flex-1 min-w-0 bg-transparent text-[13.5px] text-[#1e293b] placeholder:text-[#94a3b8] outline-none"
                            />
                            {pollOptions.length > 2 && (
                              <button
                                type="button"
                                onClick={() =>
                                  setPollOptions((prev) =>
                                    prev.filter((item) => item.id !== opt.id)
                                  )
                                }
                                aria-label="ลบตัวเลือก"
                                className="w-7 h-7 rounded-full hover:bg-[#fff1f2] text-[#94a3b8] hover:text-[#b42318] flex items-center justify-center shrink-0 cursor-pointer"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>

                          <div className="flex items-center gap-1.5 pl-5">
                            <span className="text-[11px] font-medium text-[#64748b] mr-1">
                              สีไฮไลต์:
                            </span>
                            {presetColors.map((c) => {
                              const selected = (opt.color || '#3b82f6').toLowerCase() === c;
                              return (
                                <button
                                  key={c}
                                  type="button"
                                  onClick={() =>
                                    setPollOptions((prev) =>
                                      prev.map((item) =>
                                        item.id === opt.id ? { ...item, color: c } : item
                                      )
                                    )
                                  }
                                  aria-label={`เลือกสีไฮไลต์ ${c}`}
                                  className={`w-5 h-5 rounded-full transition-transform cursor-pointer ${
                                    selected
                                      ? 'scale-115 ring-2 ring-offset-1 ring-[#1e293b]'
                                      : 'hover:scale-110 opacity-85'
                                  }`}
                                  style={{ backgroundColor: c }}
                                />
                              );
                            })}
                            <label
                              title="เลือกสีไฮไลต์เอง"
                              className="relative w-5 h-5 rounded-full border border-slate-300 overflow-hidden cursor-pointer flex items-center justify-center ml-0.5 shrink-0"
                              style={{
                                background:
                                  'conic-gradient(#ef4444, #f59e0b, #10b981, #3b82f6, #8b5cf6, #ec4899, #ef4444)',
                              }}
                            >
                              <input
                                type="color"
                                value={opt.color || '#3b82f6'}
                                onChange={(e) => {
                                  const nextColor = e.target.value;
                                  setPollOptions((prev) =>
                                    prev.map((item) =>
                                      item.id === opt.id
                                        ? { ...item, color: nextColor }
                                        : item
                                    )
                                  );
                                }}
                                className="absolute inset-0 opacity-0 cursor-pointer"
                              />
                            </label>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {pollOptions.length < 6 && (
                    <button
                      type="button"
                      onClick={() =>
                        setPollOptions((prev) => {
                          const palette = [
                            '#3b82f6',
                            '#10b981',
                            '#f59e0b',
                            '#ef4444',
                            '#8b5cf6',
                            '#ec4899',
                          ];
                          return [
                            ...prev,
                            {
                              id: `opt_${Date.now()}_${prev.length + 1}`,
                              text: '',
                              color: palette[prev.length % palette.length],
                            },
                          ];
                        })
                      }
                      className="w-full h-9 rounded-full bg-white hover:bg-[#f1f5f9] border border-dashed border-slate-300 text-[12.5px] font-semibold text-[#475569] flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>เพิ่มตัวเลือก</span>
                    </button>
                  )}
                </div>
              )}

              {/* Attachment action bar */}
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => imageInputRef.current?.click()}
                  className="h-[42px] px-4 rounded-full bg-[#f4f7fb] hover:bg-[#e8eff7] text-[13.5px] font-medium text-[#313538] inline-flex items-center gap-1.5 active:scale-95 transition-all cursor-pointer"
                >
                  <ImagePlus className="w-[18px] h-[18px] text-[var(--app-accent)]" />
                  <span>รูปภาพ</span>
                </button>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="h-[42px] px-4 rounded-full bg-[#f4f7fb] hover:bg-[#e8eff7] text-[13.5px] font-medium text-[#313538] inline-flex items-center gap-1.5 active:scale-95 transition-all cursor-pointer"
                >
                  <Paperclip className="w-[18px] h-[18px] text-[var(--app-accent)]" />
                  <span>แนบไฟล์</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowTaskPicker((prev) => !prev)}
                  className="h-[42px] px-4 rounded-full bg-[#f4f7fb] hover:bg-[#e8eff7] text-[13.5px] font-medium text-[#313538] inline-flex items-center gap-1.5 active:scale-95 transition-all cursor-pointer"
                >
                  <ClipboardList className="w-[18px] h-[18px] text-[var(--app-accent)]" />
                  <span>แนบงาน</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setAttachedCard((prev) => (prev === 'profile' ? null : 'profile'))
                  }
                  className={`h-[42px] px-4 rounded-full text-[13.5px] font-medium inline-flex items-center gap-1.5 active:scale-95 transition-all cursor-pointer ${
                    attachedCard === 'profile'
                      ? 'bg-[#ede9fe] text-[#6d28d9] ring-1 ring-[#c4b5fd]'
                      : 'bg-[#f4f7fb] hover:bg-[#e8eff7] text-[#313538]'
                  }`}
                >
                  <IdCard className="w-[18px] h-[18px]" />
                  <span>การ์ด ID</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowPollCreator((prev) => !prev)}
                  className={`h-[42px] px-4 rounded-full text-[13.5px] font-medium inline-flex items-center gap-1.5 active:scale-95 transition-all cursor-pointer ${
                    showPollCreator
                      ? 'bg-[var(--app-accent-tint)] text-[var(--app-accent)] ring-1 ring-[var(--app-accent-ring)]'
                      : 'bg-[#f4f7fb] hover:bg-[#e8eff7] text-[#313538]'
                  }`}
                >
                  <List className="w-[18px] h-[18px] text-[var(--app-accent)]" />
                  <span>โพล</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setAttachedCard((prev) => (prev === 'stars' ? null : 'stars'))
                  }
                  className={`h-[42px] px-4 rounded-full text-[13.5px] font-medium inline-flex items-center gap-1.5 active:scale-95 transition-all cursor-pointer ${
                    attachedCard === 'stars'
                      ? 'bg-[#fef9c3] text-[#854d0e] ring-1 ring-[#fde047]'
                      : 'bg-[#f4f7fb] hover:bg-[#e8eff7] text-[#313538]'
                  }`}
                >
                  <Star className="w-[18px] h-[18px]" fill="#facc15" stroke="#ca8a04" />
                  <span>การ์ดดาว</span>
                </button>

                <input
                  ref={imageInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleImagePick}
                  className="hidden"
                />
                <input
                  ref={fileInputRef}
                  type="file"
                  onChange={handleFilePick}
                  className="hidden"
                />
              </div>
            </form>
            </div>
          </div>
        </ViewportPortal>
      )}

      {/* Full Image Lightbox */}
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
      {/* Full Post / Task Detail View (with inline rich comments) */}
      {detailTarget && (
        <SharedContentDetailView
          kind={detailTarget.kind}
          contentId={detailTarget.id}
          viewerAccount={account}
          onClose={() => setDetailTarget(null)}
          onOpenRelated={(kind, id) => setDetailTarget({ kind, id })}
        />
      )}

      {/* Share Post to DM Picker */}
      {sharePostState && (
        <ShareToDmPickerModal
          currentAccount={account}
          sharedCard={sharePostState.card}
          onClose={() => setSharePostState(null)}
          onCopyLink={() => {
            setShareNotice('คัดลอกลิงก์โพสต์แล้ว');
          }}
          onSent={(peer) => {
            setPosts(incrementPostShareCount(sharePostState.postId));
            setSharePostState(null);
            setShareNotice(`แชร์โพสต์ให้ ${peer.profile.displayName || peer.handle} แล้ว`);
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
  );
}
