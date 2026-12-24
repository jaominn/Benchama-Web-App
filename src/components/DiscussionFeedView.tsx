import { useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  AlertCircle,
  ClipboardList,
  Download,
  Eye,
  EyeOff,
  FileText,
  ImagePlus,
  MessageCircle,
  MoreHorizontal,
  Paperclip,
  Pencil,
  Plus,
  Send,
  Trash2,
  User,
  X,
} from 'lucide-react';
import { EmojiReactionControl } from './EmojiReactionBar';
import { ViewportPortal } from './ViewportPortal';
import {
  resizeImageFileToDataUrl,
  type BenchamaAccount,
} from '../lib/benchamaAuth';
import {
  formatThaiDateFromKey,
  formatThaiDateTimeShort,
  type TaskItem,
} from '../lib/benchamaData';
import { DATA_EVENTS } from '../lib/benchamaEvents';
import {
  addPostComment,
  createPost,
  deletePost,
  deletePostComment,
  fileToPostAttachment,
  formatFileSize,
  listPosts,
  toggleCommentReaction,
  toggleHidePostComment,
  togglePostReaction,
  updatePost,
  updatePostComment,
  type DiscussionPost,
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
  const [posts, setPosts] = useState<DiscussionPost[]>(() => listPosts());
  const [expandedComments, setExpandedComments] = useState<Record<string, boolean>>({});
  const [commentDrafts, setCommentDrafts] = useState<Record<string, string>>({});
  const [lightboxImage, setLightboxImage] = useState<string | null>(null);
  const [openMenuPostId, setOpenMenuPostId] = useState<string | null>(null);
  const [editingPostId, setEditingPostId] = useState<string | null>(null);
  const [editingPostText, setEditingPostText] = useState('');
  const [editingComment, setEditingComment] = useState<{
    postId: string;
    commentId: string;
    text: string;
  } | null>(null);
  const [openCommentMenuKey, setOpenCommentMenuKey] = useState<string | null>(null);

  // Compose modal state
  const [postText, setPostText] = useState('');
  const [postImage, setPostImage] = useState<string | null>(null);
  const [postFile, setPostFile] = useState<PostFileAttachment | null>(null);
  const [attachedTaskId, setAttachedTaskId] = useState<string | null>(null);
  const [showTaskPicker, setShowTaskPicker] = useState(false);
  const [composeError, setComposeError] = useState<string | null>(null);

  const imageInputRef = useRef<HTMLInputElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const onPosts = () => setPosts(listPosts());
    window.addEventListener(DATA_EVENTS.posts, onPosts);
    return () => window.removeEventListener(DATA_EVENTS.posts, onPosts);
  }, []);

  const tasksMap = useMemo(() => {
    const map = new Map<string, TaskItem>();
    for (const t of tasks) map.set(t.id, t);
    return map;
  }, [tasks]);

  const selectedTask = attachedTaskId ? tasksMap.get(attachedTaskId) ?? null : null;

  const resetAndCloseCompose = () => {
    setPostText('');
    setPostImage(null);
    setPostFile(null);
    setAttachedTaskId(null);
    setShowTaskPicker(false);
    setComposeError(null);
    onCloseCompose();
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

  const handleCreatePost = (e: FormEvent) => {
    e.preventDefault();
    setComposeError(null);
    const res = createPost({
      createdByAccountId: account.id,
      text: postText,
      imageDataUrl: postImage,
      fileAttachment: postFile,
      attachedTaskId,
    });
    if (!res.ok) {
      setComposeError(res.error);
      return;
    }
    setPosts(listPosts());
    resetAndCloseCompose();
  };

  const handleDeletePost = (postId: string) => {
    setOpenMenuPostId(null);
    setPosts(deletePost(postId, account.id));
  };

  const handleStartEditPost = (post: DiscussionPost) => {
    setOpenMenuPostId(null);
    setEditingPostId(post.id);
    setEditingPostText(post.text);
  };

  const handleSaveEditPost = (e: FormEvent, postId: string) => {
    e.preventDefault();
    const res = updatePost({
      postId,
      accountId: account.id,
      text: editingPostText,
    });
    if (res.ok) {
      setPosts(res.posts);
      setEditingPostId(null);
      setEditingPostText('');
    }
  };

  const handleReact = (postId: string, emoji: string) => {
    setPosts(togglePostReaction(postId, account.id, emoji));
  };

  const handleCommentReact = (postId: string, commentId: string, emoji: string) => {
    setPosts(toggleCommentReaction(postId, commentId, account.id, emoji));
  };

  const toggleComments = (postId: string) => {
    setExpandedComments((prev) => ({ ...prev, [postId]: !prev[postId] }));
  };

  const handleAddComment = (e: FormEvent, postId: string) => {
    e.preventDefault();
    const draft = (commentDrafts[postId] ?? '').trim();
    if (!draft) return;
    const res = addPostComment({
      postId,
      accountId: account.id,
      text: draft,
    });
    if (res.ok) {
      setPosts(res.posts);
      setCommentDrafts((prev) => ({ ...prev, [postId]: '' }));
      setExpandedComments((prev) => ({ ...prev, [postId]: true }));
    }
  };

  const handleSaveEditComment = (e: FormEvent) => {
    e.preventDefault();
    if (!editingComment) return;
    const res = updatePostComment({
      postId: editingComment.postId,
      commentId: editingComment.commentId,
      accountId: account.id,
      text: editingComment.text,
    });
    if (res.ok) {
      setPosts(res.posts);
      setEditingComment(null);
    }
  };

  const handleToggleHideComment = (postId: string, commentId: string) => {
    setOpenCommentMenuKey(null);
    setPosts(
      toggleHidePostComment({
        postId,
        commentId,
        accountId: account.id,
      })
    );
  };

  const handleDeleteComment = (postId: string, commentId: string) => {
    setOpenCommentMenuKey(null);
    setPosts(deletePostComment(postId, commentId, account.id));
  };

  const displayName = account.profile.displayName || account.handle;

  return (
    <div className="space-y-4">
      {/* Quick compose card */}
      <button
        type="button"
        onClick={onOpenCompose}
        className="w-full benchama-card animate-benchama-card px-5 py-4 flex items-center gap-3 text-left hover:bg-[#fafcff] active:scale-[0.99] transition-all cursor-pointer"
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
        <section className="benchama-card animate-benchama-card px-6 py-10 text-center">
          <p className="text-[17px] font-semibold text-[#313538]">
            ยังไม่มีโพสต์พูดคุย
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
        posts.map((post) => {
          const author = accountsMap.get(post.createdByAccountId);
          const authorName =
            author?.profile.displayName || author?.handle || 'ผู้ใช้';
          const isOwner = post.createdByAccountId === account.id;
          const attachedTask = post.attachedTaskId
            ? tasksMap.get(post.attachedTaskId) ?? null
            : null;
          const commentsOpen =
            expandedComments[post.id] ?? post.comments.length > 0;

          return (
            <article
              key={post.id}
              className="benchama-card animate-benchama-card px-5 py-5 sm:px-6"
            >
              {/* Author Header */}
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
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
                    <p className="text-[15px] font-bold text-[#2b3036] truncate leading-tight">
                      {authorName}
                      {author?.profile.classroom && (
                        <span className="text-[12.5px] font-normal text-[#607286]">
                          {' '}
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
                </div>

                {isOwner && (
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
                          onClick={() => setOpenMenuPostId(null)}
                        />
                        <div
                          role="menu"
                          className="absolute right-0 top-8 z-40 min-w-[140px] rounded-2xl bg-white border border-slate-100 shadow-[0_12px_30px_rgba(15,23,42,0.14)] p-1.5 space-y-0.5"
                        >
                          <button
                            type="button"
                            role="menuitem"
                            onClick={() => handleStartEditPost(post)}
                            className="w-full h-9 px-3 rounded-xl flex items-center gap-2 text-[13.5px] font-medium text-[#2b3036] hover:bg-[#f2f7ff] transition-colors cursor-pointer"
                          >
                            <Pencil className="w-4 h-4 text-[#5f7690]" />
                            <span>แก้ไข</span>
                          </button>
                          <button
                            type="button"
                            role="menuitem"
                            onClick={() => handleDeletePost(post.id)}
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

              {/* Post Body Text (or Inline Edit Form) */}
              {editingPostId === post.id ? (
                <form
                  onSubmit={(e) => handleSaveEditPost(e, post.id)}
                  className="mt-3 space-y-2"
                >
                  <textarea
                    rows={3}
                    maxLength={1200}
                    autoFocus
                    value={editingPostText}
                    onChange={(e) => setEditingPostText(e.target.value)}
                    className="w-full rounded-2xl bg-[#eef2f6] px-4 py-2.5 text-[14.5px] text-[#24292f] resize-none focus:outline-none focus:bg-[#f4f7fb] focus:ring-2 focus:ring-[var(--app-accent-ring)]"
                  />
                  <div className="flex items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingPostId(null);
                        setEditingPostText('');
                      }}
                      className="h-8 px-3.5 rounded-full text-[13px] font-medium text-[#5f7690] hover:bg-slate-100 cursor-pointer"
                    >
                      ยกเลิก
                    </button>
                    <button
                      type="submit"
                      className="benchama-primary-btn h-8 px-4 text-[13px] font-medium cursor-pointer"
                    >
                      บันทึก
                    </button>
                  </div>
                </form>
              ) : (
                post.text && (
                  <p className="mt-3 text-[15px] leading-relaxed text-[#2e353d] whitespace-pre-wrap break-words">
                    {post.text}
                  </p>
                )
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
              {post.fileAttachment && (
                <a
                  href={post.fileAttachment.dataUrl}
                  download={post.fileAttachment.name}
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

              {/* Attached Task Preview */}
              {post.attachedTaskId && (
                <div className="mt-3 rounded-2xl bg-[#f5f9ff] border border-[#dce9fb] px-4 py-3">
                  {attachedTask ? (
                    <div className="flex items-start gap-2.5">
                      <span className="w-8 h-8 rounded-full bg-white text-[var(--app-accent)] flex items-center justify-center shrink-0 mt-0.5 shadow-sm">
                        <ClipboardList className="w-4 h-4" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="text-[11.5px] font-medium text-[var(--app-accent)]">
                          งานที่แนบ · {attachedTask.subject}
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
                  ) : (
                    <p className="text-[13px] text-[#6d7e91]">
                      งานที่แนบไว้ถูกลบออกจากหน้างานแล้ว
                    </p>
                  )}
                </div>
              )}

              {/* Reactions & Comments Summary Bar */}
              <div className="mt-3.5 pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
                <EmojiReactionControl
                  currentAccountId={account.id}
                  reactions={post.reactions}
                  accountsMap={accountsMap}
                  onReact={(emoji) => handleReact(post.id, emoji)}
                  label="แสดงความรู้สึก"
                />

                <button
                  type="button"
                  onClick={() => toggleComments(post.id)}
                  className="h-[36px] px-3 rounded-full hover:bg-slate-100 inline-flex items-center gap-1.5 text-[13px] font-medium text-[#4b5b6c] transition-colors cursor-pointer tabular-nums whitespace-nowrap shrink-0"
                >
                  <MessageCircle className="w-4 h-4 shrink-0" strokeWidth={2.1} />
                  <span>ความคิดเห็น {post.comments.length}</span>
                </button>
              </div>

              {/* Comments Section */}
              {commentsOpen && (
                <div className="mt-3 pt-3 border-t border-slate-100 space-y-2.5">
                  {post.comments.map((comment) => {
                    const isCommentAuthor = comment.accountId === account.id;
                    const canPostOwnerHide = isOwner && !isCommentAuthor;
                    const isHidden = Boolean(comment.hidden);

                    if (isHidden && !isOwner && !isCommentAuthor) {
                      return null;
                    }

                    const cUser = accountsMap.get(comment.accountId);
                    const cName =
                      cUser?.profile.displayName || cUser?.handle || 'ผู้ใช้';
                    const menuKey = `${post.id}_${comment.id}`;
                    const isEditingThis =
                      editingComment?.postId === post.id &&
                      editingComment?.commentId === comment.id;

                    if (isHidden && isOwner && !isCommentAuthor) {
                      return (
                        <div
                          key={comment.id}
                          className="flex items-center justify-between gap-2 rounded-2xl bg-[#f4f7fb] px-3.5 py-2 text-[12.5px] text-[#7c8c9e]"
                        >
                          <span className="inline-flex items-center gap-1.5 min-w-0 truncate">
                            <EyeOff className="w-3.5 h-3.5 shrink-0" />
                            <span>คอมเมนต์ของ {cName} ถูกซ่อนไว้</span>
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              handleToggleHideComment(post.id, comment.id)
                            }
                            className="inline-flex items-center gap-1 font-medium text-[var(--app-accent)] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            <span>แสดง</span>
                          </button>
                        </div>
                      );
                    }

                    return (
                      <div key={comment.id} className="flex items-start gap-2.5">
                        <div className="w-7 h-7 rounded-full bg-[#eef5ff] flex items-center justify-center overflow-hidden shrink-0 mt-0.5">
                          {cUser?.profile.avatarDataUrl ? (
                            <img
                              src={cUser.profile.avatarDataUrl}
                              alt={cName}
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <User className="w-3.5 h-3.5 text-[#5a9fff]" />
                          )}
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="rounded-2xl bg-[#f4f7fb] px-3.5 py-2">
                            <div className="flex items-center justify-between gap-2">
                              <p className="text-[12.5px] font-semibold text-[#2b3036] truncate">
                                {cName}{' '}
                                <span className="font-normal text-[#7c8c9e] text-[11px] tabular-nums">
                                  · {formatThaiDateTimeShort(comment.createdAt)}
                                  {comment.editedAt && ' (แก้ไขแล้ว)'}
                                  {isHidden && isCommentAuthor && ' · ถูกซ่อนโดยเจ้าของโพสต์'}
                                </span>
                              </p>

                              {(isCommentAuthor || canPostOwnerHide) && (
                                <div className="relative shrink-0">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setOpenCommentMenuKey((prev) =>
                                        prev === menuKey ? null : menuKey
                                      )
                                    }
                                    aria-label="จัดการความคิดเห็น"
                                    className="w-6 h-6 -mr-1 rounded-full flex items-center justify-center text-[#8492a2] hover:text-[#2b3036] hover:bg-white/80 cursor-pointer"
                                  >
                                    <MoreHorizontal className="w-3.5 h-3.5" />
                                  </button>

                                  {openCommentMenuKey === menuKey && (
                                    <>
                                      <div
                                        className="fixed inset-0 z-30"
                                        onClick={() => setOpenCommentMenuKey(null)}
                                      />
                                      <div
                                        role="menu"
                                        className="absolute right-0 top-6 z-40 min-w-[136px] rounded-2xl bg-white border border-slate-100 shadow-[0_10px_24px_rgba(15,23,42,0.14)] p-1 space-y-0.5"
                                      >
                                        {isCommentAuthor && (
                                          <>
                                            <button
                                              type="button"
                                              role="menuitem"
                                              onClick={() => {
                                                setOpenCommentMenuKey(null);
                                                setEditingComment({
                                                  postId: post.id,
                                                  commentId: comment.id,
                                                  text: comment.text,
                                                });
                                              }}
                                              className="w-full h-8 px-2.5 rounded-xl flex items-center gap-2 text-[12.5px] font-medium text-[#2b3036] hover:bg-[#f2f7ff] cursor-pointer"
                                            >
                                              <Pencil className="w-3.5 h-3.5 text-[#5f7690]" />
                                              <span>แก้ไข</span>
                                            </button>
                                            <button
                                              type="button"
                                              role="menuitem"
                                              onClick={() =>
                                                handleDeleteComment(post.id, comment.id)
                                              }
                                              className="w-full h-8 px-2.5 rounded-xl flex items-center gap-2 text-[12.5px] font-medium text-[#b42318] hover:bg-[#fff1f2] cursor-pointer"
                                            >
                                              <Trash2 className="w-3.5 h-3.5" />
                                              <span>ลบทิ้ง</span>
                                            </button>
                                          </>
                                        )}
                                        {canPostOwnerHide && (
                                          <button
                                            type="button"
                                            role="menuitem"
                                            onClick={() =>
                                              handleToggleHideComment(post.id, comment.id)
                                            }
                                            className="w-full h-8 px-2.5 rounded-xl flex items-center gap-2 text-[12.5px] font-medium text-[#4b5b6c] hover:bg-slate-100 cursor-pointer whitespace-nowrap"
                                          >
                                            <EyeOff className="w-3.5 h-3.5" />
                                            <span>ซ่อนคอมเมนต์</span>
                                          </button>
                                        )}
                                      </div>
                                    </>
                                  )}
                                </div>
                              )}
                            </div>

                            {isEditingThis ? (
                              <form
                                onSubmit={handleSaveEditComment}
                                className="mt-1.5 flex items-center gap-1.5"
                              >
                                <input
                                  type="text"
                                  maxLength={500}
                                  autoFocus
                                  value={editingComment.text}
                                  onChange={(e) =>
                                    setEditingComment({
                                      ...editingComment,
                                      text: e.target.value,
                                    })
                                  }
                                  className="flex-1 min-w-0 h-8 rounded-full bg-white px-3 text-[13px] text-[#24292f] focus:outline-none focus:ring-2 focus:ring-[var(--app-accent-ring)]"
                                />
                                <button
                                  type="button"
                                  onClick={() => setEditingComment(null)}
                                  className="h-8 px-2.5 rounded-full text-[12px] text-[#5f7690] hover:bg-white cursor-pointer"
                                >
                                  ยกเลิก
                                </button>
                                <button
                                  type="submit"
                                  className="benchama-primary-btn h-8 px-3 text-[12px] font-medium cursor-pointer"
                                >
                                  บันทึก
                                </button>
                              </form>
                            ) : (
                              <p className="mt-0.5 text-[13.5px] text-[#313538] break-words whitespace-pre-wrap">
                                {comment.text}
                              </p>
                            )}
                          </div>
                          <div className="mt-1 pl-1">
                            <EmojiReactionControl
                              currentAccountId={account.id}
                              reactions={comment.reactions}
                              accountsMap={accountsMap}
                              onReact={(emoji) =>
                                handleCommentReact(post.id, comment.id, emoji)
                              }
                              size="sm"
                            />
                          </div>
                        </div>
                      </div>
                    );
                  })}

                  <form
                    onSubmit={(e) => handleAddComment(e, post.id)}
                    className="flex items-center gap-2 pt-1"
                  >
                    <input
                      type="text"
                      maxLength={500}
                      value={commentDrafts[post.id] ?? ''}
                      onChange={(e) =>
                        setCommentDrafts((prev) => ({
                          ...prev,
                          [post.id]: e.target.value,
                        }))
                      }
                      placeholder="เขียนความคิดเห็น..."
                      aria-label="เขียนความคิดเห็น"
                      className="flex-1 min-w-0 h-[38px] rounded-full bg-[#eef2f6] px-4 text-[13.5px] text-[#24292f] placeholder:text-[#8492a2] focus:outline-none focus:bg-[#f4f7fb] focus:ring-2 focus:ring-[var(--app-accent-ring)]"
                    />
                    <button
                      type="submit"
                      aria-label="ส่งความคิดเห็น"
                      disabled={!(commentDrafts[post.id] ?? '').trim()}
                      className="benchama-primary-btn w-[38px] h-[38px] flex items-center justify-center shrink-0 cursor-pointer"
                    >
                      <Send className="w-4 h-4" />
                    </button>
                  </form>
                </div>
              )}
            </article>
          );
        })
      )}

      {/* Compose Post Modal */}
      {isComposeOpen && (
        <ViewportPortal lockScroll>
          <div
            className="fixed inset-0 z-50 bg-slate-900/35 backdrop-blur-[2px] flex items-center justify-center p-4 sm:p-6 overflow-y-auto"
            role="dialog"
            aria-modal="true"
            aria-labelledby="compose-post-title"
            onClick={resetAndCloseCompose}
          >
            <div
              className="benchama-card animate-benchama-modal my-auto w-full max-w-[430px] max-h-[calc(100dvh-2rem)] sm:max-h-[calc(100dvh-3rem)] overflow-y-auto p-6 sm:p-7"
              onClick={(e) => e.stopPropagation()}
            >
            <div className="flex items-center justify-between gap-3 mb-4">
              <h2
                id="compose-post-title"
                className="text-[20px] font-bold text-[#313538]"
              >
                โพสต์พูดคุยใหม่
              </h2>
              <button
                type="button"
                onClick={resetAndCloseCompose}
                aria-label="ปิดหน้าต่าง"
                className="w-9 h-9 rounded-full hover:bg-slate-100 flex items-center justify-center text-[#5f7690] transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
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

            <form onSubmit={handleCreatePost} className="space-y-3.5">
              <textarea
                rows={4}
                maxLength={1200}
                autoFocus
                value={postText}
                onChange={(e) => {
                  setPostText(e.target.value);
                  if (composeError) setComposeError(null);
                }}
                placeholder="อยากคุยเรื่องอะไรหรือแชร์อะไรดี?"
                className="w-full rounded-[20px] bg-[#e8edf2] px-4 py-3 text-[15px] text-[#24292f] placeholder:text-[#8492a2] resize-none focus:outline-none focus:bg-[#eef3f7] focus:ring-[2.5px] focus:ring-[var(--app-accent-ring)] transition-colors"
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
                <div className="rounded-2xl bg-[#f4f7fb] p-3 space-y-1.5 max-h-[180px] overflow-y-auto">
                  <p className="text-[12.5px] font-semibold text-[#5f7690] px-1 mb-1">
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
                          className={`w-full text-left px-3 py-2 rounded-xl transition-colors cursor-pointer ${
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

              {/* Attachment action bar */}
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => imageInputRef.current?.click()}
                  className="h-[36px] px-3.5 rounded-full bg-[#f4f7fb] hover:bg-[#e8eff7] text-[13px] font-medium text-[#313538] inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <ImagePlus className="w-4 h-4 text-[var(--app-accent)]" />
                  <span>รูปภาพ</span>
                </button>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="h-[36px] px-3.5 rounded-full bg-[#f4f7fb] hover:bg-[#e8eff7] text-[13px] font-medium text-[#313538] inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <Paperclip className="w-4 h-4 text-[var(--app-accent)]" />
                  <span>แนบไฟล์</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowTaskPicker((prev) => !prev)}
                  className="h-[36px] px-3.5 rounded-full bg-[#f4f7fb] hover:bg-[#e8eff7] text-[13px] font-medium text-[#313538] inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <ClipboardList className="w-4 h-4 text-[var(--app-accent)]" />
                  <span>แนบงาน</span>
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

              <div className="pt-2 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={resetAndCloseCompose}
                  className="h-[42px] px-5 rounded-full text-[14.5px] font-medium text-[#5f7690] hover:bg-slate-100 transition-colors cursor-pointer"
                >
                  ยกเลิก
                </button>
                <button
                  type="submit"
                  className="benchama-primary-btn h-[42px] px-6 text-[14.5px] font-medium cursor-pointer"
                >
                  โพสต์
                </button>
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
    </div>
  );
}
