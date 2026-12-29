import { useEffect, useState, type FormEvent } from 'react';
import {
  Ban,
  Check,
  ChevronLeft,
  ChevronRight,
  Image as ImageIcon,
  Palette,
  PencilLine,
  RotateCcw,
  Star,
  User,
  X,
} from './AppIcons';
import {
  formatClassLabel,
  isAccountActiveNow,
  isStarsHiddenAccount,
  type BenchamaAccount,
} from '../lib/benchamaAuth';
import {
  DM_THEME_PRESETS,
  getDmDisplayName,
  getDmNickname,
  getDmThreadId,
  getDmThreadNickname,
  sendDmSystemMessage,
  setDmNickname,
  setDmThreadNickname,
  type DmThreadTheme,
} from '../lib/benchamaDm';
import { DATA_EVENTS } from '../lib/benchamaEvents';
import {
  blockUser,
  isBlockedByMe,
  isBlockedByTarget,
  unblockUser,
} from '../lib/benchamaSocial';
import {
  formatStarCooldown,
  formatStarCount,
  getStarCooldownRemainingMs,
  giveProfileStar,
  useProfileStarCount,
} from '../lib/benchamaStars';
import { DmThemeBackdrop } from './DmThemeBackdrop';
import { VerifiedBadge } from './VerifiedBadge';
import { ViewportPortal } from './ViewportPortal';
import { useAnimatedClose } from '../lib/useAnimatedClose';

interface DmEditChatPageProps {
  account: BenchamaAccount;
  peer: BenchamaAccount;
  chatTheme: DmThreadTheme;
  onApplyTheme: (theme: DmThreadTheme) => void;
  onPickWallpaper: () => void;
  onBack: () => void;
  onOpenProfile: (peer: BenchamaAccount) => void;
  onNotice: (message: string) => void;
}

export function DmEditChatPage({
  account,
  peer,
  chatTheme,
  onApplyTheme,
  onPickWallpaper,
  onBack,
  onOpenProfile,
  onNotice,
}: DmEditChatPageProps) {
  const { isClosing, triggerClose } = useAnimatedClose(onBack);
  const threadId = getDmThreadId(account.id, peer.id);

  const [themeOpen, setThemeOpen] = useState(false);
  const [showNicknameModal, setShowNicknameModal] = useState(false);
  const [myNicknameInput, setMyNicknameInput] = useState('');
  const [peerNicknameInput, setPeerNicknameInput] = useState('');
  const [blockVersion, setBlockVersion] = useState(0);
  const [starBusy, setStarBusy] = useState(false);
  const [cooldownMs, setCooldownMs] = useState(() =>
    getStarCooldownRemainingMs(account.id, peer.id)
  );
  const starCount = useProfileStarCount(peer.id);

  useEffect(() => {
    const onBlocks = () => setBlockVersion((v) => v + 1);
    window.addEventListener(DATA_EVENTS.blocks, onBlocks);
    return () => window.removeEventListener(DATA_EVENTS.blocks, onBlocks);
  }, []);

  useEffect(() => {
    setCooldownMs(getStarCooldownRemainingMs(account.id, peer.id));
    const timer = window.setInterval(() => {
      setCooldownMs(getStarCooldownRemainingMs(account.id, peer.id));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [account.id, peer.id]);

  const blockedByMe = isBlockedByMe(account.id, peer.id);
  const blockedByTarget = isBlockedByTarget(account.id, peer.id);
  const isBlockedEitherWay = blockedByMe || blockedByTarget;
  void blockVersion;

  const activeNow = isAccountActiveNow(peer);
  const displayName = getDmDisplayName(account.id, peer, threadId);
  const realName = peer.profile.displayName || peer.handle;
  const myRealName = account.profile.displayName || account.handle;
  const savedMyNickname = getDmThreadNickname(threadId, account.id);
  const savedPeerNickname =
    getDmThreadNickname(threadId, peer.id) || getDmNickname(account.id, peer.id);
  const peerClass = formatClassLabel(peer.profile, peer.handle);

  const openNicknameModal = () => {
    if (isBlockedEitherWay) {
      onNotice('ไม่สามารถเปลี่ยนชื่อขณะถูกบล็อคได้');
      return;
    }
    setMyNicknameInput(getDmThreadNickname(threadId, account.id));
    setPeerNicknameInput(
      getDmThreadNickname(threadId, peer.id) || getDmNickname(account.id, peer.id)
    );
    setShowNicknameModal(true);
  };

  const activePreset =
    chatTheme.presetId !== 'custom'
      ? DM_THEME_PRESETS.find((p) => p.id === chatTheme.presetId) ?? DM_THEME_PRESETS[0]
      : null;
  const isDarkTheme = Boolean(
    activePreset?.isDark || (chatTheme.presetId === 'custom' && chatTheme.bgImageDataUrl)
  );

  const handleGiveStar = async () => {
    if (starBusy || cooldownMs > 0) return;
    setStarBusy(true);
    try {
      const res = await giveProfileStar(account.id, peer.id);
      if (res.ok) {
        setCooldownMs(res.remainingMs);
        onNotice(`ส่งดาวให้ ${displayName} แล้ว`);
      } else if (res.remainingMs > 0) {
        setCooldownMs(res.remainingMs);
      }
    } finally {
      setStarBusy(false);
    }
  };

  const handleSaveNicknames = (e: FormEvent) => {
    e.preventDefault();
    const nextMy = myNicknameInput.trim().slice(0, 40);
    const nextPeer = peerNicknameInput.trim().slice(0, 40);
    const oldMy = getDmThreadNickname(threadId, account.id).trim();
    const oldPeer = (
      getDmThreadNickname(threadId, peer.id) || getDmNickname(account.id, peer.id)
    ).trim();

    const actorName = oldMy || myRealName;
    const myChanged = nextMy !== oldMy;
    const peerChanged = nextPeer !== oldPeer;

    if (myChanged) {
      setDmThreadNickname(threadId, account.id, nextMy);
      const alertText = nextMy
        ? `${actorName} เปลี่ยนชื่อของตนเองเป็น "${nextMy}"`
        : `${actorName} รีเซ็ตชื่อของตนเอง`;
      void sendDmSystemMessage(account.id, peer.id, alertText);
    }

    if (peerChanged) {
      setDmThreadNickname(threadId, peer.id, nextPeer);
      setDmNickname(account.id, peer.id, nextPeer);
      const updatedActorName = nextMy || oldMy || myRealName;
      const alertText = nextPeer
        ? `${updatedActorName} เปลี่ยนชื่อของ ${realName} เป็น "${nextPeer}"`
        : `${updatedActorName} รีเซ็ตชื่อของ ${realName}`;
      void sendDmSystemMessage(account.id, peer.id, alertText);
    }

    setShowNicknameModal(false);
    if (myChanged || peerChanged) {
      onNotice('บันทึกชื่อเล่นในแชตแล้ว');
    }
  };

  const handleToggleBlock = () => {
    if (blockedByMe) {
      unblockUser(account.id, peer.id);
      onNotice(`ปลดบล็อค ${realName} แล้ว`);
    } else {
      blockUser(account.id, peer.id);
      onNotice(`บล็อค ${realName} แล้ว`);
    }
  };

  const themeBgStyle =
    chatTheme.presetId === 'custom'
      ? { backgroundColor: '#0f172a' }
      : activePreset?.bgCss
        ? { backgroundImage: activePreset.bgCss }
        : undefined;

  return (
    <div
      className={`${
        isClosing ? 'animate-benchama-slide-right-exit' : 'animate-benchama-slide-right'
      } fixed inset-0 z-[72] flex flex-col overflow-hidden ${
        activePreset?.bgCss || chatTheme.presetId === 'custom'
          ? ''
          : 'benchama-backdrop'
      }`}
      style={themeBgStyle}
    >
      {/* Background image or animation */}
      {chatTheme.presetId === 'custom' && chatTheme.bgImageDataUrl ? (
        <>
          <img
            src={chatTheme.bgImageDataUrl}
            alt=""
            aria-hidden="true"
            className="pointer-events-none fixed inset-0 w-full h-full object-cover"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none fixed inset-0 bg-slate-950/35"
          />
        </>
      ) : (
        <DmThemeBackdrop animationKey={activePreset?.animationKey} />
      )}

      {/* Non-fixed header inside slide layer */}
      <header
        className="relative z-20 shrink-0 pointer-events-none px-5 sm:px-6 pb-2"
        style={{ paddingTop: 'calc(env(safe-area-inset-top, 0px) + 1.2rem)' }}
      >
        <div className="relative w-full max-w-[540px] mx-auto min-h-[56px] flex items-center justify-between">
          <button
            type="button"
            onClick={triggerClose}
            aria-label="กลับไปหน้าแชต"
            className={`pointer-events-auto w-[48px] h-[48px] rounded-full flex items-center justify-center shrink-0 active:scale-[0.94] transition-all cursor-pointer shadow-[0_6px_18px_rgba(15,23,42,0.12)] ${
              isDarkTheme
                ? 'bg-slate-900/60 hover:bg-slate-900/80 text-white'
                : 'bg-white/95 hover:bg-white text-[#2b3036]'
            }`}
          >
            <ChevronLeft className="w-6 h-6" strokeWidth={2.3} />
          </button>
          <h2
            className={`pointer-events-none absolute left-1/2 -translate-x-1/2 max-w-[calc(100%-128px)] text-[18px] sm:text-[20px] font-bold tracking-[-0.01em] truncate text-center ${
              isDarkTheme
                ? 'text-white drop-shadow-[0_1px_6px_rgba(0,0,0,0.45)]'
                : 'text-[#1e293b] drop-shadow-[0_1px_4px_rgba(255,255,255,0.8)]'
            }`}
          >
            แก้ไขแชต
          </h2>
          <div className="w-[48px] shrink-0" aria-hidden="true" />
        </div>
      </header>

      {/* Main content area */}
      <div
        className="relative z-10 flex-1 min-h-0 overflow-y-auto overscroll-contain px-5 sm:px-6 pt-6 benchama-edge-fade-y"
        style={{
          paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 4.5rem)',
        }}
      >
        <div className="w-full max-w-[540px] mx-auto space-y-4">
          {/* Profile Summary Card */}
          <div className="rounded-[28px] bg-white/95 backdrop-blur-md shadow-[0_16px_42px_rgba(15,23,42,0.12)] p-6 text-center">
            <div className="relative w-24 h-24 mx-auto mb-3.5">
              <div className="w-full h-full rounded-full bg-[#eef5ff] border-4 border-white shadow-[0_8px_22px_rgba(15,23,42,0.14)] flex items-center justify-center overflow-hidden">
                {peer.profile.avatarDataUrl ? (
                  <img
                    src={peer.profile.avatarDataUrl}
                    alt={displayName}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <User className="w-10 h-10 text-[#5a9fff]" />
                )}
              </div>
              {activeNow && !isBlockedEitherWay && (
                <span
                  title="กำลังใช้งาน"
                  className="absolute bottom-1 right-1 w-5 h-5 rounded-full bg-[#22c55e] ring-3 ring-white shadow-xs"
                />
              )}
            </div>

            <h3 className="text-[22px] font-bold text-[#1e293b] leading-tight break-words inline-flex items-center justify-center gap-1.5 flex-wrap">
              <span>{displayName}</span>
              <VerifiedBadge account={peer} className="w-5 h-5" />
            </h3>
            {savedPeerNickname && (
              <p className="text-[12.5px] text-[#64748b] mt-0.5">
                ชื่อจริง: {realName}
              </p>
            )}

            <p className="mt-1 text-[13.5px] text-[#52657a]">
              @{peer.handle}
              {peerClass ? ` · ${peerClass}` : ''}
            </p>

            {activeNow && !isBlockedEitherWay ? (
              <p className="mt-1.5 inline-flex items-center gap-1.5 text-[12.5px] font-semibold text-[#15803d]">
                <span className="w-2 h-2 rounded-full bg-[#22c55e]" />
                <span>กำลังใช้งาน</span>
              </p>
            ) : (
              peer.profile.bio && (
                <p className="mt-2.5 text-[13.5px] text-[#475569] leading-relaxed max-w-[360px] mx-auto">
                  {peer.profile.bio}
                </p>
              )
            )}

            {isStarsHiddenAccount(peer) ? (
              <div className="mt-5">
                <button
                  type="button"
                  onClick={() => onOpenProfile(peer)}
                  className="w-full h-[48px] px-5 rounded-full bg-[#eef5ff] hover:bg-[#dcebff] text-[#1477ff] text-[14.5px] font-semibold flex items-center justify-center gap-2 active:scale-[0.97] transition cursor-pointer"
                >
                  <User className="w-4.5 h-4.5 shrink-0" />
                  <span>ดูโปรไฟล์</span>
                </button>
              </div>
            ) : (
              <div className="mt-5 grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => onOpenProfile(peer)}
                  className="h-[48px] px-4 rounded-full bg-[#eef5ff] hover:bg-[#dcebff] text-[#1477ff] text-[14px] font-semibold flex items-center justify-center gap-2 active:scale-[0.97] transition cursor-pointer"
                >
                  <User className="w-4.5 h-4.5 shrink-0" />
                  <span>ดูโปรไฟล์</span>
                </button>

                <button
                  type="button"
                  onClick={() => void handleGiveStar()}
                  disabled={starBusy || cooldownMs > 0}
                  className={`h-[48px] px-4 rounded-full text-[14px] font-semibold flex items-center justify-center gap-2 active:scale-[0.97] transition cursor-pointer disabled:cursor-not-allowed ${
                    cooldownMs > 0
                      ? 'bg-[#fef9c3]/75 text-[#92400e]'
                      : 'bg-[#fef08a] hover:bg-[#fde047] text-[#854d0e]'
                  }`}
                >
                  <Star
                    className="w-4.5 h-4.5 shrink-0"
                    weight="fill"
                    color={cooldownMs > 0 ? '#ca8a04' : '#eab308'}
                  />
                  <span className="tabular-nums truncate">
                    {cooldownMs > 0
                      ? formatStarCooldown(cooldownMs)
                      : `ให้ดาว (${formatStarCount(starCount)})`}
                  </span>
                </button>
              </div>
            )}
          </div>

          {/* Action Controls Card */}
          <div className="rounded-[28px] bg-white/95 backdrop-blur-md shadow-[0_14px_38px_rgba(15,23,42,0.1)] p-2.5 space-y-1">
            {/* Change Chat Theme */}
            <button
              type="button"
              onClick={() => {
                if (isBlockedEitherWay) {
                  onNotice('ไม่สามารถเปลี่ยนธีมแชตขณะถูกบล็อคได้');
                  return;
                }
                setThemeOpen(true);
              }}
              className="w-full px-3.5 py-3.5 rounded-[18px] hover:bg-[#f4f7fb] flex items-center gap-3.5 text-left transition cursor-pointer"
            >
              <span
                className="w-10 h-10 rounded-full shrink-0 shadow-xs ring-1 ring-black/5 flex items-center justify-center text-white"
                style={{
                  backgroundImage:
                    chatTheme.presetId === 'custom' && chatTheme.bgImageDataUrl
                      ? `url(${chatTheme.bgImageDataUrl})`
                      : activePreset?.swatchCss ||
                        'linear-gradient(135deg, #bae6fd 0%, #3b82f6 100%)',
                  backgroundSize: 'cover',
                  backgroundPosition: 'center',
                }}
              >
                <Palette className="w-4.5 h-4.5 drop-shadow-[0_1px_2px_rgba(0,0,0,0.4)]" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-[15px] font-semibold text-[#1e293b]">
                  เปลี่ยนธีมแชต
                </p>
                <p className="text-[12.5px] text-[#64748b] truncate">
                  {chatTheme.presetId === 'custom'
                    ? 'ภาพพื้นหลังกำหนดเอง'
                    : `${activePreset?.label ?? 'ตามแอป'}${activePreset?.badge ? ` ${activePreset.badge}` : ''}`}
                </p>
              </div>
              <ChevronRight className="w-5 h-5 text-[#94a3b8] shrink-0" />
            </button>

            {/* Change Nicknames (Opens popup modal for BOTH self & peer) */}
            <button
              type="button"
              onClick={openNicknameModal}
              className="w-full px-3.5 py-3.5 rounded-[18px] hover:bg-[#f4f7fb] flex items-center gap-3.5 text-left transition cursor-pointer"
            >
              <span className="w-10 h-10 rounded-full bg-[#f5f3ff] text-[#7c3aed] flex items-center justify-center shrink-0">
                <PencilLine className="w-4.5 h-4.5" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-[15px] font-semibold text-[#1e293b]">
                  เปลี่ยนชื่อในแชต
                </p>
                <p className="text-[12.5px] text-[#64748b] truncate">
                  {savedMyNickname || savedPeerNickname
                    ? `คุณ: ${savedMyNickname || myRealName} · เขา: ${savedPeerNickname || realName}`
                    : 'เปลี่ยนชื่อของคุณและคู่สนทนา'}
                </p>
              </div>
              <ChevronRight className="w-5 h-5 text-[#94a3b8] shrink-0" />
            </button>

            {/* Block / Unblock */}
            <button
              type="button"
              onClick={handleToggleBlock}
              className={`w-full px-3.5 py-3.5 rounded-[18px] flex items-center gap-3.5 text-left transition cursor-pointer ${
                blockedByMe ? 'hover:bg-[#ecfdf5]' : 'hover:bg-[#fff1f2]'
              }`}
            >
              <span
                className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 ${
                  blockedByMe
                    ? 'bg-[#dcfce7] text-[#15803d]'
                    : 'bg-[#ffe4e6] text-[#be123c]'
                }`}
              >
                <Ban className="w-4.5 h-4.5" />
              </span>
              <div className="min-w-0 flex-1">
                <p
                  className={`text-[15px] font-semibold ${
                    blockedByMe ? 'text-[#15803d]' : 'text-[#be123c]'
                  }`}
                >
                  {blockedByMe ? 'ปลดบล็อคผู้ใช้นี้' : 'บล็อคผู้ใช้นี้'}
                </p>
                <p className="text-[12.5px] text-[#64748b] truncate">
                  {blockedByMe
                    ? 'ทั้งสองฝ่ายจะกลับมาส่งข้อความได้'
                    : 'จะไม่สามารถส่งข้อความหากันได้จนกว่าจะปลดบล็อค'}
                </p>
              </div>
              <ChevronRight className="w-5 h-5 text-[#94a3b8] shrink-0" />
            </button>
          </div>
        </div>
      </div>

      {/* Nickname Popup Modal (Self + Peer) */}
      {showNicknameModal && (
        <ViewportPortal lockScroll>
          <div
            className="fixed inset-0 z-[90] bg-slate-900/45 backdrop-blur-[3px] flex items-center justify-center p-4"
            role="dialog"
            aria-modal="true"
            aria-label="เปลี่ยนชื่อในแชต"
            onClick={() => setShowNicknameModal(false)}
          >
            <form
              onSubmit={handleSaveNicknames}
              onClick={(e) => e.stopPropagation()}
              className="benchama-card animate-benchama-modal w-full max-w-[390px] p-5 space-y-4 bg-white"
            >
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="text-[18px] font-bold text-[#1e293b]">
                    เปลี่ยนชื่อในแชต
                  </h3>
                  <p className="text-[12.5px] text-[#64748b]">
                    ระบบจะแจ้งเตือนในแชตเมื่อเปลี่ยนชื่อ
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowNicknameModal(false)}
                  aria-label="ปิดหน้าต่าง"
                  className="w-10 h-10 rounded-full hover:bg-slate-100 text-[#64748b] flex items-center justify-center shrink-0 cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Own nickname */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="dm-my-nick-input"
                    className="text-[13px] font-semibold text-[#334155] flex items-center gap-2 min-w-0"
                  >
                    <span className="w-6 h-6 rounded-full bg-[#eef5ff] overflow-hidden flex items-center justify-center shrink-0">
                      {account.profile.avatarDataUrl ? (
                        <img
                          src={account.profile.avatarDataUrl}
                          alt=""
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <User className="w-3.5 h-3.5 text-[#5a9fff]" />
                      )}
                    </span>
                    <span className="truncate">ชื่อของคุณ</span>
                  </label>
                  {myNicknameInput.trim() && (
                    <button
                      type="button"
                      onClick={() => setMyNicknameInput('')}
                      className="text-[12px] font-semibold text-[#64748b] hover:text-[#1e293b] cursor-pointer"
                    >
                      รีเซ็ต
                    </button>
                  )}
                </div>
                <input
                  id="dm-my-nick-input"
                  type="text"
                  maxLength={40}
                  value={myNicknameInput}
                  onChange={(e) => setMyNicknameInput(e.target.value)}
                  placeholder={myRealName}
                  className="benchama-input w-full h-[46px] px-4 text-[14.5px]"
                />
              </div>

              {/* Peer nickname */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="dm-peer-nick-input"
                    className="text-[13px] font-semibold text-[#334155] flex items-center gap-2 min-w-0"
                  >
                    <span className="w-6 h-6 rounded-full bg-[#eef5ff] overflow-hidden flex items-center justify-center shrink-0">
                      {peer.profile.avatarDataUrl ? (
                        <img
                          src={peer.profile.avatarDataUrl}
                          alt=""
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <User className="w-3.5 h-3.5 text-[#5a9fff]" />
                      )}
                    </span>
                    <span className="truncate">ชื่อของ {realName}</span>
                  </label>
                  {peerNicknameInput.trim() && (
                    <button
                      type="button"
                      onClick={() => setPeerNicknameInput('')}
                      className="text-[12px] font-semibold text-[#64748b] hover:text-[#1e293b] cursor-pointer"
                    >
                      รีเซ็ต
                    </button>
                  )}
                </div>
                <input
                  id="dm-peer-nick-input"
                  type="text"
                  maxLength={40}
                  value={peerNicknameInput}
                  onChange={(e) => setPeerNicknameInput(e.target.value)}
                  placeholder={realName}
                  className="benchama-input w-full h-[46px] px-4 text-[14.5px]"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setShowNicknameModal(false)}
                  className="h-[42px] px-4 rounded-full bg-[#f1f5f9] hover:bg-[#e2e8f0] text-[#475569] text-[14px] font-semibold cursor-pointer"
                >
                  ยกเลิก
                </button>
                <button
                  type="submit"
                  className="benchama-primary-btn h-[42px] px-5 text-[14px] font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Check className="w-4 h-4" />
                  <span>บันทึก</span>
                </button>
              </div>
            </form>
          </div>
        </ViewportPortal>
      )}

      {themeOpen && (
        <DmThemePickerOverlay
          chatTheme={chatTheme}
          isDarkTheme={isDarkTheme}
          themeBgStyle={themeBgStyle}
          animationKey={activePreset?.animationKey}
          onApplyTheme={onApplyTheme}
          onPickWallpaper={onPickWallpaper}
          onBack={() => setThemeOpen(false)}
        />
      )}
    </div>
  );
}

export function DmThemePickerOverlay({
  chatTheme,
  isDarkTheme,
  themeBgStyle,
  animationKey,
  onApplyTheme,
  onPickWallpaper,
  onBack,
}: {
  chatTheme: DmThreadTheme;
  isDarkTheme: boolean;
  themeBgStyle: React.CSSProperties | undefined;
  animationKey?: string;
  onApplyTheme: (theme: DmThreadTheme) => void;
  onPickWallpaper: () => void;
  onBack: () => void;
}) {
  const { isClosing, triggerClose } = useAnimatedClose(onBack);

  return (
    <div
      className={`${
        isClosing ? 'animate-benchama-slide-right-exit' : 'animate-benchama-slide-right'
      } fixed inset-0 z-30 flex flex-col overflow-hidden ${
        themeBgStyle ? '' : 'benchama-backdrop'
      }`}
      style={themeBgStyle}
    >
      {chatTheme.presetId === 'custom' && chatTheme.bgImageDataUrl ? (
        <>
          <img
            src={chatTheme.bgImageDataUrl}
            alt=""
            aria-hidden="true"
            className="pointer-events-none fixed inset-0 w-full h-full object-cover"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none fixed inset-0 bg-slate-950/35"
          />
        </>
      ) : (
        <DmThemeBackdrop animationKey={animationKey as never} />
      )}

      <header
        className="relative z-20 shrink-0 pointer-events-none px-5 sm:px-6 pb-2"
        style={{ paddingTop: 'calc(env(safe-area-inset-top, 0px) + 1.2rem)' }}
      >
        <div className="relative w-full max-w-[540px] mx-auto min-h-[56px] flex items-center justify-between">
          <button
            type="button"
            onClick={triggerClose}
            aria-label="กลับไปหน้าแก้ไขแชต"
            className={`pointer-events-auto w-[48px] h-[48px] rounded-full flex items-center justify-center shrink-0 active:scale-[0.94] transition-all cursor-pointer shadow-[0_6px_18px_rgba(15,23,42,0.12)] ${
              isDarkTheme
                ? 'bg-slate-900/60 hover:bg-slate-900/80 text-white'
                : 'bg-white/95 hover:bg-white text-[#2b3036]'
            }`}
          >
            <ChevronLeft className="w-6 h-6" strokeWidth={2.3} />
          </button>
          <h2
            className={`pointer-events-none absolute left-1/2 -translate-x-1/2 max-w-[calc(100%-128px)] text-[18px] sm:text-[20px] font-bold tracking-[-0.01em] truncate text-center ${
              isDarkTheme
                ? 'text-white drop-shadow-[0_1px_6px_rgba(0,0,0,0.45)]'
                : 'text-[#1e293b] drop-shadow-[0_1px_4px_rgba(255,255,255,0.8)]'
            }`}
          >
            เปลี่ยนธีมแชต
          </h2>
          <div className="w-[48px] shrink-0" aria-hidden="true" />
        </div>
      </header>

      <div
        className="relative z-10 flex-1 min-h-0 overflow-y-auto overscroll-contain px-5 sm:px-6 pt-6 benchama-edge-fade-y"
        style={{ paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 4.5rem)' }}
      >
        <div className="w-full max-w-[540px] mx-auto">
          <div className="rounded-[28px] bg-white/95 backdrop-blur-md shadow-[0_16px_42px_rgba(15,23,42,0.14)] p-5 space-y-4">
            <div>
              <h3 className="text-[16px] font-bold text-[#1e293b]">
                เลือกธีมพื้นหลังแชต
              </h3>
              <p className="text-[12.5px] text-[#64748b] mt-0.5">
                รวมธีมสีพาสเทล ธีมมีลวดลายเคลื่อนไหว และธีมคริสต์มาสหิมะตก
              </p>
            </div>

            <div className="grid grid-cols-3 gap-2.5">
              {DM_THEME_PRESETS.map((preset) => {
                const active = chatTheme.presetId === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() =>
                      onApplyTheme({
                        presetId: preset.id,
                        accentColor: null,
                        bgImageDataUrl: null,
                      })
                    }
                    className={`group flex flex-col items-center gap-1.5 p-1.5 rounded-[22px] transition active:scale-95 cursor-pointer ${
                      active ? 'bg-[#eef5ff] ring-2 ring-[#1477ff]' : 'hover:bg-slate-50'
                    }`}
                  >
                    <div
                      className="relative w-full aspect-[4/3] rounded-[16px] overflow-hidden shadow-xs ring-1 ring-black/5"
                      style={{
                        backgroundImage: preset.bgCss || preset.swatchCss,
                      }}
                    >
                      <DmThemeBackdrop
                        animationKey={preset.animationKey}
                        compact
                      />
                      {active && (
                        <span className="absolute top-1.5 right-1.5 w-5 h-5 rounded-full bg-[#1477ff] text-white flex items-center justify-center shadow-sm">
                          <Check className="w-3 h-3" strokeWidth={3} />
                        </span>
                      )}
                      {preset.badge && (
                        <span className="absolute bottom-1 left-1.5 text-[13px] drop-shadow-xs">
                          {preset.badge}
                        </span>
                      )}
                    </div>
                    <span className="text-[12px] font-semibold text-[#334155] truncate w-full text-center">
                      {preset.label}
                    </span>
                  </button>
                );
              })}

              <button
                type="button"
                onClick={onPickWallpaper}
                className={`flex flex-col items-center gap-1.5 p-1.5 rounded-[22px] transition active:scale-95 cursor-pointer ${
                  chatTheme.presetId === 'custom'
                    ? 'bg-[#eef5ff] ring-2 ring-[#1477ff]'
                    : 'hover:bg-slate-50'
                }`}
              >
                <div className="relative w-full aspect-[4/3] rounded-[16px] overflow-hidden bg-[#f1f5f9] border border-dashed border-[#93c5fd] flex items-center justify-center text-[#1477ff]">
                  {chatTheme.bgImageDataUrl ? (
                    <img
                      src={chatTheme.bgImageDataUrl}
                      alt="ภาพพื้นหลังกำหนดเอง"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <ImageIcon className="w-6 h-6" />
                  )}
                  {chatTheme.presetId === 'custom' && (
                    <span className="absolute top-1.5 right-1.5 w-5 h-5 rounded-full bg-[#1477ff] text-white flex items-center justify-center shadow-sm">
                      <Check className="w-3 h-3" strokeWidth={3} />
                    </span>
                  )}
                </div>
                <span className="text-[12px] font-semibold text-[#334155] truncate w-full text-center">
                  อัปโหลดรูป
                </span>
              </button>
            </div>

            {(chatTheme.presetId !== 'default' || chatTheme.bgImageDataUrl) && (
              <button
                type="button"
                onClick={() =>
                  onApplyTheme({
                    presetId: 'default',
                    accentColor: null,
                    bgImageDataUrl: null,
                  })
                }
                className="w-full h-[42px] rounded-full border border-[#d6dfe9] bg-white hover:bg-slate-50 text-[#475569] text-[14px] font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                <span>รีเซ็ตธีมเริ่มต้น</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
