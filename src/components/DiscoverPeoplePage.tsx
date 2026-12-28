import { useEffect, useMemo, useState } from 'react';
import { ChevronLeft, Send, User, X } from './AppIcons';
import {
  formatClassLabel,
  listAllAccounts,
  resolveAccountBadge,
  subscribeAccountsUpdated,
  type BenchamaAccount,
} from '../lib/benchamaAuth';
import { useAppLanguage } from '../lib/benchamaI18n';
import {
  followUser,
  isBlockedByMe,
  isBlockedByTarget,
  isFollowing,
  unfollowUser,
} from '../lib/benchamaSocial';
import { useAnimatedClose } from '../lib/useAnimatedClose';
import { DATA_EVENTS } from '../lib/benchamaEvents';
import { useProfilePreview } from './ProfilePreviewContext';
import { SearchUicon } from './Uicons';
import { VerifiedBadge } from './VerifiedBadge';
import { ViewportPortal } from './ViewportPortal';

interface DiscoverPeoplePageProps {
  account: BenchamaAccount;
  onBack: () => void;
  onStartChat: (peerAccountId: string) => void;
}

export function DiscoverPeoplePage({
  account,
  onBack,
  onStartChat,
}: DiscoverPeoplePageProps) {
  const { t } = useAppLanguage();
  const { openProfile } = useProfilePreview();
  const { isClosing, triggerClose } = useAnimatedClose(onBack);
  const [query, setQuery] = useState('');
  const [accountsVersion, setAccountsVersion] = useState(0);
  const [socialVersion, setSocialVersion] = useState(0);

  useEffect(() => {
    const unsub = subscribeAccountsUpdated(() => setAccountsVersion((v) => v + 1));
    const onSocial = () => setSocialVersion((v) => v + 1);
    window.addEventListener(DATA_EVENTS.follows, onSocial);
    window.addEventListener(DATA_EVENTS.blocks, onSocial);
    return () => {
      unsub();
      window.removeEventListener(DATA_EVENTS.follows, onSocial);
      window.removeEventListener(DATA_EVENTS.blocks, onSocial);
    };
  }, []);

  const isYellowOfficialAccount = (acc: BenchamaAccount): boolean =>
    resolveAccountBadge(acc) === 'official';

  const allPeople = useMemo(() => {
    const q = query.trim().toLowerCase();
    return listAllAccounts()
      .filter((acc) => {
        if (acc.id === account.id) return false;
        if (isBlockedByMe(account.id, acc.id) || isBlockedByTarget(account.id, acc.id)) {
          return false;
        }
        if (!q) return true;
        const name = (acc.profile.displayName || '').toLowerCase();
        const handle = (acc.handle || '').toLowerCase();
        const room = formatClassLabel(acc.profile).toLowerCase();
        return name.includes(q) || handle.includes(q) || room.includes(q);
      })
      .sort((a, b) => {
        const aOfficial = isYellowOfficialAccount(a) ? 0 : 1;
        const bOfficial = isYellowOfficialAccount(b) ? 0 : 1;
        if (aOfficial !== bOfficial) return aOfficial - bOfficial;
        const aSameRoom =
          a.profile.gradeLevel === account.profile.gradeLevel &&
          a.profile.room === account.profile.room
            ? 0
            : 1;
        const bSameRoom =
          b.profile.gradeLevel === account.profile.gradeLevel &&
          b.profile.room === account.profile.room
            ? 0
            : 1;
        if (aSameRoom !== bSameRoom) return aSameRoom - bSameRoom;
        return (a.profile.displayName || a.handle).localeCompare(
          b.profile.displayName || b.handle,
          'th'
        );
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [account.id, account.profile.gradeLevel, account.profile.room, query, accountsVersion, socialVersion]);

  const officialPeople = useMemo(
    () => allPeople.filter((p) => isYellowOfficialAccount(p)),
    [allPeople]
  );
  const regularPeople = useMemo(
    () => allPeople.filter((p) => !isYellowOfficialAccount(p)),
    [allPeople]
  );

  const renderPersonRow = (person: BenchamaAccount) => {
    const following = isFollowing(account.id, person.id);
    const isOfficial = isYellowOfficialAccount(person);
    const classLabel = formatClassLabel(person.profile);
    return (
      <li
        key={person.id}
        className="flex items-center gap-3 px-4 py-3 hover:bg-[#f8fafc] transition-colors"
      >
        <button
          type="button"
          onClick={() => openProfile(person)}
          className="flex items-center gap-3 min-w-0 flex-1 text-left cursor-pointer"
        >
          <span className="w-11 h-11 rounded-full overflow-hidden bg-[#eef2f6] text-[#64748b] flex items-center justify-center shrink-0 ring-1 ring-slate-200/70">
            {person.profile.avatarDataUrl ? (
              <img
                src={person.profile.avatarDataUrl}
                alt=""
                className="w-full h-full object-cover"
              />
            ) : (
              <User className="w-5 h-5" />
            )}
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-[15px] font-bold text-[#1e293b] flex items-center gap-1 min-w-0 leading-snug">
              <span className="truncate">
                {person.profile.displayName || person.handle}
              </span>
              <VerifiedBadge
                account={person}
                handle={person.handle}
                className="w-4 h-4 shrink-0"
              />
            </p>
            <p className="text-[12.5px] text-[#64748b] truncate">
              @{person.handle}
              {classLabel ? ` · ${classLabel}` : ''}
            </p>
          </div>
        </button>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => {
              if (following) {
                unfollowUser(account.id, person.id);
              } else {
                followUser(account.id, person.id);
              }
              setSocialVersion((v) => v + 1);
            }}
            className={`h-[34px] px-3.5 rounded-full text-[12.5px] font-semibold transition-all active:scale-95 cursor-pointer ${
              following
                ? 'bg-white text-[#1e293b] border border-slate-200/80 shadow-xs hover:bg-[#f8fbff]'
                : 'bg-[var(--app-accent)] text-white hover:bg-[var(--app-accent-hover)] shadow-[0_3px_10px_var(--app-accent-shadow)]'
            }`}
          >
            {following ? t('กำลังติดตาม', 'Following') : t('ติดตาม', 'Follow')}
          </button>

          {!isOfficial && (
            <button
              type="button"
              onClick={() => {
                onStartChat(person.id);
              }}
              aria-label={t('ส่งข้อความ', 'Send message')}
              title={t('ส่งข้อความ', 'Send message')}
              className="w-[34px] h-[34px] rounded-full bg-[#f1f5f9] text-[#1e293b] hover:bg-[#e2e8f0] active:scale-95 flex items-center justify-center transition-all cursor-pointer"
            >
              <Send className="w-4 h-4 -translate-x-[0.5px] translate-y-[0.5px]" strokeWidth={2.2} />
            </button>
          )}
        </div>
      </li>
    );
  };

  return (
    <ViewportPortal lockScroll>
      <div
        className={`fixed inset-0 z-[72] flex flex-col overflow-hidden benchama-backdrop ${
          isClosing ? 'animate-benchama-slide-right-exit' : 'animate-benchama-slide-right'
        }`}
      >
        {/* Header */}
        <header
          className="relative z-10 shrink-0 px-5 sm:px-6 pb-3"
          style={{ paddingTop: 'calc(env(safe-area-inset-top, 0px) + 0.75rem)' }}
        >
          <div className="w-full max-w-[440px] md:max-w-[760px] mx-auto space-y-3">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={triggerClose}
                aria-label={t('ย้อนกลับ', 'Back')}
                className="w-[46px] h-[46px] rounded-full bg-white text-[#1e293b] shadow-[0_2px_6px_rgba(15,23,42,0.04),0_8px_22px_-3px_rgba(15,23,42,0.09)] ring-1 ring-white/80 hover:bg-[#f8fbff] active:scale-[0.92] flex items-center justify-center shrink-0 transition cursor-pointer"
              >
                <ChevronLeft className="w-5 h-5" strokeWidth={2.4} />
              </button>
              <div className="min-w-0 [text-shadow:0_1px_12px_rgba(255,255,255,0.92)]">
                <h1 className="text-[24px] sm:text-[26px] font-bold tracking-[-0.02em] text-[#222831] leading-tight truncate">
                  {t('ค้นพบผู้คน', 'Discover People')}
                </h1>
                <p className="text-[12.5px] text-[#5c6d80] truncate">
                  {t('ค้นหาเพื่อนร่วมชั้นและบัญชีทางการเพื่อเริ่มแชต', 'Find classmates and official accounts to chat')}
                </p>
              </div>
            </div>

            {/* Search Input */}
            <div className="relative">
              <SearchUicon
                className="w-[18px] h-[18px] text-[#7c8ea2] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none"
                strokeWidth={2.2}
              />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                autoComplete="off"
                placeholder={t(
                  'ค้นหาชื่อ @username หรือห้องเรียน...',
                  'Search name, @username or classroom...'
                )}
                className="w-full h-[48px] pl-11 pr-11 rounded-full bg-white/95 text-[14.5px] text-[#1e293b] placeholder:text-[#94a3b8] shadow-[0_2px_6px_rgba(15,23,42,0.04),0_8px_22px_-3px_var(--app-card-shadow)] ring-1 ring-white outline-none focus:ring-2 focus:ring-[var(--app-accent-ring)]"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  aria-label={t('ล้างคำค้นหา', 'Clear search')}
                  className="w-8 h-8 rounded-full bg-[#eff2f6] text-[#64748b] hover:bg-[#e2e8f0] absolute right-2 top-1/2 -translate-y-1/2 flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>
        </header>

        {/* Scrollable people list */}
        <main
          className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-5 sm:px-6 pt-5 benchama-edge-fade-y"
          style={{ paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 4.5rem)' }}
        >
          <div className="w-full max-w-[440px] md:max-w-[760px] mx-auto space-y-5">
            {allPeople.length === 0 ? (
              <div className="benchama-card px-6 py-12 text-center">
                <p className="text-[15.5px] font-bold text-[#1e293b]">
                  {t('ไม่พบบัญชีที่ค้นหา', 'No matching accounts found')}
                </p>
                <p className="text-[13px] text-[#64748b] mt-1">
                  {t('ลองเปลี่ยนคำค้นหาใหม่อีกครั้ง', 'Try searching with a different keyword')}
                </p>
              </div>
            ) : (
              <>
                {officialPeople.length > 0 && (
                  <section className="space-y-2">
                    <h2 className="text-[13.5px] font-bold text-[#475569] px-1">
                      {t('บัญชีทางการ', 'Official Accounts')}
                    </h2>
                    <ul className="benchama-card overflow-hidden divide-y divide-slate-100">
                      {officialPeople.map(renderPersonRow)}
                    </ul>
                  </section>
                )}

                {regularPeople.length > 0 && (
                  <section className="space-y-2">
                    <h2 className="text-[13.5px] font-bold text-[#475569] px-1">
                      {t('ผู้คนทั้งหมด', 'All People')} ({regularPeople.length})
                    </h2>
                    <ul className="benchama-card overflow-hidden divide-y divide-slate-100">
                      {regularPeople.map(renderPersonRow)}
                    </ul>
                  </section>
                )}
              </>
            )}
          </div>
        </main>
      </div>
    </ViewportPortal>
  );
}
