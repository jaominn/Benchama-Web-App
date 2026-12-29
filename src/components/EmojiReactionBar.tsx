import { useMemo, useState } from 'react';
import { Heart, User, X } from './AppIcons';
import type { BenchamaAccount } from '../lib/benchamaAuth';
import type { EmojiReaction } from '../lib/benchamaReactions';
import { useProfilePreview } from './ProfilePreviewContext';
import { VerifiedBadge } from './VerifiedBadge';
import { ViewportPortal } from './ViewportPortal';

export interface HeartLikeControlProps {
  currentAccountId: string;
  reactions: EmojiReaction[] | undefined;
  accountsMap: Map<string, BenchamaAccount>;
  /** Called when the user toggles the heart button */
  onToggleLike: () => void;
  /** Optional owner account id; only the owner can view all likers (others see up to 5) */
  ownerAccountId?: string;
  /** Set to false on comments so users only see the heart count and cannot inspect likers */
  allowInspect?: boolean;
  size?: 'sm' | 'md';
  onOpenProfile?: (accountOrId: BenchamaAccount | string) => void;
}

const MAX_NON_OWNER_LIKERS = 5;

export function HeartLikeControl({
  currentAccountId,
  reactions = [],
  accountsMap,
  onToggleLike,
  ownerAccountId,
  allowInspect = true,
  size = 'md',
  onOpenProfile,
}: HeartLikeControlProps) {
  const { openProfile: ctxOpenProfile } = useProfilePreview();
  const [showInspectModal, setShowInspectModal] = useState(false);

  // Deduplicate by accountId so legacy reaction records count cleanly as 1 heart per user
  const uniqueLikers = useMemo(() => {
    const seen = new Set<string>();
    const out: EmojiReaction[] = [];
    for (const r of reactions) {
      if (!r.accountId || seen.has(r.accountId)) continue;
      seen.add(r.accountId);
      out.push(r);
    }
    // Most recent first
    return out.sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
  }, [reactions]);

  const likedByMe = useMemo(
    () => uniqueLikers.some((r) => r.accountId === currentAccountId),
    [uniqueLikers, currentAccountId]
  );

  const count = uniqueLikers.length;
  const isOwner = Boolean(ownerAccountId && ownerAccountId === currentAccountId);
  const visibleLikers = isOwner
    ? uniqueLikers
    : uniqueLikers.slice(0, MAX_NON_OWNER_LIKERS);
  const isCapped = !isOwner && count > MAX_NON_OWNER_LIKERS;

  const isSmall = size === 'sm';

  const handleOpenUser = (target: BenchamaAccount | string) => {
    setShowInspectModal(false);
    if (onOpenProfile) {
      onOpenProfile(target);
    } else {
      ctxOpenProfile(target);
    }
  };

  // On comments (allowInspect=false), render a single compact button with heart + count
  if (!allowInspect) {
    return (
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onToggleLike();
        }}
        aria-pressed={likedByMe}
        aria-label={
          likedByMe
            ? count > 0
              ? `ยกเลิกถูกใจ (${count})`
              : 'ยกเลิกถูกใจ'
            : count > 0
              ? `ถูกใจ (${count})`
              : 'ถูกใจ'
        }
        className={`${
          isSmall ? 'h-[30px] px-2.5 text-[12px]' : 'h-[36px] px-3 text-[13px]'
        } rounded-full inline-flex items-center gap-1.5 font-medium transition-all duration-150 active:scale-[0.92] tabular-nums whitespace-nowrap cursor-pointer ${
          likedByMe
            ? 'bg-[#fff1f2] text-[#ef4444]'
            : 'bg-[#f4f7fb] hover:bg-[#e8eff7] text-[#4b5b6c]'
        }`}
      >
        <Heart
          weight={likedByMe ? 'fill' : 'bold'}
          className={`${isSmall ? 'w-[14px] h-[14px]' : 'w-[16px] h-[16px]'} shrink-0 transition-transform duration-150 ${
            likedByMe ? 'text-[#ef4444] scale-110' : 'text-[#4b5b6c]'
          }`}
        />
        {count > 0 && <span>{count}</span>}
      </button>
    );
  }

  return (
    <>
      <div
        className={`inline-flex items-center rounded-full overflow-hidden transition-colors shrink-0 ${
          likedByMe
            ? 'bg-[#fff1f2] text-[#e11d48]'
            : 'bg-[#f4f7fb] text-[#4b5b6c]'
        }`}
      >
        {/* Heart toggle sub-button */}
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onToggleLike();
          }}
          aria-pressed={likedByMe}
          aria-label={likedByMe ? 'ยกเลิกถูกใจ' : 'กดถูกใจ'}
          className={`${
            isSmall
              ? count > 0
                ? 'h-[34px] pl-3 pr-1.5'
                : 'h-[34px] w-[34px]'
              : count > 0
                ? 'h-[40px] pl-3.5 pr-1.5'
                : 'h-[40px] w-[40px]'
          } inline-flex items-center justify-center hover:bg-black/[0.04] transition-all duration-150 active:scale-[0.9] shrink-0 cursor-pointer`}
        >
          <Heart
            weight={likedByMe ? 'fill' : 'bold'}
            className={`${isSmall ? 'w-[16px] h-[16px]' : 'w-[19px] h-[19px]'} shrink-0 transition-transform duration-150 ${
              likedByMe ? 'text-[#ef4444] scale-110' : 'text-[#4b5b6c]'
            }`}
          />
        </button>

        {/* Clickable count number inside the same unified pill */}
        {count > 0 && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setShowInspectModal(true);
            }}
            aria-label={`ดูรายชื่อผู้กดถูกใจ ${count} คน`}
            className={`${
              isSmall ? 'h-[34px] pl-1 pr-3 text-[12.5px]' : 'h-[40px] pl-1 pr-3.5 text-[13.5px]'
            } inline-flex items-center justify-center font-semibold hover:bg-black/[0.04] transition-colors active:scale-95 tabular-nums whitespace-nowrap shrink-0 cursor-pointer`}
          >
            <span>{count}</span>
          </button>
        )}
      </div>

      {/* Inspect Who Liked Modal (above SharedContentDetailView z-[92] and ProfilePreview z-[100]) */}
      {showInspectModal && (
        <ViewportPortal lockScroll>
          <div
            className="fixed inset-0 z-[115] bg-slate-900/40 backdrop-blur-[3px] flex items-center justify-center p-4 sm:p-6 overflow-y-auto"
            role="dialog"
            aria-modal="true"
            aria-label="รายชื่อผู้กดถูกใจ"
            onClick={() => setShowInspectModal(false)}
          >
            <div
              className="benchama-card animate-benchama-modal my-auto w-full max-w-[360px] max-h-[calc(100dvh-2rem)] flex flex-col p-5 sm:p-6"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between gap-2 mb-3 shrink-0">
                <h3 className="text-[18px] font-bold text-[#2b3036] inline-flex items-center gap-2">
                  <Heart weight="fill" className="w-[18px] h-[18px] text-[#ef4444]" />
                  <span>ถูกใจ ({count})</span>
                </h3>
                <button
                  type="button"
                  onClick={() => setShowInspectModal(false)}
                  aria-label="ปิดหน้าต่าง"
                  className="w-10 h-10 rounded-full flex items-center justify-center text-[#5f7690] hover:bg-slate-100 shrink-0 cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <ul className="overflow-y-auto divide-y divide-slate-100 -mx-1 px-1 flex-1 min-h-0">
                {visibleLikers.map((r) => {
                  const u = accountsMap.get(r.accountId);
                  const name = u?.profile.displayName || u?.handle || 'ผู้ใช้';
                  return (
                    <li key={r.accountId} className="py-2.5">
                      <button
                        type="button"
                        onClick={() => handleOpenUser(u ?? r.accountId)}
                        className="w-full flex items-center justify-between gap-3 text-left rounded-full hover:bg-slate-50 px-1.5 py-1 -mx-1.5 transition-colors cursor-pointer"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div className="w-9 h-9 rounded-full bg-[#e8edf2] border border-[#d3dce6] flex items-center justify-center overflow-hidden shrink-0">
                            {u?.profile.avatarDataUrl ? (
                              <img
                                src={u.profile.avatarDataUrl}
                                alt={name}
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              <User className="w-4 h-4 text-[#5c6d80]" />
                            )}
                          </div>
                          <div className="min-w-0">
                            <p className="text-[14.5px] font-semibold text-[#2b3036] flex items-center gap-1 min-w-0">
                              <span className="truncate">{name}</span>
                              <VerifiedBadge
                                handle={u?.handle}
                                className="w-[14px] h-[14px]"
                              />
                            </p>
                            {u?.handle && (
                              <p className="text-[12px] text-[#6d7e91] truncate">
                                @{u.handle}
                              </p>
                            )}
                          </div>
                        </div>
                        <Heart
                          weight="fill"
                          className="w-4 h-4 text-[#ef4444] shrink-0"
                        />
                      </button>
                    </li>
                  );
                })}
              </ul>

              {isCapped && (
                <p className="mt-3 pt-2.5 border-t border-slate-100 text-[12px] text-[#64748b] text-center shrink-0">
                  แสดงสูงสุด 5 คน (ผู้โพสต์เท่านั้นที่ดูทั้งหมดได้)
                </p>
              )}
            </div>
          </div>
        </ViewportPortal>
      )}
    </>
  );
}
