import {
  CalendarCheck2,
  Clock,
  MapPin,
  Star,
  User,
  UserCheck,
  UserX,
  AlertCircle,
  Sun,
  MessageSquare,
  ChevronRight,
  BookOpen,
} from 'lucide-react';
import { getSpecialSyncCode, type BenchamaAccount } from '../lib/benchamaAuth';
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
  resolveCardTexture,
  type CardFoilId,
} from '../lib/benchamaTheme';
import { BenchamaEmblem } from './BenchamaHeader';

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
}

export function DmSharedCardBubble({
  card,
  accountsById,
  onOpenProfile,
}: DmSharedCardBubbleProps) {
  const liveAccount = accountsById.get(card.targetAccountId) ?? null;
  const liveStarCount = useProfileStarCount(card.targetAccountId);

  if (card.kind === 'profile') {
    const foilId = resolveCardFoil(liveAccount?.profile.cardFoil ?? card.cardFoil);
    const textureId = resolveCardTexture(
      liveAccount?.profile.cardTexture ?? card.cardTexture
    );
    const displayName = liveAccount?.profile.displayName || card.displayName || card.handle;
    const handle = liveAccount?.handle || card.handle;
    const bio = liveAccount?.profile.bio ?? card.bio;
    const avatarUrl = liveAccount?.profile.avatarDataUrl ?? null;
    const bgUrl = liveAccount?.profile.cardBgDataUrl ?? null;
    const stars = Math.max(liveStarCount, 0);

    return (
      <button
        type="button"
        onClick={() => {
          if (liveAccount && onOpenProfile) onOpenProfile(liveAccount);
        }}
        disabled={!liveAccount || !onOpenProfile}
        aria-label={`เปิดดูการ์ดโปรไฟล์ของ ${displayName}`}
        className={`group block w-[268px] sm:w-[292px] max-w-[82vw] text-left rounded-[24px] p-[2px] shadow-[0_12px_30px_rgba(30,64,175,0.16)] transition-transform ${
          liveAccount && onOpenProfile
            ? 'hover:scale-[1.015] active:scale-[0.985] cursor-pointer'
            : 'cursor-default'
        }`}
        data-foil={foilId}
        style={{ backgroundImage: getFoilAccentSwatch(foilId) }}
      >
        <div
          data-foil={foilId}
          className="student-id-surface student-id-surface--front relative overflow-hidden rounded-[22px] p-4"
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
                className="absolute inset-0 bg-white/70 pointer-events-none"
              />
            </>
          )}
          <div className="student-id-holo student-id-holo--front student-id-holo--idle absolute inset-0 rounded-[22px]" />
          <div
            className={`student-id-texture student-id-texture--${textureId} absolute inset-0 rounded-[22px]`}
          />

          <div className="relative z-10">
            {/* Top row */}
            <div className="flex items-center justify-between gap-2 mb-3">
              <div className="flex items-center gap-1.5 min-w-0">
                <BenchamaEmblem className="h-6 w-auto shrink-0" />
                <span className="text-[11.5px] font-bold text-[#1f262e] leading-none truncate">
                  BenchamaID
                </span>
              </div>
              {card.classroom && !getSpecialSyncCode(card.handle) && (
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
                <p className="text-[16px] font-bold text-[#222831] leading-snug truncate">
                  {displayName}
                </p>
                <p className="text-[12.5px] font-medium text-[#5f7690] truncate">
                  @{handle}
                </p>
              </div>
            </div>

            {/* Star count & bio */}
            <div className="mt-3 pt-2.5 border-t border-[#d4e6ff]/90 flex items-start justify-between gap-2">
              <p className="text-[12.5px] leading-snug text-[#3d4d5e] line-clamp-2 flex-1 min-w-0">
                <span className="inline-flex items-center gap-1 align-middle mr-1.5 px-2 py-[2px] -translate-y-[0.5px] rounded-full bg-[#b9d4f7]/65 text-[#173056] font-bold text-[12px] leading-tight tabular-nums">
                  <Star
                    className="w-[12.5px] h-[12.5px] shrink-0"
                    fill="#facc15"
                    stroke="none"
                  />
                  <span>{formatStarCount(liveAccount ? stars : card.starCount)}</span>
                </span>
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
              <p className="text-[14px] font-bold text-[#422006] truncate leading-tight">
                {displayName}
              </p>
              <p className="text-[11.5px] text-[#854d0e] truncate leading-tight">
                @{handle}
                {card.classroom && !getSpecialSyncCode(handle) ? ` · ${card.classroom}` : ''}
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
          <span className="font-medium truncate">
            {card.displayName} · วันนี้มาไหม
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
