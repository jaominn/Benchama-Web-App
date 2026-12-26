import { memo, useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { ChevronRight, Send, Share2, Star, User, X } from './AppIcons';
import {
  formatClassLabel,
  formatRoomSyncCode,
  isOfficialSystemAccount,
  listAllAccounts,
  subscribeAccountsUpdated,
  type BenchamaAccount,
} from '../lib/benchamaAuth';
import { useAppLanguage } from '../lib/benchamaI18n';
import type { AttendanceRecord } from '../lib/benchamaData';
import { DATA_EVENTS } from '../lib/benchamaEvents';
import {
  formatStarCooldown,
  getStarCooldownRemainingMs,
  giveProfileStar,
} from '../lib/benchamaStars';
import {
  resolveCardFoil,
  resolveCardStyle,
  resolveCardTexture,
} from '../lib/benchamaTheme';
import { ActivityOverviewCard } from './ActivityOverviewCard';
import { FixedHeaderFadeScrim } from './FixedHeaderFadeScrim';
import { PullToRefresh } from './PullToRefresh';
import { ShareCardView } from './ShareCardView';
import { StudentIdCard3D } from './StudentIdCard3D';
import { SearchUicon } from './Uicons';
import { UserPostsSection } from './UserPostsSection';
import { VerifiedBadge } from './VerifiedBadge';
import { ViewportPortal } from './ViewportPortal';

interface IndexedUser {
  user: BenchamaAccount;
  displayName: string;
  classLabel: string;
  searchIndex: string;
}

const UserSearchRow = memo(function UserSearchRow({
  item,
  isSelf,
  onSelect,
}: {
  item: IndexedUser;
  isSelf: boolean;
  onSelect: (user: BenchamaAccount) => void;
}) {
  const { user, displayName, classLabel } = item;
  return (
    <li className="min-w-0 animate-benchama-card">
      <button
        type="button"
        onClick={() => onSelect(user)}
        className="w-full rounded-[28px] bg-white px-5 py-4 flex items-center justify-between gap-3 shadow-[0_6px_18px_var(--app-card-shadow),0_2px_6px_rgba(15,23,42,0.045)] hover:bg-[#f6f9ff] hover:shadow-[0_10px_24px_var(--app-card-shadow),0_3px_10px_rgba(15,23,42,0.06)] active:scale-[0.985] transition-[transform,background-color,box-shadow] duration-200 text-left cursor-pointer"
      >
        <div className="flex items-center gap-3.5 min-w-0">
          <div className="w-12 h-12 rounded-full bg-[#eef5ff] border-2 border-[#c8dfff] flex items-center justify-center overflow-hidden shrink-0">
            {user.profile.avatarDataUrl ? (
              <img
                src={user.profile.avatarDataUrl}
                alt={displayName}
                loading="lazy"
                decoding="async"
                className="w-full h-full object-cover"
              />
            ) : (
              <User className="w-6 h-6 text-[#5a9fff]" />
            )}
          </div>
          <div className="min-w-0">
            <p className="text-[16px] font-semibold text-[#2b3036] flex items-center gap-1.5 min-w-0">
              <span className="truncate">{displayName}</span>
              <VerifiedBadge handle={user.handle} className="w-4 h-4" />
              {isSelf && (
                <span className="text-[13px] font-normal text-[#607286] shrink-0">
                  (คุณ)
                </span>
              )}
            </p>
            <p className="text-[13.5px] text-[#5f7690] truncate">
              @{user.handle}
              {classLabel ? ` · ${classLabel}` : ''}
            </p>
          </div>
        </div>
        <ChevronRight className="w-5 h-5 text-[#98a6b5] shrink-0" />
      </button>
    </li>
  );
});

interface SearchUsersTabProps {
  account: BenchamaAccount;
  todayRecord: AttendanceRecord | null;
  onTodayRecordChange?: (record: AttendanceRecord | null) => void;
  onOpenDm?: (peerAccountId: string) => void;
}

export function SearchUsersTab({
  account,
  todayRecord,
  onTodayRecordChange,
  onOpenDm,
}: SearchUsersTabProps) {
  const [query, setQuery] = useState('');
  const deferredQuery = useDeferredValue(query);
  const [selectedUserId, setSelectedUserId] = useState<string | null>(null);
  const [accountsVersion, setAccountsVersion] = useState(0);
  const [shareCardTarget, setShareCardTarget] = useState<BenchamaAccount | null>(null);

  useEffect(() => {
    return subscribeAccountsUpdated(() => {
      setAccountsVersion((v) => v + 1);
    });
  }, []);

  const indexedUsers = useMemo<IndexedUser[]>(() => {
    void accountsVersion;
    const list = listAllAccounts().sort((a, b) => {
      if (a.id === account.id) return -1;
      if (b.id === account.id) return 1;
      const nameA = (a.profile.displayName || a.handle).toLowerCase();
      const nameB = (b.profile.displayName || b.handle).toLowerCase();
      return nameA.localeCompare(nameB, 'th');
    });

    return list.map((user) => {
      const displayName = user.profile.displayName || user.handle;
      const classLabel = formatClassLabel(user.profile, user.handle);
      const syncCode = formatRoomSyncCode(user.profile, user.handle);
      const searchIndex = [
        displayName,
        user.handle,
        classLabel,
        syncCode,
        user.profile.gradeLevel ?? '',
        user.profile.room ?? '',
        user.profile.bio ?? '',
      ]
        .join('\n')
        .toLowerCase();
      return { user, displayName, classLabel, searchIndex };
    });
  }, [account.id, accountsVersion]);

  const filteredUsers = useMemo(() => {
    const q = deferredQuery.trim().toLowerCase().replace(/^@+/, '');
    if (!q) return indexedUsers;
    return indexedUsers.filter((item) => item.searchIndex.includes(q));
  }, [indexedUsers, deferredQuery]);

  const selectedUser = useMemo(() => {
    if (!selectedUserId) return null;
    if (selectedUserId === account.id) return account;
    return indexedUsers.find((item) => item.user.id === selectedUserId)?.user ?? null;
  }, [selectedUserId, account, indexedUsers]);

  const handleSelectUser = useCallback((user: BenchamaAccount) => {
    setSelectedUserId(user.id);
  }, []);

  const setSelectedUser = useCallback((next: BenchamaAccount | null) => {
    setSelectedUserId(next ? next.id : null);
  }, []);

  const { t } = useAppLanguage();
  const handleSearchRefresh = useCallback(() => {
    setAccountsVersion((v) => v + 1);
  }, []);

  return (
    <PullToRefresh onRefresh={handleSearchRefresh}>
      {/* Fixed header & search bar matching other tabs */}
      <ViewportPortal>
        <header
          className="fixed top-0 inset-x-0 z-20 pointer-events-none px-5 sm:px-6 md:px-8"
          style={{ paddingTop: 'calc(env(safe-area-inset-top, 0px) + 0.75rem)' }}
        >
          <FixedHeaderFadeScrim height="10.25rem" />
          <div className="relative z-10 w-full max-w-[440px] md:max-w-[880px] lg:max-w-[1000px] mx-auto">
            <div className="mb-3 [text-shadow:0_1px_12px_rgba(255,255,255,0.92)]">
              <h1 className="text-[28px] sm:text-[32px] leading-tight font-bold tracking-[-0.02em] text-[#222831]">
                {t('ค้นหาผู้ใช้', 'Search Users')}
              </h1>
              <p className="mt-0.5 text-[14px] text-[#5c6d80] tabular-nums">
                {t(`พบทั้งหมด ${filteredUsers.length} บัญชี`, `${filteredUsers.length} accounts found`)}
              </p>
            </div>

            {/* Search Input */}
            <div className="relative pointer-events-auto">
              <SearchUicon className="w-[19px] h-[19px] text-[#6d7e91] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={t('ค้นหาชื่อ, @username หรือคำอธิบาย', 'Search name, @username, or bio')}
                aria-label={t('ค้นหาผู้ใช้', 'Search users')}
                className="w-full h-[50px] pl-12 pr-11 rounded-full bg-white text-[15px] text-[#24292f] placeholder:text-[#8492a2] shadow-[0_10px_28px_rgba(34,102,184,0.11),0_2px_8px_rgba(15,23,42,0.05)] focus:outline-none focus:ring-[2.5px] focus:ring-[#1477ff]/35"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  aria-label="ล้างคำค้นหา"
                  className="w-9 h-9 rounded-full flex items-center justify-center text-[#6d7e91] hover:text-[#313538] hover:bg-slate-100 absolute right-2 top-1/2 -translate-y-1/2 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>
        </header>
      </ViewportPortal>

      <div
        className="w-full max-w-[440px] md:max-w-[880px] lg:max-w-[1000px] mx-auto px-5 sm:px-6 md:px-8 pb-28"
        style={{ paddingTop: 'calc(env(safe-area-inset-top, 0px) + 9.25rem)' }}
      >
        {/* User list (2-column left/right cards on iPad & desktop) */}
        <section aria-label="รายชื่อผู้ใช้">
          {filteredUsers.length === 0 ? (
            <div className="benchama-card animate-benchama-card px-6 py-10 text-center">
              <p className="text-[16px] font-semibold text-[#313538]">
                ไม่พบผู้ใช้ที่ค้นหา
              </p>
              <p className="mt-1 text-[14px] text-[#607286]">
                ลองเปลี่ยนคำค้นหาด้วยชื่อที่แสดงหรือ @username
              </p>
            </div>
          ) : (
            <ul className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {filteredUsers.map((item) => (
                <UserSearchRow
                  key={item.user.id}
                  item={item}
                  isSelf={item.user.id === account.id}
                  onSelect={handleSelectUser}
                />
              ))}
            </ul>
          )}
        </section>

        {/* User 3D BenchamaID Preview Modal */}
        {selectedUser && (
          <ViewportPortal lockScroll>
            <div
              className="fixed inset-0 z-50 bg-slate-900/35 backdrop-blur-[3px] overflow-y-auto overflow-x-hidden overscroll-y-contain touch-pan-y"
              role="dialog"
              aria-modal="true"
              aria-label="การ์ด BenchamaID ของผู้ใช้"
              onClick={() => setSelectedUser(null)}
            >
              <div className="min-h-full w-full flex flex-col items-center justify-start sm:justify-center p-4 sm:p-6">
                <div
                  className="my-auto w-full max-w-[440px] min-w-0 py-1 pb-8 animate-benchama-modal"
                  onClick={(e) => e.stopPropagation()}
                >
                  <div className="sticky top-2 z-30 flex justify-end mb-3 pointer-events-none">
                    <button
                      type="button"
                      onClick={() => setSelectedUser(null)}
                      aria-label="ปิดหน้าต่าง"
                      className="pointer-events-auto w-[48px] h-[48px] rounded-full bg-white/95 hover:bg-white shadow-[0_6px_18px_rgba(15,23,42,0.12)] flex items-center justify-center text-[#313538] cursor-pointer active:scale-[0.94] transition-all"
                    >
                      <X className="w-5 h-5" strokeWidth={2.3} />
                    </button>
                  </div>
                  <StudentIdCard3D
                    account={selectedUser}
                    foilId={resolveCardFoil(selectedUser.profile.cardFoil)}
                    textureId={resolveCardTexture(selectedUser.profile.cardTexture)}
                    cardStyle={resolveCardStyle(selectedUser.profile.cardStyle)}
                  />
                  {selectedUser.id !== account.id ? (
                    isOfficialSystemAccount(selectedUser.handle) ? (
                      <div className="mt-3">
                        <button
                          type="button"
                          onClick={() => setShareCardTarget(selectedUser)}
                          className="w-full h-[48px] px-5 rounded-full bg-white hover:bg-[#f0f7ff] text-[#1f2937] shadow-[0_8px_24px_rgba(34,102,184,0.08),0_2px_8px_rgba(15,23,42,0.04)] flex items-center justify-center gap-2 text-[14.5px] font-bold active:scale-[0.98] transition-all cursor-pointer"
                        >
                          <Share2
                            className="w-[17px] h-[17px] text-[var(--app-accent)] shrink-0"
                            strokeWidth={2.2}
                          />
                          <span>แชร์โปรไฟล์</span>
                        </button>
                      </div>
                    ) : (
                      <div className="mt-3 space-y-2.5">
                        <div className="grid grid-cols-2 gap-2.5">
                          <GiveStarBar
                            fromAccountId={account.id}
                            targetAccountId={selectedUser.id}
                          />
                          <button
                            type="button"
                            onClick={() => {
                              const targetId = selectedUser.id;
                              setSelectedUser(null);
                              onOpenDm?.(targetId);
                            }}
                            className="w-full h-[48px] px-4 rounded-full bg-white hover:bg-[#f0f7ff] text-[#1f2937] shadow-[0_8px_24px_rgba(34,102,184,0.08),0_2px_8px_rgba(15,23,42,0.04)] flex items-center justify-center gap-2 text-[14.5px] font-bold active:scale-[0.97] transition-all cursor-pointer"
                          >
                            <Send
                              className="w-[17px] h-[17px] text-[var(--app-accent)] shrink-0 -translate-x-[0.5px]"
                              strokeWidth={2.2}
                            />
                            <span>ส่งข้อความ</span>
                          </button>
                        </div>
                        <button
                          type="button"
                          onClick={() => setShareCardTarget(selectedUser)}
                          className="w-full h-[48px] px-4 rounded-full bg-white hover:bg-[#f0f7ff] text-[#1f2937] shadow-[0_8px_24px_rgba(34,102,184,0.08),0_2px_8px_rgba(15,23,42,0.04)] flex items-center justify-center gap-2 text-[14.5px] font-semibold active:scale-[0.98] transition-all cursor-pointer"
                        >
                          <Share2
                            className="w-[16px] h-[16px] text-[var(--app-accent)] shrink-0"
                            strokeWidth={2.2}
                          />
                          <span>แชร์โปรไฟล์</span>
                        </button>
                      </div>
                    )
                  ) : (
                    <div className="mt-3">
                      <button
                        type="button"
                        onClick={() => setShareCardTarget(selectedUser)}
                        className="w-full h-[48px] px-4 rounded-full bg-white hover:bg-[#f0f7ff] text-[#1f2937] shadow-[0_8px_24px_rgba(34,102,184,0.08),0_2px_8px_rgba(15,23,42,0.04)] flex items-center justify-center gap-2 text-[14.5px] font-semibold active:scale-[0.98] transition-all cursor-pointer"
                      >
                        <Share2
                          className="w-[16px] h-[16px] text-[var(--app-accent)] shrink-0"
                          strokeWidth={2.2}
                        />
                        <span>แชร์โปรไฟล์</span>
                      </button>
                    </div>
                  )}
                  {!isOfficialSystemAccount(selectedUser.handle) && (
                    <ActivityOverviewCard
                      account={selectedUser}
                      isOwner={selectedUser.id === account.id}
                      viewerAccount={account}
                      compactMobile
                      onDataChanged={
                        selectedUser.id === account.id ? onTodayRecordChange : undefined
                      }
                      refreshSignal={
                        selectedUser.id === account.id ? todayRecord?.updatedAt : undefined
                      }
                    />
                  )}
                  <UserPostsSection
                    targetAccount={selectedUser}
                    viewerAccount={account}
                  />
                </div>
              </div>
            </div>
          </ViewportPortal>
        )}

        {shareCardTarget && (
          <ShareCardView
            account={shareCardTarget}
            viewerAccount={account}
            todayRecord={shareCardTarget.id === account.id ? todayRecord : undefined}
            onClose={() => setShareCardTarget(null)}
            onOpenDm={
              onOpenDm
                ? (peerId) => {
                    setShareCardTarget(null);
                    setSelectedUser(null);
                    onOpenDm(peerId);
                  }
                : undefined
            }
          />
        )}

      </div>
    </PullToRefresh>
  );
}

function GiveStarBar({
  fromAccountId,
  targetAccountId,
}: {
  fromAccountId: string;
  targetAccountId: string;
}) {
  const [remainingMs, setRemainingMs] = useState<number>(() =>
    getStarCooldownRemainingMs(fromAccountId, targetAccountId)
  );
  const [popping, setPopping] = useState(false);
  const busyRef = useRef(false);

  useEffect(() => {
    const sync = () => {
      setRemainingMs(getStarCooldownRemainingMs(fromAccountId, targetAccountId));
    };
    sync();
    window.addEventListener(DATA_EVENTS.profileStars, sync);
    return () => {
      window.removeEventListener(DATA_EVENTS.profileStars, sync);
    };
  }, [fromAccountId, targetAccountId]);

  useEffect(() => {
    if (remainingMs <= 0) return;
    const timer = window.setInterval(() => {
      const next = getStarCooldownRemainingMs(fromAccountId, targetAccountId);
      setRemainingMs(next);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [remainingMs > 0, fromAccountId, targetAccountId]);

  const isCoolingDown = remainingMs > 0;

  const handleGiveStar = async () => {
    if (busyRef.current || isCoolingDown) return;
    busyRef.current = true;
    try {
      const res = await giveProfileStar(fromAccountId, targetAccountId);
      setRemainingMs(res.remainingMs);
      if (res.ok) {
        setPopping(true);
        window.setTimeout(() => setPopping(false), 380);
      }
    } finally {
      busyRef.current = false;
    }
  };

  return (
    <button
      type="button"
      onClick={() => void handleGiveStar()}
      disabled={isCoolingDown}
      className={`w-full h-[48px] px-4 rounded-full shadow-[0_8px_24px_rgba(34,102,184,0.08),0_2px_8px_rgba(15,23,42,0.04)] flex items-center justify-center gap-1.5 text-[14.5px] font-bold transition-all ${
        isCoolingDown
          ? 'bg-white/75 text-[#7c8c9e] cursor-not-allowed'
          : 'bg-white hover:bg-[#fffdf0] text-[#1f2937] active:scale-[0.97] cursor-pointer'
      }`}
    >
      <Star
        className={`w-[19px] h-[19px] shrink-0 transition-transform duration-300 ${
          popping ? 'scale-125' : 'scale-100'
        } ${isCoolingDown ? 'opacity-45' : ''}`}
        fill="#facc15"
        stroke="none"
      />
      <span>ให้ดาว</span>
      {isCoolingDown && (
        <span className="text-[12px] font-semibold text-[#8492a2] tabular-nums">
          {formatStarCooldown(remainingMs)}
        </span>
      )}
    </button>
  );
}
