import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  Check,
  ClipboardList,
  Download,
  Eye,
  EyeOff,
  FileText,
  MoreHorizontal,
  Pencil,
  Send,
  Trash2,
  User,
} from './AppIcons';
import {
  listAllAccounts,
  subscribeAccountsUpdated,
  type BenchamaAccount,
} from '../lib/benchamaAuth';
import {
  formatThaiDateFromKey,
  formatThaiDateTimeShort,
  listTasks,
  toggleTaskCompletion,
  toggleTaskReaction,
  type TaskItem,
} from '../lib/benchamaData';
import { DATA_EVENTS } from '../lib/benchamaEvents';
import {
  addPostComment,
  deletePostComment,
  formatFileSize,
  listPosts,
  toggleCommentReaction,
  toggleHidePostComment,
  togglePostReaction,
  updatePostComment,
  type DiscussionPost,
} from '../lib/benchamaDiscussion';
import { buildProfileDmCard, buildStarsDmCard } from '../lib/benchamaDm';
import { DmSharedCardBubble } from './DmSharedCardView';
import { EmojiReactionControl } from './EmojiReactionBar';
import { MentionText } from './MentionTools';
import { RichTextContent } from './RichTextTools';
import { useProfilePreview } from './ProfilePreviewContext';

interface UserPostsSectionProps {
  targetAccount: BenchamaAccount;
  viewerAccount: BenchamaAccount;
  className?: string;
}

type ProfileFeedTab = 'tasks' | 'discussion';

export function UserPostsSection({
  targetAccount,
  viewerAccount,
  className = 'mt-3.5',
}: UserPostsSectionProps) {
  const { openProfile } = useProfilePreview();
  const [subTab, setSubTab] = useState<ProfileFeedTab>('tasks');
  const [tasks, setTasks] = useState<TaskItem[]>(() => listTasks());
  const [posts, setPosts] = useState<DiscussionPost[]>(() => listPosts());
  const [accountsVersion, setAccountsVersion] = useState(0);
  const [commentDrafts, setCommentDrafts] = useState<Record<string, string>>({});
  const [openCommentMenuKey, setOpenCommentMenuKey] = useState<string | null>(null);
  const [editingComment, setEditingComment] = useState<{
    postId: string;
    commentId: string;
    text: string;
  } | null>(null);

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

  const userTasks = useMemo(
    () => tasks.filter((t) => t.createdByAccountId === targetAccount.id),
    [tasks, targetAccount.id]
  );

  const userPosts = useMemo(
    () => posts.filter((p) => p.createdByAccountId === targetAccount.id),
    [posts, targetAccount.id]
  );

  const authorName = targetAccount.profile.displayName || targetAccount.handle;

  const handleToggleDone = (taskId: string) => {
    setTasks(toggleTaskCompletion(taskId, viewerAccount.id));
  };

  const handleTaskReact = (taskId: string, emoji: string) => {
    setTasks(toggleTaskReaction(taskId, viewerAccount.id, emoji));
  };

  const handlePostReact = (postId: string, emoji: string) => {
    setPosts(togglePostReaction(postId, viewerAccount.id, emoji));
  };

  const handleCommentReact = (postId: string, commentId: string, emoji: string) => {
    setPosts(toggleCommentReaction(postId, commentId, viewerAccount.id, emoji));
  };

  const handleAddComment = (e: FormEvent, postId: string) => {
    e.preventDefault();
    const draft = (commentDrafts[postId] ?? '').trim();
    if (!draft) return;
    const res = addPostComment({
      postId,
      accountId: viewerAccount.id,
      text: draft,
    });
    if (res.ok) {
      setPosts(res.posts);
      setCommentDrafts((prev) => ({ ...prev, [postId]: '' }));
    }
  };

  const handleSaveEditComment = (e: FormEvent) => {
    e.preventDefault();
    if (!editingComment) return;
    const res = updatePostComment({
      postId: editingComment.postId,
      commentId: editingComment.commentId,
      accountId: viewerAccount.id,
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
        accountId: viewerAccount.id,
      })
    );
  };

  const handleDeleteComment = (postId: string, commentId: string) => {
    setOpenCommentMenuKey(null);
    setPosts(deletePostComment(postId, commentId, viewerAccount.id));
  };

  return (
    <section className={className} aria-label="โพสต์และงานของผู้ใช้">
      {/* Segmented pill toggle matching TaskFeedTab: งาน | พูดคุย */}
      <div
        role="tablist"
        aria-label="สลับมุมมองงานและพูดคุยของผู้ใช้"
        className="relative grid grid-cols-2 p-1 rounded-full bg-[#e5ebf1] mb-3 select-none"
      >
        <span
          aria-hidden="true"
          className={`pointer-events-none absolute top-1 bottom-1 left-1 w-[calc((100%-8px)/2)] rounded-full bg-[var(--app-accent-soft)] shadow-[0_3px_10px_var(--app-accent-shadow)] transition-transform duration-250 ease-[cubic-bezier(0.16,1,0.3,1)] ${
            subTab === 'discussion' ? 'translate-x-full' : 'translate-x-0'
          }`}
        />
        <button
          type="button"
          role="tab"
          aria-selected={subTab === 'tasks'}
          onClick={() => setSubTab('tasks')}
          className={`relative z-10 h-[38px] rounded-full text-[14.5px] font-semibold transition-colors duration-150 whitespace-nowrap cursor-pointer tabular-nums ${
            subTab === 'tasks'
              ? 'text-white'
              : 'text-[#313538] hover:text-[var(--app-accent)]'
          }`}
        >
          งาน ({userTasks.length})
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={subTab === 'discussion'}
          onClick={() => setSubTab('discussion')}
          className={`relative z-10 h-[38px] rounded-full text-[14.5px] font-semibold transition-colors duration-150 whitespace-nowrap cursor-pointer tabular-nums ${
            subTab === 'discussion'
              ? 'text-white'
              : 'text-[#313538] hover:text-[var(--app-accent)]'
          }`}
        >
          พูดคุย ({userPosts.length})
        </button>
      </div>

      {subTab === 'tasks' ? (
        userTasks.length === 0 ? (
          <div className="benchama-card px-5 py-6 text-center">
            <p className="text-[14px] text-[#607286]">
              ยังไม่มีงานที่ {authorName} เพิ่มไว้
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {userTasks.map((task) => {
              const isDoneByMe = task.completions.some(
                (c) => c.accountId === viewerAccount.id
              );
              return (
                <article
                  key={task.id}
                  className="benchama-card px-5 py-4"
                >
                  {/* Author avatar + name + soft blue subject & due pills */}
                  <div className="flex items-start gap-3">
                    <div className="w-11 h-11 rounded-full bg-[#e8edf2] border border-[#d3dce6] flex items-center justify-center overflow-hidden shrink-0">
                      {targetAccount.profile.avatarDataUrl ? (
                        <img
                          src={targetAccount.profile.avatarDataUrl}
                          alt={authorName}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <User className="w-5 h-5 text-[#5c6d80]" />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-[14.5px] font-semibold text-[#6e7e91] truncate leading-snug">
                        {authorName}
                      </p>
                      <div className="mt-1 flex flex-wrap items-center gap-1.5">
                        <span className="px-2.5 py-0.5 rounded-full bg-[#dceeff] text-[#1e3a5f] text-[12.5px] font-medium">
                          {task.subject}
                        </span>
                        <span className="px-2.5 py-0.5 rounded-full bg-[#dceeff] text-[#1e3a5f] text-[12.5px] font-medium tabular-nums">
                          {task.dueDate
                            ? formatThaiDateFromKey(task.dueDate)
                            : 'ไม่มีกำหนดส่ง'}
                        </span>
                      </div>
                    </div>
                  </div>

                  <h4 className="mt-3 text-[16.5px] font-bold text-[#2b3036] break-words">
                    {task.title}
                  </h4>

                  {task.description && (
                    <RichTextContent
                      text={task.description}
                      accountsMap={accountsMap}
                      className="mt-1 text-[14px] text-[#4b5b6c]"
                    />
                  )}

                  {task.imageDataUrl && (
                    <div className="mt-2.5 overflow-hidden rounded-2xl bg-[#f4f7fb]">
                      <img
                        src={task.imageDataUrl}
                        alt={`รูปภาพประกอบงาน ${task.title}`}
                        className="w-full max-h-[220px] object-cover"
                      />
                    </div>
                  )}

                  <p className="mt-2 text-[12px] text-[#6e7e91] tabular-nums">
                    <span>สั่งงาน {formatThaiDateFromKey(task.assignedDate)}</span>
                    <span aria-hidden="true"> · </span>
                    <span>เพิ่มเมื่อ {formatThaiDateTimeShort(task.createdAt)}</span>
                    {task.editedAt && (
                      <span className="text-[#8492a2]"> (แก้ไขแล้ว)</span>
                    )}
                  </p>

                  <div className="mt-3 pt-2.5 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0 flex-wrap">
                      <button
                        type="button"
                        onClick={() => handleToggleDone(task.id)}
                        aria-pressed={isDoneByMe}
                        className={`h-[34px] px-3.5 rounded-full text-[13px] font-medium inline-flex items-center gap-1.5 transition-all active:scale-[0.96] cursor-pointer ${
                          isDoneByMe
                            ? 'bg-[#16a34a] text-white'
                            : 'bg-[#eef5ff] hover:bg-[#e1eeff] text-[#1477ff]'
                        }`}
                      >
                        <Check className="w-3.5 h-3.5" strokeWidth={2.8} />
                        <span>{isDoneByMe ? 'ทำแล้ว' : 'ติ๊กว่าทำแล้ว'}</span>
                      </button>

                      <EmojiReactionControl
                        currentAccountId={viewerAccount.id}
                        reactions={task.reactions}
                        accountsMap={accountsMap}
                        onReact={(emoji) => handleTaskReact(task.id, emoji)}
                        size="sm"
                      />
                    </div>

                    <span className="text-[12.5px] font-medium text-[#5c6d80] tabular-nums">
                      ทำแล้ว {task.completions.length} คน
                    </span>
                  </div>
                </article>
              );
            })}
          </div>
        )
      ) : userPosts.length === 0 ? (
        <div className="benchama-card px-5 py-6 text-center">
          <p className="text-[14px] text-[#607286]">
            ยังไม่มีโพสต์พูดคุยจาก {authorName}
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {userPosts.map((post) => {
            const attachedTask = post.attachedTaskId
              ? tasksMap.get(post.attachedTaskId) ?? null
              : null;

            return (
              <article key={post.id} className="benchama-card px-5 py-4">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-full bg-[#e8edf2] border border-[#d3dce6] flex items-center justify-center overflow-hidden shrink-0">
                    {targetAccount.profile.avatarDataUrl ? (
                      <img
                        src={targetAccount.profile.avatarDataUrl}
                        alt={authorName}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <User className="w-5 h-5 text-[#5c6d80]" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <p className="text-[14.5px] font-bold text-[#2b3036] truncate leading-tight">
                      {authorName}
                    </p>
                    <p className="text-[12px] text-[#6e7e91] tabular-nums">
                      @{targetAccount.handle} ·{' '}
                      {formatThaiDateTimeShort(post.createdAt)}
                      {post.editedAt && (
                        <span className="text-[#8492a2]"> (แก้ไขแล้ว)</span>
                      )}
                    </p>
                  </div>
                </div>

                {post.text && (
                  <RichTextContent
                    text={post.text}
                    accountsMap={accountsMap}
                    className="mt-2.5 text-[14.5px] text-[#2e353d]"
                  />
                )}

                {post.imageDataUrl && (
                  <div className="mt-2.5 overflow-hidden rounded-2xl bg-[#f4f7fb]">
                    <img
                      src={post.imageDataUrl}
                      alt="รูปภาพประกอบโพสต์"
                      className="w-full max-h-[240px] object-cover"
                    />
                  </div>
                )}

                {post.fileAttachment && (
                  <a
                    href={post.fileAttachment.dataUrl}
                    download={post.fileAttachment.name}
                    className="mt-2.5 flex items-center justify-between gap-2.5 rounded-2xl bg-[#f4f7fb] hover:bg-[#ebf1f8] px-3.5 py-2.5 transition-colors"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <FileText className="w-4 h-4 text-[var(--app-accent)] shrink-0" />
                      <div className="min-w-0">
                        <p className="text-[13px] font-semibold text-[#2b3036] truncate">
                          {post.fileAttachment.name}
                        </p>
                        <p className="text-[11px] text-[#6d7e91] tabular-nums">
                          {formatFileSize(post.fileAttachment.size)}
                        </p>
                      </div>
                    </div>
                    <Download className="w-4 h-4 text-[#5f7690] shrink-0" />
                  </a>
                )}

                {attachedTask && (
                  <div className="mt-2.5 rounded-2xl bg-[#f5f9ff] border border-[#dce9fb] px-3.5 py-2.5 flex items-start gap-2.5">
                    <ClipboardList className="w-4 h-4 text-[var(--app-accent)] shrink-0 mt-0.5" />
                    <div className="min-w-0">
                      <p className="text-[11.5px] font-medium text-[var(--app-accent)]">
                        {attachedTask.subject}
                      </p>
                      <p className="text-[13.5px] font-bold text-[#2b3036] truncate">
                        {attachedTask.title}
                      </p>
                    </div>
                  </div>
                )}

                {post.attachedCard && (
                  <div className="mt-2.5 flex justify-start">
                    <DmSharedCardBubble
                      card={
                        post.attachedCard === 'stars'
                          ? buildStarsDmCard(targetAccount)
                          : buildProfileDmCard(targetAccount)
                      }
                      accountsById={accountsMap}
                      isMine={false}
                      onOpenProfile={(accountId) => openProfile(accountId)}
                    />
                  </div>
                )}

                {/* Post Reactions */}
                <div className="mt-3 pt-2.5 border-t border-slate-100 flex items-center justify-between gap-2">
                  <EmojiReactionControl
                    currentAccountId={viewerAccount.id}
                    reactions={post.reactions}
                    accountsMap={accountsMap}
                    onReact={(emoji) => handlePostReact(post.id, emoji)}
                    size="sm"
                    label="แสดงความรู้สึก"
                  />
                  <span className="text-[12px] text-[#6d7e91] tabular-nums whitespace-nowrap shrink-0">
                    ความคิดเห็น {post.comments.length}
                  </span>
                </div>

                {/* Comments with Reactions */}
                {post.comments.length > 0 && (
                  <div className="mt-2.5 pt-2.5 border-t border-slate-100 space-y-2">
                    {post.comments.map((comment) => {
                      const isPostOwner =
                        post.createdByAccountId === viewerAccount.id;
                      const isCommentAuthor =
                        comment.accountId === viewerAccount.id;
                      const canPostOwnerHide = isPostOwner && !isCommentAuthor;
                      const isHidden = Boolean(comment.hidden);

                      if (isHidden && !isPostOwner && !isCommentAuthor) {
                        return null;
                      }

                      const cUser = accountsMap.get(comment.accountId);
                      const cName =
                        cUser?.profile.displayName || cUser?.handle || 'ผู้ใช้';
                      const menuKey = `profile_${post.id}_${comment.id}`;
                      const isEditingThis =
                        editingComment?.postId === post.id &&
                        editingComment?.commentId === comment.id;

                      if (isHidden && isPostOwner && !isCommentAuthor) {
                        return (
                          <div
                            key={comment.id}
                            className="flex items-center justify-between gap-2 rounded-2xl bg-[#f4f7fb] px-3 py-2 text-[12px] text-[#7c8c9e]"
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
                        <div key={comment.id} className="flex items-start gap-2">
                          <button
                            type="button"
                            onClick={() => openProfile(comment.accountId)}
                            aria-label={`ดูโปรไฟล์ ${cName}`}
                            className="w-7 h-7 rounded-full bg-[#e8edf2] border border-[#d3dce6] flex items-center justify-center overflow-hidden shrink-0 mt-0.5 cursor-pointer"
                          >
                            {cUser?.profile.avatarDataUrl ? (
                              <img
                                src={cUser.profile.avatarDataUrl}
                                alt={cName}
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              <User className="w-3.5 h-3.5 text-[#5c6d80]" />
                            )}
                          </button>
                          <div className="flex-1 min-w-0">
                            <div className="rounded-2xl bg-[#f4f7fb] px-3 py-2">
                              <div className="flex items-center justify-between gap-2">
                                <p className="text-[12px] font-semibold text-[#2b3036] truncate">
                                  <button
                                    type="button"
                                    onClick={() => openProfile(comment.accountId)}
                                    className="hover:text-[var(--app-accent)] hover:underline cursor-pointer"
                                  >
                                    {cName}
                                  </button>
                                  {(comment.editedAt || (isHidden && isCommentAuthor)) && (
                                    <span className="font-normal text-[#7c8c9e] text-[10.5px]">
                                      {comment.editedAt ? ' (แก้ไขแล้ว)' : ''}
                                      {isHidden && isCommentAuthor ? ' · ถูกซ่อน' : ''}
                                    </span>
                                  )}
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
                                          className="animate-benchama-modal absolute right-0 top-6 z-40 min-w-[136px] rounded-[22px] bg-white border border-slate-100 shadow-[0_10px_24px_rgba(15,23,42,0.14)] p-1.5 space-y-0.5"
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
                                                className="w-full h-8 px-3 rounded-[16px] flex items-center gap-2 text-[12px] font-medium text-[#2b3036] hover:bg-[#f2f7ff] cursor-pointer transition-colors"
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
                                                className="w-full h-8 px-3 rounded-[16px] flex items-center gap-2 text-[12px] font-medium text-[#b42318] hover:bg-[#fff1f2] cursor-pointer transition-colors"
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
                                              className="w-full h-8 px-3 rounded-[16px] flex items-center gap-2 text-[12px] font-medium text-[#4b5b6c] hover:bg-slate-100 cursor-pointer whitespace-nowrap transition-colors"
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
                                    className="flex-1 min-w-0 h-8 rounded-full bg-white px-3 text-[12.5px] text-[#24292f] focus:outline-none focus:ring-2 focus:ring-[var(--app-accent-ring)]"
                                  />
                                  <button
                                    type="submit"
                                    className="benchama-primary-btn h-8 px-3 text-[12px] font-medium cursor-pointer"
                                  >
                                    บันทึก
                                  </button>
                                </form>
                              ) : (
                                <p className="text-[13px] text-[#313538] break-words whitespace-pre-wrap">
                                  <MentionText text={comment.text} accountsMap={accountsMap} />
                                </p>
                              )}
                            </div>
                            <div className="mt-1 pl-1">
                              <EmojiReactionControl
                                currentAccountId={viewerAccount.id}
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
                  </div>
                )}

                <form
                  onSubmit={(e) => handleAddComment(e, post.id)}
                  className="mt-2.5 flex items-center gap-2"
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
                    className="flex-1 min-w-0 h-[36px] rounded-full bg-[#eef2f6] px-3.5 text-[13px] text-[#24292f] placeholder:text-[#8492a2] focus:outline-none focus:bg-[#f4f7fb] focus:ring-2 focus:ring-[var(--app-accent-ring)]"
                  />
                  <button
                    type="submit"
                    aria-label="ส่งความคิดเห็น"
                    disabled={!(commentDrafts[post.id] ?? '').trim()}
                    className="benchama-primary-btn w-[36px] h-[36px] flex items-center justify-center shrink-0 cursor-pointer"
                  >
                    <Send className="w-3.5 h-3.5" />
                  </button>
                </form>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
