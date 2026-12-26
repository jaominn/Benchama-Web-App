import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { Send, Share2, Star, X } from './AppIcons';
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
  getStarCooldownRemainingMs,
  giveProfileStar,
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
  const modalScrollRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    return subscribeAccountsUpdated(() => {
      setAccountsVersion((v) => v + 1);
    });
  }, []);

  const openProfile = useCallback(
    (accountOrId: BenchamaAccount | string | null | undefined) => {
      if (!accountOrId) return;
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

  return (
    <ProfilePreviewContext.Provider value={{ openProfile, closeProfile }}>
      {children}

      {selectedUser && (
        <ViewportPortal lockScroll>
          <div className="fixed inset-0 z-[85] bg-slate-900/35 backdrop-blur-[3px]">
            {/* Fixed top-right close button above scroll fade mask */}
            <div
              className="fixed inset-x-0 top-0 z-[88] pointer-events-none px-4 sm:px-6"
              style={{ paddingTop: 'calc(env(safe-area-inset-top, 0px) + 0.75rem)' }}
            >
              <div className="w-full max-w-[440px] mx-auto flex justify-end">
                <button
                  type="button"
                  onClick={closeProfile}
                  aria-label="ปิดหน้าต่าง"
                  className="pointer-events-auto w-[44px] h-[44px] rounded-full bg-white/95 hover:bg-white shadow-[0_6px_18px_rgba(15,23,42,0.14)] flex items-center justify-center text-[#313538] cursor-pointer active:scale-[0.94] transition-all"
                >
                  <X className="w-5 h-5" strokeWidth={2.3} />
                </button>
              </div>
            </div>

            <div
              ref={modalScrollRef}
              className="fixed inset-0 overflow-y-auto overflow-x-hidden overscroll-y-contain touch-pan-y"
              style={{
                WebkitMaskImage: isBarStuck
                  ? 'linear-gradient(to bottom, transparent 0px, transparent calc(env(safe-area-inset-top, 0px) + 6.5rem), rgba(0, 0, 0, 0.35) calc(env(safe-area-inset-top, 0px) + 7.2rem), #000 calc(env(safe-area-inset-top, 0px) + 8.0rem), #000 100%)'
                  : 'linear-gradient(to bottom, transparent 0px, transparent calc(env(safe-area-inset-top, 0px) + 2.8rem), rgba(0, 0, 0, 0.4) calc(env(safe-area-inset-top, 0px) + 3.6rem), #000 calc(env(safe-area-inset-top, 0px) + 4.8rem), #000 100%)',
                maskImage: isBarStuck
                  ? 'linear-gradient(to bottom, transparent 0px, transparent calc(env(safe-area-inset-top, 0px) + 6.5rem), rgba(0, 0, 0, 0.35) calc(env(safe-area-inset-top, 0px) + 7.2rem), #000 calc(env(safe-area-inset-top, 0px) + 8.0rem), #000 100%)'
                  : 'linear-gradient(to bottom, transparent 0px, transparent calc(env(safe-area-inset-top, 0px) + 2.8rem), rgba(0, 0, 0, 0.4) calc(env(safe-area-inset-top, 0px) + 3.6rem), #000 calc(env(safe-area-inset-top, 0px) + 4.8rem), #000 100%)',
              }}
              role="dialog"
              aria-modal="true"
              aria-label="การ์ด BenchamaID ของผู้ใช้"
              onClick={closeProfile}
            >
              <div className="min-h-full w-full flex flex-col items-center justify-start p-4 sm:p-6">
                <div
                  className="w-full max-w-[440px] min-w-0 pb-12 animate-benchama-modal"
                  style={{ paddingTop: 'calc(env(safe-area-inset-top, 0px) + 3.6rem)' }}
                  onClick={(e) => e.stopPropagation()}
                >

                <StudentIdCard3D
                  account={selectedUser}
                  foilId={resolveCardFoil(selectedUser.profile.cardFoil)}
                  textureId={resolveCardTexture(selectedUser.profile.cardTexture)}
                  cardStyle={resolveCardStyle(selectedUser.profile.cardStyle)}
                />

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
                  scrollContainerRef={modalScrollRef}
                  stickyOffsetPx={64}
                  portalZClass="z-[86]"
                  onStickyChange={setIsBarStuck}
                />
                </div>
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
