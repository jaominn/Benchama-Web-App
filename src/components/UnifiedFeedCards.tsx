import { useState, type ReactNode } from 'react';
import {
  Bookmark,
  Check,
  ClipboardList,
  Download,
  ExternalLink,
  FileText,
  Globe,
  Heart,
  MessageCircle,
  MoreHorizontal,
  Pencil,
  Share2,
  Trash2,
  User,
  Users,
} from './AppIcons';
import { formatClassLabel, type BenchamaAccount } from '../lib/benchamaAuth';
import {
  formatThaiDateFromKey,
  formatThaiDateTimeShort,
  type TaskItem,
} from '../lib/benchamaData';
import { formatFileSize, type DiscussionPost } from '../lib/benchamaDiscussion';
import {
  buildKnowledgeDmCard,
  buildPostDmCard,
  buildProfileDmCard,
  buildStarsDmCard,
  buildTaskDmCard,
  type DmSharedCard,
} from '../lib/benchamaDm';
import {
  MAX_KNOWLEDGE_IMAGES,
  type KnowledgeItem,
  type OrgSector,
} from '../lib/benchamaKnowledge';
import { DmSharedCardBubble } from './DmSharedCardView';
import { HeartLikeControl } from './EmojiReactionBar';
import { TruncatableRichText } from './RichTextTools';
import { VerifiedBadge } from './VerifiedBadge';

export const KNOWLEDGE_SECTOR_LABELS: Record<OrgSector, string> = {
  public: 'หน่วยงานรัฐ',
  private: 'เอกชน',
  other: 'อื่นๆ',
};

function isInteractiveClickTarget(target: EventTarget | null): boolean {
  const el = target as HTMLElement | null;
  if (
    el?.closest(
      'button, a, input, textarea, select, label, [role="button"], [role="menu"], form'
    )
  ) {
    return true;
  }
  const sel = typeof window !== 'undefined' ? window.getSelection() : null;
  if (sel && sel.type === 'Range' && sel.toString().length > 0) {
    return true;
  }
  return false;
}

function getSafeExternalUrl(raw?: string): string | null {
  if (!raw) return null;
  try {
    const parsed = new URL(raw.trim());
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

interface UnifiedCardHeaderProps {
  author?: BenchamaAccount | null;
  fallbackName?: string;
  fallbackHandle?: string;
  timestampIso?: string;
  isEdited?: boolean;
  onOpenProfile?: () => void;
  canEdit?: boolean;
  canDelete?: boolean;
  onEdit?: () => void;
  onDelete?: () => void;
  menuAriaLabel?: string;
  rightSlot?: ReactNode;
}

function UnifiedCardHeader({
  author,
  fallbackName = 'ผู้ใช้',
  fallbackHandle = 'user',
  timestampIso,
  isEdited = false,
  onOpenProfile,
  canEdit = false,
  canDelete = false,
  onEdit,
  onDelete,
  menuAriaLabel = 'จัดการรายการ',
  rightSlot,
}: UnifiedCardHeaderProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const displayName = author?.profile.displayName || author?.handle || fallbackName;
  const handle = author?.handle || fallbackHandle;
  const classLabel = author ? formatClassLabel(author.profile, author.handle) : '';
  const hasMenu = (canEdit && Boolean(onEdit)) || (canDelete && Boolean(onDelete));

  const authorInner = (
    <>
      <div className="w-10 h-10 rounded-full bg-[#eef5ff] border-2 border-[#c8dfff] flex items-center justify-center overflow-hidden shrink-0">
        {author?.profile.avatarDataUrl ? (
          <img
            src={author.profile.avatarDataUrl}
            alt={displayName}
            className="w-full h-full object-cover"
          />
        ) : (
          <User className="w-5 h-5 text-[#5a9fff]" />
        )}
      </div>
      <div className="min-w-0 flex-1 text-left">
        <p className="text-[15px] font-bold text-[#2b3036] hover:text-[var(--app-accent)] flex items-center gap-1 min-w-0 leading-tight">
          <span className="truncate">{displayName}</span>
          <VerifiedBadge
            account={author ?? undefined}
            handle={handle}
            className="w-[15px] h-[15px] shrink-0"
          />
          {classLabel && (
            <span className="text-[12.5px] font-normal text-[#607286] shrink-0">
              · {classLabel}
            </span>
          )}
        </p>
        <p className="text-[12px] text-[#6e7e91] tabular-nums truncate mt-0.5">
          @{handle}
          {timestampIso ? ` · ${formatThaiDateTimeShort(timestampIso)}` : ''}
          {isEdited && <span className="text-[#8492a2]"> (แก้ไขแล้ว)</span>}
        </p>
      </div>
    </>
  );

  return (
    <div className="flex items-start justify-between gap-2.5">
      {onOpenProfile ? (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onOpenProfile();
          }}
          className="flex items-center gap-3 min-w-0 flex-1 text-left cursor-pointer hover:opacity-85 transition-opacity"
        >
          {authorInner}
        </button>
      ) : (
        <div className="flex items-center gap-3 min-w-0 flex-1">{authorInner}</div>
      )}

      {(rightSlot || hasMenu) && (
        <div className="flex items-center gap-1 shrink-0">
          {rightSlot}
          {hasMenu && (
            <div className="relative shrink-0">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setMenuOpen((prev) => !prev);
                }}
                aria-label={menuAriaLabel}
                aria-expanded={menuOpen}
                className="w-8 h-8 -mr-1 -mt-1 rounded-full flex items-center justify-center text-[#8492a2] hover:text-[#2b3036] hover:bg-slate-100 transition-colors cursor-pointer"
              >
                <MoreHorizontal className="w-[18px] h-[18px]" />
              </button>

              {menuOpen && (
                <>
                  <div
                    className="fixed inset-0 z-30"
                    onClick={(e) => {
                      e.stopPropagation();
                      setMenuOpen(false);
                    }}
                  />
                  <div
                    role="menu"
                    className="animate-benchama-modal origin-top-right absolute right-0 top-8 z-40 min-w-[144px] rounded-[22px] bg-white border border-slate-100 shadow-[0_14px_34px_rgba(15,23,42,0.14)] p-1.5 space-y-0.5"
                  >
                    {canEdit && onEdit && (
                      <button
                        type="button"
                        role="menuitem"
                        onClick={(e) => {
                          e.stopPropagation();
                          setMenuOpen(false);
                          onEdit();
                        }}
                        className="w-full h-9 px-3 rounded-[16px] flex items-center gap-2 text-[13.5px] font-medium text-[#2b3036] hover:bg-[#f2f7ff] transition-colors cursor-pointer"
                      >
                        <Pencil className="w-4 h-4 text-[#5f7690]" />
                        <span>แก้ไข</span>
                      </button>
                    )}
                    {canDelete && onDelete && (
                      <button
                        type="button"
                        role="menuitem"
                        onClick={(e) => {
                          e.stopPropagation();
                          setMenuOpen(false);
                          onDelete();
                        }}
                        className="w-full h-9 px-3 rounded-[16px] flex items-center gap-2 text-[13.5px] font-medium text-[#b42318] hover:bg-[#fff1f2] transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                        <span>ลบทิ้ง</span>
                      </button>
                    )}
                  </div>
                </>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 1. UNIFIED POST CARD                                                       */
/* -------------------------------------------------------------------------- */

export interface UnifiedPostCardProps {
  post: DiscussionPost;
  author?: BenchamaAccount | null;
  viewerAccount: BenchamaAccount;
  accountsMap: Map<string, BenchamaAccount>;
  attachedTask?: TaskItem | null;
  canEdit?: boolean;
  canDelete?: boolean;
  onOpenDetail: () => void;
  onOpenProfile: (target: BenchamaAccount | string) => void;
  onOpenTaskDetail?: (taskId: string) => void;
  onToggleLike: () => void;
  onVotePoll?: (optionId: string) => void;
  onShare?: (card: DmSharedCard) => void;
  onOpenImage?: (imageUrl: string) => void;
  onEdit?: () => void;
  onDelete?: () => void;
  className?: string;
}

export function UnifiedPostCard({
  post,
  author,
  viewerAccount,
  accountsMap,
  attachedTask,
  canEdit = false,
  canDelete = false,
  onOpenDetail,
  onOpenProfile,
  onOpenTaskDetail,
  onToggleLike,
  onVotePoll,
  onShare,
  onOpenImage,
  onEdit,
  onDelete,
  className = '',
}: UnifiedPostCardProps) {
  const authorName = author?.profile.displayName || author?.handle || 'ผู้ใช้';
  const shareCount = post.shareCount ?? 0;

  return (
    <article
      onClick={(e) => {
        if (isInteractiveClickTarget(e.target)) return;
        onOpenDetail();
      }}
      className={`benchama-card px-5 py-5 cursor-pointer ${className}`}
    >
      <UnifiedCardHeader
        author={author}
        fallbackName={authorName}
        fallbackHandle={author?.handle || 'user'}
        timestampIso={post.createdAt}
        isEdited={Boolean(post.editedAt)}
        onOpenProfile={() => onOpenProfile(author ?? post.createdByAccountId)}
        canEdit={canEdit}
        canDelete={canDelete}
        onEdit={onEdit}
        onDelete={onDelete}
        menuAriaLabel="จัดการโพสต์"
      />

      {/* Body text */}
      {post.text && (
        <TruncatableRichText
          text={post.text}
          accountsMap={accountsMap}
          className="mt-3 text-[14.5px] leading-relaxed text-[#2e353d]"
          onSeeMore={onOpenDetail}
        />
      )}

      {/* Attached image */}
      {post.imageDataUrl && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            if (onOpenImage) {
              onOpenImage(post.imageDataUrl!);
            } else {
              onOpenDetail();
            }
          }}
          className="mt-3 block w-full overflow-hidden rounded-2xl bg-[#f4f7fb] cursor-pointer"
        >
          <img
            src={post.imageDataUrl}
            alt="รูปภาพประกอบโพสต์"
            loading="lazy"
            className="w-full max-h-[320px] object-cover hover:scale-[1.01] transition-transform"
          />
        </button>
      )}

      {/* Attached file */}
      {post.fileAttachment && post.fileAttachment.dataUrl.startsWith('data:') && (
        <a
          href={post.fileAttachment.dataUrl}
          download={post.fileAttachment.name}
          rel="noopener noreferrer"
          onClick={(e) => e.stopPropagation()}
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

      {/* Attached task */}
      {post.attachedTaskId && (
        <div className="mt-3">
          {attachedTask ? (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                if (onOpenTaskDetail) {
                  onOpenTaskDetail(attachedTask.id);
                } else {
                  onOpenDetail();
                }
              }}
              className="block w-full text-left rounded-2xl bg-[#f5f9ff] hover:bg-[#ebf3ff] border border-[#dce9fb] px-4 py-3 transition-colors cursor-pointer"
            >
              <div className="flex items-start gap-2.5">
                <span className="w-8 h-8 rounded-full bg-white text-[var(--app-accent)] flex items-center justify-center shrink-0 mt-0.5 shadow-sm">
                  <ClipboardList className="w-4 h-4" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-[11.5px] font-semibold text-[var(--app-accent)]">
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

      {/* Poll display */}
      {post.poll && post.poll.options && post.poll.options.length > 0 && (
        <div className="mt-3.5 rounded-2xl bg-[#f8fafc] border border-slate-200/80 p-4 space-y-3">
          {post.poll.question && (
            <p className="text-[14.5px] font-bold text-[#1e293b]">
              {post.poll.question}
            </p>
          )}
          <div className="space-y-2">
            {post.poll.options.map((opt) => {
              const totalVotes = post.poll!.options.reduce(
                (acc, o) => acc + (o.votes?.length || 0),
                0
              );
              const optVotes = opt.votes?.length || 0;
              const percentage =
                totalVotes > 0 ? Math.round((optVotes / totalVotes) * 100) : 0;
              const hasVotedThis = opt.votes?.includes(viewerAccount.id);
              const highlightColor = opt.color || '#3b82f6';
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onVotePoll?.(opt.id);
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

      {/* Attached BenchamaID / Star Card */}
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
            onOpenProfile={(target) => onOpenProfile(target)}
          />
        </div>
      )}

      {/* Unified Footer Action Bar */}
      <div className="mt-3.5 pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 flex-wrap">
          <HeartLikeControl
            currentAccountId={viewerAccount.id}
            reactions={post.reactions}
            accountsMap={accountsMap}
            ownerAccountId={post.createdByAccountId}
            onToggleLike={onToggleLike}
          />

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onOpenDetail();
            }}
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

          {onShare && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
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
                onShare(card);
              }}
              aria-label={shareCount > 0 ? `แชร์โพสต์ (${shareCount})` : 'แชร์โพสต์'}
              className="h-[40px] min-w-[40px] px-3 rounded-full bg-[#f4f7fb] hover:bg-[#e8eff7] inline-flex items-center justify-center gap-1.5 text-[13.5px] font-medium text-[#4b5b6c] active:scale-95 transition-all cursor-pointer tabular-nums whitespace-nowrap shrink-0"
            >
              <Share2 className="w-[18px] h-[18px] shrink-0" strokeWidth={2.1} />
              {shareCount > 0 && <span>{shareCount}</span>}
            </button>
          )}
        </div>
      </div>
    </article>
  );
}

/* -------------------------------------------------------------------------- */
/* 2. UNIFIED TASK CARD                                                       */
/* -------------------------------------------------------------------------- */

export interface UnifiedTaskCardProps {
  task: TaskItem;
  creator?: BenchamaAccount | null;
  viewerAccount: BenchamaAccount;
  accountsMap: Map<string, BenchamaAccount>;
  canEdit?: boolean;
  canDelete?: boolean;
  onOpenDetail: () => void;
  onOpenProfile: (target: BenchamaAccount | string) => void;
  onToggleLike: () => void;
  onToggleDone: () => void;
  onShare?: (card: DmSharedCard) => void;
  onInspectCompletions?: () => void;
  onOpenImage?: (imageUrl: string) => void;
  onEdit?: () => void;
  onDelete?: () => void;
  className?: string;
}

export function UnifiedTaskCard({
  task,
  creator,
  viewerAccount,
  accountsMap,
  canEdit = false,
  canDelete = false,
  onOpenDetail,
  onOpenProfile,
  onToggleLike,
  onToggleDone,
  onShare,
  onInspectCompletions,
  onOpenImage,
  onEdit,
  onDelete,
  className = '',
}: UnifiedTaskCardProps) {
  const creatorName = creator?.profile.displayName || creator?.handle || 'ผู้ใช้';
  const isDoneByMe = task.completions.some((c) => c.accountId === viewerAccount.id);
  const previewCompletions = task.completions.slice(0, 3);
  const commentCount = task.comments?.length ?? 0;
  const shareCount = task.shareCount ?? 0;

  return (
    <article
      onClick={(e) => {
        if (isInteractiveClickTarget(e.target)) return;
        onOpenDetail();
      }}
      className={`benchama-card px-5 py-5 cursor-pointer ${className}`}
    >
      <UnifiedCardHeader
        author={creator}
        fallbackName={creatorName}
        fallbackHandle={creator?.handle || 'user'}
        timestampIso={task.createdAt}
        isEdited={Boolean(task.editedAt)}
        onOpenProfile={() => onOpenProfile(creator ?? task.createdByAccountId)}
        canEdit={canEdit}
        canDelete={canDelete}
        onEdit={onEdit}
        onDelete={onDelete}
        menuAriaLabel={`จัดการงาน ${task.title}`}
      />

      {/* Unified Tag Strip */}
      {(task.subject.trim() || task.dueDate || task.isPublic) && (
        <div className="mt-3 flex flex-wrap items-center gap-1.5">
          {task.subject.trim() && (
            <span className="px-2.5 py-0.5 rounded-full bg-[#dceeff] text-[#1e3a5f] text-[12px] font-semibold">
              {task.subject}
            </span>
          )}
          {task.dueDate && (
            <span className="px-2.5 py-0.5 rounded-full bg-[#f1f5f9] text-[#475569] text-[12px] font-semibold tabular-nums">
              ส่ง {formatThaiDateFromKey(task.dueDate)}
            </span>
          )}
          {task.isPublic && (
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#ecfdf5] text-[#047857] text-[12px] font-semibold">
              <Globe className="w-3 h-3" />
              <span>สาธารณะ</span>
            </span>
          )}
        </div>
      )}

      {/* Title & Description */}
      <h3 className="mt-2.5 text-[17px] leading-snug font-bold text-[#1e293b] break-words">
        {task.title}
      </h3>

      {task.description && (
        <TruncatableRichText
          text={task.description}
          accountsMap={accountsMap}
          className="mt-1.5 text-[14.5px] leading-relaxed text-[#4b5b6c]"
          onSeeMore={onOpenDetail}
        />
      )}

      {/* Attached image */}
      {task.imageDataUrl && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            if (onOpenImage) {
              onOpenImage(task.imageDataUrl!);
            } else {
              onOpenDetail();
            }
          }}
          className="mt-3 block w-full overflow-hidden rounded-2xl bg-[#f4f7fb] cursor-pointer"
        >
          <img
            src={task.imageDataUrl}
            alt={`รูปภาพประกอบงาน ${task.title}`}
            loading="lazy"
            className="w-full max-h-[260px] object-cover hover:scale-[1.01] transition-transform"
          />
        </button>
      )}

      {/* Unified Footer Action Bar */}
      <div className="mt-3.5 pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0 flex-wrap">
          <HeartLikeControl
            currentAccountId={viewerAccount.id}
            reactions={task.reactions}
            accountsMap={accountsMap}
            ownerAccountId={task.createdByAccountId}
            onToggleLike={onToggleLike}
          />

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onToggleDone();
            }}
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
            onClick={(e) => {
              e.stopPropagation();
              onOpenDetail();
            }}
            aria-label={commentCount > 0 ? `ความคิดเห็น ${commentCount}` : 'ความคิดเห็น'}
            className="h-[40px] min-w-[40px] px-3 rounded-full bg-[#f4f7fb] hover:bg-[#e8eff7] inline-flex items-center justify-center gap-1.5 text-[13.5px] font-medium text-[#4b5b6c] active:scale-95 transition-all cursor-pointer tabular-nums whitespace-nowrap shrink-0"
          >
            <MessageCircle className="w-[18px] h-[18px] shrink-0" strokeWidth={2.1} />
            {commentCount > 0 && <span>{commentCount}</span>}
          </button>

          {onShare && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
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
                onShare(card);
              }}
              aria-label={shareCount > 0 ? `แชร์งาน (${shareCount})` : 'แชร์งาน'}
              className="h-[40px] min-w-[40px] px-3 rounded-full bg-[#f4f7fb] hover:bg-[#e8eff7] inline-flex items-center justify-center gap-1.5 text-[13.5px] font-medium text-[#4b5b6c] active:scale-95 transition-all cursor-pointer tabular-nums whitespace-nowrap shrink-0"
            >
              <Share2 className="w-[18px] h-[18px] shrink-0" strokeWidth={2.1} />
              {shareCount > 0 && <span>{shareCount}</span>}
            </button>
          )}
        </div>

        {onInspectCompletions ? (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onInspectCompletions();
            }}
            className="h-[40px] px-2.5 rounded-full hover:bg-slate-100 inline-flex items-center gap-1.5 text-[13px] font-medium text-[#4e6073] transition-colors whitespace-nowrap shrink-0 cursor-pointer tabular-nums"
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
        ) : (
          <span className="text-[13px] font-medium text-[#5c6d80] tabular-nums whitespace-nowrap shrink-0">
            ทำแล้ว {task.completions.length} คน
          </span>
        )}
      </div>
    </article>
  );
}

/* -------------------------------------------------------------------------- */
/* 3. UNIFIED KNOWLEDGE CARD (คลังค่าย / คลังข้อสอบ / จากชุมชน)               */
/* -------------------------------------------------------------------------- */

export interface UnifiedKnowledgeCardProps {
  item: KnowledgeItem;
  author?: BenchamaAccount | null;
  liked: boolean;
  saved: boolean;
  canDelete?: boolean;
  onOpenDetail?: () => void;
  onOpenProfile?: (target: BenchamaAccount | string) => void;
  onToggleLike: () => void;
  onToggleSave: () => void;
  onDelete?: () => void;
  onShare?: (card: DmSharedCard) => void;
  onOpenImages?: (images: string[], index: number) => void;
  className?: string;
}

export function UnifiedKnowledgeCard({
  item,
  author,
  liked,
  saved,
  canDelete = false,
  onOpenDetail,
  onOpenProfile,
  onToggleLike,
  onToggleSave,
  onDelete,
  onShare,
  onOpenImages,
  className = '',
}: UnifiedKnowledgeCardProps) {
  const safeLink = getSafeExternalUrl(item.link);
  const categoryLabel =
    item.category === 'camp'
      ? 'คลังค่าย'
      : item.category === 'exam'
        ? 'คลังข้อสอบ'
        : item.subType === 'exam'
          ? 'คลังข้อสอบ · ชุมชน'
          : 'คลังค่าย · ชุมชน';

  const categoryChipStyle =
    item.category === 'exam' || item.subType === 'exam'
      ? 'bg-[#f3e8ff] text-[#6d28d9]'
      : item.category === 'community'
        ? 'bg-[#ecfdf5] text-[#047857]'
        : 'bg-[#dceeff] text-[#1e3a5f]';

  const rawAuthorHandle = typeof item.authorHandle === 'string' ? item.authorHandle : '';
  const fallbackAuthorName =
    rawAuthorHandle.toLowerCase() === 'camp'
      ? 'คลังค่าย & ข้อสอบ'
      : rawAuthorHandle || 'BenchamaID';

  const images = Array.isArray(item.images)
    ? item.images.slice(0, MAX_KNOWLEDGE_IMAGES)
    : [];
  const tags = Array.isArray(item.tags) ? item.tags : [];
  const likedBy = Array.isArray(item.likedBy) ? item.likedBy : [];

  return (
    <article
      onClick={(e) => {
        if (!onOpenDetail || isInteractiveClickTarget(e.target)) return;
        onOpenDetail();
      }}
      className={`benchama-card px-5 py-5 ${onOpenDetail ? 'cursor-pointer' : ''} ${className}`}
    >
      <UnifiedCardHeader
        author={author}
        fallbackName={fallbackAuthorName}
        fallbackHandle={item.authorHandle}
        timestampIso={item.createdAt}
        onOpenProfile={
          onOpenProfile && (author || item.authorHandle)
            ? () => onOpenProfile(author ?? item.authorHandle)
            : undefined
        }
        canDelete={canDelete}
        onDelete={onDelete}
        menuAriaLabel={`จัดการ ${item.title}`}
      />

      {/* Unified Tag Strip — exact same placement & geometry as Task cards */}
      <div className="mt-3 flex flex-wrap items-center gap-1.5">
        <span className={`px-2.5 py-0.5 rounded-full text-[12px] font-semibold ${categoryChipStyle}`}>
          {categoryLabel}
        </span>
        {item.sector && KNOWLEDGE_SECTOR_LABELS[item.sector] && (
          <span className="px-2.5 py-0.5 rounded-full bg-[#f1f5f9] text-[#475569] text-[12px] font-semibold">
            {KNOWLEDGE_SECTOR_LABELS[item.sector]}
          </span>
        )}
        {item.studyTrack && (
          <span className="px-2.5 py-0.5 rounded-full bg-[#f1f5f9] text-[#475569] text-[12px] font-semibold">
            {item.studyTrack}
          </span>
        )}
      </div>

      {/* Title & Description */}
      <h3 className="mt-2.5 text-[17px] leading-snug font-bold text-[#1e293b] break-words">
        {item.title}
      </h3>

      {item.description && (
        <p className="mt-1.5 text-[14.5px] text-[#4b5b6c] leading-relaxed whitespace-pre-line">
          {item.description}
        </p>
      )}

      {/* Images Grid */}
      {images.length > 0 && (
        <div
          className={`mt-3 grid gap-1.5 ${
            images.length === 1
              ? 'grid-cols-1'
              : images.length === 2
                ? 'grid-cols-2'
                : 'grid-cols-3'
          }`}
        >
          {images.map((imgUrl, idx) => (
            <button
              key={idx}
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                if (onOpenImages) {
                  onOpenImages(images, idx);
                } else {
                  onOpenDetail?.();
                }
              }}
              aria-label={`ดูรูปภาพที่ ${idx + 1}`}
              className={`relative overflow-hidden rounded-2xl bg-[#f4f7fb] cursor-pointer active:scale-[0.98] transition-transform ${
                images.length === 1
                  ? 'aspect-[16/10] max-h-[300px] w-full'
                  : images.length === 2
                    ? 'aspect-[4/3]'
                    : idx === 0 && images.length === 4
                      ? 'col-span-3 aspect-[16/9]'
                      : idx === 0 && images.length === 5
                        ? 'col-span-2 row-span-2 aspect-[4/3]'
                        : 'aspect-square'
              }`}
            >
              <img
                src={imgUrl}
                alt={`${item.title} (${idx + 1})`}
                loading="lazy"
                className="w-full h-full object-cover"
              />
            </button>
          ))}
        </div>
      )}

      {/* Schedule Metadata */}
      {(item.applyPeriod || item.announceDate) && (
        <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-[12.5px] text-[#5f7690] tabular-nums">
          {item.applyPeriod && <span>รับสมัคร: {item.applyPeriod}</span>}
          {item.announceDate && <span>ประกาศผล: {item.announceDate}</span>}
        </div>
      )}

      {/* Hashtags */}
      {tags.length > 0 && (
        <div className="mt-2.5 flex flex-wrap gap-1.5">
          {tags.map((tg) => (
            <span
              key={tg}
              className="px-2.5 py-0.5 rounded-full bg-[#f4f7fb] text-[#4b5b6c] text-[12px] font-medium"
            >
              #{tg}
            </span>
          ))}
        </div>
      )}

      {/* Unified Footer Action Bar — exact 40px pills matching Posts & Tasks */}
      <div className="mt-3.5 pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onToggleLike();
            }}
            aria-pressed={liked}
            aria-label={liked ? 'ยกเลิกถูกใจ' : 'กดถูกใจ'}
            className={`h-[40px] min-w-[40px] px-3.5 rounded-full inline-flex items-center justify-center gap-1.5 text-[13.5px] font-semibold active:scale-95 transition-all cursor-pointer tabular-nums whitespace-nowrap shrink-0 ${
              liked
                ? 'bg-[#fff1f2] text-[#e11d48]'
                : 'bg-[#f4f7fb] hover:bg-[#e8eff7] text-[#4b5b6c]'
            }`}
          >
            <Heart
              weight={liked ? 'fill' : 'bold'}
              className={`w-[18px] h-[18px] shrink-0 transition-transform duration-150 ${
                liked ? 'text-[#ef4444] scale-110' : 'text-[#4b5b6c]'
              }`}
            />
            {likedBy.length > 0 && <span>{likedBy.length}</span>}
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onToggleSave();
            }}
            aria-pressed={saved}
            className={`h-[40px] px-3.5 rounded-full inline-flex items-center justify-center gap-1.5 text-[13.5px] font-semibold active:scale-95 transition-all cursor-pointer whitespace-nowrap shrink-0 ${
              saved
                ? 'bg-[#eef5ff] text-[var(--app-accent)]'
                : 'bg-[#f4f7fb] hover:bg-[#e8eff7] text-[#4b5b6c]'
            }`}
          >
            <Bookmark
              weight={saved ? 'fill' : 'bold'}
              className="w-[17px] h-[17px] shrink-0"
            />
            <span>{saved ? 'บันทึกแล้ว' : 'บันทึก'}</span>
          </button>

          {onShare && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onShare(
                  buildKnowledgeDmCard({
                    knowledgeId: item.id,
                    authorAccountId: item.authorAccountId || author?.id || 'system_camp',
                    authorName: author?.profile.displayName || fallbackAuthorName,
                    authorHandle: author?.handle || rawAuthorHandle || 'camp',
                    category: item.category,
                    subType: item.subType,
                    title: item.title,
                    description: item.description || '',
                    studyTrack: item.studyTrack,
                    applyPeriod: item.applyPeriod,
                    createdAt: item.createdAt,
                  })
                );
              }}
              aria-label="แชร์รายการนี้"
              className="h-[40px] min-w-[40px] px-3 rounded-full bg-[#f4f7fb] hover:bg-[#e8eff7] inline-flex items-center justify-center gap-1.5 text-[13.5px] font-medium text-[#4b5b6c] active:scale-95 transition-all cursor-pointer whitespace-nowrap shrink-0"
            >
              <Share2 className="w-[18px] h-[18px] shrink-0" strokeWidth={2.1} />
            </button>
          )}
        </div>

        {safeLink && (
          <a
            href={safeLink}
            target="_blank"
            rel="noopener noreferrer"
            onClick={(e) => e.stopPropagation()}
            className="h-[40px] px-4 rounded-full bg-[var(--app-accent)] hover:bg-[var(--app-accent-hover)] text-white text-[13px] font-semibold inline-flex items-center gap-1.5 active:scale-95 transition-all whitespace-nowrap shrink-0"
          >
            <span>เปิดลิงก์</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
        )}
      </div>
    </article>
  );
}
