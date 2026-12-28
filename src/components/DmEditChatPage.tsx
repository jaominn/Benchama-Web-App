import { useEffect, useState, type FormEvent } from 'react';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Image as ImageIcon,
  Palette,
  PencilLine,
  RotateCcw,
  Star,
  User,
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
  setDmNickname,
  type DmThreadTheme,
} from '../lib/benchamaDm';
import {
  formatStarCooldown,
  formatStarCount,
  getStarCooldownRemainingMs,
  giveProfileStar,
  useProfileStarCount,
} from '../lib/benchamaStars';
import { DmThemeBackdrop } from './DmThemeBackdrop';
import { VerifiedBadge } from './VerifiedBadge';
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
  const [themeOpen, setThemeOpen] = useState(false);
  const [nicknameInput, setNicknameInput] = useState(() =>
    getDmNickname(account.id, peer.id)
  );
  const [showNicknameEditor, setShowNicknameEditor] = useState(false);
  const [starBusy, setStarBusy] = useState(false);
  const [cooldownMs, setCooldownMs] = useState(() =>
    getStarCooldownRemainingMs(account.id, peer.id)
  );
  const starCount = useProfileStarCount(peer.id);

  useEffect(() => {
    setNicknameInput(getDmNickname(account.id, peer.id));
  }, [account.id, peer.id]);

  useEffect(() => {
    setCooldownMs(getStarCooldownRemainingMs(account.id, peer.id));
    const timer = window.setInterval(() => {
      setCooldownMs(getStarCooldownRemainingMs(account.id, peer.id));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [account.id, peer.id]);

  const activeNow = isAccountActiveNow(peer);
  const displayName = getDmDisplayName(account.id, peer);
  const realName = peer.profile.displayName || peer.handle;
  const savedNickname = getDmNickname(account.id, peer.id);
  const peerClass = formatClassLabel(peer.profile, peer.handle);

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
        onNotice(`ส่งดาวให้ ${displayName} แล้ว ⭐`);
      } else if (res.remainingMs > 0) {
        setCooldownMs(res.remainingMs);
      }
    } finally {
      setStarBusy(false);
    }
  };

  const handleSaveNickname = (e: FormEvent) => {
    e.preventDefault();
    setDmNickname(account.id, peer.id, nicknameInput);
    setShowNicknameEditor(false);
    onNotice(
      nicknameInput.trim()
        ? `เปลี่ยนชื่อเล่นเป็น "${nicknameInput.trim()}" แล้ว`
        : 'รีเซ็ตชื่อเล่นกลับเป็นชื่อจริงแล้ว'
    );
  };

  const handleClearNickname = () => {
    setNicknameInput('');
    setDmNickname(account.id, peer.id, '');
    setShowNicknameEditor(false);
    onNotice('รีเซ็ตชื่อเล่นกลับเป็นชื่อจริงแล้ว');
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
        style={{ paddingTop: 'calc(env(safe-area-inset-top, 0px) + 0.75rem)' }}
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

      {/* Main content area — completely replaces chat messages */}
      <div
        className="relative z-10 flex-1 min-h-0 overflow-y-auto px-5 sm:px-6 pt-3"
        style={{
          paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 2rem)',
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
                  {activeNow && (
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
                {savedNickname && (
                  <p className="text-[12.5px] text-[#64748b] mt-0.5">
                    ชื่อจริง: {realName}
                  </p>
                )}

                <p className="mt-1 text-[13.5px] text-[#52657a]">
                  @{peer.handle}
                  {peerClass ? ` · ${peerClass}` : ''}
                </p>

                {activeNow ? (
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

                {/* Quick primary pills: ดูโปรไฟล์ + ให้ดาว (if not gold-badge or official system account) */}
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

              {/* Action Controls Card (28px outer - 10px pad = 18px inner) */}
              <div className="rounded-[28px] bg-white/95 backdrop-blur-md shadow-[0_14px_38px_rgba(15,23,42,0.1)] p-2.5 space-y-1">
                {/* Change Chat Theme */}
                <button
                  type="button"
                  onClick={() => setThemeOpen(true)}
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

                {/* Change Nickname */}
                <div className="rounded-[18px] overflow-hidden">
                  <button
                    type="button"
                    onClick={() => setShowNicknameEditor((v) => !v)}
                    className="w-full px-3.5 py-3.5 rounded-[18px] hover:bg-[#f4f7fb] flex items-center gap-3.5 text-left transition cursor-pointer"
                  >
                    <span className="w-10 h-10 rounded-full bg-[#f5f3ff] text-[#7c3aed] flex items-center justify-center shrink-0">
                      <PencilLine className="w-4.5 h-4.5" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-[15px] font-semibold text-[#1e293b]">
                        เปลี่ยนชื่อเล่น
                      </p>
                      <p className="text-[12.5px] text-[#64748b] truncate">
                        {savedNickname ? `ชื่อเล่นปัจจุบัน: ${savedNickname}` : 'แสดงเฉพาะเครื่องของคุณ'}
                      </p>
                    </div>
                    <ChevronRight
                      className={`w-5 h-5 text-[#94a3b8] shrink-0 transition-transform ${
                        showNicknameEditor ? 'rotate-90' : ''
                      }`}
                    />
                  </button>

                  {showNicknameEditor && (
                    <form
                      onSubmit={handleSaveNickname}
                      className="px-3.5 pb-3.5 pt-1 space-y-2.5"
                    >
                      <input
                        type="text"
                        maxLength={40}
                        value={nicknameInput}
                        onChange={(e) => setNicknameInput(e.target.value)}
                        placeholder={`ตั้งชื่อเล่นให้ ${realName}`}
                        className="benchama-input w-full h-[44px] px-4 text-[14.5px]"
                      />
                      <div className="flex items-center justify-end gap-2">
                        {savedNickname && (
                          <button
                            type="button"
                            onClick={handleClearNickname}
                            className="h-9 px-3.5 rounded-full bg-slate-100 hover:bg-slate-200 text-[#475569] text-[13px] font-medium cursor-pointer"
                          >
                            ล้างชื่อเล่น
                          </button>
                        )}
                        <button
                          type="submit"
                          className="benchama-primary-btn h-9 px-4 text-[13px] font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <Check className="w-4 h-4" />
                          <span>บันทึก</span>
                        </button>
                      </div>
                    </form>
                  )}
                </div>
              </div>
        </div>
      </div>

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

function DmThemePickerOverlay({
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
        style={{ paddingTop: 'calc(env(safe-area-inset-top, 0px) + 0.75rem)' }}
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
        className="relative z-10 flex-1 min-h-0 overflow-y-auto px-5 sm:px-6 pt-3"
        style={{ paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 2rem)' }}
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
