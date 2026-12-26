import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { AlertCircle, Check, CheckCircle2, MoreHorizontal, Send, Share2, Star, Trash2, User, X } from './AppIcons';
import {
  BADGE_META,
  clearAllAccountBadges,
  getAccountGrantedBadges,
  isBadgeManagerAccount,
  isGoldBadgeType,
  isOfficialSystemAccount,
  listAllAccounts,
  sendAccountWarning,
  softDeleteAccount,
  subscribeAccountsUpdated,
  toggleAccountBadgeGrant,
  type AccountBadgeType,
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
import { BadgeIconSvg, VerifiedBadge } from './VerifiedBadge';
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
  const [badgePickerTarget, setBadgePickerTarget] = useState<BenchamaAccount | null>(null);
  const [pendingGoldConfirm, setPendingGoldConfirm] = useState<{
    target: BenchamaAccount;
    badgeType: AccountBadgeType;
  } | null>(null);
  const [badgeToast, setBadgeToast] = useState<string | null>(null);
  const [adminMenuOpen, setAdminMenuOpen] = useState(false);
  const [warningModalTarget, setWarningModalTarget] = useState<BenchamaAccount | null>(null);
  const [warningMessageText, setWarningMessageText] = useState('');
  const [suspendModalTarget, setSuspendModalTarget] = useState<BenchamaAccount | null>(null);
  const [isBarStuck, setIsBarStuck] = useState(false);
  const [isCardScrolledOut, setIsCardScrolledOut] = useState(false);
  // Callback ref state ensures listeners always attach immediately once portal DOM mounts
  const [modalScrollEl, setModalScrollEl] = useState<HTMLDivElement | null>(null);
  const cardRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!badgeToast) return;
    const t = window.setTimeout(() => setBadgeToast(null), 2400);
    return () => window.clearTimeout(t);
  }, [badgeToast]);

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
    setBadgePickerTarget(null);
    setPendingGoldConfirm(null);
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
                <div className="min-h-full w-full flex flex-col items-center justify-start px-5 sm:px-6 pb-12">
                  <div
                    className="w-full max-w-[440px] min-w-0 animate-benchama-modal"
                    style={{ paddingTop: 'calc(env(safe-area-inset-top, 0px) + 5.25rem)' }}
                    onClick={(e) => e.stopPropagation()}
                  >
                    <div ref={cardRef}>
                      <StudentIdCard3D
                        account={selectedUser}
                        foilId={resolveCardFoil(selectedUser.profile.cardFoil)}
                        textureId={resolveCardTexture(selectedUser.profile.cardTexture)}
                        cardStyle={resolveCardStyle(selectedUser.profile.cardStyle)}
                        onLongPress={
                          isBadgeManagerAccount(currentAccount.handle)
                            ? () => setBadgePickerTarget(selectedUser)
                            : undefined
                        }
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

                          {isBadgeManagerAccount(currentAccount.handle) && (
                            <div className="relative">
                              <button
                                type="button"
                                onClick={() => setAdminMenuOpen((prev) => !prev)}
                                className="w-full h-[46px] px-4 rounded-full bg-white hover:bg-[#fffbeb] text-[#d97706] shadow-[0_6px_18px_rgba(217,119,6,0.08)] flex items-center justify-center gap-2 text-[14px] font-bold active:scale-[0.98] transition-all cursor-pointer"
                              >
                                <MoreHorizontal className="w-4.5 h-4.5 shrink-0" />
                                <span>เมนูผู้ดูแลระบบ (คำเตือน / ระงับบัญชี)</span>
                              </button>

                              {adminMenuOpen && (
                                <>
                                  <div
                                    className="fixed inset-0 z-40"
                                    onClick={() => setAdminMenuOpen(false)}
                                  />
                                  <div
                                    role="menu"
                                    className="animate-benchama-modal absolute right-0 left-0 top-12 z-50 rounded-[20px] bg-white border border-slate-100 shadow-[0_16px_40px_rgba(15,23,42,0.18)] p-1.5 space-y-1"
                                    onClick={(e) => e.stopPropagation()}
                                  >
                                    <button
                                      type="button"
                                      role="menuitem"
                                      onClick={() => {
                                        setAdminMenuOpen(false);
                                        setWarningModalTarget(selectedUser);
                                        setWarningMessageText('');
                                      }}
                                      className="w-full h-11 px-4 rounded-full flex items-center gap-2.5 text-[13.5px] font-semibold text-[#b45309] hover:bg-[#fffbeb] active:scale-[0.98] cursor-pointer transition-all"
                                    >
                                      <AlertCircle className="w-4.5 h-4.5 shrink-0" />
                                      <span>ส่งคำเตือนไปยังบัญชีนี้</span>
                                    </button>
                                    <button
                                      type="button"
                                      role="menuitem"
                                      onClick={() => {
                                        setAdminMenuOpen(false);
                                        setSuspendModalTarget(selectedUser);
                                      }}
                                      className="w-full h-11 px-4 rounded-full flex items-center gap-2.5 text-[13.5px] font-semibold text-[#b42318] hover:bg-[#fff1f2] active:scale-[0.98] cursor-pointer transition-all"
                                    >
                                      <Trash2 className="w-4.5 h-4.5 shrink-0" />
                                      <span>ลบบัญชีทิ้ง (ระงับ 15 วัน)</span>
                                    </button>
                                  </div>
                                </>
                              )}
                            </div>
                          )}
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
              className="fixed inset-x-0 top-0 z-[88] pointer-events-none px-5 sm:px-6"
              style={{ paddingTop: 'calc(env(safe-area-inset-top, 0px) + 0.75rem)' }}
            >
              <div className="w-full max-w-[440px] mx-auto min-h-[56px] flex items-center justify-between gap-2.5">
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
                  className="pointer-events-auto w-[48px] h-[48px] rounded-full bg-white/95 hover:bg-white shadow-[0_6px_18px_rgba(15,23,42,0.14)] flex items-center justify-center text-[#313538] cursor-pointer active:scale-[0.92] transition-all shrink-0"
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

      {badgePickerTarget && isBadgeManagerAccount(currentAccount.handle) && (
        <ViewportPortal lockScroll>
          {(() => {
            const liveTarget =
              listAllAccounts().find((a) => a.id === badgePickerTarget.id) ??
              badgePickerTarget;
            const granted = getAccountGrantedBadges(liveTarget);
            const badgeOrder: AccountBadgeType[] = [
              'teacher',
              'official',
              'test',
              'council',
              'president',
            ];
            const applyToggle = (badgeType: AccountBadgeType) => {
              const res = toggleAccountBadgeGrant({
                managerAccountId: currentAccount.id,
                managerHandle: currentAccount.handle,
                targetAccountId: liveTarget.id,
                badgeType,
              });
              if (res.ok) {
                setBadgeToast(
                  res.added
                    ? `มอบตรา "${BADGE_META[badgeType].label}" แล้ว`
                    : `นำตรา "${BADGE_META[badgeType].label}" ออกแล้ว`
                );
              } else {
                setBadgeToast(res.error);
              }
            };
            return (
              <div
                role="dialog"
                aria-modal="true"
                aria-label="มอบเครื่องหมายยืนยันบัญชี"
                onClick={() => {
                  if (!pendingGoldConfirm) setBadgePickerTarget(null);
                }}
                className="fixed inset-0 z-[95] bg-slate-900/45 backdrop-blur-[3px] flex items-center justify-center p-5 overflow-y-auto"
              >
                <div
                  onClick={(e) => e.stopPropagation()}
                  className="benchama-card animate-benchama-modal my-auto w-full max-w-[390px] p-5 sm:p-6 space-y-3.5"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h3 className="text-[18px] font-bold text-[#1e293b] leading-snug">
                        มอบเครื่องหมายยืนยัน
                      </h3>
                      <p className="text-[13px] text-[#5c6d80] truncate mt-0.5">
                        @{liveTarget.handle} · {liveTarget.profile.displayName || liveTarget.handle}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setBadgePickerTarget(null)}
                      aria-label="ปิด"
                      className="w-9 h-9 rounded-full flex items-center justify-center text-[#64748b] hover:bg-slate-100 hover:text-[#1e293b] shrink-0 cursor-pointer"
                    >
                      <X className="w-5 h-5" />
                    </button>
                  </div>

                  <div className="space-y-2">
                    {badgeOrder.map((b) => {
                      const has = granted.includes(b);
                      const isGold = isGoldBadgeType(b);
                      return (
                        <button
                          key={b}
                          type="button"
                          onClick={() => {
                            if (!has && isGold) {
                              setPendingGoldConfirm({ target: liveTarget, badgeType: b });
                              return;
                            }
                            applyToggle(b);
                          }}
                          className={`w-full px-3.5 py-3 rounded-[18px] flex items-center justify-between gap-3 text-left transition-all active:scale-[0.98] cursor-pointer ${
                            has
                              ? 'bg-[#eff6ff] ring-2 ring-[var(--app-accent)]'
                              : 'bg-[#f4f7fb] hover:bg-[#ebf2fa]'
                          }`}
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <span className="w-9 h-9 rounded-full bg-white shadow-xs flex items-center justify-center shrink-0">
                              <BadgeIconSvg badge={b} className="w-5 h-5" />
                            </span>
                            <div className="min-w-0">
                              <p className="text-[14.5px] font-bold text-[#1e293b] leading-tight">
                                {BADGE_META[b].label}
                              </p>
                              <p className="text-[12px] text-[#64748b] truncate mt-0.5">
                                {BADGE_META[b].description}
                              </p>
                            </div>
                          </div>
                          {has && (
                            <span className="w-6 h-6 rounded-full bg-[var(--app-accent)] text-white flex items-center justify-center shrink-0">
                              <Check className="w-3.5 h-3.5" strokeWidth={3} />
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>

                  {granted.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        const res = clearAllAccountBadges(
                          currentAccount.handle,
                          liveTarget.id
                        );
                        if (res.ok) {
                          setBadgeToast('นำเครื่องหมายยืนยันออกทั้งหมดแล้ว');
                        }
                      }}
                      className="w-full h-[42px] px-4 rounded-full bg-[#fff1f2] hover:bg-[#ffe4e6] text-[#b42318] text-[13.5px] font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer active:scale-[0.98] transition-all"
                    >
                      <Trash2 className="w-4 h-4 shrink-0" />
                      <span>นำติ๊กถูกออกทั้งหมด</span>
                    </button>
                  )}
                </div>
              </div>
            );
          })()}
        </ViewportPortal>
      )}

      {pendingGoldConfirm && isBadgeManagerAccount(currentAccount.handle) && (
        <ViewportPortal lockScroll>
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="gold-badge-confirm-title"
            onClick={() => setPendingGoldConfirm(null)}
            className="fixed inset-0 z-[98] bg-slate-950/50 backdrop-blur-[3px] flex items-center justify-center p-5"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="benchama-card animate-benchama-modal w-full max-w-[360px] p-6"
            >
              <div className="flex items-center gap-3 mb-3">
                <span className="w-11 h-11 rounded-full bg-[#fef9c3] flex items-center justify-center shrink-0">
                  <BadgeIconSvg
                    badge={pendingGoldConfirm.badgeType}
                    className="w-6 h-6"
                  />
                </span>
                <div className="min-w-0">
                  <h3
                    id="gold-badge-confirm-title"
                    className="text-[17.5px] font-bold text-[#1e293b] leading-snug"
                  >
                    ยืนยันมอบตราสีทอง?
                  </h3>
                  <p className="text-[12.5px] text-[#64748b] truncate">
                    @{pendingGoldConfirm.target.handle}
                  </p>
                </div>
              </div>

              <p className="text-[13.5px] leading-relaxed text-[#475569]">
                คุณกำลังจะมอบตรา{' '}
                <span className="font-bold text-[#1e293b]">
                  &ldquo;{BADGE_META[pendingGoldConfirm.badgeType].label}&rdquo;
                </span>{' '}
                ให้บัญชีนี้ เมื่อยืนยันแล้วจะเปิดแสดงตราทันทีและแจ้งเตือนไปยังผู้รับ
              </p>

              <div className="mt-5 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setPendingGoldConfirm(null)}
                  className="h-[40px] px-4 rounded-full text-[14px] font-medium text-[#5f7690] hover:bg-slate-100 transition-colors cursor-pointer"
                >
                  ยกเลิก
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const { target, badgeType } = pendingGoldConfirm;
                    setPendingGoldConfirm(null);
                    const res = toggleAccountBadgeGrant({
                      managerAccountId: currentAccount.id,
                      managerHandle: currentAccount.handle,
                      targetAccountId: target.id,
                      badgeType,
                    });
                    if (res.ok) {
                      setBadgeToast(`มอบตรา "${BADGE_META[badgeType].label}" แล้ว`);
                    } else {
                      setBadgeToast(res.error);
                    }
                  }}
                  className="benchama-primary-btn h-[40px] px-5 text-[14px] font-semibold cursor-pointer"
                >
                  ยืนยันมอบตรา
                </button>
              </div>
            </div>
          </div>
        </ViewportPortal>
      )}

      {warningModalTarget && (
        <ViewportPortal lockScroll>
          <div
            role="dialog"
            aria-modal="true"
            onClick={() => setWarningModalTarget(null)}
            className="fixed inset-0 z-[100] bg-slate-900/50 backdrop-blur-[3px] flex items-center justify-center p-5"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="benchama-card animate-benchama-modal w-full max-w-[390px] p-6 space-y-4"
            >
              <div className="flex items-center justify-between">
                <h3 className="text-[18px] font-bold text-[#1e293b]">
                  ส่งคำเตือนถึง @{warningModalTarget.handle}
                </h3>
                <button
                  type="button"
                  onClick={() => setWarningModalTarget(null)}
                  className="w-9 h-9 rounded-full flex items-center justify-center text-slate-500 hover:bg-slate-100 cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <p className="text-[13.5px] text-[#64748b]">
                ข้อความคำเตือนนี้จะปรากฏในการแจ้งเตือนและบนหน้าโปรไฟล์ของผู้รับ
              </p>
              <textarea
                value={warningMessageText}
                onChange={(e) => setWarningMessageText(e.target.value)}
                placeholder="ระบุเหตุผลหรือรายละเอียดคำเตือน..."
                rows={4}
                className="w-full rounded-2xl border border-slate-200 p-3 text-[14px] text-[#1e293b] focus:outline-none focus:ring-2 focus:ring-[var(--app-accent)] resize-none"
              />
              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setWarningModalTarget(null)}
                  className="h-[42px] px-4 rounded-full text-[14px] font-medium text-slate-600 hover:bg-slate-100 cursor-pointer"
                >
                  ยกเลิก
                </button>
                <button
                  type="button"
                  disabled={!warningMessageText.trim()}
                  onClick={() => {
                    const target = warningModalTarget;
                    const msg = warningMessageText;
                    setWarningModalTarget(null);
                    const res = sendAccountWarning(currentAccount.handle, target.id, msg);
                    if (res.ok) {
                      setBadgeToast('ส่งคำเตือนเรียบร้อยแล้ว');
                    } else {
                      setBadgeToast(res.error);
                    }
                  }}
                  className="benchama-primary-btn h-[42px] px-5 text-[14px] font-semibold cursor-pointer disabled:opacity-50"
                >
                  ส่งคำเตือน
                </button>
              </div>
            </div>
          </div>
        </ViewportPortal>
      )}

      {suspendModalTarget && (
        <ViewportPortal lockScroll>
          <div
            role="dialog"
            aria-modal="true"
            onClick={() => setSuspendModalTarget(null)}
            className="fixed inset-0 z-[100] bg-slate-950/55 backdrop-blur-[3px] flex items-center justify-center p-5"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="benchama-card animate-benchama-modal w-full max-w-[370px] p-6 space-y-4"
            >
              <div className="flex items-center gap-3">
                <span className="w-11 h-11 rounded-full bg-[#fff1f2] text-[#b42318] flex items-center justify-center shrink-0">
                  <Trash2 className="w-6 h-6" />
                </span>
                <div>
                  <h3 className="text-[17.5px] font-bold text-[#1e293b]">
                    ยืนยันลบบัญชี / ระงับ 15 วัน?
                  </h3>
                  <p className="text-[12.5px] text-slate-500">
                    @{suspendModalTarget.handle}
                  </p>
                </div>
              </div>
              <p className="text-[13.5px] text-slate-600 leading-relaxed">
                บัญชีนี้จะถูกระงับเป็นเวลา 15 วัน ชื่อแสดงผลจะเปลี่ยนเป็น &ldquo;ผู้ใช้ BenchamaID&rdquo; และสามารถยื่นอุทธรณ์ได้ภายใน 15 วัน
              </p>
              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setSuspendModalTarget(null)}
                  className="h-[40px] px-4 rounded-full text-[14px] font-medium text-slate-600 hover:bg-slate-100 cursor-pointer"
                >
                  ยกเลิก
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const target = suspendModalTarget;
                    setSuspendModalTarget(null);
                    const res = softDeleteAccount(target.id);
                    if (res.ok) {
                      closeProfile();
                      setBadgeToast('ระงับบัญชีผู้ใช้เรียบร้อยแล้ว');
                    } else {
                      setBadgeToast(res.error);
                    }
                  }}
                  className="h-[40px] px-5 rounded-full bg-[#b42318] hover:bg-[#991b1b] text-white text-[14px] font-semibold cursor-pointer active:scale-[0.97]"
                >
                  ยืนยันระงับบัญชี
                </button>
              </div>
            </div>
          </div>
        </ViewportPortal>
      )}

      {badgeToast && (
        <ViewportPortal>
          <div
            role="status"
            aria-live="polite"
            className="fixed inset-0 z-[110] flex items-center justify-center p-5 pointer-events-none"
          >
            <div className="animate-benchama-modal rounded-3xl bg-[#166534] text-white px-6 py-3.5 shadow-[0_18px_40px_rgba(22,101,52,0.32)] flex items-center gap-2 text-[14.5px] font-semibold max-w-[calc(100vw-2.5rem)]">
              <CheckCircle2 className="w-5 h-5 shrink-0" strokeWidth={2.4} />
              <span>{badgeToast}</span>
            </div>
          </div>
        </ViewportPortal>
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
          <VerifiedBadge account={account} className="w-[14px] h-[14px] shrink-0" />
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
