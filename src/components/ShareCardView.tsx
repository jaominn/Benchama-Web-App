import {
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type CSSProperties,
} from 'react';
import {
  Check,
  CheckCircle2,
  Download,
  ImagePlus,
  Link2,
  Loader2,
  Send,
  X,
} from './AppIcons';
import {
  resizeImageFileToDataUrl,
  type BenchamaAccount,
} from '../lib/benchamaAuth';
import type { AttendanceRecord } from '../lib/benchamaData';
import { buildProfileDmCard } from '../lib/benchamaDm';
import {
  FOIL_PALETTES,
  copyTextToClipboard,
  createShareLink,
  downloadShareCardImage916,
  type ShareBgMode,
} from '../lib/benchamaShare';
import {
  resolveCardFoil,
  resolveCardStyle,
  resolveCardTexture,
} from '../lib/benchamaTheme';
import { useAnimatedClose } from '../lib/useAnimatedClose';
import { ShareToDmPickerModal } from './ShareToDmPickerModal';
import { StudentIdCard3D } from './StudentIdCard3D';
import { ViewportPortal } from './ViewportPortal';

interface ShareCardViewProps {
  account: BenchamaAccount;
  viewerAccount?: BenchamaAccount;
  todayRecord?: AttendanceRecord | null;
  onClose: () => void;
  onOpenDm?: (peerAccountId: string) => void;
}

const BG_OPTIONS: ReadonlyArray<{ id: ShareBgMode; label: string }> = [
  { id: 'gradient', label: 'ไล่สี' },
  { id: 'pastel', label: 'พาสเทล' },
  { id: 'dark', label: 'มืด' },
  { id: 'transparent', label: 'โปร่งใส' },
  { id: 'custom', label: 'อัปโหลด' },
];

export function ShareCardView({
  account,
  viewerAccount,
  todayRecord,
  onClose,
  onOpenDm,
}: ShareCardViewProps) {
  const foilId = resolveCardFoil(account.profile.cardFoil);
  const textureId = resolveCardTexture(account.profile.cardTexture);
  const cardStyle = resolveCardStyle(account.profile.cardStyle);
  const palette = FOIL_PALETTES[foilId];

  const [bgMode, setBgMode] = useState<ShareBgMode>('gradient');
  const [customBgDataUrl, setCustomBgDataUrl] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [savingImage, setSavingImage] = useState(false);
  const [sharingLink, setSharingLink] = useState(false);
  const [linkCopied, setLinkCopied] = useState(false);
  const [hasSharedLink, setHasSharedLink] = useState(false);
  const [showDmPicker, setShowDmPicker] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [errorToast, setErrorToast] = useState<string | null>(null);
  const { isClosing, triggerClose } = useAnimatedClose(onClose);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') triggerClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [triggerClose]);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 2300);
    return () => window.clearTimeout(t);
  }, [toast]);

  useEffect(() => {
    if (!errorToast) return;
    const t = window.setTimeout(() => setErrorToast(null), 2800);
    return () => window.clearTimeout(t);
  }, [errorToast]);

  // If user already generated a share link, keep its background synced whenever they change it
  useEffect(() => {
    if (!hasSharedLink) return;
    const timer = window.setTimeout(() => {
      void createShareLink(account, todayRecord, {
        mode: bgMode,
        customBgDataUrl,
      }).catch(() => {
        // Silent background sync
      });
    }, 220);
    return () => window.clearTimeout(timer);
  }, [hasSharedLink, bgMode, customBgDataUrl, account, todayRecord]);

  const handleCustomBgSelect = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setErrorToast('กรุณาเลือกไฟล์รูปภาพเท่านั้น');
      return;
    }
    try {
      const dataUrl = await resizeImageFileToDataUrl(file, 1080, 0.85);
      setCustomBgDataUrl(dataUrl);
      setBgMode('custom');
    } catch {
      setErrorToast('ไม่สามารถโหลดรูปพื้นหลังได้');
    }
  };

  const handleSelectBgOption = (id: ShareBgMode) => {
    if (id === 'custom') {
      if (!customBgDataUrl || bgMode === 'custom') {
        fileInputRef.current?.click();
      } else {
        setBgMode('custom');
      }
      return;
    }
    setBgMode(id);
  };

  const handleSaveImage = async () => {
    if (savingImage) return;
    setSavingImage(true);
    setErrorToast(null);
    try {
      await downloadShareCardImage916(account, todayRecord, {
        mode: bgMode,
        customBgDataUrl,
      });
      setToast(
        bgMode === 'transparent'
          ? 'บันทึกภาพโปร่งใส 9:16 แล้ว'
          : 'บันทึกภาพขนาด 9:16 แล้ว'
      );
    } catch {
      setErrorToast('ไม่สามารถบันทึกภาพได้ กรุณาลองใหม่อีกครั้ง');
    } finally {
      setSavingImage(false);
    }
  };

  const handleShareLink = async () => {
    if (sharingLink) return;
    setSharingLink(true);
    setErrorToast(null);
    try {
      const shareUrl = await createShareLink(account, todayRecord, {
        mode: bgMode,
        customBgDataUrl,
      });
      setHasSharedLink(true);
      const copied = await copyTextToClipboard(shareUrl);
      if (copied) {
        setLinkCopied(true);
        setToast('คัดลอกลิงก์แล้ว');
        window.setTimeout(() => setLinkCopied(false), 2600);
      } else {
        setErrorToast('คัดลอกลิงก์ไม่สำเร็จ กรุณาลองใหม่อีกครั้ง');
      }
    } catch {
      setErrorToast('สร้างลิงก์ไม่สำเร็จ กรุณาลองใหม่อีกครั้ง');
    } finally {
      setSharingLink(false);
    }
  };

  const isDarkUi = bgMode === 'dark' || (bgMode === 'custom' && !!customBgDataUrl);

  const bgStyle = {
    '--share-c1': palette.bgStops[0],
    '--share-c2': palette.bgStops[1],
    '--share-c3': palette.bgStops[2],
    '--share-c4': palette.bgStops[3],
  } as CSSProperties;

  const containerBgClass =
    bgMode === 'pastel'
      ? 'benchama-share-screen--pastel'
      : bgMode === 'dark'
        ? 'benchama-share-screen--dark'
        : bgMode === 'transparent'
          ? 'benchama-share-checkerboard'
          : bgMode === 'custom' && customBgDataUrl
            ? 'bg-[#0f172a]'
            : 'benchama-share-screen';

  const swatchPreviewStyle = (id: ShareBgMode): CSSProperties => {
    if (id === 'gradient') {
      return {
        background: `linear-gradient(135deg, ${palette.bgStops[0]}, ${palette.bgStops[1]}, ${palette.bgStops[3]})`,
      };
    }
    if (id === 'pastel') {
      return {
        background: `linear-gradient(135deg, #fffaf5, color-mix(in srgb, ${palette.bgStops[0]} 28%, #ffffff), color-mix(in srgb, ${palette.bgStops[3]} 28%, #ffffff))`,
      };
    }
    if (id === 'dark') {
      return {
        background: `radial-gradient(circle at 50% 45%, ${palette.bgStops[0]}66 0%, #0f172a 75%)`,
      };
    }
    if (id === 'custom' && customBgDataUrl) {
      return {
        backgroundImage: `url(${customBgDataUrl})`,
        backgroundSize: 'cover',
        backgroundPosition: 'center',
      };
    }
    return {};
  };

  return (
    <ViewportPortal lockScroll>
      <div
        data-share-screen="true"
        role="dialog"
        aria-modal="true"
        aria-label="แชร์โปรไฟล์ BenchamaID"
        className={`${containerBgClass} ${
          isClosing ? 'animate-benchama-slide-right-exit' : 'animate-benchama-slide-right'
        } fixed inset-0 z-[92] flex flex-col justify-between overflow-y-auto px-5 sm:px-6 pb-6 sm:pb-8 transition-colors duration-300`}
        style={{
          ...bgStyle,
          paddingTop: 'calc(env(safe-area-inset-top, 0px) + 0.75rem)',
        }}
      >
        {/* Hidden custom background picker */}
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(e) => void handleCustomBgSelect(e)}
        />

        {/* Animated orbs only for gradient & pastel */}
        {(bgMode === 'gradient' || bgMode === 'pastel') && (
          <>
            <div aria-hidden="true" className="benchama-share-orb benchama-share-orb--a" />
            <div aria-hidden="true" className="benchama-share-orb benchama-share-orb--b" />
          </>
        )}

        {bgMode === 'gradient' && (
          <div aria-hidden="true" className="pointer-events-none fixed inset-0 bg-white/18" />
        )}

        {/* Uploaded custom background image */}
        {bgMode === 'custom' && customBgDataUrl && (
          <>
            <img
              src={customBgDataUrl}
              alt=""
              aria-hidden="true"
              className="pointer-events-none fixed inset-0 w-full h-full object-cover"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none fixed inset-0 bg-gradient-to-b from-slate-950/32 via-transparent to-slate-950/36"
            />
          </>
        )}

        {/* Top bar with close button */}
        <div className="relative z-10 w-full max-w-[440px] mx-auto min-h-[56px] flex items-center justify-end">
          <button
            type="button"
            onClick={triggerClose}
            aria-label="ปิดหน้าแชร์โปรไฟล์"
            className={`w-[48px] h-[48px] rounded-full backdrop-blur-md shadow-[0_8px_24px_rgba(15,23,42,0.14)] flex items-center justify-center active:scale-[0.94] transition-all cursor-pointer ${
              isDarkUi
                ? 'bg-white/20 hover:bg-white/30 text-white ring-1 ring-white/25'
                : 'bg-white/85 hover:bg-white text-[#222831]'
            }`}
          >
            <X className="w-5 h-5" strokeWidth={2.4} />
          </button>
        </div>

        {/* Centered live 3D card */}
        <div className="relative z-10 w-full max-w-[400px] mx-auto my-auto py-6">
          <StudentIdCard3D
            account={account}
            todayRecord={todayRecord}
            foilId={foilId}
            textureId={textureId}
            cardStyle={cardStyle}
          />

          {/* Background switcher (5 options: 3 styles + transparent + custom upload) */}
          <div
            className={`mt-6 p-2 rounded-[26px] backdrop-blur-md grid grid-cols-5 gap-1.5 shadow-[0_10px_28px_rgba(15,23,42,0.12)] transition-colors ${
              isDarkUi
                ? 'bg-slate-900/55 ring-1 ring-white/15'
                : 'bg-white/75 ring-1 ring-white/60'
            }`}
          >
            {BG_OPTIONS.map((opt) => {
              const active = bgMode === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => handleSelectBgOption(opt.id)}
                  aria-pressed={active}
                  aria-label={`พื้นหลัง${opt.label}`}
                  className={`flex flex-col items-center gap-1.5 py-2 px-1 rounded-[18px] transition-all active:scale-[0.94] cursor-pointer ${
                    active
                      ? isDarkUi
                        ? 'bg-white/20'
                        : 'bg-white shadow-sm'
                      : 'hover:bg-white/25'
                  }`}
                >
                  <span
                    className={`w-9 h-9 rounded-full flex items-center justify-center relative overflow-hidden transition-transform ${
                      opt.id === 'transparent' ? 'benchama-share-checkerboard-sm' : ''
                    } ${
                      active
                        ? isDarkUi
                          ? 'ring-2 ring-white scale-105'
                          : 'ring-2 ring-[#222831] scale-105'
                        : isDarkUi
                          ? 'ring-1 ring-white/25 bg-white/10'
                          : 'ring-1 ring-slate-300/70 bg-slate-100'
                    }`}
                    style={swatchPreviewStyle(opt.id)}
                  >
                    {opt.id === 'custom' && !customBgDataUrl && (
                      <ImagePlus
                        className={`w-4 h-4 ${
                          isDarkUi ? 'text-white/90' : 'text-[#455a72]'
                        }`}
                        strokeWidth={2.2}
                      />
                    )}
                    {opt.id === 'custom' && customBgDataUrl && active && (
                      <span className="absolute inset-0 bg-black/30 flex items-center justify-center">
                        <ImagePlus className="w-3.5 h-3.5 text-white" strokeWidth={2.4} />
                      </span>
                    )}
                  </span>
                  <span
                    className={`text-[11px] font-semibold leading-none whitespace-nowrap ${
                      isDarkUi
                        ? active
                          ? 'text-white'
                          : 'text-white/75'
                        : active
                          ? 'text-[#222831]'
                          : 'text-[#4f6073]'
                    }`}
                  >
                    {opt.label}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Actions: Save 9:16 Image & Copy Share Link */}
          <div className="mt-4 grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => void handleSaveImage()}
              disabled={savingImage}
              className="h-[48px] px-5 rounded-full bg-white/95 hover:bg-white text-[#222831] text-[15px] font-semibold shadow-[0_10px_26px_rgba(15,23,42,0.12)] inline-flex items-center justify-center gap-2 active:scale-[0.96] disabled:opacity-65 transition-all cursor-pointer"
            >
              {savingImage ? (
                <Loader2 className="w-[18px] h-[18px] animate-spin shrink-0" />
              ) : (
                <Download className="w-[18px] h-[18px] shrink-0" strokeWidth={2.3} />
              )}
              <span>{savingImage ? 'กำลังเซฟ...' : 'เซฟภาพ'}</span>
            </button>

            <button
              type="button"
              onClick={() => void handleShareLink()}
              disabled={sharingLink}
              className={`h-[48px] px-5 rounded-full text-[15px] font-semibold shadow-[0_10px_26px_rgba(15,23,42,0.16)] inline-flex items-center justify-center gap-2 active:scale-[0.96] disabled:opacity-65 transition-all cursor-pointer ${
                isDarkUi
                  ? 'bg-white/20 hover:bg-white/30 text-white ring-1 ring-white/25 backdrop-blur-md'
                  : 'bg-[#1d2530]/92 hover:bg-[#1d2530] text-white'
              }`}
            >
              {sharingLink ? (
                <Loader2 className="w-[18px] h-[18px] animate-spin shrink-0" />
              ) : linkCopied ? (
                <Check className="w-[18px] h-[18px] text-[#4ade80] shrink-0" strokeWidth={2.6} />
              ) : (
                <Link2 className="w-[18px] h-[18px] shrink-0" strokeWidth={2.3} />
              )}
              <span>{linkCopied ? 'คัดลอกแล้ว' : 'แชร์ลิงก์'}</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => setShowDmPicker(true)}
            style={{
              boxShadow:
                '0 12px 28px color-mix(in srgb, var(--app-accent) 42%, transparent), 0 4px 12px color-mix(in srgb, var(--app-accent) 26%, transparent)',
            }}
            className="mt-3 w-full h-[48px] px-5 rounded-full bg-[var(--app-accent)] hover:bg-[var(--app-accent-hover)] text-white text-[15px] font-semibold shadow-[0_12px_28px_var(--app-accent-shadow)] inline-flex items-center justify-center gap-2 active:scale-[0.97] transition-all cursor-pointer"
          >
            <Send className="w-[17px] h-[17px] shrink-0 -translate-x-[0.5px]" strokeWidth={2.3} />
            <span>แชร์ไปยังข้อความ</span>
          </button>
        </div>

        {/* Bottom safe spacer */}
        <div
          className="relative z-10 h-4 shrink-0"
          style={{ paddingBottom: 'env(safe-area-inset-bottom, 0px)' }}
        />

        {/* Centered confirmation toast */}
        {(toast || errorToast) && (
          <div
            role="status"
            aria-live="polite"
            className="pointer-events-none fixed inset-0 z-[98] flex items-center justify-center p-5"
          >
            <div
              className={`animate-benchama-modal rounded-3xl px-6 py-3.5 text-white shadow-[0_18px_40px_rgba(15,23,42,0.28)] flex items-center gap-2.5 text-[15px] font-semibold ${
                errorToast ? 'bg-[#b42318]' : 'bg-[#166534]'
              }`}
            >
              <CheckCircle2 className="w-5 h-5 shrink-0" strokeWidth={2.5} />
              <span>{errorToast ?? toast}</span>
            </div>
          </div>
        )}

        {showDmPicker && (
          <ShareToDmPickerModal
            currentAccount={viewerAccount ?? account}
            sharedCard={buildProfileDmCard(account)}
            title="แชร์การ์ดไปยังข้อความ"
            onClose={() => setShowDmPicker(false)}
            onSent={(peer) => {
              const peerName = peer.profile.displayName || peer.handle;
              setShowDmPicker(false);
              if (onOpenDm) {
                onClose();
                onOpenDm(peer.id);
              } else {
                setToast(`ส่งการ์ดให้ ${peerName} แล้ว`);
              }
            }}
          />
        )}
      </div>
    </ViewportPortal>
  );
}
