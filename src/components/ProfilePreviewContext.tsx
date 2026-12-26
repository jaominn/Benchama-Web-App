import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { Send, Share2, Star, User, X } from './AppIcons';
import {
  isOfficialSystemAccount,
  listAllAccounts,
  subscribeAccountsUpdated,
  type BenchamaAccount,
} from '../lib/benchamaAuth';
import type { AttendanceRecord } from '../lib/benchamaData';
import { DATA_EVENTS } from '../lib/benchamaEvents';
import {
  formatStarCooldown,
  formatStarCount,
  getStarCooldownRemainingMs,
  giveProfileStar,
  useProfileStarCount,
} from '../lib/benchamaStars';
import {
  resolveCardFoil,
  resolveCardStyle,
  resolveCardTexture,
} from '../lib/benchamaTheme';
import { ActivityOverviewCard } from './ActivityOverviewCard';
import { ShareCardView } from './ShareCardView';
import { StudentIdCard3D } from './StudentIdCard3D';
import { UserPostsSection } from './UserPostsSection';
import { VerifiedBadge } from './VerifiedBadge';
import { ViewportPortal } from './ViewportPortal';

interface ProfilePreviewContextValue {
  openProfile: (accountOrId: BenchamaAccount | string | null | undefined) => void;
  closeProfile: () => void;
}

const ProfilePreviewContext = createContext<ProfilePreviewContextValue>({
  openProfile: () => undefined,
  closeProfile: () => undefined,
});

export function useProfilePreview(): ProfilePreviewContextValue {
  return useContext(ProfilePreviewContext);
}

interface ProfilePreviewProviderProps {
  currentAccount: BenchamaAccount;
  todayRecord: AttendanceRecord | null;
  onTodayRecordChange?: (record: AttendanceRecord | null) => void;
  onOpenDm?: (peerAccountId: string) => void;
  children: ReactNode;
}

export function ProfilePreviewProvider({
  currentAccount,
  todayRecord,
  onTodayRecordChange,
  onOpenDm,
  children,
}: ProfilePreviewProviderProps) {
  const [selectedUserId, setSelectedUserId] = useState<string | null>(null);
  const [fallbackAccount, setFallbackAccount] = useState<BenchamaAccount | null>(null);
  const [accountsVersion, setAccountsVersion] = useState(0);
  const [shareCardTarget, setShareCardTarget] = useState<BenchamaAccount | null>(null);
  const [isBarStuck, setIsBarStuck] = useState(false);
  const [isCardScrolledOut, setIsCardScrolledOut] = useState(false);
  // Callback ref state ensures listeners always attach immediately once portal DOM mounts
  const [modalScrollEl, setModalScrollEl] = useState<HTMLDivElement | null>(null);
  const cardRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    return subscribeAccountsUpdated(() => {
      setAccountsVersion((v) => v + 1);
    });
  }, []);

  useEffect(() => {
    if (!selectedUserId || !modalScrollEl) {
      setIsCardScrolledOut(false);
      setIsBarStuck(false);
      return;
    }

    const measureSafeTop = () => {
      const probe = document.createElement('div');
      probe.style.cssText =
        'position:fixed;top:0;left:0;height:env(safe-area-inset-top, 0px);visibility:hidden;pointer-events:none;';
      document.body.appendChild(probe);
      const h = probe.getBoundingClientRect().height || 0;
      probe.remove();
      return h;
    };

    let safeTop = measureSafeTop();
    let rafId: number | null = null;

    const check = () => {
      rafId = null;
      const el = cardRef.current;
      if (!el) return;
      const bottom = el.getBoundingClientRect().bottom;
      const out = bottom <= safeTop + 72;
      setIsCardScrolledOut((prev) => (prev === out ? prev : out));
    };

    const schedule = () => {
      if (rafId !== null) return;
      rafId = window.requestAnimationFrame(check);
    };

    const onResize = () => {
      safeTop = measureSafeTop();
      schedule();
    };

    check();
    modalScrollEl.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', onResize, { passive: true });
    return () => {
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      modalScrollEl.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', onResize);
    };
  }, [selectedUserId, modalScrollEl]);

  const openProfile = useCallback(
    (accountOrId: BenchamaAccount | string | null | undefined) => {
      if (!accountOrId) return;
      setIsCardScrolledOut(false);
      setIsBarStuck(false);
      if (typeof accountOrId === 'string') {
        setSelectedUserId(accountOrId);
        setFallbackAccount(null);
      } else {
        setSelectedUserId(accountOrId.id);
        setFallbackAccount(accountOrId);
      }
    },
    []
  );

  const closeProfile = useCallback(() => {
    setSelectedUserId(null);
    setFallbackAccount(null);
    setIsCardScrolledOut(false);
    setIsBarStuck(false);
  }, []);

  const selectedUser: BenchamaAccount | null = (() => {
    if (!selectedUserId) return null;
    if (selectedUserId === currentAccount.id) return currentAccount;
    const live = listAllAccounts().find((a) => a.id === selectedUserId);
    if (live) return live;
    return fallbackAccount && fallbackAccount.id === selectedUserId
      ? fallbackAccount
      : null;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  })();

  void accountsVersion;

  // Crisp top scroll fade mask matching HomeView / BenchamaIdTab / TaskFeedTab
  const maskGradient = isBarStuck
    ? 'linear-gradient(to bottom, transparent 0px, transparent calc(env(safe-area-inset-top, 0px) + 6.95rem), rgba(0, 0, 0, 0.35) calc(env(safe-area-inset-top, 0px) + 7.65rem), #000 calc(env(safe-area-inset-top, 0px) + 8.65rem), #000 100%)'
    : isCardScrolledOut
      ? 'linear-gradient(to bottom, transparent 0px, transparent calc(env(safe-area-inset-top, 0px) + 3.5rem), rgba(0, 0, 0, 0.35) calc(env(safe-area-inset-top, 0px) + 4.35rem), #000 calc(env(safe-area-inset-top, 0px) + 5.35rem), #000 100%)'
      : 'linear-gradient(to bottom, transparent 0px, transparent calc(env(safe-area-inset-top, 0px) + 3.0rem), rgba(0, 0, 0, 0.38) calc(env(safe-area-inset-top, 0px) + 3.95rem), #000 calc(env(safe-area-inset-top, 0px) + 5.05rem), #000 100%)';

  return (
    <ProfilePreviewContext.Provider value={{ openProfile, closeProfile }}>
      {children}

      {selectedUser && (
        <ViewportPortal lockScroll>
          {/* Opaque app backdrop so scrolled content fades out cleanly just like other pages */}
          <div className="fixed inset-0 z-[85] benchama-backdrop">
            {/* Scroll viewport wrapped in static mask container (never masks fixed chrome siblings!) */}
            <div
              className="fixed inset-0 z-0"
              style={{
                WebkitMaskImage: maskGradient,
                maskImage: maskGradient,
              }}
            >
              <div
                ref={setModalScrollEl}
                className="h-full w-full overflow-y-auto overflow-x-hidden overscroll-y-contain touch-pan-y"
                role="dialog"
                aria-modal="true"
                aria-label="การ์ด BenchamaID ของผู้ใช้"
                onClick={closeProfile}
              >
                <div className="min-h-full w-full flex flex-col items-center justify-start px-4 sm:px-6 pb-12">
                  <div
                    className="w-full max-w-[440px] min-w-0 animate-benchama-modal"
                    style={{ paddingTop: 'calc(env(safe-area-inset-top, 0px) + 4.25rem)' }}
                    onClick={(e) => e.stopPropagation()}
                  >
                    <div ref={cardRef}>
                      <StudentIdCard3D
                        account={selectedUser}
                        foilId={resolveCardFoil(selectedUser.profile.cardFoil)}
                        textureId={resolveCardTexture(selectedUser.profile.cardTexture)}
                        cardStyle={resolveCardStyle(selectedUser.profile.cardStyle)}
                      />
                    </div>

                    {selectedUser.id !== currentAccount.id ? (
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
                            <ProfileGiveStarBar
                              fromAccountId={currentAccount.id}
                              targetAccountId={selectedUser.id}
                            />
                            <button
                              type="button"
                              onClick={() => {
                                const targetId = selectedUser.id;
                                closeProfile();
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
                        isOwner={selectedUser.id === currentAccount.id}
                        viewerAccount={currentAccount}
                        compactMobile
                        onDataChanged={
                          selectedUser.id === currentAccount.id ? onTodayRecordChange : undefined
                        }
                        refreshSignal={
                          selectedUser.id === currentAccount.id ? todayRecord?.updatedAt : undefined
                        }
                      />
                    )}

                    <UserPostsSection
                      targetAccount={selectedUser}
                      viewerAccount={currentAccount}
                      enableStickyBar
                      scrollContainerEl={modalScrollEl}
                      stickyOffsetPx={68}
                      portalZClass="z-[87]"
                      onStickyChange={setIsBarStuck}
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* Unmasked fixed top header sibling (always ABOVE the scroll fade mask and sticky tab bar!) */}
            <div
              className="fixed inset-x-0 top-0 z-[88] pointer-events-none px-4 sm:px-6"
              style={{ paddingTop: 'calc(env(safe-area-inset-top, 0px) + 0.75rem)' }}
            >
              <div className="w-full max-w-[440px] mx-auto flex items-center justify-between gap-2.5">
                <div
                  className={`min-w-0 flex-1 transition-all duration-300 ease-[cubic-bezier(0.22,1.2,0.36,1)] ${
                    isCardScrolledOut
                      ? 'opacity-100 translate-y-0 scale-100 pointer-events-auto'
                      : 'opacity-0 -translate-y-2 scale-[0.96] pointer-events-none'
                  }`}
                >
                  <ProfileCompactCapsule
                    account={selectedUser}
                    onTap={() =>
                      modalScrollEl?.scrollTo({ top: 0, behavior: 'smooth' })
                    }
                  />
                </div>
                <button
                  type="button"
                  onClick={closeProfile}
                  aria-label="ปิดหน้าต่าง"
                  className="pointer-events-auto w-[46px] h-[46px] rounded-full bg-white/95 hover:bg-white shadow-[0_6px_18px_rgba(15,23,42,0.14)] flex items-center justify-center text-[#313538] cursor-pointer active:scale-[0.92] transition-all shrink-0"
                >
                  <X className="w-5 h-5" strokeWidth={2.3} />
                </button>
              </div>
            </div>
          </div>
        </ViewportPortal>
      )}

      {shareCardTarget && (
        <ShareCardView
          account={shareCardTarget}
          viewerAccount={currentAccount}
          todayRecord={shareCardTarget.id === currentAccount.id ? todayRecord : undefined}
          onClose={() => setShareCardTarget(null)}
          onOpenDm={
            onOpenDm
              ? (peerId) => {
                  setShareCardTarget(null);
                  closeProfile();
                  onOpenDm(peerId);
                }
              : undefined
          }
        />
      )}
    </ProfilePreviewContext.Provider>
  );
}

function ProfileCompactCapsule({
  account,
  onTap,
}: {
  account: BenchamaAccount;
  onTap: () => void;
}) {
  const starCount = useProfileStarCount(account.id);
  const displayName = account.profile.displayName || account.handle;
  const showStars = !isOfficialSystemAccount(account.handle);

  return (
    <button
      type="button"
      onClick={onTap}
      aria-label={`กลับไปด้านบนโปรไฟล์ ${displayName}`}
      className="w-full h-[46px] pl-1.5 pr-4 rounded-full bg-white/95 hover:bg-white shadow-[0_8px_24px_rgba(15,23,42,0.12)] flex items-center gap-2.5 text-left active:scale-[0.98] transition-all cursor-pointer min-w-0"
    >
      <div className="w-[36px] h-[36px] rounded-full bg-[#eef5ff] border border-[#c8dfff] flex items-center justify-center overflow-hidden shrink-0">
        {account.profile.avatarDataUrl ? (
          <img
            src={account.profile.avatarDataUrl}
            alt={displayName}
            className="w-full h-full object-cover"
          />
        ) : (
          <User className="w-4 h-4 text-[#5a9fff]" />
        )}
      </div>
      <div className="min-w-0 flex-1 leading-tight">
        <p className="text-[14px] font-bold text-[#222831] flex items-center gap-1 min-w-0">
          <span className="truncate">{displayName}</span>
          <VerifiedBadge handle={account.handle} className="w-[14px] h-[14px] shrink-0" />
        </p>
        <p className="text-[11.5px] font-medium text-[#5f7690] flex items-center gap-1.5 min-w-0">
          <span className="truncate">@{account.handle}</span>
          {showStars && (
            <span className="inline-flex items-center gap-0.5 text-[#173056] font-bold tabular-nums shrink-0">
              <Star className="w-[11px] h-[11px] shrink-0" fill="#facc15" stroke="none" />
              <span>{formatStarCount(starCount)}</span>
            </span>
          )}
        </p>
      </div>
    </button>
  );
}

function ProfileGiveStarBar({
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
    }, 30_000);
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
