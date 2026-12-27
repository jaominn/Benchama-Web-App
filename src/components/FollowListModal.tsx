import { useEffect, useMemo, useState } from 'react';
import { User, X } from './AppIcons';
import {
  formatClassLabel,
  listAllAccounts,
  subscribeAccountsUpdated,
  type BenchamaAccount,
} from '../lib/benchamaAuth';
import { DATA_EVENTS } from '../lib/benchamaEvents';
import {
  followUser,
  getFollowersList,
  getFollowingList,
  isBlockedByMe,
  isBlockedByTarget,
  isFollowing,
  unfollowUser,
} from '../lib/benchamaSocial';
import { SpringSegmentedTabs } from './SpringSegmentedTabs';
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

export function FollowListModal({
  targetAccount,
  viewerAccount,
  initialMode,
  onSelectUser,
  onClose,
}: FollowListModalProps) {
  const [mode, setMode] = useState<FollowListMode>(initialMode);
  const [version, setVersion] = useState(0);

  useEffect(() => {
    setMode(initialMode);
  }, [initialMode, targetAccount.id]);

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

  const { followers, following } = useMemo(() => {
    void version;
    const accountsById = new Map<string, BenchamaAccount>();
    for (const acc of listAllAccounts()) {
      accountsById.set(acc.id, acc);
    }

    const resolveList = (ids: string[]) => {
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
      followers: resolveList(getFollowersList(targetAccount.id).map((e) => e.followerId)),
      following: resolveList(getFollowingList(targetAccount.id).map((e) => e.followingId)),
    };
  }, [targetAccount.id, viewerAccount.id, version]);

  const activeList = mode === 'followers' ? followers : following;

  return (
    <ViewportPortal lockScroll>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={mode === 'followers' ? 'รายชื่อผู้ติดตาม' : 'รายชื่อกำลังติดตาม'}
        onClick={onClose}
        className="animate-benchama-backdrop fixed inset-0 z-[108] bg-slate-900/42 backdrop-blur-[4px] flex items-end sm:items-center justify-center sm:p-5"
      >
        <div
          onClick={(e) => e.stopPropagation()}
          className="animate-benchama-sheet sm:animate-benchama-modal w-full max-w-[420px] max-h-[78dvh] rounded-t-[28px] sm:rounded-[28px] bg-white shadow-[0_24px_64px_rgba(15,23,42,0.22)] flex flex-col overflow-hidden"
          style={{ paddingBottom: 'env(safe-area-inset-bottom, 0px)' }}
        >
          <div className="sm:hidden pt-2.5 pb-0.5 flex justify-center shrink-0">
            <span className="w-10 h-1 rounded-full bg-slate-200" />
          </div>

          <div className="px-5 pt-3 sm:pt-5 pb-3 space-y-3 shrink-0 border-b border-slate-100">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <h3 className="text-[17px] font-bold text-[#1e293b] truncate flex items-center gap-1">
                  <span className="truncate">{targetAccount.profile.displayName || targetAccount.handle}</span>
                  <VerifiedBadge handle={targetAccount.handle} className="w-4 h-4 shrink-0" />
                </h3>
                <p className="text-[12.5px] text-[#64748b] truncate">@{targetAccount.handle}</p>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="ปิดหน้าต่าง"
                className="w-10 h-10 rounded-full hover:bg-slate-100 text-[#64748b] flex items-center justify-center cursor-pointer benchama-press shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <SpringSegmentedTabs
              layout="grid"
              size="sm"
              tone="solid"
              ariaLabel="สลับดูผู้ติดตามและกำลังติดตาม"
              value={mode}
              onChange={setMode}
              items={[
                { id: 'followers', label: 'ผู้ติดตาม', count: followers.length },
                { id: 'following', label: 'กำลังติดตาม', count: following.length },
              ]}
            />
          </div>

          <div
            key={mode}
            className="flex-1 overflow-y-auto px-4 py-3 space-y-1.5 animate-benchama-tab-panel"
          >
            {activeList.length === 0 ? (
              <div className="py-12 text-center space-y-2">
                <span className="w-12 h-12 rounded-full bg-[#f1f5f9] text-[#94a3b8] flex items-center justify-center mx-auto">
                  <User className="w-6 h-6" />
                </span>
                <p className="text-[14px] font-semibold text-[#64748b]">
                  {mode === 'followers'
                    ? 'ยังไม่มีผู้ติดตาม'
                    : 'ยังไม่ได้ติดตามใคร'}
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
                    className="flex items-center gap-3 p-2.5 rounded-[18px] hover:bg-[#f4f8ff] transition-colors"
                  >
                    <button
                      type="button"
                      onClick={() => onSelectUser(user)}
                      className="flex-1 min-w-0 flex items-center gap-3 text-left cursor-pointer"
                    >
                      <div className="w-11 h-11 rounded-full bg-[#eef5ff] border border-[#d6e6ff] overflow-hidden flex items-center justify-center shrink-0">
                        {user.profile.avatarDataUrl ? (
                          <img
                            src={user.profile.avatarDataUrl}
                            alt={user.profile.displayName || user.handle}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <User className="w-5 h-5 text-[#5a9fff]" />
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-[14.5px] font-bold text-[#1e293b] truncate flex items-center gap-1">
                          <span className="truncate">{user.profile.displayName || user.handle}</span>
                          <VerifiedBadge handle={user.handle} className="w-3.5 h-3.5 shrink-0" />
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
                        className={`h-9 px-3.5 rounded-full text-[12.5px] font-bold shrink-0 cursor-pointer benchama-press ${
                          iFollow
                            ? 'bg-[#e8edf5] text-[#1e293b]'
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
