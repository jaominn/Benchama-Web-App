import { useEffect, useMemo, useState } from 'react';
import { ChevronLeft, User } from './AppIcons';
import {
  formatClassLabel,
  listAllAccounts,
  subscribeAccountsUpdated,
  type BenchamaAccount,
} from '../lib/benchamaAuth';
import { DATA_EVENTS } from '../lib/benchamaEvents';
import { useAppLanguage } from '../lib/benchamaI18n';
import { useAnimatedClose } from '../lib/useAnimatedClose';
import {
  followUser,
  getFollowersList,
  getFollowingList,
  isBlockedByMe,
  isBlockedByTarget,
  isFollowing,
  unfollowUser,
} from '../lib/benchamaSocial';
import { VerifiedBadge } from './VerifiedBadge';
import { ViewportPortal } from './ViewportPortal';

export type FollowListMode = 'followers' | 'following';

interface FollowListModalProps {
  targetAccount: BenchamaAccount;
  viewerAccount: BenchamaAccount;
  initialMode: FollowListMode;
  onSelectUser: (account: BenchamaAccount) => void;
  onClose: () => void;
}

/**
 * Full-screen dedicated page for either Followers or Following (no tabs, no sheet modal).
 */
export function FollowListModal({
  targetAccount,
  viewerAccount,
  initialMode,
  onSelectUser,
  onClose,
}: FollowListModalProps) {
  const { t } = useAppLanguage();
  const { isClosing, triggerClose } = useAnimatedClose(onClose);
  const [mode, setMode] = useState<FollowListMode>(initialMode);
  const [version, setVersion] = useState(0);

  useEffect(() => {
    setMode(initialMode);
  }, [initialMode]);

  useEffect(() => {
    const bump = () => setVersion((v) => v + 1);
    const unsubAcc = subscribeAccountsUpdated(bump);
    window.addEventListener(DATA_EVENTS.follows, bump);
    window.addEventListener(DATA_EVENTS.blocks, bump);
    return () => {
      unsubAcc();
      window.removeEventListener(DATA_EVENTS.follows, bump);
      window.removeEventListener(DATA_EVENTS.blocks, bump);
    };
  }, []);

  const { followersList, followingList } = useMemo(() => {
    void version;
    const accountsById = new Map<string, BenchamaAccount>();
    for (const acc of listAllAccounts()) {
      accountsById.set(acc.id, acc);
    }

    const resolveIds = (ids: string[]) => {
      const seen = new Set<string>();
      const out: BenchamaAccount[] = [];
      for (const id of ids) {
        if (seen.has(id)) continue;
        seen.add(id);
        const acc = accountsById.get(id);
        if (!acc || acc.deletedAt) continue;
        if (isBlockedByMe(viewerAccount.id, acc.id) || isBlockedByTarget(viewerAccount.id, acc.id)) {
          continue;
        }
        out.push(acc);
      }
      return out;
    };

    return {
      followersList: resolveIds(getFollowersList(targetAccount.id).map((e) => e.followerId)),
      followingList: resolveIds(getFollowingList(targetAccount.id).map((e) => e.followingId)),
    };
  }, [targetAccount.id, viewerAccount.id, version]);

  const activeList = mode === 'followers' ? followersList : followingList;

  const pageTitle =
    mode === 'followers'
      ? t('ผู้ติดตาม', 'Followers')
      : t('กำลังติดตาม', 'Following');

  return (
    <ViewportPortal lockScroll>
      <div
        role="region"
        aria-label={
          mode === 'followers'
            ? t('หน้าผู้ติดตาม', 'Followers page')
            : t('หน้ากำลังติดตาม', 'Following page')
        }
        className={`fixed inset-0 z-[108] benchama-backdrop flex flex-col ${
          isClosing ? 'animate-benchama-slide-right-exit' : 'animate-benchama-slide-right'
        }`}
      >
        <header
          className="px-4 sm:px-6 pb-3 shrink-0"
          style={{ paddingTop: 'calc(env(safe-area-inset-top, 0px) + 0.75rem)' }}
        >
          <div className="max-w-[680px] mx-auto space-y-3">
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={triggerClose}
                aria-label={t('ย้อนกลับ', 'Back')}
                className="w-[48px] h-[48px] benchama-capsule flex items-center justify-center text-[#1e293b] cursor-pointer shrink-0"
              >
                <ChevronLeft className="w-6 h-6" />
              </button>
              <div className="text-center min-w-0">
                <h1 className="text-[18.5px] font-bold text-[#1e293b] truncate leading-tight">
                  {pageTitle}
                </h1>
                <p className="text-[12px] text-[#5f7690] truncate tabular-nums">
                  @{targetAccount.handle} · {t(`${activeList.length} คน`, `${activeList.length}`)}
                </p>
              </div>
              <div className="w-[48px] h-[48px] shrink-0" aria-hidden="true" />
            </div>

            {/* Sliding segmented tab switcher */}
            <div
              role="tablist"
              aria-label={t('สลับดูผู้ติดตามและกำลังติดตาม', 'Switch followers and following')}
              className="relative grid grid-cols-2 p-1 rounded-full bg-white/80 shadow-[0_6px_20px_-8px_rgba(15,23,42,0.12)] ring-1 ring-white/90"
            >
              <span
                aria-hidden="true"
                className={`benchama-spring-pill absolute top-1 bottom-1 left-1 w-[calc(50%-4px)] rounded-full bg-[var(--app-accent)] shadow-[0_6px_16px_-4px_var(--app-accent-shadow)] ${
                  mode === 'following' ? 'translate-x-full' : 'translate-x-0'
                }`}
              />
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'followers'}
                onClick={() => setMode('followers')}
                className={`relative z-10 h-10 rounded-full text-[13.5px] font-bold transition-colors cursor-pointer tabular-nums ${
                  mode === 'followers' ? 'text-white' : 'text-[#475569] hover:text-[#1e293b]'
                }`}
              >
                {t(`ผู้ติดตาม (${followersList.length})`, `Followers (${followersList.length})`)}
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'following'}
                onClick={() => setMode('following')}
                className={`relative z-10 h-10 rounded-full text-[13.5px] font-bold transition-colors cursor-pointer tabular-nums ${
                  mode === 'following' ? 'text-white' : 'text-[#475569] hover:text-[#1e293b]'
                }`}
              >
                {t(`กำลังติดตาม (${followingList.length})`, `Following (${followingList.length})`)}
              </button>
            </div>
          </div>
        </header>

        <div
          className="flex-1 overflow-y-auto px-4 sm:px-6 pt-2 pb-20 benchama-edge-fade-y"
          style={{ paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 4rem)' }}
        >
          <div className="max-w-[680px] mx-auto space-y-2.5 benchama-stagger">
            {activeList.length === 0 ? (
              <div className="min-h-[48vh] flex flex-col items-center justify-center text-center space-y-2.5">
                <span className="w-14 h-14 rounded-full bg-white shadow-[0_6px_20px_rgba(15,23,42,0.06)] text-[#94a3b8] flex items-center justify-center">
                  <User className="w-7 h-7" />
                </span>
                <p className="text-[15.5px] font-semibold text-[#475569]">
                  {mode === 'followers' ? 'ยังไม่มีผู้ติดตาม' : 'ยังไม่ได้ติดตามใคร'}
                </p>
                <p className="text-[13px] text-[#7c8c9e]">
                  @{targetAccount.handle}
                </p>
              </div>
            ) : (
              activeList.map((user) => {
                const isSelf = user.id === viewerAccount.id;
                const iFollow = !isSelf && isFollowing(viewerAccount.id, user.id);
                const cls = formatClassLabel(user.profile, user.handle);
                return (
                  <div
                    key={user.id}
                    className="benchama-capsule animate-benchama-card pl-[10px] pr-3.5 py-[10px] flex items-center gap-3"
                  >
                    <button
                      type="button"
                      onClick={() => onSelectUser(user)}
                      className="flex-1 min-w-0 flex items-center gap-3 text-left cursor-pointer"
                    >
                      <div className="w-12 h-12 rounded-full bg-[#f5f6f8] border border-[#e6eaef] overflow-hidden flex items-center justify-center shrink-0">
                        {user.profile.avatarDataUrl ? (
                          <img
                            src={user.profile.avatarDataUrl}
                            alt={user.profile.displayName || user.handle}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <User className="w-5 h-5 text-[#64748b]" />
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-[15px] font-bold text-[#1e293b] truncate flex items-center gap-1">
                          <span className="truncate">{user.profile.displayName || user.handle}</span>
                          <VerifiedBadge handle={user.handle} className="w-4 h-4 shrink-0" />
                        </p>
                        <p className="text-[12.5px] text-[#64748b] truncate">
                          @{user.handle}
                          {cls ? ` · ${cls}` : ''}
                        </p>
                      </div>
                    </button>

                    {!isSelf && (
                      <button
                        type="button"
                        onClick={() =>
                          iFollow
                            ? unfollowUser(viewerAccount.id, user.id)
                            : followUser(viewerAccount.id, user.id)
                        }
                        className={`h-10 px-4 rounded-full text-[13px] font-bold shrink-0 cursor-pointer benchama-press ${
                          iFollow
                            ? 'bg-white hover:bg-[#f0f7ff] text-[#1e293b] border border-slate-200/80 shadow-xs'
                            : 'bg-[var(--app-accent)] text-white shadow-xs'
                        }`}
                      >
                        {iFollow ? 'กำลังติดตาม' : 'ติดตาม'}
                      </button>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>
    </ViewportPortal>
  );
}
