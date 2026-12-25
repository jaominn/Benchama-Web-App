import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { CheckCircle2, Send, Share2, Star, X } from 'lucide-react';
import {
  listAllAccounts,
  subscribeAccountsUpdated,
  type BenchamaAccount,
} from '../lib/benchamaAuth';
import type { AttendanceRecord } from '../lib/benchamaData';
import {
  buildProfileDmCard,
  buildStarsDmCard,
  type DmSharedCard,
} from '../lib/benchamaDm';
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
import { ShareToDmPickerModal } from './ShareToDmPickerModal';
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
  const [sharePickerCard, setSharePickerCard] = useState<DmSharedCard | null>(null);
  const [shareToast, setShareToast] = useState<{ text: string; peerId: string } | null>(null);

  useEffect(() => {
    return subscribeAccountsUpdated(() => {
      setAccountsVersion((v) => v + 1);
    });
  }, []);

  useEffect(() => {
    if (!shareToast) return;
    const t = window.setTimeout(() => setShareToast(null), 3500);
    return () => window.clearTimeout(t);
  }, [shareToast]);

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
          <div
            className="fixed inset-0 z-[85] bg-slate-900/35 backdrop-blur-[3px] overflow-y-auto overflow-x-hidden overscroll-y-contain touch-pan-y"
            role="dialog"
            aria-modal="true"
            aria-label="การ์ด BenchamaID ของผู้ใช้"
            onClick={closeProfile}
          >
            <div className="min-h-full w-full flex flex-col items-center justify-start sm:justify-center p-4 sm:p-6">
              <div
                className="my-auto w-full max-w-[440px] min-w-0 py-1 pb-8 animate-benchama-modal"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="sticky top-2 z-30 flex justify-end mb-3 pointer-events-none">
                  <button
                    type="button"
                    onClick={closeProfile}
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

                {selectedUser.id !== currentAccount.id ? (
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
                        className="w-full h-[50px] px-4 rounded-[22px] bg-white hover:bg-[#f0f7ff] text-[#1f2937] shadow-[0_8px_24px_rgba(34,102,184,0.08),0_2px_8px_rgba(15,23,42,0.04)] flex items-center justify-center gap-2 text-[15px] font-bold active:scale-[0.97] transition-all cursor-pointer"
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
                      onClick={() => setSharePickerCard(buildProfileDmCard(selectedUser))}
                      className="w-full h-[46px] px-4 rounded-[20px] bg-white hover:bg-[#f0f7ff] text-[#1f2937] shadow-[0_8px_24px_rgba(34,102,184,0.08),0_2px_8px_rgba(15,23,42,0.04)] flex items-center justify-center gap-2 text-[14.5px] font-semibold active:scale-[0.98] transition-all cursor-pointer"
                    >
                      <Share2
                        className="w-[16px] h-[16px] text-[var(--app-accent)] shrink-0"
                        strokeWidth={2.2}
                      />
                      <span>แชร์การ์ดเข้า DM</span>
                    </button>
                  </div>
                ) : (
                  <div className="mt-3 grid grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      onClick={() => setSharePickerCard(buildProfileDmCard(selectedUser))}
                      className="w-full h-[48px] px-3.5 rounded-[20px] bg-white hover:bg-[#f0f7ff] text-[#1f2937] shadow-[0_8px_24px_rgba(34,102,184,0.08),0_2px_8px_rgba(15,23,42,0.04)] flex items-center justify-center gap-1.5 text-[14px] font-semibold active:scale-[0.98] transition-all cursor-pointer"
                    >
                      <Share2
                        className="w-[16px] h-[16px] text-[var(--app-accent)] shrink-0"
                        strokeWidth={2.2}
                      />
                      <span>แชร์การ์ดเข้า DM</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setSharePickerCard(buildStarsDmCard(selectedUser))}
                      className="w-full h-[48px] px-3.5 rounded-[20px] bg-white hover:bg-[#fffdf0] text-[#1f2937] shadow-[0_8px_24px_rgba(34,102,184,0.08),0_2px_8px_rgba(15,23,42,0.04)] flex items-center justify-center gap-1.5 text-[14px] font-semibold active:scale-[0.98] transition-all cursor-pointer"
                    >
                      <Star
                        className="w-[17px] h-[17px] shrink-0"
                        fill="#facc15"
                        stroke="none"
                      />
                      <span>แชร์ค่าดาวเข้า DM</span>
                    </button>
                  </div>
                )}

                <ActivityOverviewCard
                  account={selectedUser}
                  isOwner={selectedUser.id === currentAccount.id}
                  onDataChanged={
                    selectedUser.id === currentAccount.id ? onTodayRecordChange : undefined
                  }
                  refreshSignal={
                    selectedUser.id === currentAccount.id ? todayRecord?.updatedAt : undefined
                  }
                />
                <UserPostsSection
                  targetAccount={selectedUser}
                  viewerAccount={currentAccount}
                />
              </div>
            </div>
          </div>
        </ViewportPortal>
      )}

      {sharePickerCard && (
        <ShareToDmPickerModal
          currentAccount={currentAccount}
          sharedCard={sharePickerCard}
          onClose={() => setSharePickerCard(null)}
          onSent={(peer) => {
            const peerName = peer.profile.displayName || peer.handle;
            setSharePickerCard(null);
            setShareToast({
              text: `แชร์ให้ ${peerName} แล้ว`,
              peerId: peer.id,
            });
          }}
        />
      )}

      {shareToast && (
        <ViewportPortal>
          <div
            role="status"
            aria-live="polite"
            className="fixed left-1/2 -translate-x-1/2 z-[100] px-4 max-w-[calc(100vw-2rem)]"
            style={{ bottom: 'calc(env(safe-area-inset-bottom, 0px) + 5.5rem)' }}
          >
            <div className="animate-benchama-modal rounded-full bg-[#166534] text-white pl-4 pr-2.5 py-2 shadow-[0_14px_34px_rgba(22,101,52,0.34)] flex items-center gap-2.5 text-[14px] font-semibold whitespace-nowrap">
              <CheckCircle2 className="w-4 h-4 shrink-0" strokeWidth={2.5} />
              <span>{shareToast.text}</span>
              {onOpenDm && (
                <button
                  type="button"
                  onClick={() => {
                    const targetId = shareToast.peerId;
                    setShareToast(null);
                    closeProfile();
                    onOpenDm(targetId);
                  }}
                  className="h-7 px-3 rounded-full bg-white/20 hover:bg-white/30 text-[12.5px] font-bold transition-colors cursor-pointer"
                >
                  เปิดแชต
                </button>
              )}
            </div>
          </div>
        </ViewportPortal>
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
      className={`w-full h-[50px] px-4 rounded-[22px] shadow-[0_8px_24px_rgba(34,102,184,0.08),0_2px_8px_rgba(15,23,42,0.04)] flex items-center justify-center gap-1.5 text-[15px] font-bold transition-all ${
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
