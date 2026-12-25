import { useEffect, useMemo, useState } from 'react';
import {
  Calendar,
  Check,
  CheckCircle2,
  ChevronLeft,
  ClipboardList,
  Download,
  FileText,
  Globe,
  Link2,
  MessageCircle,
  MessageSquareText,
  Share2,
  Trash2,
  User,
  X,
} from './AppIcons';
import {
  formatClassLabel,
  listAllAccounts,
  subscribeAccountsUpdated,
  type BenchamaAccount,
} from '../lib/benchamaAuth';
import {
  addTaskComment,
  deleteTaskComment,
  formatThaiDateFromKey,
  formatThaiDateTimeShort,
  incrementTaskShareCount,
  listTasks,
  toggleHideTaskComment,
  toggleTaskCommentReaction,
  toggleTaskCompletion,
  toggleTaskReaction,
  updateTaskComment,
  upsertTaskFromCloud,
  type TaskItem,
} from '../lib/benchamaData';
import {
  addPostComment,
  deletePostComment,
  formatFileSize,
  incrementPostShareCount,
  listPosts,
  toggleCommentReaction,
  toggleHidePostComment,
  togglePostReaction,
  updatePostComment,
  upsertPostFromCloud,
  type DiscussionPost,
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
import {
  buildPostShareUrl,
  buildTaskShareUrl,
  copyTextToClipboard,
} from '../lib/benchamaShare';
import { CommentsModal } from './CommentsModal';
import { DmSharedCardBubble } from './DmSharedCardView';
import { EmojiReactionControl } from './EmojiReactionBar';
import { RichTextContent } from './RichTextTools';
import { useProfilePreview } from './ProfilePreviewContext';
import { ShareToDmPickerModal } from './ShareToDmPickerModal';
import { ViewportPortal } from './ViewportPortal';

interface SharedContentDetailViewProps {
  kind: 'post' | 'task';
  contentId: string;
  viewerAccount: BenchamaAccount | null;
  onClose: () => void;
  onOpenProfile?: (accountOrId: BenchamaAccount | string) => void;
  onOpenRelated?: (kind: 'post' | 'task', id: string) => void;
}

export function SharedContentDetailView({
  kind,
  contentId,
  viewerAccount,
  onClose,
  onOpenProfile,
  onOpenRelated,
}: SharedContentDetailViewProps) {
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
  const [commentsOpen, setCommentsOpen] = useState(false);
  const [showShareModal, setShowShareModal] = useState(false);
  const [showCompletions, setShowCompletions] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [lightboxImage, setLightboxImage] = useState<string | null>(null);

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
    if (!copiedLink) return;
    const t = window.setTimeout(() => setCopiedLink(false), 2200);
    return () => window.clearTimeout(t);
  }, [copiedLink]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !commentsOpen && !showShareModal && !lightboxImage) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose, commentsOpen, showShareModal, lightboxImage]);

  const { accountsList, accountsMap } = useMemo(() => {
    void accountsVersion;
    const list = listAllAccounts();
    const map = new Map<string, BenchamaAccount>();
    for (const acc of list) map.set(acc.id, acc);
    return { accountsList: list, accountsMap: map };
  }, [accountsVersion]);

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
    return tasks.find((t) => t.id === post.attachedTaskId) ?? null;
  }, [post?.attachedTaskId, tasks]);

  const shareUrl =
    kind === 'post' ? buildPostShareUrl(contentId) : buildTaskShareUrl(contentId);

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

  const handleCopyLink = async () => {
    const ok = await copyTextToClipboard(shareUrl);
    if (!ok) {
      setNotice('ไม่สามารถคัดลอกลิงก์ได้');
      return;
    }
    if (kind === 'post' && post) {
      setPosts(incrementPostShareCount(post.id));
    } else if (kind === 'task' && task) {
      setTasks(incrementTaskShareCount(task.id));
    }
    setCopiedLink(true);
    setNotice('คัดลอกลิงก์แล้ว');
  };

  const isMissing = (kind === 'post' && !post) || (kind === 'task' && !task);
  const headerTitle = kind === 'post' ? 'โพสต์พูดคุย' : 'รายละเอียดงาน';

  const groupReactionsReadOnly = (reactions: { emoji: string }[]) => {
    const counts = new Map<string, number>();
    for (const r of reactions) counts.set(r.emoji, (counts.get(r.emoji) ?? 0) + 1);
    return Array.from(counts.entries())
      .map(([emoji, count]) => ({ emoji, count }))
      .sort((a, b) => b.count - a.count);
  };

  return (
    <main className="benchama-backdrop min-h-dvh w-full flex flex-col">
      {/* Fixed transparent top bar */}
      <header
        className="sticky top-0 z-30 pointer-events-none px-5 sm:px-6 flex items-center justify-between gap-3 shrink-0"
        style={{
          paddingTop: 'calc(env(safe-area-inset-top, 0px) + 0.75rem)',
          paddingBottom: '0.65rem',
        }}
      >
        <div className="relative w-full max-w-[680px] mx-auto min-h-[56px] flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={onClose}
            aria-label="ย้อนกลับ"
            className="pointer-events-auto w-[48px] h-[48px] rounded-full bg-white/92 hover:bg-white shadow-[0_6px_18px_rgba(15,23,42,0.1)] text-[#2b3036] flex items-center justify-center active:scale-[0.94] transition-all shrink-0 cursor-pointer"
          >
            <ChevronLeft className="w-6 h-6" strokeWidth={2.3} />
          </button>

          <div className="pointer-events-none absolute left-1/2 -translate-x-1/2 max-w-[calc(100%-176px)] sm:max-w-[calc(100%-220px)] flex items-center justify-center gap-1.5 min-w-0 [text-shadow:0_1px_10px_rgba(255,255,255,0.9)]">
            {kind === 'post' ? (
              <MessageSquareText className="w-4 h-4 text-[#2563eb] shrink-0" />
            ) : (
              <ClipboardList className="w-4 h-4 text-[#d97706] shrink-0" />
            )}
            <h1 className="text-[17px] sm:text-[18px] font-bold text-[#1e293b] truncate">
              {headerTitle}
            </h1>
          </div>

          {!isMissing ? (
            <button
              type="button"
              onClick={() => {
                if (viewerAccount) {
                  setShowShareModal(true);
                } else {
                  void handleCopyLink();
                }
              }}
              aria-label={viewerAccount ? 'แชร์' : 'คัดลอกลิงก์'}
              className="pointer-events-auto h-10 px-3 rounded-full bg-white/92 hover:bg-white shadow-[0_6px_18px_rgba(15,23,42,0.08)] text-[var(--app-accent)] text-[13.5px] font-semibold inline-flex items-center gap-1.5 transition-colors shrink-0 cursor-pointer"
            >
              {copiedLink ? (
                <>
                  <Check className="w-4 h-4 text-[#16a34a]" strokeWidth={2.4} />
                  <span className="text-[#16a34a]">คัดลอกแล้ว</span>
                </>
              ) : viewerAccount ? (
                <>
                  <Share2 className="w-4 h-4" strokeWidth={2.2} />
                  <span>แชร์</span>
                </>
              ) : (
                <>
                  <Link2 className="w-4 h-4" strokeWidth={2.2} />
                  <span>คัดลอก</span>
                </>
              )}
            </button>
          ) : (
            <span className="w-[48px] shrink-0" aria-hidden="true" />
          )}
        </div>
      </header>

      {/* Main Content */}
      <div
        className="flex-1 w-full max-w-[680px] mx-auto px-4 sm:px-6 py-6"
        style={{ paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 2.5rem)' }}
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
              onClick={onClose}
              className="benchama-primary-btn mt-6 h-[44px] px-7 text-[15px] font-semibold cursor-pointer"
            >
              {viewerAccount ? 'กลับสู่หน้าเดิม' : 'เข้าสู่ระบบ BenchamaID'}
            </button>
          </div>
        ) : kind === 'post' && post ? (
          (() => {
            const author = accountsMap.get(post.createdByAccountId) ?? null;
            const authorName = author?.profile.displayName || author?.handle || 'ผู้ใช้';
            const authorClass = author ? formatClassLabel(author.profile, author.handle) : '';
            const readOnlyReactions = groupReactionsReadOnly(post.reactions);
            const visibleReadOnlyComments = post.comments.filter((c) => !c.hidden);

            return (
              <div className="space-y-4">
                <article className="benchama-card animate-benchama-card p-5 sm:p-6">
                  {/* Author Row */}
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      disabled={!viewerAccount}
                      onClick={() => handleOpenProfile(author ?? post.createdByAccountId)}
                      className={`w-12 h-12 rounded-full bg-[#eef5ff] border-2 border-[#c8dfff] flex items-center justify-center overflow-hidden shrink-0 ${
                        viewerAccount
                          ? 'cursor-pointer hover:ring-2 hover:ring-[var(--app-accent-soft)] transition-all'
                          : 'cursor-default'
                      }`}
                    >
                      {author?.profile.avatarDataUrl ? (
                        <img
                          src={author.profile.avatarDataUrl}
                          alt={authorName}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <User className="w-6 h-6 text-[#5a9fff]" />
                      )}
                    </button>
                    <div className="min-w-0 flex-1">
                      <button
                        type="button"
                        disabled={!viewerAccount}
                        onClick={() => handleOpenProfile(author ?? post.createdByAccountId)}
                        className={`text-[16px] font-bold text-[#1e293b] leading-snug truncate block text-left ${
                          viewerAccount
                            ? 'hover:text-[var(--app-accent)] hover:underline underline-offset-2 cursor-pointer'
                            : 'cursor-default'
                        }`}
                      >
                        {authorName}
                      </button>
                      <p className="text-[12.5px] text-[#64748b] truncate tabular-nums">
                        {author?.handle ? `@${author.handle}` : ''}
                        {authorClass ? ` · ${authorClass}` : ''}
                        {(author?.handle || authorClass) ? ' · ' : ''}
                        {formatThaiDateTimeShort(post.createdAt)}
                        {post.editedAt ? ' · แก้ไขแล้ว' : ''}
                      </p>
                    </div>
                  </div>

                  {/* Text */}
                  {post.text && (
                    <RichTextContent
                      text={post.text}
                      accountsMap={accountsMap}
                      className="mt-4 text-[15.5px] text-[#1e293b]"
                    />
                  )}

                  {/* Full image */}
                  {post.imageDataUrl && (
                    <button
                      type="button"
                      onClick={() => setLightboxImage(post.imageDataUrl)}
                      className="mt-4 block w-full overflow-hidden rounded-2xl bg-slate-100 cursor-zoom-in"
                    >
                      <img
                        src={post.imageDataUrl}
                        alt="รูปประกอบโพสต์"
                        className="w-full max-h-[520px] object-contain mx-auto"
                      />
                    </button>
                  )}

                  {/* File attachment */}
                  {post.fileAttachment && (
                    <a
                      href={post.fileAttachment.dataUrl}
                      download={post.fileAttachment.name}
                      className="mt-4 flex items-center justify-between gap-3 rounded-2xl bg-[#f4f7fb] hover:bg-[#e8eff7] px-4 py-3 transition-colors"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="w-10 h-10 rounded-xl bg-white text-[var(--app-accent)] flex items-center justify-center shrink-0 shadow-xs">
                          <FileText className="w-5 h-5" />
                        </span>
                        <div className="min-w-0">
                          <p className="text-[14px] font-semibold text-[#1e293b] truncate">
                            {post.fileAttachment.name}
                          </p>
                          <p className="text-[12px] text-[#64748b]">
                            {formatFileSize(post.fileAttachment.size)}
                          </p>
                        </div>
                      </div>
                      <Download className="w-4.5 h-4.5 text-[#5f7690] shrink-0" />
                    </a>
                  )}

                  {/* Attached Task */}
                  {post.attachedTaskId && (
                    <div className="mt-4">
                      {attachedTask ? (
                        <button
                          type="button"
                          onClick={() => onOpenRelated?.('task', attachedTask.id)}
                          className="w-full text-left rounded-2xl bg-[#fffbeb] border border-[#fde68a] px-4 py-3 hover:bg-[#fef3c7]/60 transition-colors cursor-pointer"
                        >
                          <div className="flex items-start gap-2.5">
                            <span className="w-8 h-8 rounded-full bg-white text-[#d97706] flex items-center justify-center shrink-0 mt-0.5 shadow-xs">
                              <ClipboardList className="w-4 h-4" />
                            </span>
                            <div className="min-w-0 flex-1">
                              <p className="text-[11.5px] font-semibold text-[#b45309]">
                                งานที่แนบ · {attachedTask.subject}
                              </p>
                              <p className="text-[15px] font-bold text-[#1e293b] break-words">
                                {attachedTask.title}
                              </p>
                              <p className="text-[12px] text-[#92400e] tabular-nums">
                                {attachedTask.dueDate
                                  ? `กำหนดส่ง ${formatThaiDateFromKey(attachedTask.dueDate)}`
                                  : `สั่งงาน ${formatThaiDateFromKey(attachedTask.assignedDate)}`}
                                {' · '}ทำแล้ว {attachedTask.completions.length} คน
                              </p>
                            </div>
                          </div>
                        </button>
                      ) : (
                        <div className="rounded-2xl bg-slate-50 border border-slate-200 px-4 py-3 flex items-center gap-2 text-[13px] text-[#64748b]">
                          <Trash2 className="w-4 h-4 shrink-0" />
                          <span>งานที่แนบไว้ถูกลบไปแล้ว</span>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Attached BenchamaID / Star card */}
                  {post.attachedCard && author && (
                    <div className="mt-4 flex justify-start">
                      <DmSharedCardBubble
                        card={
                          post.attachedCard === 'stars'
                            ? buildStarsDmCard(author)
                            : buildProfileDmCard(author)
                        }
                        accountsById={accountsMap}
                        isMine={false}
                        onOpenProfile={
                          viewerAccount ? (target) => handleOpenProfile(target) : undefined
                        }
                      />
                    </div>
                  )}

                  {/* Actions Bar */}
                  <div className="mt-5 pt-3.5 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
                    {viewerAccount ? (
                      <EmojiReactionControl
                        currentAccountId={viewerAccount.id}
                        reactions={post.reactions}
                        accountsMap={accountsMap}
                        onReact={(emoji) =>
                          setPosts(togglePostReaction(post.id, viewerAccount.id, emoji))
                        }
                        label="แสดงความรู้สึก"
                      />
                    ) : (
                      <div className="flex flex-wrap items-center gap-1.5">
                        {readOnlyReactions.map((r) => (
                          <span
                            key={r.emoji}
                            className="inline-flex items-center gap-1 rounded-full bg-[#f4f7fb] px-2.5 py-1 text-[13px] font-medium text-[#334155] tabular-nums"
                          >
                            <span>{r.emoji}</span>
                            <span>{r.count}</span>
                          </span>
                        ))}
                      </div>
                    )}

                    <div className="flex items-center gap-1.5">
                      {viewerAccount && (
                        <button
                          type="button"
                          onClick={() => setCommentsOpen(true)}
                          className="h-[36px] px-3 rounded-full hover:bg-slate-100 inline-flex items-center gap-1.5 text-[13px] font-medium text-[#4b5b6c] transition-colors cursor-pointer tabular-nums whitespace-nowrap shrink-0"
                        >
                          <MessageCircle className="w-4 h-4" />
                          <span>{post.comments.length}</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => void handleCopyLink()}
                        className="h-[36px] px-3 rounded-full hover:bg-slate-100 inline-flex items-center gap-1.5 text-[13px] font-medium text-[#4b5b6c] transition-colors cursor-pointer whitespace-nowrap shrink-0"
                      >
                        {copiedLink ? (
                          <Check className="w-4 h-4 text-[#16a34a]" />
                        ) : (
                          <Link2 className="w-4 h-4" />
                        )}
                        <span className={copiedLink ? 'text-[#16a34a]' : ''}>
                          {copiedLink ? 'คัดลอกแล้ว' : 'คัดลอกลิงก์'}
                        </span>
                      </button>
                      {viewerAccount && (
                        <button
                          type="button"
                          onClick={() => setShowShareModal(true)}
                          className="h-[36px] px-3 rounded-full hover:bg-slate-100 inline-flex items-center gap-1.5 text-[13px] font-medium text-[#4b5b6c] transition-colors cursor-pointer tabular-nums whitespace-nowrap shrink-0"
                        >
                          <Share2 className="w-4 h-4" />
                          <span>{post.shareCount ?? 0}</span>
                        </button>
                      )}
                    </div>
                  </div>
                </article>

                {/* Read-only comment preview when signed out OR quick prompt button when signed in */}
                {viewerAccount ? (
                  <button
                    type="button"
                    onClick={() => setCommentsOpen(true)}
                    className="w-full benchama-card px-5 py-4 flex items-center justify-between gap-3 hover:bg-[#f8fbff] transition-colors text-left cursor-pointer"
                  >
                    <div className="flex items-center gap-2.5 text-[14.5px] font-semibold text-[#334155]">
                      <MessageCircle className="w-5 h-5 text-[var(--app-accent)]" />
                      <span>ความคิดเห็น ({post.comments.length})</span>
                    </div>
                    <span className="text-[13px] font-semibold text-[var(--app-accent)]">
                      ดู / เขียนเพิ่ม
                    </span>
                  </button>
                ) : (
                  visibleReadOnlyComments.length > 0 && (
                    <section className="benchama-card p-5 space-y-3">
                      <h2 className="text-[15px] font-bold text-[#1e293b]">
                        ความคิดเห็น ({visibleReadOnlyComments.length})
                      </h2>
                      <ul className="space-y-2.5">
                        {visibleReadOnlyComments.map((c) => {
                          const cAuthor = accountsMap.get(c.accountId);
                          const cName =
                            cAuthor?.profile.displayName || cAuthor?.handle || 'ผู้ใช้';
                          return (
                            <li
                              key={c.id}
                              className="rounded-2xl bg-[#f4f7fb] px-3.5 py-2.5"
                            >
                              <p className="text-[13px] font-bold text-[#1e293b]">
                                {cName}
                              </p>
                              <p className="text-[13.5px] text-[#334155] whitespace-pre-wrap break-words">
                                {c.text}
                              </p>
                            </li>
                          );
                        })}
                      </ul>
                    </section>
                  )
                )}
              </div>
            );
          })()
        ) : task ? (
          (() => {
            const creator = accountsMap.get(task.createdByAccountId) ?? null;
            const creatorName = creator?.profile.displayName || creator?.handle || 'ผู้ใช้';
            const creatorClass = creator
              ? formatClassLabel(creator.profile, creator.handle)
              : '';
            const isDone = viewerAccount
              ? task.completions.some((c) => c.accountId === viewerAccount.id)
              : false;
            const taskComments = task.comments ?? [];
            const readOnlyReactions = groupReactionsReadOnly(task.reactions ?? []);
            const visibleReadOnlyComments = taskComments.filter((c) => !c.hidden);

            return (
              <div className="space-y-4">
                <article className="benchama-card animate-benchama-card p-5 sm:p-6">
                  {/* Meta pills */}
                  <div className="flex flex-wrap items-center gap-2 mb-3">
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-[#fef3c7] text-[#92400e] px-3 py-1 text-[12.5px] font-semibold">
                      <ClipboardList className="w-3.5 h-3.5" />
                      <span>{task.subject}</span>
                    </span>
                    {task.isPublic && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-[#eff6ff] text-[#1d4ed8] px-2.5 py-1 text-[12px] font-semibold">
                        <Globe className="w-3.5 h-3.5" />
                        <span>สาธารณะ</span>
                      </span>
                    )}
                  </div>

                  {/* Title */}
                  <h2 className="text-[22px] sm:text-[24px] font-bold text-[#1e293b] leading-snug break-words">
                    {task.title}
                  </h2>

                  {/* Dates */}
                  <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px] text-[#64748b] tabular-nums">
                    <span className="inline-flex items-center gap-1.5">
                      <Calendar className="w-4 h-4 text-[var(--app-accent)]" />
                      <span>สั่ง: {formatThaiDateFromKey(task.assignedDate, 'short')}</span>
                    </span>
                    {task.dueDate && (
                      <span className="inline-flex items-center gap-1.5 font-semibold text-[#b45309]">
                        <span>ส่ง: {formatThaiDateFromKey(task.dueDate, 'short')}</span>
                      </span>
                    )}
                  </div>

                  {/* Creator Row */}
                  <div className="mt-4 pt-3.5 border-t border-slate-100 flex items-center gap-2.5">
                    <button
                      type="button"
                      disabled={!viewerAccount}
                      onClick={() => handleOpenProfile(creator ?? task.createdByAccountId)}
                      className={`w-9 h-9 rounded-full bg-[#eef5ff] border border-[#c8dfff] flex items-center justify-center overflow-hidden shrink-0 ${
                        viewerAccount ? 'cursor-pointer hover:ring-2 hover:ring-[var(--app-accent-soft)]' : 'cursor-default'
                      }`}
                    >
                      {creator?.profile.avatarDataUrl ? (
                        <img
                          src={creator.profile.avatarDataUrl}
                          alt={creatorName}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <User className="w-4.5 h-4.5 text-[#5a9fff]" />
                      )}
                    </button>
                    <div className="min-w-0 flex-1">
                      <button
                        type="button"
                        disabled={!viewerAccount}
                        onClick={() => handleOpenProfile(creator ?? task.createdByAccountId)}
                        className={`text-[14px] font-bold text-[#1e293b] truncate block text-left ${
                          viewerAccount ? 'hover:text-[var(--app-accent)] hover:underline cursor-pointer' : 'cursor-default'
                        }`}
                      >
                        {creatorName}
                      </button>
                      <p className="text-[12px] text-[#64748b] truncate tabular-nums">
                        {creator?.handle ? `@${creator.handle}` : ''}
                        {creatorClass ? ` · ${creatorClass}` : ''}
                        {(creator?.handle || creatorClass) ? ' · ' : ''}
                        {formatThaiDateTimeShort(task.createdAt)}
                      </p>
                    </div>
                  </div>

                  {/* Description */}
                  {task.description && (
                    <RichTextContent
                      text={task.description}
                      accountsMap={accountsMap}
                      className="mt-4 text-[15px] text-[#334155]"
                    />
                  )}

                  {/* Full image */}
                  {task.imageDataUrl && (
                    <button
                      type="button"
                      onClick={() => setLightboxImage(task.imageDataUrl ?? null)}
                      className="mt-4 block w-full overflow-hidden rounded-2xl bg-slate-100 cursor-zoom-in"
                    >
                      <img
                        src={task.imageDataUrl}
                        alt="รูปประกอบงาน"
                        className="w-full max-h-[520px] object-contain mx-auto"
                      />
                    </button>
                  )}

                  {/* Completion Toggle & Summary */}
                  <div className="mt-5 flex flex-wrap items-center gap-2.5">
                    {viewerAccount && (
                      <button
                        type="button"
                        onClick={() =>
                          setTasks(toggleTaskCompletion(task.id, viewerAccount.id))
                        }
                        className={`h-[42px] px-5 rounded-full text-[14px] font-semibold inline-flex items-center gap-2 transition-all active:scale-[0.98] cursor-pointer ${
                          isDone
                            ? 'bg-[#dcfce7] text-[#166534] hover:bg-[#bbf7d0]'
                            : 'bg-[var(--app-accent)] text-white hover:bg-[var(--app-accent-hover)]'
                        }`}
                      >
                        <CheckCircle2 className="w-4.5 h-4.5" strokeWidth={2.2} />
                        <span>{isDone ? 'ทำเสร็จแล้ว' : 'ทำเครื่องหมายว่าเสร็จแล้ว'}</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setShowCompletions((v) => !v)}
                      className="h-[42px] px-4 rounded-full bg-[#f4f7fb] hover:bg-[#e8eff7] text-[13.5px] font-semibold text-[#475569] tabular-nums transition-colors cursor-pointer"
                    >
                      เสร็จแล้ว {task.completions.length} คน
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
                            const name = acc?.profile.displayName || acc?.handle || 'ผู้ใช้';
                            return (
                              <li key={c.accountId}>
                                <button
                                  type="button"
                                  disabled={!viewerAccount}
                                  onClick={() => handleOpenProfile(acc ?? c.accountId)}
                                  className={`w-full flex items-center gap-2.5 text-left rounded-xl px-2 py-1.5 ${
                                    viewerAccount ? 'hover:bg-white cursor-pointer' : 'cursor-default'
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
                                    <p className="text-[13.5px] font-semibold text-[#1e293b] truncate">
                                      {name}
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

                  {/* Reactions, Comments & Share */}
                  <div className="mt-5 pt-3.5 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
                    {viewerAccount ? (
                      <EmojiReactionControl
                        currentAccountId={viewerAccount.id}
                        reactions={task.reactions ?? []}
                        accountsMap={accountsMap}
                        onReact={(emoji) =>
                          setTasks(toggleTaskReaction(task.id, viewerAccount.id, emoji))
                        }
                        label="แสดงความรู้สึก"
                      />
                    ) : (
                      <div className="flex flex-wrap items-center gap-1.5">
                        {readOnlyReactions.map((r) => (
                          <span
                            key={r.emoji}
                            className="inline-flex items-center gap-1 rounded-full bg-[#f4f7fb] px-2.5 py-1 text-[13px] font-medium text-[#334155] tabular-nums"
                          >
                            <span>{r.emoji}</span>
                            <span>{r.count}</span>
                          </span>
                        ))}
                      </div>
                    )}

                    <div className="flex items-center gap-1.5">
                      {viewerAccount && (
                        <button
                          type="button"
                          onClick={() => setCommentsOpen(true)}
                          className="h-[36px] px-3 rounded-full hover:bg-slate-100 inline-flex items-center gap-1.5 text-[13px] font-medium text-[#4b5b6c] transition-colors cursor-pointer tabular-nums whitespace-nowrap shrink-0"
                        >
                          <MessageCircle className="w-4 h-4" />
                          <span>{taskComments.length}</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => void handleCopyLink()}
                        className="h-[36px] px-3 rounded-full hover:bg-slate-100 inline-flex items-center gap-1.5 text-[13px] font-medium text-[#4b5b6c] transition-colors cursor-pointer whitespace-nowrap shrink-0"
                      >
                        {copiedLink ? (
                          <Check className="w-4 h-4 text-[#16a34a]" />
                        ) : (
                          <Link2 className="w-4 h-4" />
                        )}
                        <span className={copiedLink ? 'text-[#16a34a]' : ''}>
                          {copiedLink ? 'คัดลอกแล้ว' : 'คัดลอกลิงก์'}
                        </span>
                      </button>
                      {viewerAccount && (
                        <button
                          type="button"
                          onClick={() => setShowShareModal(true)}
                          className="h-[36px] px-3 rounded-full hover:bg-slate-100 inline-flex items-center gap-1.5 text-[13px] font-medium text-[#4b5b6c] transition-colors cursor-pointer tabular-nums whitespace-nowrap shrink-0"
                        >
                          <Share2 className="w-4 h-4" />
                          <span>{task.shareCount ?? 0}</span>
                        </button>
                      )}
                    </div>
                  </div>
                </article>

                {viewerAccount ? (
                  <button
                    type="button"
                    onClick={() => setCommentsOpen(true)}
                    className="w-full benchama-card px-5 py-4 flex items-center justify-between gap-3 hover:bg-[#f8fbff] transition-colors text-left cursor-pointer"
                  >
                    <div className="flex items-center gap-2.5 text-[14.5px] font-semibold text-[#334155]">
                      <MessageCircle className="w-5 h-5 text-[var(--app-accent)]" />
                      <span>ความคิดเห็น ({taskComments.length})</span>
                    </div>
                    <span className="text-[13px] font-semibold text-[var(--app-accent)]">
                      ดู / เขียนเพิ่ม
                    </span>
                  </button>
                ) : (
                  visibleReadOnlyComments.length > 0 && (
                    <section className="benchama-card p-5 space-y-3">
                      <h2 className="text-[15px] font-bold text-[#1e293b]">
                        ความคิดเห็น ({visibleReadOnlyComments.length})
                      </h2>
                      <ul className="space-y-2.5">
                        {visibleReadOnlyComments.map((c) => {
                          const cAuthor = accountsMap.get(c.accountId);
                          const cName =
                            cAuthor?.profile.displayName || cAuthor?.handle || 'ผู้ใช้';
                          return (
                            <li
                              key={c.id}
                              className="rounded-2xl bg-[#f4f7fb] px-3.5 py-2.5"
                            >
                              <p className="text-[13px] font-bold text-[#1e293b]">
                                {cName}
                              </p>
                              <p className="text-[13.5px] text-[#334155] whitespace-pre-wrap break-words">
                                {c.text}
                              </p>
                            </li>
                          );
                        })}
                      </ul>
                    </section>
                  )
                )}
              </div>
            );
          })()
        ) : null}
      </div>

      {/* Comments Popup Modal (signed in) */}
      {viewerAccount && kind === 'post' && post && (
        <CommentsModal
          open={commentsOpen}
          onClose={() => setCommentsOpen(false)}
          title="โพสต์พูดคุย"
          subtitle={post.text.slice(0, 80) || undefined}
          sourceType="post"
          sourceId={post.id}
          ownerAccountId={post.createdByAccountId}
          currentAccount={viewerAccount}
          comments={post.comments}
          accountsList={accountsList}
          accountsMap={accountsMap}
          onAddComment={(text) => {
            const res = addPostComment({
              postId: post.id,
              accountId: viewerAccount.id,
              text,
            });
            if (res.ok) setPosts(res.posts);
          }}
          onUpdateComment={(commentId, text) => {
            const res = updatePostComment({
              postId: post.id,
              commentId,
              accountId: viewerAccount.id,
              text,
            });
            if (res.ok) setPosts(res.posts);
          }}
          onDeleteComment={(commentId) => {
            setPosts(deletePostComment(post.id, commentId, viewerAccount.id));
          }}
          onToggleHideComment={(commentId) => {
            setPosts(
              toggleHidePostComment({
                postId: post.id,
                commentId,
                accountId: viewerAccount.id,
              })
            );
          }}
          onReactComment={(commentId, emoji) => {
            setPosts(
              toggleCommentReaction(post.id, commentId, viewerAccount.id, emoji)
            );
          }}
        />
      )}

      {viewerAccount && kind === 'task' && task && (
        <CommentsModal
          open={commentsOpen}
          onClose={() => setCommentsOpen(false)}
          title={task.title}
          subtitle={task.subject}
          sourceType="task"
          sourceId={task.id}
          ownerAccountId={task.createdByAccountId}
          currentAccount={viewerAccount}
          comments={task.comments ?? []}
          accountsList={accountsList}
          accountsMap={accountsMap}
          onAddComment={(text) => {
            const res = addTaskComment({
              taskId: task.id,
              accountId: viewerAccount.id,
              text,
            });
            if (res.ok) setTasks(res.tasks);
          }}
          onUpdateComment={(commentId, text) => {
            const res = updateTaskComment({
              taskId: task.id,
              commentId,
              accountId: viewerAccount.id,
              text,
            });
            if (res.ok) setTasks(res.tasks);
          }}
          onDeleteComment={(commentId) => {
            setTasks(deleteTaskComment(task.id, commentId, viewerAccount.id));
          }}
          onToggleHideComment={(commentId) => {
            setTasks(
              toggleHideTaskComment({
                taskId: task.id,
                commentId,
                accountId: viewerAccount.id,
              })
            );
          }}
          onReactComment={(commentId, emoji) => {
            setTasks(
              toggleTaskCommentReaction(task.id, commentId, viewerAccount.id, emoji)
            );
          }}
        />
      )}

      {/* Share modal */}
      {viewerAccount && showShareModal && shareCard && (
        <ShareToDmPickerModal
          currentAccount={viewerAccount}
          sharedCard={shareCard}
          onClose={() => setShowShareModal(false)}
          onCopyLink={() => {
            if (kind === 'post' && post) {
              setPosts(incrementPostShareCount(post.id));
            } else if (kind === 'task' && task) {
              setTasks(incrementTaskShareCount(task.id));
            }
            setCopiedLink(true);
            setNotice('คัดลอกลิงก์แล้ว');
          }}
          onSent={(peer) => {
            if (kind === 'post' && post) {
              setPosts(incrementPostShareCount(post.id));
            } else if (kind === 'task' && task) {
              setTasks(incrementTaskShareCount(task.id));
            }
            setShowShareModal(false);
            setNotice(
              `แชร์${kind === 'post' ? 'โพสต์' : 'งาน'}ให้ ${peer.profile.displayName || peer.handle} แล้ว`
            );
          }}
        />
      )}

      {/* Lightbox */}
      {lightboxImage && (
        <ViewportPortal lockScroll>
          <div
            className="fixed inset-0 z-[110] bg-slate-950/90 backdrop-blur-sm flex items-center justify-center p-4"
            onClick={() => setLightboxImage(null)}
            role="dialog"
            aria-modal="true"
            aria-label="ดูรูปขนาดเต็ม"
          >
            <button
              type="button"
              onClick={() => setLightboxImage(null)}
              aria-label="ปิด"
              className="fixed top-4 right-4 z-[111] w-10 h-10 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center cursor-pointer"
              style={{ top: 'calc(env(safe-area-inset-top, 0px) + 1rem)' }}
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
            className="fixed left-1/2 -translate-x-1/2 z-[120] px-4 max-w-[calc(100vw-2rem)]"
            style={{ bottom: 'calc(env(safe-area-inset-bottom, 0px) + 2rem)' }}
          >
            <div className="animate-benchama-modal rounded-full bg-[#166534] text-white px-4 py-2 text-[13.5px] font-semibold shadow-lg whitespace-nowrap">
              {notice}
            </div>
          </div>
        </ViewportPortal>
      )}
    </main>
  );
}
