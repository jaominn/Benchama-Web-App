import { useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import {
  Check,
  ClipboardList,
  Download,
  FileText,
  MessageCircle,
  User,
} from './AppIcons';
import {
  formatRoomSyncCode,
  listAllAccounts,
  resolveDataVisibility,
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
  formatFileSize,
  listPosts,
  togglePostReaction,
  type DiscussionPost,
} from '../lib/benchamaDiscussion';
import { buildProfileDmCard, buildStarsDmCard } from '../lib/benchamaDm';
import { DmSharedCardBubble } from './DmSharedCardView';
import { EmojiReactionControl } from './EmojiReactionBar';
import { MentionText } from './MentionTools';
import { RichTextContent } from './RichTextTools';
import { useProfilePreview } from './ProfilePreviewContext';
import { VerifiedBadge } from './VerifiedBadge';
import { ViewportPortal } from './ViewportPortal';
import { setScrollMaskOverride } from './FixedHeaderFadeScrim';
import { SharedContentDetailView } from './SharedContentDetailView';

interface UserPostsSectionProps {
  targetAccount: BenchamaAccount;
  viewerAccount: BenchamaAccount;
  className?: string;
  enableStickyBar?: boolean;
  scrollContainerRef?: RefObject<HTMLElement | null>;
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
  stickyOffsetPx = 77.6,
  portalZClass = 'z-[15]',
  onStickyChange,
}: UserPostsSectionProps) {
  const { openProfile } = useProfilePreview();
  const isOwner = targetAccount.id === viewerAccount.id;
  const visibility = resolveDataVisibility(targetAccount.profile.dataVisibility);
  const targetRoom = formatRoomSyncCode(targetAccount.profile, targetAccount.handle);
  const viewerRoom = formatRoomSyncCode(viewerAccount.profile, viewerAccount.handle);
  const isSameRoom = Boolean(targetRoom && viewerRoom && targetRoom === viewerRoom);
  const canViewTasks = isOwner || (visibility.showCreatedTasks && isSameRoom);
  const canViewPosts = isOwner || visibility.showPosts;

  const [subTab, setSubTab] = useState<ProfileFeedTab>(() =>
    canViewTasks ? 'tasks' : 'discussion'
  );
  const effectiveSubTab: ProfileFeedTab =
    subTab === 'tasks' && !canViewTasks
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
  const sentinelRef = useRef<HTMLDivElement | null>(null);
  const pinnedBarRef = useRef<HTMLDivElement | null>(null);
  const isStuckRef = useRef(false);

  useEffect(() => {
    if (!enableStickyBar) return;
    const scrollEl =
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

    const applyPosition = () => {
      rafId = null;
      const sentinel = sentinelRef.current;
      const bar = pinnedBarRef.current;
      if (!sentinel || !bar) return;
      const rect = sentinel.getBoundingClientRect();
      const threshold = safeTop + stickyOffsetPx;
      const clampedTop = Math.max(threshold, rect.top);
      const stuck = rect.top <= threshold;

      bar.style.transform = `translate3d(${rect.left}px, ${clampedTop}px, 0)`;
      bar.style.width = `${rect.width}px`;
      bar.style.visibility = rect.width > 0 ? 'visible' : 'hidden';

      if (stuck !== isStuckRef.current) {
        isStuckRef.current = stuck;
        if (onStickyChange) {
          onStickyChange(stuck);
        } else if (!scrollContainerRef) {
          if (stuck) {
            setScrollMaskOverride({ start: '7.55rem', end: '8.95rem' });
          } else {
            setScrollMaskOverride({ start: null, end: null });
          }
        }
      }
    };

    const scheduleUpdate = () => {
      if (rafId !== null) return;
      rafId = window.requestAnimationFrame(applyPosition);
    };

    const onResize = () => {
      safeTop = measureSafeTop();
      scheduleUpdate();
    };

    applyPosition();
    const scroller: EventTarget = scrollEl ?? window;
    scroller.addEventListener('scroll', scheduleUpdate, { passive: true });
    window.addEventListener('resize', onResize, { passive: true });
    const ro =
      typeof ResizeObserver !== 'undefined' && sentinelRef.current
        ? new ResizeObserver(scheduleUpdate)
        : null;
    if (ro && sentinelRef.current) {
      ro.observe(sentinelRef.current);
    }

    return () => {
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      scroller.removeEventListener('scroll', scheduleUpdate);
      window.removeEventListener('resize', onResize);
      ro?.disconnect();
      if (isStuckRef.current) {
        isStuckRef.current = false;
        if (onStickyChange) {
          onStickyChange(false);
        } else if (!scrollContainerRef) {
          setScrollMaskOverride({ start: null, end: null });
        }
      }
    };
  }, [enableStickyBar, detailTarget, scrollContainerRef, stickyOffsetPx, onStickyChange]);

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

  if (!canViewTasks && !canViewPosts) {
    return null;
  }

  const segmentedBar =
    canViewTasks && canViewPosts ? (
      <div
        role="tablist"
        aria-label="สลับมุมมองงานและพูดคุยของผู้ใช้"
        className="relative grid grid-cols-2 p-1 rounded-full bg-[#e5ebf1] select-none"
      >
        <span
          aria-hidden="true"
          className={`pointer-events-none absolute top-1 bottom-1 left-1 w-[calc((100%-8px)/2)] rounded-full bg-[var(--app-accent-soft)] shadow-[0_3px_10px_var(--app-accent-shadow)] transition-transform duration-250 ease-[cubic-bezier(0.16,1,0.3,1)] ${
            effectiveSubTab === 'discussion' ? 'translate-x-full' : 'translate-x-0'
          }`}
        />
        <button
          type="button"
          role="tab"
          aria-selected={effectiveSubTab === 'tasks'}
          onClick={() => setSubTab('tasks')}
          className={`relative z-10 h-[38px] rounded-full text-[14.5px] font-semibold transition-colors duration-150 whitespace-nowrap cursor-pointer tabular-nums ${
            effectiveSubTab === 'tasks'
              ? 'text-white'
              : 'text-[#313538] hover:text-[var(--app-accent)]'
          }`}
        >
          งาน ({userTasks.length})
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={effectiveSubTab === 'discussion'}
          onClick={() => setSubTab('discussion')}
          className={`relative z-10 h-[38px] rounded-full text-[14.5px] font-semibold transition-colors duration-150 whitespace-nowrap cursor-pointer tabular-nums ${
            effectiveSubTab === 'discussion'
              ? 'text-white'
              : 'text-[#313538] hover:text-[var(--app-accent)]'
          }`}
        >
          พูดคุย ({userPosts.length})
        </button>
      </div>
    ) : (
      <div className="p-1 rounded-full bg-[#e5ebf1] select-none">
        <div className="h-[38px] rounded-full bg-[var(--app-accent-soft)] text-white text-[14.5px] font-semibold flex items-center justify-center tabular-nums">
          {canViewTasks
            ? `งาน (${userTasks.length})`
            : `พูดคุย (${userPosts.length})`}
        </div>
      </div>
    );

  return (
    <section className={className} aria-label="โพสต์และงานของผู้ใช้">
      {/* Segmented pill toggle matching TaskFeedTab: งาน | พูดคุย */}
      {enableStickyBar ? (
        <>
          <div ref={sentinelRef} className="h-[46px] mb-3" aria-hidden="true" />
          {!detailTarget && (
            <ViewportPortal>
              <div
                ref={pinnedBarRef}
                className={`fixed top-0 left-0 ${portalZClass} will-change-transform pointer-events-auto`}
                style={{ visibility: 'hidden' }}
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
                      {(task.subject.trim() || task.dueDate) && (
                        <div className="mt-1 flex flex-wrap items-center gap-1.5">
                          {task.subject.trim() && (
                            <span className="px-2.5 py-0.5 rounded-full bg-[#dceeff] text-[#1e3a5f] text-[12.5px] font-medium">
                              {task.subject}
                            </span>
                          )}
                          {task.dueDate && (
                            <span className="px-2.5 py-0.5 rounded-full bg-[#dceeff] text-[#1e3a5f] text-[12.5px] font-medium tabular-nums">
                              {formatThaiDateFromKey(task.dueDate)}
                            </span>
                          )}
                        </div>
                      )}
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

                  {task.editedAt && (
                    <p className="mt-2 text-[12px] text-[#8492a2]">แก้ไขแล้ว</p>
                  )}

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

                      <button
                        type="button"
                        onClick={() => setDetailTarget({ kind: 'task', id: task.id })}
                        aria-label={
                          (task.comments?.length ?? 0) > 0
                            ? `ความคิดเห็น ${task.comments?.length}`
                            : 'ความคิดเห็น'
                        }
                        className="h-[34px] min-w-[34px] px-2.5 rounded-full bg-[#f4f7fb] hover:bg-[#e8eff7] inline-flex items-center justify-center gap-1 text-[12.5px] font-medium text-[#4b5b6c] active:scale-95 transition-all cursor-pointer tabular-nums whitespace-nowrap shrink-0"
                      >
                        <MessageCircle className="w-3.5 h-3.5 shrink-0" strokeWidth={2.1} />
                        {(task.comments?.length ?? 0) > 0 && (
                          <span>{task.comments?.length}</span>
                        )}
                      </button>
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
                    <p className="text-[14.5px] font-bold text-[#2b3036] flex items-center gap-1 min-w-0 leading-tight">
                      <span className="truncate">{authorName}</span>
                      <VerifiedBadge
                        handle={targetAccount.handle}
                        className="w-[15px] h-[15px]"
                      />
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
                      {attachedTask.subject.trim() && (
                        <p className="text-[11.5px] font-medium text-[var(--app-accent)]">
                          {attachedTask.subject}
                        </p>
                      )}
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

                {/* Post Reactions & Comment link */}
                <div className="mt-3 pt-2.5 border-t border-slate-100 flex items-center justify-between gap-2">
                  <EmojiReactionControl
                    currentAccountId={viewerAccount.id}
                    reactions={post.reactions}
                    accountsMap={accountsMap}
                    onReact={(emoji) => handlePostReact(post.id, emoji)}
                    size="sm"
                  />
                  <button
                    type="button"
                    onClick={() => setDetailTarget({ kind: 'post', id: post.id })}
                    aria-label={
                      post.comments.length > 0
                        ? `ความคิดเห็น ${post.comments.length}`
                        : 'ความคิดเห็น'
                    }
                    className="h-[34px] min-w-[34px] px-2.5 rounded-full bg-[#f4f7fb] hover:bg-[#e8eff7] inline-flex items-center justify-center gap-1 text-[12.5px] font-medium text-[#4b5b6c] active:scale-95 transition-all cursor-pointer tabular-nums whitespace-nowrap shrink-0"
                  >
                    <MessageCircle className="w-4 h-4 shrink-0" strokeWidth={2.1} />
                    {post.comments.length > 0 && <span>{post.comments.length}</span>}
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {detailTarget && (
        <ViewportPortal lockScroll>
          <div className="fixed inset-0 z-[92] overflow-y-auto benchama-backdrop">
            <SharedContentDetailView
              kind={detailTarget.kind}
              contentId={detailTarget.id}
              viewerAccount={viewerAccount}
              onClose={() => setDetailTarget(null)}
              onOpenRelated={(nextKind, nextId) =>
                setDetailTarget({ kind: nextKind, id: nextId })
              }
            />
          </div>
        </ViewportPortal>
      )}
    </section>
  );
}
