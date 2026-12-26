import { memo, useCallback, useDeferredValue, useEffect, useMemo, useState } from 'react';
import { ChevronRight, User, X } from './AppIcons';
import {
  formatClassLabel,
  formatRoomSyncCode,
  listAllAccounts,
  subscribeAccountsUpdated,
  type BenchamaAccount,
} from '../lib/benchamaAuth';
import { useAppLanguage } from '../lib/benchamaI18n';
import type { AttendanceRecord } from '../lib/benchamaData';
import { FixedHeaderFadeScrim } from './FixedHeaderFadeScrim';
import { useProfilePreview } from './ProfilePreviewContext';
import { PullToRefresh } from './PullToRefresh';
import { SearchUicon } from './Uicons';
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
}: SearchUsersTabProps) {
  const { openProfile } = useProfilePreview();
  const [query, setQuery] = useState('');
  const deferredQuery = useDeferredValue(query);
  const [accountsVersion, setAccountsVersion] = useState(0);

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

  const handleSelectUser = useCallback(
    (user: BenchamaAccount) => {
      openProfile(user);
    },
    [openProfile]
  );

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
      </div>
    </PullToRefresh>
  );
}
