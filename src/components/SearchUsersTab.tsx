import { useEffect, useMemo, useState } from 'react';
import { ChevronRight, User, X } from 'lucide-react';
import {
  formatClassLabel,
  formatRoomSyncCode,
  listAllAccounts,
  subscribeAccountsUpdated,
  type BenchamaAccount,
} from '../lib/benchamaAuth';
import type { AttendanceRecord } from '../lib/benchamaData';
import {
  resolveCardFoil,
  resolveCardStyle,
  resolveCardTexture,
} from '../lib/benchamaTheme';
import { ActivityOverviewCard } from './ActivityOverviewCard';
import { PullToRefresh } from './PullToRefresh';
import { StudentIdCard3D } from './StudentIdCard3D';
import { SearchUicon } from './Uicons';
import { UserPostsSection } from './UserPostsSection';
import { ViewportPortal } from './ViewportPortal';

interface SearchUsersTabProps {
  account: BenchamaAccount;
  todayRecord: AttendanceRecord | null;
  onTodayRecordChange?: (record: AttendanceRecord | null) => void;
}

export function SearchUsersTab({
  account,
  todayRecord,
  onTodayRecordChange,
}: SearchUsersTabProps) {
  const [query, setQuery] = useState('');
  const [selectedUser, setSelectedUser] = useState<BenchamaAccount | null>(null);
  const [accountsVersion, setAccountsVersion] = useState(0);

  useEffect(() => {
    return subscribeAccountsUpdated(() => {
      setAccountsVersion((v) => v + 1);
    });
  }, []);

  const allUsers = useMemo(() => {
    const list = listAllAccounts();
    return list.sort((a, b) => {
      if (a.id === account.id) return -1;
      if (b.id === account.id) return 1;
      const nameA = (a.profile.displayName || a.handle).toLowerCase();
      const nameB = (b.profile.displayName || b.handle).toLowerCase();
      return nameA.localeCompare(nameB, 'th');
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [account, accountsVersion]);

  const filteredUsers = useMemo(() => {
    const q = query.trim().toLowerCase().replace(/^@+/, '');
    if (!q) return allUsers;
    return allUsers.filter((u) => {
      const dn = (u.profile.displayName || '').toLowerCase();
      const handle = u.handle.toLowerCase();
      const cls = formatClassLabel(u.profile).toLowerCase();
      const syncCode = formatRoomSyncCode(u.profile).toLowerCase();
      const grade = (u.profile.gradeLevel || '').toLowerCase();
      const rm = (u.profile.room || '').toLowerCase();
      const uBio = (u.profile.bio || '').toLowerCase();
      return (
        dn.includes(q) ||
        handle.includes(q) ||
        cls.includes(q) ||
        syncCode.includes(q) ||
        grade.includes(q) ||
        rm.includes(q) ||
        uBio.includes(q)
      );
    });
  }, [allUsers, query]);

  const handleSearchRefresh = () => {
    setAccountsVersion((v) => v + 1);
  };

  return (
    <PullToRefresh onRefresh={handleSearchRefresh}>
      <div className="w-full max-w-[440px] md:max-w-[880px] lg:max-w-[1000px] mx-auto px-5 sm:px-6 md:px-8 pt-10 sm:pt-12 md:pt-14 pb-28">
        <header className="mb-5">
          <h1 className="text-[28px] sm:text-[32px] leading-tight font-bold tracking-[-0.02em] text-[#222831]">
            ค้นหาผู้ใช้
          </h1>
          <p className="mt-0.5 text-[14px] text-[#5c6d80] tabular-nums">
            พบทั้งหมด {filteredUsers.length} บัญชี
          </p>
        </header>

        {/* Search Input with rounded UIcons-style Search icon */}
        <div className="relative mb-5">
          <SearchUicon className="w-[19px] h-[19px] text-[#6d7e91] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="ค้นหาชื่อ, @username หรือคำอธิบาย"
            aria-label="ค้นหาผู้ใช้"
            className="w-full h-[50px] pl-12 pr-11 rounded-full bg-white text-[15px] text-[#24292f] placeholder:text-[#8492a2] shadow-[0_8px_28px_rgba(34,102,184,0.08),0_2px_8px_rgba(15,23,42,0.04)] focus:outline-none focus:ring-[2.5px] focus:ring-[#1477ff]/35"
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
            <ul className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {filteredUsers.map((user) => {
                const name = user.profile.displayName || user.handle;
                const isSelf = user.id === account.id;
                return (
                  <li key={user.id} className="min-w-0">
                    <button
                      type="button"
                      onClick={() => setSelectedUser(user)}
                      className="benchama-card w-full px-5 py-4 flex items-center justify-between gap-3 hover:bg-[#f6f9ff] active:scale-[0.99] transition-all text-left cursor-pointer"
                    >
                      <div className="flex items-center gap-3.5 min-w-0">
                        <div className="w-12 h-12 rounded-full bg-[#eef5ff] border-2 border-[#c8dfff] flex items-center justify-center overflow-hidden shrink-0">
                          {user.profile.avatarDataUrl ? (
                            <img
                              src={user.profile.avatarDataUrl}
                              alt={name}
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <User className="w-6 h-6 text-[#5a9fff]" />
                          )}
                        </div>
                        <div className="min-w-0">
                          <p className="text-[16px] font-semibold text-[#2b3036] truncate">
                            {name}
                            {isSelf && (
                              <span className="text-[13px] font-normal text-[#607286]">
                                {' '}
                                (คุณ)
                              </span>
                            )}
                          </p>
                          <p className="text-[13.5px] text-[#5f7690] truncate">
                            @{user.handle}
                            {formatClassLabel(user.profile)
                              ? ` · ${formatClassLabel(user.profile)}`
                              : ''}
                          </p>
                        </div>
                      </div>
                      <ChevronRight className="w-5 h-5 text-[#98a6b5] shrink-0" />
                    </button>
                  </li>
                );
              })}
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
                      className="pointer-events-auto w-10 h-10 rounded-full bg-white/95 hover:bg-white shadow-md flex items-center justify-center text-[#313538] cursor-pointer active:scale-[0.95] transition-transform"
                    >
                      <X className="w-5 h-5" />
                    </button>
                  </div>
                  <StudentIdCard3D
                    account={selectedUser}
                    foilId={resolveCardFoil(selectedUser.profile.cardFoil)}
                    textureId={resolveCardTexture(selectedUser.profile.cardTexture)}
                    cardStyle={resolveCardStyle(selectedUser.profile.cardStyle)}
                  />
                  <ActivityOverviewCard
                    account={selectedUser}
                    isOwner={selectedUser.id === account.id}
                    onDataChanged={
                      selectedUser.id === account.id ? onTodayRecordChange : undefined
                    }
                    refreshSignal={
                      selectedUser.id === account.id ? todayRecord?.updatedAt : undefined
                    }
                  />
                  <UserPostsSection
                    targetAccount={selectedUser}
                    viewerAccount={account}
                  />
                </div>
              </div>
            </div>
          </ViewportPortal>
        )}
      </div>
    </PullToRefresh>
  );
}
