import {
  AtSign,
  CalendarCheck2,
  ClipboardList,
  Clock,
  FileText,
  Image as ImageIcon,
  MapPin,
  MessageSquareText,
  Star,
  Trash2,
  User,
  UserCheck,
  UserX,
  AlertCircle,
  Sun,
  MessageSquare,
  ChevronRight,
  BookOpen,
  ExternalLink,
  Newspaper,
  Play,
  Sparkles,
} from './AppIcons';
import {
  getSpecialSyncCode,
  isOfficialSystemAccount,
  isStarsHiddenAccount,
  type BenchamaAccount,
} from '../lib/benchamaAuth';
import {
  ATTENDANCE_META,
  formatThaiDateFromKey,
  formatThaiTime,
  type AttendanceStatus,
} from '../lib/benchamaData';
import type { DmSharedCard } from '../lib/benchamaDm';
import { formatStarCount, useProfileStarCount } from '../lib/benchamaStars';
import {
  CARD_FOILS,
  resolveCardFoil,
  resolveCardStyle,
  resolveCardTexture,
  type CardFoilId,
} from '../lib/benchamaTheme';
import { BenchamaEmblem } from './BenchamaHeader';
import { VerifiedBadge } from './VerifiedBadge';

const ATTENDANCE_CARD_STYLES: Record<
  AttendanceStatus | 'unmarked',
  {
    bg: string;
    border: string;
    iconBg: string;
    iconColor: string;
    labelColor: string;
    label: string;
    sublabel: string;
  }
> = {
  present: {
    bg: 'bg-gradient-to-br from-[#ecfdf5] via-white to-[#d1fae5]/65',
    border: 'border-[#a7f3d0]',
    iconBg: 'bg-[#10b981]',
    iconColor: 'text-white',
    labelColor: 'text-[#065f46]',
    label: 'มาเรียน',
    sublabel: 'เช็กชื่อวันนี้แล้ว',
  },
  absent: {
    bg: 'bg-gradient-to-br from-[#fff1f2] via-white to-[#ffe4e6]/70',
    border: 'border-[#fecdd3]',
    iconBg: 'bg-[#f43f5e]',
    iconColor: 'text-white',
    labelColor: 'text-[#9f1239]',
    label: 'ขาด/ลา',
    sublabel: 'ไม่ได้มาเรียนวันนี้',
  },
  late: {
    bg: 'bg-gradient-to-br from-[#fffbeb] via-white to-[#fef3c7]/75',
    border: 'border-[#fde68a]',
    iconBg: 'bg-[#f59e0b]',
    iconColor: 'text-white',
    labelColor: 'text-[#92400e]',
    label: 'มาสาย/บ่าย',
    sublabel: 'เช็กชื่อวันนี้แล้ว',
  },
  holiday: {
    bg: 'bg-gradient-to-br from-[#f0f9ff] via-white to-[#e0f2fe]/80',
    border: 'border-[#bae6fd]',
    iconBg: 'bg-[#0ea5e9]',
    iconColor: 'text-white',
    labelColor: 'text-[#075985]',
    label: 'รร. หยุด',
    sublabel: 'วันหยุดเรียน',
  },
  other: {
    bg: 'bg-gradient-to-br from-[#f5f3ff] via-white to-[#ede9fe]/75',
    border: 'border-[#ddd6fe]',
    iconBg: 'bg-[#8b5cf6]',
    iconColor: 'text-white',
    labelColor: 'text-[#5b21b6]',
    label: 'อื่นๆ',
    sublabel: 'เช็กชื่อวันนี้แล้ว',
  },
  unmarked: {
    bg: 'bg-gradient-to-br from-[#f8fafc] via-white to-[#f1f5f9]',
    border: 'border-slate-200',
    iconBg: 'bg-slate-400',
    iconColor: 'text-white',
    labelColor: 'text-[#475569]',
    label: 'ยังไม่เช็กชื่อ',
    sublabel: 'ยังไม่ได้บันทึกวันนี้',
  },
};

function AttendanceIcon({
  status,
  className = 'w-4 h-4',
}: {
  status: AttendanceStatus | 'unmarked';
  className?: string;
}) {
  if (status === 'present') return <UserCheck className={className} strokeWidth={2.3} />;
  if (status === 'absent') return <UserX className={className} strokeWidth={2.3} />;
  if (status === 'late') return <Clock className={className} strokeWidth={2.3} />;
  if (status === 'holiday') return <Sun className={className} strokeWidth={2.3} />;
  if (status === 'other') return <AlertCircle className={className} strokeWidth={2.3} />;
  return <CalendarCheck2 className={className} strokeWidth={2.2} />;
}

function getFoilAccentSwatch(foilId: CardFoilId): string {
  return (
    CARD_FOILS.find((f) => f.id === foilId)?.swatchCss ??
    CARD_FOILS[0].swatchCss
  );
}

interface DmSharedCardBubbleProps {
  card: DmSharedCard;
  accountsById: Map<string, BenchamaAccount>;
  isMine: boolean;
  onOpenProfile?: (targetAccount: BenchamaAccount) => void;
  onOpenPost?: (postId: string) => void;
  onOpenTask?: (taskId: string) => void;
  onOpenKnowledge?: (knowledgeId: string) => void;
  existingPostIds?: Set<string>;
  existingTaskIds?: Set<string>;
  existingKnowledgeIds?: Set<string>;
}

export function DmSharedCardBubble({
  card,
  accountsById,
  onOpenProfile,
  onOpenPost,
  onOpenTask,
  onOpenKnowledge,
  existingPostIds,
  existingTaskIds,
  existingKnowledgeIds,
}: DmSharedCardBubbleProps) {
  const liveAccount = accountsById.get(card.targetAccountId) ?? null;
  const liveStarCount = useProfileStarCount(card.targetAccountId);

  if (card.kind === 'profile') {
    const foilId = resolveCardFoil(liveAccount?.profile.cardFoil ?? card.cardFoil);
    const textureId = resolveCardTexture(
      liveAccount?.profile.cardTexture ?? card.cardTexture
    );
    const cardStyle = resolveCardStyle(
      liveAccount?.profile.cardStyle ?? card.cardStyle
    );
    const displayName = liveAccount?.profile.displayName || card.displayName || card.handle;
    const handle = liveAccount?.handle || card.handle;
    const bio = liveAccount?.profile.bio ?? card.bio;
    const avatarUrl = liveAccount?.profile.avatarDataUrl ?? null;
    const bgUrl = liveAccount?.profile.cardBgDataUrl ?? null;
    const stars = Math.max(liveStarCount, 0);
    const isTicket = cardStyle === 'ticket';
    const isReceipt = cardStyle === 'receipt';
    const isStub = cardStyle === 'minimal';
    const isStamp = cardStyle === 'frame';
    const isShaped = isTicket || isReceipt || isStub || isStamp;
    const shapeCls = isTicket
      ? 'student-id-shape--ticket-sm'
      : isReceipt
        ? 'student-id-shape--receipt-sm'
        : isStub
          ? 'student-id-shape--stub-sm'
          : isStamp
            ? 'student-id-shape--stamp-sm'
            : 'rounded-[22px]';
    const outerShapeCls = isShaped
      ? 'student-id-shaped-wrap'
      : 'rounded-[24px] p-[2px] shadow-[0_12px_30px_rgba(30,64,175,0.16)]';

    return (
      <button
        type="button"
        onClick={() => {
          if (liveAccount && onOpenProfile) onOpenProfile(liveAccount);
        }}
        disabled={!liveAccount || !onOpenProfile}
        aria-label={`เปิดดูการ์ดโปรไฟล์ของ ${displayName}`}
        className={`group block w-[268px] sm:w-[292px] max-w-[82vw] text-left transition-transform ${outerShapeCls} ${
          liveAccount && onOpenProfile
            ? 'hover:scale-[1.015] active:scale-[0.985] cursor-pointer'
            : 'cursor-default'
        }`}
        data-foil={foilId}
        style={
          isShaped
            ? undefined
            : { backgroundImage: getFoilAccentSwatch(foilId) }
        }
      >
        <div
          data-foil={foilId}
          className={`student-id-surface student-id-surface--front relative overflow-hidden ${
            isStub ? 'px-4 pt-3.5 pb-4' : 'p-4'
          } ${shapeCls} ${isTicket || isReceipt ? 'px-5' : ''}`}
        >
          {bgUrl && (
            <>
              <img
                src={bgUrl}
                alt=""
                aria-hidden="true"
                className="absolute inset-0 w-full h-full object-cover pointer-events-none"
              />
              <div
                aria-hidden="true"
                className="absolute inset-0 bg-white/62 pointer-events-none"
              />
            </>
          )}
          <div className="student-id-holo student-id-holo--front student-id-holo--idle absolute inset-0" />
          <div
            className={`student-id-texture student-id-texture--${textureId} absolute inset-0`}
          />

          <div className="relative z-10">
            {/* Top row */}
            <div className={`flex items-center justify-between gap-2 ${isStub ? 'mb-2.5' : 'mb-3'}`}>
              <div className="flex items-center gap-1.5 min-w-0">
                <BenchamaEmblem className="h-6 w-auto shrink-0" />
                <span className="text-[11.5px] font-bold text-[#1f262e] leading-none truncate">
                  BenchamaID
                </span>
              </div>
              {card.classroom &&
                !getSpecialSyncCode(handle) &&
                card.classroom.trim().toUpperCase() !== 'N/A' && (
                  <span className="text-[11.5px] font-semibold text-[#2b3c4f] whitespace-nowrap shrink-0">
                    {card.classroom}
                  </span>
                )}
            </div>

            {/* Avatar & identity */}
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-full bg-white border-2 border-white shadow-[0_4px_14px_rgba(20,119,255,0.18)] flex items-center justify-center overflow-hidden shrink-0">
                {avatarUrl ? (
                  <img
                    src={avatarUrl}
                    alt={displayName}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <User className="w-6 h-6 text-[#76b0ff]" strokeWidth={1.9} />
                )}
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-[16px] font-bold text-[#222831] leading-snug flex items-center gap-1 min-w-0">
                  <span className="truncate">{displayName}</span>
                  <VerifiedBadge handle={handle} className="w-4 h-4" />
                </p>
                <p className="text-[12.5px] font-medium text-[#5f7690] truncate">
                  @{handle}
                </p>
              </div>
            </div>

            {/* Star count & bio */}
            <div
              className={`${
                isStub
                  ? 'mt-2.5 pt-2.5 border-t-[1.5px] border-dashed border-[#334155]/35'
                  : 'mt-3 pt-2.5 border-t border-[#d4e6ff]/90'
              } flex items-start justify-between gap-2`}
            >
              <p className="text-[12.5px] leading-snug text-[#3d4d5e] line-clamp-2 flex-1 min-w-0">
                {!isStarsHiddenAccount(liveAccount ?? handle) && (
                  <span className="inline-flex items-center gap-1 align-middle mr-1.5 px-2 py-[2px] -translate-y-[0.5px] rounded-full bg-[#b9d4f7]/65 text-[#173056] font-bold text-[12px] leading-tight tabular-nums">
                    <Star
                      className="w-[12.5px] h-[12.5px] shrink-0"
                      fill="#facc15"
                      stroke="none"
                    />
                    <span>{formatStarCount(liveAccount ? stars : card.starCount)}</span>
                  </span>
                )}
                <span>{bio || 'แตะเพื่อดูการ์ด 3D'}</span>
              </p>
              {liveAccount && onOpenProfile && (
                <ChevronRight className="w-4 h-4 text-[#4f6f96] shrink-0 mt-0.5 group-hover:translate-x-0.5 transition-transform" />
              )}
            </div>
          </div>
        </div>
      </button>
    );
  }

  if (card.kind === 'stars') {
    const displayName = liveAccount?.profile.displayName || card.displayName || card.handle;
    const handle = liveAccount?.handle || card.handle;
    const avatarUrl = liveAccount?.profile.avatarDataUrl ?? null;
    const count = liveAccount ? liveStarCount : card.starCount;

    return (
      <button
        type="button"
        onClick={() => {
          if (liveAccount && onOpenProfile) onOpenProfile(liveAccount);
        }}
        disabled={!liveAccount || !onOpenProfile}
        aria-label={`การ์ดดาวของ ${displayName} จำนวน ${count} ดาว`}
        className={`group block w-[252px] sm:w-[272px] max-w-[82vw] text-left rounded-[24px] p-4 border border-[#fde68a] bg-gradient-to-br from-[#fffdf0] via-[#fef9c3]/70 to-[#fde68a]/55 shadow-[0_12px_28px_rgba(234,179,8,0.18)] transition-transform ${
          liveAccount && onOpenProfile
            ? 'hover:scale-[1.015] active:scale-[0.985] cursor-pointer'
            : 'cursor-default'
        }`}
      >
        <div className="flex items-center justify-between gap-2 mb-3">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-9 h-9 rounded-full bg-white border-2 border-[#fef08a] flex items-center justify-center overflow-hidden shrink-0">
              {avatarUrl ? (
                <img
                  src={avatarUrl}
                  alt={displayName}
                  className="w-full h-full object-cover"
                />
              ) : (
                <User className="w-4.5 h-4.5 text-[#ca8a04]" />
              )}
            </div>
            <div className="min-w-0">
              <p className="text-[14px] font-bold text-[#422006] flex items-center gap-1 min-w-0 leading-tight">
                <span className="truncate">{displayName}</span>
                <VerifiedBadge handle={handle} className="w-[14px] h-[14px]" />
              </p>
              <p className="text-[11.5px] text-[#854d0e] truncate leading-tight">
                @{handle}
                {card.classroom &&
                !getSpecialSyncCode(handle) &&
                card.classroom.trim().toUpperCase() !== 'N/A'
                  ? ` · ${card.classroom}`
                  : ''}
              </p>
            </div>
          </div>
          {liveAccount && onOpenProfile && (
            <ChevronRight className="w-4 h-4 text-[#a16207] shrink-0 group-hover:translate-x-0.5 transition-transform" />
          )}
        </div>

        <div className="rounded-[18px] bg-white/80 px-4 py-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Star
              className="w-8 h-8 shrink-0 drop-shadow-[0_3px_8px_rgba(250,204,21,0.45)]"
              fill="#facc15"
              stroke="none"
            />
            <span className="text-[32px] font-extrabold leading-none text-[#422006] tabular-nums">
              {formatStarCount(count)}
            </span>
          </div>
          <span className="text-[13px] font-semibold text-[#854d0e]">
            ดาวรวม
          </span>
        </div>
      </button>
    );
  }

  if (card.kind === 'attendance') {
    const st = ATTENDANCE_CARD_STYLES[card.status] ?? ATTENDANCE_CARD_STYLES.unmarked;
    const dateLabel = formatThaiDateFromKey(card.dateKey, 'short') || card.dateKey;
    const timeLabel = card.updatedAt ? `${formatThaiTime(card.updatedAt)} น.` : '';

    return (
      <div
        className={`w-[252px] sm:w-[272px] max-w-[82vw] rounded-[22px] border ${st.border} ${st.bg} p-4 shadow-[0_8px_22px_rgba(15,23,42,0.06)]`}
      >
        <div className="flex items-center justify-between gap-2 text-[11.5px] text-[#52657a] mb-2.5">
          <span className="font-medium truncate inline-flex items-center gap-1 min-w-0">
            <span className="truncate">
              {liveAccount?.profile.displayName || card.displayName}
            </span>
            <VerifiedBadge
              handle={liveAccount?.handle || card.handle}
              className="w-[12px] h-[12px]"
            />
            <span className="shrink-0">· วันนี้มาไหม</span>
          </span>
          <span className="shrink-0 tabular-nums">{dateLabel}</span>
        </div>
        <div className="flex items-center gap-3">
          <span
            className={`w-11 h-11 rounded-2xl ${st.iconBg} ${st.iconColor} flex items-center justify-center shrink-0 shadow-sm`}
          >
            <AttendanceIcon status={card.status} className="w-5 h-5" />
          </span>
          <div className="min-w-0 flex-1">
            <p className={`text-[18px] font-bold leading-tight ${st.labelColor}`}>
              {st.label}
            </p>
            <p className="text-[12px] text-[#64748b] truncate">
              {timeLabel ? `${st.sublabel} · ${timeLabel}` : st.sublabel}
            </p>
          </div>
        </div>
        {card.reason && (
          <p className="mt-2.5 pt-2.5 border-t border-slate-200/70 text-[13px] text-[#334155] leading-snug break-words flex items-start gap-1.5">
            <MessageSquare className="w-3.5 h-3.5 mt-0.5 text-[#64748b] shrink-0" />
            <span>{card.reason}</span>
          </p>
        )}
      </div>
    );
  }

  if (card.kind === 'post') {
    const isDeleted = Boolean(existingPostIds && !existingPostIds.has(card.postId));
    if (isDeleted) {
      return (
        <div
          aria-label="โพสต์นี้ถูกลบไปแล้ว"
          className="w-[264px] sm:w-[290px] max-w-[82vw] rounded-[22px] border border-slate-200 bg-slate-50/90 p-4 text-[#64748b]"
        >
          <div className="flex items-center gap-2 text-[12px] font-semibold text-[#64748b] mb-1.5">
            <MessageSquareText className="w-3.5 h-3.5 shrink-0 opacity-70" />
            <span>โพสต์</span>
          </div>
          <div className="flex items-center gap-2 text-[13.5px] font-semibold text-[#475569]">
            <Trash2 className="w-4 h-4 shrink-0 text-[#94a3b8]" />
            <span>ถูกลบไปแล้ว</span>
          </div>
        </div>
      );
    }
    const authorName = liveAccount?.profile.displayName || card.displayName || card.handle;
    const avatarUrl = liveAccount?.profile.avatarDataUrl ?? null;
    const canOpen = Boolean(onOpenPost || (liveAccount && onOpenProfile));
    return (
      <button
        type="button"
        onClick={() => {
          if (onOpenPost) {
            onOpenPost(card.postId);
          } else if (liveAccount && onOpenProfile) {
            onOpenProfile(liveAccount);
          }
        }}
        disabled={!canOpen}
        className="group w-[264px] sm:w-[290px] max-w-[82vw] text-left rounded-[22px] border border-[#bfdbfe] bg-gradient-to-br from-[#eff6ff] via-white to-[#f8fafc] p-4 shadow-[0_8px_22px_rgba(34,102,184,0.1)] hover:scale-[1.01] active:scale-[0.985] transition-transform cursor-pointer disabled:cursor-default"
      >
        <div className="flex items-center justify-between gap-2 text-[11.5px] font-semibold text-[#1d4ed8] mb-2.5">
          <span className="inline-flex items-center gap-1.5">
            <MessageSquareText className="w-3.5 h-3.5 shrink-0" />
            <span>โพสต์</span>
          </span>
          {onOpenPost && (
            <span className="inline-flex items-center gap-0.5 text-[11px] font-medium text-[#2563eb]">
              <span>ดูโพสต์</span>
              <ChevronRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform" />
            </span>
          )}
        </div>
        <div className="flex items-center gap-2.5 mb-2">
          <div className="w-8 h-8 rounded-full bg-[#eef5ff] border border-[#c8dfff] flex items-center justify-center overflow-hidden shrink-0">
            {avatarUrl ? (
              <img src={avatarUrl} alt={authorName} className="w-full h-full object-cover" />
            ) : (
              <User className="w-4 h-4 text-[#5a9fff]" />
            )}
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-[13.5px] font-bold text-[#1e293b] flex items-center gap-1 min-w-0 leading-tight">
              <span className="truncate">{authorName}</span>
              <VerifiedBadge
                handle={liveAccount?.handle || card.handle}
                className="w-[13px] h-[13px]"
              />
            </p>
            <p className="text-[11px] text-[#64748b] truncate leading-tight">
              @{liveAccount?.handle || card.handle}
            </p>
          </div>
        </div>
        {card.text && (
          <p className="text-[13.5px] text-[#334155] leading-snug line-clamp-4 whitespace-pre-wrap break-words">
            {card.text}
          </p>
        )}
        {(card.hasImage || card.hasFile) && (
          <div className="mt-2.5 flex items-center gap-2 text-[11.5px] font-medium text-[#475569]">
            {card.hasImage && (
              <span className="inline-flex items-center gap-1 rounded-full bg-[#e0f2fe] text-[#0369a1] px-2 py-0.5">
                <ImageIcon className="w-3 h-3" />
                <span>มีรูปภาพ</span>
              </span>
            )}
            {card.hasFile && (
              <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 text-[#475569] px-2 py-0.5">
                <FileText className="w-3 h-3" />
                <span>มีไฟล์แนบ</span>
              </span>
            )}
          </div>
        )}
      </button>
    );
  }

  if (card.kind === 'task') {
    const isDeleted = Boolean(existingTaskIds && !existingTaskIds.has(card.taskId));
    if (isDeleted) {
      return (
        <div
          aria-label="งานนี้ถูกลบไปแล้ว"
          className="w-[264px] sm:w-[290px] max-w-[82vw] rounded-[22px] border border-slate-200 bg-slate-50/90 p-4 text-[#64748b]"
        >
          <div className="flex items-center gap-2 text-[12px] font-semibold text-[#64748b] mb-1.5">
            <ClipboardList className="w-3.5 h-3.5 shrink-0 opacity-70" />
            <span>งานที่แชร์</span>
          </div>
          <div className="flex items-center gap-2 text-[13.5px] font-semibold text-[#475569]">
            <Trash2 className="w-4 h-4 shrink-0 text-[#94a3b8]" />
            <span>ถูกลบไปแล้ว</span>
          </div>
        </div>
      );
    }
    const authorName = liveAccount?.profile.displayName || card.displayName || card.handle;
    const avatarUrl = liveAccount?.profile.avatarDataUrl ?? null;
    const dueLabel = card.dueDate ? formatThaiDateFromKey(card.dueDate, 'short') : '';
    const assignedLabel = card.assignedDate
      ? formatThaiDateFromKey(card.assignedDate, 'short')
      : '';
    const canOpen = Boolean(onOpenTask || (liveAccount && onOpenProfile));
    return (
      <button
        type="button"
        onClick={() => {
          if (onOpenTask) {
            onOpenTask(card.taskId);
          } else if (liveAccount && onOpenProfile) {
            onOpenProfile(liveAccount);
          }
        }}
        disabled={!canOpen}
        className="group w-[264px] sm:w-[290px] max-w-[82vw] text-left rounded-[22px] border border-[#bfdbfe] bg-white p-4 hover:scale-[1.01] active:scale-[0.985] transition-transform cursor-pointer disabled:cursor-default"
      >
        <div className="flex items-center justify-between gap-2 text-[11.5px] font-semibold text-[#1d4ed8] mb-2.5">
          <span className="inline-flex items-center gap-1.5">
            <ClipboardList className="w-3.5 h-3.5 shrink-0" />
            <span>งานที่แชร์</span>
          </span>
          {onOpenTask && (
            <span className="inline-flex items-center gap-0.5 text-[11px] font-medium text-[#2563eb]">
              <span>ดูงาน</span>
              <ChevronRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform" />
            </span>
          )}
        </div>
        <div className="flex items-center gap-2.5 mb-2">
          <div className="w-8 h-8 rounded-full bg-[#eef5ff] border border-[#c8dfff] flex items-center justify-center overflow-hidden shrink-0">
            {avatarUrl ? (
              <img src={avatarUrl} alt={authorName} className="w-full h-full object-cover" />
            ) : (
              <User className="w-4 h-4 text-[#5a9fff]" />
            )}
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-[13.5px] font-bold text-[#1e293b] flex items-center gap-1 min-w-0 leading-tight">
              <span className="truncate">{authorName}</span>
              <VerifiedBadge
                handle={liveAccount?.handle || card.handle}
                className="w-[13px] h-[13px]"
              />
            </p>
            <p className="text-[11px] text-[#64748b] truncate leading-tight">
              @{liveAccount?.handle || card.handle}
            </p>
          </div>
        </div>
        <p className="text-[14px] font-bold text-[#1e293b] leading-snug break-words">
          {card.title}
        </p>
        {card.description && (
          <p className="mt-1 text-[13px] text-[#334155] leading-snug line-clamp-3 whitespace-pre-wrap break-words">
            {card.description}
          </p>
        )}
        {(card.subject || assignedLabel || dueLabel) && (
          <div className="mt-2.5 flex flex-wrap items-center gap-1.5 text-[11.5px] font-medium">
            {card.subject && (
              <span className="inline-flex items-center rounded-full bg-[#e0f2fe] text-[#0369a1] px-2 py-0.5 truncate max-w-[140px]">
                {card.subject}
              </span>
            )}
            {assignedLabel && (
              <span className="inline-flex items-center rounded-full bg-slate-100 text-[#475569] px-2 py-0.5 tabular-nums">
                สั่ง {assignedLabel}
              </span>
            )}
            {dueLabel && (
              <span className="inline-flex items-center rounded-full bg-[#eff6ff] text-[#1d4ed8] px-2 py-0.5 tabular-nums">
                ส่ง {dueLabel}
              </span>
            )}
          </div>
        )}
      </button>
    );
  }

  if (card.kind === 'news') {
    const safeUrl = /^https?:\/\//i.test(card.url) ? card.url : '#';
    const safeImg =
      card.imageUrl && /^(\/api\/news-image\?|https?:\/\/)/i.test(card.imageUrl)
        ? card.imageUrl
        : null;
    return (
      <a
        href={safeUrl}
        target="_blank"
        rel="noopener noreferrer"
        className="group block w-[264px] sm:w-[290px] max-w-[82vw] text-left rounded-[22px] border border-[#bfdbfe] bg-white overflow-hidden shadow-[0_8px_22px_rgba(34,102,184,0.1)] hover:scale-[1.01] active:scale-[0.985] transition-transform cursor-pointer no-underline"
      >
        {safeImg && (
          <div className="relative w-full aspect-[16/9] bg-[#eef2f6] overflow-hidden">
            <img
              src={safeImg}
              alt={card.title}
              className="w-full h-full object-cover object-center"
            />
            {card.isVideo && (
              <div className="absolute inset-0 bg-black/15 flex items-center justify-center">
                <span className="w-10 h-10 rounded-full bg-black/55 backdrop-blur-sm text-white flex items-center justify-center">
                  <Play className="w-4.5 h-4.5 ml-0.5" />
                </span>
              </div>
            )}
          </div>
        )}
        <div className="p-3.5 space-y-1.5">
          <div className="flex items-center justify-between gap-2 text-[11.5px] font-semibold text-[#1d4ed8]">
            <span className="inline-flex items-center gap-1.5 min-w-0">
              <Newspaper className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">{card.sourceLabel || 'ข่าวสาร'}</span>
            </span>
            <span className="inline-flex items-center gap-0.5 text-[11px] font-medium text-[#2563eb] shrink-0">
              <span>{card.isVideo ? 'ดูวิดีโอ' : 'อ่านข่าว'}</span>
              <ExternalLink className="w-3 h-3" />
            </span>
          </div>
          <p className="text-[14px] font-bold text-[#1e293b] leading-snug line-clamp-2">
            {card.title}
          </p>
          {card.summary && card.summary.trim() !== card.title.trim() && (
            <p className="text-[12.5px] text-[#475569] leading-snug line-clamp-2">
              {card.summary}
            </p>
          )}
        </div>
      </a>
    );
  }

  if (card.kind === 'knowledge') {
    const isDeleted =
      Boolean(existingKnowledgeIds) && !existingKnowledgeIds!.has(card.knowledgeId);
    if (isDeleted) {
      return (
        <div
          aria-label="รายการค่าย/คลังข้อสอบที่ถูกลบแล้ว"
          className="w-[262px] sm:w-[288px] max-w-[82vw] text-left rounded-[22px] border border-slate-200/90 bg-slate-50/90 p-3.5 shadow-[0_6px_18px_rgba(15,23,42,0.05)]"
        >
          <div className="flex items-center gap-2 text-[12px] font-semibold text-slate-500">
            <Trash2 className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            <span>เนื้อหาจากแหล่งเรียนรู้นี้ถูกลบแล้ว</span>
          </div>
          <p className="mt-1.5 text-[12px] text-slate-400 leading-snug">
            เจ้าของรายการหรือผู้ดูแลได้ลบรายการนี้ออกจากคลังแล้ว
          </p>
        </div>
      );
    }

    const isExam = card.category === 'exam' || card.subType === 'exam';
    const categoryLabel =
      card.category === 'camp'
        ? 'คลังค่าย'
        : card.category === 'exam'
          ? 'คลังข้อสอบ'
          : card.subType === 'exam'
            ? 'คลังข้อสอบ · ชุมชน'
            : 'คลังค่าย · ชุมชน';
    const authorName =
      liveAccount?.profile.displayName ||
      card.displayName ||
      (card.handle.toLowerCase() === 'camp' ? 'คลังค่าย & ข้อสอบ' : card.handle);
    const authorHandle = liveAccount?.handle || card.handle;
    const canOpen = Boolean(onOpenKnowledge || (liveAccount && onOpenProfile));

    return (
      <button
        type="button"
        onClick={() => {
          if (onOpenKnowledge) {
            onOpenKnowledge(card.knowledgeId);
          } else if (liveAccount && onOpenProfile) {
            onOpenProfile(liveAccount);
          }
        }}
        disabled={!canOpen}
        className={`w-[262px] sm:w-[288px] max-w-[82vw] text-left rounded-[22px] border ${
          isExam
            ? 'border-[#ddd6fe] bg-gradient-to-br from-[#faf5ff] via-white to-[#f3e8ff]/60'
            : 'border-[#bfdbfe] bg-gradient-to-br from-[#f0f7ff] via-white to-[#e0f2fe]/65'
        } p-3.5 shadow-[0_8px_22px_rgba(34,102,184,0.1)] hover:scale-[1.01] transition-transform cursor-pointer`}
      >
        <div className="flex items-center justify-between gap-2 mb-2">
          <span
            className={`inline-flex items-center gap-1.5 text-[11.5px] font-bold ${
              isExam ? 'text-[#6d28d9]' : 'text-[#1d4ed8]'
            }`}
          >
            {isExam ? (
              <BookOpen className="w-3.5 h-3.5 shrink-0" />
            ) : (
              <Sparkles className="w-3.5 h-3.5 shrink-0" />
            )}
            <span>{categoryLabel}</span>
          </span>
          {onOpenKnowledge && (
            <ChevronRight
              className={`w-4 h-4 shrink-0 ${isExam ? 'text-[#7c3aed]' : 'text-[#2563eb]'}`}
            />
          )}
        </div>
        <div className="flex items-center gap-2 mb-1.5">
          <div className="w-7 h-7 rounded-full bg-[#eef5ff] border border-[#c8dfff] flex items-center justify-center overflow-hidden shrink-0">
            {liveAccount?.profile.avatarDataUrl ? (
              <img
                src={liveAccount.profile.avatarDataUrl}
                alt={authorName}
                className="w-full h-full object-cover"
              />
            ) : (
              <User className="w-3.5 h-3.5 text-[#5a9fff]" />
            )}
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-[13px] font-bold text-[#1e293b] flex items-center gap-1 min-w-0 leading-tight">
              <span className="truncate">{authorName}</span>
              <VerifiedBadge
                account={liveAccount}
                handle={authorHandle}
                className="w-[13px] h-[13px]"
              />
            </p>
            <p className="text-[11px] text-[#64748b] truncate leading-tight">
              @{authorHandle}
            </p>
          </div>
        </div>
        <p className="text-[14px] font-bold text-[#1e293b] leading-snug line-clamp-2 break-words">
          {card.title}
        </p>
        {card.description && (
          <p className="mt-1 text-[12.5px] text-[#334155] leading-snug line-clamp-3 whitespace-pre-wrap break-words">
            {card.description}
          </p>
        )}
        {(card.studyTrack || card.applyPeriod) && (
          <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[11px] font-medium">
            {card.studyTrack && (
              <span className="inline-flex items-center rounded-full bg-white/90 border border-slate-200/80 text-[#334155] px-2 py-0.5 truncate max-w-[160px]">
                {card.studyTrack}
              </span>
            )}
            {card.applyPeriod && (
              <span className="inline-flex items-center rounded-full bg-white/90 border border-slate-200/80 text-[#475569] px-2 py-0.5 truncate max-w-[160px]">
                รับสมัคร: {card.applyPeriod}
              </span>
            )}
          </div>
        )}
      </button>
    );
  }

  if (card.kind === 'mention') {
    const label =
      card.sourceType === 'task'
        ? 'งาน'
        : card.sourceType === 'comment'
          ? 'ความคิดเห็น'
          : 'โพสต์';
    const senderName = liveAccount?.profile.displayName || card.displayName || card.handle;
    return (
      <button
        type="button"
        onClick={() => {
          if (liveAccount && onOpenProfile) onOpenProfile(liveAccount);
        }}
        disabled={!liveAccount || !onOpenProfile}
        className="w-[260px] sm:w-[286px] max-w-[82vw] text-left rounded-[22px] border border-[#ddd6fe] bg-gradient-to-br from-[#f5f3ff] via-white to-[#ede9fe]/65 p-4 shadow-[0_8px_22px_rgba(124,58,237,0.12)] hover:scale-[1.01] transition-transform cursor-pointer"
      >
        <div className="flex items-center justify-between gap-2 mb-2">
          <span className="inline-flex items-center gap-1.5 text-[11.5px] font-bold text-[#6d28d9]">
            <AtSign className="w-3.5 h-3.5 shrink-0" />
            <span>แท็กคุณใน{label}</span>
          </span>
          {liveAccount && onOpenProfile && (
            <ChevronRight className="w-4 h-4 text-[#7c3aed] shrink-0" />
          )}
        </div>
        <p className="text-[13.5px] font-bold text-[#2e1065] leading-snug flex items-center gap-1 min-w-0">
          <span className="truncate">{senderName}</span>
          <VerifiedBadge
            handle={liveAccount?.handle || card.handle}
            className="w-[13px] h-[13px]"
          />
          <span className="font-normal text-[12px] text-[#6d28d9] shrink-0">
            @{liveAccount?.handle || card.handle}
          </span>
        </p>
        {card.excerpt && (
          <p className="mt-1.5 rounded-xl bg-white/85 px-3 py-2 text-[13px] text-[#334155] leading-snug line-clamp-3 break-words border border-[#ede9fe]">
            {card.excerpt}
          </p>
        )}
      </button>
    );
  }

  // kind === 'nextClass'
  const isOngoing = card.state === 'ongoing';
  const isEmpty = card.state === 'empty';
  const isDismissed = card.state === 'dismissed';

  return (
    <div
      className={`w-[258px] sm:w-[280px] max-w-[82vw] rounded-[22px] border p-4 shadow-[0_8px_22px_rgba(34,102,184,0.08)] ${
        isOngoing
          ? 'border-[#93c5fd] bg-gradient-to-br from-[#eff6ff] via-white to-[#dbeafe]/80'
          : isDismissed
            ? 'border-[#c7d2fe] bg-gradient-to-br from-[#eef2ff] via-white to-[#e0e7ff]/65'
            : 'border-slate-200 bg-gradient-to-br from-[#f8fafc] via-white to-[#eff6ff]/60'
      }`}
    >
      <div className="flex items-center justify-between gap-2 text-[11.5px] text-[#4f6580] mb-2">
        <span className="inline-flex items-center gap-1.5 font-semibold truncate">
          <BookOpen className="w-3.5 h-3.5 text-[var(--app-accent)] shrink-0" />
          <span>{card.kindLabel}</span>
          {card.period !== null && (
            <span className="font-normal text-[#64748b] tabular-nums">
              · คาบ {card.period}
            </span>
          )}
        </span>
        {card.dayLabel && (
          <span className="shrink-0 text-[#64748b]">{card.dayLabel}</span>
        )}
      </div>

      <p className="text-[17px] font-bold text-[#1e293b] leading-snug break-words">
        {card.subject}
      </p>

      {!isEmpty && (card.startTime || card.room || card.teacher) && (
        <div className="mt-2.5 pt-2.5 border-t border-slate-200/70 space-y-1 text-[12.5px] text-[#475569]">
          {card.startTime && (
            <p className="flex items-center gap-1.5 tabular-nums">
              <Clock className="w-3.5 h-3.5 text-[var(--app-accent)] shrink-0" />
              <span>
                {card.endTime
                  ? `${card.startTime} – ${card.endTime} น.`
                  : `ตั้งแต่ ${card.startTime} น.`}
              </span>
            </p>
          )}
          {card.room && (
            <p className="flex items-center gap-1.5 truncate">
              <MapPin className="w-3.5 h-3.5 text-[#64748b] shrink-0" />
              <span className="truncate">ห้อง {card.room}</span>
            </p>
          )}
          {card.teacher && (
            <p className="flex items-center gap-1.5 truncate">
              <User className="w-3.5 h-3.5 text-[#64748b] shrink-0" />
              <span className="truncate">{card.teacher}</span>
            </p>
          )}
        </div>
      )}
    </div>
  );
}

/**
 * Compact star-card / status-card preview shown inside the DM inbox list rows
 * whenever the latest message is a shared BenchamaID card.
 */
export function DmInboxCardPreview({
  card,
  accountsById,
  isMine,
  unread,
}: {
  card: DmSharedCard;
  accountsById: Map<string, BenchamaAccount>;
  isMine: boolean;
  unread: boolean;
}) {
  const liveStarCount = useProfileStarCount(card.targetAccountId);
  const liveAccount = accountsById.get(card.targetAccountId);
  const prefix = isMine ? 'คุณแชร์' : 'แชร์';

  if (card.kind === 'profile') {
    const count = liveAccount ? liveStarCount : card.starCount;
    return (
      <div className="mt-1 inline-flex items-center gap-1.5 max-w-full rounded-xl bg-gradient-to-r from-[#fffdf0] via-[#eff6ff] to-[#f0f9ff] border border-[#dbeafe] px-2 py-1 text-[12px]">
        <span className="inline-flex items-center gap-1 font-bold text-[#422006] tabular-nums shrink-0">
          <Star className="w-3.5 h-3.5 shrink-0" fill="#facc15" stroke="none" />
          <span>{formatStarCount(count)}</span>
        </span>
        <span className="text-[#94a3b8]" aria-hidden="true">·</span>
        <span className={`truncate ${unread ? 'font-semibold text-[#1e293b]' : 'text-[#334155]'}`}>
          {prefix}การ์ด {card.displayName}
        </span>
      </div>
    );
  }

  if (card.kind === 'stars') {
    const count = liveAccount ? liveStarCount : card.starCount;
    return (
      <div className="mt-1 inline-flex items-center gap-1.5 max-w-full rounded-xl bg-gradient-to-r from-[#fffdf0] to-[#fef9c3]/75 border border-[#fde68a] px-2 py-1 text-[12px]">
        <Star className="w-3.5 h-3.5 shrink-0" fill="#facc15" stroke="none" />
        <span className="font-bold text-[#422006] tabular-nums shrink-0">
          {formatStarCount(count)} ดาว
        </span>
        <span className="text-[#ca8a04]" aria-hidden="true">·</span>
        <span className="truncate text-[#713f12]">{card.displayName}</span>
      </div>
    );
  }

  if (card.kind === 'attendance') {
    const st = ATTENDANCE_CARD_STYLES[card.status] ?? ATTENDANCE_CARD_STYLES.unmarked;
    const label =
      card.status === 'unmarked'
        ? 'ยังไม่เช็กชื่อ'
        : ATTENDANCE_META[card.status].label;
    return (
      <div
        className={`mt-1 inline-flex items-center gap-1.5 max-w-full rounded-xl border ${st.border} ${st.bg} px-2 py-1 text-[12px]`}
      >
        <AttendanceIcon status={card.status} className={`w-3.5 h-3.5 shrink-0 ${st.labelColor}`} />
        <span className={`font-semibold truncate ${st.labelColor}`}>
          วันนี้: {label}
        </span>
      </div>
    );
  }

  if (card.kind === 'post') {
    return (
      <div className="mt-1 inline-flex items-center gap-1.5 max-w-full rounded-xl bg-[#eff6ff] border border-[#bfdbfe] px-2 py-1 text-[12px]">
        <MessageSquareText className="w-3.5 h-3.5 text-[#2563eb] shrink-0" />
        <span className={`truncate ${unread ? 'font-semibold text-[#1e3a8a]' : 'text-[#1e40af]'}`}>
          {prefix}โพสต์: {card.text || 'โพสต์'}
        </span>
      </div>
    );
  }

  if (card.kind === 'task') {
    return (
      <div className="mt-1 inline-flex items-center gap-1.5 max-w-full rounded-xl bg-[#eff6ff] border border-[#bfdbfe] px-2 py-1 text-[12px]">
        <ClipboardList className="w-3.5 h-3.5 text-[#2563eb] shrink-0" />
        <span className={`truncate ${unread ? 'font-semibold text-[#1e3a8a]' : 'text-[#1e40af]'}`}>
          {prefix}งาน: {card.title}
        </span>
      </div>
    );
  }

  if (card.kind === 'mention') {
    return (
      <div className="mt-1 inline-flex items-center gap-1.5 max-w-full rounded-xl bg-[#f5f3ff] border border-[#ddd6fe] px-2 py-1 text-[12px]">
        <AtSign className="w-3.5 h-3.5 text-[#7c3aed] shrink-0" />
        <span className={`truncate ${unread ? 'font-semibold text-[#4c1d95]' : 'text-[#5b21b6]'}`}>
          แท็กคุณ: {card.excerpt}
        </span>
      </div>
    );
  }

  if (card.kind === 'news') {
    return (
      <div className="mt-1 inline-flex items-center gap-1.5 max-w-full rounded-xl bg-[#eff6ff] border border-[#bfdbfe] px-2 py-1 text-[12px]">
        <Newspaper className="w-3.5 h-3.5 text-[#2563eb] shrink-0" />
        <span className={`truncate ${unread ? 'font-semibold text-[#1e3a8a]' : 'text-[#1e40af]'}`}>
          {prefix}ข่าว: {card.title}
        </span>
      </div>
    );
  }

  if (card.kind === 'knowledge') {
    const isExam = card.category === 'exam' || card.subType === 'exam';
    const labelPrefix = isExam ? 'คลังข้อสอบ' : 'ค่าย';
    return (
      <div
        className={`mt-1 inline-flex items-center gap-1.5 max-w-full rounded-xl px-2 py-1 text-[12px] border ${
          isExam
            ? 'bg-[#f5f3ff] border-[#ddd6fe]'
            : 'bg-[#eff6ff] border-[#bfdbfe]'
        }`}
      >
        {isExam ? (
          <BookOpen className="w-3.5 h-3.5 text-[#6d28d9] shrink-0" />
        ) : (
          <Sparkles className="w-3.5 h-3.5 text-[#2563eb] shrink-0" />
        )}
        <span
          className={`truncate ${
            isExam
              ? unread
                ? 'font-semibold text-[#4c1d95]'
                : 'text-[#5b21b6]'
              : unread
                ? 'font-semibold text-[#1e3a8a]'
                : 'text-[#1e40af]'
          }`}
        >
          {prefix}{labelPrefix}: {card.title}
        </span>
      </div>
    );
  }

  return (
    <div className="mt-1 inline-flex items-center gap-1.5 max-w-full rounded-xl bg-[#eff6ff] border border-[#bfdbfe] px-2 py-1 text-[12px]">
      <BookOpen className="w-3.5 h-3.5 text-[var(--app-accent)] shrink-0" />
      <span className={`truncate ${unread ? 'font-semibold text-[#1e3a8a]' : 'text-[#1e40af]'}`}>
        {card.state === 'empty'
          ? 'ยังไม่มีตารางเรียน'
          : `${card.kindLabel}: ${card.subject}`}
      </span>
    </div>
  );
}
